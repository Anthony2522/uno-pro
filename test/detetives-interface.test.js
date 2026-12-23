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
