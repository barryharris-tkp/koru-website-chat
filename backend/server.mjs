import { createServer } from "node:http";
import { isIP } from "node:net";
import { Readable } from "node:stream";
import { readFileSync, readdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import worker from "./index.mjs";

const secretPath = process.env.KORU_SECRET_FILE || "/run/koru-secrets/runtime.json";
const secrets = JSON.parse(readFileSync(secretPath, "utf8"));
const required = [
  "OPENAI_API_KEY", "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET",
  "GOOGLE_REFRESH_TOKEN", "RATE_LIMIT_SALT", "DASHBOARD_PASSWORD",
];
for (const key of required) {
  if (typeof secrets[key] !== "string" || !secrets[key].trim()) {
    throw new Error("Missing chatbot secret: " + key);
  }
}
const configuredWindows = JSON.parse(process.env.BOOKING_WINDOWS || "{}");
const bookingNotice = Number(process.env.BOOKING_NOTICE_HOURS || 12);
const bookingHorizon = Number(process.env.BOOKING_HORIZON_DAYS || 14);
if (!Number.isInteger(bookingNotice) || bookingNotice < 0 || bookingNotice > 168 ||
    !Number.isInteger(bookingHorizon) || bookingHorizon < 1 || bookingHorizon > 60) {
  throw new Error("Invalid booking notice or horizon.");
}
// Settings every deployment must give: which websites may call this backend,
// which mailbox sends, and which mailbox receives inquiries. See .env.example.
function setting(name) {
  const text = (process.env[name] || "").trim();
  if (!text) throw new Error("Missing chatbot setting: " + name);
  return text;
}
const env = {
  ...Object.fromEntries(required.map((key) => [key, secrets[key]])),
  WEBSITE_ORIGINS: setting("WEBSITE_ORIGINS"),
  GOOGLE_CALENDAR_ID: process.env.GOOGLE_CALENDAR_ID || "primary",
  GOOGLE_SENDER: setting("GOOGLE_SENDER"),
  LEAD_EMAIL: setting("LEAD_EMAIL"),
  BOOKING_TIME_ZONE: process.env.BOOKING_TIME_ZONE || "America/Chicago",
  BOOKING_NOTICE_HOURS: bookingNotice,
  BOOKING_HORIZON_DAYS: bookingHorizon,
  GOOGLE_CONFLICT_CALENDARS: process.env.GOOGLE_CONFLICT_CALENDARS || "",
  BOOKING_WINDOWS: JSON.stringify(configuredWindows),
  CONNECT_SPEECH: (url, headers) => new WebSocket(url.replace(/^https:/, "wss:"), { headers }),
};

const db = new DatabaseSync(process.env.KORU_DB || "/data/chat.sqlite");
db.exec(`PRAGMA foreign_keys = ON;
  PRAGMA journal_mode = WAL;
  PRAGMA busy_timeout = 5000;
  CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY)`);
function transaction(run) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = run();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

const migrations = new URL("./migrations/", import.meta.url);
for (const name of readdirSync(migrations).filter((name) => /^\d{4}_[a-z_]+\.sql$/.test(name)).sort()) {
  transaction(() => {
    if (db.prepare("SELECT 1 FROM schema_migrations WHERE name=?").get(name)) return;
    db.exec(readFileSync(new URL(name, migrations), "utf8"));
    db.prepare("INSERT INTO schema_migrations(name) VALUES(?)").run(name);
  });
}

env.DB = {
  prepare(sql) {
    const statement = db.prepare(sql);
    return { bind: (...args) => ({
      first: async () => statement.get(...args),
      run: async () => statement.run(...args),
      all: async () => ({ results: statement.all(...args) }),
      runInBatch: () => statement.run(...args),
    }) };
  },
  async batch(statements) {
    return transaction(() => statements.map((statement) => statement.runInBatch()));
  },
};

const purge = () => worker.scheduled({}, env).catch(() => console.error("Chat retention cleanup failed."));
await purge();
const cleanup = setInterval(purge, 3_600_000);
cleanup.unref();

const jsonHeaders = { "Content-Type": "application/json", "Cache-Control": "no-store" };
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://koru-chat.internal");
    if (req.method === "GET" && url.pathname === "/health") {
      return res.writeHead(200, jsonHeaders).end(JSON.stringify({
        status: "ok",
        bookingConfigured: Object.values(configuredWindows).some((ranges) => Array.isArray(ranges) && ranges.length),
      }));
    }

    const headers = new Headers(req.headers);
    if (!headers.has("CF-Ray") || !isIP(headers.get("CF-Connecting-IP") || "")) {
      headers.delete("CF-Connecting-IP");
    }
    const body = req.method === "GET" || req.method === "HEAD" ? undefined : Readable.toWeb(req);
    const result = await worker.fetch(new Request(url, {
      method: req.method, headers, ...(body ? { body, duplex: "half" } : {}),
    }), env);
    res.writeHead(result.status, Object.fromEntries(result.headers));
    if (result.body) Readable.fromWeb(result.body).pipe(res);
    else res.end();
  } catch {
    if (!res.headersSent) res.writeHead(500, jsonHeaders);
    res.end(JSON.stringify({ error: "Chat temporarily unavailable." }));
  }
});
server.listen(8080, "0.0.0.0", () => console.log("Koru chat listening on port 8080."));
for (const signal of ["SIGTERM", "SIGINT"]) {
  process.once(signal, () => {
    clearInterval(cleanup);
    server.close(() => db.close());
  });
}
