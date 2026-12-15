import type {ReactNode} from "react";
import {BookOpen} from "lucide-react";
import {Button} from "@/components/ui/button";
import {Dialog,DialogTrigger,DialogContent,DialogHeader,DialogTitle,DialogDescription} from "@/components/ui/dialog";
import {DosCard} from "./DosCard";

const CARDS:Array<[string,string,string]>=[
  ["rK","Trava: o próximo jogador não pode usar o descarte onde ela foi jogada. Com os dois descartes travados, ele perde a vez.","Chain Lock: the next player cannot use the pile it was played on. With both piles locked, they lose the turn."],
  ["WI","Coringa Interdição: escolha um descarte; cada adversário não poderá usá-lo na próxima vez.","Interdiction Wild: pick a pile; each opponent cannot use it on their next turn."],
  ["g#","Hashtag: vale qualquer número de 1 a 10 da sua cor, inclusive em somas e sequências.","Hashtag: any number from 1 to 10 in its color, including sums and sequences."],
  ["WP","Coringa Par: na próxima vez dos adversários, números jogados precisam ser pares. Especiais continuam liberadas.","Even Wild: on the opponents' next turn, numbers must be even. Specials are still allowed."],
  ["W3","Coringa TRES: ativa o modo TRES.","TRES Wild: starts TRES mode."],
  ["WD","Coringa Dobro: rebatendo, dobra a dívida e passa a vez. Fora de uma batalha, vale +1.","Double Wild: as an answer, doubles the debt and passes. Outside a battle, it is a +1."],
  ["bL","Cadeado: os adversários só podem jogar a cor dele naquele descarte, na próxima vez.","Padlock: on their next turn, opponents may only play its color on that pile."],
  ["yT","+2 Volta: inverte o sentido e acumula duas compras.","+2 Reverse: reverses direction and adds two cards."],
  ["W5","Coringa +5: só pode ser rebatido com outro +5.","+5 Wild: can only be answered with another +5."],
  ["X","Detetive: veja as cartas de um adversário por 10 segundos.","Detective: see one opponent's cards for 10 seconds."],
  ["B","Bomba: cada adversário compra duas cartas.","Bomb: every opponent draws two cards."],
  ["N","Negação: cancela uma dívida, um bloqueio ou uma restrição contra você. Gasta sua vez.","Negation: cancels a debt, a block or a restriction against you. It uses your turn."],
  ["Q","Espelho: copia o último coringa jogado.","Mirror: copies the last wild played."],
];
const BASIC:Array<[string,string,string]>=[
  ["rD","+2: o próximo jogador compra duas cartas ou rebate.","+2: the next player draws two or answers."],
  ["gD4","+4 colorido: o próximo compra quatro ou rebate.","Colored +4: the next player draws four or answers."],
  ["bS","Bloqueio: o próximo jogador perde a vez.","Block: the next player loses the turn."],
  ["yR","Inversão: inverte o sentido do jogo.","Reverse: changes the direction of play."],
  ["W","Coringa: escolha a cor deste descarte.","Wild: choose this pile's color."],
  ["W4","Coringa +4: escolha a cor; o próximo compra quatro ou rebate.","Wild +4: choose the color; the next player draws four or answers."],
];
export function DosManual({en}:{en:boolean}){
  const t=(pt:string,eng:string)=>en?eng:pt;
  const p="leading-relaxed";
  return <Dialog>
    <DialogTrigger asChild><Button variant="glass" size="sm" className="h-10 rounded-xl"><BookOpen className="size-5"/>{t("Como jogar","How to play")}</Button></DialogTrigger>
    <DialogContent className="dos-theme glass-strong flex max-h-[88dvh] flex-col overflow-hidden rounded-3xl border-glass-border sm:max-w-xl">
      <DialogHeader className="shrink-0"><DialogTitle className="font-display text-2xl">{t("Manual do DOS Pro","DOS Pro rulebook")}</DialogTitle><DialogDescription>{t("Raciocínio matemático, poderes combinados e controle de dois descartes.","Math, combined powers and control of two discard piles.")}</DialogDescription></DialogHeader>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain pr-2 text-sm text-muted-foreground">
        <section className="space-y-2"><h3 className="font-display text-base font-bold text-foreground">{t("Objetivo","Goal")}</h3>
          <p className={p}>{t("Fique sem cartas. Não há pontuação: as colocações seguem o sistema do UNO Pro. Cada jogador começa com 12 cartas (ajustável nas configurações avançadas).","Run out of cards. There is no scoring: placements follow UNO Pro. Everyone starts with 12 cards (adjustable in advanced settings).")}</p></section>
        <section className="space-y-2"><h3 className="font-display text-base font-bold text-foreground">{t("Sua vez","Your turn")}</h3>
          <p className={p}>{t("Há dois descartes. Você pode fazer uma jogada em cada um, usando só um ou os dois, mas nunca duas jogadas no mesmo descarte. Combine por cor, número ou símbolo, como no UNO.","There are two discard piles. You may make one play on each, using one or both, never two plays on the same pile. Match by color, number or symbol, as in UNO.")}</p>
          <p className={p}>{t("Toque nas cartas: elas sobem para cima dos descartes, na ordem tocada. Arraste-as ali para mudar a ordem, ou toque numa delas para devolvê-la. Depois toque no descarte. Após jogar nos dois, a vez termina sozinha. O tempo de cada vez é de 35 segundos.","Tap cards: they move above the piles in tap order. Drag them there to reorder, or tap one to return it. Then tap a pile. After playing on both piles, your turn ends by itself. Each turn lasts 35 seconds.")}</p>
          <p className={p}>{t("Sem jogada possível, toque no baralho: você compra duas cartas e ainda pode jogar.","With no possible play, tap the deck: you draw two cards and may still play.")}</p></section>
        <section className="space-y-2"><h3 className="font-display text-base font-bold text-foreground">{t("Combos","Combos")}</h3>
          <div className="flex items-center gap-2"><DosCard card="b7" size="sm"/><span className="text-lg font-black text-foreground">=</span><DosCard card="r3" size="sm"/><span className="text-lg font-black text-foreground">+</span><DosCard card="g4" size="sm"/></div>
          <p className={p}>{t("Regra da Soma: duas cartas numéricas de quaisquer cores cuja soma seja o número do topo. A última carta define o número e a cor que ficam no topo.","Sum rule: two number cards of any colors that add up to the top number. The last card sets the number and color left on top.")}</p>
          <p className={p}>{t("Sequências da mesma cor e cartas iguais continuam valendo, como no UNO Pro. Cada combo conta como uma única jogada naquele descarte.","Same-color sequences and identical cards still work, as in UNO Pro. Each combo counts as a single play on that pile.")}</p></section>
        <section className="space-y-2"><h3 className="font-display text-base font-bold text-foreground">{t("Batalha de comes","Draw battles")}</h3>
          <p className={p}>{t("É possível rebater e acumular cartas de come. A dívida é única, não importa em qual descarte o ataque começou. Os poderes jogados nos dois descartes na mesma vez se somam: +2 e +4 viram +6; bloqueio e +2 fazem o próximo comer sem poder rebater; duas inversões mantêm o sentido.","You can answer and stack draw cards. The debt is shared, whichever pile the attack started on. Powers played on both piles in the same turn combine: +2 and +4 become +6; a block plus +2 makes the next player take the cards without answering; two reverses keep the direction.")}</p>
          <p className={p}>{t("Regra da Cumplicidade: quem for comer 40 cartas ou mais escolhe um adversário para dividir (o ímpar fica com quem come). Não vale com dois jogadores.","Complicity rule: whoever must take 40 or more cards picks an opponent to split them with (the odd card stays with them). Not with two players.")}</p></section>
        <section className="space-y-2"><h3 className="font-display text-base font-bold text-foreground">DOS!</h3>
          <p className={p}>{t("Ao ficar com duas cartas, grite DOS. Quem esquecer pode ser denunciado (Sem DOS) e compra duas. Não é preciso gritar UNO. Não existe corte. A Regra do 9 vem ativada.","When you have two cards, call DOS. Anyone who forgets can be caught (No DOS) and draws two. There is no UNO call and no jump-in. The Nine rule is on.")}</p></section>
        <section className="space-y-2"><h3 className="font-display text-base font-bold text-foreground">{t("Isolamento e modo TRES","Isolation and TRES mode")}</h3>
          <p className={p}>{t("Embaixo de cada descarte há um contador (0/3, 1/3...). Um descarte que passa três turnos sem receber jogadas pega fogo e ativa o modo TRES: aparece um terceiro descarte, cada vez pode ter até três jogadas e dura 50 segundos, quem compra pega três cartas e o grito passa a ser TRES, com três cartas. O modo dura até todos jogarem três vezes; depois o mesmo descarte some (só depois de uma batalha de comes em andamento) e os contadores descansam por três rodadas.","Under each pile there is a counter (0/3, 1/3...). A pile left untouched for three turns catches fire and starts TRES mode: a third pile appears, each turn allows up to three plays, drawing gives three cards and the call becomes TRES at three cards. It lasts until everyone has played three times; then that same pile disappears (after any ongoing draw battle) and the counters rest for three rounds.")}</p></section>
        <section className="space-y-3"><h3 className="font-display text-base font-bold text-foreground">{t("Cartas","Cards")}</h3>
          {CARDS.map(([card,pt,eng])=><div key={card} className="flex items-center gap-3"><DosCard card={card} size="sm"/><p className={p}>{en?eng:pt}</p></div>)}
          <p className={p}>{t("Também valem Bloqueio, Inversão, +2, +4 colorido, Coringa e Coringa +4. Com dois descartes bloqueados para você, você perde a vez.","Block, Reverse, +2, colored +4, Wild and Wild +4 are also in the deck. If both piles are closed to you, you lose the turn.")}</p></section>
      </div>
    </DialogContent>
  </Dialog>;
}
/** Card meanings for the special cards currently in the hand (UNO Pro hand toolbar). */
export function DosHandGuide({cards,trigger,en}:{cards:string[];trigger:ReactNode;en:boolean}){
  const t=(pt:string,eng:string)=>en?eng:pt;
  const sym=(c:string)=>/^[rygb]/.test(c)?c.slice(1):c;
  const have=new Set(cards.map(sym));
  const list=[...CARDS,...BASIC].filter(([card])=>have.has(sym(card)));
  return <Dialog>
    <DialogTrigger asChild>{trigger}</DialogTrigger>
    <DialogContent className="dos-theme glass-strong flex max-h-[85dvh] flex-col overflow-hidden rounded-3xl border-glass-border sm:max-w-md">
      <DialogHeader className="shrink-0"><DialogTitle>{t("O que minhas cartas fazem?","What do my cards do?")}</DialogTitle><DialogDescription>{t("Só as cartas especiais da sua mão.","Only the special cards in your hand.")}</DialogDescription></DialogHeader>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1 text-sm text-muted-foreground">
        {list.length?list.map(([card,pt,eng])=><div key={card} className="flex items-center gap-3"><DosCard card={card} size="sm"/><p className="leading-relaxed">{en?eng:pt}</p></div>)
          :<p>{t("Sem cartas especiais agora. Números combinam por cor ou número, e podem formar somas, sequências e repetições.","No special cards right now. Numbers match by color or number and can form sums, sequences and repeats.")}</p>}
      </div>
    </DialogContent>
  </Dialog>;
}
