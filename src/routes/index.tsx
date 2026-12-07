import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { UserRound } from "lucide-react";
import { useReadyGuest, guestPortrait } from "@/lib/uno/guest";
import { useLanguage } from "@/lib/uno/i18n";
import { PlayerAvatar } from "@/components/uno/PlayerAvatar";
import { ProfileDialog } from "@/components/uno/ProfileDialog";
import { Dialog } from "@/components/ui/dialog";
import { DosLogo } from "@/components/dos/DosLogo";
import "@/components/universe/universe-background.css";
export const Route=createFileRoute("/")({component:GamePicker,head:()=>({meta:[{title:"UNO Universe"},{name:"description",content:"Jogue diferentes versões do UNO"},{property:"og:title",content:"UNO Universe"},{property:"og:description",content:"Jogue diferentes versões do UNO"}]})});
function GamePicker(){
  const {guest,isDev}=useReadyGuest();const {language,toggleLanguage}=useLanguage();
  const en=language==="en";const [profile,setProfile]=useState(false);
  return <div className="universe-hall relative isolate min-h-dvh bg-[#08080a] text-white">
    <div className="universe-backdrop" aria-hidden="true"><img className="universe-black-hole" src="/universe-black-hole.svg" alt="" draggable={false}/></div>
    <header className="relative mx-auto flex max-w-6xl items-center justify-between border-b border-white/10 px-5 py-5 sm:px-8">
      <div className="flex items-center gap-2 text-sm font-extrabold tracking-[0.23em]">UNO UNIVERSE</div>
      <div className="flex items-center gap-2"><button onClick={toggleLanguage} className="rounded-xl border border-white/15 px-3 py-2 text-sm">{en?"PT":"EN"}</button>
        <button onClick={()=>setProfile(true)} className="flex items-center gap-2 rounded-full border border-white/20 bg-white/5 p-1.5 pr-3"><PlayerAvatar id={guest.guest_id} name={guest.nickname} size="sm" portrait={guestPortrait(guest)}/><span className="max-w-32 truncate text-sm">{guest.nickname}</span><UserRound className="hidden size-4 sm:block"/></button></div>
    </header>
    <main className="relative mx-auto max-w-5xl px-5 pb-16 pt-12 sm:px-8 sm:pt-20">
      <p className="text-xs font-semibold uppercase tracking-[0.3em] text-white/70">{en?"Your game library":"Sua biblioteca de jogos"}</p>
      <h1 className="mt-3 text-4xl font-black tracking-tight sm:text-6xl">{en?"What are we playing?":"Qual vamos jogar hoje?"}</h1>
      <p className="mt-4 max-w-xl text-base text-white/80">{en?"Choose a game and invite your friends.":"Escolha um jogo e desafie seus amigos."}</p>
      <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        <Link to="/uno" aria-label="UNO Pro" className="group relative overflow-hidden rounded-[2rem] border border-white/15 bg-gradient-to-br from-[#14172b] via-[#24204d] to-[#3c2870] p-6 shadow-2xl transition hover:-translate-y-1 hover:border-violet-300/60 focus-visible:outline-2 focus-visible:outline-white sm:p-8">
          <div className="absolute -right-20 -top-20 size-72 rounded-full bg-indigo-500/20 blur-3xl" aria-hidden/>
          <div className="relative flex h-44 items-center justify-center sm:h-52"><img src="/logo-uno-pro.webp" alt="UNO Pro" className="h-full w-full object-contain drop-shadow-2xl"/></div>
        </Link>
        <Link to="/no-mercy" search={{}} aria-label="UNO No Mercy" className="relative overflow-hidden rounded-[2rem] border border-red-800/70 bg-gradient-to-br from-[#0c0708] via-[#30080b] to-[#760b15] p-6 shadow-2xl sm:p-8 group transition hover:-translate-y-1 hover:border-red-400/70 focus-visible:outline-2 focus-visible:outline-white">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_65%_35%,#bc192033,transparent_65%)]" aria-hidden/>
          <div className="relative flex h-44 flex-col items-center justify-center gap-2 sm:h-52"><img src="/logo-uno-no-mercy.webp" alt="" className="min-h-0 w-full flex-1 object-contain drop-shadow-2xl rounded-2xl"/><span className="shrink-0 text-center font-black uppercase tracking-wide text-white">UNO No Mercy</span></div>
        </Link>
        {isDev ? (
          <Link to="/dos" aria-label="DOS Pro" className="relative overflow-hidden rounded-[2rem] border border-white/15 bg-gradient-to-br from-[#281111] via-[#581a14] to-[#872d12] p-6 shadow-2xl sm:p-8 group transition hover:-translate-y-1 hover:border-orange-300/60 focus-visible:outline-2 focus-visible:outline-white">
            <DosComingSoon en={en}/>
          </Link>
        ) : (
          <div role="group" aria-label={en?"DOS Pro — Coming soon":"DOS Pro — Em Breve"} className="relative overflow-hidden rounded-[2rem] border border-white/15 bg-gradient-to-br from-[#281111] via-[#581a14] to-[#872d12] p-6 shadow-2xl sm:p-8 cursor-not-allowed">
            <DosComingSoon en={en}/>
          </div>
        )}
      </div>
      <p className="mt-9 text-center text-xs uppercase tracking-[0.24em] text-white/40">{en?"More games coming":"Mais jogos futuramente"}</p>
    </main>
    <Dialog open={profile} onOpenChange={setProfile}>{profile&&<ProfileDialog onClose={()=>setProfile(false)}/>}</Dialog>
  </div>;
}

function DosComingSoon({en}:{en:boolean}){
  return <>
    <div className="absolute -right-20 -top-20 size-72 rounded-full bg-orange-500/30 blur-3xl" aria-hidden/>
    <div className="relative flex h-44 items-center justify-center sm:h-52"><DosLogo className="h-full w-full"/></div>
    <div className="pointer-events-none absolute inset-x-0 top-0 z-10 bg-black/75 py-1.5 text-center text-xs font-bold uppercase tracking-[0.22em] text-white backdrop-blur-sm">{en?"Coming soon":"Em Breve"}</div>
  </>;
}
