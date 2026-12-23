import type {ReactNode} from "react";
import {ArrowRight,DoorOpen,Plus,WifiOff,X,FlaskConical} from "lucide-react";
import {Button} from "@/components/ui/button";
import {useLanguage} from "@/lib/uno/i18n";
import {ProLobbyHero} from "./ProLobbyHero";

export type LobbyHeroProps={nickname:string;art:ReactNode;onCreate:()=>void;onJoin:()=>void;onOffline:()=>void;onSandbox:()=>void;offlineSaved:boolean;sandboxSaved:boolean;sandboxDeletable?:boolean;onDeleteOffline:()=>void;onDeleteSandbox:()=>void;activeRoom?:string|null;onResume?:()=>void;onlineDisabled?:boolean;
  /** "pro" is the refined UNO Pro start screen; DOS and No Mercy keep the classic layout. */
  sandboxTitle?:string;sandboxDescription?:string;localHelp?:string;variant?:"classic"|"pro"};
export function LobbyHero(props:LobbyHeroProps){
  if(props.variant==="pro")return <ProLobbyHero {...props}/>;
  return <ClassicLobbyHero {...props}/>;
}
function ClassicLobbyHero({nickname,art,onCreate,onJoin,onOffline,onSandbox,offlineSaved,sandboxSaved,sandboxDeletable=sandboxSaved,onDeleteOffline,onDeleteSandbox,activeRoom,onResume,onlineDisabled}:LobbyHeroProps){
  const {tr}=useLanguage();
  return <section className="relative overflow-hidden rounded-[2rem] border border-glass-border bg-felt px-5 py-8 sm:px-10 sm:py-12">
    <div className="pointer-events-none absolute -right-6 top-1/2 hidden -translate-y-1/2 md:block" aria-hidden><div className="relative h-56 w-72">{art}</div></div>
    <p className="text-sm font-semibold uppercase tracking-[0.2em] text-cyan">Bem-vindo de volta</p>
    <h1 className="mt-2 max-w-xl text-3xl font-black leading-tight sm:text-5xl">Bora jogar, <span className="text-gradient">{nickname}</span>?</h1>
    <p className="mt-3 max-w-md text-muted-foreground">Crie uma sala e mande o link, ou entre numa sala aberta. Tudo em tempo real.</p>
    <div className="mt-7 grid max-w-xl gap-3 sm:grid-cols-2">
      <Button variant="hero" size="xl" onClick={onCreate} disabled={onlineDisabled}><Plus/> Criar sala</Button>
      <Button variant="glass" size="xl" onClick={onJoin} disabled={onlineDisabled}><DoorOpen/> Entrar em uma sala</Button>
    </div>
    <div className="mt-4 max-w-xl space-y-2">
      <div className="flex gap-2">
        <Button variant="glass" size="xl" className="min-w-0 flex-1 rounded-2xl border border-cyan/40 bg-cyan/10 text-cyan" onClick={onOffline}>
          <WifiOff className="size-5 shrink-0"/> {offlineSaved?"Voltar para a sala offline":"Criar sala offline com bots"}
        </Button>
        {offlineSaved&&<Button variant="glass" size="iconLg" className="h-14 w-12 shrink-0 rounded-2xl border border-destructive/35 text-destructive" title="Excluir sala offline salva" aria-label="Excluir sala offline" onClick={()=>{if(window.confirm(tr("Excluir sua partida offline salva neste aparelho? Esta ação não pode ser desfeita.")))onDeleteOffline();}}><X className="size-5"/></Button>}
      </div>
      <div className="flex gap-2"><Button variant="glass" size="lg" className="min-w-0 flex-1 rounded-2xl border border-[var(--sandbox-accent,#a78bfa)] bg-[var(--sandbox-bg,#8b5cf61a)] text-[var(--sandbox-text,#ddd6fe)]" onClick={onSandbox}>
        <FlaskConical className="size-5"/> {sandboxSaved?"Continuar sala Sandbox":"Criar sala Sandbox (teste de cartas)"}
      </Button>{sandboxDeletable&&<Button variant="glass" size="iconLg" className="h-11 w-12 shrink-0 rounded-2xl border border-destructive/35 text-destructive" title="Excluir sala Sandbox" aria-label="Excluir sala Sandbox" onClick={()=>{if(window.confirm(tr("Excluir sua sala Sandbox salva neste aparelho? Esta ação não pode ser desfeita.")))onDeleteSandbox();}}><X className="size-5"/></Button>}</div>
      <p className="text-xs text-muted-foreground">Partidas offline e Sandbox ficam apenas neste aparelho. No Sandbox você controla os dois jogadores.</p>
    </div>
    {activeRoom&&<button type="button" onClick={onResume} className="mt-5 inline-flex items-center gap-2 rounded-full border border-cyan/40 bg-cyan/10 px-4 py-2 text-sm font-semibold text-cyan transition-colors hover:bg-cyan/20">Você ainda está na sala {activeRoom} — voltar <ArrowRight className="size-4"/></button>}
  </section>;
}
