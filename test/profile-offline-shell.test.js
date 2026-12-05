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
