"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import styles from "./KoruChatLauncher.module.css";

// The chat itself is fetched only when a visitor opens it, so a page carries
// the button and nothing else until then.
const KoruChat = dynamic(() => import("./KoruChat"), {
  ssr: false,
  loading: () => <p role="status" className={styles.launcher}>Opening chat…</p>,
});

export default function KoruChatLauncher({ endpoint }: { endpoint: string }) {
  const [open, setOpen] = useState(false);
  const [started, setStarted] = useState(false);
  return <>
    {started && <div hidden={!open}><KoruChat endpoint={endpoint} onClose={() => setOpen(false)} /></div>}
    {!open && <button type="button" className={styles.launcher} aria-expanded={open} onClick={() => { setStarted(true); setOpen(true); }}>Chat with Koru</button>}
  </>;
}
