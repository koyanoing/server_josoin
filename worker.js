const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, PUT, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
};
const J = { "Content-Type": "application/json" };
const json = (o, s = 200, extra = {}) =>
  new Response(JSON.stringify(o), { status: s, headers: { ...J, ...CORS, ...extra } });

const DAY = 86400000;
const ALPHA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

async function sha256(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
}
function bearer(req) {
  const h = req.headers.get("Authorization") || "";
  return h.startsWith("Bearer ") ? h.slice(7) : "";
}
const getKeys = async env => JSON.parse((await env.CONFIG_KV.get("admin_keys")) || "[]");
const getVip = async env => JSON.parse((await env.CONFIG_KV.get("vip_keys")) || "[]");
const putVip = (env, k) => env.CONFIG_KV.put("vip_keys", JSON.stringify(k));
const getCfg = async env =>
  JSON.parse((await env.CONFIG_KV.get("config")) || '{"version":0,"groups":[]}');

const genVipKey = () => {
  const c = [...crypto.getRandomValues(new Uint8Array(20))].map(x => ALPHA[x % 32]).join("");
  return "VIP-" + c.match(/.{5}/g).join("-");
};
const isVipServer = (g, s) => g.tier === "vip" || s.tier === "vip";
function splitConfig(cfg, vip) {
  const groups = (cfg.groups || [])
    .map(g => ({ ...g, servers: g.servers.filter(s => isVipServer(g, s) === vip) }))
    .filter(g => g.servers.length);
  return { ...cfg, groups };
}
const expired = k => k.expiresAt && Date.now() > Date.parse(k.expiresAt);

async function role(req, env) {
  const t = bearer(req);
  if (!t) return null;
  if (env.ADMIN_TOKEN && t === env.ADMIN_TOKEN) return "master";
  const h = await sha256(t);
  const keys = await getKeys(env);
  return keys.some(k => k.hash === h) ? "admin" : null;
}

function validate(cfg) {
  if (!cfg || !Array.isArray(cfg.groups)) return "groups missing";
  for (const g of cfg.groups) {
    if (!g.id || !g.name || !Array.isArray(g.servers)) return "bad group";
    for (const s of g.servers) {
      if (!s.id || !s.name || !s.protocol || !s.params) return "bad server " + (s.name || "");
      const p = s.params;
      if (s.protocol === "xray" && !(p.address && p.port && p.uuid)) return "bad xray " + s.name;
      if (s.protocol === "ssh" && !(p.host && p.port && p.username)) return "bad ssh " + s.name;
      if (s.protocol === "slowdns" && !(p.sshHost && p.nsDomain && p.publicKey)) return "bad slowdns " + s.name;
    }
  }
  return null;
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const path = url.pathname;
    if (req.method === "OPTIONS") return new Response(null, { headers: CORS });

    // ---- Public: free config only ----
    if (path === "/config" && req.method === "GET") {
      const cfg = await getCfg(env);
      return new Response(JSON.stringify(splitConfig(cfg, false)), {
        headers: { ...J, "Cache-Control": "no-cache", ...CORS },
      });
    }

    // ---- Admin: publish config ----
    if (path === "/config" && req.method === "PUT") {
      if (!(await role(req, env))) return json({ error: "Unauthorized" }, 401);
      let body;
      try { body = await req.json(); } catch { return json({ error: "Bad JSON" }, 400); }
      const err = validate(body);
      if (err) return json({ error: err }, 400);
      const old = await getCfg(env);
      body.version = (old.version || 0) + 1;
      body.updatedAt = new Date().toISOString();
      await env.CONFIG_KV.put("config", JSON.stringify(body));
      return json({ ok: true, version: body.version });
    }

    // ---- Admin: load full config (VIP ပါ) ----
    if (path === "/config/full" && req.method === "GET") {
      if (!(await role(req, env))) return json({ error: "Unauthorized" }, 401);
      return json(await getCfg(env));
    }

    // ---- Login check ----
    if (path === "/auth" && req.method === "GET") {
      const r = await role(req, env);
      return r ? json({ ok: true, role: r }) : json({ error: "Unauthorized" }, 401);
    }

    // ---- Master: admin keys ----
    if (path === "/keys") {
      if ((await role(req, env)) !== "master") return json({ error: "Master only" }, 403);
      const keys = await getKeys(env);

      if (req.method === "GET")
        return json({ keys: keys.map(({ id, name, createdAt }) => ({ id, name, createdAt })) });

      if (req.method === "POST") {
        let b = {};
        try { b = await req.json(); } catch {}
        const key = "ak_" + crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "").slice(0, 8);
        const entry = {
          id: crypto.randomUUID().slice(0, 8),
          name: String(b.name || "admin").slice(0, 40),
          hash: await sha256(key),
          createdAt: new Date().toISOString(),
        };
        keys.push(entry);
        await env.CONFIG_KV.put("admin_keys", JSON.stringify(keys));
        return json({ ok: true, id: entry.id, name: entry.name, key });
      }

      if (req.method === "DELETE") {
        const id = url.searchParams.get("id");
        const left = keys.filter(k => k.id !== id);
        if (left.length === keys.length) return json({ error: "not found" }, 404);
        await env.CONFIG_KV.put("admin_keys", JSON.stringify(left));
        return json({ ok: true, deleted: id });
      }
    }

    // ---- App: VIP activate ----
    if (path === "/vip/activate" && req.method === "POST") {
      let b = {};
      try { b = await req.json(); } catch {}
      if (!b.key || !b.deviceId) return json({ error: "key and deviceId required" }, 400);
      const h = await sha256(String(b.key).trim().toUpperCase());
      const keys = await getVip(env);
      const k = keys.find(x => x.hash === h);
      if (!k) return json({ error: "invalid_key" }, 404);
      if (expired(k)) return json({ error: "expired" }, 403);
      k.devices = k.devices || [];
      if (!k.devices.includes(b.deviceId)) {
        if (k.devices.length >= (k.maxDevices || 1)) return json({ error: "device_limit" }, 403);
        k.devices.push(b.deviceId);
      }
      if (!k.expiresAt && k.days > 0) {
        k.activatedAt = new Date().toISOString();
        k.expiresAt = new Date(Date.now() + k.days * DAY).toISOString();
      }
      await putVip(env, keys);
      const cfg = await getCfg(env);
      const vip = splitConfig(cfg, true);
      return json({ ok: true, name: k.name, expiresAt: k.expiresAt, version: cfg.version, groups: vip.groups });
    }

    // ---- Admin: VIP keys ----
    if (path === "/vipkeys") {
      if (!(await role(req, env))) return json({ error: "Unauthorized" }, 401);
      const keys = await getVip(env);

      if (req.method === "GET")
        return json({ keys: keys.map(k => ({
          id: k.id, name: k.name, days: k.days, maxDevices: k.maxDevices,
          devices: (k.devices || []).length, createdAt: k.createdAt,
          activatedAt: k.activatedAt || null, expiresAt: k.expiresAt || null,
          status: expired(k) ? "expired" : (k.expiresAt || k.days === 0) ? "active" : "unused",
        })) });

      if (req.method === "POST") {
        let b = {};
        try { b = await req.json(); } catch {}
        const parsed = parseInt(b.days);
        const days = Math.max(0, Math.min(3650, Number.isNaN(parsed) ? 30 : parsed));
        const key = genVipKey();
        const entry = {
          id: crypto.randomUUID().slice(0, 8),
          name: String(b.name || "vip").slice(0, 40),
          hash: await sha256(key),
          days,
          maxDevices: Math.max(1, Math.min(10, parseInt(b.maxDevices) || 1)),
          devices: [],
          createdAt: new Date().toISOString(),
          expiresAt: null,
        };
        keys.push(entry);
        await putVip(env, keys);
        return json({ ok: true, id: entry.id, name: entry.name, days, key });
      }

      if (req.method === "PUT") {
        const k = keys.find(x => x.id === url.searchParams.get("id"));
        const add = parseInt(url.searchParams.get("days")) || 0;
        if (!k || add <= 0) return json({ error: "bad request" }, 400);
        if (k.expiresAt)
          k.expiresAt = new Date(Math.max(Date.now(), Date.parse(k.expiresAt)) + add * DAY).toISOString();
        else k.days = (k.days || 0) + add;
        await putVip(env, keys);
        return json({ ok: true, expiresAt: k.expiresAt });
      }

      if (req.method === "DELETE") {
        const id = url.searchParams.get("id");
        const left = keys.filter(k => k.id !== id);
        if (left.length === keys.length) return json({ error: "not found" }, 404);
        await putVip(env, left);
        return json({ ok: true, deleted: id });
      }
    }

    return json({ error: "Not found" }, 404);
  },
};
