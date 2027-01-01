// Read-only production smoke test; never creates rooms or logs in as users.
import assert from "node:assert/strict";
import sharp from "sharp";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {SOCIAL_PREVIEWS,INVITE_PREVIEWS} from "../server/socialPreview.js";

const origin=process.env.UNO_PUBLIC_ORIGIN || "https://uno-pro-xp6e.onrender.com";
const expected=process.env.EXPECTED_COMMIT;
assert.match(expected||"",/^[a-f0-9]{40}$/,"EXPECTED_COMMIT must be the exact main SHA");
const request=async path=>{
  const res=await fetch(new URL(path,origin),{headers:{"User-Agent":"UNO-Pro-Deployment-Check/1.0","Cache-Control":"no-cache"},signal:AbortSignal.timeout(30000)});
  assert.equal(res.status,200,path+" HTTP "+res.status);
  return res;
};
const meta=(html,key)=>html.match(new RegExp('<meta (?:name|property)="'+key+'" content="([^"]*)"'))?.[1];
const hash=bytes=>createHash("sha256").update(bytes).digest("hex");
async function check(){
  const health=await (await request("/api/health")).json();
  assert.equal(health.ok,true);
  assert.equal(health.version,expected,"Render has not published the expected commit");
  for(const [route,key] of [["/","universe"],["/uno","uno"],["/dos","dos"],["/apocalipse","apocalipse"],["/apocalipse?room=ZABC123","azInvite"],["/sala/ABC123","unoInvite"],["/dos?room=DABC123","dosInvite"],["/no-mercy","mercy"],["/no-mercy?room=MABC123","mercyInvite"]]){
    const p=INVITE_PREVIEWS[key]??SOCIAL_PREVIEWS[key],html=await (await request(route)).text();
    assert.equal(meta(html,"og:title"),p.title,route);
    assert.equal(meta(html,"og:description"),p.description,route);
    assert.equal(meta(html,"og:image"),origin+"/"+p.image,route);
    assert.equal(meta(html,"og:url"),origin+route,route);
    assert.equal(meta(html,"og:image:width"),"1200",route);
    assert.equal(meta(html,"og:image:height"),"630",route);
    assert.equal(meta(html,"og:image:type"),"image/jpeg",route);
    assert.equal(meta(html,"twitter:card"),"summary_large_image",route);
  }
  for(const p of Object.values(SOCIAL_PREVIEWS)){
    const res=await request("/"+p.image);
    assert.match(res.headers.get("content-type")||"",/image\/jpeg/);
    const bytes=Buffer.from(await res.arrayBuffer());
    assert.ok(bytes.length<=250000,p.image+" exceeds byte budget");
    assert.equal(Number(res.headers.get("content-length")),bytes.length);
    const head=await fetch(new URL("/"+p.image,origin),{method:"HEAD",signal:AbortSignal.timeout(30000)});
    assert.equal(head.status,200);assert.equal(Number(head.headers.get("content-length")),bytes.length);
    assert.equal(hash(bytes),hash(readFileSync(new URL("../public/"+p.image,import.meta.url))),p.image+" differs from repository");
    const info=await sharp(bytes).metadata();
    assert.equal(info.width,1200);assert.equal(info.height,630);
  }
  for(const asset of ["logo-apocalipse.webp","az-normal.webp","az-quick.webp"]) {
    const res=await request("/"+asset);
    assert.equal(hash(Buffer.from(await res.arrayBuffer())),hash(readFileSync(new URL("../public/"+asset,import.meta.url))),asset+" differs from repository");
  }
  const svg=await (await request("/universe-black-hole.svg")).text();
  assert.equal(hash(svg),hash(readFileSync(new URL("../public/universe-black-hole.svg",import.meta.url),"utf8")));
  console.log("Production verified: "+expected+"; all routes, images and hall background.");
}
const attempts=Number(process.env.UNO_SMOKE_ATTEMPTS||20);
for(let i=0;i<attempts;i++){
  try{await check();process.exit(0);}
  catch(err){console.error("Attempt "+(i+1)+"/"+attempts+": "+err.message);if(i+1===attempts)throw err;}
  await new Promise(resolve=>setTimeout(resolve,30000));
}
