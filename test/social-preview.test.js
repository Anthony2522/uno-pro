import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,existsSync} from "node:fs";
import sharp from "sharp";
import http from "node:http";
import {createServer} from "../server.js";
import {renderSocialPreview,SOCIAL_PREVIEWS} from "../server/socialPreview.js";
const html=readFileSync(new URL("../index.html",import.meta.url),"utf8");
const publicOrigin="https://uno-pro-xp6e.onrender.com";
const cases=[["/","universe"],["/uno","uno"],["/sala/ABC123","uno"],["/dos","dos"],["/dos?room=DABC123","dos"]];
const meta=(page,key)=>page.match(new RegExp('<meta (?:property|name)="'+key+'" content="([^"]*)"'))?.[1];
function verify(page,route,key,origin){
  const p=SOCIAL_PREVIEWS[key];
  assert.equal(meta(page,"og:title"),p.title);
  assert.equal(meta(page,"og:description"),p.description);
  assert.equal(meta(page,"og:image"),origin+"/"+p.image);
  assert.equal(meta(page,"og:image:secure_url"),origin+"/"+p.image);
  assert.equal(meta(page,"twitter:image"),origin+"/"+p.image);
  assert.equal(meta(page,"twitter:title"),p.title);
  assert.equal(meta(page,"twitter:description"),p.description);
  assert.equal(meta(page,"og:url"),origin+route);
  assert.equal(meta(page,"og:image:width"),"1200");
  assert.equal(meta(page,"og:image:height"),"628");
  assert.ok(page.includes("<title>"+p.title+"</title>"));
}
test("static HTML defaults to UNO Universe",()=>verify(html,"/","universe",publicOrigin));
test("each game and invite has independent crawler metadata",()=>{
  for(const [route,key] of cases) verify(renderSocialPreview(html,new URL(route,publicOrigin),publicOrigin),route,key,publicOrigin);
  const page=renderSocialPreview(html,new URL("/dos?room=DABC123&private=secret",publicOrigin),publicOrigin);
  assert.equal(meta(page,"og:url"),publicOrigin+"/dos?room=DABC123");
  assert.ok(!page.includes("private=secret"));
});
test("all three share images are real 1200 by 628 JPEGs",async()=>{
  for(const p of Object.values(SOCIAL_PREVIEWS)){
    const file=new URL("../public/"+p.image,import.meta.url);
    assert.ok(existsSync(file),p.image+" must be uploaded before merge");
    const info=await sharp(readFileSync(file)).metadata();
    assert.equal(info.format,"jpeg");
    assert.equal(info.width,1200);assert.equal(info.height,628);
  }
});
test("server responds with route-specific HTML and serves each image",async(t)=>{
  if(!existsSync(new URL("../dist/index.html",import.meta.url))){t.skip("requires Vite build in dist/");return;}
  const server=createServer();
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const local="http://127.0.0.1:"+server.address().port;
  for(const [route,key] of cases){
    // Node fetch (Undici) can replace the Host header with the connection host.
    // Use native HTTP so the proxy/virtual-host integration is tested faithfully.
    const response=await new Promise((resolve,reject)=>{
      const req=http.get(local+route,{headers:{Host:"uno-pro.example","X-Forwarded-Proto":"https"}},res=>{
        res.setEncoding("utf8");let body="";
        res.on("data",chunk=>{body+=chunk;});
        res.on("end",()=>resolve({status:res.statusCode,body}));
        res.on("error",reject);
      });
      req.setTimeout(5000,()=>req.destroy(new Error("HTTP test timeout")));
      req.on("error",reject);
    });
    assert.equal(response.status,200);
    verify(response.body,route,key,"https://uno-pro.example");
  }
  for(const p of Object.values(SOCIAL_PREVIEWS)){
    const image=await fetch(local+"/"+p.image);
    assert.equal(image.status,200);assert.match(image.headers.get("content-type"),/image\/jpeg/);
    const bytes=new Uint8Array(await image.arrayBuffer());assert.equal(bytes[0],255);assert.equal(bytes[1],216);
  }
});
