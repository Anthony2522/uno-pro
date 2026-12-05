import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowRight, LayoutGrid, UserRound } from "lucide-react";
import { useReadyGuest, guestPortrait } from "@/lib/uno/guest";
import { useLanguage } from "@/lib/uno/i18n";
import { PlayerAvatar } from "@/components/uno/PlayerAvatar";
import { ProfileDialog } from "@/components/uno/ProfileDialog";
import { Dialog } from "@/components/ui/dialog";
import { DosLogo } from "@/components/dos/DosLogo";
export const Route=createFileRoute("/")({component:GamePicker,head:()=>({meta:[{title:"Escolha seu jogo — UNO Pro & DOS Pro"}]})});
function GamePicker(){
  const {guest}=useReadyGuest();const {language,toggleLanguage}=useLanguage();
  const en=language==="en";const [profile,setProfile]=useState(false);
  return <div className="min-h-dvh bg-[#0a0a0c] text-white" style={{backgroundImage:"radial-gradient(ellipse at 50% 0%,#34343b 0%,#121216 42%,#08080a 90%)"}}>
    <header className="mx-auto flex max-w-6xl items-center justify-between border-b border-white/10 px-5 py-5 sm:px-8">
      <div className="flex items-center gap-2 text-sm font-extrabold tracking-[0.23em]"><LayoutGrid className="size-5"/> CARD GAMES</div>
      <div className="flex items-center gap-2"><button onClick={toggleLanguage} className="rounded-xl border border-white/15 px-3 py-2 text-sm">{en?"PT":"EN"}</button>
        <button onClick={()=>setProfile(true)} className="flex items-center gap-2 rounded-full border border-white/20 bg-white/5 p-1.5 pr-3"><PlayerAvatar id={guest.guest_id} name={guest.nickname} size="sm" portrait={guestPortrait(guest)}/><span className="max-w-32 truncate text-sm">{guest.nickname}</span><UserRound className="hidden size-4 sm:block"/></button></div>
    </header>
    <main className="mx-auto max-w-5xl px-5 pb-16 pt-12 sm:px-8 sm:pt-20">
      <p className="text-xs font-semibold uppercase tracking-[0.3em] text-white/50">{en?"Your game library":"Sua biblioteca de jogos"}</p>
      <h1 className="mt-3 text-4xl font-black tracking-tight sm:text-6xl">{en?"What are we playing?":"Qual vamos jogar hoje?"}</h1>
      <p className="mt-4 max-w-xl text-base text-white/60">{en?"Choose a game and invite your friends.":"Escolha um jogo e desafie seus amigos."}</p>
      <div className="mt-10 grid gap-5 sm:grid-cols-2">
        <Link to="/uno" className="group relative overflow-hidden rounded-[2rem] border border-white/15 bg-gradient-to-br from-[#14172b] via-[#24204d] to-[#3c2870] p-6 shadow-2xl transition hover:-translate-y-1 hover:border-violet-300/60 focus-visible:outline-2 focus-visible:outline-white sm:p-8">
          <div className="absolute -right-20 -top-20 size-72 rounded-full bg-indigo-500/20 blur-3xl" aria-hidden/>
          <div className="relative flex h-44 items-center justify-center sm:h-52"><img src="/logo-uno-pro.webp" alt="UNO Pro" className="h-full w-full object-contain drop-shadow-2xl"/></div>
          <p className="mt-5 text-2xl font-black">UNO Pro</p><p className="mt-2 text-sm text-white/70">{en?"Expanded rules and exclusive cards.":"Regras expandidas e cartas exclusivas."}</p>
          <span className="mt-6 flex items-center justify-between rounded-xl bg-white px-4 py-3 font-bold text-black">{en?"Play UNO":"Jogar UNO"}<ArrowRight className="size-5 transition group-hover:translate-x-1"/></span>
        </Link>
        <Link to="/dos" className="group relative overflow-hidden rounded-[2rem] border border-white/15 bg-gradient-to-br from-[#281111] via-[#581a14] to-[#872d12] p-6 shadow-2xl transition hover:-translate-y-1 hover:border-orange-300/60 focus-visible:outline-2 focus-visible:outline-white sm:p-8">
          <div className="absolute -right-20 -top-20 size-72 rounded-full bg-orange-500/30 blur-3xl" aria-hidden/>
          <div className="relative flex h-44 items-center justify-center sm:h-52"><DosLogo className="h-full w-full"/></div>
          <p className="mt-5 text-2xl font-black">DOS Pro</p><p className="mt-2 text-sm text-white/70">{en?"Original DOS · Number combinations.":"DOS original · Combinações numéricas."}</p>
          <span className="mt-6 flex items-center justify-between rounded-xl bg-white px-4 py-3 font-bold text-black">{en?"Play DOS":"Jogar DOS"}<ArrowRight className="size-5 transition group-hover:translate-x-1"/></span>
        </Link>
      </div>
      <p className="mt-9 text-center text-xs uppercase tracking-[0.24em] text-white/40">{en?"More games coming":"Mais jogos futuramente"}</p>
    </main>
    <Dialog open={profile} onOpenChange={setProfile}>{profile&&<ProfileDialog onClose={()=>setProfile(false)}/>}</Dialog>
  </div>;
}