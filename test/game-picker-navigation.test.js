import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
test("Both game lobbies offer a visible link to the game picker",()=>{
  for(const path of ["uno","dos"]){
    const source=readFileSync(new URL("../src/routes/"+path+".tsx",import.meta.url),"utf8");
    assert.match(source,/<Link to="\/"[^>]*>(?:(?!<\/Link>)[\s\S])*?Escolher outro jogo(?:(?!<\/Link>)[\s\S])*?<\/Link>/);
  }
});

test("Header has no redundant game picker icon; lobby links remain",()=>{
  for(const path of ["src/components/uno/AppHeader.tsx","src/routes/dos.tsx"]){
    const source=readFileSync(new URL("../"+path,import.meta.url),"utf8");
    assert.doesNotMatch(source,/LayoutGrid/);
  }
});

test("DOS Pro is open to every player from the hub",()=>{
  const source=readFileSync(new URL("../src/routes/index.tsx",import.meta.url),"utf8");
  assert.equal((source.match(/<Link to="\/dos"/g)||[]).length,1);
  assert.doesNotMatch(source,/DosComingSoon/);
});
test("DOS direct route and online RPC no longer require developer permission",()=>{
  const route=readFileSync(new URL("../src/routes/dos.tsx",import.meta.url),"utf8");
  const server=readFileSync(new URL("../server.js",import.meta.url),"utf8");
  assert.match(route,/component:DosPage/);
  assert.doesNotMatch(route,/DosAccessGate/);
  assert.doesNotMatch(server,/if \(!is_dev\) throw new RpcError\("DEV_ACCESS_DENIED", 403\);/);
});
