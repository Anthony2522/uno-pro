import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

test("opening the privacy page never replaces the cached UNO app shell", async () => {
  const template = readFileSync(new URL("../scripts/offline-sw-template.js", import.meta.url), "utf8");
  const origin = "https://uno.test";
  const listeners = {};
  const pages = new Map([
    ["/", new Response("UNO application")],
    ["/privacidade.html", new Response("Privacy policy")],
  ]);
  runInNewContext(template.replace("__UNO_PRECACHE__", "[]"), {
    self: { location: { origin }, addEventListener: (type, handler) => { listeners[type] = handler; } },
    caches: { open: async () => ({
      match: async key => pages.get(key)?.clone(),
      put: async (key, response) => { pages.set(key, response); },
    }) },
    fetch: async () => { throw new Error("offline"); },
    AbortSignal, URL, Response,
  });
  const navigate = async path => {
    let result;
    listeners.fetch({ request: { method: "GET", url: origin + path, mode: "navigate" },
      respondWith: response => { result = response; } });
    return (await result).text();
  };
  assert.equal(await navigate("/privacidade.html"), "Privacy policy");
  assert.equal(await navigate("/"), "UNO application");
});

test("hub navigation prefers a fresh network shell and falls back without deleting offline data",async()=>{
  const template=readFileSync(new URL("../scripts/offline-sw-template.js",import.meta.url),"utf8");
  const origin="https://uno.test",listeners={};
  let shell=new Response("Old hub"),network=true,options;
  runInNewContext(template.replace("__UNO_PRECACHE__","[]"),{
    self:{location:{origin},addEventListener:(type,handler)=>listeners[type]=handler},
    caches:{open:async()=>({match:async()=>shell.clone(),put:async(_key,res)=>{shell=res;}})},
    fetch:async(_req,opts)=>{options=opts;if(!network)throw Error("offline");return new Response("New hub: UNO No Mercy",{headers:{"content-type":"text/html"}});},
    AbortSignal,URL,Response
  });
  async function navigate(){let result;listeners.fetch({request:{method:"GET",url:origin+"/",mode:"navigate"},respondWith:res=>{result=res;}});return (await result).text();}
  assert.equal(await navigate(),"New hub: UNO No Mercy");
  assert.equal(options.cache,"no-store");
  network=false;
  assert.equal(await navigate(),"New hub: UNO No Mercy");
});
