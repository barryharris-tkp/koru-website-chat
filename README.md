# Koru website chat

A chat for a website, with a booking form, a contact form and an email summary built into the conversation. It runs on [thekoruproject.com](https://thekoruproject.com).

It has two parts:

- `web/`: the React pieces that go in the website. The site itself can be plain static files on any host.
- `backend/`: a small service the forms and the chat post to. It runs in Docker on your own machine, or as a Cloudflare Worker.

There is no form plugin and no form service. The site only needs a URL to post to.

## Why form submissions do not fail silently

1. The visitor fills in a form inside the chat and reviews it before sending.
2. The page posts it to the backend.
3. The backend checks it again (required fields, lengths, email format), then writes a record marked **pending**.
4. The backend sends the email through the Gmail API, or creates the event through the Google Calendar API.
5. Only when Google confirms does the record become **confirmed** and the page say "sent".
6. If Google does not confirm, the visitor sees an error on the page and is told to contact you. Nothing ever says "sent" on a guess.
   - If Google refused the request outright, the record is removed so the visitor can try again.
   - If the answer was unclear (a timeout or a server error), the record stays **pending**. A second try is blocked, so nothing is sent twice.

A private review page at `/review` lists each conversation and shows whether its booking, inquiry and summary are pending or confirmed.

## What is here

| Path | What it is |
|---|---|
| `backend/index.mjs` | The whole backend: the chat, the three forms, rate limits, the review page |
| `backend/server.mjs` | Runs it as a Node service with a SQLite database (for Docker) |
| `backend/summary.mjs` | Builds the summary email |
| `backend/speech.mjs` | Read-aloud audio |
| `backend/knowledge.json` | What the assistant is allowed to say. This is Koru's content: replace it |
| `backend/migrations/` | The database tables |
| `backend/compose.yaml`, `Dockerfile` | Docker setup |
| `backend/compose.tunnel.yaml` | Optional Cloudflare Tunnel, so no port is opened on your machine |
| `backend/wrangler.example.toml` | The Cloudflare Worker alternative |
| `backend/index.test.mjs` | One end-to-end test with the outside services mocked |
| `web/components/` | The chat window, its button, their styles, and the privacy and accessibility wording |
| `web/lib/chat.ts` | The two build switches |
| `web/app/chat-preview/` | An unlisted page for testing the chat before visitors see it |

## Run the backend with Docker

From `backend/`:

1. Copy `.env.example` to `.env` and fill it in: your website's address, the mailbox that sends, the mailbox that receives, and your booking hours.
2. Create `secrets/runtime.json`, readable by you only, with these six values:

   ```json
   {
     "OPENAI_API_KEY": "",
     "GOOGLE_CLIENT_ID": "",
     "GOOGLE_CLIENT_SECRET": "",
     "GOOGLE_REFRESH_TOKEN": "",
     "RATE_LIMIT_SALT": "",
     "DASHBOARD_PASSWORD": ""
   }
   ```

   The Google values come from an OAuth client in your own Google Cloud project, authorized for calendar free/busy, calendar events and Gmail send. `RATE_LIMIT_SALT` and `DASHBOARD_PASSWORD` are long random strings you make up.
3. Create a `data/` folder for the database.
4. Start it and check it:

   ```sh
   docker compose up -d --build --wait
   curl -fsS http://127.0.0.1:3194/health
   ```

To put it on the internet without opening a port, add your tunnel's `config.yml` and `credentials.json` under `tunnel/` and start with both compose files:

```sh
docker compose -f compose.yaml -f compose.tunnel.yaml up -d --build --wait
```

`.env`, `secrets/`, `data/` and `tunnel/` are git-ignored. Never commit them.

The review page is at `/review` on the backend's address. Sign in as `koru` with the dashboard password.

## Or run it as a Cloudflare Worker

Copy `wrangler.example.toml` to an untracked config, create a D1 database and put its ID in, apply the two migrations, set the six secrets with `wrangler secret put`, and deploy.

## Put it in a website

The `web/` files come from a Next.js site built as a static export. Copy them into yours.

The chat is controlled by two values set when the site is built (`web/lib/chat.ts`):

| Build is given | Result |
|---|---|
| Nothing | No chat anywhere in the build |
| `NEXT_PUBLIC_KORU_CHAT_URL` (the backend's address) | The chat is only on the unlisted `/chat-preview/` page, for testing |
| Also `NEXT_PUBLIC_KORU_CHAT_LAUNCHER=on` | A "Chat with Koru" button on every page |

In `next.config.ts`:

```ts
const chatUrl = process.env.NEXT_PUBLIC_KORU_CHAT_URL ?? "";
const chatLauncher = chatUrl && process.env.NEXT_PUBLIC_KORU_CHAT_LAUNCHER === "on" ? "on" : "";

const nextConfig = {
  // .chat.tsx pages exist only when the build is given the chat's address
  pageExtensions: [...(chatUrl ? ["chat.tsx"] : []), "tsx", "ts"],
  // "" when off, so the bundler drops the chat's code from the build
  env: { NEXT_PUBLIC_KORU_CHAT_URL: chatUrl, NEXT_PUBLIC_KORU_CHAT_LAUNCHER: chatLauncher },
};
```

In the root layout:

```tsx
const CHAT_URL = process.env.NEXT_PUBLIC_KORU_CHAT_URL ?? "";
const KoruChatLauncher = process.env.NEXT_PUBLIC_KORU_CHAT_LAUNCHER
  ? require("../components/KoruChatLauncher").default
  : null;

// ...at the end of <body>:
{KoruChatLauncher && <KoruChatLauncher endpoint={CHAT_URL} />}
```

A page carries only the button. The chat itself is fetched when a visitor opens it.

If the site sends a `Permissions-Policy` header, the microphone needs `microphone=(self)`.

## Make it yours

This is one live setup, shared as it is. To use it for another site, change:

- `backend/knowledge.json`: everything the assistant may say.
- The assistant's instructions and the model names at the top of `backend/index.mjs`.
- `backend/summary.mjs`: the summary email and its branding.
- The greeting, button labels and demo answers at the top of `web/components/KoruChat.tsx`, and `web/lib/site.ts`.
- `web/components/ChatNotes.tsx`: the privacy and accessibility wording. It must match what your setup really does.

## What it stores

- The database keeps chat IDs, the status of each booking, inquiry and summary, and Google's reference for it. It does not keep what was typed into a form. Records are removed after 30 days.
- Chat messages go to OpenAI. Email addresses and phone numbers are stripped from them first.
- Form fields go to Google only.
- Nothing is kept in the visitor's browser: no cookies, no storage.

## What keeps it from being abused

- The backend refuses requests that do not come from the websites in `WEBSITE_ORIGINS`.
- Rate limits per visitor, per chat and per recipient address.
- One booking, one inquiry and one summary per chat. A held time cannot be booked twice.
- The inquiry recipient is a backend setting. The browser cannot change it.
- Every send needs the visitor's explicit confirmation.

## Limits to know about

- Email is sent through the Gmail API only. To use your own mail server, change `sendNote` and `sendSummary` in `backend/index.mjs`.
- One backend serves one website (one set of addresses, one recipient). For several client sites, run one backend per client.
- `web/` is not a standalone app. It is the set of files to copy into a Next.js site.
- The test covers the backend with mocked services. Nothing tests the chat in a browser.
- Run the test from `backend/` with `node --test index.test.mjs` (Node with the built-in SQLite module).

## License

MIT. See `LICENSE`. The code is free to use and change. The Koru name, logo and the wording in `backend/knowledge.json` are Koru's own: replace them with yours.
