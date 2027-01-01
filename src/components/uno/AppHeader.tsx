import { useState, type ReactNode } from "react";
import { DosLogo } from "@/components/dos/DosLogo";
import { Link } from "@tanstack/react-router";
import { Pencil, Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Logo } from "./Logo";
import { HowToPlayDialog } from "./HowToPlayDialog";
import type {RuleSettings} from "@/lib/uno/api";
import type {CardSettings} from "@/lib/uno/cardSettings";
import {FirstVisitManualHint} from "./FirstVisitManualHint";
import { ProfileDialog } from "./ProfileDialog";
import { PlayerAvatar } from "./PlayerAvatar";
import { guestPortrait, useReadyGuest } from "@/lib/uno/guest";
import { useMuted } from "@/lib/uno/useMuted";
import { useLanguage } from "@/lib/uno/i18n";

export function AppHeader({ children, manualRules, manualCards, game="uno", manual, onHome }: {
  children?: React.ReactNode;
  manualRules?: RuleSettings;
  manualCards?: Partial<CardSettings>;
  game?: "uno"|"dos"|"mercy"|"detetives"|"apocalipse";
  manual?: ReactNode;
  onHome?: ()=>void;
}) {
  const { guest } = useReadyGuest();
  const { language, toggleLanguage } = useLanguage();
  const [open, setOpen] = useState(false);
  const [muted, toggleMuted] = useMuted();

  return (
    <header className="sticky top-0 z-30 border-b border-glass-border bg-navy/70 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-3 sm:px-6">
        {game==="apocalipse"?<button type="button" onClick={onHome} className="mr-auto min-w-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label="Apocalipse Z — início"><img src="/logo-apocalipse.webp" alt="Apocalipse Z" className="block h-10 w-[116px] max-w-full select-none object-contain object-left sm:h-12 sm:w-[146px]" draggable={false}/></button>:game==="detetives"?<button type="button" onClick={onHome} className="mr-auto min-w-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label="Detetives — início"><img src="/logo-detetives.webp" alt="Detetives" className="block h-10 w-[116px] max-w-full select-none object-contain object-left sm:h-12 sm:w-[146px]" draggable={false}/></button>:game==="mercy"?<button type="button" onClick={onHome} className="mr-auto min-w-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label="UNO No Mercy — início"><img src="/logo-uno-no-mercy.webp" alt="UNO No Mercy" className="block h-12 w-[110px] max-w-full select-none object-contain object-left drop-shadow-[0_3px_12px_rgba(183,45,72,0.4)]"/></button>:game==="dos"?<button type="button" onClick={onHome} className="mr-auto rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label="DOS Pro — início"><DosLogo className="h-12 w-[110px]"/></button>:<Link to="/uno" className="mr-auto rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label="UNO Pro — início">
          <Logo size="sm" />
        </Link>}
        {children}
        <Button variant="glass" size="iconLg" className="h-10 w-10 shrink-0 rounded-xl p-1" onClick={toggleLanguage}
          aria-label={language==="pt"?"Switch to English":"Mudar para português"}
          title={language==="pt"?"English":"Português"}>
          <span className="text-2xl" aria-hidden>{language==="pt"?"🇺🇸":"🇧🇷"}</span>
        </Button>
        <span data-manual-trigger className="inline-flex shrink-0">{manual??<HowToPlayDialog roomRules={manualRules} roomCards={manualCards} />}</span>
        <Button variant="glass" size="iconLg" onClick={toggleMuted} aria-label={muted ? "Ativar sons" : "Desativar sons"} aria-pressed={!muted}>
          {muted ? <VolumeX /> : <Volume2 />}
        </Button>
        <Button variant="glass" className="h-11 max-w-[11rem] shrink-0 rounded-xl pl-1.5 pr-1.5 sm:pr-3" onClick={() => setOpen(true)} aria-label="Meu perfil">
          <PlayerAvatar id={guest.guest_id} name={guest.nickname} size="sm" portrait={guestPortrait(guest)} />
          <span className="hidden truncate font-semibold sm:inline">{guest.nickname}</span>
          <Pencil className="hidden size-4 text-muted-foreground sm:inline" />
        </Button>
      </div>
      {game==="uno"&&<FirstVisitManualHint />}
      <Dialog open={open} onOpenChange={setOpen}>
        {open && <ProfileDialog onClose={() => setOpen(false)} theme={game==="dos"?"dos":"uno"} />}
      </Dialog>
    </header>
  );
}
