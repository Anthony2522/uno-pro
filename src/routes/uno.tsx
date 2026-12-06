import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { AppHeader } from "@/components/uno/AppHeader";
import {AdminRoomsPanel} from "@/components/uno/AdminRoomsPanel";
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
      <main className="mx-auto max-w-6xl px-4 pb-16 pt-8 sm:px-6 sm:pt-12">
        <Link to="/" className="mb-4 inline-flex min-h-11 items-center gap-2 rounded-xl border border-glass-border bg-white/5 px-4 py-2.5 text-sm font-semibold transition hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-cyan"><ArrowLeft className="size-4" aria-hidden />{language==="en"?"Choose another game":"Escolher outro jogo"}</Link>
        <LobbyHero nickname={guest.nickname}
          art={<><UnoCard card="W4" size="lg" rotate={-16} className="absolute left-0 top-6 animate-float [--rot:-16deg]"/><UnoCard card="bR" size="lg" rotate={2} className="absolute left-20 top-0 animate-float [--rot:2deg] [animation-delay:0.8s]"/><UnoCard card="r7" size="lg" rotate={18} className="absolute left-40 top-8 animate-float [--rot:18deg] [animation-delay:1.6s]"/></>}
          onCreate={()=>setCreateOpen(true)} onJoin={()=>{roomsRef.current?.scrollIntoView({behavior:"smooth",block:"start"});setTimeout(()=>codeRef.current?.focus({preventScroll:true}),350);}}
          offlineSaved={!!localMatch?.playing} sandboxSaved={!!sandbox?.playing} sandboxDeletable={!!sandbox}
          onOffline={()=>{if(localMatch?.playing)void navigate({to:"/sala/$code",params:{code:localMatch.code}});else setOfflineCreateOpen(true);}}
          onSandbox={()=>{const code=sandbox?.playing?sandbox.code:startLocalSandbox(guest.nickname);void navigate({to:"/sala/$code",params:{code}});}}
          onDeleteOffline={()=>{if(discardOfflineMatch())refreshOffline(n=>n+1);}}
          onDeleteSandbox={()=>{if(discardSandboxMatch())refreshOffline(n=>n+1);}}
          activeRoom={activeRoom} onResume={()=>{if(activeRoom)void navigate({to:"/sala/$code",params:{code:activeRoom}});}}/>



        <AdminRoomsPanel />
        <div ref={roomsRef} className="mt-8 grid scroll-mt-24 gap-6 lg:grid-cols-[1fr_22rem]">
          <PublicRooms onCreate={() => setCreateOpen(true)} />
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