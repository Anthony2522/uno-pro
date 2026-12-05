// DOS first edition (Mattel FRM36, 2018). Independent of UNO Pro.
// https://service.mattel.com/instruction_sheets/FRM36-Eng.pdf
export const COLORS = ["r","y","g","b"];
const numbers = [1,3,4,5,6,7,8,9,10];
export function deck() {
  const faces = COLORS.flatMap(color => [...numbers.flatMap(n => Array(n <= 5 ? 3 : 2).fill(color+n)),color+"#",color+"#"]);
  faces.push(...Array(12).fill("W2"));
  return faces.map((face,id)=>({face,id}));
}
export function value(card) { return card.face === "W2" ? 20 : card.face.endsWith("#") ? 40 : Number(card.face.slice(1)); }
function shuffle(cards, random) {
  const copy=[...cards]; for(let i=copy.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[copy[i],copy[j]]=[copy[j],copy[i]];} return copy;
}
function draw(s, random) {
  if (!s.stock.length) { s.stock=shuffle(s.discard,random);s.discard=[]; }
  // A finite physical deck: no invented cards when all are currently in play.
  return s.stock.pop() ?? null;
}
function add(s,id,count,random) {
  for(let i=0;i<count;i++){const c=draw(s,random);if(c)s.hands[id].push(c);}
  track(s,id);
}
function track(s,id) {
  if(s.hands[id].length===2){if(!s.dos[id])s.dos[id]="open";}
  else delete s.dos[id];
}
function round(s,dealer,random) {
  s.round++; s.stock=shuffle(deck(),random);s.discard=[];s.center=[];s.hands={};s.dos={};s.deferred={};
  for(const id of s.ids){s.hands[id]=[];for(let n=0;n<7;n++)s.hands[id].push(draw(s,random));}
  s.center=[draw(s,random),draw(s,random)].map(card=>({card,played:[]}));
  s.dealer=dealer;s.turn=s.ids[(s.ids.indexOf(dealer)+1)%s.ids.length];s.phase="play";s.drawn=false;s.bonus=0;s.attacks=0;s.roundWinner=null;
}
export function start(ids,random=Math.random) {
  if(!Array.isArray(ids)||ids.length<2||ids.length>4||new Set(ids).size!==ids.length)throw Error("DOS requires 2–4 distinct players");
  const initial=shuffle(deck(),random);
  const highest=ids.map(id=>{const c=initial.pop();return {id,n:c.face==="W2"||c.face.endsWith("#")?0:value(c)};}).sort((a,b)=>b.n-a.n)[0].id;
  const s={ids:[...ids],scores:Object.fromEntries(ids.map(id=>[id,0])),round:0,winner:null,seq:0};
  round(s,highest,random);return s;
}
function variants(c) {
  if(c.face==="W2")return COLORS.map(color=>({color,n:2}));
  if(c.face.endsWith("#"))return Array.from({length:10},(_,i)=>({color:c.face[0],n:i+1}));
  return [{color:c.face[0],n:Number(c.face.slice(1))}];
}
// All legal assignments for a selected one/two-card group, including central wilds.
export function assignments(center, cards) {
  if(!center||cards.length<1||cards.length>2||new Set(cards.map(c=>c.id)).size!==cards.length)return [];
  const out=[];
  for(const target of variants(center))for(const a of variants(cards[0]))for(const b of cards.length===2?variants(cards[1]):[null]){
    if(a.n+(b?.n??0)!==target.n)continue;
    out.push({target,played:b?[a,b]:[a],colorBonus:a.color===target.color&&(!b||b.color===target.color)});
  }
  return out;
}
export function options(s,id) {
  if(s.phase!=="play"||s.turn!==id)return [];
  const h=s.hands[id],out=[];
  for(const slot of s.center){if(slot.played.length)continue;
    for(let i=0;i<h.length;i++)for(let j=i;j<h.length;j++){
      const group=i===j?[h[i]]:[h[i],h[j]];
      const possible=assignments(slot.card,group);
      if(possible.length){const choice=possible.find(x=>x.colorBonus)??possible[0];out.push({target:slot.card.id,cards:group.map(c=>c.id),choice,bonus:choice.colorBonus?(group.length===2?2:1):0});}
    }
  }
  return out;
}
function settle(s,random) {
  s.center=s.center.filter(slot=>{if(!slot.played.length)return true;s.discard.push(slot.card,...slot.played);return false;});
  // Double color penalties are resolved even on a winning turn.
  for(const id of s.ids)if(id!==s.turn&&s.attacks)add(s,id,s.attacks,random);
  s.attacks=0;
  while(s.center.length<2){const c=draw(s,random);if(!c)break;s.center.push({card:c,played:[]});}
}
function end(s,random) {
  const id=s.turn;
  if(s.deferred[id]){add(s,id,s.deferred[id],random);delete s.deferred[id];}
  if(!s.hands[id].length){
    s.roundWinner=id;s.scores[id]+=s.ids.filter(p=>p!==id).reduce((sum,p)=>sum+s.hands[p].reduce((v,c)=>v+value(c),0),0);
    s.winner=s.scores[id]>=200?id:null;s.phase=s.winner?"finished":"round-end";return;
  }
  s.turn=s.ids[(s.ids.indexOf(id)+1)%s.ids.length];s.phase="play";s.drawn=false;s.bonus=0;
}
function remove(s,id,cardId) {
  const h=s.hands[id],index=h.findIndex(c=>c.id===cardId);if(index<0)throw Error("CARD_NOT_IN_HAND");
  return h.splice(index,1)[0];
}
function finishMatches(s,random) {
  settle(s,random);
  if(s.bonus&&s.hands[s.turn].length)s.phase="bonus";
  else end(s,random);
}
export function act(state,id,action,random=Math.random) {
  if(!state.ids.includes(id)||!action||typeof action.type!=="string")throw Error("INVALID_ACTION");
  const s=structuredClone(state);
  if(action.type==="next"){
    if(s.phase!=="round-end")throw Error("ROUND_NOT_OVER");
    round(s,s.roundWinner,random);
  } else {
    if(s.phase==="round-end"||s.phase==="finished")throw Error("ROUND_OVER");
    if(action.type==="dos"){
      if(s.dos[id]!=="open")throw Error("DOS_NOT_AVAILABLE");s.dos[id]="called";
    }else if(action.type==="catch"){
      const target=action.target;
      if(target===id||!s.ids.includes(target)||s.dos[target]!=="open")throw Error("DOS_NOT_AVAILABLE");
      if(target===s.turn){s.deferred[target]=(s.deferred[target]||0)+2;s.dos[target]="caught";}
      else {s.dos[target]="caught";add(s,target,2,random);}
    }else{
      if(s.turn!==id)throw Error("NOT_YOUR_TURN");
      if(action.type==="match"){
        if(s.phase!=="play"||!Array.isArray(action.cards)||action.cards.length<1||action.cards.length>2||new Set(action.cards).size!==action.cards.length)throw Error("INVALID_MATCH");
        const slot=s.center.find(c=>c.card.id===action.target&&!c.played.length);
        const cards=action.cards.map(n=>s.hands[id].find(c=>c.id===n));
        if(!slot||cards.some(c=>!c))throw Error("INVALID_MATCH");
        const possible=assignments(slot.card,cards);
        const choice=action.choice?possible.find(o=>JSON.stringify(o)===JSON.stringify(action.choice)):possible.find(o=>o.colorBonus)??possible[0];
        if(!choice)throw Error("INVALID_MATCH");
        slot.played=cards.map(c=>remove(s,id,c.id));slot.choice=choice;
        if(choice.colorBonus){s.bonus++;if(cards.length===2)s.attacks++;}
        track(s,id);
        if(!s.hands[id].length)finishMatches(s,random);
      }else if(action.type==="draw"){
        if(s.phase!=="play"||s.drawn||s.center.some(c=>c.played.length))throw Error("CANNOT_DRAW");
        add(s,id,1,random);s.drawn=true;
        if(!options(s,id).length)s.phase="place";
      }else if(action.type==="finish"){
        if(s.phase!=="play"||(!s.drawn&&!s.center.some(c=>c.played.length)))throw Error("MUST_MATCH_OR_DRAW");
        if(!s.center.some(c=>c.played.length)){s.phase="place";}
        else finishMatches(s,random);
      }else if(action.type==="place"){
        if(s.phase!=="place"&&s.phase!=="bonus")throw Error("CANNOT_PLACE");
        s.center.push({card:remove(s,id,action.card),played:[]});track(s,id);
        if(s.phase==="bonus"&&--s.bonus>0&&s.hands[id].length){/* further earned placements */}
        else end(s,random);
      }else if(action.type==="skip-bonus"){
        if(s.phase!=="bonus")throw Error("NO_BONUS");end(s,random);
      }else throw Error("INVALID_ACTION");
    }
  }
  s.seq++;return s;
}
export function publicView(s,id) {
  if(!s.ids.includes(id))throw Error("NOT_MEMBER");
  const {stock,discard,hands,deferred,...visible}=s;
  return {...structuredClone(visible),hand:structuredClone(hands[id]),counts:Object.fromEntries(s.ids.map(p=>[p,hands[p].length])),drawCount:stock.length};
}
export function botAction(s,id,hard=true,random=Math.random) {
  if(s.dos[id]==="open")return {type:"dos"};
  const missed=s.ids.find(p=>p!==id&&s.dos[p]==="open");
  if(missed)return {type:"catch",target:missed};
  if(s.turn!==id||["finished","round-end"].includes(s.phase))return null;
  if(s.phase==="place"||s.phase==="bonus"){
    const h=[...s.hands[id]].sort((a,b)=>value(b)-value(a));
    return {type:"place",card:h[0].id};
  }
  const matches=options(s,id);
  if(matches.length){
    const pick=hard?matches.sort((a,b)=>(b.cards.length*2+b.bonus)-(a.cards.length*2+a.bonus))[0]:matches[Math.floor(random()*matches.length)];
    return {type:"match",target:pick.target,cards:pick.cards,choice:pick.choice};
  }
  return s.drawn||s.center.some(c=>c.played.length)?{type:"finish"}:{type:"draw"};
}
