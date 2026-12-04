import type { Metadata } from "next";
import { ChatAccessibilityNotes, ChatPrivacyNotes } from "../../components/ChatNotes";
import KoruChatLauncher from "../../components/KoruChatLauncher";
import { CHAT_PUBLIC, CHAT_URL } from "../../lib/chat";

// The website preview of the chat. This page is built only when the build is
// given the chat's address (the .chat.tsx ending; see next.config.ts). It is
// not linked from any page, is not in the sitemap, and asks search engines
// not to list it. It is where the chat is tested against the live backend
// (a booking, an inquiry email, a summary email) before the button is
// switched on for visitors, and where the owner reads the wording that goes
// live with it.
export const metadata: Metadata = {
  title: "Chat preview | Koru AI",
  description: "A test page for the Koru AI website chat.",
  robots: { index: false, follow: true },
};

export default function ChatPreviewPage() {
  return (
    <>
    <section className="legal">
      <h1>Chat preview</h1>
      <p className="updated">A test page. Not linked from the site.</p>
      <p>
        This page is for testing the website chat before it is switched on for
        visitors. Use the &ldquo;Chat with Koru&rdquo; button at the bottom
        corner of this page. The chat here is the real one: a booking creates a
        real calendar event, and an inquiry or a summary sends a real email. Use
        test details.
      </p>
      <p>
        {CHAT_PUBLIC
          ? "The chat is switched on for visitors: the button is on every page."
          : "The chat is switched off for visitors: no other page shows the button."}
      </p>
      <p>
        Below is the wording the Privacy and Accessibility pages add when the
        chat is switched on for visitors.
      </p>
      <ChatPrivacyNotes />
      <ChatAccessibilityNotes />
    </section>
    {/* Outside the text block, so the page's text styles do not reach into the chat. */}
    {!CHAT_PUBLIC && <KoruChatLauncher endpoint={CHAT_URL} />}
    </>
  );
}
