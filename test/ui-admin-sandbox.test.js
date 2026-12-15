import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(path,"utf8");

test("configurações avançadas começam pela quantidade de cartas iniciais",()=>{
  const source=read("src/components/uno/AdvancedRoomSettingsFields.tsx");
  const start=source.indexOf('return <div className="space-y-3">');
  const handSize=source.indexOf("Cartas iniciais por jogador",start);
  const rules=source.indexOf("Regras da partida",start);
  assert.ok(start>=0 && handSize>start && handSize<rules);
});
test("manual e opções avançadas renderizam fotos vetoriais estáveis sem CSS cqw ou imagens externas",()=>{
  const adv=read("src/components/uno/AdvancedRoomSettingsFields.tsx");
  const manual=read("src/components/uno/HowToPlayDialog.tsx");
  const preview=read("src/components/uno/StableCardPreview.tsx");
  assert.ok(adv.includes("<StableCardPreview "));
  assert.ok(manual.includes("<StableCardPreview "));
  assert.ok(!adv.includes("<UnoCard "));
  assert.ok(!manual.includes("<UnoCard "));
  assert.ok(!preview.includes("cqw"));
  assert.ok(!preview.includes("<img"));
  assert.ok(preview.includes("width,height")&&preview.includes("background"));
  for(const icon of ["Shield","Sword","Ban","Beer","LockChainIcon","CockroachIcon","Bomb","Scan"]){
    assert.ok(preview.includes(icon),icon);
  }
});
test("apontamento ao manual aparece uma vez, fica 8s e fecha ao tocar na tela",()=>{
  const hint=read("src/components/uno/FirstVisitManualHint.tsx");
  const header=read("src/components/uno/AppHeader.tsx");
  assert.ok(hint.includes("unopro.manual.introduction.v1"));
  assert.ok(hint.includes("setTimeout(hide,8000)"));
  assert.ok(hint.includes('document.addEventListener("pointerdown",clicked'));
  assert.ok(hint.includes("Caso não goste de alguma"));
  assert.ok(header.includes("data-manual-trigger"));
  assert.ok(header.includes("<FirstVisitManualHint />"));
});
test("Administrador usa exclusivamente login Google verificado, sem senha ou apelido",()=>{
  const form=read("src/components/uno/ProfileDialog.tsx");
  const provider=read("src/lib/uno/guest.tsx");
  const server=read("server/pro.js");
  const google=read("server/googleAuth.js");
  assert.ok(form.includes("{isDev &&"));
  assert.ok(!form.includes('name="adminPassword"'));
  assert.ok(!provider.includes("activateDev"));
  assert.ok(!server.includes("UNO_ADMIN_PASSWORD"));
  assert.ok(!server.includes('"dev_auth"'));
  assert.ok(server.includes("guest.google_admin_sessions.includes(hash)"));
  assert.ok(google.includes("payload.email_verified !== true"));
  assert.ok(google.includes("isGoogleAdminEmail(google.email, allowedDigest)"));
  assert.ok(server.includes('if(fn==="admin_delete_room"||fn==="dev_delete_public_room")'));
});
test("sandbox oferece trocas de mão, carta numérica única, especiais coloridas e coringas separados",()=>{
  const runtime=read("src/lib/uno/offlineRuntime.ts");
  const game=read("src/components/uno/GameTable.tsx");
  const selector=read("src/components/uno/SandboxCardPicker.tsx");
  assert.ok(runtime.includes('p_is_public:false'));
  assert.ok(runtime.includes('room.code="SBX"'));
  assert.ok(runtime.includes('fn==="sandbox_switch"'));
  assert.ok(runtime.includes('fn==="sandbox_grant_card"'));
  assert.ok(game.includes("onClick={()=>{if(state.room.sandbox)actions.sandboxSwitch?.(p.id)}"));
  assert.ok(selector.includes('onGrant("NUMBER")'));
  assert.ok(selector.includes('["W4","+4"]'));
  assert.ok(selector.includes('["A","Barata"]'));
});

test("padrão offline e limite de 30 cartas permanecem sincronizados no formulário",()=>{
  const create=read("src/components/uno/CreateRoomDialog.tsx");
  const advanced=read("src/components/uno/AdvancedRoomSettingsFields.tsx");
  const i18n=read("src/lib/uno/i18n.tsx");
  assert.match(create,/setEasyBots\(offline\?0:1\)/);
  assert.match(create,/setHardBots\(offline\?2:1\)/);
  assert.match(advanced,/Array\.from\(\{length:29\},\(_,i\)=>i\+2\)/);
  assert.match(advanced,/De 2 a 30 cartas; padrão de 8\./);
  assert.match(i18n,/From 2 to 30 cards; default is 8\./);
});

test("direção animada no descarte e avisos de cor/volta ocultos",()=>{
  const board=read("src/components/uno/GameTable.tsx");
  const route=read("src/routes/sala.$code.tsx");
  const describe=read("src/lib/uno/describe.ts");
  const server=read("server/pro.js");
  assert.match(board,/uno-direction-orbit/);
  assert.match(board,/uno-direction-cw/);
  assert.match(board,/uno-direction-ccw/);
  assert.match(board,/visualTurnProgress/);
  assert.match(board,/game\.direction===1/);
  const hiddenNoticeTypes=route.match(/!\[([^\]]+)\]\.includes\(e\.type\)/g)||[];
  assert.ok(hiddenNoticeTypes.some(filter=>["shield_defense","roach","reverse","color_wave","shield_armed","roach_end","sword_armed","sword_boost","double","uno","skip"].every(kind=>filter.includes('"'+kind+'"'))));
  assert.match(route,/event\.type==="reverse"\|\|event\.type==="color_wave"/);
  assert.doesNotMatch(route,/Nova cor escolhida/);
  assert.doesNotMatch(route,/Repeat2/);
  assert.doesNotMatch(describe,/sentido invertido/);
  assert.match(server,/effect\(r,"reverse"/);
  assert.match(server,/effect\(r,"color_wave"/);
  assert.match(route,/className="uno-effect-dock w-full"/);
  assert.match(route,/<GameTable[^\n]*notices=/);
});
test("mensagem de impossibilidade de revide e congelamento final têm versões em inglês",()=>{
  const board=read("src/components/uno/GameTable.tsx");
  const dict=read("src/lib/uno/i18n.tsx");
  const exit=read("src/components/uno/RoomTopBar.tsx");
  assert.match(board,/tr\("Você não tem como revidar"\)/);
  assert.match(dict,/"Você não tem como revidar": "You have no way to counter"/);
  assert.match(board,/roundEnding&&"pointer-events-none"/);
  assert.match(board,/Final card on the table/);
  assert.match(exit,/Leaving removes you from this match/);
});

test("resposta de compra respeita filtro privado do servidor e avisa a cor do Cadeado",()=>{
  const source=read("src/components/uno/GameTable.tsx");
  const api=read("src/lib/uno/api.ts");
  const server=read("server/pro.js");
  const dict=read("src/lib/uno/i18n.tsx");
  assert.match(source,/game\.legal_draw_counters\.includes\(c\)/);
  assert.match(source,/myTurn&&game\.lock_remaining\?\.includes\(me\)/);
  assert.match(source,/game\.can_answer_draw===false/);
  assert.match(source,/Cadeado: só pode revidar com \+2 ou \+2 Volta/);
  assert.match(source,/Lock: counter only with/);
  assert.match(source,/hand\.some\(c=>counterCard\(c\)&&cardValue\(c\)==="T"\)/);
  assert.match(api,/legal_draw_counters\?: string\[\]/);
  assert.match(server,/viewingDebt\?legalDrawCounters\(r,result\.me\):\[\]/);
  assert.match(source,/\+5 exige outro \+5, mas coringas estão proibidos/);
  assert.match(source,/\+5 requires another \+5, but all wilds are blocked/);
  assert.match(dict,/Você não tem como revidar/);
});

test("avisos 6, 8, 12 e 13 ocultos; denúncia mantém alvo da animação de penalidade",()=>{
  const route=read("src/routes/sala.$code.tsx");
  const engine=read("server/pro.js");
  const hidden=["shield_armed","roach_end","sword_armed","sword_boost"];
  const hiddenNoticeTypes=route.match(/!\[([^\]]+)\]\.includes\(e\.type\)/g)||[];
  assert.ok(hiddenNoticeTypes.some(filter=>["shield_defense","roach","reverse","color_wave","shield_armed","roach_end","sword_armed","sword_boost","double","uno","skip"].every(kind=>filter.includes('"'+kind+'"'))));
  assert.match(route,/const penaltyEffects=.*e\.type==="catch"/);
  assert.match(route,/<PenaltyFlight[^\n]*target=\{e\.target!\} amount=\{e\.n!\}/);
  assert.match(engine,/effect\(r,"catch",actor,null,null,\{target:id,target_name:name\(id\),n:2\}\)/);
  assert.doesNotMatch(route,/denunciado!/);
  // Hiding a banner must not disable card mechanics or the special animations.
  for(const kind of hidden)assert.ok(engine.includes('effect(r,"'+kind+'"'),kind);
  assert.match(route,/e\.type==="sword_strike"/);
  assert.match(route,/const shieldDefenses=/);
  assert.match(route,/const roachTransfers=/);
});


test("carta Dobro aparece na arte, nas configurações, manual e Sandbox",()=>{
  const settings=read("src/lib/uno/cardSettings.ts");
  const card=read("src/components/uno/UnoCard.tsx");
  const board=read("src/components/uno/GameTable.tsx");
  const route=read("src/routes/sala.$code.tsx");
  const manual=read("src/components/uno/HowToPlayDialog.tsx");
  const sandbox=read("src/components/uno/SandboxCardPicker.tsx");
  assert.match(settings,/key:"WD",name:"Coringa Dobro",count:1/);
  assert.match(settings,/W5:true,WD:true/);
  assert.match(card,/if\(v==="WD"\)/);
  assert.match(card,/>×2</);
  assert.match(board,/e==="WD"/);
  assert.match(route,/e\.type==="double"\?3000:e\.type==="shield_defense"\?3300:5000/);
  assert.match(route,/!"?\[[^\n]*"double"[^\n]*\]\.includes\(e\.type\)/);
  assert.match(read("server/pro.js"),/effect\(r,"double",actor,"WD"/);
  assert.match(manual,/key:"WD",group:"wild"/);
  assert.match(sandbox,/\["WD","Dobro"\]/);
});
test("clicar na tela dispensa avisos temporários, sem remover os efeitos do servidor",()=>{
  const page=read("src/routes/sala.$code.tsx");
  const engine=read("server/pro.js");
  assert.match(page,/window\.addEventListener\("pointerdown",onPress,true\)/);
  assert.match(page,/window\.removeEventListener\("pointerdown",onPress,true\)/);
  assert.match(page,/setDismissedEffects\(prev=>new Set\(\[\.\.\.prev,\.\.\.dismissableIds\]\)\)/);
  assert.match(page,/toast\.dismiss\(\)/);
  assert.match(page,/!dismissedEffects\.has\(effectId/);
  assert.match(engine,/durationMs=\[[^\n]*"double"[^\n]*\]\.includes\(kind\)\?0:5000/);
});

test("reforma da mesa mantém todos os adversários, controles de mão e áudio UNO",()=>{
  const board=read("src/components/uno/GameTable.tsx");
  const styles=read("src/styles.css");
  const route=read("src/routes/sala.$code.tsx");
  const sound=read("src/lib/uno/sound.ts");
  assert.match(board,/uno-seat-grid/);
  assert.doesNotMatch(board,/overflow-x-auto px-2 pb-1 pt-1 sm:justify-center/);
  assert.match(styles,/grid-template-columns:repeat\(var\(--seat-columns/);
  assert.match(board,/uno-turn-ring/);
  assert.match(board,/uno-debt-badge/);
  assert.match(board,/uno-nine-press/);
  assert.match(board,/uno-central-skip/);
  assert.doesNotMatch(board,/uno-auto-callout/);
  assert.match(board,/uno-local-flames/);
  assert.match(board,/unopro\.hand\.order/);
  assert.match(board,/unopro\.hand\.style/);
  assert.match(board,/uno-hand-fan/);
  assert.match(board,/setHandOrder\("color"\)/);
  assert.match(board,/setHandStyle\("fan"\)/);
  assert.match(board,/cutRetryUntil/);
  assert.match(route,/unoEffects\.map/);
  assert.match(route,/playUnoVoice\(\)/);
  assert.match(sound,/\/sounds\/uno-call\.ogg/);
});

test("tela vertical: até 20 adversários sem barra horizontal, leque sem cartas cortadas",()=>{
  const board=read("src/components/uno/GameTable.tsx");
  const styles=read("src/styles.css");
  assert.match(read("src/components/uno/SharedArena.tsx"),/n<=12/);
  assert.match(board,/arenaSeatStyle\(seatIds.length\)/);
  assert.match(styles,/uno-opponents\.uno-seat-grid-dense/);
  assert.match(styles,/grid-auto-rows:minmax\(0,1fr\)/);
  assert.match(board,/uno-fan-scroll/);
  assert.match(board,/minWidth:/);
  assert.match(styles,/overflow:hidden;padding:2px 0 4px/);
});

// All three table indicators must use the same current-color palette on every frame.
test("setas, bloqueio e dívida seguem cor atual vermelha, amarela, verde ou azul",()=>{
  const board=read("src/components/uno/GameTable.tsx");
  const styles=read("src/styles.css");
  assert.match(board,/data-current-color=\{game\.current_color\}/);
  for(const color of ["r","y","g","b"]){
    assert.ok(styles.includes(`.uno-game[data-current-color="${color}"]`),color);
  }
  for(const token of ["--uno-fx-main","--uno-fx-soft","--uno-fx-dark","--uno-fx-shadow"]){
    assert.equal((styles.match(new RegExp(token+":","g"))??[]).length,5,token);
  }
  assert.match(board,/key=\{\`\$\{game\.direction\}-\$\{game\.current_color\}\`\}/);
  assert.match(board,/stroke="var\(--uno-fx-main\)"/);
  assert.match(board,/stroke="white" strokeWidth="8\.5"/);
  assert.match(styles,/\.uno-direction-orbit\{[\s\S]*?var\(--uno-fx-shadow\)/);
  assert.match(board,/className="uno-central-skip-icon/);
  assert.match(styles,/\.uno-central-skip-icon\{[\s\S]*?color:var\(--uno-fx-main\)/);
  assert.match(board,/className="uno-seat-blocked/);
  assert.match(styles,/\.uno-seat-blocked\{[\s\S]*?border:2px solid var\(--uno-fx-main\)/);
  assert.match(board,/className="uno-debt-badge/);
  assert.match(styles,/\.uno-debt-badge\{[\s\S]*?background:linear-gradient\(135deg,var\(--uno-fx-dark\),var\(--uno-fx-main\)\)/);
  assert.doesNotMatch(board,/uno-debt-badge[^\n]*bg-red-600/);
});


test("regra do 9 fica em camada independente acima dos avatares e da mesa",()=>{
  const board=read("src/components/uno/GameTable.tsx");
  const styles=read("src/styles.css");
  assert.match(board,/createPortal\(\s*<div className="uno-nine-overlay">[\s\S]*?uno-nine-press[\s\S]*?,document\.body/);
  assert.match(styles,/\.uno-nine-overlay\{[\s\S]*?position:fixed;inset:0;z-index:10000;display:grid;place-items:center;/);
  assert.match(styles,/\.uno-nine-overlay\{[^}]*pointer-events:auto/);
});

 test("mesa sem feed: compra separada de passar e setas longas em órbita circular acima do descarte",()=>{
  const board=read("src/components/uno/GameTable.tsx");
  const route=read("src/routes/sala.$code.tsx");
  const styles=read("src/styles.css");
  assert.doesNotMatch(board,/describeAction|Comprar e passar|Draw and pass/);
  assert.doesNotMatch(route,/Card drawn\. Play or end your turn/);
  assert.match(board,/const showNormalDraw=canDrawNormal&&!hasPlayableNormal/);
  assert.match(board,/\{myTurn&&\(!variant\|\|variant\.canEnd\)&&<div className="uno-turn-controls uno-under-piles">/);
  assert.match(board,/onClick=\{actions.end\} disabled=\{busy\|\|!canEndTurn\}/);
  assert.match(board,/uno-buy-shortcut[^\n]*onClick=\{actions.draw\}/);
  assert.match(board,/Acabar a vez/);
  assert.match(board,/game\.has_drawn\|\|played\.length>0/);
  assert.match(board,/uno-under-piles/);
  assert.match(board,/A66 66 0 0 1 146 80/);
  assert.doesNotMatch(board,/<animateMotion/);
  assert.match(styles,/\.uno-discard-frame\{[^}]*background:#000/);
  assert.match(styles,/@keyframes uno-direction-spin/);
  assert.match(styles,/\.uno-photo-game \.uno-direction-orbit\{[^}]*z-index:30/);
 });

test("opponent turn flame is light blue; local turn hides profile and restores background-only fire",()=>{
  const board=read("src/components/uno/GameTable.tsx");
  const css=read("src/styles.css");
  const flame=read("public/turn-flame.svg");
  assert.match(board,/turn&&<div className="uno-avatar-fire"/);
  assert.doesNotMatch(board,/myTurn&&<div className="uno-avatar-fire"/);
  assert.match(board,/myTurn&&"uno-local-seat-hidden"/);
  assert.match(board,/myTurn&&<div className="uno-local-flames"/);
  assert.match(css,/uno-local-seat-hidden\{visibility:hidden;pointer-events:none/);
  assert.match(css,/uno-local-flames\{[^}]*z-index:0;pointer-events:none/);
  assert.match(css,/uno-local-flames i\{[^}]*radial-gradient/);
  assert.match(css,/uno-photo-arena\{z-index:1/);
  assert.match(css,/\.uno-hand > :not\(\.uno-local-flames\)\{position:relative;z-index:20/);
  assert.match(css,/uno-avatar-fire\{[^}]*z-index:-1/);
  assert.match(css,/uno-seat-active \.uno-seat-avatar\{scale:1\.6/);
  assert.match(css,/\.uno-avatar-fire i, \.uno-local-flames i\{[^}]*animation:uno-hand-fire/);
  assert.match(css,/uno-avatar-fire\{[^}]*mask-image:radial-gradient/);
  assert.doesNotMatch(css,/uno-avatar-fire\{[^}]*clip-path:/);
  assert.match(css,/uno-seat-name,\.uno-photo-game \.uno-seat-ring \[data-seat-cards\]\{position:relative;z-index:3;background:#0a1439/);
  assert.match(css,/uno-seat-active \.uno-seat-name\{[^}]*background:#08112f;color:white/);
  assert.match(flame,/linearGradient/);
  assert.match(flame,/#46c8ff/);
});

test("presence dot is outside the scaled avatar and has a fixed 10px size",()=>{
  const css=read("src/styles.css");
  const board=read("src/components/uno/GameTable.tsx");
  assert.match(board,/<div className="uno-seat-portrait relative">\s*<div className="uno-seat-avatar relative">/);
  assert.match(board,/<PlayerAvatar id=\{p\.id\} name=\{p\.nickname\} size="sm" className="relative z-10"\/>/);
  assert.match(board,/<\/div>\s*\{\/\* Presence lives outside[^\n]*\*\/\}\s*<span className=\{cn\("uno-table-presence-dot/);
  assert.match(css,/\.uno-table-presence-dot\{[^}]*width:10px;height:10px/);
  assert.match(css,/\.uno-seat-active \.uno-table-presence-dot\{right:calc\(-30% - 2px\);\}/);
  assert.doesNotMatch(css,/--uno-avatar-scale/);
});

test("duel top avatar keeps its enlarged portrait inside the arena; only local player sees countdown above hand",()=>{
  const board=read("src/components/uno/GameTable.tsx");
  const css=read("src/styles.css");
  assert.match(board,/headToHead=!isSpectator&&seatIds\.length===2/);
  assert.match(read("src/components/uno/SharedArena.tsx"),/return active\?`max\(\$\{idleTop\}, calc\(var\(--safe-seat-size\) \* 1\.1 \+ 56px\)\)`\:idleTop/);
  assert.match(board,/arenaSeatTop\(pos\?\.y\?\?10,turn\)/);
  assert.match(board,/top:seatTop/);
  assert.match(css,/--idle-seat-top:max\(10%,calc/);
  assert.match(css,/--safe-seat-size:var\(--seat-size\)/);
  assert.match(css,/--safe-seat-size:min\(var\(--seat-size\),29px\)/);
  assert.match(css,/uno-seat-active \.uno-seat-avatar\{scale:1\.6/);
  assert.match(board,/myTurn&&!nine&&!game\.solo_paused&&<div className="uno-turn-clock" role="timer"/);
  assert.ok(board.indexOf('className="uno-turn-clock-slot"')<board.indexOf('<section data-my-hand'));
  assert.match(board,/const serverClock=clock-serverOffset/);
  assert.match(board,/turn&&!roundEnding&&<svg className="uno-turn-ring"/);
  assert.match(board,/pathLength=\{100\} strokeDasharray="100 100" strokeDashoffset=\{100-visualTurnProgress\}/);
  assert.match(css,/uno-turn-ring\{position:absolute;inset:-6px;[^}]*z-index:22/);
  assert.match(css,/uno-turn-ring-progress\{stroke:#d8a5ff;stroke-width:6.5/);
  assert.match(css,/\.uno-turn-clock-slot\{[^}]*flex:0 0 30px/);
});

test("seat names stay in their own fixed label and scroll only when the actual text overflows",()=>{
  const board=read("src/components/uno/GameTable.tsx");
  const css=read("src/styles.css");
  assert.match(board,/<SeatName name=\{p\.nickname\}\/>/);
  assert.match(board,/<SeatName name=\{byId\.get\(me\)\?\.nickname/);
  assert.match(read("src/components/uno/SharedArena.tsx"),/text\.scrollWidth-viewport\.clientWidth/);
  assert.match(read("src/components/uno/SharedArena.tsx"),/observer\.observe\(viewport\);observer\.observe\(text\)/);
  assert.match(read("src/components/uno/SharedArena.tsx"),/data-overflow=\{overflow>0\?"true":"false"\}/);
  assert.doesNotMatch(board,/className="uno-seat-name[^"]*truncate/);
  assert.match(css,/uno-seat-name-window\[data-overflow=true\] \.uno-seat-name-text\{[^}]*animation:uno-seat-name-scroll/);
  assert.match(css,/45%,60%\{transform:translateX\(var\(--name-travel\)\)\}/);
  assert.match(css,/uno-seat-name-window\{[^}]*overflow:hidden/);
  assert.match(css,/uno-seat-active \.uno-seat-name\{width:100%;max-width:100%/);
});

test("opponent ring always displays the standard 20-second window, regardless of real debt deadline",()=>{
  const board=read("src/components/uno/GameTable.tsx");
  assert.match(board,/const clockDeadlineMs=variant\?\.turnMs\?\?20000;/);
  assert.match(board,/const normalDeadline=new Date\(game\.turn_started_at\)\.getTime\(\)\+clockDeadlineMs;/);
  assert.match(board,/const visualTurnProgress=Math\.max\(0,Math\.min\(100,\(normalDeadline-serverClock\)\/clockDeadlineMs\*100\)\);/);
  assert.match(board,/const ownTurnSeconds=pending>0&&game\.pending_draw_deadline&&played\.length===0\?debtRemaining:remaining;/);
  assert.match(board,/strokeDashoffset=\{100-visualTurnProgress\}/);
});

test("normal public draw flights go from the actual draw pile to the buyer without exposing card faces",()=>{
  const board=read("src/components/uno/GameTable.tsx");
  const css=read("src/styles.css");
  assert.match(board,/const moves=game\.draw_moves\|\|\[\]/);
  assert.match(board,/querySelector<HTMLElement>\("\[data-draw-pile\]"\)/);
  assert.match(board,/el\.dataset\['playerSeat'\]===m\.to/);
  assert.match(board,/drawFlights\.map\(f=>/);
  assert.match(board,/as CSSProperties\}><Back size="sm" className="!w-full"\/>/);
  assert.match(css,/animation:uno-public-draw 600ms/);
  assert.match(css,/translate3d\(var\(--draw-to-x\),var\(--draw-to-y\),0\)/);
});

test("DESUNO has a public five-second two-portrait announcement, dismissible without changing the penalty animation",()=>{
  const route=read("src/routes/sala.$code.tsx");
  assert.match(route,/const catchEffects=playing\?\(g\?\.effects\|\|\[\]\)\.filter\(e=>e\.type==="catch"&&!!e\.target&&\s*!dismissedEffects\.has\(effectId\(g\?\.round\?\?0,e\.id\)\)&&\s*effectsClock>=e\.show_at&&effectsClock<e\.show_at\+5000/);
  assert.match(route,/catchEffects\.map\(e=>/);
  assert.match(route,/uno-catch-banner/);
  assert.match(route,/<PlayerAvatar id=\{e\.by\} name=\{e\.name\} size="lg"\/>/);
  assert.match(route,/<PlayerAvatar id=\{e\.target!\} name=\{targetName\} size="lg"\/>/);
  assert.match(route,/"caught":"denunciou"/);
  assert.match(route,/Toque para fechar/);
  assert.match(route,/penaltyEffects\.map\(e=><PenaltyFlight/);
});

test("cut moves use a three-second portrait sword attack and the played card instead of a text notice",()=>{
  const board=read("src/components/uno/GameTable.tsx");
  const route=read("src/routes/sala.$code.tsx");
  const css=read("src/styles.css");
  const engine=read("server/pro.js");
  assert.match(engine,/previous_top:previousTop,cut:cutting&&series\.length===0,at:clock\(\)/);
  assert.match(board,/if\(m\.cut&&/);
  assert.match(board,/setCutFlights\(v=>\[\.\.\.v,/);
  assert.match(board,/continue; \/\/ the cut has its own flight/);
  assert.match(board,/<PlayerAvatar id=\{f\.by\} name=\{f\.name\} size="lg" className="uno-cut-portrait"\/>/);
  assert.match(board,/<Sword className="uno-cut-blade"/);
  assert.match(board,/<div className="uno-cut-thrown-card"><Face card=\{f\.card\}/);
  assert.match(board,/},3000\);\s*motionTimers\.current\.set\(m\.id,timer\)/);
  assert.match(css,/uno-cut-lunge 3s/);
  assert.match(css,/uno-cut-card-launch 3s/);
  assert.match(css,/\.uno-seat-cutting \.uno-seat-avatar\{visibility:hidden/);
  assert.match(route,/"double","uno","skip","cut","penalty"/);
  assert.doesNotMatch(route,/jumped in against|cortou \$\{e\.target_name/);
});

test("a cut animation is consumed once per public card-move ID",()=>{
  const board=read("src/components/uno/GameTable.tsx");
  assert.match(board,/if\(m\.cut&&animatedCutMoves\.current\.has\(m\.id\)\)continue;/);
  assert.match(board,/animatedCutMoves\.current\.add\(m\.id\)/);
  assert.match(board,/animatedCutMoves\.current\.clear\(\)/);
});

test("procedural arena keeps vortex with both piles and avoids pointer interception",()=>{
  const board=read("src/components/uno/GameTable.tsx"),css=read("src/styles.css");
  assert.match(board,/<ArenaStars\/>/);assert.match(board,/uno-stack[^\n]*\n[^\n]*variant\?\.center\?[^\n]*<>\n\s*<DeckVortex\/>/);
  assert.doesNotMatch(css,/url\('\/game-table(?:-hd)?\.webp'\)/);
  assert.match(css,/uno-deck-vortex\{[^}]*pointer-events:none/);
  assert.match(css,/uno-star-heading 150s linear infinite/);
});
test("detective dialog follows committed server state and ranks public card counts",()=>{
  const board=read("src/components/uno/GameTable.tsx");
  assert.match(board,/open=\{!!game\.detective_pending_target\}/);
  assert.match(board,/a\.card_count-b\.card_count/);
  assert.match(board,/actions\.chooseDetectiveTarget\(player\.id\)/);
  assert.doesNotMatch(board,/setPendingDetective/);
});

test("arena notices occupy a separate lane and victory has a dismissible three-second lifetime",()=>{
  const board=read("src/components/uno/GameTable.tsx"),css=read("src/styles.css"),space=read("src/components/uno/ArenaSpace.tsx");
  assert.ok(board.indexOf("data-arena-notice-dock")>board.indexOf("</section>\n      {dealing"));
  assert.match(css,/\.uno-debt-panel \{ position:relative/);
  assert.match(board,/Date\.parse\(placementNotice\.at\)\+3000/);
  assert.match(board,/onClick=\{\(\)=>setDismissedPlacement\(placementKey\)\}/);
  assert.match(space,/uno-meteor-field/);
  assert.match(css,/uno-meteor-flight/);
  assert.match(css,/uno-deck-vortex\{[^}]*scaleY\(\.76\)/);
});

test("No Mercy mounts the actual original GameTable rather than a duplicate",()=>{const board=read("src/components/mercy/MercyTable.tsx");assert.match(board,/<GameTable state=\{state\} busy=\{busy\} actions=\{actions\} variant=\{variant\}/);assert.doesNotMatch(board,/className="uno-photo-arena"/);const original=read("src/components/uno/GameTable.tsx");assert.match(original,/variant\?\.Card\?\?UnoCard/);});
