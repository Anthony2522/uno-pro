import test from "node:test";import assert from "node:assert/strict";import {readFileSync} from "node:fs";
test("DOS and UNO use the same lobby controls, header, join code and room dialog",()=>{
 const read=p=>readFileSync(p,"utf8");
 const uno=read("src/routes/uno.tsx"),dos=read("src/routes/dos.tsx"),header=read("src/components/uno/AppHeader.tsx"),create=read("src/components/uno/CreateRoomDialog.tsx");
 for(const source of [uno,dos])for(const c of ["LobbyHero","AppHeader","JoinByCode","CreateRoomDialog"])assert.ok(source.includes("<"+c),c);
 assert.match(dos,/<LobbyRoomList/);assert.match(read("src/components/uno/PublicRooms.tsx"),/<LobbyRoomList/);
 assert.match(header,/game==="dos"/);assert.match(create,/capacity=dosCreate\?4:20/);assert.match(dos,/dosCreate=/);
 assert.match(dos,/<DialogContent className="dos-theme glass-strong/);
});

test("DOS empty-room decoration has explicit block sizing and the shared UNO spacing",()=>{
 const source=readFileSync("src/routes/dos.tsx","utf8");
 assert.match(source,/decorative\?"block h-\[68px\] w-12"/);
 assert.match(source,/left:16\+i\*16,top:i===1\?0:4/);
 assert.match(source,/<DosCard card=\{\{face,id:-10-i\}\} decorative\/>/);
});
