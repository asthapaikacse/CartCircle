const $ = (s) => document.querySelector(s),
  root = $("#root"),
  dlg = $("dialog");
let S,
  M,
  G,
  O,
  gid = localStorage.gid || "",
  oid = "",
  invite = new URLSearchParams(location.search).get("invite")?.match(/^[0-9a-f-]{36}$/i)?.[0] || null,
  page = invite ? "Circles" : "Home",
  busy = false,
  generation = 0,
  background = null,
  timer,
  auth = {},
  room = "",
  msgs = [],
  reply = "",
  offset = 0,
  filter = "", discovery = "manual";
const esc = (v) =>
    String(v ?? "").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";"),
  ic = (n) => (n ? `<i data-lucide="${n}"></i>` : ""),
  brand = `<div class="brand">${ic("shopping-basket")}GateBasket</div>`;
const art = `<svg class="art" viewBox="0 0 350 260" aria-hidden="true"><circle cx="178" cy="137" r="114" fill="#28594a"/><path d="M50 75h24m-12-12v24m221 74h28m-14-14v28M248 24v20m-10-10h20" stroke="#e5f69c" stroke-width="5" stroke-linecap="round"/><g transform="rotate(-8 175 135)"><rect x="87" y="58" width="53" height="115" rx="24" fill="#ffbd63" transform="rotate(-18 114 115)"/><path stroke="#ce7839" stroke-linecap="round" stroke-width="7" d="M84 78l24 6M92 101l24 6"/><path fill="#c7ecf0" d="M142 74l14-20h40l17 20v92h-71z"/><path fill="#76b6ce" d="M142 76h71v21h-71zM156 45h40v12h-40z"/><g fill="#99d169"><ellipse cx="227" cy="98" rx="21" ry="53" transform="rotate(20 227 98)"/><ellipse cx="251" cy="110" rx="21" ry="44" transform="rotate(42 251 110)"/></g><circle cx="193" cy="131" r="34" fill="#ff6f49"/><path d="M73 129h214l-19 82q-2 12-18 12H110q-15 0-18-12z" fill="#d8f593"/><path stroke="#96c458" stroke-width="12" stroke-linecap="round" d="M122 161l6 36m29-36 2 36m34-36-2 36m34-36-6 36"/><rect x="62" y="123" rx="11" width="234" height="23" fill="#ebffbb"/></g></svg>`;
const btn = (t, a, i = "", c = "alt", v = "") =>
  `<button type="button" class="${c}" data-a="${a}" data-v="${esc(v)}">${ic(i)}${esc(t)}</button>`;
const field = (k, t, v = "", type = "text", req = true, extra = "") =>
  `<label>${esc(t)}<input name="${k}" type="${type}" value="${esc(v)}" ${req ? "required" : ""} ${extra}></label>`;
const select = (k, t, opts, v) =>
  `<label>${t}<select name="${k}">${opts.map((x) => `<option ${String(v) === String(x) ? "selected" : ""}>${esc(x)}</option>`).join("")}</select></label>`;
const form = (a, html, label = "Save", v = "") =>
  `<form data-action="${a}" data-v="${esc(v)}">${html}<div class="error"></div><button>${esc(label)}</button></form>`;
const card = (html) => `<section class="card">${html}</section>`,
  row = (...h) => `<div class="row">${h.join("")}</div>`,
  actions = (...h) => `<div class="actions">${h.join("")}</div>`,
  empty = (t) => `<div class="empty"><span>${ic("shopping-basket")}</span>${esc(t)}</div>`,
  badge = (t, g = false) =>
    `<span class="badge ${g ? "gold" : ""}">${esc(t)}</span>`;
function icons() {
  lucide.createIcons();
}
function modal(title, html) {
  dlg.innerHTML =
    row(`<h2>${esc(title)}</h2>`, btn("Close", "dismiss", "x", "plain")) +
    '<div class="pad"></div>' +
    html;
  dlg.showModal();dlg.scrollTop=0;
  icons();
}
function toast(t) {
  clearTimeout(timer);
  let el = dlg.open ? dlg.querySelector(".error") : $("#toast");
  if (!el) el = $("#toast");
  el.textContent = t;
  timer = setTimeout(() => (el.textContent = ""), 4800);
}
async function api(action, data = {}, signal) {
  let r = await fetch("/api/cart", {
    signal: signal || AbortSignal.timeout(25000),
    method: "POST",
    headers: { "Content-Type": "application/json", "X-CartCircle": "1" },
    body: JSON.stringify({
      gid,
      oid,
      action,
      key: crypto.randomUUID(),
      rev: O?.rev,
      accountId: M?.id,
      invite, discovery, query:filter,
      ...data,
    }),
  });
  let x;
  try { x=await r.json(); } catch { throw Error("No confirmation received. Refresh before trying again."); }
  if (!r.ok) {
    if(typeof x.legalRevision==="string" && /^[a-zA-Z0-9.-]+$/.test(x.legalRevision)){
      window.ccRevision=x.legalRevision;
      if(["login","googleStart","verify"].includes(action) && r.status===400){
        auth={};
        login();
        const note=document.createElement("p");
        note.setAttribute("role","alert");
        note.textContent="The sign-in form has been refreshed. Review the current terms and privacy notice, then tick both boxes to continue.";
        root.querySelector("form")?.before(note);
      }
    }
    if (r.status === 401 && action !== "verify" && !signal?.aborted) {
      M=G=O=undefined; oid=room=reply="";msgs=[];
      S = null;
      dlg.close();
      login();
    }
    throw Object.assign(Error(x.error),{status:r.status});
  }
  return x;
}
const now = () => Date.now() + offset,
  time = (n) =>
    new Date(Number(n)).toLocaleString([], {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",hour12:true,
    }),
  date = (n) =>
    new Date(n - new Date().getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);
const moneyFormats=new Map();
const cur = () => O?.currency || G?.currency || "INR",
  unit = (c = cur()) => {
    if(!moneyFormats.has(c))moneyFormats.set(c,new Intl.NumberFormat("en-IN",{style:"currency",currency:c,minimumFractionDigits:0}));
    return 10**moneyFormats.get(c).resolvedOptions().maximumFractionDigits;
  };
function money(n,c=cur()){const scale=unit(c);return moneyFormats.get(c).format(n/scale)}
const cash = (k, t, v = "", r = true) =>
  field(
    k,
    t + " (" + cur() + ")",
    v,
    "number",
    r,
    'min="0" step="' + 1 / unit() + '"',
  );
const radios = () =>
  select(
    "radius",
    "Maximum distance in metres",
    [100, 300, 500, 900],
    M.radius || 300,
  );
function agreementFields(){
 return `<label class="choice"><input type="checkbox" name="terms" required value="${window.ccRevision}"><span>I am at least 18 and agree to the <a href="/terms.html?v=${encodeURIComponent(window.ccRevision)}" target="_blank" rel="noopener">Terms of use</a>.</span></label>
 <label class="choice"><input type="checkbox" name="privacy" required value="${window.ccRevision}"><span>I have read the <a href="/privacy.html?v=${encodeURIComponent(window.ccRevision)}" target="_blank" rel="noopener">Privacy policy</a> and agree to the use of my account and activity data to sign me in, coordinate orders and keep the service secure. Location and push alerts are optional.</span></label>`;
}
function login(pin) {
  const {google,otp,testSender,home}=window.ccAuth;
  if (google && home && location.origin !== home) {
    const target = new URL(home);
    if (invite) target.searchParams.set("invite", invite);
    root.innerHTML = `<div class="login"><div>${brand}<h1>Small orders.<br><em>Shared deliveries.</em></h1>${art}</div>${card(`<h2>Sign in to GateBasket</h2><p>This link opened a different address. Continue on GateBasket to sign in with Google.</p><a href="${esc(target.href)}" style="display:block;padding:16px;background:#105d49;color:white;text-align:center;border-radius:12px;font-weight:700">Open GateBasket</a>`)}</div>`;
    icons();
    return;
  }
  const emailForm=form("login",field("name","Display name","","text",true,'maxlength="35"')+field("email","Email address","","email")+agreementFields(),"Send sign-in code");
  const email=otp ? (testSender ? "<p>Email codes are limited to the operator during testing.</p>" : "")+emailForm : "";
  const options=(google ? '<p>Use a verified Gmail account. Your Google name becomes your display name on first sign-in.</p>'+form("googleStart",agreementFields(),"Continue with Google") : "")+
    (google && otp ? '<details class="pad"><summary>Sign in with an email code</summary>'+email+'</details>' : email);
  const content=pin!==undefined ? `<h2>Check your email</h2><p>Enter the code for ${esc(auth.email)}.</p>${pin?badge("Local demo code: "+pin):""}${form("verify",field("pin","Six-digit code","","text",true,'autocomplete="one-time-code" inputmode="numeric" maxlength="6" pattern="[0-9]{6}"'),"Sign in")}${btn("Change email","restart")}` :
    `<div class="tag" style="color:#175">Neighbourhood shopping</div><h2>Join your GateBasket circle</h2>${options || "Sign-in is temporarily unavailable."}`;
  root.innerHTML=`<div class="login"><div>${brand}<h1>Small orders.<br><em>Shared deliveries.</em></h1><p>Need just one thing? Join a nearby basket, split the bill and meet at your gate.</p>${art}</div>${card(content)}</div>`;
  icons();
}
// Wall-clock choices are presented in device time. Only absolute times go to the API.
const minutes=60000;
function dayKey(n){
 const d=new Date(n);
 return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
}
function when(n){
 const d=new Date(n),next=new Date(now());next.setDate(next.getDate()+1);
 return (dayKey(n)===dayKey(now())?"Today":dayKey(n)===dayKey(next)?"Tomorrow":d.toLocaleDateString("en-GB",{day:"numeric",month:"short"}))+" · "+d.toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit",hour12:true});
}
function countdown(n){
 const diff=Math.ceil((n-now())/minutes);
 return diff<=0?"Estimate passed · check with the organiser":diff>=60?Math.floor(diff/60)+" hr "+diff%60+" min left":diff+" min left";
}
function clockFields(k,label,n,quick=false){
 const d=new Date(n),parts=[d.getHours()%12||12,d.getMinutes(),d.getHours()>=12?"PM":"AM"];
 const choose=(type,values,i)=>'<select aria-label="'+label+' '+type+'" name="'+k+type+'">'+values.map(x=>'<option value="'+x+'" '+(x===parts[i]?'selected':'')+'>'+String(x).padStart(2,"0")+'</option>').join("")+'</select>';
 return '<fieldset class="clock"><legend>'+esc(label)+'</legend>'+
 (quick?'<div class="presets">'+[15,30,45,60].map(v=>'<button type="button" data-after="'+v+'">'+(v===60?'1 hour':v+' min')+'</button>').join("")+'</div>':'')+
 '<div><input type="date" aria-label="'+label+' date" required min="'+dayKey(now())+'" max="'+dayKey(now()+(quick?7:k==="until"?1:2)*86400000)+'" name="'+k+'Date" value="'+dayKey(n)+'">'+
 choose("Hour",Array.from({length:12},(_,i)=>i+1),0)+'<b>:</b>'+choose("Minute",Array.from({length:60},(_,i)=>i),1)+choose("Period",["AM","PM"],2)+'</div></fieldset>';
}
function readClocks(data){
 for(const k of ["etaAt","start","end","until","availableFrom","availableTo"]){
  if(!(k+"Date" in data))continue;
  const hour=Number(data[k+"Hour"])%12+(data[k+"Period"]==="PM"?12:0);
  const d=new Date(data[k+"Date"]+"T"+String(hour).padStart(2,"0")+":"+String(data[k+"Minute"]).padStart(2,"0"));
  if(!Number.isFinite(+d)||d.getHours()!==hour||+d<=now())throw Error("Choose a future date and time in your device’s time zone.");
  if(k==="etaAt" && +d>now()+7*86400000)throw Error("Choose an arrival within seven days.");
  data[k]=+d;
  for(const suffix of ["Date","Hour","Minute","Period"])delete data[k+suffix];
 }
}
const stageNames={Open:"Taking items",Locked:"Cart locked",Collecting:"Review & pay",Placing:"At checkout",Placed:"Order confirmed",Pickup:"Ready for pickup",Cancelled:"Cancelled",Closed:"Completed"};
function trust(o){
 return o.hosted?'<span class="proven">'+ic("circle-check")+' '+o.hosted+' completed as organiser</span>':'';
}
function slotLabel(o){
 if(!o.start||!o.end)return o.slot||"Check with organiser";
 const end=dayKey(o.start)===dayKey(o.end)?new Date(o.end).toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit"}):when(o.end);
 return when(o.start)+" – "+end;
}
function etaLabel(o){return o.etaAt?when(o.etaAt):o.eta||"Waiting for an update"}
function progress(o){
 if(o.status==="Cancelled"||o.excluded)return "";
 const steps=["Open","Locked","Collecting","Placing","Placed","Pickup","Closed"],i=steps.indexOf(o.status);
 return '<ol class="journey">'+[["Cart",0],["Review",2],["Checkout",3],["Ordered",4],["Pickup",5],["Done",6]].map(([s,v])=>'<li class="'+(v<=i?"reached":"")+'"><span></span>'+s+'</li>').join("")+'</ol>';
}
function tracker(o,p,h){
 const arriving=o.status==="Placed",pickup=o.status==="Pickup";
 const amount=h?"Your item cost":p.issue?"Under review":p.refunding||p.paid>p.due?"Refund due":p.sent?"Awaiting confirmation":p.paid===p.due?"Settled":"Outstanding";
 const value=h?p.due:Math.abs(p.due-p.paid);
 return '<section class="tracker"><div class="row"><div class="tag">'+esc(o.store)+'</div>'+badge(stageNames[o.status]||o.status)+'</div>'+
 '<h1>'+(arriving?esc(etaLabel(o)):pickup?(h?'Hand out at ':'Collect at ')+esc(o.pickup):esc(stageNames[o.status]||o.status))+'</h1>'+
 (arriving?'<p>Estimated arrival'+(o.etaAt?' · <span data-count="'+o.etaAt+'">'+countdown(o.etaAt)+'</span>':'')+'</p>':'')+
 progress(o)+'<div class="facts"><div>'+ic("map-pin")+' Pickup<strong>'+esc(o.pickup)+'</strong><small>'+esc(o.access)+'</small></div>'+
 '<div>'+ic("user-round")+' Organiser<strong>'+esc(o.hostName)+'</strong>'+trust(o)+'</div>'+
 '<div>'+ic("clock")+' '+(o.status==="Open"?"Order by":"Pickup window")+'<strong>'+esc(o.status==="Open"?when(o.until):slotLabel(o))+'</strong></div>'+
 (o.version?'<div>'+ic("wallet")+' '+amount+'<strong>'+money(value)+'</strong>'+(!h?'<small>Your share · '+money(p.due)+'</small>':'')+'</div>':'')+'</div>'+
 actions(btn("View items","jumpItems","list","alt"),btn("Order chat","chat","messages-square","alt"),
 o.status==="Open" && G?.policy!=="Hidden"?btn("Share order","shareOrder","share-2","alt"):"",
 !h&&!p.collected&&(arriving||pickup)?btn("I’m coming","coming","footprints","")+btn("Running late","late","clock","alt"):"")+
 (!h&&p.signal&&!p.collected?'<p>'+esc(signalText(p))+'</p>':'')+
 (o.reference?'<details class="receipt"><summary>Order details</summary><p>Store reference · '+esc(o.reference)+'</p><p>'+esc(o.receipt||"")+'</p><p>Updated time · '+esc(etaLabel(o))+'</p>'+(p.slotOk?badge("Time confirmed"):btn("Confirm time","confirmTime"))+'</details>':'')+'</section>';
}
function signalText(p){return p.signal==="coming"?"On the way":p.lateReply==="accept"?"10 extra minutes agreed":p.lateReply==="decline"?"Extra time unavailable · check order chat":"Requested 10 extra minutes"}
function signalRow(h,i,m){
 if(!h||!m.signal||m.collected||m.removed)return "";
 return '<p>'+esc(signalText(m))+'</p>'+(m.signal==="late"&&!m.lateReply?actions(btn("Allow 10 min","allowLate","","",i),btn("Decline","denyLate","","alt",i)):"");
}
function profileSummary(){
 const n=(S.stats||[]).reduce((a,x)=>a+x.orders,0);
 return '<section class="profile-summary"><div class="row"><h2>'+esc(M.name)+'</h2>'+badge(n+' completed')+'</div>'+
 ((S.stats||[]).map(s=>'<div class="row"><span>Final shares <b>'+money(Number(s.spent),s.currency)+'</b></span><span>'+(Number(s.saved)<0?"Estimated extra cost":"Estimated savings")+' <b>'+(s.compared?money(Math.abs(Number(s.saved)),s.currency):"—")+'</b> · '+s.compared+' compared</span></div>').join(""))+
 '<small>Use Compare solo price during payment review. Estimates compare your saved solo total with your final share on completed orders.</small></section>';
}
const templates=["Milk","Snacks","Groceries","Essentials"];
function shortcuts(){
 return '<div class="presets">'+templates.map(s=>'<button type="button" data-template="'+s+'">'+s+'</button>').join("")+'</div>';
}
function shareBox(text){
 modal("Share with friends",'<p>Review the message before sharing.</p><textarea rows="4" readonly id="share-text">'+esc(text)+'</textarea>'+
 actions(btn("Copy message","copyShare","copy"),'<a class="share-link" target="_blank" rel="noopener noreferrer" href="https://wa.me/?text='+encodeURIComponent(text)+'">WhatsApp ↗</a>')+'<div class="error"></div>');
}
function notice(s){
 const group=/refund|payment|transfer|credit|paid|dispute/i.test(s)?"Payments":/pickup|collect|arriv|late|on the way/i.test(s)?"Pickup":/message/i.test(s)?"Chat":"Orders";
 return badge(group)+" "+esc(s);
}

function applySelection(){
  if(!S.circles.some(g=>g.id===gid && g.member))gid=S.circles.find(g=>g.member)?.id || "";
  G=S.circles.find(g=>g.id===gid);
  O=S.orders.find(o=>o.id===oid);
  if(oid && !O?.joined){O=undefined;}
  if(oid && !O){oid=room="";page="Orders"}
  if(O?.excluded){room=reply="";msgs=[];}
  if(room && !oid && (!G?.allowed || G.id!==room)){room="";page="Home"}
}
function editing(){
  return dlg.open || !!document.querySelector("#gate-help[open],#root details[open]") || !!document.querySelector("input:focus,textarea:focus,select:focus,button:active") ||
    !!document.querySelector('#root [name="body"]')?.value || !!reply ||
    (page==="Circles" && ($('[name="query"]')?.value??filter)!==filter);
}
let chatCursor="", checkOffset=0;
function resetThread(){
  msgs=[];chatCursor="";checkOffset=0;reply="";
}
function mergeMessages(previous,incoming,removed=[]){
  const gone=new Set(removed.map(String));
  const map=new Map();
  for(const m of [...previous,...incoming]){
    const id=String(m.id);
    if(!gone.has(id))map.set(id,{...m,id});
  }
  return [...map.values()].sort((a,b)=>a.id.length-b.id.length || (a.id<b.id?-1:a.id>b.id?1:0));
}
function messageQuery(){
  // Rotate through long histories to reconcile server-side deletions.
  if(checkOffset>=msgs.length)checkOffset=0;
  const loaded=msgs.slice(checkOffset,checkOffset+500).map(m=>String(m.id));
  checkOffset+=loaded.length;
  return {after:chatCursor || undefined,loaded};
}
function patchThread(batch,mode="poll"){
  const list=$(".chat");
  const first=!msgs.length;
  const bottom=list && list.scrollHeight-list.clientHeight-list.scrollTop<36;
  const anchor=list && [...list.children].find(el=>el.getBoundingClientRect().bottom>list.getBoundingClientRect().top);
  const y=anchor?.getBoundingClientRect().top;
  const oldTop=list?.scrollTop||0;
  msgs=mergeMessages(msgs,batch.messages,batch.removed);
  if(mode==="poll" && batch.messages.length)chatCursor=String(batch.messages.at(-1).id);
  if(!list)return;
  const live=new Set(msgs.map(m=>m.id));
  const nodes=new Map();
  for(const child of [...list.children]){
    if(!live.has(child.dataset.mid))child.remove();
    else nodes.set(child.dataset.mid,child);
  }
  let next=null;
  for(let i=msgs.length-1;i>=0;i--){
    const m=msgs[i];
    let node=nodes.get(m.id);
    if(!node){
      const shell=document.createElement("template");
      shell.innerHTML=bubble(m);
      node=shell.content.firstElementChild;
      list.insertBefore(node,next);
    }
    next=node;
  }
  if(first || mode==="sent" || (mode!=="earlier" && bottom))list.scrollTop=list.scrollHeight;
  else if(anchor?.isConnected)list.scrollTop=oldTop+anchor.getBoundingClientRect().top-y;
}
async function refresh(quiet=false,signal){
  const ticket=generation,requested=room;
  const [data,batch]=await Promise.all([
    api("state",page==="Payments"?{payments:true,historyPage,light:true}:page==="Account"?{orderFilter,orderPage,profileStats:true}:{light:true},signal), requested ? api("messages",messageQuery(),signal).catch(e=>{
      if([403,404].includes(e.status))return {denied:e.message};
      throw e;
    }):null
  ]);
  if(ticket!==generation || requested!==room || (quiet && (busy || document.hidden)))return;
  if(M && M.id!==data.me.id){location.replace("/");return;}
  if(batch?.denied){
    resetThread();room="";page=oid?"Orders":"Home";quiet=false;
    toast(batch.denied);
  }
  if(quiet && !room && editing())return;
  if(S && data.me.id===M?.id && page!=="Account"){
    for(const key of ["stats","completedOrders","cases","reviews","completedMore"])data[key]=S[key];
  }
  S=data;M=S.me;offset=S.server-Date.now();
  applySelection();
  if(room && batch && room===requested){
    patchThread(batch);
    if(quiet && $(".chat"))return;
  }
  render();
}
// Background reads never hold the submit lock. Only the latest view can update the screen.
function syncView(){
  if(background || !S)return;
  const controller=new AbortController();
  background=controller;
  const timeout=setTimeout(()=>controller.abort(),15000);
  refresh(true,controller.signal).catch(e=>{
    if(e.name!=="AbortError" && S && !dlg.open)toast(e.message);
  }).finally(()=>{
    clearTimeout(timeout);
    if(background===controller)background=null;
  });
}
function showView(){
  applySelection();
  resetThread();
  render();
  window.scrollTo(0,0);
  syncView();
}
function canChat(g){
  return !g.anchored || (g.chatAllowed && M.exp>now());
}
const check = () =>
  btn(discovery==="gps" && M.exp > now() ? M.radius + " m" : "Location (optional)", "location", "map-pin");
function render() {
  let nav = ["Home", "Circles", "Orders", "Chat", "Account"]
    .map((p, i) =>
      btn(
        p,
        "nav",
        ["house", "users", "shopping-bag", "messages-square", "circle-user"][i],
        (p === page || (p==="Orders" && page==="Payments")) ? "alt" : "plain",
        p,
      ),
    )
    .join("");
  root.innerHTML = `<header><div class="bar">${brand}<nav>${nav}</nav><div class="actions">${check()}${btn(String(S.alerts.filter((x) => !x.seen).length || ""), "alerts", "bell", "plain")}</div></div></header><main>${M.pendingPayout && page!=="Account"?card("A receiving ID change needs your review. "+btn("Review UPI change","nav","","","Account")):""}${room ? chat() : O ? detail() : page === "Home" ? home() : page === "Circles" ? circles() : page === "Orders" ? orders() : page==="Payments" ? requestView() : account()}</main>`;
  icons();
  if ($(".chat")) $(".chat").scrollTop = $(".chat").scrollHeight;
}
function home() {
  let active = G?.allowed;
  const pinned=S.circles.filter(g=>g.member&&M.favourites?.includes(g.id));
  const current=S.orders.find(o=>o.joined&&!o.excluded&&["Pickup","Placed","Collecting","Placing"].includes(o.status));
  return `<div class="welcome"><div><small>${new Date(now()).getHours()<12?"Good morning":new Date(now()).getHours()<18?"Good afternoon":"Good evening"}, ${esc(M.name.split(" ")[0])}</small><h2>${active?esc(G.name):"Your neighbourhood"}</h2></div>${btn(active?"Switch circle":"Find circles","nav","map-pin","alt","Circles")}</div>
 ${pinned.length?'<div class="pins">'+pinned.map(g=>btn(g.name,"choose","star",g.id===gid?"":"alt",g.id)).join("")+'</div>':""}
 ${current?'<div class="pulse">'+row('<div><b>'+esc(current.store)+' · '+stageNames[current.status]+'</b><br><small>'+esc(current.status==="Placed"?etaLabel(current):reminder(current)||current.slot)+'</small></div>',btn("Track order","view","arrow-right","",current.id))+'</div>':""}
 <section class="hero"><div><div class="tag">${active ? "Shared pickup · "+esc(G.pickup) : "Shop close to home"}</div><h1>${active ? "What’s on your list?" : "Find your first circle"}</h1><p>${active ? "Build a basket with neighbours or ask for just one item." : "Find people in your hostel or neighbourhood and share a delivery. No GPS required."}</p>${active ? actions(btn("Start order", "newOrder", "plus", "lime"), btn("Request item", "request", "clipboard-list")) : actions(btn("Use GPS", "location", "locate-fixed", "lime"), btn("Browse circles", "nav", "users", "alt", "Circles"))}</div>${art}</section>
 <div class="split"><div>${row("<h2>Open baskets</h2>", btn("Refresh", "refresh", "refresh-cw", "plain"))}<br>${
   S.orders
     .filter(
       (o) =>
         o.status === "Open" && o.gid === gid && o.until > now(),
     )
     .map(orderCard)
     .join("") || empty("No open baskets here. Locked and placed orders are in Orders for participants.")
 }</div><div id="circle-requests"><h2>Item requests</h2>${card(G?.requests?.length ? '<p class="audience">'+ic("users")+' Only members of '+esc(G.name)+' can see these requests.</p>'+G.requests.map(r=>requestRow(r)).join("") : "<h3>Need just one thing?</h3><p class='sub'>Choose a shortcut. We’ll let you know when a matching basket opens.</p>"+(active?templates.map(x=>btn(x,"quickRequest","","alt",x)).join(" "):btn("Find a circle","nav","users","alt","Circles")))}</div></div>`;
}
function matchesRequest(r,o){
 return o.gid===G.id && o.status==="Open" && o.until>now() && !o.excluded &&
   o.store.toLowerCase()===r.store.toLowerCase() && (!r.start||!o.start||(r.start<o.end&&r.end>o.start));
}
function requestRow(r,only=null){
 const own=r.uid===M.id, matches=S.orders.filter(o=>(!only||o.id===only)&&matchesRequest(r,o));
 const offers=r.offers||[];
 const mine=matches.filter(o=>o.host===M.id && (o.people?.[r.uid]||o.count<o.limit) && o.items<100);
 const match=matches[0];
 const proposals=matches.map(o=>{
   const x=offers.find(x=>x.oid===o.id);
   if(!x)return "";
   return '<div class="basket-offer"><b>'+esc(own?o.hostName+" offered to add this":"Offer sent to "+r.name)+' · '+money(x.total)+'</b>'+
    '<small>'+esc(slotLabel(o))+' · Respond by '+esc(when(Math.min(o.until,r.until)))+'</small>'+
    (x.note?'<p>'+esc(x.note)+'</p>':"")+
    (own?'<p>Accept to add this request as one line in the basket. You’ll review the final bill separately.</p>'+
     actions(btn(o.joined?"Accept & add item":"Accept & join","acceptItem","check","",x.id),btn("Decline","declineItem","","alt",x.id)):"<small>Waiting for their reply</small>")+'</div>';
 }).join("");
 const controls=!own && mine.length ? mine.filter(o=>!offers.some(x=>x.oid===o.id)).map(o=>
   btn("Offer to add"+(mine.length>1?" · "+when(o.until):""),"offerItem","plus","",r.id+"|"+o.id)).join("") :
   own && proposals?"":match?btn(match.joined?"View basket":"Review & join",match.joined?"view":"joinReview","arrow-right","",match.id):"";
 return '<div class="entry request-row">'+row("<b>"+esc(r.label)+"</b>",badge(own?"Your request":"Requested"))+
 '<p>'+esc(own?"You":r.name)+' · '+esc(r.store)+' · up to '+money(r.max)+'</p>'+
 '<small>Pickup · '+esc(slotLabel(r))+'</small><small>Request expires · '+esc(when(r.until))+'</small>'+proposals+
 (!proposals?'<p class="sub">'+(own?"You can join and add it yourself, or accept an organiser’s offer here.":mine.length?"Send an estimate and a private message. The item is added when they accept.":"Start a matching basket to offer this item.")+'</p>':"")+
 actions(controls,!mine.length&&(!own||!match)?btn(own?"Start your own basket":"Start matching cart","fromRequest","plus","alt",r.id):"",own||G.owner?btn("Remove","removeRequest","","plain",r.id):"")+'</div>';
}
function reminder(o){
 const host=o.host===M.id;
 if(o.status==="Placing" && o.placeBy<=now())return host?"Checkout overdue. Check the store first. Record the purchase or confirm you did not order.":"Checkout overdue. Ask the organiser before paying again.";
 if(o.status==="Cancelled")return "Cancellation pending. Check refunds and disputes before closing.";
 if(o.needsSettlement)return "Check the transfer, refund or dispute before continuing.";
 if(o.status==="Collecting" && o.deadline<=now())return host?(o.ready?"Payment window ended. Review and claim checkout.":"Payment window ended. Update the quote or review unpaid buyers."):"Payment window ended. Check your balance with the organiser.";
 if(o.status==="Locked")return host?"Prepare a quote or cancel the cart.":"Waiting for the organiser’s quote. Review your items or withdraw.";
 if(o.status==="Pickup")return host?(Object.values(o.people).every(p=>p.removed||p.collected)?"Everyone has collected. Select Close & settle to finish.":"Check collection codes, then close and settle the order."):"Check your collection code and pickup time.";
 if(o.status==="Placed" && o.end && o.end<now())return host?"Pickup overdue. Update the ETA or mark the order arrived.":"Pickup overdue. Check with the organiser.";
 return "";
}
function orderCard(o) {
  if(o.joined && !o.excluded && o.status!=="Open"){
    const hint=reminder(o);
    return card(row("<h3>"+esc(o.store)+"</h3>",badge(stageNames[o.status]||o.status,!!hint))+
      "<small>"+esc(o.hostName)+" · "+esc(slotLabel(o))+"</small>"+
      progress(o)+(o.status==="Placed"?"<h3>"+esc(etaLabel(o))+"</h3>"+(o.etaAt?'<small data-count="'+o.etaAt+'">'+countdown(o.etaAt)+'</small>':""):"")+
      (hint?"<p>"+esc(hint)+"</p>":"")+actions(btn(hint?"Review order":"View order","view","arrow-right","",o.id)));
  }
  if(o.excluded)return card(row("<h3>"+esc(o.store)+" · Excluded</h3>",btn("Review balance","view","arrow-right","",o.id)));
  let c = o.currency || G?.currency || "INR";
  return card(
    row(
      `<h3>${ic("shopping-basket")} ${esc(o.store)}</h3>`,
      badge(o.status, o.status !== "Open"),
    ) +
      `${trust(o)}<small>By ${esc(o.hostName)} · ${o.count}/${o.limit} people · ${esc(slotLabel(o))}</small><div class="track"><i style="width:${Math.min(100, (100 * o.total) / (o.target || 1))}%"></i></div>${row(`<b>${money(o.total, c)} of ${money(o.target, c)}</b>`, badge(o.total >= o.target ? "Target reached" : money(o.target - o.total, c) + " to go", o.total < o.target))}${row(`<small>Cutoff · ${time(o.until)}</small>`, btn(o.joined ? "View order" : "Review & join", o.joined ? "view" : "joinReview", "arrow-right", "", o.id))}`,
  );
}
function ledgerRows(o){
  const host=o.host===M.id;
  return Object.entries(o.people).filter(([i])=>i!==o.host && (host || i===M.id)).map(([,p])=>p);
}
function paymentDashboard(orders,detail=false){
 if(!detail){
   const incoming=orders.filter(o=>o.host===M.id),outgoing=orders.filter(o=>o.host!==M.id);
   return paymentDashboard(incoming,true)+paymentDashboard(outgoing,true);
 }
 const sums=new Map();
 for(const o of orders){
  if(!o.joined || (!o.version && !o.excluded))continue;
  const currency=o.currency||"INR";
  for(const p of ledgerRows(o)){
   const s=sums.get(currency)||[0,0,0,0,0,0];
   const refunds=(p.payments||[]).reduce((a,e)=>a+(e.kind==="Refund confirmed"?e.amount:0),0);
   s[0]+=p.paid+refunds;
   if(p.issue)s[2]+=Math.max(p.due,p.paid);
   else if(p.sent || p.attempt)s[4]+=p.sent||p.attempt.amount;
   else s[1]+=Math.max(0,p.due-p.paid);
   s[3]+=refunds;s[5]+=Math.max(0,p.paid-p.due);
   sums.set(currency,s);
  }
 }
 if(!sums.size)return "";
 const host=orders[0].host===M.id;
 const labels=host?["Received","To collect","Disputed","Refunded","In progress","Refund owed"]:["Paid","You owe","Disputed","Refunded","In progress","Refund expected"];
 return card('<h2>'+(host?"Buyer payments":"Your payments")+'</h2><p class="sub">'+(host?"Only other buyers are included.":"Only your own transfers are included.")+'</p>'+
 [...sums].map(([currency,values])=>'<div class="paystats">'+values.map((n,i)=>'<div><small>'+labels[i]+'</small><b>'+money(n,currency)+'</b></div>').join("")+'</div>').join("")+
 '<small>Confirmed transfers are shown before refunds. Disputes can overlap with other totals.</small>');
}
function paymentLog(o){
 const entries=ledgerRows(o).flatMap(p=>(p.payments||[]).map(e=>({...e,name:p.name}))).reverse().sort((a,b)=>b.at-a.at);
 if(!entries.length)return "";
 return card('<details class="ledger"><summary>Transaction history ('+entries.length+')</summary>'+entries.map(e=>
 '<div class="entry">'+row('<b>'+esc(e.kind)+'</b>',money(e.amount,o.currency))+
 '<small>'+esc(e.name)+' · '+time(e.at)+' · v'+e.version+(e.reference?' · Ref '+esc(e.reference):'')+'</small></div>').join("")+'</details>');
}
function upiQrPayload(o,t){
 const data={pa:o.upi,pn:o.pay,am:(t.amount/100).toFixed(2),cu:"INR",tn:"GateBasket "+t.id.slice(0,12),tr:t.id};
 return "upi://pay?"+Object.entries(data).map(([k,v])=>k+"="+encodeURIComponent(v)).join("&");
}
function qrEligible(o,p){
 return o.status==="Collecting" && o.currency==="INR" && !!o.upi && o.host!==M.id &&
  !p.removed && !p.issue && !p.refunding && !p.sent && p.due>p.paid && now()<o.deadline;
}
function approvalButtons(o,p){
 if(o.host===M.id)return p.approved?badge("Bill approved"):btn("Approve final bill","approve","","");
 if(p.approved || (o.host!==M.id && p.due>p.paid && now()>=o.deadline))return "";
 if(!qrEligible(o,p))return btn("Approve "+money(p.due),"approve","","");
 return btn("Approve & show QR · "+money(p.due-p.paid),"approve","","","qr")+
   btn("Approve only","approve");
}
function referenceField(){
 return field("reference","12-digit bank reference","","text",true,'inputmode="numeric" autocomplete="off" maxlength="12" minlength="12" pattern="[0-9]{12}"')+
 "<p>Report only a successful transfer. Never enter a PIN, OTP, card number or bank password.</p>";
}
function payeeNote(r){
 if(!r.upi)return "";
 const warning=r.payoutVersion===1?"":r.payoutVersion>1?"Receiving details changed. Confirm the new ID directly with the recipient. ":"Older receiving ID. Confirm it directly with the recipient. ";
 return "<p><strong>"+warning+"Before entering your PIN in your UPI app, check that the name matches "+esc(r.pay||r.receiverName)+".</strong> Stop if it differs. GateBasket cannot verify the bank name.</p>";
}
function checkNewID(r){
 return r.payoutVersion===1 || confirm("New or previously unverified payment details. Have you independently confirmed "+r.upi+" for "+(r.pay||r.receiverName)+"?");
}
function showPayment(o){
 const p=o.people[M.id],t=p?.attempt;
 if(!t || !qrEligible(o,p) || t.version!==o.version || t.amount!==p.due-p.paid)
   return toast("Payment unavailable. Refresh and check your balance.");

 modal("Pay "+money(t.amount,"INR"),
  payeeNote(o)+'<b>'+esc(o.pay)+'</b><p>'+esc(o.upi)+'</p>'+
  row("Your items",money(p.base))+row("Shared fees",money(p.fee))+
  row("Discount","−"+money(p.discount))+(p.paid?row("Already paid","−"+money(p.paid)):"")+
  row("<b>Pay now</b>","<b>"+money(t.amount)+"</b>")+
  '<canvas class="payqr" aria-label="UPI payment QR code"></canvas>'+
  actions(btn("Copy UPI ID","copyUPI"))+
  '<p class="sub">Scan this QR from another device, or copy the UPI ID and enter the exact amount manually. Use only one method. Enter a PIN only in your own UPI app. Close this window to report the result.</p><div class="error"></div>');
 const canvas=dlg.querySelector("canvas");
 const expire=()=>{if(!dlg.open || !canvas.isConnected)return;
  if(now()>=o.deadline){dlg.close();toast("Window closed. Check your bank before reporting the result.");return;}
  setTimeout(expire,Math.min(1000,o.deadline-now()));
 };
 expire();
 drawQR(canvas,upiQrPayload(o,t));
}
function drawQR(canvas,uri){
 try{
  const grid=window.cartQR(uri);
  canvas.width=canvas.height=(grid.length+8)*8;
  const ctx=canvas.getContext("2d");
  ctx.fillStyle="white";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle="black";
  grid.forEach((r,y)=>r.forEach((on,x)=>{if(on)ctx.fillRect((x+4)*8,(y+4)*8,8,8)}));
 }catch{canvas.hidden=true;toast("QR unavailable. Use the UPI ID.");}
}
function paymentActions(o,p){
 if(o.host===M.id || p.removed || p.sent || p.due<=p.paid || !p.approved || p.refunding)return "";
 if(p.attempt)return '<div class="paywarning"><b>Transfer in progress · '+money(p.attempt.amount)+'</b><p>Check your bank first. If pending, wait. Do not send again.</p>'+
 actions(qrEligible(o,p)?btn("View same QR","resumeQR"):"",btn("Report successful transfer","sent"),btn("No debit · reset","resetTransfer","","warn"))+'</div>';
 if(p.issue)return '<p>Resolve your dispute before paying.</p>';
 if(o.upi && now()>=o.deadline)return '<p>Payment window closed. Ask for an updated quote.</p>';
 return o.upi?actions(btn("Pay "+money(p.due-p.paid)+" via UPI","startTransfer","","")):
 actions(btn("I sent "+money(p.due-p.paid),"sent"));
}

let historyPage=0,peerFilter="All";
function requestView(){
 const data=S.payments;
 const head=row(actions(btn("Orders","nav","arrow-left","plain","Orders"),"<h1>Payments</h1>"),actions(btn("Refresh","refresh","refresh-cw"),btn("Request money","peerNew","plus","")));
 if(!data)return head+empty("Loading requests…");
 const {active,past,more}=data;
 const sum=(predicate)=>money(active.filter(predicate).reduce((n,r)=>n+r.amount,0),"INR");
 const owes=r=>r.payer===M.id;
 const due=r=>r.status==="Accepted";
 const pending=r=>r.status==="Requested";
 const review=r=>!due(r)&&!pending(r);
 const groups={"All":()=>true,"You owe":owes,"Owed to you":r=>!owes(r),"To review":r=>pending(r)||review(r),"History":()=>false};
 const tile=(name,total,sub)=>'<div><small>'+name+'</small><strong>'+total+'</strong><small>'+sub+'</small></div>';
 const summary='<div class="balance-strip">'+tile("You owe",sum(r=>due(r)&&owes(r)),"Ready to pay")+tile("Owed to you",sum(r=>due(r)&&!owes(r)),"Accepted requests")+tile("In progress",sum(review),"Awaiting a bank check")+'</div>';
 const history=peerFilter==="History";
 const rows=history?past:active.filter(groups[peerFilter]);
 return head+'<p>Private requests between circle members. Shared cart payments stay in Orders.</p>'+summary+
 '<p class="sub">Only accepted requests count towards balances. Transfers are confirmed manually.</p>'+
 actions(...Object.keys(groups).map(k=>btn(k,"peerFilter","",peerFilter===k?"":"alt",k)))+
 '<div class="pad">'+(rows.map(requestCard).join("")||empty(history?"No past requests yet.":"No matching requests."))+'</div>'+
 (history?actions(historyPage?btn("Newer","peerPage","","alt",historyPage-1):"",more?btn("Older","peerPage","","alt",historyPage+1):""):"");
}
function requestCard(r){
 const payer=r.payer===M.id;
 const action=(label,step,style="alt")=>btn(label,"peerStep","",style,r.id+":"+step);
 const primary=(label,step)=>action(label,step,"");
 let buttons="",note="";
 switch(r.status){
 case "Requested":
  buttons=payer?primary("Accept","accept")+action("Decline","decline"):action("Edit request","edit")+action("Cancel request","cancel");
  note=payer?"Accept only if you recognise this expense. No money moves on acceptance.":"Waiting for the other member to accept.";break;
 case "Accepted":
  buttons=payer?primary("Payment options","begin"):action("Cancel request","cancel");
  note=payer?"Verify the recipient in your UPI app.":"Waiting for payment.";break;
 case "In progress":
  buttons=payer?primary("Enter bank reference","submit")+action("View same QR","qr")+action("No debit","reset"):"";
  note="If the transfer is pending, wait. Do not pay twice.";break;
 case "Checking":
  buttons=payer?"":primary("Received","received")+action("Not found","missing");
  note=payer?"Waiting for the receiver to check their bank.":"Match the credit, amount and reference in your bank statement.";break;
 case "Not found":
  buttons=payer?action("Correct reference","submit")+action("Failed or reversed","reversed"):primary("Received","received");
  note="Credit not found. Check the bank reference together. Do not send again.";break;
 case "Reversal reported":
  buttons=payer?"":primary("Received","received")+action("Confirm no credit","reopen");
  note="The payer reported a failed or reversed payment. Both parties must check before retrying.";break;
 }
 if(now()-r.lastReminder>=86400000 && ((!payer && ["Requested","Accepted"].includes(r.status))||(payer && r.status==="Checking")))buttons+=action("Remind","remind");
 const other=payer?r.receiverName:r.payerName;
 return card(row('<h2>'+esc(other)+'</h2>',badge(r.status,r.status!=="Received"))+
 '<small>'+esc(r.circle)+' · '+(payer?"To ":"From ")+esc(other)+' · '+time(r.events[0].at)+'</small>'+
 row('<b>'+esc(r.reason)+'</b>','<strong class="peer-money">'+money(r.amount,"INR")+'</strong>')+
 (payer && ['Accepted','In progress'].includes(r.status)?payeeNote(r):'')+
 (r.reference?'<p>Bank reference · <b>'+esc(r.reference)+'</b></p>':'')+
 (note?'<p class="sub">'+note+'</p>':'')+actions(buttons)+
 '<details class="entry"><summary>Activity · '+r.events.length+'</summary><small>Request '+esc(r.id)+'</small>'+
 r.events.slice().reverse().map(e=>'<p>'+esc(e.event)+(e.amount?' · '+money(e.amount,'INR')+' · '+esc(e.reason):'')+' · '+esc(e.by)+(e.reference?' · '+esc(e.reference):'')+'<br><small>'+esc(new Date(e.at).toLocaleString())+'</small></p>').join("")+'</details>');
}
function peerQR(r){
 modal("Pay "+money(r.amount,"INR"),payeeNote(r)+'<b>'+esc(r.receiverName)+'</b><p>'+esc(r.upi)+'</p><canvas class="payqr" aria-label="UPI payment QR"></canvas>'+
 actions(btn("Copy UPI ID","peerCopy","","",r.id))+
 '<p>Check the payee and amount in your payment app. Use either the QR or the ID once. Enter a PIN only in your UPI app.</p><p>After a successful transfer, close this window and enter the bank reference.</p><div class="error"></div>');
 drawQR(dlg.querySelector("canvas"),upiQrPayload({upi:r.upi,pay:r.receiverName},{amount:r.amount,id:r.attempt}));
}
async function peerAction(a,v,d){
 if(a==="peerOpen"){historyPage=0;peerFilter="All";return run("nav","Payments")}
 if(a==="peerFilter"){peerFilter=v;historyPage=0;if(v==="History")await refresh();else render();return;}
 if(a==="peerPage"){historyPage=Number(v);return refresh();}
 if(a==="peerNew"){
  if(!M.payout)return modal("Set up UPI","<p>Open Account → Receive money to save your UPI ID first.</p>");
  const opts=S.circles.filter(g=>g.member&&g.currency==="INR").flatMap(g=>Object.entries(g.members).filter(([i])=>i!==M.id&&!M.block?.includes(i)).map(([i,name])=>'<option value="'+esc(g.id+":"+i)+'">'+esc(g.name+" · "+name+" · "+i.slice(0,6))+'</option>'));
  if(!opts.length)return toast("Join an INR circle with another member first.");
  return modal("Request money",form("peerCreate",'<label>Who owes you?<select name="recipient" required><option value="">Choose a circle member</option>'+opts.join("")+'</select></label>'+
   field("rupees","Amount (₹)","","number",true,'min="0.01" max="1000000" step="0.01"')+
   field("reason","What was this for?","","text",true,'maxlength="140"')+
   "<p>Receive at "+esc(M.payout.upi)+"</p>"+
   '<p>This member will see your UPI ID. This is an in-app notice only. Leave out expenses already covered by a cart.</p>',"Send request"));
 }
 if(a==="peerCreate"){
  const [circle,who]=d.recipient.split(":");
  await api(a,{gid:circle,who,rupees:d.rupees,reason:d.reason});
  dlg.close();peerFilter="All";historyPage=0;await refresh();return toast("Request sent.");
 }
 const [key,step]=v.split(":");
 const r=S.payments.active.find(x=>x.id===key);
 if(!r)return toast("Refresh to check this request.");
 if(a==="peerCopy"){await navigator.clipboard.writeText(r.upi);return toast("UPI ID copied.");}
 if(step==="qr"){if(confirm("Only reopen if you have not paid and no transfer is pending."))peerQR(r);return;}
 if(step==="edit"&&!d)return modal("Edit request",form("peerStep",
  field("rupees","Amount (₹)",(r.amount/100).toFixed(2),"number",true,'min="0.01" step="0.01" max="1000000"')+
  field("reason","What was this for?",r.reason,"text",true,'maxlength="140"')+
  "<small>Your previous request stays in Activity. Leave out all financial credentials.</small>","Update request",v));
 if(step==="submit"&&!d)return modal("Bank reference",form("peerStep",'<p>'+esc(r.receiverName)+' · '+money(r.amount,"INR")+'</p>'+referenceField(),"Send for confirmation",v));
 const checks={accept:"Accept this amount and reason?",decline:"Decline this request?",cancel:"Cancel this request?",begin:"Open payment instructions? Check you have no pending or successful payment for this expense.",received:"Have you verified the matching credit in your bank statement? This closes the request.",missing:"Have you checked your bank and found no matching credit?",reset:"Has your bank confirmed there is no debit or pending payment?",reversed:"Has your bank confirmed failure or reversal with no pending debit?",reopen:"Have you confirmed the payment failed or reversed and there is no credit or pending transfer? This allows a new attempt."};
 if(checks[step]&&!confirm(checks[step]))return;
 if(step==="begin"&&!checkNewID(r))return;
 await api("peerUpdate",{rupees:d?.rupees,reason:d?.reason,payeeChecked:step==="begin",requestId:key,requestRev:r.rev,step,checked:!!checks[step],reference:d?.reference});
 dlg.close();historyPage=0;
 if(["decline","cancel","received"].includes(step))peerFilter="History";
 else if(peerFilter==="To review")peerFilter="All";
 await refresh();
 if(step==="begin"){
  const current=S.payments.active.find(x=>x.id===key);
  if(current?.status==="In progress")return peerQR(current);
 }
 toast(step==="remind"?"Reminder sent.":"Request updated.");
}

function orders() {
  return (
    row("<h1>My orders</h1>", actions(btn("Payments","peerOpen","wallet",""),btn("Refresh", "refresh", "refresh-cw"))) + paymentDashboard(S.orders.filter(o=>o.status!=="Closed")) +
    '<div class="grid pad">' +
    (S.orders
      .filter((o) => o.joined && o.status !== "Closed")
      .map(orderCard)
      .join("") || empty("No active orders. Find closed orders in Account.")) +
    "</div>"
  );
}
function circles() {
  return (
    row("<h1>Circles</h1>", btn("Create circle", "create", "plus", "")) +
    `<p>Find a circle without sharing GPS. Confirm the pickup point before joining.</p>${actions(btn("Manual search","manual","search",discovery==="manual"?"":"alt"),btn("Nearby GPS","location","locate-fixed",discovery==="gps"?"":"alt"),btn("My circles only","skipLocation","users",discovery==="skip"?"":"alt"))}${discovery==="manual"?form("searchCircles",field("query","Search by circle name or area",filter,"search",false,'maxlength="100"'),"Search"):""}<div class="grid pad">` +
    ([...S.circles].sort((a,b)=>Number(b.member&&M.favourites?.includes(b.id)||false)-Number(a.member&&M.favourites?.includes(a.id)||false))
      .map((g) =>
        card(
          row(
            "<h2>" + esc(g.name) + "</h2>",
            badge(g.member ? "Joined" : g.policy),
          ) +
            `<p>${esc(g.area)} · ${g.count} members · ${g.anchored ? "Chat needs check-in · " : ""}${g.band ? "GPS estimate within " + g.band + " m" : "Distance unverified"}</p><p>${esc(g.access)}</p><small>${esc(g.rules)} · ${esc(g.tz)} · ${g.currency}</small>` +
            actions(
              g.member
                ? btn("Open baskets", "choose", "arrow-right", "", g.id)+btn(M.favourites?.includes(g.id)?"Unpin":"Pin","favourite","star","alt",g.id)
                : g.pending
                  ? badge("Pending")
                  : btn("Join circle", "join", "plus", "", g.id),
              g.owner
                ? btn("Manage", "manage", "settings", "alt", g.id) +
                    btn("Leave", "leave", "", "warn", g.id)
                : g.member
                  ? btn("Leave", "leave", "", "warn", g.id)
                  : "",
            ),
        ),
      )
      .join("") || empty("No circles found. Search another area or create a circle.")) +
    "</div>"
  );
}
function manage(g) {
  modal(
    g.name,
    `<p>Zone check-in · ${badge(g.pin||"Unavailable (manual circle)")}<br><small>Share on site only. Code changes every five minutes.</small></p><small>Zone ID · ${g.id}</small>${actions(btn("New invite", "invite"), btn("Revoke", "revoke"))}${g.invite ? field("url", "24-hour invite link", location.origin + "/?invite=" + g.invite)+btn("Share invitation","shareInvite","share-2","alt",g.id) : ""}` +
      Object.entries(g.applications)
        .map(([i, n]) =>
          row(
            esc(n),
            actions(
              btn("Accept", "accept", "", "alt", i),
              btn("Decline", "decline", "", "warn", i),
            ),
          ),
        )
        .join("") +
      Object.entries(g.members || {})
        .filter(([i]) => i !== M.id)
        .map(([i, n]) =>
          row(
            esc(n),
            actions(
              btn("Transfer", "transfer", "", "alt", i),
              btn("Suspend", "suspend", "", "warn", i),
            ),
          ),
        )
        .join("") +
      Object.entries(g.banned)
        .map(([i, n]) => row(esc(n), btn("Restore", "restore", "", "alt", i)))
        .join(""),
  );
}
function basketRequests(o){
 if(o.host!==M.id || o.status!=="Open" || o.until<=now() || G?.id!==o.gid || o.items>=100)return "";
 const rows=G.requests?.filter(r=>r.uid!==M.id && matchesRequest(r,o) && (o.people[r.uid]||o.count<o.limit))||[];
 return rows.length?card("<h2>Matching requests</h2>"+rows.map(r=>requestRow(r,o.id)).join("")):"";
}
function detail() {
  let o = O,
    h = o.host === M.id,
    p = o.people[M.id],
    s = o.status,
    open = s === "Open",
    buy = s === "Collecting",
    locked = s === "Locked",
    pickup = s === "Pickup",
    placed = pickup || s === "Placed",
    a = (t, k, i = "", c = "alt", v = "") => btn(t, k, i, c, v);
  if(o.excluded)return row(a("Orders","nav","arrow-left","plain","Orders"),badge("Excluded"))+paymentDashboard([o],true)+paymentLog(o)+card(
    "<h2>"+esc(o.store)+"</h2><p>Your items were removed. Refund outstanding: "+money(p.paid)+"</p>"+
    actions(p.refunding?a("Confirm refund received","refundOk"):"",s!=="Closed"?(p.issue?a("Resolve my issue","resolve"):(!p.paid || p.reviewedVersion===(o.version||0))?"":a("Dispute","issue")):"",a("Contact reviewer","report","","alt",o.id)));
  let lines = o.lines
    .map(
      (l) =>
        `<div class="entry">${row("<b>" + esc(l.label) + " × " + l.qty + "</b>", money(l.total))}<small>${esc(o.people[l.uid].name)} · limit ${money(l.max)}${l.sub&&l.sub!=="None"?" · "+esc(l.sub):""} ${esc(l.link)}</small>${open && l.uid === M.id ? actions(a("Edit", "item", "pencil", "alt", l.id), a("Remove", "remove", "", "warn", l.id)) : ""}</div>`,
    )
    .join("");
  let next = h
    ? actions(
        open && o.lines.length ? a("Lock cart", "lock", "lock", "") : "",
        open ? a("Extend 10 min", "extend") : "",
        locked || buy ? a("Prepare quote", "quote", "calculator", "") : "",
        buy && o.ready ? a("Claim checkout", "claim", "shopping-cart", "") : "",
        s === "Placing"
          ? a("Record purchase", "placed", "receipt", "") + a("I did not place this order", "back")
          : "",
        s === "Placed" ? a("Mark arrived", "arrive", "package-check", "") : "",
        placed ? a("Change ETA", "reschedule") : "",
        pickup || s === "Cancelled" ? a("Close & settle", "close") : "",
        buy && ledgerRows(o).some(m=>!m.issue && !m.removed && !m.sent && !m.attempt && m.due>m.paid)
          ? a("Remind unpaid buyers", "remind")
          : "",
        open || locked || buy ? a("Cancel order", "cancel", "", "warn") : "",
      )
    : "";
  let pay = (
    i,
    m,
  ) => `<div class="entry">${row("<b>" + esc(m.name) + (i === M.id ? " (you)" : "") + "</b>", badge(m.removed ? "Excluded" : m.collected ? "Collected" : i===o.host?"Organiser":m.approved ? "Approved" : "Waiting", i!==o.host&&!m.approved))}
 ${o.version ? `<small>Items ${money(m.base||0)}${m.discount?" − "+money(m.discount)+" discount":""}${m.fee?" + "+money(m.fee)+" fees":""}</small>`+
 (i===o.host?'<p class="own-cost"><b>Your item cost · '+money(m.due)+'</b><small>No transfer needed. Your share is part of the store bill.</small></p>':
 row("<b>Share "+money(m.due)+"</b>",m.refunding?"Refund in progress":m.paid>m.due?"Refund due":m.issue?"Under review":m.sent||m.attempt?"In progress":m.due===m.paid?"Settled":(h?"To collect ":"You owe ")+money(m.due-m.paid))) : ""}
 ${m.issue ? '<p class="error">' + esc(m.issue) + "</p>" : ""}
 ${m.attempt ? "<p>Transfer in progress · "+money(m.attempt.amount)+"</p>" : ""}
 ${signalRow(h,i,m)}
 ${m.sent ? "Transfer sent · " + money(m.sent) + " · " + esc(m.reference) : ""}
 ${m.pending ? "Merchant refund pending · " + money(m.pending) : ""}
 ${m.refunding ? "Refund sent · " + money(m.refunding) : m.paid > m.due ? "Refund owed · " + money(m.paid - m.due) : ""}
 ${m.collector ? "Collector · " + esc(m.collector) : ""}
 ${actions(h && m.sent ? a("Confirm received", "received", "", "", i) + a("Not found", "rejectPayment", "", "warn", i) : "", h && i !== M.id && m.paid > m.due && !m.refunding ? a("Mark refund sent", "refund", "", "alt", i) : "", h && placed && !m.removed && (m.due||m.pending) ? (m.pending ? a("Credit received", "creditReceived", "", "alt", i) : a("Record store credit", "credit", "", "alt", i)) : "", h && pickup && !m.collected && !m.removed ? a("Check code", "collect", "", "", i) : "", h && i !== M.id && !m.removed && !m.sent && !m.attempt && !m.issue && (locked || buy) && (now()>=(o.deadline||o.until) && (!o.version || m.paid<m.due || (!m.approved && !m.paid))) ? a("Exclude", "exclude", "", "warn", i) : "")}</div>`;
  return (
    row(a("Orders", "nav", "arrow-left", "plain", "Orders")) + (reminder(o)?'<div class="order-hint">'+ic("info")+" "+esc(reminder(o))+"</div>":"") +
    tracker(o,p,h)+basketRequests(o)+'<div class="split"><div id="basket-items">'+
    card(
      row(
        "<h2>Shared cart</h2>",
        open && o.until > now()
          ? a("Add item", "item", "plus", "")
          : badge(o.items + (o.items===1?" item":" items")),
      ) +
        row(
          '<span class="amount">' + money(o.total) + "</span>",
          o.version ? "Final bill · "+money(o.bill) : "Target " + money(o.target),
        ) +
        (open||locked?`<div class="track"><i style="width:${Math.min(100,100*o.total/Math.max(1,o.target))}%"></i></div><small>${o.total<o.target?money(o.target-o.total)+" to reach the store target.":"Target reached. Check fees at the store."}</small>`:"<small>Item total before discounts and shared fees</small>")+
        (lines ||
          empty(
            h ? "Add an item or wait for members." : "Your items appear here.",
          )) +
        actions(
          open
            ? a(
                p.extend ? "Extension approved" : "Agree to extension",
                "extendVote",
              )
            : "",
          !h && !p.attempt && !p.sent && !p.paid && (open || locked || buy)
            ? a("Withdraw", "withdraw", "", "warn")
            : "",
        ) +
        next,
    ) +
    card(
      "<details><summary>Order activity</summary>" +
        o.history
          .slice()
          .reverse()
          .map(
            (e) =>
              `<div class="entry">${esc(e.name)} · ${esc(({newOrder:"Cart created",joinOrder:"Joined",quote:"Bill shared",approve:"Approved share",placed:"Purchase recorded",arrive:"Ready to collect",collect:"Collected",lock:"Items locked",confirmTime:"Time confirmed",reschedule:"Time updated"})[e.a]||e.a)} ${e.version ? " · v" + e.version + " · " + money(e.bill) : ""}<br><small>${time(e.at)} · ${e.state}</small></div>`,
          )
          .join("")+"</details>",
    ) +
    "</div><div>" +
    paymentDashboard([o],true)+paymentLog(o)+card(
      actions(
        
        a("Refresh", "refresh", "refresh-cw"),
      ) +
        (s === "Placing"
          ? "Place by " +
            time(o.placeBy) +
            (o.placeBy < now() ? " · Overdue. Report if unresolved." : "")
          : "") +
        (buy && !p.removed
          ? `${!h?payeeNote(o):""}<h3>Quote v${o.version} · ${money(o.bill)}</h3><p>${now()>=o.deadline?"Window closed":"Approve and pay by"} · ${time(o.deadline)}. ${h?"Your share is included in the store bill. No self-payment is needed.":"Direct transfer to "+esc(o.pay)+(o.upi?" · "+esc(o.upi):"")+". Verify the recipient independently."}</p>${actions(approvalButtons(o,p), a("Compare solo price", "compare"))}${paymentActions(o,p)}`
          : "") +
        (pickup && !p.collected && !p.removed
          ? `<p>Collection code · ${badge(p.code)}</p>${a("Nominate collector", "delegate")}`
          : "") +
        (p.refunding ? a("Confirm refund received", "refundOk") : "") +
        Object.entries(o.people)
          .filter(([i]) => h || i === M.id)
          .map(([i, m]) => pay(i, m))
          .join("") +
        actions(
          s !== "Closed"
            ? p.issue
              ? a("Resolve my issue", "resolve")
              : h || p.reviewedVersion===(o.version||0) ? "" : a("Dispute", "issue", "", "warn")
            : "",
          a("Contact reviewer", "report", "", "alt", o.id),
        ),
    ) +
    "</div></div>"
  );
}
function bubble(m){return `<div data-mid="${esc(m.id)}" class="bubble ${m.uid === M.id ? "mine" : ""}"><b>${esc(m.name)}</b> <small>${time(m.stamp)}</small><br><small>${esc(m.reply)}</small><p>${esc(m.body)}</p>${actions(btn("Reply", "reply", "", "plain", m.id), m.uid !== M.id ? btn("Block", "block", "", "plain", m.uid) + btn("Report", "report", "", "plain", room + "/" + m.id) : "", G?.owner && !O ? btn("Delete", "removePost", "", "warn", m.id) : "")}</div>`;}
function chat() {
  return (
    row(
      "<h1>" + esc(O?.store || G?.name || "Chat") + "</h1>",
      actions(
        btn("Back", "return"),
        btn(
          M.mute?.includes(room) ? "Unmute" : "Mute",
          "mute",
          "bell",
          "alt",
          room,
        ),
      ),
    ) +
    card(
      `<aside class="pickup-bot"><span class="bot-face">${ic("bot")}</span><div class="pickup-info">
        <b>GateBasket Bot</b>
        <div class="pickup-title">Pickup point is: <strong>${esc(O ? O.pickup : G?.pickup) || "Please confirm in chat"}</strong></div>
        <small>${O?.slot ? "Pickup window · "+esc(slotLabel(O)) : "Confirm the meeting point with your group."}</small>
        <div class="quick-help" aria-label="Ask privately">
          <button type="button" data-ask="Where is my order?">Order status</button>
          <button type="button" data-ask="When will my order arrive?">Arrival time</button>
          <button type="button" data-ask="Hi">Ask privately</button>
        </div>
      </div></aside>` +
      '<div class="thread-history">'+btn("Earlier messages","earlier","history","plain")+'</div>'+
      `<div class="chat" aria-label="Group messages">${msgs.map(bubble).join("")}</div>` +
      '<form data-action="send" class="thread-compose">'+
      '<small id="reply">'+esc(reply)+'</small>'+
      '<input name="body" aria-label="Message the group" placeholder="Message the group…" maxlength="700" autocomplete="off" required>'+
      '<button type="submit">Send</button><div class="error"></div>'+
      '<small>Use <b>/ask</b> for a private question, e.g. /ask where is my order?</small></form>',
    )
  );
}
function reviewQueue(){
  if(!S.reviews?.length)return "";
  return "<h2>Independent dispute review</h2>"+S.reviews.map((c,i)=>
    '<div class="entry"><b>'+esc(c.store)+' · '+esc(c.buyer)+'</b><br><small>Order '+esc(c.oid)+'</small><p>'+esc(c.issue)+'</p>'+
    btn("Review dispute","reviewDispute","","alt",String(i))+'</div>').join("");
}
let orderFilter="All",orderPage=0;
function completedHistory(){
  const history=S.completedOrders||[];
  const filter=S.orderFilter||"All",current=S.orderPage||0;
  const controls=actions(...["All","Completed","Cancelled","Expired","Excluded"].map(k=>btn(k,"historyFilter","",k===filter?"":"alt",k)));
  return card('<h2>Order history</h2>'+controls+
    (history.map(o=>'<details class="entry"><summary><b>'+esc(o.store)+'</b> · '+badge(o.outcome)+'<br><small>'+esc(new Date(o.closedAt).toLocaleString())+' · '+esc(o.role)+'</small></summary>'+
    (o.outcome==="Expired"?"<p>Cutoff passed. No payment due.</p>":'<p>Your final share: <b>'+money(o.due,o.currency)+'</b> · Confirmed transfers (net): '+money(o.paid,o.currency)+' · Refunded: '+money(o.refunded,o.currency)+'</p>')+
    (o.items.length?o.items.map(l=>row('<span>'+esc(l.label)+' × '+esc(l.qty)+'</span>',money(l.total,o.currency))).join(''):'<small>No retained personal items.</small>')+(o.outcome==="Completed"&&o.items.length&&S.circles?.some(g=>g.member&&g.id===o.gid)?btn("Repeat order","repeat","rotate-ccw","alt",o.id):"")+'</details>').join('')||empty('No orders in this view.'))+
    actions(current?btn("Newer","orderPage","","alt",current-1):"",S.completedMore?btn("Older","orderPage","","alt",current+1):""));
}
function payoutPanel(){
 const x=M.pendingPayout,p=M.payout;
 const current=p?"<p>Receiving as <b>"+esc(p.name)+"</b> · "+esc(p.upi)+"</p>":"<p>Save a receiving UPI ID for automatic QR codes and money requests.</p>";
 return "<h2>Receive money</h2>"+current+(x?
   "<p>Only confirm if you requested this change. Discard unfamiliar details.</p><b>"+esc(x.name)+" · "+esc(x.upi)+"</b>"+
   actions(x.expires>now()?btn("Confirm receiving ID","confirmPayout","",""):"Expired",btn("Discard","discardPayout")):
   '<details><summary>'+(p?"Change receiving ID":"Set up UPI")+'</summary>'+
   form("preparePayout",field("bankName","Your name as shown in the UPI app",p?.name||"","text",true,'maxlength="70"')+
   field("upi","Your receiving UPI ID",p?.upi||"","text",true,'maxlength="100" placeholder="name@bank"')+
   (p?"<p>Changing your details signs you out on all devices. Sign back in and confirm within 15 minutes.</p>":"<p>Buyers will see this name and UPI ID. Check both before saving.</p>"),p?"Sign in to change details":"Save UPI ID")+"</details>");
}
function supportPanel(){
 const mine=S.cases.filter(c=>c.uid===M.id);
 const inbox=S.admin?S.cases.filter(c=>c.uid!==M.id):[];
 function ticket(c){
   const own=c.uid===M.id;
   const category=["General query or doubt","Technical bug report"].includes(c.ref)?c.ref:"Support request";
   const title=own?category:(c.sender_name||"Name unavailable");
   return '<article class="ticket">'+row("<b>"+esc(title)+"</b>",badge(c.answer?"Answered":"Awaiting review",!c.answer))+
   '<small>'+(own?"":category+" · ")+esc(time(c.stamp))+'</small><p>'+esc(c.body)+'</p>'+
   (c.answer?'<div class="answer"><b>Response</b><p>'+esc(c.answer)+'</p></div>':"")+
   (!own&&!c.answer?actions(btn("Respond","answer","reply","alt",c.id)):own&&c.answer?actions(btn("Appeal","report","","alt",c.id)):"")+'</article>';
 }
 return reviewQueue()+row("<h2>My support requests</h2>",btn("New report","report","plus","alt","General"))+
 '<p class="sub">Questions and reports go to support. Circle members cannot see them.</p>'+
 (mine.map(ticket).join("")||'<small>No requests yet.</small>')+
 (S.admin?'<section class="review-inbox"><h2>Reviewer inbox</h2><small>Requests from other users</small>'+(inbox.map(ticket).join("")||'<p>No requests to review.</p>')+'</section>':"");
}
function account() {
  return (
    '<h1>Account</h1>'+profileSummary()+'<div class="grid">' +
    card(
      '<h2>Profile</h2><p class="sub">'+esc(M.email)+"</p>" +
        form(
          "profile",
          field("name", "Display name", M.name) +
            field("language", "Preferred language", M.language || "English") +
            field("area", "Area", M.area, "text", false),
        ) +
        "<br>" +
        payoutPanel()+'<details class="account-tools"><summary>Account settings</summary>'+actions(
          S.pushKey ? btn(M.push ? "Disable push" : "Enable push", "push") : "",
          btn("Clear check-in","clearLocation"),
          btn("Export data", "export"),
          btn("Sign out everywhere", "logout"),
          btn("Delete account", "deleteAccount", "", "warn"),
        ) +
        (M.block || [])
          .map((i) => btn("Unblock " + i.slice(0, 6), "block", "", "alt", i))
          .join("")+"</details>",
    ) +
    card(supportPanel()) +
    '</div><div class="pad" id="order-history">' + completedHistory() + "</div>"
  );
}
function fields(a, v, request=null) {
  let until=clockFields("until",a==="request"?"Request expires":"Order cutoff",Math.min(request?.until||Infinity,now()+30*minutes)),
    slot=clockFields("start","Pickup from",request?.start||now()+45*minutes)+clockFields("end","Pickup until",request?.end||now()+90*minutes),
    store = field("store", "Delivery app or store", v || "Blinkit"),
    l = O?.lines.find((l) => l.id === v);
  switch (a) {
    case "newOrder":
      return (
        store +
        cash("target", "Free delivery target", 200) +
        field("limit", "People including you", 8, "number",true,'min="2" max="30"') +
        until +
        slot +
        "<p>Pickup at " +
        esc(G.pickup) +
        ". Shared fees split equally between buyers.</p>"
      );
    case "request":
      return (
        '<p class="audience">Members of '+esc(G.name)+' will see your name, item, store, budget and times. Posting a request does not place an order.</p>'+shortcuts()+field("label", "Item, pack size and quantity","","text",true,'maxlength="120"') +
        store +
        cash("max", "Maximum total") +
        until +
        slot
      );
    case "create":
      return (
        field("name", "Circle name") +
        field("area", "Hostel, PG, campus or area (optional)", M.area,"text",false) +
        field("pickup", "Enter pickup point", "", "text", true, 'placeholder="Main gate, canteen or library steps" maxlength="150"') +
        "<p class='sub'>Pick a public place. Everyone in the circle will see this name in chat.</p>" +
        field("access", "Access details (optional)", "", "text", false, 'placeholder="East entrance, open until 9 pm" maxlength="160"') +
        (M.exp>now()?'<label class="choice"><input type="checkbox" name="anchor" value="yes"><span>Require a current GPS or zone check-in for chat and include in GPS discovery using my current check-in (only if I am at the pickup point).</span></label>':"<p class='sub'>GPS is optional. People can find this circle by name or invitation.</p>") +
        field(
          "rules",
          "Community rules",
          "Collect on time. Agree before substitutions.",
        ) +
        field("currency", "Currency code", "INR") +
        select("policy", "Membership", ["Open", "Approval", "Hidden"])
      );
    case "item":
      return (
        (l?"":shortcuts())+field("label", "Item and pack size", l?.label) +
        field("qty", "Quantity", l?.qty || 1, "number",true,'min="1" max="99"') +
        cash("total", "Line total for all units", l ? l.total / unit() : "") +
        cash("max", "Maximum including fees", l ? l.max / unit() : "") +
        field("sub", "Allowed substitutions", l?.sub || "None") +
        field("link", "Product link (optional)", l?.link, "text", false)
      );
    case "quote":
      return "<p>Saved items · <b>"+money(O.lines.reduce((sum,l)=>sum+l.total,0))+"</b></p>"+
        field("finalPrice","Final bill ("+cur()+")","","number",true,'min="0" step="'+(1/unit())+'" inputmode="decimal"')+
        "<p>Enter the total shown by the store after all discounts and charges. We split savings by item value and extra costs equally among shoppers with items.</p>"+
        "<p>"+(cur()==="INR"&&M.payout?"Receive via "+esc(M.payout.upi):"Manual settlement"+(cur()==="INR"?" · Set up UPI in Account for QR codes.":""))+"</p>"+
        "<small>Everyone reviews their new share. The payment window is 10 minutes.</small>";
    case "sent":
      return referenceField();
    case "placed":
      return (
        field("reference", "Merchant order reference") +
        clockFields("etaAt","Estimated arrival",now()+30*minutes,true) +
        "<small>Use your device’s local time. Buyers will see their local equivalent.</small>"+
        '<label>Order notes (optional) · Leave out personal details<textarea name="receipt" maxlength="1500"></textarea></label>'
      );
    case "reschedule":
      return clockFields("etaAt","Revised time",now()+30*minutes,true);
    case "collect":
      return field("code", "Buyer’s collection code");
    case "credit":
      return "<p>Use this only if the store owes a refund for a missing or returned item. This does not send money.</p>"+cash("amount", "Expected merchant refund");
    case "compare":
      return cash("solo", "Your solo price including fees")+"<small>Saved privately for your savings estimate. Enter a price for the same items.</small>";
    case "delegate":
      return field("collector", "Collector display name");
    case "suspend":
      return field("reason", "Reason for suspension");
    case "answer":
      return field("answer", "Private response");
    case "report":
      return (v === "General" ? select("category", "Report type", ["General query or doubt", "Technical bug report"]) + '<p class="sub">Your report and account email are shared privately with support.</p>' : "") + '<label>Description<textarea name="body" required maxlength="500" rows="5"></textarea></label><p class="sub">Do not include passwords, OTPs or private payment details.</p>';
    case "issue":
      return field("body", "Describe the issue. Omit private payment details.");
  }
}
async function run(a, v = "", d = null) {
  if(a==="offerItem"){
    const [rid,cartId]=v.split("|"),r=G.requests.find(x=>x.id===rid),o=S.orders.find(x=>x.id===cartId);
    if(!r||!o)return toast("Refresh the request board.");
    if(!d)return modal("Offer to add "+r.label,form(a,
      "<p>"+esc(o.store)+" · "+esc(slotLabel(o))+"</p><p>"+esc(r.name)+" · Budget "+money(r.max)+"</p>"+
      cash("total","Estimated total for this request")+field("note","Private message (optional)","","text",false,'maxlength="160" placeholder="I can bring this to the gate."')+
      "<small>They’ll receive a notification and can accept or decline.</small>","Send offer",v));
    const total=Math.round(Number(d.total)*unit());
    if(total<1 || total>r.max)return toast("Enter a positive amount within their budget.");
    await api(a,{rid,oid:cartId,total,note:d.note});
    dlg.close();await refresh();return toast("Offer sent to "+r.name+".");
  }
  if(["acceptItem","declineItem"].includes(a)){
    const r=G.requests.find(r=>r.offers?.some(x=>x.id===v));
    const offer=r?.offers.find(x=>x.id===v);
    if(!offer)return toast("Refresh to review the latest offer.");
    const result=await api(a,{rid:r.id,offerId:v,oid:offer.oid});
    if(result.oid){oid=result.oid;page="Orders";}
    await refresh();return toast(result.oid?"Item added. Organiser notified.":"Offer declined. Your request is still open.");
  }
  if(a==="existingBasket"){
    dlg.close();gid=localStorage.gid=v.split("|")[0];oid=room="";page="Home";
    await refresh();
    const o=S.orders.find(o=>o.id===v.split("|")[1]);
    if(!o || o.status!=="Open")return toast("Basket no longer open.");
    return run(o.joined?"view":"joinReview",o.id);
  }
  if(a==="fromRequest"){
    const r=G?.requests?.find(x=>x.id===v);
    if(!r||r.until<=now())return toast("This request has expired. Refresh the board.");
    if(r.until<now()+60000)return toast("Less than a minute remains. Ask the requester to extend their window.");
    return modal("Start a matching cart",form("newOrder",'<p>'+esc(r.label)+' · '+esc(r.name)+'</p><small>Keep the store and pickup window. After creating the basket, go to Home → Item requests → Offer to add. They can accept to join and add the item.</small>'+fields("newOrder",r.store,r),"Create basket"));
  }
  if(a==="quickRequest"){
    await run("request");
    const sample=[...dlg.querySelectorAll("[data-template]")].find(x=>x.dataset.template===v);
    sample?.click();return;
  }
  if(a==="jumpItems")return document.getElementById("basket-items").scrollIntoView({block:"start"});
  if(a==="favourite"){await api("favourite",{gid:v,pinCircle:!M.favourites?.includes(v)});return refresh()}
  if(a==="shareInvite" && G?.invite)return shareBox("Join "+G.name+" on GateBasket. This invite gives access to the circle. Share only with trusted neighbours. "+location.origin+"/?invite="+G.invite);
  if(a==="shareOrder" && O?.status==="Open" && G?.id===O.gid && G?.policy!=="Hidden")return shareBox("Join my "+O.store+" basket in "+G.name+" on GateBasket before "+time(O.until)+". Open the circle and look for the basket under Open baskets. "+location.origin+"/");
  if(a==="copyShare"){await navigator.clipboard.writeText($("#share-text").value);return toast("Message copied")}
  if(a==="repeat"){
    const old=S.completedOrders.find(x=>x.id===v);
    const group=S.circles.find(g=>g.member&&g.id===old?.gid);
    if(!old||!group)return toast("Rejoin the circle to repeat this order.");
    const previous=G;G=group;
    try{
      return modal("Repeat "+old.store,form("newOrder",'<input type="hidden" name="repeatId" value="'+esc(old.id)+'"><input type="hidden" name="gid" value="'+esc(group.id)+'"><p>'+esc(group.name)+' · Only your own items will be copied. Review prices before locking.</p>'+old.items.map(l=>row(esc(l.label)+" × "+l.qty,money(l.total,old.currency))).join("")+fields("newOrder",old.store).replace('name="target" type="number" value="200"','name="target" type="number" value="'+(old.target/unit())+'"'),"Create new basket"));
    }finally{G=previous}
  }
  if(["coming","late","allowLate","denyLate"].includes(a)){
    const signal=({coming:"coming",late:"late",allowLate:"accept",denyLate:"decline"})[a];
    if(a==="late"&&!confirm("Ask the organiser for 10 extra minutes? Wait for their reply."))return;
    await api(v?"pickupReply":"pickupSignal",{signal,who:v});
    await refresh();return toast("Pickup update sent.");
  }
  if(a==="preparePayout"){
    const change=!!M.payout;
    if(!confirm(change?"Sign out on all devices? Sign back in with the same account, then open Account to confirm the receiving ID.":"Receive payments at "+d.upi.trim()+" ("+d.bankName.trim()+")?"))return;
    const result=await api(a,{...d,change});
    if(result.reauth){location.replace("/");return;}
    await refresh();
    return toast("UPI ID saved.");
  }
  if(a==="confirmPayout"||a==="discardPayout"){
    const x=M.pendingPayout;
    if(!x || (a==="confirmPayout"&&!confirm("Receive future payments at "+x.upi+" ("+x.name+")?")))return;
    await api(a,{draft:x.id});await refresh();return toast(a==="confirmPayout"?"Receiving ID saved.":"Change discarded.");
  }
  if(a==="historyFilter" || a==="orderPage"){
    if(a==="historyFilter"){orderFilter=v;orderPage=0;}else orderPage=Number(v);
    const user=M.id;
    const data=await api("state",{orderFilter,orderPage});
    if(data.me.id!==user)return location.reload();
    Object.assign(S,{completedOrders:data.completedOrders,completedMore:data.completedMore,orderFilter:data.orderFilter,orderPage:data.orderPage});
    $("#order-history").innerHTML=completedHistory();
    return;
  }
  if(a==="back" && !confirm("Check your store history first. Return to the cart only if no purchase was made. Expired carts with no payments will be archived."))return;
  if(a.startsWith("peer"))return peerAction(a,v,d);
  if(a==="reviewDispute"){
    const c=S.reviews[Number(v)];
    if(!c)return toast("Refresh the review queue.");
    if(!d)return modal("Review dispute",'<b>'+esc(c.store)+' · '+esc(c.buyer)+'</b><p>'+esc(c.issue)+'</p>'+
      form(a,"<p>Clearing removes the order hold. Payments and refunds stay unchanged. The affected participant will receive your reason.</p>"+
      field("answer","Reason for clearing the dispute","","text",true,'maxlength="500"'),"Clear dispute",v));
    await api(a,{gid:c.gid,oid:c.oid,who:c.who,rev:c.rev,answer:d.answer});
    dlg.close();await refresh();return toast("Decision recorded.");
  }
  if (a === "dismiss") {dlg.close();dlg.innerHTML="";return;}
  if(a==="resumeQR"){
    const attempt=O.people[M.id].attempt?.id;
    if(!attempt || !confirm("Only reopen this QR if no payment is pending or successful."))return;
    await refresh();
    if(O?.people[M.id]?.attempt?.id===attempt)return showPayment(O);
    return toast("Payment status changed. Check your balance.");
  }
  if(a==="copyUPI"){await navigator.clipboard.writeText(O.upi);return toast("UPI ID copied");}
  if(a==="resetTransfer"){
    if(!confirm("Only reset if your bank confirms there is no pending or successful debit. Reset this attempt?"))return;
    d={checked:true,attemptId:O.people[M.id].attempt.id};
  }
  if(a==="sent" && d)d.attemptId=O.people[M.id].attempt?.id;
  if(a==="startTransfer" && !confirm("Have you checked the recipient and confirmed you have not paid already?"))return;
  if (a === "restart") return login();
  if (a === "googleStart") {
    const r=await api(a,d);
    location.assign(r.url);
    return;
  }
  if (a === "login") {
    auth = d;
    let r = await api(a, d);
    return login(r.pin || "");
  }
  if (a === "verify") {
    await api(a, { ...auth, ...d });
    auth={};
    page = invite ? "Circles" : "Home";
    return refresh();
  }
  if (a === "refresh") return refresh();
  if (a === "nav" || a === "choose") {
    if(v==="Account"){orderFilter="All";orderPage=0;}
    if (a === "choose") {
      gid = localStorage.gid = v;
      page = "Home";
    } else page = v;
    oid = room = reply = "";
    gid = localStorage.gid || gid;
    if (page === "Chat") {
      G=S.circles.find(g=>g.id===gid && g.member) || S.circles.find(g=>g.member);
      gid=G?.id||"";
      if (!G?.allowed) {
        page = "Circles";
        toast("Join a circle first");
      } else if(!canChat(G)){
        page="Home";return run("location");
      } else room = gid;
    }
    if(a==="choose" || page==="Home"){
      if(a==="choose")root.innerHTML='<main class="loading" aria-busy="true">Opening baskets…</main>';
      resetThread();
      try{await refresh()}catch(error){if(S){page="Circles";applySelection();render()}throw error}
      window.scrollTo(0,0);
      return;
    }
    if(page==="Account"||page==="Payments"){
      resetThread();root.innerHTML='<main class="loading" aria-busy="true">Loading '+page+'…<div></div><div></div></main>';
      try{await refresh();window.scrollTo(0,0)}catch(e){if(M){page="Home";render()}throw e}return;
    }
    return showView();
  }
  if (a === "return") {
    room = reply = "";
    if (!oid) page = "Home";
    return showView();
  }
  if (a === "view") {
    oid = v;
    O = S.orders.find((o) => o.id === oid);
    gid = localStorage.gid = O.gid;
    page = "Orders";
    return showView();
  }
  if (a === "chat") {
    if(!G || !G.member)return toast("Circle membership is required for chat.");
    if(!canChat(G))return run("location");
    room = oid;
    return showView();
  }
  if (a === "earlier") {
    if(msgs.length){
      const batch=await api("messages",{before:String(msgs[0].id)});
      patchThread(batch,"earlier");
      if(!batch.messages.length)toast("Start of chat reached.");
    }
    return;
  }
  if (a === "reply") {
    let m = msgs.find((m) => String(m.id) === String(v));
    if(!m)return toast("Message unavailable.");
    reply = (m.name + " · " + m.body).slice(0, 95);
    $("#reply").textContent = reply;
    $("[name=body]").focus();
    return;
  }
  if (a === "joinReview") {
    let o = S.orders.find((o) => o.id === v);
    return modal(
      o.store,
      "<p>" +
        esc(o.access) +
        " · " +
        esc(slotLabel(o)) +
        "</p><p>Distance to other participants is unverified. Only join if you can reach this pickup window. You will approve your final share before paying directly.</p>" +
        form(
          "joinOrder",
          clockFields("availableFrom","I can collect from",Math.max(o.start||0,now()+2*minutes))+
          clockFields("availableTo","Until",o.end||now()+60*minutes),
          "I can collect · Join",
          v,
        ),
    );
  }
  if (a === "manage") {
    gid = localStorage.gid = v;
    G = S.circles.find((g) => g.id === v);
    return manage(G);
  }
  if(a==="reviewOffers"){
    dlg.close();
    await run("choose",v);
    $("#circle-requests")?.scrollIntoView({block:"start"});
    return;
  }
  if (a === "alerts") {
    if(S.alerts.some(x=>!x.seen))api("read").then(()=>{
      S?.alerts.forEach(x=>x.seen=true);
      const bell=$('header [data-a="alerts"]');
      if(bell){bell.innerHTML=ic("bell");bell.setAttribute("aria-label","Notifications");icons()}
    }).catch(()=>toast("Could not mark notifications as read."));
    let deadlines = S.orders
      .filter(
        (o) =>
          o.joined &&
          (reminder(o) || (o.status==="Open" && o.until-now()<600000)),
      )
      .map(o=>row("<b>"+esc(o.store)+" · "+esc(reminder(o)||"Closing soon")+"</b>",btn("Review","alertOrder","","alt",o.id)))
      .join("");
    modal(
      "Notifications",
      S.circles.filter(g=>g.requests?.some(r=>r.uid===M.id && r.offers?.length)).map(g=>row("<b>"+esc(g.name)+" · Item offers</b>",btn("Review offers","reviewOffers","arrow-right","",g.id))).join("")+
      deadlines +
        (S.alerts
          .map(
            (x) =>
              '<div class="entry">' +
              notice(x.body) +
              "<br><small>" +
              time(x.stamp) +
              "</small></div>",
          )
          .join("") || empty("All caught up")),
    );
    return;
  }
  if (a === "alertOrder") {
    dlg.close();
    room = "";
    return run("view", v);
  }
  if (a==="clearLocation"){
    await api(a);discovery="manual";room="";dlg.close();await refresh();toast("Current check-in cleared.");return
  }
  if(["manual","skipLocation","searchCircles"].includes(a)){
    discovery=a==="skipLocation"?"skip":"manual";
    filter=a==="searchCircles"?d.query.trim():"";
    page="Circles";oid=room="";dlg.close();
    if(discovery==="skip")S.circles=S.circles.filter(g=>g.member);
    if(a==="searchCircles")return refresh();
    return showView();
  }
  if (a === "location")
    return modal(
      "Optional location",
      "<p>Search manually or use GPS within 900 m. Chat in a circle with a saved location requires a current check-in. Use GPS or ask the circle owner for an on-site code. Check-ins last five minutes.</p>" +
        (M.exp>now()?btn("Clear check-in","clearLocation"):"") +
        actions(btn("Manual search","manual","search"),btn("Skip location","skipLocation")) + form("gps", radios(), "Use current location",v) +
        (S.local ? btn("Use demo campus", "demo", "map-pin","alt",v) : "") +
        "<details><summary>Use an on-site code</summary>" +
        form(
          "zone",
          field("zone", "Zone ID",G?.anchored ? G.id : "") + field("pin", "Current code") + radios(),
          "Check in",v,
        ) +
        "</details>",
    );
  if (["demo", "gps", "zone"].includes(a)) {
    let point;
    if (a === "gps") {
      let { coords: c } = await new Promise((res, rej) =>
        navigator.geolocation.getCurrentPosition(res, rej, {
          enableHighAccuracy: true,
          timeout: 12000,
          maximumAge: 0,
        }),
      );
      point = {
        lat: c.latitude,
        lng: c.longitude,
        err: c.accuracy,
        radius: +d.radius,
      };
    }

    if (a === "demo")
      point = { lat: 30.354, lng: 76.362, err: 10, radius: 300 };
    await api("loc", a === "zone" ? { ...d, radius: +d.radius } : { point });
    discovery="gps";filter="";dlg.close();
    page = "Circles";
    oid = room = "";
    await refresh();
    return;
  }
  if (a === "export") {
    let link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify(await api(a), null, 2)], {
        type: "application/json",
      }),
    );
    link.download = "GateBasket.json";
    link.click();
    return;
  }
  if (a === "push") {
    let sub = null;
    if (!M.push) {
      await navigator.serviceWorker.register("/sw.js");
      let sw = await navigator.serviceWorker.ready;
      sub = await sw.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: S.pushKey,
      });
    }
    d = { subscription: sub };
  }
  if (!d) {
    let html = fields(a, v);
    if (html !== undefined)
      return modal(
        {
          item: "Cart item",
          newOrder: "Start a group order",
          answer:"Reply to support request",credit:"Record a store credit",request: "Request an item",
          create: "Create a circle",
          quote: "Enter final bill",
          sent: "Record transfer",
          placed: "Confirm purchase",reschedule:"Update time",compare:"Compare your cost",collect:"Verify collection",
        }[a] || a,
        form(a, html, ({newOrder:"Create basket",placed:"Confirm purchase",item:"Save item",quote:"Share final bill",reschedule:"Update time",request:"Post request",create:"Create circle"})[a]||"Continue", v),
      );
  }
  d = d || {};
  if (
    [
      "transfer",
      "leave",
      "cancel",
      "deleteAccount",
      "received",
      "refund",
      "refundOk",
      "exclude",
      "rejectPayment",
      "withdraw",
      "claim",
      "close",
      "creditReceived",
    ].includes(a) &&
    !confirm(
      "Confirm " + a + "? Verify any money movement in your own account first.",
    )
  )
    return;
  if (a === "approve") {
    d.autoQR=v==="qr";
    let p = O.people[M.id],
      cap = O.lines.filter(l=>l.uid===M.id).reduce((s, l) => s + l.max, 0);
    if (p.due > cap) {
      if (!confirm("Above your limit. Approve " + money(p.due) + " anyway?"))
        return;
      d.override = true;
    }
  }
  if(a==="startTransfer" || (a==="approve" && d.autoQR)){
    if(!checkNewID(O))return;
    d.payeeChecked=true;
  }
  const scale=d.repeatId&&a==="newOrder"?unit(S.circles.find(g=>g.id===d.gid).currency):unit();
  for (let k of ["qty", "limit", "radius", "minutes"])
    if (k in d) d[k] = Number(d[k]);
  for (let k of [
    "total",
    "target",
    "max",
    "amount",
    "solo",
  ])
    if (k in d) d[k] = Math.round(Number(d[k]) * scale);
  readClocks(d);
  if(d.until && d.until>now()+86400000)throw Error("Set the cutoff within 24 hours.");
  if(d.end && d.end>now()+172800000)throw Error("Choose a pickup window within 48 hours.");
  if(d.availableFrom>=d.availableTo)throw Error("The collection window must end after it starts.");
  if (d.start) {
    if (d.start < d.until || d.end <= d.start)
      throw Error("Choose a pickup window after the cutoff");
    d.slot = time(d.start) + " – " + time(d.end);
  }
  if (a === "compare") {
    const {gap}=await api("compareSolo",{solo:d.solo});
    return modal(
      "Cost comparison",
      gap >= 0
        ? "Group saves " + money(gap)
        : "Solo saves " +
            money(-gap) +
            ". Withdraw before paying if preferred.",
    );
  }
  if (a === "create") {
    d.anchor=d.anchor==="yes";
    d.tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (
      S.circles.some((g) => g.name.toLowerCase() === d.name.toLowerCase()) &&
      !confirm("Similar circle nearby. Create anyway?")
    )
      return;
  }
  if (a === "joinOrder") {
    d.oid = v;
    d.rev = S.orders.find((o) => o.id === v).rev;
  }
  if (a === "send") d.reply = reply;
  if (["join", "leave"].includes(a)) d.gid = v;
  const payload = {
    ...d,
    who: v,
    line: v,
    mid: a==="removePost" ? String(v) : undefined,
    rid: v,
    ref: v,
    case: v,
  };
  let r=await api(a,payload);
  if(a==="newOrder" && r.duplicate){
    const o=r.basket, formNode=dlg.querySelector("form");
    formNode.querySelector(".existing")?.remove();
    formNode.insertAdjacentHTML("afterbegin",'<div class="existing basket-offer"><b>'+esc(o.store)+' basket already open</b><p>'+esc(o.hostName)+' · '+esc(slotLabel(o))+'</p>'+
      actions(btn(o.joined?"View basket":"Review & join","existingBasket","arrow-right","",o.gid+"|"+o.id),
      '<button type="button" class="alt" data-duplicate="'+esc(o.id)+'">Create another anyway</button>')+'</div>');
    dlg.scrollTop=0;icons();return;
  }
  if(a==="send" && r.message){
    reply="";
    patchThread({messages:[r.message]},"sent");
    $("#reply").textContent="";
    $('[name=body]').value="";
    $('[name=body]')?.focus();
    syncView();
    return;
  }
  if (a === "logout" || a === "deleteAccount") {
    localStorage.removeItem("gid");
    location.href = "/";
    return;
  }
  if (a === "join" || r.gid) {
    const invited=!!invite;
    if(a==="join" && invite){invite=null;history.replaceState(null,"",location.pathname);}
    gid = localStorage.gid = r.gid || v;
    page = "Home";
    if (
      a === "join" &&
      !invited && S.circles.find((g) => g.id === v)?.policy === "Approval"
    ) {
      toast("Membership requested");
      page = "Circles";
    }
  }
  if (r.oid || a === "joinOrder") {
    if(d.repeatId)gid=localStorage.gid=d.gid;
    oid = r.oid || v;
    page = "Orders";
  }
  if (a === "withdraw") oid = "";
  dlg.close();
  reply = "";
  await refresh();
  if (a === "create" && d.anchor && !r.anchored) toast("Circle created. GPS was too imprecise, so its distance is unverified.");
  if((a==="startTransfer" || (a==="approve" && d.autoQR)) && O?.people[M.id]?.attempt)showPayment(O);
  if(a==="request")toast("Request posted for members of "+G.name+".");
  if(a==="report")toast(r.emailStatus === "accepted" ? "Report saved. Email accepted by provider." : r.emailStatus === "demo" ? "Demo report saved; no email sent." : r.emailStatus ? "Report saved. Email unavailable; support can review it in Account." : "Report saved.");
  if(a==="issue")toast("Dispute recorded. Check Account for the reviewer’s response.");
  if(a==="sent")toast("Payment reported. Waiting for the organiser to confirm.");
  if(a==="refund")toast("Refund recorded. Waiting for the buyer to confirm.");
  if(a==="remind")toast("Unpaid buyers notified.");
  if (a === "invite") manage(S.circles.find((g) => g.id === gid));
  if (a === "send") $("[name=body]")?.focus();
}
async function act(a,v,d,button){
  if(busy){toast("Please wait for the current action to finish.");return}
  generation++;
  background?.abort();
  background=null;
  busy=true;
  const old=button?.innerHTML;
  const timer=setTimeout(()=>{
    if(button?.isConnected){
      button.disabled=true;
      button.setAttribute("aria-busy","true");
      button.textContent=a==="send"?"Sending…":a==="login"?"Requesting code…":a==="verify"?"Signing in…":"Working…";
    }
  },100);
  try {
    await run(a,v,d);
  }catch(e){
    if(e.status===403 && room && ["earlier","send"].includes(a)){
      resetThread();room="";page=oid?"Orders":"Home";render();
    }
    if(e.status===409){
      dlg.close();
      await refresh().catch(()=>{});
    }
    toast(e.name==="TimeoutError"?"Connection timed out. Refresh to check the result before retrying.":e.message);
  }finally{
    clearTimeout(timer);
    if(button?.isConnected && button.hasAttribute("aria-busy")){
      button.disabled=false;
      button.removeAttribute("aria-busy");
      button.innerHTML=old;
    }
    busy=false;
  }
}
document.onclick=e=>{
 const duplicate=e.target.closest("[data-duplicate]");
 if(duplicate){
   const form=duplicate.form;
   if(form.reportValidity())act("newOrder","",{...Object.fromEntries(new FormData(form)),confirmDuplicate:duplicate.dataset.duplicate},duplicate);
   return;
 }
 const preset=e.target.closest("[data-after]");
 if(preset){
   const form=preset.closest("form"),d=new Date(now()+Number(preset.dataset.after)*minutes);
   form.elements.etaAtDate.value=dayKey(d);form.elements.etaAtHour.value=d.getHours()%12||12;
   form.elements.etaAtMinute.value=d.getMinutes();form.elements.etaAtPeriod.value=d.getHours()>=12?"PM":"AM";
   return;
 }
 const sample=e.target.closest("[data-template]");
 if(sample){
   const field=sample.closest("form").elements.namedItem("label");
   field.value=({"Milk":"Milk · 500 ml","Snacks":"Chips · 1 pack","Groceries":"Bananas · 6 pieces","Essentials":"Soap · 1 bar"})[sample.dataset.template];field.focus();field.select();return;
 }
 const shortcut=e.target.closest("[data-ask]");
 if(shortcut)return window.gateHelp?.(shortcut.dataset.ask);
 const t=e.target.closest("[data-a]");
 if(t)act(t.dataset.a,t.dataset.v,null,t);
};
document.onsubmit=e=>{
 e.preventDefault();
 const t=e.target;
 if(t.dataset.action==="send"){
   const field=t.elements.namedItem("body");
   const query=field.value.trim().match(/^\/ask\b[\s:,-]*(.*)$/i);
   if(query){
     if(window.gateHelp?.(query[1]||"Hi"))field.value="";
     else toast("Private help unavailable. Your question was not posted.");
     return;
   }
 }
 const data=Object.fromEntries(new FormData(t));

 act(t.dataset.action,t.dataset.v,data,e.submitter||t.querySelector("button"));
};
if(typeof setInterval==="function")setInterval(()=>{
 if(!document.hidden)for(const node of document.querySelectorAll("[data-count]"))node.textContent=countdown(Number(node.dataset.count));
},15000);
window.addEventListener("online",()=>{if(S)syncView();else location.reload()});
window.addEventListener("pagehide",()=>{if(dlg.querySelector(".payqr")){dlg.close();dlg.innerHTML=""}});

window.addEventListener("offline",()=>toast("Offline. Wait for connection before submitting."));
document.addEventListener("visibilitychange",()=>{if(!document.hidden && !busy)syncView()});
refresh().catch((e) => {
  login();
  if(new URLSearchParams(location.search).has("google_error")){history.replaceState(null,"",location.pathname);toast("Google sign-in failed. Use a verified Gmail account and try again.");}
  else if (!e.message.includes("Sign in")) toast(e.message);
});
setInterval(() => {
  if (
    S &&
    !busy &&
    (page==="Home" || !!oid || !!room || Math.floor(Date.now()/5000)%2===0) &&
    !document.hidden &&
    !dlg.open && !document.querySelector("#gate-help[open]") &&
    (room || (!$("input:focus") && !$("textarea:focus") && !$("#search") && !$("#root form input")?.value && page !== "Account"))
  )
    syncView();
}, 5000);
