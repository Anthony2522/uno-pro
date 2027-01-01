import type {Wallet} from "./api";
// @ts-ignore shared reward matrix from the engine
import {unoReward} from "../../../server/onlineStats.js";
type Receipt={id:string;game:"uno"|"mercy"|"dos"|"detetives"|"apocalipse";rank:number;players:number;sent?:boolean};
type Ledger={receipts:Receipt[];wallet?:Wallet};
const key=(owner:string)=>"unopro.offline.rewards.v1:"+owner;
function read(owner:string):Ledger{try{return JSON.parse(localStorage.getItem(key(owner))??"null")??{receipts:[]}}catch{return {receipts:[]}}}
function write(owner:string,ledger:Ledger){localStorage.setItem(key(owner),JSON.stringify(ledger));window.dispatchEvent(new Event("uno-wallet-change"));}
export function currentOfflineOwner():{guest_id:string;nickname:string}|null{try{return JSON.parse(localStorage.getItem("unopro.guest.v1")??"null")}catch{return null}}
export function queueOfflineReward(owner:string,id:string,game:Receipt["game"],rank:number,players:number){
  if(!owner||!Number.isInteger(rank)||!Number.isInteger(players)||rank<1||rank>players||players<2||players>20)return;
  const ledger=read(owner);if(ledger.receipts.some(r=>r.id===id))return;
  try{write(owner,{...ledger,receipts:[...ledger.receipts,{id,game,rank,players}]})}catch{/* no durable storage means no durable receipt */}
}
export function offlineWallet(owner:string,base?:Wallet|null):Wallet{
  const ledger=read(owner),wallet={...(ledger.wallet??base??{coins:0,diamonds:0})};
  for(const r of ledger.receipts.filter(r=>!r.sent)){const reward=unoReward(r.rank,r.players,1);wallet.coins+=reward.coins;wallet.diamonds+=reward.diamonds;}
  return wallet;
}
export function migrateOfflineRewards(from:string,to:string){if(from===to)return;const a=read(from),b=read(to);try{write(to,{...b,receipts:[...b.receipts,...a.receipts.filter(r=>!r.sent&&!b.receipts.some(x=>x.id===r.id))]});localStorage.removeItem(key(from));}catch{}}
const syncing=new Map<string,Promise<Wallet|null>>();
export function syncOfflineRewards(owner:string,token:string):Promise<Wallet|null>{
  const existing=syncing.get(owner);if(existing)return existing;
  const work=(async()=>{
    if(!navigator.onLine)return null;
    const receipts=read(owner).receipts.filter(r=>!r.sent).slice(0,50);
    if(!receipts.length)return null;
    try{
      const res=await fetch("/api/rpc/claim_offline_rewards",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({p_token:token,receipts}),cache:"no-store",signal:AbortSignal.timeout(10000)});
      const data=(await res.json()).data as {wallet:Wallet;accepted:string[]}|undefined;
      if(!res.ok||!data)return null;
      const ledger=read(owner);const accepted=new Set(data.accepted);
      write(owner,{wallet:data.wallet,receipts:ledger.receipts.map(r=>accepted.has(r.id)?{...r,sent:true}:r)});
      return data.wallet;
    }catch{return null;}
  })().finally(()=>syncing.delete(owner));
  syncing.set(owner,work);return work;
}
export function cacheOnlineWallet(owner:string,wallet:Wallet){try{write(owner,{...read(owner),wallet})}catch{}}
