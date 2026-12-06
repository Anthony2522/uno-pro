import { ChartNoAxesColumn } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useLanguage } from "@/lib/uno/i18n";
import type { OnlineStats } from "@/lib/uno/api";
import { Logo } from "./Logo";
import { DosLogo } from "@/components/dos/DosLogo";

const games = [
  { key: "uno", logo: () => <Logo size="sm" className="!h-12 !w-full" /> },
  { key: "dos", logo: () => <DosLogo className="h-12 w-full" /> },
];

export function GameStatsRows({ stats }: { stats: OnlineStats }) {
  const { language } = useLanguage();
  const en = language === "en";
  const format = new Intl.NumberFormat(en ? "en-US" : "pt-BR", { maximumFractionDigits: 1 });
  return <div className="grid gap-2">
    {games.map(game => {
      const s = stats[game.key];
      return <div key={game.key} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)] items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-2 py-3">
        <game.logo />
        <div className="min-w-0 text-center">
          <p className="text-xl font-black tabular-nums">{format.format(s?.played ?? 0)}</p>
          <p className="text-[11px] leading-tight text-muted-foreground">{en ? "Games played" : "Partidas Jogadas"}</p>
        </div>
        <div className="min-w-0 text-center">
          <p className="text-xl font-black tabular-nums">{format.format(s?.winRate ?? 0)}%</p>
          <p className="text-[11px] leading-tight text-muted-foreground">{en ? "Win rate" : "Taxa de Vitória"}</p>
        </div>
      </div>;
    })}
  </div>;
}

export function PlayerStatsButton({ name, stats, compact = false }: { name: string; stats: OnlineStats; compact?: boolean }) {
  const { language } = useLanguage();
  const en = language === "en";
  return <Dialog>
    <DialogTrigger asChild>
      <button type="button" aria-label={en ? "Stats: " + name : "Dados: " + name}
        className={compact ? "relative z-20 flex items-center justify-center gap-0.5 text-[9px] leading-none text-cyan-200 underline focus-visible:ring-2 focus-visible:ring-cyan-300" : "inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/15 px-2 py-1 text-xs font-semibold hover:bg-white/10"}>
        {!compact && <ChartNoAxesColumn className="size-3.5" />}{en ? "Stats" : "Dados"}
      </button>
    </DialogTrigger>
    <DialogContent className="glass-strong z-[100] w-[calc(100%_-_1.5rem)] max-w-sm rounded-3xl border-glass-border">
      <DialogHeader>
        <DialogTitle className="font-display break-words">{name}</DialogTitle>
        <DialogDescription>{en ? "Online game statistics" : "Estatísticas de partidas online"}</DialogDescription>
      </DialogHeader>
      <GameStatsRows stats={stats}/>
    </DialogContent>
  </Dialog>;
}
