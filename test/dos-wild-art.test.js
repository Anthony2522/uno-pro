import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const route=readFileSync(new URL("../src/routes/dos.tsx",import.meta.url),"utf8");
const wild=readFileSync(new URL("../src/components/dos/DosWildFace.tsx",import.meta.url),"utf8");
test("DOS table and manual use the same first-edition wild card artwork",()=>{
  assert.match(route,/card\.face==="W2"\|\|card\.face\.endsWith\("#"\)/);
  assert.match(route,/special\?<DosWildFace card=\{card\}\/>/);
  assert.match(route,/<DosCard card=\{s\.card\}/);
  assert.match(route,/<DosCard key=\{c\.id\} card=\{c\}/);
  assert.match(route,/face:"W2",id:-1/);
  assert.match(route,/face:"r#",id:-2/);
  assert.match(wild,/<circle cx="35" cy="50" r="32\.5" fill="#fff"\/>/);
  assert.match(wild,/M35 50 L35 19 A31 31 0 0 0 4 50 Z" fill=\{wildColors\.r\}/);
  assert.match(wild,/M35 50 L35 19 A31 31 0 0 1 66 50 Z" fill=\{wildColors\.b\}/);
  assert.match(wild,/M35 50 L4 50 A31 31 0 0 0 35 81 Z" fill=\{wildColors\.y\}/);
  assert.match(wild,/M35 50 L66 50 A31 31 0 0 1 35 81 Z" fill=\{wildColors\.g\}/);
  assert.doesNotMatch(wild,/rotate\(-30/);
});
