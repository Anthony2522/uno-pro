// DOS Pro bots. A turn is planned as a set of plays, one per discard pile,
// scored with weights tuned by self-play (scripts/dos-train.mjs). Bots only
// see public information: their own hand, the piles and the hand sizes.
import {COLORS,colorOf,symbol,isWild,isNumber,isNumeric,drawValue,effective,evaluatePlay,pileOpen,active,alive,nextPlayer,pileById,dosTarget} from "./dos.js";
import {TRAINED_WEIGHTS} from "./dosBotWeights.js";
export const BASE_WEIGHTS=Object.freeze({
  shed:10,out:1000,wild:5,draw:3,rare:14,attack:2.2,threat:6,skip:5,restrict:4,future:2.2,colorKeep:1.2,eat:2.5,bomb:3,tres:2,par:3,sum:1,dosReady:4,isolation:1.5
});
export const WEIGHT_KEYS=Object.keys(BASE_WEIGHTS);
const SPECIAL=new Set(["S","R","T","L","K","D","D4"]);
const RARE=new Set(["N","W5","X","B","Q","W3"]);
const count=(arr,f)=>arr.reduce((n,x)=>n+(f(x)?1:0),0);
function removeCards(hand,cards){const left=[...hand];for(const c of cards){const i=left.indexOf(c);if(i>=0)left.splice(i,1);}return left;}
function bestColor(hand,rng){
  const score=Object.fromEntries(COLORS.map(c=>[c,count(hand,x=>colorOf(x)===c)*2+count(hand,x=>colorOf(x)===c&&isNumber(x))+rng()*.5]));
  return COLORS.slice().sort((a,b)=>score[b]-score[a])[0];
}
// Raw candidate card lists for one pile; legality is always confirmed by the engine.
function rawCandidates(g,id,p,hand){
  const out=[],seen=new Set();
  const add=cards=>{const k=cards.join(",");if(!seen.has(k)){seen.add(k);out.push(cards);}};
  const uniq=[...new Set(hand)];
  for(const c of uniq)add([c]);
  // Repeats: every card of the same symbol, ending on the color we hold most.
  const groups={};
  for(const c of hand){const k=isNumber(c)?symbol(c):symbol(effective(g,c));if(symbol(c)==="#")continue;(groups[k]??=[]).push(c);}
  for(const cards of Object.values(groups)){
    if(cards.length<2)continue;
    for(const first of new Set(cards)){
      const rest=removeCards(cards,[first]);
      const rem=removeCards(hand,cards),held=Object.fromEntries(COLORS.map(c=>[c,count(rem,x=>colorOf(x)===c)]));
      rest.sort((a,b)=>(held[colorOf(a)]??0)-(held[colorOf(b)]??0));
      add([first,...rest]);
    }
  }
  // Sums: two numeric cards adding to the pile's number, both orders.
  if(p.value!=null){
    const nums=uniq.filter(isNumeric);
    for(let i=0;i<nums.length;i++)for(let j=0;j<nums.length;j++){
      const a=nums[i],b=nums[j];
      if(i===j&&count(hand,c=>c===a)<2)continue;
      const av=symbol(a)==="#"?null:Number(symbol(a)),bv=symbol(b)==="#"?null:Number(symbol(b));
      if(av!=null&&bv!=null&&av+bv!==p.value)continue;
      if(av==null&&bv==null&&p.value<2)continue;
      add([a,b]);
    }
  }
  // Sequences: extend from each numeric start, using exact cards first and Hashtags as gaps.
  for(const first of uniq.filter(isNumeric)){
    const starts=symbol(first)==="#"?[p.value,...[1,2,3,4,5,6,7,8,9,10].filter(v=>hand.some(c=>colorOf(c)===colorOf(first)&&isNumber(c)&&Math.abs(Number(symbol(c))-v)===1))].filter(v=>v!=null):[Number(symbol(first))];
    for(const v0 of new Set(starts))for(const step of [1,-1]){
      let left=removeCards(hand,[first]),seq=[first],v=v0;
      while(true){
        v+=step;if(v<1||v>10)break;
        let next=left.find(c=>c===colorOf(first)+v);
        if(!next)next=left.find(c=>c===colorOf(first)+"#");
        if(!next)break;
        seq=[...seq,next];left=removeCards(left,[next]);add(seq);
      }
    }
  }
  return out;
}
function legalPlays(g,id,p,hand){
  const sim={...g,hands:{...g.hands,[id]:hand}};
  const plays=[];
  for(const cards of rawCandidates(g,id,p,hand)){
    const res=evaluatePlay(sim,id,p.id,cards);if(typeof res==="string")continue;
    plays.push({pile:p.id,cards,res});
  }
  return plays;
}
function threat(g,pid,w){const n=g.hands[pid]?.length??20;return 1+w.threat/Math.max(1,n);}
// Score a whole plan (ordered plays on distinct piles).
function scorePlan(g,id,plan,hand,w,rng){
  const rest=removeCards(hand,plan.flatMap(x=>x.cards));
  const cards=plan.flatMap(x=>x.cards.map(c=>effective(g,c)));
  const opp=active(g).filter(x=>x!==id),minOpp=Math.min(...opp.map(x=>g.hands[x].length),30);
  const urgency=minOpp<=3?1.6:minOpp<=6?1:0.6;
  const next=nextPlayer(g,id);
  let s=cards.length*w.shed;
  if(!rest.length)return w.out+s;
  const wilds=count(cards,c=>isWild(c)),rares=count(cards,c=>RARE.has(c));
  s-=wilds*w.wild/urgency+rares*w.rare/urgency;
  const draws=cards.reduce((n,c)=>n+drawValue(symbol(c))+(c==="WD"?Math.max(1,g.debt):0),0);
  const counter=plan.some(x=>x.res.counter);
  if(g.debt>0&&!counter)s-=(g.debt+2)*w.eat;
  if(draws){s+=draws*w.attack*threat(g,next,w)-count(cards,c=>drawValue(symbol(c))>0)*w.draw/urgency;}
  const skips=count(cards,c=>symbol(c)==="S"||(symbol(c)==="R"&&active(g).length===2));
  s+=skips*w.skip*threat(g,next,w);
  s+=count(cards,c=>["K","L"].includes(symbol(c))||c==="WI")*w.restrict*threat(g,next,w);
  if(cards.includes("WP"))s+=w.par*urgency;
  if(cards.includes("B"))s+=w.bomb*opp.length*urgency;
  if(cards.includes("W3"))s+=w.tres*(rest.length>=5?1:-1);
  s+=count(plan,x=>x.res.kind==="sum")*w.sum;
  // Future: how many remaining cards can follow each pile after the plan.
  let future=0;
  for(const p of g.piles){
    const mine=plan.find(x=>x.pile===p.id);
    const color=mine?(isWild(effective(g,mine.cards.at(-1)))?mine.color:colorOf(mine.cards.at(-1))):p.color;
    const value=mine?mine.res.values.at(-1):p.value;
    future+=Math.min(4,count(rest,c=>isWild(c)||colorOf(c)===color||(value!=null&&isNumber(c)&&Number(symbol(c))===value)));
    if(!mine&&p.idle>=2&&g.rules.isolation&&!g.tres&&!g.cooldown)s-=w.isolation;
  }
  s+=future*w.future;
  const colors=new Set(rest.map(colorOf).filter(Boolean)).size;
  s-=colors*w.colorKeep;
  if(rest.length===dosTarget(g))s+=w.dosReady;
  return s+rng()*.01;
}
function hasAll(hand,cards){const left=[...hand];for(const c of cards){const i=left.indexOf(c);if(i<0)return false;left.splice(i,1);}return true;}
function bestPlan(g,id,hand,w,rng,limit=10){
  const used=new Set((g.turnLog??[]).map(x=>x.pile));
  const open=g.piles.filter(p=>pileOpen(g,id,p)&&!used.has(p.id));
  if(hand.length>25)limit=Math.min(limit,6);
  const needCounter=g.debt>0&&!(g.turnLog??[]).some(x=>x.counter);
  // Candidates from the full hand, per pile and per "battle answered" state;
  // later plays in the plan only keep those still covered by the hand.
  const cache=new Map();
  const plays=(p,countered)=>{
    const key=p.id+":"+countered;
    if(!cache.has(key))cache.set(key,legalPlays({...g,turnLog:countered&&needCounter?[{pile:-1,counter:true}]:(g.turnLog??[])},id,p,hand));
    return cache.get(key);
  };
  let best={plan:[],score:-Infinity};
  if((g.turnLog??[]).length&&!needCounter)best={plan:[],score:scorePlan(g,id,[],hand,w,rng)};
  const explore=(plan,handNow,countered,depth)=>{
    if(plan.length){const sc=scorePlan(g,id,plan,hand,w,rng);if(sc>best.score)best={plan,score:sc};}
    if(depth>=open.length)return;
    for(const p of open){
      if(plan.some(x=>x.pile===p.id))continue;
      let list=plays(p,countered);
      if(plan.length)list=list.filter(x=>hasAll(handNow,x.cards));
      if(list.length>limit)list=list.map(x=>({x,k:x.cards.length*3+(x.res.counter?5:0)-count(x.cards,isWild)*2+rng()})).sort((a,b)=>b.k-a.k).slice(0,limit).map(o=>o.x);
      for(const play of list){
        const left=removeCards(handNow,play.cards);
        const last=effective(g,play.cards.at(-1));
        const full={...play,color:isWild(last)?bestColor(left.length?left:handNow,rng):undefined};
        explore([...plan,full],left,countered||play.res.counter,depth+1);
      }
    }
  };
  explore([],hand,false,0);
  return best;
}
function chooseInterdict(g,id,play,hand){
  // Close the pile that is easiest to follow (number on top, most common color).
  const piles=g.piles.filter(p=>p.id!==play.pile);
  return (piles.sort((a,b)=>(b.value!=null)-(a.value!=null))[0]??g.piles[0]).id;
}
function weakestTarget(g,id){return active(g).filter(x=>x!==id).sort((a,b)=>g.hands[a].length-g.hands[b].length)[0];}
function toAction(g,id,play){
  const a={type:"play",pile:play.pile,cards:play.cards};
  if(play.color)a.color=play.color;
  const eff=play.cards.map(c=>effective(g,c));
  if(eff.includes("WI"))a.interdict=chooseInterdict(g,id,play);
  if(eff.includes("X"))a.target=weakestTarget(g,id);
  return a;
}
export function botAction(g,id,rng=Math.random,hard=true,weights){
  if(g.phase!=="turn"||g.turn!==id||!alive(g,id))return null;
  const w={...BASE_WEIGHTS,...(weights??TRAINED_WEIGHTS)};
  const hand=g.hands[id];
  const countered=(g.turnLog??[]).some(x=>x.counter);
  // Negação answers a big draw battle or a fully blocked table.
  const blocked=g.piles.every(p=>!pileOpen(g,id,p));
  if(hand.includes("N")&&!g.turnLog.length&&((g.debt>=6&&!countered)||blocked)){
    return {type:"negate",pile:g.piles[0].id,color:bestColor(removeCards(hand,["N"]),rng)};
  }
  if(blocked&&!g.debt)return {type:"end"};
  const {plan,score}=bestPlan(g,id,hand,w,rng,hard?10:6);
  let pick=plan[0];
  if(!hard&&rng()<.4){
    const used=new Set(g.turnLog.map(x=>x.pile));
    const all=g.piles.filter(p=>pileOpen(g,id,p)&&!used.has(p.id)).flatMap(p=>legalPlays(g,id,p,hand));
    if(all.length){const x=all[Math.floor(rng()*all.length)];const last=effective(g,x.cards.at(-1));pick={...x,color:isWild(last)?COLORS[Math.floor(rng()*4)]:undefined};}
  }
  if(pick){
    // Stop early when keeping the remaining cards scores better than playing.
    const stop=g.turnLog.length&&plan.length===0;
    if(!stop)return toAction(g,id,pick);
  }
  if(g.debt>0&&!countered)return {type:"accept"};
  if(g.turnLog.length||g.drawn)return {type:"end"};
  return {type:"draw"};
}
export function botReaction(g,id,rng=Math.random){
  const r=g.reaction;
  const valuable=r.eat>=4||g.hands[id].length<=4||rng()<.35;
  return valuable?{type:"negate",pile:g.piles[0].id,color:bestColor(removeCards(g.hands[id],["N"]),rng)}:{type:"decline"};
}
export {bestPlan,legalPlays,scorePlan};
