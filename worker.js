// TURBO TUNNEL – Cloudflare Worker (public JSON + admin panel)
//   GET  /servers.json       -> public, APK က ဒီ URL ကို ဖတ်ပါတယ်
//   GET  /                   -> admin panel (HTML)
//   POST /api/login          -> { password } => { token }
//   GET  /api/config         -> admin (Bearer token)
//   PUT  /api/config         -> admin (Bearer token), JSON ကို KV ထဲသိမ်း
const KEY = "servers_json";
const TOKEN_TTL_MS = 12 * 3600 * 1000;

const enc = new TextEncoder();
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

async function hmac(secret, data) {
  const k = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64u(await crypto.subtle.sign("HMAC", k, enc.encode(data)));
}
async function makeToken(env) {
  const exp = String(Date.now() + TOKEN_TTL_MS);
  return `${exp}.${await hmac(env.ADMIN_PASSWORD, exp)}`;
}
async function checkToken(env, req) {
  const t = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const [exp, sig] = t.split(".");
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  return timingEq(sig, await hmac(env.ADMIN_PASSWORD, exp));
}
// Static key used by the Android app's built-in admin (Bearer <ADMIN_KEY>); falls back to ADMIN_PASSWORD
async function checkAdminKey(env, req) {
  const key = env.ADMIN_KEY || env.ADMIN_PASSWORD;
  const t = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!key || !t) return false;
  return timingEq(await hmac("key", t), await hmac("key", key));
}
function timingEq(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Authorization, Content-Type", "Access-Control-Allow-Methods": "GET, PUT, POST, OPTIONS" };
const json = (obj, status = 200, extra = {}) =>
  new Response(typeof obj === "string" ? obj : JSON.stringify(obj), {
    status, headers: { "Content-Type": "application/json; charset=utf-8", ...CORS, ...extra },
  });

const DEFAULT_CONFIG = { announcement: "", notice: "", updatedAt: "", servers: [] };

function validate(cfg) {
  if (!cfg || typeof cfg !== "object" || Array.isArray(cfg)) return "Root must be a JSON object";
  if (!Array.isArray(cfg.servers)) return "'servers' array is required";
  const ids = new Set();
  for (const [i, s] of cfg.servers.entries()) {
    if (!s || typeof s !== "object") return `servers[${i}] must be an object`;
    if (!s.id || !s.name) return `servers[${i}] needs id and name`;
    if (ids.has(s.id)) return `Duplicate id: ${s.id}`;
    ids.add(s.id);
    if (!s.host && !s.rawConfigUri) return `servers[${i}] needs host or rawConfigUri`;
  }
  return null;
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });

    // ---- Public JSON for the Android app
    if (url.pathname === "/servers.json" && req.method === "GET") {
      const raw = (await env.CONFIG.get(KEY)) || JSON.stringify(DEFAULT_CONFIG);
      return json(raw, 200, { "Cache-Control": "no-store" });
    }

    // ---- Admin API
    if (url.pathname === "/api/login" && req.method === "POST") {
      if (!env.ADMIN_PASSWORD) return json({ error: "ADMIN_PASSWORD secret not set" }, 500);
      const body = await req.json().catch(() => ({}));
      const ok = typeof body.password === "string" && timingEq(await hmac("login", body.password), await hmac("login", env.ADMIN_PASSWORD));
      if (!ok) return json({ error: "Wrong password" }, 401);
      return json({ token: await makeToken(env) });
    }
    // /api/config = web admin panel (login token), /api/servers = Android app admin (ADMIN_KEY)
    if (url.pathname === "/api/config" || url.pathname === "/api/servers") {
      const fromApp = url.pathname === "/api/servers";
      const tokOk = env.ADMIN_PASSWORD ? await checkToken(env, req) : false;
      if (!(tokOk || (await checkAdminKey(env, req)))) return json({ error: "Unauthorized" }, 401);
      if (req.method === "GET") {
        return json((await env.CONFIG.get(KEY)) || JSON.stringify(DEFAULT_CONFIG));
      }
      if (req.method === "PUT") {
        let cfg;
        try { cfg = await req.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
        if (cfg && Array.isArray(cfg.servers)) {
          cfg.servers = cfg.servers.map((s, i) => (s && typeof s === "object" && !s.id) ? { ...s, id: "srv-" + Date.now().toString(36) + i } : s);
        }
        const err = validate(cfg);
        if (err) return json({ error: err }, 400);
        // premium/free lists are always rebuilt from servers so a deleted server can never linger in them
        cfg.premium_servers = cfg.servers.filter((s) => s.isVip);
        cfg.free_servers = cfg.servers.filter((s) => !s.isVip);
        if (fromApp) {
          // the app only knows part of the dnstt block; keep what the web panel saved (server, username, password...)
          const prev = JSON.parse((await env.CONFIG.get(KEY)) || "null") || {};
          if (prev.dnstt && typeof prev.dnstt === "object") cfg.dnstt = { ...prev.dnstt, ...(cfg.dnstt || {}) };
        }
        cfg.updatedAt = new Date().toISOString();
        if (cfg.announcement && !cfg.notice) cfg.notice = cfg.announcement;
        await env.CONFIG.put(KEY, JSON.stringify(cfg, null, 2));
        return json({ ok: true, updatedAt: cfg.updatedAt, count: cfg.servers.length });
      }
    }

    // ---- Admin panel UI
    if (url.pathname === "/" || url.pathname === "/admin") {
      return new Response(ADMIN_HTML, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
    }
    return new Response("Not found", { status: 404 });
  },
};

const ADMIN_HTML = `<!doctype html>
<html lang="my"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>TURBO TUNNEL Admin</title>
<style>
:root{--bg:#0b1210;--card:#12201b;--bd:#1f3a30;--tx:#e6f4ee;--mu:#8fb3a3;--ac:#2ee89a;--er:#ff5c5c}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--tx);font:14px system-ui,sans-serif;padding:12px;max-width:900px;margin:auto}
h1{font-size:18px;color:var(--ac)}.card{background:var(--card);border:1px solid var(--bd);border-radius:12px;padding:12px;margin:10px 0}
input,select,textarea{width:100%;background:#0b1210;color:var(--tx);border:1px solid var(--bd);border-radius:8px;padding:8px;font:inherit}
textarea{font-family:monospace;min-height:260px}label{display:block;color:var(--mu);font-size:12px;margin:8px 0 3px}
button{background:var(--ac);color:#04140b;border:0;border-radius:8px;padding:9px 14px;font-weight:700;cursor:pointer}
button.s{background:transparent;color:var(--ac);border:1px solid var(--ac)}button.d{background:var(--er);color:#fff}
.row{display:flex;gap:8px;flex-wrap:wrap}.row>*{flex:1;min-width:140px}.srv{display:flex;justify-content:space-between;gap:8px;align-items:center;border-top:1px solid var(--bd);padding:8px 0}
.sec{margin:12px 0 2px;color:var(--ac)}.tag{font-size:11px;padding:2px 6px;border-radius:6px;background:var(--bd);color:var(--mu)}#msg{margin:8px 0;min-height:18px}.ok{color:var(--ac)}.bad{color:var(--er)}.hide{display:none}
</style></head><body>
<h1>⚡ TURBO TUNNEL – Admin Panel</h1>
<div id="login" class="card"><label>Admin Password</label><input id="pw" type="password" autocomplete="current-password">
<p><button onclick="login()">Login</button></p></div>
<div id="app" class="hide">
<div class="card"><label>Announcement (APK မှာပြမယ့် စာ)</label><input id="ann">
<label>Public JSON URL (APK ထဲထည့်ရမယ့် link)</label><input id="pub" readonly onclick="this.select()"></div>
<div class="card"><b>DNS / DNSTT / SSH (APK Admin Panel အစား)</b>
<div class="row"><div><label>Resolver Source</label><select id="d_resolverSource"><option>AUTO_USER</option><option>CUSTOM</option></select></div>
<div><label>DNS Resolver Mode</label><select id="d_mode"><option>UDP</option><option>DOH</option><option>DOT</option><option>CUSTOM</option></select></div></div>
<label>DNS Resolver Address (ဥပမာ 1.1.1.1:53)</label><input id="d_resolver">
<label>DNSTT Nameserver</label><input id="d_nameserver">
<label>DNSTT Public Key</label><input id="d_pubkey">
<div class="row"><div><label>DNS / SSH Server</label><input id="d_server"></div><div><label>Port</label><input id="d_port" type="number" value="22"></div></div>
<div class="row"><div><label>DNS Username</label><input id="d_username"></div><div><label>DNS Password</label><input id="d_password" type="text"></div></div></div>
<div class="card"><b>Servers</b> <span id="cnt" class="tag"></span><div id="list"></div>
<p class="row"><button onclick="add('ssh')">+ SSH/DNS</button><button onclick="add('vless')">+ VLESS</button><button onclick="add('vmess')">+ VMESS</button><button class="s" onclick="toggleRaw()">Raw JSON</button></p></div>
<div id="form" class="card hide"></div>
<div id="raw" class="card hide"><textarea id="rawta"></textarea><p><button class="s" onclick="applyRaw()">Apply JSON</button></p></div>
<div id="msg"></div>
<p class="row"><button onclick="save()">💾 Save &amp; Publish to APK</button><button class="s" onclick="logout()">Logout</button></p>
</div>
<script>
let cfg={servers:[]},tok=localStorage.getItem("tt_tok")||"";
const $=id=>document.getElementById(id);
const say=(t,bad)=>{$("msg").className=bad?"bad":"ok";$("msg").textContent=t};
const esc=s=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
async function api(path,opt={}){const r=await fetch(path,{...opt,headers:{"Content-Type":"application/json",Authorization:"Bearer "+tok,...(opt.headers||{})}});
 const d=await r.json().catch(()=>({}));if(r.status===401&&path!=="/api/login"){tok="";localStorage.removeItem("tt_tok");$("app").classList.add("hide");$("login").classList.remove("hide");throw new Error("Session ကုန်သွားပါပြီ - ပြန် Login ဝင်ပြီး ထပ်လုပ်ပါ")}
 if(!r.ok)throw new Error(d.error||r.status);return d}
async function login(){try{const d=await api("/api/login",{method:"POST",body:JSON.stringify({password:$("pw").value})});tok=d.token;localStorage.setItem("tt_tok",tok);await load()}catch(e){say(e.message,1)}}
function logout(){localStorage.removeItem("tt_tok");location.reload()}
async function load(){try{cfg=await api("/api/config");$("login").classList.add("hide");$("app").classList.remove("hide");
 $("ann").value=cfg.announcement||cfg.notice||"";$("pub").value=location.origin+"/servers.json";loadDns();render()}catch(e){tok="";localStorage.removeItem("tt_tok")}}
const DK=["resolverSource","mode","resolver","nameserver","pubkey","server","port","username","password"];
function loadDns(){const d=cfg.dnstt||{};DK.forEach(k=>{const e=$("d_"+k);if(e&&d[k]!==undefined&&d[k]!==null)e.value=d[k]})}
function readDns(){const d={};DK.forEach(k=>{const v=$("d_"+k).value;d[k]=k==="port"?(+v||22):v.trim()});d.dnsServerPort=d.port;return d}
let curIdx=-1,curKind="ssh",pendingDel=-1;
const KINDS={ssh:"SSH + DNS",vless:"VLESS",vmess:"VMESS"};
const kindOf=s=>{const p=String(s.protocol||"").toUpperCase();return p==="VLESS"?"vless":p==="VMESS"?"vmess":"ssh"};
const flagOf=cc=>{cc=String(cc||"").toUpperCase();return cc.length===2?String.fromCodePoint(...cc.split("").map(c=>127397+c.charCodeAt(0))):""};
function parseSsh(u){try{if(!u||u.indexOf("ssh://")!==0)return{};let r=u.slice(6);const h=r.indexOf("#");if(h>=0)r=r.slice(0,h);const at=r.lastIndexOf("@");if(at<0)return{};const cred=r.slice(0,at),c=cred.indexOf(":");if(c<0)return{user:decodeURIComponent(cred),pass:""};return{user:decodeURIComponent(cred.slice(0,c)),pass:decodeURIComponent(cred.slice(c+1))}}catch(e){return{}}}
function hostPort(hp){const c=hp.lastIndexOf(":");const host=(c>=0?hp.slice(0,c):hp).split("[").join("").split("]").join("");return{host,port:c>=0?(+hp.slice(c+1)||443):443}}
function parseKey(k,kind){k=k.trim();
 if(kind==="vless"){if(k.indexOf("vless://")!==0)throw new Error("VLESS key ကို vless:// နဲ့စရပါမယ်");
  let r=k.slice(8),name="";const h=r.indexOf("#");if(h>=0){try{name=decodeURIComponent(r.slice(h+1))}catch(e){name=r.slice(h+1)}r=r.slice(0,h)}
  const q=r.indexOf("?");if(q>=0)r=r.slice(0,q);const at=r.lastIndexOf("@");if(at<0)throw new Error("VLESS key ပုံစံမမှန်ပါ");
  const hp=hostPort(r.slice(at+1));return{host:hp.host,port:hp.port,name}}
 if(kind==="vmess"){if(k.indexOf("vmess://")!==0)throw new Error("VMESS key ကို vmess:// နဲ့စရပါမယ်");
  let b=k.slice(8).trim().split("-").join("+").split("_").join("/");while(b.length%4)b+="=";
  let t=atob(b);try{t=decodeURIComponent(escape(t))}catch(e){}
  const j=JSON.parse(t);return{host:String(j.add||""),port:+j.port||443,name:String(j.ps||"")}}
 return{}}
function render(){$("cnt").textContent=cfg.servers.length;let h="";
 ["ssh","vless","vmess"].forEach(k=>{
  const items=cfg.servers.map((s,i)=>[s,i]).filter(x=>kindOf(x[0])===k);
  h+='<div class="sec"><b>'+KINDS[k]+'</b> <span class="tag">'+items.length+'</span></div>';
  h+=items.map(x=>{const s=x[0],i=x[1];return '<div class="srv"><div><b>'+esc(s.flagEmoji)+' '+esc(s.name)+'</b> <span class="tag">'+(s.isVip?"VIP":"FREE")+'</span><br><small>'+esc(s.host)+':'+esc(s.port)+'</small></div><div class="row" style="flex:0"><button class="s" data-a="edit" data-i="'+i+'">Edit</button><button class="d" data-a="del" data-i="'+i+'">'+(pendingDel===i?"Sure?":"Del")+'</button></div></div>'}).join("")||'<small style="color:var(--mu)">-</small>'});
 $("list").innerHTML=h;$("rawta").value=JSON.stringify(cfg,null,2)}
$("list").onclick=e=>{const b=e.target.closest("button");if(!b)return;const i=+b.dataset.i;
 if(b.dataset.a==="edit"){pendingDel=-1;edit(i)}
 else if(b.dataset.a==="del"){if(pendingDel===i){const gone=cfg.servers[i];cfg.servers.splice(i,1);pendingDel=-1;render();say("Deleting "+gone.name+" ...");
   save().then(ok=>{if(ok)say("✅ Deleted & published: "+gone.name);else{cfg.servers.splice(i,0,gone);render()}})}
  else{pendingDel=i;render();setTimeout(()=>{if(pendingDel===i){pendingDel=-1;render()}},4000)}}};
function add(kind){pendingDel=-1;edit(-1,kind)}
function edit(i,kind){curIdx=i;const s=i<0?{name:"",countryCode:"SG",flagEmoji:"\ud83c\uddf8\ud83c\uddec",protocol:kind==="ssh"?"SSH_UDP":(kind||"ssh").toUpperCase(),host:"",port:22,isVip:false,vipExpiresAtEpochMs:null,rawConfigUri:"",tunnelVariant:"STANDARD"}:cfg.servers[i];
 curKind=i<0?kind:kindOf(s);
 const f=(k,l,t,v)=>'<label>'+l+'</label><input id="f_'+k+'" type="'+(t||"text")+'" value="'+esc(v!==undefined?v:s[k])+'">';
 const sel=(k,l,o)=>'<label>'+l+'</label><select id="f_'+k+'">'+o.map(x=>'<option'+(s[k]===x?" selected":"")+'>'+x+'</option>').join("")+'</select>';
 let body='<b>'+(i<0?"Add ":"Edit ")+KINDS[curKind]+'</b>'+f("name","Name");
 if(curKind==="ssh"){const p=parseSsh(s.rawConfigUri);
  body+='<div class="row"><div>'+f("host","Host / IP")+'</div><div>'+f("port","Port","number")+'</div></div>'
  +'<div class="row"><div>'+f("username","Username","text",p.user||"")+'</div><div>'+f("password","Password","text",p.pass||"")+'</div></div>'
  +'<div class="row"><div>'+sel("protocol","Protocol",["SSH_UDP","DNSTT"])+'</div><div>'+sel("tunnelVariant","Tunnel variant",["STANDARD","STARLINK_NEW","STARLINK_OLD"])+'</div></div>'}
 else{body+='<label>'+KINDS[curKind]+' key ('+curKind+'://...)</label><input id="f_rawConfigUri" value="'+esc(s.rawConfigUri)+'" placeholder="'+curKind+'://">'}
 body+='<div class="row"><div><label>Country code</label><input id="f_countryCode" value="'+esc(s.countryCode)+'" oninput="$(\\'f_flagEmoji\\').value=flagOf(this.value)||$(\\'f_flagEmoji\\').value"></div><div>'+f("flagEmoji","Flag emoji")+'</div></div>'
 +'<div class="row"><div><label>VIP</label><select id="f_isVip"><option value="false"'+(s.isVip?"":" selected")+'>Free</option><option value="true"'+(s.isVip?" selected":"")+'>VIP</option></select></div><div>'+f("vipExpiresAtEpochMs","VIP expiry (epoch ms, blank = none)","number",s.vipExpiresAtEpochMs==null?"":s.vipExpiresAtEpochMs)+'</div></div>'
 +'<div id="fmsg" class="bad"></div><p><button onclick="commit()">OK</button> <button class="s" onclick="$(\\'form\\').classList.add(\\'hide\\')">Cancel</button></p>';
 $("form").innerHTML=body;$("form").classList.remove("hide");$("form").scrollIntoView()}
function commit(){try{const g=k=>$("f_"+k).value.trim();const old=curIdx<0?{}:cfg.servers[curIdx];
 let name=g("name"),host,port,raw,protocol,tv=old.tunnelVariant||"STANDARD";
 if(curKind==="ssh"){host=g("host");port=+g("port")||22;if(!host)throw new Error("Host ထည့်ပါ");
  const u=g("username"),p=g("password");protocol=g("protocol");tv=g("tunnelVariant");
  raw=u?"ssh://"+encodeURIComponent(u)+":"+encodeURIComponent(p)+"@"+host+":"+port+"#"+encodeURIComponent(name):""}
 else{raw=g("rawConfigUri");if(!raw)throw new Error("Key ထည့်ပါ");let p;try{p=parseKey(raw,curKind)}catch(e){throw new Error(e.message.indexOf("key")>=0?e.message:"Key ဖတ်မရပါ: "+e.message)}
  host=p.host;port=p.port;if(!host)throw new Error("Key ထဲမှာ host မတွေ့ပါ");if(!name)name=p.name;protocol=curKind.toUpperCase()}
 if(!name)throw new Error("Name ထည့်ပါ");
 const cc=g("countryCode").toUpperCase();
 const s={...old,id:old.id||"srv-"+Date.now().toString(36),name,host,port,countryCode:cc,flagEmoji:g("flagEmoji")||flagOf(cc),protocol,tunnelVariant:tv,rawConfigUri:raw,isVip:g("isVip")==="true",vipExpiresAtEpochMs:g("vipExpiresAtEpochMs")?+g("vipExpiresAtEpochMs"):null,pingMs:old.pingMs||48,isProtected:old.isProtected??true,isCustom:false};
 if(curIdx<0)cfg.servers.push(s);else cfg.servers[curIdx]=s;$("form").classList.add("hide");render();say("OK - Save & Publish နှိပ်ပါ")}
 catch(e){$("fmsg").textContent=e.message}}
function toggleRaw(){$("raw").classList.toggle("hide")}
function applyRaw(){try{cfg=JSON.parse($("rawta").value);$("ann").value=cfg.announcement||"";loadDns();render();say("Applied (မသိမ်းရသေးပါ – Save နှိပ်ပါ)")}catch(e){say("Invalid JSON: "+e.message,1)}}
async function save(){try{cfg.announcement=$("ann").value;cfg.notice=cfg.announcement;cfg.dnstt=readDns();
 cfg.premium_servers=cfg.servers.filter(s=>s.isVip);cfg.free_servers=cfg.servers.filter(s=>!s.isVip);
 const d=await api("/api/config",{method:"PUT",body:JSON.stringify(cfg)});say("✅ Published "+d.count+" servers ("+d.updatedAt+")");return true}catch(e){say(e.message,1);return false}}
if(tok)load();
</script></body></html>`;
