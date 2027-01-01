import { ChartNoAxesColumn, CircleHelp, Coins, Gem } from "lucide-react";
import { useId, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useLanguage } from "@/lib/uno/i18n";
import type { OnlineStats, Wallet } from "@/lib/uno/api";
import { Logo } from "./Logo";
import { DosLogo } from "@/components/dos/DosLogo";

const games = [
  { key: "uno", logo: () => <Logo size="sm" className="!h-12 !w-full" /> },
  { key: "dos", logo: () => <DosLogo className="h-12 w-full" /> },
  { key: "mercy", logo: () => <img src="/logo-uno-no-mercy.webp" alt="UNO No Mercy" className="h-12 w-full rounded object-contain"/> },
  { key: "detetives", logo: () => <img src="/logo-detetives.webp" alt="Detetives" className="h-12 w-full object-contain"/> },
  { key: "apocalipse", logo: () => <img src="/logo-apocalipse.webp" alt="Apocalipse Z" className="h-12 w-full object-contain"/> },
];

export function RewardBalances({ wallet }: { wallet?: Wallet | null | undefined }) {
  const { language } = useLanguage();
  const en = language === "en";
  const [help, setHelp] = useState(false);
  const helpId = useId();
  const format = new Intl.NumberFormat(en ? "en-US" : "pt-BR");
  const value = (n?: number) => n === undefined ? "—" : format.format(n);
  return <section className="grid gap-2" aria-label={en ? "Rewards" : "Recompensas"}>
    <div className="flex items-center gap-2">
      <h3 className="text-sm font-semibold">{en ? "Rewards" : "Recompensas"}</h3>
      <button type="button" className="inline-flex size-6 items-center justify-center rounded-full text-muted-foreground hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-cyan" aria-label={en ? "How rewards work" : "Como funcionam as recompensas"} aria-expanded={help} aria-controls={helpId} onClick={()=>setHelp(v=>!v)}>
        <CircleHelp className="size-4"/>
      </button>
    </div>
    <div className="grid grid-cols-2 gap-2">
      <div className="flex min-w-0 items-center gap-2 rounded-xl border border-amber-400/25 bg-amber-400/10 p-3">
        <Coins className="size-6 shrink-0 text-amber-300" aria-hidden/>
        <div className="min-w-0"><p className="break-all text-lg font-black tabular-nums text-amber-200">{value(wallet?.coins)}</p><p className="text-xs text-muted-foreground">{en?"Coins":"Moedas"}</p></div>
      </div>
      <div className="flex min-w-0 items-center gap-2 rounded-xl border border-cyan-400/25 bg-cyan-400/10 p-3">
        <Gem className="size-6 shrink-0 text-cyan-300" aria-hidden/>
        <div className="min-w-0"><p className="break-all text-lg font-black tabular-nums text-cyan-200">{value(wallet?.diamonds)}</p><p className="text-xs text-muted-foreground">{en?"Diamonds":"Diamantes"}</p></div>
      </div>
    </div>
    {help && <div id={helpId} className="grid gap-2 rounded-xl border border-white/15 bg-white/5 p-3 text-xs">
      <p>{en?"Earn coins and rarer diamonds by completing matches in any Universe game, including games against bots. All Universe games share the same wallet.":"Ganhe moedas e diamantes, mais raros, ao concluir partidas de qualquer jogo do Universe, inclusive contra bots. Todos os jogos compartilham a mesma carteira."}</p>
      <table className="w-full text-left tabular-nums">
        <thead><tr className="text-muted-foreground"><th className="pb-2">{en?"Placement":"Colocação"}</th><th className="pb-2 text-center">{en?"Only bots":"Só bots"}</th><th className="pb-2 text-center">{en?"Real opponent":"Adversário real"}</th></tr></thead>
        <tbody>
          <tr className="border-t border-white/10"><td className="py-2">{en?"1st":"1º"}</td><td className="text-center">15 <span className="text-amber-300">🪙</span> + 1 💎</td><td className="text-center">25 🪙 + 3 💎</td></tr>
          <tr className="border-t border-white/10"><td className="py-2">{en?"2nd":"2º"}</td><td className="text-center">10 🪙</td><td className="text-center">15 🪙 + 1 💎</td></tr>
          <tr className="border-t border-white/10"><td className="py-2">{en?"3rd or last":"3º ou último"}</td><td className="text-center">5 🪙</td><td className="text-center">5 🪙</td></tr>
        </tbody>
      </table>
      <p className="text-muted-foreground">{en?"With two participants, the loser is last, not second. Third place and below earn 5 coins. Completed offline games award the solo rewards and sync when you reconnect. Sandbox and quitting before placing do not award currency.":"Com dois participantes, quem perde é o último, não o segundo. Do terceiro lugar em diante são 5 moedas. Partidas offline concluídas rendem a premiação contra bots e sincronizam ao reconectar. Sandbox e abandono antes de obter colocação não geram recompensas."}</p>
    </div>}
  </section>;
}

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

export function PlayerStatsButton({ name, stats, wallet, compact = false }: { name: string; stats: OnlineStats; wallet?: Wallet | undefined; compact?: boolean }) {
  const { language } = useLanguage();
  const en = language === "en";
  return <Dialog>
    <DialogTrigger asChild>
      <button type="button" aria-label={en ? "Stats: " + name : "Dados: " + name}
        className={compact ? "relative z-20 flex items-center justify-center gap-0.5 text-[9px] leading-none text-cyan-200 underline focus-visible:ring-2 focus-visible:ring-cyan-300" : "inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/15 px-2 py-1 text-xs font-semibold hover:bg-white/10"}>
        {!compact && <ChartNoAxesColumn className="size-3.5" />}{en ? "Stats" : "Dados"}
      </button>
    </DialogTrigger>
    <DialogContent className="glass-strong z-[100] max-h-[90dvh] overflow-y-auto w-[calc(100%_-_1.5rem)] max-w-sm rounded-3xl border-glass-border">
      <DialogHeader>
        <DialogTitle className="font-display break-words">{name}</DialogTitle>
        <DialogDescription className="sr-only">{en ? "Rewards and online game statistics" : "Recompensas e estatísticas de partidas online"}</DialogDescription>
      </DialogHeader>
      <RewardBalances wallet={wallet}/>
      <h3 className="text-sm font-semibold">{en ? "Online statistics" : "Estatísticas online"}</h3>
      <GameStatsRows stats={stats}/>
    </DialogContent>
  </Dialog>;
}
