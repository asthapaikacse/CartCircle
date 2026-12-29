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
  empty = (t) => `<div class="empty">${esc(t)}</div>`,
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
  dlg.showModal();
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
      minute: "2-digit",
    }),
  date = (n) =>
    new Date(n - new Date().getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);
const cur = () => O?.currency || G?.currency || "INR",
  unit = (c = cur()) =>
    10 **
    new Intl.NumberFormat("en", {
      style: "currency",
      currency: c,
    }).resolvedOptions().maximumFractionDigits;
function money(n, c = cur()) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: c,
    minimumFractionDigits: 0,
  }).format(n / unit(c));
}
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
 return `<label class="choice"><input type="checkbox" name="terms" required value="${window.ccRevision}"><span>I am at least 18 and agree to the <a href="/terms.html" target="_blank" rel="noopener">Terms of use</a>.</span></label>
 <label class="choice"><input type="checkbox" name="privacy" required value="${window.ccRevision}"><span>I have read the <a href="/privacy.html" target="_blank" rel="noopener">Privacy policy</a> and agree to the use of my account and activity data to sign me in, coordinate orders and keep the service secure. Location and push alerts are optional.</span></label>`;
}
function login(pin) {
  const {google,otp,testSender,home}=window.ccAuth;
  if (google && home && location.origin !== home) {
    const target = new URL(home);
    if (invite) target.searchParams.set("invite", invite);
    root.innerHTML = `<div class="login"><div>${brand}<h1>Small orders.<br>Shared deliveries.</h1>${art}</div>${card(`<h2>Sign in to GateBasket</h2><p>This link opened a different address. Continue on GateBasket to sign in with Google.</p><a href="${esc(target.href)}" style="display:block;padding:16px;background:#105d49;color:white;text-align:center;border-radius:12px;font-weight:700">Open GateBasket</a>`)}</div>`;
    icons();
    return;
  }
  const emailForm=form("login",field("name","Display name","","text",true,'maxlength="35"')+field("email","Email address","","email")+agreementFields(),"Send sign-in code");
  const email=otp ? (testSender ? "<p>Email codes are limited to the operator during testing.</p>" : "")+emailForm : "";
  const options=(google ? '<p>Use a verified Gmail account. Your Google name becomes your display name on first sign-in.</p>'+form("googleStart",agreementFields(),"Continue with Google") : "")+
    (google && otp ? '<details class="pad"><summary>Sign in with an email code</summary>'+email+'</details>' : email);
  const content=pin!==undefined ? `<h2>Check your email</h2><p>Enter the code for ${esc(auth.email)}.</p>${pin?badge("Local demo code: "+pin):""}${form("verify",field("pin","Six-digit code","","text",true,'autocomplete="one-time-code" inputmode="numeric" maxlength="6" pattern="[0-9]{6}"'),"Sign in")}${btn("Change email","restart")}` :
    `<div class="tag" style="color:#175">Neighbourhood shopping</div><h2>Join your GateBasket circle</h2>${options || "Sign-in is temporarily unavailable."}`;
  root.innerHTML=`<div class="login"><div>${brand}<h1>Small orders.<br>Shared deliveries.</h1><p>Find people nearby who need a few things too. Fill a cart together and split the bill.</p>${art}</div>${card(content)}</div>`;
  icons();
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
  return dlg.open || !!document.querySelector("#gate-help[open],details[open]") || !!document.querySelector("input:focus,textarea:focus,select:focus,button:active") ||
    !!document.querySelector('[name="body"]')?.value || !!reply ||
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
    api("state",page==="Payments"?{payments:true,historyPage}:page==="Account"?{orderFilter,orderPage}:{},signal), requested ? api("messages",messageQuery(),signal).catch(e=>{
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
  return `<section class="hero"><div><div class="tag">${active ? esc(G.name) + " · " + esc(G.area) : "Shop close to home"}</div><h1>${active ? "What do you need?" : "Find your first circle"}</h1><p>${active ? "Start a group order or ask someone to add an item. Meet at " + esc(G.pickup) + "." : "Search by hostel, campus or neighbourhood. GPS is optional."}</p>${active ? actions(btn("Start order", "newOrder", "plus", "lime"), btn("Request item", "request", "clipboard-list")) : actions(btn("Use GPS", "location", "locate-fixed", "lime"), btn("Browse circles", "nav", "users", "alt", "Circles"))}</div>${art}</section>
 <div class="split"><div>${row("<h2>Live orders</h2>", btn("Refresh", "refresh", "refresh-cw", "plain"))}<br>${
   S.orders
     .filter(
       (o) =>
         o.status === "Open" && (o.gid === gid || !o.joined) && o.until > now(),
     )
     .map(orderCard)
     .join("") || empty("No open carts yet. Start one when you’re ready.")
 }</div><div><h2>Item requests</h2>${card(G?.requests?.length ? G.requests.map((r) => `<div class="entry"><b>${esc(r.label)}</b><p>${esc(r.name)} · ${esc(r.store)} · up to ${money(r.max)}</p><small>${esc(r.slot)} · by ${time(r.until)}</small>${actions(btn("Start cart", "newOrder", "plus", "alt", r.store), r.uid === M.id || G.owner ? btn("Remove", "removeRequest", "", "plain", r.id) : "")}</div>`).join("") : "<p>Need just one thing?</p><small>Post a request here and get an alert when a nearby cart opens for your store.</small>")}</div></div>`;
}
function reminder(o){
 const host=o.host===M.id;
 if(o.status==="Placing" && o.placeBy<=now())return host?"Checkout overdue. Check the store first. Record the purchase or confirm you did not order.":"Checkout overdue. Ask the organiser before paying again.";
 if(o.status==="Cancelled")return "Cancellation pending. Check refunds and disputes before closing.";
 if(o.needsSettlement)return "Check the transfer, refund or dispute before continuing.";
 if(o.status==="Collecting" && o.deadline<=now())return host?(o.ready?"Payment window ended. Review and claim checkout.":"Payment window ended. Update the quote or review unpaid buyers."):"Payment window ended. Check your balance with the organiser.";
 if(o.status==="Locked")return host?"Prepare a quote or cancel the cart.":"Waiting for the organiser’s quote. Review your items or withdraw.";
 if(o.status==="Pickup")return host?"Verify collections, then close and settle the order.":"Check your collection code and pickup time.";
 if(o.status==="Placed" && o.end && o.end<now())return host?"Pickup overdue. Update the ETA or mark the order arrived.":"Pickup overdue. Check with the organiser.";
 return "";
}
function orderCard(o) {
  if(o.joined && o.status!=="Open"){
    const hint=reminder(o);
    return card(row("<h3>"+esc(o.store)+"</h3>",badge(o.excluded?"Excluded":o.status,!!hint))+
      "<small>"+esc(o.hostName)+" · "+esc(o.slot||"")+"</small>"+
      (hint?"<p>"+esc(hint)+"</p>":"")+actions(btn(hint?"Review order":"View order","view","arrow-right","",o.id)));
  }
  if(o.excluded)return card(row("<h3>"+esc(o.store)+" · Excluded</h3>",btn("Review balance","view","arrow-right","",o.id)));
  let c = o.currency || G?.currency || "INR";
  return card(
    row(
      `<h3>${ic("shopping-basket")} ${esc(o.store)}</h3>`,
      badge(o.status, o.status !== "Open"),
    ) +
      `<small>By ${esc(o.hostName)} · ${o.count}/${o.limit} people · ${esc(o.slot)}</small><div class="track"><i style="width:${Math.min(100, (100 * o.total) / (o.target || 1))}%"></i></div>${row(`<b>${money(o.total, c)} of ${money(o.target, c)}</b>`, badge(o.total >= o.target ? "Target reached" : money(o.target - o.total, c) + " to go", o.total < o.target))}${row(`<small>Cutoff · ${time(o.until)}</small>`, btn(o.joined ? "View order" : "Review & join", o.joined ? "view" : "joinReview", "arrow-right", "", o.id))}`,
  );
}
function ledgerRows(o){
  const host=o.host===M.id;
  return Object.entries(o.people).filter(([i])=>i!==o.host && (host || i===M.id)).map(([,p])=>p);
}
function paymentDashboard(orders,detail=false){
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
 return card('<h2>Payments</h2><p class="sub">'+(detail?(orders[0].host===M.id?"Contributions from buyers":"Your transfers"):"Your transfers and collections across listed orders")+' · manually confirmed</p>'+
 [...sums].map(([currency,values])=>'<div class="paystats">'+values.map((n,i)=>'<div><small>'+["Paid","Pending","Disputed","Refunded","In progress","Refund owed"][i]+'</small><b>'+money(n,currency)+'</b></div>').join("")+'</div>').join("")+
 '<small>Paid is the total received before refunds. Disputed shows the affected share or payment. Figures can overlap.</small>');
}
function paymentLog(o){
 const entries=ledgerRows(o).flatMap(p=>(p.payments||[]).map(e=>({...e,name:p.name}))).reverse().sort((a,b)=>b.at-a.at);
 if(!entries.length)return "";
 return card('<details class="ledger"><summary>Transaction history ('+entries.length+')</summary>'+entries.map(e=>
 '<div class="entry">'+row('<b>'+esc(e.kind)+'</b>',money(e.amount,o.currency))+
 '<small>'+esc(e.name)+' · '+time(e.at)+' · v'+e.version+(e.reference?' · Ref '+esc(e.reference):'')+'</small></div>').join("")+'</details>');
}
function upiLink(o,t){
 const data={pa:o.upi,pn:o.pay,am:(t.amount/100).toFixed(2),cu:"INR",tn:"GateBasket "+t.id.slice(0,12),tr:t.id};
 return "upi://pay?"+Object.entries(data).map(([k,v])=>k+"="+encodeURIComponent(v)).join("&");
}
function qrEligible(o,p){
 return o.status==="Collecting" && o.currency==="INR" && !!o.upi && o.host!==M.id &&
  !p.removed && !p.issue && !p.refunding && !p.sent && p.due>p.paid && now()<o.deadline;
}
function approvalButtons(o,p){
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
 const uri=upiLink(o,t);
 modal("Pay "+money(t.amount,"INR"),
  payeeNote(o)+'<b>'+esc(o.pay)+'</b><p>'+esc(o.upi)+'</p>'+
  row("Your items",money(p.base))+row("Shared fees",money(p.fee))+
  row("Discount","−"+money(p.discount))+(p.paid?row("Already paid","−"+money(p.paid)):"")+
  row("<b>Pay now</b>","<b>"+money(t.amount)+"</b>")+
  '<canvas class="payqr" aria-label="UPI payment QR code"></canvas>'+
  actions(btn("Open UPI app","openUPI","",""),btn("Copy UPI ID","copyUPI"))+
  '<p class="sub">If your app blocks the link, scan from another phone or use the ID manually. Enter a PIN only in your own UPI app. Close this window to report the result.</p><div class="error"></div>');
 const canvas=dlg.querySelector("canvas");
 const expire=()=>{if(!dlg.open || !canvas.isConnected)return;
  if(now()>=o.deadline){dlg.close();toast("Window closed. Check your bank before reporting the result.");return;}
  setTimeout(expire,Math.min(1000,o.deadline-now()));
 };
 expire();
 drawQR(canvas,uri);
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
 drawQR(dlg.querySelector("canvas"),upiLink({upi:r.upi,pay:r.receiverName},{amount:r.amount,id:r.attempt}));
}
async function peerAction(a,v,d){
 if(a==="peerOpen"){page="Payments";historyPage=0;peerFilter="All";await refresh();window.scrollTo(0,0);return;}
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
    (S.circles
      .map((g) =>
        card(
          row(
            "<h2>" + esc(g.name) + "</h2>",
            badge(g.member ? "Joined" : g.policy),
          ) +
            `<p>${esc(g.area)} · ${g.count} members · ${g.anchored ? "Chat needs check-in · " : ""}${g.band ? "GPS estimate within " + g.band + " m" : "Distance unverified"}</p><p>${esc(g.access)}</p><small>${esc(g.rules)} · ${esc(g.tz)} · ${g.currency}</small>` +
            actions(
              g.member
                ? btn("Open", "choose", "arrow-right", "", g.id)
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
    `<p>Zone check-in · ${badge(g.pin||"Unavailable (manual circle)")}<br><small>Share on site only. Code changes every five minutes.</small></p><small>Zone ID · ${g.id}</small>${actions(btn("New invite", "invite"), btn("Revoke", "revoke"))}${g.invite ? field("url", "24-hour invite link", location.origin + "/?invite=" + g.invite) : ""}` +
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
        `<div class="entry">${row("<b>" + esc(l.label) + " × " + l.qty + "</b>", money(l.total))}<small>${esc(o.people[l.uid].name)} · limit ${money(l.max)} · ${esc(l.sub || "No substitutions")} ${esc(l.link)}</small>${open && l.uid === M.id ? actions(a("Edit", "item", "pencil", "alt", l.id), a("Remove", "remove", "", "warn", l.id)) : ""}</div>`,
    )
    .join("");
  let next = h
    ? actions(
        open ? a("Lock cart", "lock", "lock", "") : "",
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
  ) => `<div class="entry">${row("<b>" + esc(m.name) + (i === M.id ? " (you)" : "") + "</b>", badge(m.removed ? "Excluded" : m.collected ? "Collected" : m.approved ? "Approved" : "Waiting", !m.approved))}
 ${o.version ? `<small>Items ${money(m.base || 0)} − ${money(m.discount || 0)} + fees ${money(m.fee || 0)}</small>${row("<b>Due " + money(m.due) + "</b>", i === o.host ? "Organiser" : "Received " + money(m.paid))}` : ""}
 ${m.issue ? '<p class="error">' + esc(m.issue) + "</p>" : ""}
 ${m.attempt ? "<p>Transfer in progress · "+money(m.attempt.amount)+"</p>" : ""}
 ${m.sent ? "Transfer sent · " + money(m.sent) + " · " + esc(m.reference) : ""}
 ${m.pending ? "Merchant refund pending · " + money(m.pending) : ""}
 ${m.refunding ? "Refund sent · " + money(m.refunding) : m.paid > m.due ? "Refund owed · " + money(m.paid - m.due) : ""}
 ${m.collector ? "Collector · " + esc(m.collector) : ""}
 ${actions(h && m.sent ? a("Confirm received", "received", "", "", i) + a("Not found", "rejectPayment", "", "warn", i) : "", h && i !== M.id && m.paid > m.due && !m.refunding ? a("Mark refund sent", "refund", "", "alt", i) : "", h && placed && !m.removed ? (m.pending ? a("Credit received", "creditReceived", "", "alt", i) : a("Missing item", "credit", "", "alt", i)) : "", h && pickup && !m.collected && !m.removed ? a("Check code", "collect", "", "", i) : "", h && i !== M.id && !m.removed && !m.sent && !m.attempt && !m.issue && (locked || buy) && (now()>=(o.deadline||o.until) && (!o.version || m.paid<m.due || (!m.approved && !m.paid))) ? a("Exclude", "exclude", "", "warn", i) : "")}</div>`;
  return (
    row(a("Orders", "nav", "arrow-left", "plain", "Orders"), badge(s)) + (reminder(o)?card(esc(reminder(o))):"") +
    `<h1>${esc(o.store)}</h1><p>${esc(o.pickup)} · ${esc(o.slot)} · cutoff ${time(o.until)} · ${esc(o.access)}</p><div class="split"><div>` +
    card(
      row(
        "<h2>Shared cart</h2>",
        open && o.until > now()
          ? a("Add item", "item", "plus", "")
          : badge(o.items + " items"),
      ) +
        row(
          '<span class="amount">' + money(o.total) + "</span>",
          "Target " + money(o.target),
        ) +
        `<small>${o.total < o.target ? money(o.target - o.total) + " short. Wait, cancel or agree on fees." : "Confirm actual fees at merchant checkout."}</small>` +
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
    (o.reference
      ? card(
          "<h3>Purchase · " +
            esc(o.reference) +
            "</h3><p>ETA " +
            esc(o.eta) +
            "</p><p>" +
            esc(o.receipt) +
            "</p>" +
            a("Confirm time", "confirmTime"),
        )
      : "") +
    card(
      "<h3>Order activity</h3>" +
        o.history
          .slice()
          .reverse()
          .map(
            (e) =>
              `<div class="entry">${esc(e.name)} · ${esc(e.a)} ${e.version ? " · v" + e.version + " · " + money(e.bill) : ""}<br><small>${time(e.at)} · ${e.state}</small></div>`,
          )
          .join(""),
    ) +
    "</div><div>" +
    paymentDashboard([o],true)+paymentLog(o)+card(
      actions(
        !p.removed ? a("Order chat", "chat", "messages-square") : "",
        a("Refresh", "refresh", "refresh-cw"),
      ) +
        (s === "Placing"
          ? "Place by " +
            time(o.placeBy) +
            (o.placeBy < now() ? " · Overdue. Report if unresolved." : "")
          : "") +
        (buy && !p.removed
          ? `${!h?payeeNote(o):""}<h3>Quote v${o.version} · ${money(o.bill)}</h3><p>${now()>=o.deadline?"Window closed":"Approve and pay by"} · ${time(o.deadline)}. Direct transfer to ${esc(o.pay)}${o.upi?" · "+esc(o.upi):""}. Verify the recipient independently. Payments are not protected.</p>${actions(approvalButtons(o,p), a("Compare solo price", "compare"))}${paymentActions(o,p)}`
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
              : p.reviewedVersion===(o.version||0) ? "" : a("Dispute", "issue", "", "warn")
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
      `<aside class="pickup-bot" role="status">${ic("bot")}<div><b>GateBasket Bot</b><div>Pickup point is: <strong>${esc(O ? O.pickup : G?.pickup) || "Please confirm in chat"}</strong><small>Confirm the meeting point with your group.</small></div></div></aside>` +
      btn("Earlier messages", "earlier") +
        `<div class="chat">${msgs.map(bubble).join("") || ""}</div>` +
        form(
          "send",
          '<small id="reply">' +
            esc(reply) +
            "</small>" +
            field("body", "Message", "", "text", true, 'maxlength="700"'),
          "Send",
        ),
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
    (o.items.length?o.items.map(l=>row('<span>'+esc(l.label)+' × '+esc(l.qty)+'</span>',money(l.total,o.currency))).join(''):'<small>No retained personal items.</small>')+'</details>').join('')||empty('No orders in this view.'))+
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
   "<p>Buyers see these details. Sign back in and confirm within 15 minutes. Finish any active collections first.</p>","Sign in again to save")+"</details>");
}
function account() {
  return (
    '<h1>Account</h1><div class="grid">' +
    card(
      "<h2>" +
        esc(M.email) +
        "</h2>" +
        form(
          "profile",
          field("name", "Display name", M.name) +
            field("language", "Preferred language", M.language || "English") +
            field("area", "Area", M.area, "text", false),
        ) +
        "<br>" +
        payoutPanel()+actions(
          S.pushKey ? btn(M.push ? "Disable push" : "Enable push", "push") : "",
          btn("Clear check-in","clearLocation"),
          btn("Export data", "export"),
          btn("Sign out everywhere", "logout"),
          btn("Delete account", "deleteAccount", "", "warn"),
        ) +
        (M.block || [])
          .map((i) => btn("Unblock " + i.slice(0, 6), "block", "", "alt", i))
          .join(""),
    ) +
    card(
      reviewQueue() + "<h2>Support & appeals</h2>" +
        btn("New report", "report", "", "alt", "General") +
        S.cases
          .map(
            (c) =>
              `<div class="entry"><small>${esc(c.ref)}</small><p>${esc(c.body)}</p><b>${esc(c.answer || "Awaiting review")}</b>${S.admin ? btn("Respond", "answer", "", "alt", c.id) : btn("Appeal", "report", "", "alt", c.id)}</div>`,
          )
          .join(""),
    ) +
    '</div><div class="pad" id="order-history">' + completedHistory() + "</div>"
  );
}
function fields(a, v) {
  let until = field(
      "until",
      "Cutoff",
      date(now() + 30 * 60000),
      "datetime-local",
    ),
    slot =
      field(
        "start",
        "Pickup from",
        date(now() + 45 * 60000),
        "datetime-local",
      ) +
      field("end", "Pickup until", date(now() + 90 * 60000), "datetime-local"),
    store = field("store", "Delivery app or store", v || "Blinkit"),
    l = O?.lines.find((l) => l.id === v);
  switch (a) {
    case "newOrder":
      return (
        store +
        cash("target", "Free delivery target", 200) +
        field("limit", "People including you", 8, "number") +
        until +
        slot +
        "<p>Pickup at " +
        esc(G.pickup) +
        ". Shared fees split equally between buyers.</p>"
      );
    case "request":
      return (
        field("label", "Item, pack size and quantity") +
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
        field("label", "Item and pack size", l?.label) +
        field("qty", "Quantity", l?.qty || 1, "number") +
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
        field("eta", "Arrival time") +
        '<label>Redacted receipt details<textarea name="receipt" required maxlength="1500"></textarea></label>'
      );
    case "reschedule":
      return field("eta", "Revised pickup time");
    case "collect":
      return field("code", "Buyer’s collection code");
    case "credit":
      return cash("amount", "Expected merchant refund");
    case "compare":
      return cash("solo", "Solo price including all fees");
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
  if(a==="preparePayout"){
    if(!confirm("Sign out on all devices? Sign back in with the same account, then open Account to confirm the receiving ID."))return;
    await api(a,d);location.replace("/");return;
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
  if(a==="openUPI"){
    const t=O.people[M.id].attempt;
    if(!t || now()>=O.deadline)return toast("Window closed. Check your bank and close this dialog.");
    const uri=upiLink(O,t);
    dlg.close();dlg.innerHTML="";location.assign(uri);return;
  }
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
    gid = O.gid;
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
        esc(o.slot) +
        "</p><p>Distance to other participants is unverified. Only join if you can reach this pickup window. You will approve your final share before paying directly.</p>" +
        form(
          "joinOrder",
          field(
            "availableFrom",
            "I can collect from",
            date(o.start || now()),
            "datetime-local",
          ) +
            field(
              "availableTo",
              "Until",
              date(o.end || now() + 3600000),
              "datetime-local",
            ),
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
  if (a === "alerts") {
    api("read").catch(()=>toast("Could not mark notifications as read."));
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
      deadlines +
        (S.alerts
          .map(
            (x) =>
              '<div class="entry">' +
              esc(x.body) +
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
          request: "Request an item",
          create: "Create a circle",
          quote: "Enter final bill",
          sent: "Record transfer",
          placed: "Confirm purchase",
        }[a] || a,
        form(a, html, "Continue", v),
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
  for (let k of ["qty", "limit", "radius", "minutes"])
    if (k in d) d[k] = Number(d[k]);
  for (let k of [
    "total",
    "target",
    "max",
    "amount",
    "solo",
  ])
    if (k in d) d[k] = Math.round(Number(d[k]) * unit());
  for (let k of ["start", "end", "until", "availableFrom", "availableTo"])
    if (d[k]) d[k] = new Date(d[k]).getTime();
  if (d.start) {
    if (d.start < d.until || d.end <= d.start)
      throw Error("Choose a pickup window after the cutoff");
    d.slot = time(d.start) + " – " + time(d.end);
  }
  if (a === "compare") {
    let gap = d.solo - O.people[M.id].due;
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
    if(!confirm("There is already an active "+d.store+" cart in this circle. Create another one anyway?"))return;
    r=await api(a,{...payload,confirmDuplicate:r.duplicate});
    if(r.duplicate)return toast("The active cart changed. Review orders before continuing.");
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
    oid = r.oid || v;
    page = "Orders";
  }
  if (a === "withdraw") oid = "";
  dlg.close();
  reply = "";
  await refresh();
  if (a === "create" && d.anchor && !r.anchored) toast("Circle created. GPS was too imprecise, so its distance is unverified.");
  if((a==="startTransfer" || (a==="approve" && d.autoQR)) && O?.people[M.id]?.attempt)showPayment(O);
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
 const t=e.target.closest("[data-a]");
 if(t)act(t.dataset.a,t.dataset.v,null,t);
};
document.onsubmit=e=>{
 e.preventDefault();
 const t=e.target;
 act(t.dataset.action,t.dataset.v,Object.fromEntries(new FormData(t)),e.submitter||t.querySelector("button"));
};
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
    !document.hidden &&
    !dlg.open && !document.querySelector("#gate-help[open]") &&
    (room || (!$("input:focus") && !$("textarea:focus") && !$("#search") && !$("form input")?.value && page !== "Account"))
  )
    syncView();
}, 10000);
