import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { ArrowUpRight, Globe } from "lucide-react";
import { useReadyGuest, guestPortrait } from "@/lib/uno/guest";
import { useLanguage } from "@/lib/uno/i18n";
import { PlayerAvatar } from "@/components/uno/PlayerAvatar";
import { ProfileDialog } from "@/components/uno/ProfileDialog";
import { Dialog } from "@/components/ui/dialog";
import { DosLogo } from "@/components/dos/DosLogo";
import "@/components/universe/universe-background.css";
export const Route=createFileRoute("/")({component:GamePicker,head:()=>({meta:[{title:"UNO Universe"},{name:"description",content:"Jogue diferentes versões do UNO"},{property:"og:title",content:"UNO Universe"},{property:"og:description",content:"Jogue diferentes versões do UNO"}]})});

// Each card carries its own accent colour (an "r g b" triplet) and entrance delay.
const cardStyle=(rgb:string,delay:number)=>({"--accent":rgb,"--d":delay+"ms"} as CSSProperties);
const delay=(ms:number)=>({"--d":ms+"ms"} as CSSProperties);
// The pointer position drives a soft spotlight on whichever card is under the cursor.
function trackSpotlight(e:PointerEvent<HTMLElement>){
  const card=(e.target as HTMLElement).closest<HTMLElement>(".universe-card");
  if(!card)return;
  const r=card.getBoundingClientRect();
  card.style.setProperty("--mx",`${e.clientX-r.left}px`);
  card.style.setProperty("--my",`${e.clientY-r.top}px`);
}

function GamePicker(){
  const {guest}=useReadyGuest();const {language,toggleLanguage}=useLanguage();
  const en=language==="en";const [profile,setProfile]=useState(false);
  return <div className="universe-hall relative isolate min-h-dvh overflow-x-clip bg-[#08080a] text-white">
    <div className="universe-backdrop" aria-hidden="true"><div className="universe-stars"/><img className="universe-black-hole" src="/universe-black-hole.svg" alt="" draggable={false}/></div>
    <header className="universe-header relative z-10">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-4 sm:px-8 sm:py-5">
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3"><span className="universe-mark shrink-0" aria-hidden/><span className="whitespace-nowrap font-display text-[0.72rem] font-bold tracking-[0.24em] sm:text-sm sm:tracking-[0.28em]">UNO UNIVERSE</span></div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={toggleLanguage} className="universe-chip h-10 gap-1.5 px-3 text-xs font-bold tracking-[0.14em]" aria-label={en?"Mudar para português":"Switch to English"}><Globe className="size-3.5 opacity-70" aria-hidden/>{en?"PT":"EN"}</button>
          <button type="button" onClick={()=>setProfile(true)} className="universe-chip h-10 shrink-0 gap-2 pl-1 pr-1 sm:pr-3.5"><PlayerAvatar id={guest.guest_id} name={guest.nickname} size="sm" portrait={guestPortrait(guest)}/><span className="sr-only sm:not-sr-only sm:max-w-36 sm:truncate sm:text-sm sm:font-semibold">{guest.nickname}</span></button>
        </div>
      </div>
    </header>
    <main className="relative mx-auto max-w-6xl px-5 pb-20 pt-10 sm:px-8 sm:pt-20">
      <section className="max-w-2xl">
        <p className="universe-rise universe-eyebrow" style={delay(0)}><span className="universe-eyebrow-dot" aria-hidden/>{en?"Your game library":"Sua biblioteca de jogos"}</p>
        <h1 className="universe-rise mt-5 font-display text-[2.55rem] font-extrabold leading-[1.04] tracking-[-0.04em] sm:text-7xl" style={delay(80)}>{en?"What are we":"Qual vamos"}<br/><span className="universe-chrome">{en?"playing today?":"jogar hoje?"}</span></h1>
        <p className="universe-rise mt-5 max-w-md text-base leading-relaxed text-white/65 sm:text-lg" style={delay(160)}>{en?"Choose a game and invite your friends.":"Escolha um jogo e desafie seus amigos."}</p>
      </section>
      <div className="universe-rise mt-12 flex items-center gap-4 sm:mt-16" style={delay(220)}>
        <h2 className="font-sans text-[0.7rem] font-bold uppercase tracking-[0.32em] text-white/55">{en?"Games":"Jogos"}</h2>
        <span className="h-px flex-1 bg-gradient-to-r from-white/15 to-transparent" aria-hidden/>
      </div>
      <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6" onPointerMove={trackSpotlight}>
        <Link to="/uno" aria-label="UNO Pro" className="universe-card universe-rise group" style={cardStyle("124 98 255",280)}>
          <GameCardBody art={<img src="/logo-uno-pro.webp" alt="UNO Pro" className="universe-card-logo" draggable={false}/>}/>
        </Link>
        <Link to="/dos" search={{}} aria-label="DOS Pro" className="universe-card universe-rise group" style={cardStyle("249 115 22",340)}>
          <GameCardBody art={<DosLogo className="universe-card-logo"/>}/>
        </Link>
        <Link to="/no-mercy" search={{}} aria-label="UNO No Mercy" className="universe-card universe-rise group" style={cardStyle("225 29 72",400)}>
          <GameCardBody art={<img src="/logo-uno-no-mercy.webp" alt="UNO No Mercy" className="universe-card-logo" draggable={false}/>}/>
        </Link>
        <Link to="/detetives" search={{}} aria-label="Detetives" className="universe-card universe-rise group" style={cardStyle("212 168 75",460)}>
          <GameCardBody art={<img src="/logo-detetives.webp" alt="Detetives" className="universe-card-logo" draggable={false}/>}/>
        </Link>
        <Link to="/apocalipse" search={{}} aria-label="Apocalipse Z" className="universe-card universe-rise group" style={cardStyle("162 230 66",520)}>
          <GameCardBody art={<img src="/logo-apocalipse.webp" alt="Apocalipse Z" className="universe-card-logo universe-logo-az" draggable={false}/>}/>
        </Link>
      </div>
      <p className="mt-14 flex items-center justify-center gap-3 text-center text-[0.68rem] font-semibold uppercase tracking-[0.3em] text-white/40"><span className="h-px w-8 bg-white/15" aria-hidden/>{en?"More games coming":"Mais jogos futuramente"}<span className="h-px w-8 bg-white/15" aria-hidden/></p>
    </main>
    <Dialog open={profile} onOpenChange={setProfile}>{profile&&<ProfileDialog onClose={()=>setProfile(false)}/>}</Dialog>
  </div>;
}

// Cards show only the game's logo (no text) on a lit stage; the arrow chip invites the click.
function GameCardBody({art,badge,playable=true}:{art:ReactNode;badge?:ReactNode;playable?:boolean}){
  return <div className="universe-card-stage">
    <div className="universe-card-glow" aria-hidden/>
    {badge}
    <div className="universe-card-art">{art}</div>
    {playable&&<span className="universe-cta" aria-hidden><ArrowUpRight className="size-4"/></span>}
  </div>;
}

