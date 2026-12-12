import { ART_CACHE, ART_HOSTS } from "../src/core/card-art";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { expect, it, vi } from "vitest";

function worker() {
  const handlers: Record<string, (event: object) => void> = {};
  const manifest = ["/", "/one-piece/solo/", "/one-piece/solo/index.txt", "/_next/chunk.js"];
  const cache = {
    put: vi.fn().mockResolvedValue(undefined),
    addAll: vi.fn(async (requests: Request[]) => {
      expect(requests.map((r) => new URL(r.url).pathname)).toEqual(manifest);
      expect(requests.every((r) => r.cache === "reload")).toBe(true);
    }),
    match: vi.fn(async (path: string) => manifest.includes(path) ? new Response(path) : undefined),
  };
  const origin = "https://app.test";
  const caches = {
    open: vi.fn(async () => cache),
    keys: async () => [ART_CACHE, "tcg-goldfish-old", "tcg-goldfish-current", "another-app"],
    delete: vi.fn(),
  };
  const fetch = vi.fn().mockRejectedValue(new Error("offline"));
  runInNewContext(readFileSync("public/sw.js", "utf8").replace("__CACHE_VERSION__", "current"), {
    self: {
      location: { origin },
      registration: { scope: `${origin}/` },
      __PRECACHE_MANIFEST: manifest,
      addEventListener: (name: string, listener: (event: object) => void) => { handlers[name] = listener; },
      clients: { claim: vi.fn() },
    },
    Request: class extends Request {
      constructor(path: string, init: RequestInit) { super(new URL(path, origin), init); }
    },
    caches, URL, Response, fetch,
  });
  function lifecycle(type: string) {
    let task: Promise<void> | undefined;
    handlers[type]({ waitUntil: (p: Promise<void>) => { task = p; } });
    return task;
  }
  function request(path: string, mode = "navigate", method = "GET") {
    let response: Promise<Response> | undefined;
    handlers.fetch({
      request: { url: new URL(path, origin).href, method, mode },
      respondWith: (p: Promise<Response>) => { response = p; },
    });
    return response;
  }
  return { cache, caches, fetch, lifecycle, request };
}

it("installs the export atomically and propagates a missing chunk without retiring the old cache", async () => {
  const w = worker();
  w.cache.addAll.mockRejectedValueOnce(new Error("missing chunk"));
  await expect(w.lifecycle("install")).rejects.toThrow("missing chunk");
  expect(w.caches.delete).not.toHaveBeenCalled();
  await w.lifecycle("install");
  expect(w.cache.addAll).toHaveBeenCalledTimes(2);
  await w.lifecycle("activate");
  expect(w.caches.delete.mock.calls).toEqual([["tcg-goldfish-old"]]);
});

it("serves slashless navigation, route payloads and chunks from a single version without network refreshes", async () => {
  const w = worker();
  for (const [path, mode, expected] of [
    ["/one-piece/solo?deck=1", "navigate", "/one-piece/solo/"],
    ["/one-piece/solo/index.txt?_rsc=test", "cors", "/one-piece/solo/index.txt"],
    ["/_next/chunk.js?v=123", "cors", "/_next/chunk.js"],
  ]) {
    const res = await w.request(path, mode);
    expect(await res?.text()).toBe(expected);
  }
  expect(w.fetch).not.toHaveBeenCalled();
});

it("answers HEAD route probes (Next prefetch) from the cache without a body", async () => {
  const w = worker();
  const res = await w.request("/one-piece/solo/", "cors", "HEAD");
  expect(res?.status).toBe(200);
  expect(res?.body).toBeNull();
  expect((await w.request("/missing/", "cors", "HEAD"))?.status).toBe(504);
  expect(w.fetch).toHaveBeenCalledTimes(1);
});

it("leaves foreign and non-GET/HEAD requests alone and avoids returning HTML for missing assets", async () => {
  const w = worker();
  expect(w.request("https://elsewhere.test/")).toBeUndefined();
  expect(w.request("/", "cors", "POST")).toBeUndefined();
  expect((await w.request("/missing.js", "cors"))?.status).toBe(504);
  expect(await (await w.request("/missing"))?.text()).toBe("/");
});

it.each(ART_HOSTS)("caches opaque art from %s and serves hits offline", async (host) => {
  const w = worker();
  const url = `https://${host}/test.webp`;
  const opaque = { type: "opaque", clone: () => "copy" };
  w.fetch.mockResolvedValueOnce(opaque);
  expect(await w.request(url, "no-cors")).toBe(opaque);
  expect(w.caches.open).toHaveBeenCalledWith(ART_CACHE);
  expect(w.cache.put).toHaveBeenCalledWith(expect.objectContaining({ url }), "copy");
  const hit = new Response("cached");
  w.cache.match.mockResolvedValueOnce(hit);
  expect(await w.request(url, "no-cors")).toBe(hit);
  expect(w.fetch).toHaveBeenCalledTimes(1);
  expect((await w.request(url, "no-cors"))?.status).toBe(504);
});
