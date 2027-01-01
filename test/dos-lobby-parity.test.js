import test from "node:test";import assert from "node:assert/strict";import {readFileSync} from "node:fs";
test("DOS, UNO and Apocalipse Z use the same lobby controls, header, join code and room dialog",()=>{
 const read=p=>readFileSync(p,"utf8");
 const uno=read("src/routes/uno.tsx"),dos=read("src/routes/dos.tsx"),header=read("src/components/uno/AppHeader.tsx"),create=read("src/components/uno/CreateRoomDialog.tsx");
 for(const source of [uno,dos,read("src/routes/apocalipse.tsx")])for(const c of ["LobbyHero","AppHeader","JoinByCode","CreateRoomDialog"])assert.ok(source.includes("<"+c),c);
 assert.match(dos,/<LobbyRoomList/);assert.match(read("src/components/uno/PublicRooms.tsx"),/<LobbyRoomList/);
 assert.match(header,/game==="dos"/);assert.match(create,/capacity=azCreate\|\|detectiveCreate\?8:dosCreate\?10:20/);assert.match(dos,/dosCreate=/);
 assert.match(dos,/<DialogContent className="dos-theme glass-strong/);
});
