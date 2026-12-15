import {useLanguage} from "@/lib/uno/i18n";
import type {DosRules} from "../../../server/dos.js";
const RULES=[
["nine","Regra do 9","Nine challenge","Ativada por padrão. Com três ou mais participantes, o último a apertar 9 compra cartas.","On by default. With three or more players, the last to press 9 draws cards."],
["sum","Regra da Soma","Sum rule","Duas cartas numéricas de quaisquer cores cuja soma seja o número do topo contam como uma jogada.","Two number cards of any colors that add up to the top number count as one play."],
["repeat","Cartas repetidas","Repeated cards","Várias cartas do mesmo número ou símbolo em um descarte, como uma única jogada.","Several cards of the same number or symbol on one pile, as a single play."],
["sequence","Sequências numéricas","Number sequences","Números consecutivos da mesma cor em um descarte, como uma única jogada.","Consecutive numbers of one color on one pile, as a single play."],
["stack","Rebater cartas de come","Stack draw cards","Permite rebater e acumular cartas de come. A dívida é única para os dois descartes.","Answer and stack draw cards. The debt is shared by both piles."],
["isolation","Regra do Isolamento","Isolation rule","Um descarte sem jogadas por três turnos pega fogo e ativa o modo TRES.","A pile left untouched for three turns catches fire and starts TRES mode."],
] as const;
export function DosRulesFields({rules,onChange}:{rules:DosRules;onChange:(r:DosRules)=>void}){
  const {language}=useLanguage(),en=language==="en";
  return <div className="space-y-3">
    <label className="block rounded-xl border border-glass-border/60 bg-navy/40 p-3"><span className="block text-sm font-semibold">{en?"Starting cards per player":"Cartas iniciais por jogador"}</span><span className="mt-1 block text-xs text-muted-foreground">{en?"Default 12, from 2 to 30.":"Padrão 12, de 2 a 30."}</span>
      <select aria-label={en?"Starting cards per player":"Cartas iniciais por jogador"} value={rules.initialCards} onChange={e=>onChange({...rules,initialCards:Number(e.target.value)})} className="mt-2 h-11 w-full rounded-xl border border-glass-border bg-navy px-3 text-foreground">
        {Array.from({length:29},(_,i)=>i+2).map(n=><option key={n} value={n}>{n} {en?"cards":"cartas"}</option>)}
      </select></label>
    <section aria-label={en?"Optional rules":"Regras opcionais"} className="space-y-2"><h3 className="px-1 font-display text-sm font-bold text-cyan">{en?"Match rules":"Regras da partida"}</h3>
    {RULES.map(([key,pt,eng,descPt,descEn])=><label key={key} className="flex cursor-pointer items-start gap-3 rounded-xl border border-glass-border/60 bg-navy/40 p-3 hover:border-cyan/40"><input type="checkbox" aria-label={en?eng:pt} checked={!!rules[key]} onChange={e=>onChange({...rules,[key]:e.target.checked})} className="mt-1 size-4 shrink-0 accent-cyan"/><span><span className="block text-sm font-semibold">{en?eng:pt}</span><span className="mt-1 block text-xs text-muted-foreground">{en?descEn:descPt}</span></span></label>)}
    </section>
  </div>;
}
