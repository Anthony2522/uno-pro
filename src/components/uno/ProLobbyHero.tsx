import type {ReactNode} from "react";
import {ArrowRight,ChevronRight,DoorOpen,FlaskConical,Plus,WifiOff,X} from "lucide-react";
import {Button} from "@/components/ui/button";
import {useLanguage} from "@/lib/uno/i18n";
import type {LobbyHeroProps} from "./LobbyHero";
import "./pro-lobby.css";

/** UNO Pro start screen: a cinematic stage with the main actions and the local modes as cards. */
export function ProLobbyHero({nickname,art,onCreate,onJoin,onOffline,onSandbox,offlineSaved,sandboxSaved,sandboxDeletable=sandboxSaved,onDeleteOffline,onDeleteSandbox,activeRoom,onResume,onlineDisabled,sandboxTitle,sandboxDescription,localHelp}:LobbyHeroProps){
  const {tr}=useLanguage();
  return <section className="pro-hero" aria-labelledby="pro-hero-title">
    <div className="pro-hero-bg" aria-hidden/>
    {activeRoom&&<button type="button" onClick={onResume} className="pro-resume">
      <span className="pro-live-dot" aria-hidden/>
      <span className="min-w-0 flex-1">Você ainda está na sala {activeRoom} — voltar</span>
      <ArrowRight className="size-4 shrink-0"/>
    </button>}
    <div className="relative grid items-center gap-8 md:grid-cols-[minmax(0,1fr)_minmax(16rem,22rem)] lg:gap-12">
      <div className="min-w-0">
        <p className="pro-eyebrow"><span className="pro-live-dot" aria-hidden/>Bem-vindo de volta</p>
        <h1 id="pro-hero-title" className="mt-4 text-[2.15rem] font-extrabold leading-[1.05] tracking-[-0.035em] sm:text-5xl lg:text-[3.6rem]">Bora jogar, <span className="pro-name">{nickname}</span>?</h1>
        <p className="mt-4 max-w-md text-[0.95rem] leading-relaxed text-white/65 sm:text-base">Crie uma sala e mande o link, ou entre numa sala aberta. Tudo em tempo real.</p>
        <div className="mt-7 grid max-w-xl gap-3 sm:grid-cols-2">
          <Button variant="hero" size="xl" className="pro-primary" onClick={onCreate} disabled={onlineDisabled}><Plus/> Criar sala</Button>
          <Button variant="glass" size="xl" className="pro-secondary" onClick={onJoin} disabled={onlineDisabled}><DoorOpen/> Entrar em uma sala</Button>
        </div>
      </div>
      <div className="pro-stage hidden md:block" aria-hidden>
        <div className="pro-stage-ring"/>
        <div className="pro-stage-floor"/>
        <div className="pro-stage-cards">{art}</div>
      </div>
    </div>
    <div className="relative mt-9 border-t border-white/10 pt-6 sm:mt-10">
      <h2 className="font-sans text-[0.7rem] font-bold uppercase tracking-[0.28em] text-white/50">Outros modos</h2>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <ModeTile tone="cyan" icon={<WifiOff/>} title={offlineSaved?"Voltar para a sala offline":"Criar sala offline com bots"} description="Jogue contra bots, mesmo sem internet." onClick={onOffline}
          onDelete={offlineSaved?()=>{if(window.confirm(tr("Excluir sua partida offline salva neste aparelho? Esta ação não pode ser desfeita.")))onDeleteOffline();}:undefined} deleteLabel="Excluir sala offline" deleteTitle="Excluir sala offline salva"/>
        <ModeTile tone="violet" icon={<FlaskConical/>} title={sandboxSaved?"Continuar sala Sandbox":sandboxTitle??"Criar sala Sandbox (teste de cartas)"} description={sandboxDescription??"Teste cartas controlando os dois jogadores."} onClick={onSandbox}
          onDelete={sandboxDeletable?()=>{if(window.confirm(tr("Excluir sua sala Sandbox salva neste aparelho? Esta ação não pode ser desfeita.")))onDeleteSandbox();}:undefined} deleteLabel="Excluir sala Sandbox" deleteTitle="Excluir sala Sandbox"/>
      </div>
      <p className="mt-3 text-xs text-white/45">{localHelp??"Partidas offline e Sandbox ficam apenas neste aparelho. No Sandbox você controla os dois jogadores."}</p>
    </div>
  </section>;
}

function ModeTile({tone,icon,title,description,onClick,onDelete,deleteLabel,deleteTitle}:{tone:"cyan"|"violet";icon:ReactNode;title:string;description:string;onClick:()=>void;onDelete?:(()=>void)|undefined;deleteLabel:string;deleteTitle:string}){
  return <div className="pro-mode" data-tone={tone}>
    <button type="button" className="pro-mode-main" onClick={onClick}>
      <span className="pro-mode-icon" aria-hidden>{icon}</span>
      <span className="min-w-0 flex-1 text-left">
        <span className="block text-[0.95rem] font-bold leading-snug">{title}</span>
        <span className="mt-0.5 block text-[0.8rem] leading-snug text-white/55">{description}</span>
      </span>
      <ChevronRight className="pro-mode-chevron" aria-hidden/>
    </button>
    {onDelete&&<button type="button" className="pro-mode-delete" title={deleteTitle} aria-label={deleteLabel} onClick={onDelete}><X className="size-4"/></button>}
  </div>;
}
