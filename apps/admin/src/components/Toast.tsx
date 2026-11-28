import { useEffect, useState } from "react";

type Kind = "ok" | "error";
type Msg = { id: number; text: string; kind: Kind };

const listeners = new Set<(m: Msg) => void>();
let seq = 0;

/** Show a short status message from anywhere in the app. */
export function notify(text: string, kind: Kind = "ok") {
  const m = { id: ++seq, text, kind };
  listeners.forEach((l) => l(m));
}

export function Toaster() {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  useEffect(() => {
    const add = (m: Msg) => {
      setMsgs((xs) => [...xs, m]);
      setTimeout(() => setMsgs((xs) => xs.filter((x) => x.id !== m.id)), m.kind === "error" ? 6000 : 2500);
    };
    listeners.add(add);
    return () => void listeners.delete(add);
  }, []);
  return (
    <div className="toasts" role="status" aria-live="polite">
      {msgs.map((m) => (
        <div key={m.id} className={`toast ${m.kind}`}>{m.text}</div>
      ))}
    </div>
  );
}
