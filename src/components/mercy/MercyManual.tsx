import {HowToPlayDialog,HandCardsGuide,type ManualEntry} from "@/components/uno/HowToPlayDialog";
import {MercyCard,MercyToken} from "./MercyCard";
import {useLanguage} from "@/lib/uno/i18n";
import {symbol,type MercyRules} from "../../../server/noMercy.js";
import type {ReactNode} from "react";
const entry=(key:string,group:ManualEntry["group"],pt:string,en:string,descPt:string,descEn:string,card?:string):ManualEntry=>({key,group,pt,en,descPt,descEn,...(card?{card}:{})});
const entries:ManualEntry[]=[
entry("win","basics","Como vencer","How to win","Cada jogador começa com 7 cartas. Vence quem zerar a mão ou for o último sobrevivente. Com 25 cartas ou mais, o jogador é eliminado.","Each player starts with 7 cards. Empty your hand or be the last survivor. At 25 cards or more, you are eliminated."),
entry("play","basics","Jogadas e compras","Playing and drawing","Combine cor, número ou símbolo. Compre quantas cartas precisar. Depois de jogar pelo menos uma carta, aperte Acabar a vez para concluir o combo. Rebata compras com cartas de poder igual ou maior, independentemente da cor.","Match color, number or symbol. Draw as needed. After playing at least one card, press End turn to finish the combo. Counter draw attacks with equal or higher power, regardless of color."),
entry("uno","basics","UNO e Desuno","UNO and DESUNO","Com uma carta, grite UNO. Se alguém esquecer, após 4 segundos denuncie com Desuno: a punição é comprar 2 cartas.","Call UNO with one card. After four seconds, catch a player who forgot: they draw 2 cards."),
entry("repeat","basics","Cartas repetidas","Repeated cards","Jogue várias cartas do mesmo número ou símbolo no mesmo turno, inclusive coringas e cartas de compra de outras cores. Os valores de compra se somam. Ao revidar, a primeira carta deve ter poder igual ou maior que o ataque mínimo; as demais podem repetir seu símbolo. Bloqueios nunca pulam o próprio autor.","Play multiple cards with the same number or symbol in one turn, including wilds and draw cards of different colors. Draw values add up. When countering, the first card must meet or exceed the minimum attack; subsequent cards may repeat its symbol. Skips never skip their caster.","r2"),
entry("sequence","basics","Sequências numéricas","Number sequences","Jogue números consecutivos da mesma cor, em ordem crescente ou decrescente, quando permitido.","Play consecutive numbers of the same color, ascending or descending, when allowed.","g5"),
entry("nine","basics","Regra do 9","Nine challenge","Com pelo menos três jogadores, se a vez terminar em 9, os adversários apertam 9; o último compra uma carta por cada 9 consecutivo.","With at least three players, a turn ending in 9 triggers a race; the last opponent draws one card per consecutive 9.","r9"),
entry("cut","basics","Corte de turno","Jump-in","Fora da sua vez, jogue uma carta colorida idêntica ao descarte quando não houver dívida ou combo ativo.","Out of turn, play an identical colored card when no debt or combo is active."),
entry("mercy","basics","Ficha Mercy","Mercy token","Uma vez por partida, troque sua mão por 7 cartas novas ou use a ficha para retornar após ser eliminado.","Once per match, replace your hand with 7 new cards or return after elimination.","TOKEN_M"),
entry("noMercy","basics","Ficha No Mercy","No Mercy token","Uma vez por partida, escolha uma carta de compra da sua mão para amaldiçoar e dobrar seu ataque. Ela permanece na mão até ser jogada; o total acumulado não é dobrado.","Once per match, choose a draw card from your hand to curse and double its attack. It stays in your hand until played; the accumulated debt is not doubled.","TOKEN_N"),
entry("S","colored","Bloqueio","Skip","Pula o próximo adversário. Bloqueios acumulados pulam adversários consecutivos; se todos forem pulados, você joga novamente.","Skip the next opponent. Multiple skips target consecutive opponents; if everyone is skipped, play again.","rS"),
entry("R","colored","Volta","Reverse","Inverte o sentido da partida. Com dois jogadores, você joga novamente.","Reverse play direction. With two players, play again.","bR"),
entry("D2","colored","+2","+2","Soma 2 cartas à dívida.","Add 2 to the draw debt.","gD2"),
entry("R2","colored","+2 Volta","+2 Reverse","Inverte o sentido e soma 2 à dívida.","Reverse direction and add 2 to the debt.","rR2"),
entry("D4","colored","+4","+4","Soma 4 cartas à dívida, com a cor da carta.","Add 4 to the debt with the card's color.","rD4"),
entry("7","colored","Sete — troca de mãos","Seven — swap hands","Ao apertar Acabar a vez com 7 no topo, escolha um jogador ativo para cada sete consecutivo. As trocas são combinadas. Se outro número terminar o combo, não há troca.","Press End turn with a seven on top, then choose one active player per consecutive seven. The swaps are composed. If another number ends the combo, no swap occurs.","r7"),
entry("0","colored","Zero — rotação de mãos","Zero — rotate hands","Ao concluir o combo com 0 no topo, todos os jogadores ativos passam as mãos no sentido da partida, uma posição por zero consecutivo. Se outro número ficar no topo, não há rotação.","If the combo ends in zero, all active players pass hands one seat per consecutive zero. If another number ends the combo, no rotation occurs.","b0"),
entry("A","colored","Descartar tudo","Discard all","Descarte todas as cartas dessa cor, sem ativar seus efeitos.","Discard every card of that color without triggering their effects.","gA"),
entry("X","colored","Bloqueio geral","Skip everyone","Pule todos os adversários e jogue novamente.","Skip every opponent and play again.","rX"),
entry("W","wild","Coringa","Wild","Escolha a nova cor.","Choose the new color.","W"),
entry("WR4","wild","+4 Volta","+4 Reverse","Escolha a cor, inverta o sentido e some 4 à dívida.","Choose a color, reverse direction and add 4 to the debt.","WR4"),
...([6,8,10] as const).map(n=>entry("W"+n,"wild","+"+n,"+"+n,"Escolha a cor e some "+n+" cartas à dívida.","Choose a color and add "+n+" to the debt.","W"+n)),
entry("WA","wild","Coringa descartar tudo","Wild discard all","Escolha a cor que deseja descartar da sua mão, sem efeitos adicionais.","Choose a color to discard from your hand, without additional effects.","WA"),
entry("WS","wild","Morte súbita","Sudden death","Todos os jogadores ativos compram até ficar com 24 cartas.","All active players draw up to 24 cards.","WS"),
];
const previewFor=(swapHands:boolean)=>(card:string)=>card==="TOKEN_M"||card==="TOKEN_N"?<span className="size-12"><MercyToken dark={card==="TOKEN_N"}/></span>:<MercyCard card={card} swapHands={swapHands} className="!w-[53px]"/>;
export function MercyManual({rules}:{rules?:MercyRules}){
  const {language}=useLanguage();
  const swapHands=!!rules?.swapHands;
  const list=entries.filter(e=>!rules||!(["repeat","sequence","nine","cut"].includes(e.key)&&!rules[e.key as "repeat"|"sequence"|"nine"|"cut"])&&!((e.key==="mercy"||e.key==="noMercy")&&!rules.coins));
  const displayed=list.filter(e=>swapHands||!["0","7"].includes(e.key));
  if(!swapHands)displayed.push(entry("swapHands","basics","Troca de mãos com 0 e 7 (opcional)","Hand swaps with 0 and 7 (optional)","Por padrão, 0 e 7 são números comuns. Ative a regra nas configurações avançadas para habilitar a rotação e troca de mãos.","By default, 0 and 7 are ordinary numbers. Enable the advanced rule to allow hand rotation and swaps.","r7"));
  return <HowToPlayDialog variant={{entries:displayed,preview:previewFor(swapHands),title:language==="en"?"UNO No Mercy rulebook":"Manual de regras"}}/>;
}
export function MercyHandGuide({cards,trigger,swapHands=false}:{cards:readonly string[];trigger:ReactNode;swapHands?:boolean}){
  const values=new Set(cards.map(symbol));
  return <HandCardsGuide cards={cards} trigger={trigger} variant={{entries:entries.filter(e=>e.group!=="basics"&&values.has(e.key)&&(swapHands||!["0","7"].includes(e.key))),preview:previewFor(swapHands)}}/>;
}
