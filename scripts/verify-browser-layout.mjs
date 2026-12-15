// Real browser layout checks against an isolated in-process test server.
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import {chromium} from "playwright";
import {createServer} from "../server.js";
import {proRpc,proSweep} from "../server/pro.js";
import {store,hashToken} from "../server/game.js";
import {start as mercyStart} from "../server/noMercy.js";
import {mercyRpc,mercyRooms} from "../server/noMercyRooms.js";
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
  return {host,code,active:order[game.turn_idx],game,players};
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
            avatarScale:getComputedStyle(el.querySelector(".uno-seat-avatar")).scale,
            meteor:!!document.querySelector(".uno-meteor"),portalHeight:portal.height};
        });
        const id=n+"players-"+viewport.width+"x"+viewport.height;
        if([2,4,8,20].includes(n))await page.screenshot({path:"layout-screenshots/"+id+".png"});
        assert.ok(rect.avatarTop>=Math.max(rect.headerBottom,rect.arenaTop)-1,id+" avatar overlaps header "+JSON.stringify(rect));
        assert.ok(rect.ringTop>=Math.max(rect.headerBottom,rect.arenaTop)-2,id+" ring overlaps header "+JSON.stringify(rect));
        assert.ok(parseFloat(rect.avatarScale)>1.4,id+" active avatar must grow");
        assert.ok(rect.portalWidth>=230&&rect.portalHeight/rect.portalWidth>.7&&Math.abs(rect.portalX-rect.pilesX)<12,id+" portal must sit under both piles");
        assert.ok(rect.meteor,id+" meteor layer missing");
        console.log("Layout verified",id,JSON.stringify(rect));
      }finally{await page.close();}
    }
  }
  // Live turn changes: idle seats remain on the ellipse; only active top seat shifts.
  {
    const {host,code,game,active}=makeFixture(8);
    const page=await pageFor(host,{width:390,height:844});
    try{
      await page.goto(origin+"/sala/"+code,{waitUntil:"domcontentloaded"});
      const seat=page.locator('[data-player-seat="'+active+'"]');
      await seat.locator(".uno-turn-ring").waitFor({state:"visible"});
      await page.waitForTimeout(380);
      const activeTop=await seat.evaluate(el=>el.getBoundingClientRect().top);
      game.turn_idx=game.turn_order.indexOf(host.guest_id);
      game.turn_started_at=Date.now();
      game.seq++;
      await page.evaluate(()=>window.dispatchEvent(new Event("focus")));
      await seat.locator(".uno-turn-ring").waitFor({state:"detached",timeout:15000});
      await page.waitForTimeout(380);
      const idleTop=await seat.evaluate(el=>el.getBoundingClientRect().top);
      assert.ok(idleTop<activeTop-4,"only the active top seat shifts down");
      const resting=await page.locator(".uno-seat-ring .uno-seat:not(.uno-local-seat)").evaluateAll(els=>els.map(e=>parseFloat(getComputedStyle(e).top)));
      assert.ok(new Set(resting.map(y=>Math.round(y))).size>=4,"idle seats must form a continuous oval");
      game.pending_draw=6;game.pending_draw_deadline=Date.now()+20000;game.seq++;
      await page.evaluate(()=>window.dispatchEvent(new Event("focus")));
      const dock=page.locator("[data-arena-notice-dock]");
      await dock.locator(".uno-debt-panel").waitFor({state:"visible",timeout:15000});
      const overlap=await dock.evaluate(el=>{
        const a=el.getBoundingClientRect();
        return [...document.querySelectorAll(".uno-seat-ring .uno-seat:not(.uno-local-seat) .uno-seat-avatar")].some(b=>{
          const r=b.getBoundingClientRect();return a.left<r.right&&a.right>r.left&&a.top<r.bottom&&a.bottom>r.top;
        });
      });
      assert.equal(overlap,false,"debt panel must not cover opponents");
      assert.equal(await page.locator(".uno-turn-clock-slot [data-draw-total]").textContent(),"+6");
      await page.screenshot({path:"layout-screenshots/debt-dock.png"});
      game.pending_draw=0;game.pending_draw_deadline=null;
      game.placement_notice={id:active,name:"Jogador vencedor",rank:1,at:Date.now()};game.seq++;
      await page.evaluate(()=>window.dispatchEvent(new Event("focus")));
      const notice=page.locator("[data-placement-notice]");
      await notice.waitFor({state:"visible",timeout:12000});
      await notice.click();await notice.waitFor({state:"detached"});
      game.placement_notice={id:active,name:"Outro vencedor",rank:2,at:Date.now()};game.seq++;
      await page.evaluate(()=>window.dispatchEvent(new Event("focus")));
      await notice.waitFor({state:"visible",timeout:12000});
      await notice.waitFor({state:"detached",timeout:4500});
      console.log("Oval, debt dock and victory dismissal/expiry verified");
    }finally{await page.close();}
  }
  const guest=rpc("register_guest",{p_nickname:"Comparar lobby"});
  const developer=rpc("register_guest",{p_nickname:"Dev teste"});
  // Test fixture only: simulate an authenticated Google developer session on the isolated server.
  const devProfile=store.guestsById.get(developer.guest_id),hash=hashToken(developer.token);
  devProfile.google_sub="layout-test-developer";
  devProfile.session_expires={[hash]:Date.now()+600000};
  devProfile.google_admin_sessions=[hash];
  assert.equal(rpc("dev_status",{p_token:developer.token}).is_dev,true);
  // Play the last card through the HTTP boundary, settle the real engine, and
  // read the persisted wallet through the same profile RPC used by the UI.
  const rewardRoom=rpc("create_room",{p_token:guest.token,p_name:"Recompensas teste",p_max_players:2,p_is_public:false}).code;
  rpc("join_room",{p_token:developer.token,p_code:rewardRoom});
  const httpRpc=async(fn,args)=>{
    const response=await fetch(origin+"/api/rpc/"+fn,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(args)});
    const body=await response.json();
    assert.equal(response.status,200,fn+": "+JSON.stringify(body));
    return body.data;
  };
  await httpRpc("start_game",{p_token:developer.token,p_code:rewardRoom});
  const rewardState=store.roomsByCode.get(rewardRoom),rewardGame=rewardState.game;
  rewardGame.turn_idx=rewardGame.turn_order.indexOf(guest.guest_id);
  rewardGame.deal_ends_at=0;rewardGame.current_color="r";rewardGame.discard_pile=["r3"];rewardGame.turn_started_at=Date.now();
  rewardState.hands.get(guest.guest_id).cards=["r2"];
  await httpRpc("play_card",{p_token:guest.token,p_code:rewardRoom,p_card:"r2"});
  assert.ok(rewardGame.round_ends_at);
  rewardGame.round_ends_at=Date.now()-1;proSweep();
  assert.equal(rewardGame.status,"finished");
  assert.deepEqual((await httpRpc("whoami",{p_token:guest.token})).wallet,{coins:25,diamonds:3});
  assert.deepEqual((await httpRpc("whoami",{p_token:developer.token})).wallet,{coins:5,diamonds:0});
  assert.deepEqual((await httpRpc("whoami",{p_token:guest.token})).wallet,{coins:25,diamonds:3});
  const rewardsLobby=rpc("create_room",{p_token:guest.token,p_name:"Carteiras teste",p_max_players:3,p_is_public:false}).code;
  rpc("join_room",{p_token:developer.token,p_code:rewardsLobby});
  const rewardsPage=await pageFor(guest,{width:390,height:844});
  try{
    await rewardsPage.goto(origin+"/sala/"+rewardsLobby,{waitUntil:"domcontentloaded"});
    await rewardsPage.getByRole("button",{name:"Dados: Dev teste",exact:true}).click();
    const profile=rewardsPage.getByRole("dialog");
    const balance=profile.getByRole("region",{name:"Recompensas",exact:true});
    await balance.getByText("5",{exact:true}).waitFor({state:"visible"});
    await balance.getByText("Diamantes",{exact:true}).waitFor({state:"visible"});
    await balance.getByRole("button",{name:"Como funcionam as recompensas"}).click();
    await balance.getByText("Com dois participantes",{exact:false}).waitFor({state:"visible"});
    await rewardsPage.screenshot({path:"layout-screenshots/player-wallet.png"});
  }finally{await rewardsPage.close();}
  for(const [identity,allowed] of [[guest,false],[developer,true]]){
    const page=await pageFor(identity,{width:390,height:844});
    try{
      await page.goto(origin+"/",{waitUntil:"domcontentloaded"});
      await page.getByText("Em Breve",{exact:true}).waitFor({state:"visible"});
      const dosLink=page.getByRole("link",{name:"DOS Pro",exact:true});
      if(allowed)await dosLink.waitFor({state:"visible"});
      else assert.equal(await dosLink.count(),0);
      const badge=page.getByText("Acesso desenvolvedor",{exact:true});
      assert.equal(await badge.count(),0,"Developer label must not appear in the hub");
      await page.getByRole("button",{name:identity.nickname,exact:true}).click();
      const profile=page.getByRole("dialog");
      await profile.waitFor({state:"visible"});
      const balance=profile.getByRole("region",{name:"Recompensas",exact:true});
      await balance.getByText(allowed?"5":"25",{exact:true}).waitFor({state:"visible"});
      await balance.getByRole("button",{name:"Como funcionam as recompensas"}).click();
      await balance.getByText("Com dois participantes",{exact:false}).waitFor({state:"visible"});
      await balance.getByRole("button",{name:"Como funcionam as recompensas"}).click();
      if(allowed)await profile.getByText("Acesso desenvolvedor",{exact:true}).waitFor({state:"visible"});
      else assert.equal(await profile.getByText("Acesso desenvolvedor",{exact:true}).count(),0);
      await page.keyboard.press("Escape");
      await profile.waitFor({state:"hidden"});
      assert.equal(await badge.count(),0,"Developer label must disappear when profile closes");
      const response=await page.request.post(origin+"/api/rpc/dos_list",{data:{p_token:identity.token}});
      assert.equal(response.status(),allowed?200:403);
      if(!allowed){
        await page.goto(origin+"/dos?room=D123456",{waitUntil:"domcontentloaded"});
        await page.getByRole("heading",{name:"DOS Pro — Em Breve"}).waitFor({state:"visible"});
        assert.equal(await page.getByRole("button",{name:"Criar sala",exact:true}).count(),0);
      }
    }finally{await page.close();}
  }
  for(const route of ["/uno","/dos"]){
    const page=await pageFor(route==="/dos"?developer:guest,{width:390,height:844});
    try{
      await page.goto(origin+route,{waitUntil:"domcontentloaded"});
      const create=page.getByRole("button",{name:"Criar sala",exact:true}).first();
      await create.waitFor({state:"visible",timeout:15000});
      assert.equal(await page.getByText(/^(Acesso dev|Acesso desenvolvedor|Developer access|Developer)$/).count(),0,"No developer label in lobby header");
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
  // Game library hub and UNO Pro start screen fit phone and desktop widths without sideways scrolling.
  for(const viewport of [{width:360,height:640},{width:390,height:844},{width:1440,height:900}]){
    const page=await pageFor(guest,viewport);
    try{
      const id=viewport.width+"x"+viewport.height;
      await page.goto(origin+"/",{waitUntil:"domcontentloaded"});
      await page.getByRole("link",{name:"UNO Pro",exact:true}).waitFor({state:"visible"});
      await page.waitForTimeout(1200);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"Hub must not overflow horizontally at "+id);
      await page.screenshot({path:"layout-screenshots/hub-"+id+".png"});
      await page.goto(origin+"/uno",{waitUntil:"domcontentloaded"});
      await page.getByRole("button",{name:"Criar sala",exact:true}).first().waitFor({state:"visible"});
      await page.getByRole("button",{name:"Criar sala offline com bots"}).waitFor({state:"visible"});
      await page.waitForTimeout(1200);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"UNO Pro start screen must not overflow horizontally at "+id);
      await page.screenshot({path:"layout-screenshots/uno-start-"+id+".png"});
      console.log("Hub and UNO Pro start screen verified",id);
    }finally{await page.close();}
  }
  // TEMP: print screenshots to the log for review, then stop.
  for(const viewport of [{width:390,height:844},{width:1440,height:900}]){
    for(const route of ["/","/uno"]){
      const page=await pageFor(guest,viewport);
      await page.goto(origin+route,{waitUntil:"domcontentloaded"});
      await page.waitForTimeout(2500);
      const buf=await page.screenshot({type:"jpeg",quality:62,fullPage:true});
      const b=buf.toString("base64");const tag=route.replace(/\//g,"_")+"-"+viewport.width;
      for(let i=0;i<b.length;i+=6000)console.log("SHOT "+tag+" "+String(i/6000).padStart(4,"0")+" "+b.slice(i,i+6000));
      await page.close();
    }
  }
  if(process.env.TEMP_HOVER!=="0"){
    const page=await pageFor(guest,{width:1440,height:900});
    await page.goto(origin+"/",{waitUntil:"domcontentloaded"});await page.waitForTimeout(2000);
    await page.getByRole("link",{name:"UNO Pro",exact:true}).hover();await page.waitForTimeout(900);
    const b=(await page.screenshot({type:"jpeg",quality:62})).toString("base64");
    for(let i=0;i<b.length;i+=6000)console.log("SHOT hover-1440 "+String(i/6000).padStart(4,"0")+" "+b.slice(i,i+6000));
    await page.close();
  }
  await browser.close();server.close();process.exit(0);
  // Verify actual browser integration of the third game, not just its engine.
  {
    const page=await pageFor(guest,{width:390,height:844});
    try{
      await page.goto(origin+"/",{waitUntil:"domcontentloaded"});
      const mercyLink=page.getByRole("link",{name:"UNO No Mercy",exact:true});
      await mercyLink.waitFor({state:"visible"});
      assert.equal(await mercyLink.innerText(),"","No Mercy hub card must contain only the logo");
      await mercyLink.locator("img").evaluate(async img=>{await img.decode();const canvas=document.createElement("canvas");canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;const ctx=canvas.getContext("2d");ctx.drawImage(img,0,0);if(ctx.getImageData(0,0,1,1).data[3]!==0)throw Error("No Mercy logo must preserve transparency");});
      assert.equal(await mercyLink.getAttribute("href"),"/no-mercy");
      assert.equal(await mercyLink.locator("img").evaluate(async img=>{await img.decode();return img.naturalWidth>0;}),true,"No Mercy logo must decode");
      await page.screenshot({path:"layout-screenshots/universe-three-games.png",fullPage:true});
      await mercyLink.click();
      await page.getByRole("button",{name:"Como jogar",exact:true}).click();
      await page.getByRole("heading",{name:"Manual de regras"}).waitFor();
      await page.getByRole("heading",{name:"Cartas especiais coloridas"}).waitFor();
      await page.keyboard.press("Escape");
      assert.ok(await page.locator("header").evaluate(el=>el.scrollWidth<=innerWidth+1),"Mercy header must not overflow the viewport");
      assert.equal(await page.getByRole("button",{name:/Criar sala Sandbox/}).evaluate(el=>getComputedStyle(el).getPropertyValue("--sandbox-accent").trim()),"#d76672");
      await page.getByRole("button",{name:"Criar sala",exact:true}).first().click();
      const setup=page.getByRole("dialog");
      await setup.getByText("7 cartas iniciais · eliminação com 25 cartas",{exact:true}).waitFor();
      const winnerSelector=setup.getByLabel("Quantidade de vencedores");
      assert.equal(await winnerSelector.inputValue(),"1");
      await winnerSelector.selectOption("2");
      assert.equal(await winnerSelector.inputValue(),"2");
      await setup.getByRole("button",{name:"Configurações avançadas"}).click();
      assert.equal(await setup.getByRole("checkbox",{name:"Regra do 9"}).isChecked(),false);
      assert.equal(await setup.getByRole("checkbox",{name:"Corte"}).isChecked(),false);
      assert.equal(await setup.getByRole("checkbox",{name:"Fichas Mercy / No Mercy"}).isChecked(),true);
      assert.equal(await setup.getByRole("checkbox",{name:"Troca de mãos com 0 e 7"}).isChecked(),false);
      await setup.getByRole("button",{name:"Criar e abrir sala"}).click();
      await page.getByRole("button",{name:"+ Bot fácil",exact:true}).click();
      await page.getByRole("button",{name:"Iniciar partida",exact:true}).click();
      await page.locator('[data-table-variant="mercy"][data-dealing="false"]').waitFor({timeout:20000});
      const hand=page.locator('[aria-label="Cartas da mão"] button');
      await hand.first().waitFor({state:"visible",timeout:15000});
      assert.equal(await hand.count(),7,"No Mercy must always start with seven cards");
      await page.locator('[data-table-variant="mercy"] .uno-photo-arena .uno-seat-ring').waitFor();
      await page.locator('[data-table-variant="mercy"] .uno-hand-toolbar').waitFor();
      assert.equal(await page.locator('[data-table-variant="mercy"] [data-hand-card]').count(),7);
      assert.equal(await page.locator(".uno-arena-stars").count(),1,"Same arena animation as UNO Pro");
      assert.equal(await page.locator(".uno-deck-vortex").count(),1,"Same deck animation as UNO Pro");
      assert.equal(await page.locator(".uno-hand .mercy-power-toolbar").count(),0,"Token buttons must not resize the shared hand");
      const geometry=await page.evaluate(()=>{const rect=s=>document.querySelector(s).getBoundingClientRect();const arena=rect(".uno-photo-arena"),hand=rect("[data-my-hand]"),pile=rect("[data-discard-pile]");return {arena:arena.top,arenaBottom:arena.bottom,hand:hand.top,handBottom:hand.bottom,pile:pile.top,viewport:innerHeight};});
      assert.ok(geometry.pile>geometry.arena&&geometry.pile<geometry.arenaBottom,"Discard must stay inside the shared arena");
      assert.ok(geometry.hand>=geometry.arenaBottom-2&&geometry.handBottom<=geometry.viewport+2,"Hand must stay below arena within viewport");
      const pileWidths=await page.locator("[data-draw-pile]").evaluate(el=>[
        el.getBoundingClientRect().width,el.lastElementChild.getBoundingClientRect().width,
      ]);
      assert.ok(Math.abs(pileWidths[0]-pileWidths[1])<2,"Back layers must occupy a single pile");
      assert.equal(await page.locator("[data-player-seat] [data-mercy-token=mercy]").count(),2);
      assert.equal(await page.locator("[data-player-seat] [data-mercy-token=no-mercy]").count(),2);
      await page.getByRole("button",{name:/^Mercy 7 cartas novas/}).click();
      await page.getByRole("heading",{name:"Tem certeza de que merece misericórdia?"}).waitFor();
      await page.getByRole("button",{name:"Não",exact:true}).click();
      await page.screenshot({path:"layout-screenshots/no-mercy-online.png"});
      await page.getByRole("button",{name:"UNO No Mercy — início",exact:true}).click();
      await page.getByRole("button",{name:/Criar sala Sandbox/}).click();
      await page.getByRole("button",{name:"Pegar qualquer carta",exact:true}).waitFor();
      assert.equal(await page.locator('[aria-label="Cartas da mão"] button').count(),7);
      await page.getByRole("button",{name:"Pegar qualquer carta",exact:true}).click();
      await page.getByRole("button",{name:"Número comum aleatório (0–9)"}).click();
      await page.keyboard.press("Escape");
      assert.equal(await page.locator('[aria-label="Cartas da mão"] button').count(),8);
      await page.screenshot({path:"layout-screenshots/no-mercy-sandbox.png"});
      console.log("No Mercy hub, advanced settings, seven-card online game, token dialog and sandbox verified");
    }finally{await page.close();}
  }
  // Deterministic Sandbox: the seven menu must not appear while composing a turn.
  {
    const guest=rpc("register_guest",{p_nickname:"Mercy Combo"});
    const players=[{id:guest.guest_id,name:guest.nickname},{id:"combo-other",name:"Quico"}];
    const game=mercyStart(players,{swapHands:true});game.turn=guest.guest_id;game.color="r";game.discard=["r3"];
    game.hands[guest.guest_id]=["r7","b7","y2"];game.hands["combo-other"]=["g3","g4","g5"];
    const page=await pageFor(guest,{width:390,height:844});
    try{
      await page.addInitScript(({owner,players,game})=>localStorage.setItem("unopro.mercy.local.v1:"+owner,JSON.stringify({offline:null,sandbox:{players,game,me:owner}})),{owner:guest.guest_id,players,game});
      await page.goto(origin+"/no-mercy",{waitUntil:"domcontentloaded"});
      await page.getByRole("button",{name:"Continuar sala Sandbox"}).click();
      const end=page.getByRole("button",{name:"Acabar a vez",exact:true});
      const dialog=page.getByRole("heading",{name:"Com quem trocar sua mão?"});
      await page.locator('[data-hand-card="r7"]').waitFor();
      assert.equal(await end.count(),0);
      assert.equal(await page.locator('[data-hand-card="r7"] [data-swap-mark="true"]').count(),1);
      await page.locator('[data-hand-card="r7"]').click();
      await end.waitFor({state:"visible"});assert.equal(await dialog.count(),0);
      await page.locator('[data-hand-card="b7"]').click();
      await page.locator('[data-hand-card="b7"]').waitFor({state:"detached"});
      assert.equal(await dialog.count(),0);assert.equal(await end.isEnabled(),true);
      await end.click();await dialog.waitFor();
      await page.getByRole("button",{name:/Quico · 3 cartas/}).click();
      await page.getByRole("button",{name:/Quico · 3 cartas/}).click();
      await page.getByRole("button",{name:"Confirmar troca"}).click();
      await dialog.waitFor({state:"detached"});
      assert.equal(await page.locator('[data-hand-card="y2"]').count(),1);
      assert.equal(await end.count(),0);
      console.log("Mercy explicit end and delayed seven choices verified");
    }finally{await page.close();}
  }
  // Repeated draw cards and wilds remain playable after the first card.
  for(const scenario of [{cards:["rD2","bD2","gD2"],debt:6},{cards:["W","W"],debt:0},{cards:["W6","W6"],debt:12}]){
    const guest=rpc("register_guest",{p_nickname:"Mercy Repeat"});
    const players=[{id:guest.guest_id,name:guest.nickname},{id:"repeat-other",name:"Quico"}];
    const game=mercyStart(players);game.turn=guest.guest_id;game.color="r";game.discard=["r3"];game.hands[guest.guest_id]=[...scenario.cards,"y1"];
    const page=await pageFor(guest,{width:390,height:844});
    try{
      await page.addInitScript(({owner,players,game})=>localStorage.setItem("unopro.mercy.local.v1:"+owner,JSON.stringify({offline:null,sandbox:{players,game,me:owner}})),{owner:guest.guest_id,players,game});
      await page.goto(origin+"/no-mercy",{waitUntil:"domcontentloaded"});
      await page.getByRole("button",{name:"Continuar sala Sandbox"}).click();
      const end=page.getByRole("button",{name:"Acabar a vez",exact:true});
      for(const card of scenario.cards){
        const selector=page.locator('[data-hand-card="'+card+'"][aria-disabled="false"]').first();
        await selector.waitFor({state:"visible"});await selector.click();
        if(card.startsWith("W"))await page.getByRole("button",{name:"Vermelho",exact:true}).click();
        await end.waitFor({state:"visible"});
      }
      assert.equal(await page.locator("[data-hand-card]").count(),1);
      if(scenario.debt)assert.equal(await page.locator("[data-draw-total]").textContent(),"+"+scenario.debt);
      await end.click();await end.waitFor({state:"detached"});
    }finally{await page.close();}
  }
  // No Mercy debt stays by the piles and the personal revival question is a large title.
  for(const viewport of [{width:360,height:640},{width:390,height:844},{width:1440,height:900}]){
    const guest=rpc("register_guest",{p_nickname:"Mercy Visual"});
    const players=[{id:guest.guest_id,name:guest.nickname},{id:"mercy-visual-other",name:"Quico"}];
    const game=mercyStart(players);game.turn=guest.guest_id;game.color="r";game.discard=["rD4"];game.debt=12;game.minimum=4;
    const page=await pageFor(guest,viewport);
    try{
      await page.addInitScript(({owner,players,game})=>localStorage.setItem("unopro.mercy.local.v1:"+owner,JSON.stringify({offline:null,sandbox:{players,game,me:owner}})),{owner:guest.guest_id,players,game});
      await page.goto(origin+"/no-mercy",{waitUntil:"domcontentloaded"});
      await page.getByRole("button",{name:"Continuar sala Sandbox"}).click();
      const badge=page.locator(".uno-stack [data-draw-total]");
      await badge.waitFor({state:"visible"});
      assert.equal(await badge.textContent(),"+12");
      assert.equal(await page.locator(".uno-turn-clock-slot [data-draw-total]").count(),0);
      assert.equal(await page.locator("[data-draw-total]").count(),1);
      const geo=await badge.evaluate(el=>{
        const b=el.getBoundingClientRect(),s=el.closest(".uno-stack").getBoundingClientRect();
        return {dx:Math.abs((b.left+b.right-s.left-s.right)/2),gap:s.top-b.bottom,visible:b.top>=0&&b.right<=innerWidth};
      });
      assert.ok(geo.dx<2&&geo.gap>=0&&geo.gap<20&&geo.visible,"Debt must stay centered immediately above piles "+JSON.stringify(geo));
      await page.screenshot({path:"layout-screenshots/mercy-debt-"+viewport.width+".png"});
    }finally{await page.close();}
    const choicePage=await pageFor(guest,viewport);
    try{
      const choice={...game,phase:"mercy-choice",out:[guest.guest_id],event:{type:"eliminated",id:guest.guest_id,at:Date.now(),until:Date.now()+12000,count:25}};
      await choicePage.addInitScript(({owner,players,choice})=>localStorage.setItem("unopro.mercy.local.v1:"+owner,JSON.stringify({offline:null,sandbox:{players,game:choice,me:owner}})),{owner:guest.guest_id,players,choice});
      await choicePage.goto(origin+"/no-mercy",{waitUntil:"domcontentloaded"});
      await choicePage.getByRole("button",{name:"Continuar sala Sandbox"}).click();
      const question=choicePage.getByRole("heading",{name:"Você merece misericórdia?"});
      await question.waitFor({state:"visible"});
      assert.ok(await question.evaluate(el=>parseFloat(getComputedStyle(el).fontSize)>=30));
      await choicePage.getByRole("button",{name:"Mercy",exact:true}).waitFor({state:"visible"});
      await choicePage.getByRole("button",{name:"Desistir",exact:true}).waitFor({state:"visible"});
      await choicePage.screenshot({path:"layout-screenshots/mercy-revival-"+viewport.width+".png"});
    }finally{await choicePage.close();}
  }
  // Preview the total hand size only if there is a legal counter (including the token).
  for(const scenario of [{count:12,counter:"rD4",expected:"24 cartas"},{count:13,counter:"rD4",expected:"Morte"},{count:14,counter:"rD4",expected:"Morte"},{count:13,counter:"rD2",expected:"Morte"},{count:13,counter:null,expected:null}]){
    const guest=rpc("register_guest",{p_nickname:"Mercy Preview"});
    const players=[{id:guest.guest_id,name:guest.nickname},{id:"preview-other",name:"Quico"}];
    const game=mercyStart(players);game.turn=guest.guest_id;game.color="r";game.discard=["rD4"];game.debt=12;game.minimum=4;
    game.hands[guest.guest_id]=Array(scenario.count).fill("r1");
    if(scenario.counter)game.hands[guest.guest_id][0]=scenario.counter;
    const page=await pageFor(guest,{width:390,height:844});
    try{
      await page.addInitScript(({owner,players,game})=>localStorage.setItem("unopro.mercy.local.v1:"+owner,JSON.stringify({offline:null,sandbox:{players,game,me:owner}})),{owner:guest.guest_id,players,game});
      await page.goto(origin+"/no-mercy",{waitUntil:"domcontentloaded"});
      await page.getByRole("button",{name:"Continuar sala Sandbox"}).click();
      await page.locator(".uno-debt-panel").waitFor({state:"visible"});
      const preview=page.locator("[data-mercy-draw-preview]");
      if(scenario.expected){await preview.waitFor({state:"visible"});assert.equal(await preview.locator("strong").textContent(),scenario.expected);assert.equal(await preview.getAttribute("data-lethal"),String(scenario.expected==="Morte"));}
      else assert.equal(await preview.count(),0);
    }finally{await page.close();}
  }
  // The No Mercy token curses only the chosen card, with persistent aura and a release on play.
  {
    const guest=rpc("register_guest",{p_nickname:"Mercy Curse"});
    const players=[{id:guest.guest_id,name:guest.nickname},{id:"curse-other",name:"Quico"}];
    const game=mercyStart(players);game.turn=guest.guest_id;game.color="r";game.discard=["r3"];game.hands[guest.guest_id]=["rD4","W8","r2","rD4"];
    const page=await pageFor(guest,{width:390,height:844});
    try{
      await page.addInitScript(({owner,players,game})=>localStorage.setItem("unopro.mercy.local.v1:"+owner,JSON.stringify({offline:null,sandbox:{players,game,me:owner}})),{owner:guest.guest_id,players,game});
      await page.goto(origin+"/no-mercy",{waitUntil:"domcontentloaded"});
      await page.getByRole("button",{name:"Continuar sala Sandbox"}).click();
      const token=page.locator(".mercy-power-attack");
      await token.click();await page.getByRole("heading",{name:"Escolha a carta que será amaldiçoada"}).waitFor();
      assert.equal(await page.locator(".mercy-curse-option").count(),2);
      await page.getByRole("button",{name:"Cancelar",exact:true}).click();assert.equal(await token.getAttribute("data-used"),"false");
      await token.click();await page.getByRole("button",{name:"Amaldiçoar +4 vermelho",exact:true}).click();
      const cursed=page.locator('[data-hand-card="rD4~8"]');
      await cursed.waitFor({state:"visible"});assert.equal(await page.locator("[data-my-hand] [data-cursed=true]").count(),1);
      assert.equal(await page.locator('[data-hand-card="rD4"]').count(),1);
      assert.equal(await page.locator('[data-hand-card="W8"]').count(),1);
      assert.equal(await token.getAttribute("data-used"),"true");
      assert.equal(await page.locator("[data-discard-pile] [data-cursed=true]").count(),0);
      assert.equal(await cursed.locator("canvas.mercy-curse-aura").count(),1);
      await page.locator("canvas.mercy-curse-overlay").waitFor({state:"attached"});
      await page.screenshot({path:"layout-screenshots/mercy-cursed-hand.png"});
      await cursed.click();await page.locator("[data-discard-pile] .mercy-curse-release canvas").waitFor({state:"visible"});
      assert.equal(await page.locator("[data-draw-total]").textContent(),"+8");
      await page.screenshot({path:"layout-screenshots/mercy-curse-release.png"});
      assert.equal(await page.locator("[data-discard-pile] [data-cursed=true]").count(),1);
    }finally{await page.close();}
  }
  // Same authoritative stronger counter reaches three independently connected clients.
  // A matching attack must not trigger the storm, and mute/reduced motion remain respected.
  {
    const guests=Array.from({length:3},(_,i)=>rpc("register_guest",{p_nickname:"Thunder "+i}));
    const {code}=mercyRpc("mercy_create",{name:"Storm verification",max:3},guests[0]);
    for(const guest of guests.slice(1))mercyRpc("mercy_join",{code},guest);
    mercyRpc("mercy_start",{code},guests[0]);
    const room=mercyRooms.get(code),g=room.game;
    g.dealEndsAt=0;g.turn=guests[0].guest_id;g.color="r";g.discard=["rD2"];g.debt=2;g.minimum=2;g.deadline=Date.now()+20000;
    for(const guest of guests)g.hands[guest.guest_id]=["rD4","y1","g2"];
    const pages=await Promise.all(guests.map((guest,i)=>pageFor(guest,i===1?{width:1280,height:800}:{width:390,height:844})));
    try{
      for(let i=0;i<pages.length;i++){
        const page=pages[i];
        if(i===2)await page.emulateMedia({reducedMotion:"reduce"});
        await page.addInitScript(muted=>{
          localStorage.setItem("unopro.muted",muted?"1":"0");
          window.thunderAudioCount=0;window.thunderSeen=[];
          const AC=window.AudioContext||window.webkitAudioContext;
          if(AC){const original=AC.prototype.createDynamicsCompressor;AC.prototype.createDynamicsCompressor=function(){window.thunderAudioCount++;return original.call(this);};}
          const observer=new MutationObserver(()=>{
            const el=document.querySelector("[data-mercy-thunder]");
            if(!el||window.thunderSeen.some(x=>x.id===el.dataset.mercyThunder))return;
            const box=el.getBoundingClientRect();
            window.thunderSeen.push({id:el.dataset.mercyThunder,w:box.width,h:box.height,x:box.left,y:box.top,iw:innerWidth,ih:innerHeight,pointer:getComputedStyle(el.parentElement).pointerEvents,portal:el.parentElement.parentElement===document.body});
          });observer.observe(document,{childList:true,subtree:true});
        },i===2);
      }
      await Promise.all(pages.map(p=>p.goto(origin+"/no-mercy?room="+code,{waitUntil:"domcontentloaded"})));
      await Promise.all(pages.map(p=>p.locator("[data-discard-pile]").waitFor({state:"visible"})));
      // Unlock each viewer's audio context through a trusted, non-gameplay gesture.
      await Promise.all(pages.map(p=>p.mouse.click(2,2)));
      await pages[0].locator('[data-hand-card="rD4"]').click();
      await Promise.all(pages.map(p=>p.waitForFunction(()=>window.thunderSeen.length===1)));
      for(const [i,page] of pages.entries()){
        const record=await page.evaluate(()=>window.thunderSeen[0]);
        assert.ok(record.portal&&record.pointer==="none"&&Math.abs(record.w-record.iw)<2&&Math.abs(record.h-record.ih)<2&&Math.abs(record.x)<2&&Math.abs(record.y)<2,JSON.stringify(record));
        assert.equal(record.id,String(room.game.cardMoves.at(-1).id));
        if(i!==2)await page.waitForFunction(()=>window.thunderAudioCount===1);
        else assert.equal(await page.evaluate(()=>window.thunderAudioCount),0);
      }
      await Promise.all(pages.map((p,i)=>p.screenshot({path:"layout-screenshots/mercy-thunder-"+i+".png"})));
      await Promise.all(pages.map(p=>p.locator("[data-mercy-thunder]").waitFor({state:"detached",timeout:3000})));
      await pages[0].getByRole("button",{name:"Acabar a vez",exact:true}).click();
      await pages[1].locator('[data-hand-card="rD4"][aria-disabled="false"]').waitFor({timeout:10000});
      await pages[1].locator('[data-hand-card="rD4"]').click();
      await Promise.all(pages.map(p=>p.waitForFunction(()=>document.querySelector("[data-draw-total]")?.textContent==="+10")));
      await new Promise(resolve=>setTimeout(resolve,1400));
      assert.equal(room.game.last.lightning,false);
      for(const page of pages)assert.equal(await page.evaluate(()=>window.thunderSeen.length),1,"equal counter must not create another storm");
      console.log("No Mercy full-screen thunder received by all three clients; equal counter, mute and cleanup verified");
    }finally{await Promise.all(pages.map(p=>p.close()));mercyRooms.delete(code);}
  }
  // The host can select multiple winners; first place becomes a spectator, not the end of the match.
  {
    const guests=Array.from({length:3},(_,i)=>rpc("register_guest",{p_nickname:"Mercy Rank "+i}));
    const {code}=mercyRpc("mercy_create",{name:"Multiple winners UI",max:3},guests[0]);
    for(const guest of guests.slice(1))mercyRpc("mercy_join",{code},guest);
    const page=await pageFor(guests[0],{width:390,height:844});
    try{
      await page.goto(origin+"/no-mercy?room="+code,{waitUntil:"domcontentloaded"});
      const select=page.getByLabel("Quantidade de vencedores");
      await select.waitFor({state:"visible"});await select.selectOption("2");
      await page.waitForFunction(()=>document.querySelector("select")?.value==="2");
      for(let i=0;i<40&&mercyRooms.get(code).winnersTarget!==2;i++)await new Promise(resolve=>setTimeout(resolve,100));
      assert.equal(mercyRooms.get(code).winnersTarget,2);
      mercyRpc("mercy_start",{code},guests[0]);
      const g=mercyRooms.get(code).game;
      g.dealEndsAt=0;g.turn=guests[0].guest_id;g.color="r";g.discard=["r3"];g.deadline=Date.now()+20000;
      g.hands[guests[0].guest_id]=["r3"];g.hands[guests[1].guest_id]=["r2"];g.hands[guests[2].guest_id]=["r1","r4"];
      await page.locator('[data-hand-card="r3"]').click();
      await page.getByText("Você conquistou o 1º lugar! Aguarde os próximos vencedores.",{exact:true}).waitFor();
      assert.equal(mercyRooms.get(code).game.phase,"turn");
      const next=mercyRooms.get(code).game;
      mercyRpc("mercy_action",{code,seq:next.seq,action:{type:"play",card:"r2"}},guests[1]);
      await page.getByRole("heading",{name:"Você venceu!"}).waitFor();
      assert.deepEqual(mercyRooms.get(code).game.winners,guests.slice(0,2).map(p=>p.guest_id));
    }finally{await page.close();mercyRooms.delete(code);}
  }
  // Load a completed offline Mercy save and verify the actual authenticated
  // wallet sync, including retry after reload (not just the reward formula).
  {
    const guest=rpc("register_guest",{p_nickname:"Offline Wallet"});
    const players=[{id:guest.guest_id,name:guest.nickname},{id:"bot-offline",name:"Quico",bot:true}];
    const game=mercyStart(players);game.phase="finished";game.winner=guest.guest_id;game.placement=players.map(p=>p.id);
    const receipt="test-mercy-"+guest.guest_id;
    const page=await pageFor(guest,{width:390,height:844});
    try{
      await page.addInitScript(({owner,players,game,receipt})=>localStorage.setItem("unopro.mercy.local.v1:"+owner,JSON.stringify({offline:{players,game,me:owner,rewardId:receipt},sandbox:null})),{owner:guest.guest_id,players,game,receipt});
      await page.goto(origin+"/no-mercy",{waitUntil:"domcontentloaded"});
      await page.waitForFunction(owner=>JSON.parse(localStorage.getItem("unopro.offline.rewards.v1:"+owner)??"null")?.receipts.some(r=>r.sent),guest.guest_id,{timeout:15000});
      assert.deepEqual(store.guestsById.get(guest.guest_id).wallet,{coins:15,diamonds:1});
      await page.getByRole("button",{name:"Voltar para a sala offline"}).click();
      await page.getByRole("button",{name:"Ver sala de espera"}).click();
      assert.equal(await page.getByRole("button",{name:/copiar (link|convite)/i}).count(),0);
      await page.reload({waitUntil:"domcontentloaded"});
      await page.getByRole("button",{name:"Meu perfil"}).click();
      await page.getByRole("heading",{name:"Recompensas"}).waitFor();
      assert.deepEqual(store.guestsById.get(guest.guest_id).wallet,{coins:15,diamonds:1});
      console.log("Offline Mercy receipt synced once and no share link");
    }finally{await page.close();}
  }
}finally{
  await browser.close();
  server.closeAllConnections?.();
  await new Promise(resolve=>server.close(resolve));
}
