import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import assert from "node:assert/strict";
import worker from "./index.mjs";

test("Luna turns, voice, and confirmed Google actions appear in the private review", async (t) => {
  const sqlite = new DatabaseSync(":memory:");
  t.after(() => sqlite.close());
  for (const migration of ["0001_chat.sql", "0002_summary.sql"]) {
    sqlite.exec(readFileSync(new URL("./migrations/" + migration, import.meta.url), "utf8"));
  }
  const db = {
    prepare(sql) {
      const query = sqlite.prepare(sql);
      return { bind: (...parameters) => ({
        first: async () => query.get(...parameters),
        run: async () => query.run(...parameters),
        all: async () => ({ results: query.all(...parameters) }),
      }) };
    },
  };
  const normalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = normalFetch; });
  const modelRequests = [];
  const googleWrites = [];
  const spoken = [];
  const quietSpeech = Buffer.alloc(2400 * 2);
  for (let index = 0; index < 2400; index++) {
    quietSpeech.writeInt16LE(Math.round(Math.sin(index * Math.PI / 20) * 700), index * 2);
  }
  quietSpeech.writeInt16LE(25_000, 2400);
  const sampleLevels = (buffer, channels = 1, channel = 0) =>
    Array.from({ length: buffer.length / (2 * channels) }, (_, i) => buffer.readInt16LE(2 * (channels * i + channel)));
  function connectSpeech(url, headers) {
    assert.match(url, /gpt-realtime-2\.1-mini/);
    assert.equal(headers.Authorization, "Bearer fake");
    const socket = new EventTarget();
    function emit(event) {
      socket.dispatchEvent(new MessageEvent("message", { data: JSON.stringify(event) }));
    }
    socket.accept = () => queueMicrotask(() => emit({ type: "session.created" }));
    socket.close = () => {};
    socket.send = (data) => {
      spoken.push(JSON.parse(data).response.input[0].content[0].text);
      queueMicrotask(() => {
        emit({ type: "response.output_audio.delta", delta: quietSpeech.toString("base64") });
        emit({ type: "response.done", response: { status: "completed" } });
      });
    };
    return socket;
  }
  const env = {
    DB: db, CONNECT_SPEECH: connectSpeech, WEBSITE_ORIGINS: "https://thekoruproject.com", RATE_LIMIT_SALT: "test",
    OPENAI_API_KEY: "fake", GOOGLE_CLIENT_ID: "fake", GOOGLE_CLIENT_SECRET: "fake",
    GOOGLE_REFRESH_TOKEN: "fake", GOOGLE_CALENDAR_ID: "calendar@example.com",
    GOOGLE_SENDER: "sender@example.com", LEAD_EMAIL: "owner@example.com", DASHBOARD_PASSWORD: "test-password",
    BOOKING_TIME_ZONE: "America/Chicago",
    BOOKING_WINDOWS: JSON.stringify(Object.fromEntries(Array.from({ length: 7 }, (_, i) => [i+1, [["09:00", "11:00"]]]))),
  };
  let gmailFails = false;
  globalThis.fetch = async (url, init) => {
    if (url.endsWith("/v1/responses/resp_test1")) {
      assert.equal(init.method, "GET");
      return Response.json({ id: "resp_test1", output: [
        { type: "message", content: [{ type: "output_text", text: JSON.stringify({
          answer: "Koru can review **packaging configuration**.",
        }) }] },
      ] });
    }
    if (url.endsWith("/v1/responses")) {
      modelRequests.push(JSON.parse(init.body));
      return Response.json({ id: "resp_test" + modelRequests.length, output: [
        { type: "message", content: [{ type: "output_text", text: JSON.stringify({
          answer: "Koru can review **packaging configuration**.", action: "booking", sources: ["snapshot"],
        }) }] },
      ] });
    }
    if (url.endsWith("/v1/audio/transcriptions")) {
      assert.equal(init.body.get("model"), "gpt-transcribe");
      return Response.json({ text: "What do you offer?" });
    }
    if (url.endsWith("/token")) return Response.json({ access_token: "test", expires_in: 3600 });
    if (url.endsWith("/freeBusy")) return Response.json({ calendars: { [env.GOOGLE_CALENDAR_ID]: { busy: [] } } });
    if (url.includes("/events?")) {
      const event = JSON.parse(init.body);
      assert.equal(event.conferenceData.createRequest.conferenceSolutionKey.type, "hangoutsMeet");
      googleWrites.push({ kind: "booking", event });
      return Response.json({ id: "calendar-entry" });
    }
    if (url.endsWith("/messages/send")) {
      googleWrites.push({ kind: "email", message: Buffer.from(JSON.parse(init.body).raw, "base64url").toString() });
      return gmailFails ? new Response("", { status: 503 }) : Response.json({ id: "gmail-entry" });
    }
    assert.fail("Unexpected provider request: " + url);
  };

  const base = "https://chat.thekoruproject.com";
  let chat;
  async function post(path, input) {
    const audio = input instanceof Blob;
    return worker.fetch(new Request(base+path, {
      method: "POST", headers: {
        Origin: "https://thekoruproject.com", "Content-Type": audio ? input.type : "application/json",
        ...(chat ? { "X-Koru-Chat": chat } : {}),
      }, body: audio ? input : JSON.stringify(input ?? {}),
    }), env);
  }
  chat = (await (await post("/session")).json()).chat;
  const first = await (await post("/message", { message: "We have a packaging problem. My email is lead@example.com." })).json();
  assert.equal(first.action, "booking");
  assert.equal(first.answer, "Koru can review packaging configuration.");
  assert.match(first.sources[0].url, /readiness-snapshot/);
  await post("/message", { message: "What should I do first?" });
  assert.equal(modelRequests[0].model, "gpt-6-luna");
  assert.equal(modelRequests[0].store, true);
  assert.equal(modelRequests[0].metadata.chat_id, chat);
  assert.doesNotMatch(modelRequests[0].input, /lead@example.com/);
  assert.equal(modelRequests[1].previous_response_id, "resp_test1");

  const voice = await (await post("/transcribe", new Blob(["audio"], { type: "audio/webm" }))).json();
  assert.equal(voice.text, "What do you offer?");
  assert.equal(modelRequests.length, 2);

  assert.equal((await post("/speak", { responseId: first.responseId, level: "extreme" })).status, 400);
  const naturalAudio = await post("/speak", { responseId: first.responseId });
  assert.equal(naturalAudio.status, 200);
  const audio = await post("/speak", { responseId: first.responseId, level: "boost" });
  assert.equal(audio.status, 200);
  assert.equal(audio.headers.get("content-type"), "audio/wav");
  const wav = Buffer.from(await audio.arrayBuffer());
  assert.equal(wav.subarray(0, 12).toString("ascii").replace(/^RIFF.{4}/s, ""), "WAVE");
  assert.equal(wav.readUInt32LE(24), 24000);
  assert.equal(wav.readUInt16LE(22), 2);
  assert.equal(wav.readUInt32LE(40), quietSpeech.length * 2);
  const before = sampleLevels(quietSpeech);
  const after = sampleLevels(wav.subarray(44), 2);
  const natural = sampleLevels(Buffer.from(await naturalAudio.arrayBuffer()).subarray(44), 2);
  assert.deepEqual(after, sampleLevels(wav.subarray(44), 2, 1));
  const rms = (samples) => Math.sqrt(samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length);
  assert.ok(20 * Math.log10(rms(after.slice(0, 1000)) / rms(before.slice(0, 1000))) >= 15);
  assert.ok(rms(natural) < rms(after));
  assert.ok(Math.max(...after.map(Math.abs)) <= 32768 * 10 ** (-3.5 / 20) + 1);
  assert.equal(after[0], 0);
  assert.deepEqual(spoken, Array(2).fill("Koru can review packaging configuration."));

  const { slots } = await (await post("/slots")).json();
  assert.ok(slots.length > 0);
  const person = { name: "Test Lead", email: "lead@example.com" };
  const booking = { ...person, start: slots[0] };
  assert.equal((await post("/booking", booking)).status, 400);
  assert.equal(googleWrites.length, 0);

  assert.equal((await (await post("/booking", { ...booking, confirm: true })).json()).status, "confirmed");
  assert.equal((await (await post("/booking", { ...booking, confirm: true })).json()).status, "confirmed");
  const note = { ...person, message: "Please tell me about packaging.", confirm: true };
  assert.equal((await (await post("/email", note)).json()).status, "confirmed");
  assert.equal(googleWrites.length, 2);
  assert.equal(googleWrites[0].event.attendees[0].email, person.email);
  assert.match(googleWrites[1].message, /^To: owner@example.com$/m);
  assert.match(googleWrites[1].message, /^Reply-To: lead@example.com$/m);

  const { anchor, html } = await (await post("/summary-preview")).json();
  assert.match(html, /Your Koru AI conversation summary/);
  assert.match(html, /Aid Year Readiness Snapshot/);
  assert.doesNotMatch(html, /lead@example\.com|packaging problem/);
  const summary = { email: "lead@example.com", anchor, confirm: true };
  assert.equal((await post("/summary", { ...summary, confirm: false })).status, 400);
  assert.equal((await post("/summary", { ...summary, anchor: anchor + 1000 })).status, 400);
  assert.equal((await (await post("/summary", summary)).json()).status, "confirmed");
  assert.equal((await (await post("/summary", summary)).json()).status, "confirmed");
  assert.equal(googleWrites.length, 3);
  const summaryMime = googleWrites[2].message;
  assert.match(summaryMime, /^To: lead@example.com$/m);
  assert.match(summaryMime, /^Reply-To: owner@example.com$/m);
  assert.match(summaryMime, /Content-Type: multipart\/alternative/);
  assert.match(summaryMime, /Content-Type: text\/plain/);
  const encodedHtml = summaryMime.split(/Content-Type: text\/html[^\n]*\r\nContent-Transfer-Encoding: base64\r\n\r\n/)[1].split("\r\n--")[0];
  assert.equal(Buffer.from(encodedHtml, "base64").toString("utf8"), html);

  const firstChat = chat;
  chat = (await (await post("/session")).json()).chat;
  assert.equal((await post("/booking", { ...booking, confirm: true })).status, 409);
  assert.equal((await post("/speak", { responseId: first.responseId })).status, 404);
  assert.equal(spoken.length, 2);
  gmailFails = true;
  assert.equal((await post("/email", { ...note, email: "other@example.com" })).status, 502);
  assert.equal((await post("/email", { ...note, email: "other@example.com" })).status, 409);
  assert.deepEqual(sqlite.prepare("SELECT chat, type, status, provider_id FROM actions ORDER BY status, type").all().map((x) => Object.values(x)),
    [[firstChat, "booking", "confirmed", "calendar-entry"], [firstChat, "email", "confirmed", "gmail-entry"], [firstChat, "summary", "confirmed", "gmail-entry"],
      [chat, "email", "pending", null]]);
  assert.equal((await worker.fetch(new Request(base+"/review"), env)).status, 401);
  const dashboard = await worker.fetch(new Request(base+"/review", { headers: {
    Authorization: "Basic " + btoa("koru:test-password"),
  } }), env);
  const dashboardHtml = await dashboard.text();
  assert.match(dashboardHtml, /https:\/\/platform\.openai\.com\/logs\/resp_test1/);
  assert.match(dashboardHtml, /<td>confirmed<\/td><td>confirmed<\/td><td>confirmed<\/td>/);
  assert.match(dashboardHtml, /<td>pending<\/td>/);
  assert.doesNotMatch(dashboardHtml, /lead@example\.com/);
});
