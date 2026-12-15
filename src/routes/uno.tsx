import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { AppHeader } from "@/components/uno/AppHeader";
import { CreateRoomDialog } from "@/components/uno/CreateRoomDialog";
import { JoinByCode } from "@/components/uno/JoinByCode";
import { PublicRooms } from "@/components/uno/PublicRooms";
import { UnoCard } from "@/components/uno/UnoCard";
import { LobbyHero } from "@/components/uno/LobbyHero";
import { api } from "@/lib/uno/api";
import { useReadyGuest } from "@/lib/uno/guest";
import { useLanguage } from "@/lib/uno/i18n";
import {getLocalMatch,getLocalSandbox,discardOfflineMatch,discardSandboxMatch,startLocalSandbox} from "@/lib/uno/offlineRuntime";

export const Route = createFileRoute("/uno")({
  head: () => ({
    meta: [
      { title: "Jogue UNO pro: o UNO melhorado" },
      { name: "description", content: "Joguem online ou contra bots" },
      { property: "og:title", content: "Jogue UNO pro: o UNO melhorado" },
      { property: "og:description", content: "Joguem online ou contra bots" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Home,
});

// Fanned hand shown on the start screen stage (back to front).
const HERO_FAN=["y9","gD","W4","bR","r7"];

function Home() {
  const { guest } = useReadyGuest();
  const {language}=useLanguage();
  const navigate=useNavigate();
  const [,refreshOffline]=useState(0);
  const localMatch=getLocalMatch();
  const sandbox=getLocalSandbox();
  const [createOpen, setCreateOpen] = useState(false);
  const [offlineCreateOpen,setOfflineCreateOpen]=useState(false);
  const [activeRoom, setActiveRoom] = useState<string | null>(null);
  const codeRef = useRef<HTMLInputElement>(null);
  const roomsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setActiveRoom(null);
    if (guest.localOnly) return;
    api.whoami(guest.token).then((w) => setActiveRoom(w.room_code)).catch(() => {});
  }, [guest.token, guest.localOnly]);

  return (
    <div className="min-h-dvh">
      <AppHeader />
      <main className="mx-auto max-w-6xl px-4 pb-16 pt-6 sm:px-6 sm:pt-10">
        <Link to="/" className="group mb-5 inline-flex min-h-11 items-center gap-2.5 rounded-full py-1 pr-3 text-sm font-semibold text-white/70 transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan"><span className="grid size-8 place-items-center rounded-full border border-white/15 bg-white/5 transition group-hover:-translate-x-0.5 group-hover:border-white/30" aria-hidden><ArrowLeft className="size-4"/></span>{language==="en"?"Choose another game":"Escolher outro jogo"}</Link>
        <LobbyHero nickname={guest.nickname}
          variant="pro"
          art={<>{HERO_FAN.map((card,i)=><div key={card} className="pro-fan-card" style={{"--i":i-2} as CSSProperties}><UnoCard card={card} size="lg" className="animate-float" rotate={0}/></div>)}</>}
          onCreate={()=>setCreateOpen(true)} onJoin={()=>{roomsRef.current?.scrollIntoView({behavior:"smooth",block:"start"});setTimeout(()=>codeRef.current?.focus({preventScroll:true}),350);}}
          offlineSaved={!!localMatch?.playing} sandboxSaved={!!sandbox?.playing} sandboxDeletable={!!sandbox}
          onOffline={()=>{if(localMatch?.playing)void navigate({to:"/sala/$code",params:{code:localMatch.code}});else setOfflineCreateOpen(true);}}
          onSandbox={()=>{const code=sandbox?.playing?sandbox.code:startLocalSandbox(guest.nickname);void navigate({to:"/sala/$code",params:{code}});}}
          onDeleteOffline={()=>{if(discardOfflineMatch())refreshOffline(n=>n+1);}}
          onDeleteSandbox={()=>{if(discardSandboxMatch())refreshOffline(n=>n+1);}}
          activeRoom={activeRoom} onResume={()=>{if(activeRoom)void navigate({to:"/sala/$code",params:{code:activeRoom}});}}/>



        <div ref={roomsRef} className="pro-rooms mt-6 grid scroll-mt-24 grid-cols-1 gap-6 sm:mt-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="min-w-0"><PublicRooms onCreate={() => setCreateOpen(true)} onChanged={code=>{refreshOffline(n=>n+1);setActiveRoom(r=>r===code?null:r);}} /></div>
          <div className="lg:sticky lg:top-24 lg:self-start">
            <JoinByCode ref={codeRef} />
          </div>
        </div>
      </main>
      <CreateRoomDialog open={createOpen} onOpenChange={setCreateOpen} />
      <CreateRoomDialog open={offlineCreateOpen} onOpenChange={setOfflineCreateOpen} offline/>
    </div>
  );
}