const ADMIN_HTML = "<!DOCTYPE html>\n<html lang=\"my\">\n<head>\n<meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n<title>My Tunnel Admin</title>\n<style>\n:root{--bg:#0e1311;--s:#161d1a;--s2:#1e2723;--b:#2a3631;--t:#e8efec;--m:#8a9b94;--a:#2ee59d;--r:#ff6b6b;--y:#f5c451}\n*{box-sizing:border-box}\nbody{margin:0;background:var(--bg);color:var(--t);font:15px/1.5 system-ui,\"Noto Sans Myanmar\",sans-serif;padding:12px;max-width:720px;margin:auto}\nh1{font-size:20px;margin:6px 0 12px}h2{font-size:16px;margin:0 0 8px}\n.card{background:var(--s);border:1px solid var(--b);border-radius:12px;padding:12px;margin-bottom:12px}\ninput,select,textarea{width:100%;background:var(--s2);color:var(--t);border:1px solid var(--b);border-radius:8px;padding:10px;font:inherit;margin:4px 0}\ntextarea{min-height:90px;font-family:ui-monospace,monospace;font-size:12px}\nbutton{background:var(--a);color:#06231a;border:0;border-radius:8px;padding:9px 14px;font:inherit;font-weight:600;cursor:pointer}\nbutton.g{background:var(--s2);color:var(--t);border:1px solid var(--b)}\nbutton.d{background:transparent;color:var(--r);border:1px solid var(--r)}\nbutton:focus-visible,input:focus-visible,select:focus-visible{outline:2px solid var(--a)}\n.row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.row>*{flex:1}\n.tabs{display:flex;gap:6px;overflow-x:auto;margin-bottom:12px}\n.tabs button{flex:none;background:var(--s2);color:var(--m);border:1px solid var(--b)}\n.tabs button.on{background:var(--a);color:#06231a}\n.item{display:flex;justify-content:space-between;gap:8px;align-items:center;padding:8px 0;border-top:1px solid var(--b)}\n.item small{color:var(--m);display:block;word-break:break-all}\n.bd{font-size:11px;padding:2px 7px;border-radius:99px;background:var(--s2);margin-left:6px}\n.ok{color:var(--a)}.bad{color:var(--r)}.un{color:var(--m)}\n.hide{display:none!important}\n#toast{position:fixed;left:12px;right:12px;bottom:12px;background:var(--s2);border:1px solid var(--b);padding:10px;border-radius:10px;max-width:696px;margin:auto}\n#modal{position:fixed;inset:0;background:#000a;display:flex;align-items:center;justify-content:center;padding:16px}\n#modal .card{max-width:400px;width:100%}\ncode{background:var(--s2);padding:8px;border-radius:8px;display:block;word-break:break-all;margin:8px 0;color:var(--y)}\n</style>\n</head>\n<body>\n<h1>My Tunnel Admin</h1>\n\n<div id=\"login\" class=\"card\">\n  <h2>Login</h2>\n  <input id=\"url\" placeholder=\"Worker URL\" value=\"https://server-josoin.aikhm3690.workers.dev\">\n  <input id=\"tok\" type=\"password\" placeholder=\"Admin token / key\">\n  <button onclick=\"login()\">Login</button>\n</div>\n\n<div id=\"app\" class=\"hide\">\n  <div class=\"row\" style=\"margin-bottom:10px\"><span id=\"who\" class=\"un\"></span><button class=\"g\" style=\"flex:none\" onclick=\"logout()\">Logout</button></div>\n  <div class=\"tabs\" id=\"tabs\">\n    <button data-t=\"servers\" class=\"on\">Servers</button>\n    <button data-t=\"vip\">VIP Keys</button>\n    <button data-t=\"keys\" id=\"tkeys\" class=\"hide\">Admin Keys</button>\n  </div>\n\n  <section id=\"p-servers\">\n    <div class=\"card\">\n      <h2>Import links</h2>\n      <textarea id=\"links\" placeholder=\"vless:// ssh:// slowdns:// (တစ်ကြောင်းတစ်ခု)\"></textarea>\n      <div class=\"row\">\n        <select id=\"grp\"></select>\n        <select id=\"tier\"><option value=\"free\">Free</option><option value=\"vip\">VIP</option></select>\n        <input id=\"cc\" placeholder=\"Country (SG)\" maxlength=\"2\">\n      </div>\n      <div class=\"row\"><input id=\"newg\" placeholder=\"Group အသစ်နာမည်\"><button class=\"g\" onclick=\"addGroup()\">Add group</button></div>\n      <button style=\"margin-top:6px;width:100%\" onclick=\"importLinks()\">Add servers</button>\n    </div>\n    <div id=\"list\"></div>\n    <button style=\"width:100%\" onclick=\"publish()\">Publish</button>\n    <p id=\"ver\" class=\"un\"></p>\n  </section>\n\n  <section id=\"p-vip\" class=\"hide\">\n    <div class=\"card\">\n      <h2>VIP key ထုတ်မယ်</h2>\n      <input id=\"vn\" placeholder=\"နာမည်\">\n      <div class=\"row\">\n        <select id=\"vd\"><option value=\"7\">7 ရက်</option><option value=\"30\" selected>30 ရက်</option><option value=\"90\">90 ရက်</option><option value=\"365\">365 ရက်</option><option value=\"0\">Lifetime</option></select>\n        <input id=\"vm\" type=\"number\" min=\"1\" max=\"10\" value=\"1\" placeholder=\"Devices\">\n      </div>\n      <button style=\"width:100%\" onclick=\"newVip()\">Generate</button>\n    </div>\n    <div id=\"viplist\"></div>\n  </section>\n\n  <section id=\"p-keys\" class=\"hide\">\n    <div class=\"card\">\n      <h2>Admin key အသစ်</h2>\n      <input id=\"kn\" placeholder=\"နာမည်\">\n      <button style=\"width:100%\" onclick=\"newKey()\">Generate</button>\n    </div>\n    <div id=\"keylist\"></div>\n  </section>\n</div>\n\n<div id=\"modal\" class=\"hide\"><div class=\"card\">\n  <h2>ဒီ key ကို ယခုသိမ်းပါ</h2><p class=\"un\">နောက်ပြန်မမြင်ရပါ။</p>\n  <code id=\"mkey\"></code>\n  <div class=\"row\"><button onclick=\"copy(mkey.textContent)\">Copy</button><button class=\"g\" onclick=\"modal.classList.add('hide')\">Close</button></div>\n</div></div>\n<div id=\"toast\" class=\"hide\"></div>\n\n<script>\nconst $=id=>document.getElementById(id);\nlet base=\"\",tok=\"\",role=\"\",cfg={version:0,groups:[]};\nconst toast=m=>{const t=$(\"toast\");t.textContent=m;t.classList.remove(\"hide\");clearTimeout(toast.h);toast.h=setTimeout(()=>t.classList.add(\"hide\"),3500)};\nconst copy=t=>navigator.clipboard.writeText(t).then(()=>toast(\"Copied\"),()=>toast(\"Copy မရပါ\"));\nconst esc=s=>String(s??\"\").replace(/[&<>\"]/g,c=>({\"&\":\"&amp;\",\"<\":\"&lt;\",\">\":\"&gt;\",'\"':\"&quot;\"}[c]));\nconst uid=()=>Math.random().toString(36).slice(2,10);\n\nasync function api(path,method=\"GET\",body){\n  const r=await fetch(base+path,{method,headers:{Authorization:\"Bearer \"+tok,\"Content-Type\":\"application/json\"},body:body?JSON.stringify(body):undefined});\n  const d=await r.json().catch(()=>({}));\n  if(!r.ok)throw new Error(d.error||r.status);\n  return d;\n}\n\nasync function login(){\n  base=$(\"url\").value.trim().replace(/\\/+$/,\"\");tok=$(\"tok\").value.trim();\n  try{\n    const a=await api(\"/auth\");role=a.role;\n    sessionStorage.setItem(\"mt\",JSON.stringify({base,tok}));\n    start();\n  }catch(e){toast(\"Login မရပါ: \"+e.message)}\n}\nfunction logout(){sessionStorage.removeItem(\"mt\");location.reload()}\nasync function start(){\n  $(\"login\").classList.add(\"hide\");$(\"app\").classList.remove(\"hide\");\n  $(\"who\").textContent=\"Role: \"+role;\n  if(role===\"master\")$(\"tkeys\").classList.remove(\"hide\");\n  await loadCfg();\n}\nasync function loadCfg(){\n  try{cfg=await api(\"/config/full\");render()}catch(e){toast(\"Load မရပါ: \"+e.message)}\n}\n\ndocument.querySelectorAll(\"#tabs button\").forEach(b=>b.onclick=()=>{\n  document.querySelectorAll(\"#tabs button\").forEach(x=>x.classList.toggle(\"on\",x===b));\n  [\"servers\",\"vip\",\"keys\"].forEach(t=>$(\"p-\"+t).classList.toggle(\"hide\",t!==b.dataset.t));\n  if(b.dataset.t===\"vip\")loadVip();if(b.dataset.t===\"keys\")loadKeys();\n});\n\n/* ---------- link parser ---------- */\nfunction parseLink(l){\n  l=l.trim();const u=new URL(l);const name=decodeURIComponent(u.hash.slice(1))||\"Server\";\n  const q=k=>u.searchParams.get(k)||\"\";\n  if(u.protocol===\"vless:\"){\n    const port=+u.port||443;\n    if(!/^[0-9a-f-]{36}$/i.test(u.username))throw new Error(\"UUID မှား: \"+name);\n    const sec=q(\"security\");\n    return{name,protocol:\"xray\",params:{address:u.hostname,port,uuid:u.username,network:q(\"type\")||\"tcp\",tls:sec===\"tls\",sni:q(\"sni\"),path:q(\"path\"),hostHeader:q(\"host\")}};\n  }\n  if(u.protocol===\"ssh:\")\n    return{name,protocol:\"ssh\",params:{host:u.hostname,port:+u.port||22,username:decodeURIComponent(u.username),password:decodeURIComponent(u.password)}};\n  if(u.protocol===\"slowdns:\")\n    return{name,protocol:\"slowdns\",params:{sshHost:u.hostname,sshPort:+u.port||22,username:decodeURIComponent(u.username),password:decodeURIComponent(u.password),nsDomain:q(\"ns\"),publicKey:q(\"key\"),dnsResolver:q(\"dns\")||\"8.8.8.8\"}};\n  throw new Error(\"Link format မသိပါ\");\n}\nfunction toLink(s){\n  const p=s.params,n=\"#\"+encodeURIComponent(s.name),e=encodeURIComponent;\n  if(s.protocol===\"xray\")return`vless://${p.uuid}@${p.address}:${p.port}?type=${p.network}&path=${e(p.path||\"\")}&host=${e(p.hostHeader||\"\")}&security=${p.tls?\"tls\":\"\"}&sni=${e(p.sni||\"\")}&encryption=none${n}`;\n  if(s.protocol===\"ssh\")return`ssh://${e(p.username)}:${e(p.password||\"\")}@${p.host}:${p.port}${n}`;\n  return`slowdns://${e(p.username)}:${e(p.password||\"\")}@${p.sshHost}:${p.sshPort}?ns=${p.nsDomain}&key=${p.publicKey}&dns=${p.dnsResolver}${n}`;\n}\n\n/* ---------- servers ---------- */\nfunction render(){\n  $(\"grp\").innerHTML=cfg.groups.map((g,i)=>`<option value=\"${i}\">${esc(g.name)}</option>`).join(\"\")||\"<option value=''>Group မရှိသေး</option>\";\n  $(\"ver\").textContent=\"Config v\"+cfg.version+(cfg.updatedAt?\" · \"+new Date(cfg.updatedAt).toLocaleString():\"\");\n  $(\"list\").innerHTML=cfg.groups.map((g,gi)=>`<div class=\"card\"><div class=\"row\"><h2 style=\"flex:3\">${esc(g.name)}<span class=\"bd\">${g.servers.length}</span></h2><button class=\"d\" style=\"flex:none\" onclick=\"delGroup(${gi})\">Delete group</button></div>`+\n    g.servers.map((s,si)=>`<div class=\"item\"><div><b>${esc(s.name)}</b><span class=\"bd\">${s.protocol}</span><span class=\"bd\">${s.tier}</span><small>${esc(s.country||\"\")}</small></div><div class=\"row\" style=\"flex:none\"><button class=\"g\" onclick=\"copyLink(${gi},${si})\">Link</button><button class=\"d\" onclick=\"delServer(${gi},${si})\">✕</button></div></div>`).join(\"\")+`</div>`).join(\"\");\n}\nfunction addGroup(){\n  const n=$(\"newg\").value.trim();if(!n)return toast(\"Group နာမည်ထည့်ပါ\");\n  cfg.groups.push({id:uid(),name:n,tier:\"free\",servers:[]});$(\"newg\").value=\"\";render();\n}\nfunction importLinks(){\n  const gi=+$(\"grp\").value;if(isNaN(gi)||!cfg.groups[gi])return toast(\"Group အရင်ဖန်တီးပါ\");\n  const lines=$(\"links\").value.split(\"\\n\").map(x=>x.trim()).filter(Boolean);\n  let ok=0;\n  for(const l of lines){\n    try{\n      const s=parseLink(l);\n      cfg.groups[gi].servers.push({id:uid(),name:s.name,country:($(\"cc\").value||\"SG\").toUpperCase(),protocol:s.protocol,tier:$(\"tier\").value,params:s.params});ok++;\n    }catch(e){toast(e.message)}\n  }\n  if(ok){$(\"links\").value=\"\";render();toast(ok+\" server ထည့်ပြီး၊ Publish နှိပ်ပါ\")}\n}\nconst copyLink=(g,s)=>copy(toLink(cfg.groups[g].servers[s]));\nfunction delServer(g,s){if(confirm(\"ဖျက်မလား?\")){cfg.groups[g].servers.splice(s,1);render()}}\nfunction delGroup(g){if(confirm(\"Group တစ်ခုလုံးဖျက်မလား?\")){cfg.groups.splice(g,1);render()}}\nasync function publish(){\n  try{const r=await api(\"/config\",\"PUT\",{groups:cfg.groups});toast(\"Published · v\"+r.version);await loadCfg()}\n  catch(e){toast(\"Publish မရပါ: \"+e.message)}\n}\n\n/* ---------- VIP keys ---------- */\nfunction showKey(k){$(\"mkey\").textContent=k;$(\"modal\").classList.remove(\"hide\")}\nasync function loadVip(){\n  try{\n    const d=await api(\"/vipkeys\");\n    $(\"viplist\").innerHTML=d.keys.map(k=>{\n      const left=k.expiresAt?Math.max(0,Math.ceil((Date.parse(k.expiresAt)-Date.now())/864e5))+\" ရက်ကျန်\":(k.days===0?\"Lifetime\":k.days+\" ရက် (မသုံးသေး)\");\n      const c=k.status===\"active\"?\"ok\":k.status===\"expired\"?\"bad\":\"un\";\n      return`<div class=\"card\"><div class=\"row\"><b style=\"flex:3\">${esc(k.name)}</b><span class=\"${c}\" style=\"flex:none\">${k.status}</span></div><small class=\"un\">${left} · devices ${k.devices}/${k.maxDevices}</small>\n      <div class=\"row\" style=\"margin-top:8px\"><button class=\"g\" onclick=\"extend('${k.id}',7)\">+7</button><button class=\"g\" onclick=\"extend('${k.id}',30)\">+30</button><button class=\"d\" onclick=\"delVip('${k.id}')\">Delete</button></div></div>`}).join(\"\")||'<p class=\"un\">Key မရှိသေးပါ</p>';\n  }catch(e){toast(e.message)}\n}\nasync function newVip(){\n  try{const r=await api(\"/vipkeys\",\"POST\",{name:$(\"vn\").value||\"vip\",days:+$(\"vd\").value,maxDevices:+$(\"vm\").value||1});showKey(r.key);$(\"vn\").value=\"\";loadVip()}\n  catch(e){toast(e.message)}\n}\nasync function extend(id,d){try{await api(`/vipkeys?id=${id}&days=${d}`,\"PUT\");toast(\"+\"+d+\" ရက်တိုးပြီး\");loadVip()}catch(e){toast(e.message)}}\nasync function delVip(id){if(!confirm(\"Key ဖျက်မလား?\"))return;try{await api(\"/vipkeys?id=\"+id,\"DELETE\");loadVip()}catch(e){toast(e.message)}}\n\n/* ---------- admin keys (master) ---------- */\nasync function loadKeys(){\n  try{\n    const d=await api(\"/keys\");\n    $(\"keylist\").innerHTML=d.keys.map(k=>`<div class=\"item\"><div><b>${esc(k.name)}</b><small>${new Date(k.createdAt).toLocaleDateString()}</small></div><button class=\"d\" onclick=\"delKey('${k.id}')\">Delete</button></div>`).join(\"\")||'<p class=\"un\">Admin key မရှိသေးပါ</p>';\n  }catch(e){toast(e.message)}\n}\nasync function newKey(){try{const r=await api(\"/keys\",\"POST\",{name:$(\"kn\").value||\"admin\"});showKey(r.key);$(\"kn\").value=\"\";loadKeys()}catch(e){toast(e.message)}}\nasync function delKey(id){if(!confirm(\"Key ဖျက်မလား?\"))return;try{await api(\"/keys?id=\"+id,\"DELETE\");loadKeys()}catch(e){toast(e.message)}}\n\ntry{const s=JSON.parse(sessionStorage.getItem(\"mt\")||\"null\");if(s){base=s.base;tok=s.tok;api(\"/auth\").then(a=>{role=a.role;start()}).catch(()=>{})}}catch(e){}\n</script>\n</body>\n</html>\n";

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

async function handle(req, env) {
    const url = new URL(req.url);
    const path = url.pathname;
    if (req.method === "OPTIONS") return new Response(null, { headers: CORS });

    // ---- Admin Panel UI ----
    if ((path === "/" || path === "/admin") && req.method === "GET") {
      return new Response(ADMIN_HTML, {
        headers: { "Content-Type": "text/html;charset=utf-8", "Cache-Control": "no-cache" },
      });
    }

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

    // ---- Admin: full config (VIP ပါ) ----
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
}

export default {
  async fetch(req, env) {
    try {
      return await handle(req, env);
    } catch (e) {
      return json({ error: String((e && e.message) || e) }, 500);
    }
  },
};
