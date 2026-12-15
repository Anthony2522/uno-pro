// Self-play training for the DOS Pro bots.
//   node scripts/dos-train.mjs --iterations=20 --games=200      hill-climb the plan weights
//   node scripts/dos-train.mjs --benchmark --games=400           trained vs base vs easy
// Candidates play 4-player matches (two seats each, swapped seats, shared seeds) against
// the current best weights; a mutation is kept only when it wins clearly more often.
import {writeFileSync} from "node:fs";
import {start,tick} from "../server/dos.js";
import {botAction,BASE_WEIGHTS,WEIGHT_KEYS} from "../server/dosBot.js";
import {TRAINED_WEIGHTS} from "../server/dosBotWeights.js";
const arg=(name,fallback)=>{const a=process.argv.find(x=>x.startsWith("--"+name));if(!a)return fallback;const v=a.split("=")[1];return v===undefined?true:isNaN(Number(v))?v:Number(v);};
const rngFor=seed=>()=>((seed=Math.imul(1664525,seed)+1013904223|0)>>>0)/4294967296;
// seats: [{weights, hard}] — returns the winner's seat index.
export function playMatch(seats,seed){
  const rng=rngFor(seed);
  const players=seats.map((s,i)=>({id:"s"+i,name:"S"+i,bot:true,hard:s.hard!==false}));
  const policy=(g,id,r,hard)=>botAction(g,id,r,hard,seats[Number(id.slice(1))].weights);
  let g=start(players,{},0,rng,1),now=0,steps=0;
  while(g.phase!=="finished"&&steps<6000){now+=2500;const next=tick(g,now,rng,policy);if(next!==g){g=next;steps++;}}
  return g.phase==="finished"?Number(g.winner.slice(1)):-1;
}
function duel(a,b,games,seed0){
  let wins=0,total=0;
  for(let k=0;k<games;k++){
    const seats=k%2?[a,b,a,b]:[b,a,b,a];
    const w=playMatch(seats,seed0+k);
    if(w<0)continue;total++;if(seats[w]===a)wins++;
  }
  return wins/Math.max(1,total);
}
function mutate(w,rng,scale){
  const out={...w};
  const keys=WEIGHT_KEYS.filter(k=>k!=="out");
  for(let i=0;i<3;i++){const k=keys[Math.floor(rng()*keys.length)];out[k]=Math.max(0,+(out[k]*(1+(rng()*2-1)*scale)).toFixed(3));}
  return out;
}
if(import.meta.url===`file://${process.argv[1]}`){
  const games=arg("games",200);
  if(arg("benchmark",false)){
    const trained={weights:{...BASE_WEIGHTS,...TRAINED_WEIGHTS},hard:true},base={weights:{...BASE_WEIGHTS},hard:true},easy={weights:{...BASE_WEIGHTS,...TRAINED_WEIGHTS},hard:false};
    console.log("trained vs base  :",(100*duel(trained,base,games,9_000_000)).toFixed(1)+"% (50% = equal)");
    console.log("trained vs easy  :",(100*duel(trained,easy,games,9_500_000)).toFixed(1)+"%");
  }else{
    const iterations=arg("iterations",20),rng=rngFor(arg("seed",42));
    let best={...BASE_WEIGHTS,...TRAINED_WEIGHTS};
    for(let i=0;i<iterations;i++){
      const candidate=mutate(best,rng,i<iterations/2?.5:.25);
      const rate=duel({weights:candidate},{weights:best},games,1_000_000+i*10_000);
      const kept=rate>0.53;
      if(kept)best=candidate;
      console.log(`#${i+1} candidate win rate ${(100*rate).toFixed(1)}% ${kept?"KEPT":""}`);
    }
    const final=duel({weights:best},{weights:{...BASE_WEIGHTS}},games*2,8_000_000);
    console.log("final vs base:",(100*final).toFixed(1)+"%");
    if(final>0.5){
      const diff=Object.fromEntries(Object.entries(best).filter(([k,v])=>v!==BASE_WEIGHTS[k]));
      writeFileSync(new URL("../server/dosBotWeights.js",import.meta.url),`// Weights produced by scripts/dos-train.mjs (self-play hill climbing).\n// Final check: ${(100*final).toFixed(1)}% wins against the base weights in ${games*2} four-player matches (two seats each).\nexport const TRAINED_WEIGHTS=Object.freeze(${JSON.stringify(diff)});\n`);
      console.log("saved",diff);
    }
  }
}
