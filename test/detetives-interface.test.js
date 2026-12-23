import {readFileSync} from "node:fs";
import {test} from "node:test";
import assert from "node:assert/strict";

const table=readFileSync(new URL("../src/components/detetives/DetectiveTable.tsx",import.meta.url),"utf8");
const css=readFileSync(new URL("../src/components/detetives/detetives.css",import.meta.url),"utf8");
const route=readFileSync(new URL("../src/routes/detetives.tsx",import.meta.url),"utf8");

test("Detetives exposes four distinct bottom tabs with a persistent game header",()=>{
  for(const [id,label] of [["map","Mapa"],["notes","Caderno"],["evidence","Pistas"],["history","Histórico"]]){
    assert.ok(table.includes('id:"'+id+'",label:"'+label+'"'));
    assert.ok(table.includes('tab==="'+id+'"'));
  }
  assert.ok(table.indexOf('className="det-tab-content"')<table.indexOf('className="det-tabs"'));
  assert.ok(table.includes('aria-selected={tab===id}'));
  assert.ok(table.includes('className="det-map-layout"'));
  assert.ok(table.includes('className="det-panel det-actions'));
  assert.match(css,/\.det-shell\.det-playing\{[^}]*height:100dvh[^}]*overflow:hidden/);
  assert.match(css,/\.det-tab-content\{[^}]*min-height:0[^}]*overflow:auto/);
  assert.match(css,/\.det-tabs\{[^}]*flex-shrink:0/);
});

test("Detetives palette is isolated from UNO and covers shared dialogs and lobby",()=>{
  assert.match(route,/document\.documentElement\.classList\.add\("detetives-theme"\)/);
  assert.match(route,/classList\.remove\("detetives-theme"\)/);
  assert.match(css,/:root\.detetives-theme\s*\{[^}]*--brand:#e9ae38;[^}]*--gradient-brand:/s);
  assert.match(css,/:root\.detetives-theme \.pro-hero\s*\{/);
  assert.match(css,/:root\.detetives-theme \.pro-stage-ring\s*\{/);
  assert.match(table,/marks\.includes\(key\+i\)\?"line-through/);
});

test("the countdown is rendered only for the active bot, never a human investigator",()=>{
  assert.match(table,/const botDeadline=!isFinished&&players\.some\(p=>p\.id===current&&p\.bot\)/);
  assert.match(table,/\{botDeadline!==null&&<div className="det-clock" aria-label="Tempo do bot"/);
  assert.match(table,/if\(botDeadline===null\)return;/);
});

test("map uses connected, irregular locations and entrance; guesses require only suspect and weapon",()=>{
  const map=readFileSync(new URL("../src/components/detetives/DetectiveMap.tsx",import.meta.url),"utf8");
  assert.match(map,/det-map-street/);
  assert.match(map,/gridColumn:start\+"\/"\+end/);
  assert.match(map,/avatars\(OUTSIDE\)/);
  assert.match(table,/type:"guess",suspect:Number\(suspect\),weapon:Number\(weapon\)/);
  assert.match(table,/Local automático/);
  assert.match(table,/filter\(e=>e.type==="guess"\)/);
  assert.ok(!table.includes('Registrar hipótese'));
  assert.ok(!table.includes('Suspeito da acusação'));
});

test("card tab separates private hand and public cards, and response evidence is private in history",()=>{
 assert.match(table,/Minhas cartas/);assert.match(table,/Cartas de todos/);
 assert.match(table,/g\.hand\.length/);assert.match(table,/g\.publicCards\.map/);
 assert.match(table,/g\.responseOptions\.map/);assert.match(table,/type:"show",card/);
 assert.match(table,/g\.shownCards\.find/);assert.match(table,/Ninguém tinha uma carta para mostrar/);
 assert.ok(!table.includes("g.dossier"));
});

test("3D die animation maps all six real faces to the authoritative roll and does not replay polling updates",()=>{
 const dice=readFileSync(new URL("../src/components/detetives/DetectiveDice.tsx",import.meta.url),"utf8");
 for(const [value,side,pips,x,y] of [[1,"front",[4],0,0],[2,"top",[0,8],-90,0],[3,"right",[0,4,8],0,-90],[4,"left",[0,2,6,8],0,90],[5,"bottom",[0,2,4,6,8],90,0],[6,"back",[0,2,3,5,6,8],0,180]])assert.ok(dice.includes(`{value:${value},side:"${side}",pips:[${pips}],x:${x},y:${y}}`));
 assert.match(dice,/f.value===roll.value/);
 assert.match(dice,/roll.success/);
 assert.ok(!dice.includes("Math.random"));
 assert.match(css,/transform-style:preserve-3d/);assert.match(css,/@keyframes det-dice-tumble/);
 assert.match(css,/prefers-reduced-motion:reduce/);
 assert.match(table,/roll.seq<=seenRoll.current.seq/);
 assert.match(table,/positions:\{\.\.\.g.positions,\[animatedRoll.id\]:animatedRoll.from\}/);
 assert.match(table,/inert=\{!!animatedRoll\}/);
});

test("guess immediately opens evidence, responder must select and latest private clue is highlighted",()=>{
 assert.match(table,/setTab\("evidence"\);setSubmittingGuess\(true\)/);
 assert.match(table,/mustShow\|\|myPending\)setTab\("evidence"\)/);
 assert.match(table,/Jogadores consultados/);
 assert.match(table,/Está pensando…/);assert.match(table,/Não tinha nenhuma carta do palpite/);
 assert.match(table,/Pistas recebidas/);assert.match(table,/g\.shownCards\]\.reverse\(\)/);
 assert.match(table,/data-latest=\{i===0\}/);assert.match(table,/Última pista/);
 assert.match(table,/É obrigatório mostrar uma/);
 assert.match(css,/det-received-list>li\[data-latest="true"\]/);
});
test("separate final guess action appears last on map with explicit confirmation and safe loss state",()=>{
 assert.match(table,/Dar palpite final/);assert.match(table,/Tem certeza que quer dar o palpite final/);
 assert.match(table,/Se você errar, perderá o jogo/);
 assert.match(table,/type:"final",suspect:Number\(suspect\),weapon:Number\(weapon\)/);
 assert.match(table,/Você não acertou o chute e perdeu/);
 assert.match(table,/!isEliminated&&g.solution!==undefined/);
 assert.ok(table.indexOf('className="det-final-footer"')>table.indexOf('className="det-private-feedback"'));
 assert.ok(table.indexOf('className="det-final-footer"')<table.indexOf('className="det-tabs"'));
 assert.match(css,/\.det-final-cta/);assert.match(css,/data-eliminated="true"/);
});
test("native suspect and weapon dropdowns highlight only cards from the investigator's own hand",()=>{
 assert.match(table,/const inHand=\(category:Category,i:number\)=>g\.hand\.some\(c=>c\.category===category&&c\.index===i\)/);
 assert.match(table,/const own=inHand\(category,i\)/);
 assert.match(table,/data-in-hand=\{own\}>\{own\?"◆ "\+name\+" — Você tem esta carta"/);
 assert.match(table,/suspects\.map\(\(name,i\)=>guessOption\("suspect",name,i\)\)/);
 assert.match(table,/weapons\.map\(\(name,i\)=>guessOption\("weapon",name,i\)\)/);
 assert.match(table,/data-in-hand=\{suspect!==""&&inHand\("suspect",Number\(suspect\)\)\}/);
 assert.match(table,/data-in-hand=\{weapon!==""&&inHand\("weapon",Number\(weapon\)\)\}/);
 assert.match(css,/\.det-guess-fields select option\[data-in-hand="true"\].*font-weight:800/);
 assert.match(css,/\.det-guess-fields select\[data-in-hand="true"\]/);
});
