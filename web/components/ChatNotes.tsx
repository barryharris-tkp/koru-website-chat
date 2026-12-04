// What the Privacy and Accessibility pages say about the website chat. Each
// page shows its part only once the chat is switched on for visitors
// (CHAT_PUBLIC in lib/chat.ts). The /chat-preview/ page shows both parts
// beforehand, so Barry can read and approve the wording before it goes live.

export function ChatPrivacyNotes() {
  return (
    <>
      <h2>When you use the website chat</h2>
      <p>
        OpenAI processes your chat messages and, if you use the microphone,
        transcribes your recording. You can review the transcript before
        submitting it as a message. We review saved chat responses to improve
        answers. OpenAI ordinarily keeps saved response data for at least
        30 days under its standard retention controls. Koru keeps the associated response links and booking or email
        status for 30 days. Keep student records, financial details and
        credentials out of the chat.
      </p>
      <p>
        To limit abuse, the chat service uses a short-lived identifier derived
        from your IP address and removes expired rate-limit records daily.
      </p>
      <p>
        When you confirm a booking or send an inquiry, Google processes the
        information you enter so we can schedule the call or respond. When you request an email summary, Google uses the address you enter to send the one-time recap you reviewed. These
        form fields are sent separately from the chat messages. When you select Read aloud,
        OpenAI generates speech from the chatbot’s reply.
      </p>
    </>
  );
}

export function ChatAccessibilityNotes() {
  return (
    <>
      <h2>The website chat</h2>
      <ul>
        <li>
          A &ldquo;Chat with Koru&rdquo; button stays at the bottom corner of
          every page. It opens a chat window over the page, and
          &ldquo;Close&rdquo; puts it away. Nothing in the chat moves.
        </li>
        <li>
          Every control in the chat is a button, a text box or a list you can
          reach and use with a keyboard, and each shows an outline when it has
          focus.
        </li>
        <li>
          The conversation is marked so that a screen reader announces each new
          reply, and notices such as &ldquo;Your note was sent&rdquo; are
          announced too.
        </li>
        <li>
          The microphone is optional. What you say is turned into text, and you
          can read and change it before you send it.
        </li>
        <li>
          &ldquo;Read aloud&rdquo; plays a reply in an AI-generated voice, in
          your browser&rsquo;s own audio player, so you can pause it, replay it
          and change the volume. Nothing plays until you ask.
        </li>
      </ul>
      <p>Known limits of the chat:</p>
      <ul>
        <li>It has not been tested with a screen reader yet.</li>
        <li>The Escape key does not close the chat window. Use the &ldquo;Close&rdquo; button.</li>
        <li>Some buttons in the chat are a little smaller than the size we aim for on a touch screen.</li>
        <li>The email summary is shown in a small window of its own before you send it, and reading it may take extra steps with a screen reader.</li>
      </ul>
      <p>
        You do not need the chat to reach us. The &ldquo;Book a call&rdquo;
        button and the email address below do the same.
      </p>
    </>
  );
}
