"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { BOOKING_URL, CONTACT_EMAIL } from "../lib/site";
import styles from "./KoruChat.module.css";

type Action = "services" | "snapshot" | "booking" | "email" | "summary";
type Entry =
  | { kind: "message"; speaker: "Koru" | "You"; text: string; actions?: Action[]; sources?: {title: string; url: string}[]; responseId?: string }
  | { kind: "booking" | "email" | "summary" };
type Note = { name: string; email: string; organization: string; message: string };
const blankNote: Note = { name: "", email: "", organization: "", message: "" };
const labels: Record<Action, string> = {
  services: "Explore services", snapshot: "See the Snapshot", booking: "Find a time", email: "Email Barry", summary: "Email me this summary",
};
const intro: Entry = {
  kind: "message", speaker: "Koru",
  text: "Hi, I’m Koru’s website assistant. I can explain what we do, help you find a starting point, or connect you with Barry Harris.",
  actions: ["services", "booking", "email", "summary"],
};
const calendarEmbed = "https://calendar.google.com/calendar/appointments/schedules/AcZssZ1bMDGjUgIpUBiv0DdpERe5uF4AJP2Xl1rL3q3bxxgW3uX9sldMIEC4W0yd7x5KDOMGVEdeLpOP?gv=true";

function answer(question: string): { text: string; actions?: Action[]; open?: Action } {
  if (/my (aid|award|fafsa|refund|eligibility|student id)|do i qualify|my.*appeal/i.test(question)) {
    return { text: "For a personal aid question, contact your college’s financial aid office. Please keep student IDs, records, and financial details out of this chat." };
  }
  if (/book a|schedule|appointment|available time|find a time/i.test(question)) {
    return { text: "Here’s Barry’s booking calendar. Choose a time that works for you.", open: "booking" };
  }
  if (/recap|summary|brochure|email me/i.test(question)) {
    return { text: "Here’s a brochure-style summary you can review before sending it to yourself.", open: "summary" };
  }
  if (/email|send.*message|more information|contact|connect/i.test(question)) {
    return { text: "Tell Barry what you’re working on and how he can reach you. You can review the note before sending.", open: "email" };
  }
  if (/cost|pricing|price|quote|how much/i.test(question)) {
    return { text: "Koru scopes fixed-price projects around the outcome. Barry can discuss a quote once he knows the system and workflow you want to address.", actions: ["booking", "email"] };
  }
  if (/snapshot|readiness|where.*start|2027/i.test(question)) {
    return { text: "The Aid Year Readiness Snapshot checks your configuration across seven aid areas. You get prioritized findings with evidence, a walkthrough, and a plan for what to fix first. Want to talk through one workflow with Barry?", actions: ["booking", "email"] };
  }
  if (/service|what.*koru|what.*do|financial aid|peoplesoft/i.test(question)) {
    return { text: "Koru helps financial aid offices review, fix, and document how their student systems are configured. Its four services are the Aid Year Readiness Snapshot, Aid System Review and Fixes, AI Strategic Planning, and Training for Financial Aid Staff.", actions: ["snapshot", "booking", "email"] };
  }
  return { text: "That’s a good question to bring to Barry. Tell him which system or workflow you’re looking at, and he can help you figure out the next step.", actions: ["booking", "email"] };
}

type Reply = { answer: string; responseId: string; action: "none" | "booking" | "email" | "summary"; sources: {title: string; url: string}[] };

type Summary = { anchor: number; html: string };
type VoiceLevel = "natural" | "boost";

export default function KoruChat({ endpoint, onClose, demoSummary, localTest = false }: { endpoint?: string; onClose?: () => void; demoSummary?: string; localTest?: boolean }) {
  const [entries, setEntries] = useState<Entry[]>([intro]);
  const [input, setInput] = useState("");
  const [note, setNote] = useState<Note>(blankNote);
  const [reviewing, setReviewing] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [summaryEmail, setSummaryEmail] = useState("");
  const [summarySent, setSummarySent] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [slots, setSlots] = useState<string[]>([]);
  const [slot, setSlot] = useState("");
  const [booked, setBooked] = useState(false);
  const [recording, setRecording] = useState(false);
  const [preparingAudio, setPreparingAudio] = useState<string | null>(null);
  const [playback, setPlayback] = useState<{ responseId: string; url: string } | null>(null);
  const [playingAudio, setPlayingAudio] = useState<string | null>(null);
  const [voiceLevel, setVoiceLevel] = useState<VoiceLevel>("natural");
  const player = useRef<HTMLAudioElement>(null);
  const speaker = useRef<AudioContext | null>(null);
  const activeSound = useRef<AudioBufferSourceNode | null>(null);
  const latestClip = useRef<{ responseId: string; level: VoiceLevel; audio: Blob } | null>(null);
  const [canRecord, setCanRecord] = useState(false);
  const session = useRef("");
  const generation = useRef(0);
  const audio = useRef<{ recorder: MediaRecorder; timer: ReturnType<typeof setTimeout> } | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const reviewHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (entries.length > 1) end.current?.scrollIntoView({ block: "nearest" });
  }, [entries.length]);

  useEffect(() => {
    if (reviewing) reviewHeading.current?.focus();
  }, [reviewing]);

  useEffect(() => {
    setCanRecord("MediaRecorder" in window && !!navigator.mediaDevices?.getUserMedia);
    return () => {
      generation.current += 1;
      if (audio.current) {
        clearTimeout(audio.current.timer);
        audio.current.recorder.stream.getTracks().forEach((track) => track.stop());
      }
      const context = speaker.current;
      speaker.current = null;
      if (context && context.state !== "closed") void context.close().catch(() => {});
    };
  }, []);

  useEffect(() => {
    if (playback) return () => URL.revokeObjectURL(playback.url);
  }, [playback]);

  async function request<T>(path: string, payload?: object | Blob, format: "json" | "audio" = "json"): Promise<T> {
    async function send<R>(route: string, chat?: string): Promise<R> {
      const isAudio = payload instanceof Blob && route === path;
      const response = await fetch(endpoint + route, {
        method: "POST", headers: {
          "Content-Type": isAudio ? payload.type : "application/json",
          ...(chat ? { "X-Koru-Chat": chat } : {}),
        },
        body: route === path && isAudio ? payload : JSON.stringify(route === path ? payload ?? {} : {}),
      });
      if (response.ok && format === "audio" && route === path) return await response.blob() as R;
      const result = await response.json().catch(() => null);
      if (!response.ok || !result) throw new Error(result?.error || "Koru chat is temporarily unavailable.");
      return result;
    }
    if (!session.current) session.current = (await send<{ chat: string }>("/session")).chat;
    return send<T>(path, session.current);
  }

  async function run(task: () => Promise<void>) {
    if (working || recording) return;
    setWorking(true);
    setError("");
    try { await task(); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "Please try again."); }
    finally { setWorking(false); }
  }

  function openCard(kind: "booking" | "email" | "summary", current: Entry[]) {
    return [...current.filter((entry) => entry.kind !== kind), { kind }] as Entry[];
  }

  async function getSlots() {
    const result = await request<{ slots: string[] }>("/slots");
    setSlots(result.slots);
    setSlot("");
  }

  async function show(kind: "booking" | "email" | "summary") {
    if (working || recording) return;
    setEntries((current) => openCard(kind, current));
    if (endpoint && kind === "booking" && !booked) await run(getSlots);
    if (kind === "summary" && !summarySent) {
      setSummary(null);
      if (endpoint) await run(async () => { setSummary(await request<Summary>("/summary-preview")); });
      else if (demoSummary) setSummary({ anchor: 0, html: demoSummary });
    }
  }

  async function submit(question: string) {
    if (endpoint) {
      await run(async () => {
        setEntries((current) => [...current, { kind: "message", speaker: "You", text: question }]);
        setInput("");
        const result = await request<Reply>("/message", { message: question });
        setEntries((current) => [...current, {
          kind: "message", speaker: "Koru", text: result.answer,
          actions: result.action === "none" ? [] : [result.action], sources: result.sources, responseId: result.responseId,
        }]);
      });
      return;
    }
    const response = answer(question);
    if (response.open === "summary" && demoSummary && !summarySent) setSummary({ anchor: 0, html: demoSummary });
    setEntries((current) => [
      ...current.filter((entry) => entry.kind === "message" || entry.kind !== response.open),
      { kind: "message", speaker: "You", text: question },
      { kind: "message", speaker: "Koru", text: response.text, actions: response.actions },
      ...(response.open === "booking" || response.open === "email" || response.open === "summary" ? [{ kind: response.open }] : []),
    ]);
    setInput("");
  }

  async function record() {
    if (audio.current) {
      audio.current.recorder.stop();
      return;
    }
    if (working || recording) return;
    const currentGeneration = generation.current;
    setError("");
    setRecording(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (generation.current !== currentGeneration) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      let recorder: MediaRecorder;
      try { recorder = new MediaRecorder(stream); }
      catch (error) { stream.getTracks().forEach((track) => track.stop()); throw error; }
      const chunks: Blob[] = [];
      recorder.ondataavailable = ({ data }) => { if (data.size) chunks.push(data); };
      recorder.onstop = async () => {
        clearTimeout(audio.current?.timer);
        stream.getTracks().forEach((track) => track.stop());
        audio.current = null;
        setRecording(false);
        if (generation.current !== currentGeneration) return;
        setWorking(true);
        try {
          const result = await request<{ text: string }>("/transcribe", new Blob(chunks, { type: recorder.mimeType }));
          if (generation.current === currentGeneration) setInput(result.text);
        } catch (failure) { setError(failure instanceof Error ? failure.message : "Couldn’t transcribe this recording."); }
        finally { setWorking(false); }
      };
      recorder.start();
      audio.current = { recorder, timer: setTimeout(() => { if (recorder.state === "recording") recorder.stop(); }, 25_000) };
    } catch {
      setRecording(false);
      setError("Microphone access is unavailable. You can still type your question.");
    }
  }

  function stopListening() {
    player.current?.pause();
    if (activeSound.current) {
      activeSound.current.onended = null;
      activeSound.current.stop();
      activeSound.current.disconnect();
      activeSound.current = null;
    }
    setPlayingAudio(null);
  }

  async function listen(responseId: string) {
    if (preparingAudio || working || recording) return;
    if (playingAudio === responseId) {
      stopListening();
      return;
    }

    // Start the audio context while the click still counts as a user gesture.
    let context: AudioContext | null = null;
    try {
      if (!speaker.current || speaker.current.state === "closed") speaker.current = new AudioContext();
      context = speaker.current;
      if (context.state !== "running") void context.resume().catch(() => {});
    } catch {
      context = null;
    }

    stopListening();
    setError("");
    setPreparingAudio(responseId);
    const currentGeneration = generation.current;
    try {
      const clip = latestClip.current?.responseId === responseId && latestClip.current.level === voiceLevel
        ? latestClip.current.audio : await request<Blob>("/speak", { responseId, level: voiceLevel }, "audio");
      if (generation.current !== currentGeneration) return;
      latestClip.current = { responseId, level: voiceLevel, audio: clip };

      if (context?.state === "running") {
        try {
          const buffer = await context.decodeAudioData(await clip.arrayBuffer());
          if (generation.current !== currentGeneration) return;
          const sound = context.createBufferSource();
          sound.buffer = buffer;
          sound.connect(context.destination);
          sound.onended = () => {
            sound.disconnect();
            if (activeSound.current === sound) {
              activeSound.current = null;
              setPlayingAudio(null);
            }
          };
          sound.start();
          activeSound.current = sound;
          setPlayback(null);
          setPlayingAudio(responseId);
          return;
        } catch {
          // An explicit click on the media player can still work.
        }
      }

      setPlayback({ responseId, url: URL.createObjectURL(clip) });
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Couldn’t prepare the audio.");
    } finally {
      setPreparingAudio(null);
    }
  }

  function compose(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setReviewing(true);
  }

  return (
    <section className={endpoint && !localTest ? styles.live : styles.page}>
      <div className={styles.chat} aria-label="Koru chat preview">
        <header className={styles.header}>
          <div><h1>Chat with Koru</h1><p>{localTest ? "Local test · Live Luna · Booking and email simulated" : endpoint ? "Koru AI website assistant" : "Local preview · Email delivery is disabled"}</p></div>
          <button type="button" disabled={working || recording || !!preparingAudio} onClick={() => {
            stopListening(); setPlayback(null); latestClip.current = null; session.current = ""; setSlots([]); setSlot(""); setBooked(false); setError("");
            setEntries([intro]); setInput(""); setNote(blankNote); setReviewing(false); setSubmitted(false);
            setSummary(null); setSummaryEmail(""); setSummarySent(false);
          }}>Start over</button>{onClose && <button type="button" disabled={recording || !!preparingAudio} onClick={() => { stopListening(); onClose(); }}>Close</button>}
        </header>
        <div className={styles.thread} role="log" aria-label="Conversation">
          {entries.map((entry, index) => {
            if (entry.kind === "message") return (
              <div className={entry.speaker === "You" ? styles.visitor : styles.reply} key={index}>
                <b>{entry.speaker}</b><p>{entry.text}</p>
                {!!entry.sources?.length && <ul className={styles.sources}>{entry.sources.map((source) => <li key={source.url}><a href={source.url} target="_blank" rel="noreferrer">{source.title}</a></li>)}</ul>}
                {endpoint && entry.responseId && <>
                  <button type="button" disabled={!!preparingAudio || working || recording} onClick={() => listen(entry.responseId!)}>
                    {preparingAudio === entry.responseId ? "Preparing audio…" : playingAudio === entry.responseId ? "Stop audio" : "Read aloud"}
                  </button>
                  {playingAudio === entry.responseId && <span className={styles.audioStatus} role="status">Playing reply</span>}
                  {playback && playback.responseId === entry.responseId && <>
                    <p className={styles.audioStatus} role="status">Press Play to listen in this browser.</p>
                    <audio ref={player} controls preload="auto" src={playback.url} aria-label="Koru reply audio"
                      onError={() => setError("The browser couldn’t play this clip. Try Read aloud in your regular browser.")} />
                  </>}
                </>}
                {!!entry.actions?.length && <div className={styles.actions}>
                  {entry.actions.map((action) => <button key={action} type="button" disabled={working || recording} onClick={() => action === "summary" || (endpoint && (action === "booking" || action === "email")) ? show(action) : submit({services:"What services does Koru offer?",snapshot:"What is the Snapshot?",booking:"Find a time with Barry",email:"Email Barry"}[action])}>{labels[action]}</button>)}
                </div>}
              </div>
            );
            if (entry.kind === "booking") return (
              <section className={styles.card} key="booking" aria-label="Book a call">
                <h2>Book a call with Barry</h2>
                {endpoint ? booked ? <p role="status">{localTest ? "Booking test passed. No appointment was created." : "Your call is booked. Check your email for the Google Calendar invitation."}</p> : <>
                  <p>Choose a 30-minute call. Times appear in your device’s time zone.</p>
                  {slots.length ? <form className={styles.form} onSubmit={(event) => {
                    event.preventDefault();
                    void run(async () => { await request("/booking", { name: note.name, email: note.email, start: slot, confirm: true }); setBooked(true); });
                  }}>
                    <label>Available times<select required value={slot} onChange={(event) => setSlot(event.target.value)}>
                      <option value="">Choose a time</option>
                      {slots.map((time) => <option value={time} key={time}>{new Intl.DateTimeFormat(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "numeric", timeZoneName: "short" }).format(new Date(time))}</option>)}
                    </select></label>
                    <label>Name<input required autoComplete="name" maxLength={100} value={note.name} onChange={(event) => setNote({...note, name: event.target.value})} /></label>
                    <label>Work email<input type="email" required autoComplete="email" maxLength={254} value={note.email} onChange={(event) => setNote({...note, email: event.target.value})} /></label>
                    <button className={styles.primary} disabled={working || recording} type="submit">Confirm booking</button>
                  </form> : <p>{working ? "Checking availability…" : "No times are showing. You can email Barry to ask about availability."}</p>}
                  <button type="button" disabled={working || recording} onClick={() => run(getSlots)}>Refresh times</button>
                </> : <>
                <p>Google Calendar handles booking and sends the confirmation.</p>
                <iframe title="Barry Harris’s Google Calendar appointment schedule" src={calendarEmbed} referrerPolicy="no-referrer" />
                <a href={BOOKING_URL} target="_blank" rel="noreferrer">Open Google Calendar separately</a></>}
              </section>
            );
            if (entry.kind === "summary") return (
              <section className={styles.card} key="summary" aria-label="Summary email">
                <h2>Your email summary</h2>
                {summarySent ? <p role="status">{endpoint && !localTest ? "Your Koru summary was sent. Check your inbox." : "Preview complete. No email was sent."}</p>
                  : summary ? <>
                    <iframe className={styles.summaryFrame} title="Koru brochure email preview" sandbox="" srcDoc={summary.html} />
                    <form className={styles.form} onSubmit={(event) => {
                      event.preventDefault();
                      if (endpoint) void run(async () => {
                        await request("/summary", { email: summaryEmail, anchor: summary.anchor, confirm: true });
                        setSummarySent(true);
                      });
                      else setSummarySent(true);
                    }}>
                      <label>Your email address<input type="email" autoComplete="email" maxLength={254} required value={summaryEmail} onChange={(event) => setSummaryEmail(event.target.value)} /></label>
                      <button type="submit" className={styles.primary} disabled={working || recording}>{endpoint ? "Send summary to me" : "Preview confirmation"}</button>
                    </form>
                  </> : <p>{working ? "Preparing your summary…" : "Open the summary again to try a new preview."}</p>}
              </section>
            );
            return (
              <section className={styles.card} key="email">
                {submitted ? endpoint ? <p role="status">{localTest ? "Inquiry test passed. No email was sent." : "Your note was sent to Koru."}</p> : <p role="status">Preview complete. No email was sent. <button type="button" onClick={() => { setSubmitted(false); setReviewing(false); }}>Edit your note</button></p>
                  : reviewing ? <>
                    <h2 tabIndex={-1} ref={reviewHeading}>Review your email</h2>
                    <dl><dt>To</dt><dd>{CONTACT_EMAIL}</dd><dt>Reply to</dt><dd>{note.name} · {note.email}</dd>{note.organization && <><dt>Organization</dt><dd>{note.organization}</dd></>}</dl>
                    <p className={styles.note}>{note.message}</p>
                    <div className={styles.actions}><button type="button" onClick={() => setReviewing(false)}>Edit</button><button type="button" disabled={working || recording} className={styles.primary} onClick={() => endpoint ? run(async () => {
                      await request("/email", { ...note, confirm: true }); setSubmitted(true);
                    }) : setSubmitted(true)}>{endpoint ? "Send email" : "Preview confirmation"}</button></div>
                  </> : <>
                    <h2>Email Barry</h2><p>Keep student records, credentials, and financial details out of your note.</p>
                    <form onSubmit={compose} className={styles.form}>
                      <label>Name<input required autoComplete="name" maxLength={100} value={note.name} onChange={(event) => setNote({...note, name: event.target.value})} /></label>
                      <label>Work email<input type="email" required autoComplete="email" maxLength={254} value={note.email} onChange={(event) => setNote({...note, email: event.target.value})} /></label>
                      <label>Organization (optional)<input autoComplete="organization" maxLength={120} value={note.organization} onChange={(event) => setNote({...note, organization: event.target.value})} /></label>
                      <label>What would you like to discuss?<textarea rows={4} required maxLength={1800} value={note.message} onChange={(event) => setNote({...note, message: event.target.value})} /></label>
                      <button className={styles.primary} type="submit">Review email</button>
                    </form>
                  </>}
              </section>
            );
          })}
          <div ref={end} />
        </div>
        {endpoint && entries.some((entry) => entry.kind === "message" && entry.responseId) && (
          <label className={styles.voiceLevel}>Voice level
            <select value={voiceLevel} disabled={!!preparingAudio} onChange={(event) => {
              stopListening();
              setPlayback(null);
              setVoiceLevel(event.target.value === "boost" ? "boost" : "natural");
            }}>
              <option value="natural">Natural</option>
              <option value="boost">Boost</option>
            </select>
          </label>
        )}
        {localTest && <p className={styles.notice}>Use sample details. Luna replies are logged. Read aloud uses an AI-generated voice. <a href="http://127.0.0.1:3194/review" target="_blank" rel="noreferrer">Review test chats</a></p>}
        {endpoint && !localTest && <p className={styles.notice}>Chats may be reviewed to improve answers. Keep student records and sensitive details out of chat. Read aloud uses an AI-generated voice. <a href="/privacy/">Privacy</a></p>}
        {error && <p className={styles.notice} role="alert">{error}</p>}
        <form className={styles.composer} onSubmit={(event) => { event.preventDefault(); if (input.trim()) submit(input.trim()); }}>
          <input aria-label="Ask Koru a question" placeholder="Ask about Koru’s services…" maxLength={500} value={input} onChange={(event) => setInput(event.target.value)} />
          {endpoint && canRecord && <button type="button" disabled={working} onClick={record}>{recording ? "Stop recording" : "Microphone"}</button>}
          <button className={styles.primary} type="submit" disabled={!input.trim() || working || recording}>Send</button>
        </form>
      </div>
    </section>
  );
}
