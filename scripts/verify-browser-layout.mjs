// Real browser layout checks against an isolated in-process test server.
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import {chromium} from "playwright";
import {createServer} from "../server.js";
import {proRpc} from "../server/pro.js";
import {store} from "../server/game.js";
const server=createServer();
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const origin="http://127.0.0.1:"+server.address().port;
const browser=await chromium.launch({headless:true});
await mkdir("layout-screenshots",{recursive:true});
const rpc=(fn,args)=>proRpc(fn,args);
function makeFixture(n){
  const players=Array.from({length:n},(_,i)=>rpc("register_guest",{p_nickname:"Jogador "+(i+1)}));
  const host=players[0],{code}=rpc("create_room",{p_token:host.token,p_name:"Visual "+n,p_max_players:n});
  for(const p of players.slice(1))rpc("join_room",{p_token:p.token,p_code:code});
  rpc("start_game",{p_token:host.token,p_code:code});
  const game=store.roomsByCode.get(code).game,order=game.turn_order;
  game.turn_idx=(order.indexOf(host.guest_id)+Math.floor(n/2))%n;
  game.deal_ends_at=0;game.turn_started_at=Date.now();game.round_ends_at=null;
  return {host,code,active:order[game.turn_idx]};
}
async function pageFor(guest,viewport){
  const page=await browser.newPage({viewport,deviceScaleFactor:1});
  await page.addInitScript(g=>{
    localStorage.setItem("unopro.guest.v1",JSON.stringify(g));
    localStorage.setItem("unopro.manual.introduction.v1","shown");
  },guest);
  return page;
}
try{
  for(const n of [2,3,4,6,8,12,20]){
    const {host,code,active}=makeFixture(n);
    for(const viewport of [{width:360,height:640},{width:390,height:844},{width:1440,height:900}]){
      const page=await pageFor(host,viewport);
      try{
        await page.goto(origin+"/sala/"+code,{waitUntil:"domcontentloaded"});
        const activeSeat=page.locator('[data-player-seat="'+active+'"]');
        await activeSeat.locator(".uno-turn-ring").waitFor({state:"visible",timeout:15000});
        await page.waitForTimeout(380);
        const rect=await activeSeat.evaluate(el=>{
          const avatar=el.querySelector(".uno-seat-avatar").getBoundingClientRect();
          const ring=el.querySelector(".uno-turn-ring").getBoundingClientRect();
          const arena=document.querySelector(".uno-photo-arena").getBoundingClientRect();
          const header=document.querySelector("header").getBoundingClientRect();
          const portal=document.querySelector(".uno-deck-vortex").getBoundingClientRect();
          const draw=document.querySelector("[data-draw-pile]").getBoundingClientRect();
          const discard=document.querySelector("[data-discard-pile]").getBoundingClientRect();
          return {avatarTop:avatar.top,ringTop:ring.top,arenaTop:arena.top,headerBottom:header.bottom,
            portalX:(portal.left+portal.right)/2,pilesX:(draw.left+discard.right)/2,portalWidth:portal.width,
            avatarScale:getComputedStyle(el.querySelector(".uno-seat-avatar")).scale};
        });
        const id=n+"players-"+viewport.width+"x"+viewport.height;
        if([2,4,8,20].includes(n))await page.screenshot({path:"layout-screenshots/"+id+".png"});
        assert.ok(rect.avatarTop>=Math.max(rect.headerBottom,rect.arenaTop)-1,id+" avatar overlaps header "+JSON.stringify(rect));
        assert.ok(rect.ringTop>=Math.max(rect.headerBottom,rect.arenaTop)-2,id+" ring overlaps header "+JSON.stringify(rect));
        assert.ok(parseFloat(rect.avatarScale)>1.4,id+" active avatar must grow");
        assert.ok(rect.portalWidth>100&&Math.abs(rect.portalX-rect.pilesX)<12,id+" portal must sit under both piles");
        console.log("Layout verified",id,JSON.stringify(rect));
      }finally{await page.close();}
    }
  }
  const guest=rpc("register_guest",{p_nickname:"Comparar lobby"});
  for(const route of ["/uno","/dos"]){
    const page=await pageFor(guest,{width:390,height:844});
    try{
      await page.goto(origin+route,{waitUntil:"domcontentloaded"});
      const create=page.getByRole("button",{name:"Criar sala",exact:true}).first();
      await create.waitFor({state:"visible",timeout:15000});
      await page.screenshot({path:"layout-screenshots/lobby"+route.replace("/","-")+".png"});
      await create.click();
      const dialog=page.getByRole("dialog");
      await dialog.waitFor({state:"visible"});
      await dialog.getByText("Visibilidade",{exact:true}).waitFor();
      await dialog.getByText("Máximo de jogadores",{exact:true}).waitFor();
      await page.screenshot({path:"layout-screenshots/create"+route.replace("/","-")+".png"});
      console.log("Shared lobby and create dialog verified",route);
    }finally{await page.close();}
  }
}finally{
  await browser.close();
  server.closeAllConnections?.();
  await new Promise(resolve=>server.close(resolve));
}
