import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
test("Both game lobbies offer a visible link to the game picker",()=>{
  for(const path of ["uno","dos"]){
    const source=readFileSync(new URL("../src/routes/"+path+".tsx",import.meta.url),"utf8");
    assert.match(source,/<Link to="\/"[^>]*>(?:(?!<\/Link>)[\s\S])*?Escolher outro jogo(?:(?!<\/Link>)[\s\S])*?<\/Link>/);
  }
});
