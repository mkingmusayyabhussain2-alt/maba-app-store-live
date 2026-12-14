"use client";
import Link from "next/link";
export default function MabaIdPage() {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-10 text-center">
      <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full text-3xl font-extrabold text-white" style={{background:"linear-gradient(135deg,#38bdf8,#2563eb)"}}>M</div>
      <h1 className="mt-4 text-3xl font-extrabold">MABA ID</h1>
      <p className="mt-2 opacity-80">Hamari official ID — jaise Gmail hai, waise MABA ID. Ek ID, saari MABA apps mein login.</p>
      <p className="mt-3 text-lg font-bold">tumhara.naam@maba.id</p>
      <div className="mt-6 flex flex-col gap-3">
        <Link href="/account" className="btn-install rounded-full py-3 font-extrabold text-white">Apni MABA ID banao</Link>
        <Link href="/mail" className="glass rounded-full py-3 font-extrabold">MABA Mail kholo</Link>
      </div>
      <p className="mt-6 text-sm opacity-70">ID banane ke liye account banao, username chuno — wahi tumhari MABA ID hogi. Premium ID jald aa rahi hai.</p>
    </main>
  );
}
