import {useLanguage} from "@/lib/uno/i18n";
import type {MercyRules} from "../../../server/noMercy.js";
const RULES=[
["nine","Regra do 9","Nine challenge","Com três ou mais participantes, o último a apertar 9 compra cartas.","With three or more players, the last to press 9 draws cards."],
["repeat","Cartas repetidas","Repeated cards","Permite lançar várias cartas do mesmo número ou símbolo, inclusive em cores diferentes.","Play matching numbers or symbols, including different colors."],
["sequence","Sequências numéricas","Number sequences","Permite números consecutivos da mesma cor, para cima ou para baixo.","Play consecutive numbers of one color, ascending or descending."],
["cut","Corte","Jump-in","Uma carta colorida idêntica ao topo permite roubar a vez, sem dívida ou combo ativo.","An identical colored card can steal the turn when no debt or combo is active."],
["swapHands","Troca de mãos com 0 e 7","Hand swaps with 0 and 7","Desativada por padrão. O zero gira as mãos e o sete permite escolher com quem trocar ao acabar a vez. Sem esta regra, são números comuns.","Off by default. Zero rotates hands and seven lets you choose a swap target at end of turn. Otherwise both are ordinary numbers."],
["coins","Fichas Mercy / No Mercy","Mercy / No Mercy tokens","Cada jogador recebe uma ficha de cada tipo para usar uma vez por partida.","Each player receives one token of each type, usable once per match."],
] as const;
export function MercyRulesFields({rules,onChange}:{rules:MercyRules;onChange:(r:MercyRules)=>void}){
  const {language}=useLanguage(),en=language==="en";
  return <div className="space-y-3">
    <div className="rounded-xl border border-glass-border/60 bg-navy/40 p-3"><span className="block text-sm font-semibold">{en?"Starting cards per player":"Cartas iniciais por jogador"}</span><span className="mt-1 block text-xs text-muted-foreground">{en?"Fixed at 7. One winner; elimination at 25 cards. Draw stacking is always enabled.":"Fixas em 7. Um vencedor; eliminação com 25 cartas. Compra acumulativa sempre habilitada."}</span><div className="mt-2 flex h-11 items-center rounded-xl border border-glass-border bg-navy px-3 text-sm">7 {en?"cards":"cartas"}</div></div>
    <section aria-label={en?"Optional rules":"Regras opcionais"} className="space-y-2"><h3 className="px-1 font-display text-sm font-bold text-cyan">{en?"Match rules":"Regras da partida"}</h3>
    {RULES.map(([key,pt,eng,descPt,descEn])=><label key={key} className="flex cursor-pointer items-start gap-3 rounded-xl border border-glass-border/60 bg-navy/40 p-3 hover:border-cyan/40"><input type="checkbox" aria-label={en?eng:pt} checked={!!rules[key]} onChange={e=>onChange({...rules,[key]:e.target.checked})} className="mt-1 size-4 shrink-0 accent-cyan"/><span><span className="block text-sm font-semibold">{en?eng:pt}</span><span className="mt-1 block text-xs text-muted-foreground">{en?descEn:descPt}</span></span></label>)}
    </section>
  </div>;
}
