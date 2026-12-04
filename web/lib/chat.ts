// The website chat's two switches. Both are fixed when the site is built
// (next.config.ts passes them in), so a built site is in exactly one state:
//
//   1. No address: the build carries none of the chat.
//   2. Address, launcher off: the chat can be reached only on the unlisted
//      /chat-preview/ page, for testing against the live backend. No other
//      page shows it, and the Privacy and Accessibility pages read as before.
//   3. Address and launcher on: every page shows the "Chat with Koru" button,
//      and the Privacy and Accessibility pages describe the chat.
//
// NEXT_PUBLIC_KORU_CHAT_URL is the backend's address.
// NEXT_PUBLIC_KORU_CHAT_LAUNCHER=on shows the button to visitors.
export const CHAT_URL = process.env.NEXT_PUBLIC_KORU_CHAT_URL ?? "";
export const CHAT_PUBLIC = Boolean(CHAT_URL && process.env.NEXT_PUBLIC_KORU_CHAT_LAUNCHER);
