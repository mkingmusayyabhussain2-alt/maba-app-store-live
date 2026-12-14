"use client";
import { useEffect, useState } from "react";

type Mail = { id: number; from_username?: string; to_username?: string; subject: string; body: string; created_at: string };

export default function MailPage() {
  const [mabaId, setMabaId] = useState("");
  const [inbox, setInbox] = useState<Mail[]>([]);
  const [sent, setSent] = useState<Mail[]>([]);
  const [tab, setTab] = useState<"inbox" | "sent" | "new">("inbox");
  const [to, setTo] = useState(""); const [subject, setSubject] = useState(""); const [body, setBody] = useState("");
  const [msg, setMsg] = useState("");

  const load = () => fetch("/api/mail").then(r => r.json()).then(d => {
    if (d.ok) { setMabaId(d.mabaId); setInbox(d.inbox); setSent(d.sent); }
    else setMsg(d.error || "Login karo pehle.");
  }).catch(() => setMsg("Masla ho gaya."));
  useEffect(() => { load(); }, []);

  const send = async () => {
    const r = await fetch("/api/mail", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ to, subject, body }) });
    const d = await r.json();
    if (d.ok) { setMsg("Mail bhej di gayi!"); setTo(""); setSubject(""); setBody(""); setTab("sent"); load(); }
    else setMsg(d.error || "Nahi gayi.");
  };

  const list = tab === "inbox" ? inbox : sent;
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-6">
      <h1 className="text-2xl font-extrabold">MABA Mail</h1>
      {mabaId ? <p className="mt-1 text-sm opacity-80">Tumhari MABA ID: <b>{mabaId}</b></p> : null}
      <div className="mt-4 flex gap-2">
        {(["inbox", "sent", "new"] as const).map(t => (
          <button key={t} onClick={() => setTab(t)} className="rounded-full px-4 py-2 text-sm font-bold" style={{ background: tab === t ? "#0ea5e9" : "rgba(255,255,255,.12)", color: "#fff" }}>
            {t === "inbox" ? "Inbox" : t === "sent" ? "Bheji hui" : "Nayi Mail"}
          </button>
        ))}
      </div>
      {msg ? <p className="mt-3 text-sm font-semibold">{msg}</p> : null}
      {tab === "new" ? (
        <div className="mt-4 flex flex-col gap-3">
          <input value={to} onChange={e => setTo(e.target.value)} placeholder="Kis ko? naam@maba.id" className="rounded-2xl px-4 py-3 text-black" />
          <input value={subject} onChange={e => setSubject(e.target.value)} placeholder="Subject" className="rounded-2xl px-4 py-3 text-black" />
          <textarea value={body} onChange={e => setBody(e.target.value)} placeholder="Paigham likho..." rows={5} className="rounded-2xl px-4 py-3 text-black" />
          <button onClick={send} className="btn-install rounded-full py-3 font-extrabold text-white">Bhejo</button>
        </div>
      ) : (
        <div className="mt-4 flex flex-col gap-3">
          {list.length === 0 ? <p className="opacity-70">Abhi koi mail nahi.</p> : list.map(m => (
            <div key={m.id} className="glass rounded-3xl p-4">
              <p className="text-sm font-bold">{tab === "inbox" ? `From: ${m.from_username}@maba.id` : `To: ${m.to_username}@maba.id`}</p>
              {m.subject ? <p className="font-extrabold">{m.subject}</p> : null}
              <p className="mt-1 whitespace-pre-wrap text-sm">{m.body}</p>
              <p className="mt-2 text-xs opacity-60">{new Date(m.created_at).toLocaleString()}</p>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
