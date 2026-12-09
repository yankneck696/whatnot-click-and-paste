// Anonymous device counter for Whatnot Click and Paste.
// GET  /api/count            -> { devices: N }
// POST /api/count {id}       -> counts that random device id once, returns { devices: N }
// Only a random id and the total are stored. No names, lists or personal data.
import { getStore } from "@netlify/blobs";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};
const json = (obj, status = 200, extra = {}) =>
  new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json", ...CORS, ...extra } });

async function readTotal(store) {
  const r = await store.getWithMetadata("total", { type: "json" });
  return r ? { n: Number(r.data && r.data.devices) || 0, etag: r.etag } : { n: 0, etag: null };
}

async function bump(store) {
  for (let i = 0; i < 10; i++) {
    const { n, etag } = await readTotal(store);
    const body = JSON.stringify({ devices: n + 1 });
    const res = etag ? await store.set("total", body, { onlyIfMatch: etag }) : await store.set("total", body, { onlyIfNew: true });
    if (res && res.modified) return n + 1;
    await new Promise((r) => setTimeout(r, 30 + Math.random() * 150));
  }
  return (await readTotal(store)).n;
}

export async function handle(req, store) {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method === "GET") {
    const { n } = await readTotal(store);
    return json({ devices: n }, 200, { "Cache-Control": "public, max-age=60" });
  }
  if (req.method === "POST") {
    let id = "";
    try { id = String((await req.json()).id || ""); } catch (e) {}
    if (!/^[a-f0-9]{32}$/.test(id)) return json({ error: "bad id" }, 400);
    const r = await store.set("d/" + id, "1", { onlyIfNew: true });
    const n = r && r.modified ? await bump(store) : (await readTotal(store)).n;
    return json({ devices: n }, 200, { "Cache-Control": "no-store" });
  }
  return json({ error: "method not allowed" }, 405);
}

export default async (req) => handle(req, getStore({ name: "counter", consistency: "strong" }));

export const config = { path: "/api/count" };
