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
  brand = `<div class="brand">${ic("shopping-basket")}CartCircle</div>`;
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
  const {google,otp,testSender}=window.ccAuth;
  const emailForm=form("login",field("name","Display name","","text",true,'maxlength="35"')+field("email","Email address","","email")+agreementFields(),"Send sign-in code");
  const email=otp ? (testSender ? "<p>Email codes are limited to the operator during testing.</p>" : "")+emailForm : "";
  const options=(google ? '<p>Use a verified Gmail account. Your Google name becomes your display name on first sign-in.</p>'+form("googleStart",agreementFields(),"Continue with Google") : "")+
    (google && otp ? '<details class="pad"><summary>Sign in with an email code</summary>'+email+'</details>' : email);
  const content=pin!==undefined ? `<h2>Check your email</h2><p>Enter the code for ${esc(auth.email)}.</p>${pin?badge("Local demo code: "+pin):""}${form("verify",field("pin","Six-digit code","","text",true,'autocomplete="one-time-code" inputmode="numeric" maxlength="6" pattern="[0-9]{6}"'),"Sign in")}${btn("Change email","restart")}` :
    `<div class="tag" style="color:#175">Neighbourhood shopping</div><h2>Join your circle</h2>${options || "Sign-in is temporarily unavailable."}`;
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
  if(room && !oid && !G?.allowed){room="";page="Home"}
}
function editing(){
  return dlg.open || !!document.querySelector("input:focus,textarea:focus,select:focus,button:active") ||
    !!document.querySelector('[name="body"]')?.value || !!reply ||
    (page==="Circles" && ($('[name="query"]')?.value??filter)!==filter);
}
async function refresh(quiet=false, signal){
  const ticket=generation;
  const [data,chatData]=await Promise.all([
    api("state",{},signal), room ? api("messages",{},signal).catch(e=>{if(e.status===403||e.status===404)return {denied:true,messages:[]};throw e}):null
  ]);
  if(ticket!==generation || (quiet && (busy || document.hidden)))return;
  if(chatData?.denied){room=reply="";msgs=[];page="Orders";quiet=false;toast("Chat access has changed.");}
  if(quiet && editing()){
    if(room && chatData && !dlg.open && $(".chat")){
      msgs=chatData.messages;
      const shell=document.createElement("template");
      shell.innerHTML=chat();
      const list=$(".chat");
      list.replaceChildren(...shell.content.querySelector(".chat").childNodes);
      icons();list.scrollTop=list.scrollHeight;
    }
    return;
  }
  if(M && M.id!==data.me.id){location.replace("/");return;}
  S=data;M=S.me;offset=S.server-Date.now();
  applySelection();
  if(room && chatData)msgs=chatData.messages;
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
  msgs=[];
  render();
  window.scrollTo(0,0);
  syncView();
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
        p === page ? "alt" : "plain",
        p,
      ),
    )
    .join("");
  root.innerHTML = `<header><div class="bar">${brand}<nav>${nav}</nav><div class="actions">${check()}${btn(String(S.alerts.filter((x) => !x.seen).length || ""), "alerts", "bell", "plain")}</div></div></header><main>${room ? chat() : O ? detail() : page === "Home" ? home() : page === "Circles" ? circles() : page === "Orders" ? orders() : account()}</main>`;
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
function orderCard(o) {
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
function orders() {
  return (
    row("<h1>My orders</h1>", btn("Refresh", "refresh", "refresh-cw")) +
    '<div class="grid pad">' +
    (S.orders
      .filter((o) => o.joined)
      .map(orderCard)
      .join("") || empty("Orders you join will appear here.")) +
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
            `<p>${esc(g.area)} · ${g.count} members · ${g.band ? "GPS estimate within " + g.band + " m" : "Distance unverified"}</p><p>${esc(g.access)}</p><small>${esc(g.rules)} · ${esc(g.tz)} · ${g.currency}</small>` +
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
  if(o.excluded)return row(a("Orders","nav","arrow-left","plain","Orders"),badge("Excluded"))+card(
    "<h2>"+esc(o.store)+"</h2><p>Your items were removed. Refund outstanding: "+money(p.paid)+"</p>"+
    actions(p.refunding?a("Confirm refund received","refundOk"):"",s!=="Closed"?(p.issue?a("Resolve my issue","resolve"):a("Dispute","issue")):"",a("Contact reviewer","report","","alt",o.id)));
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
          ? a("Record purchase", "placed", "receipt", "") + a("Requote", "back")
          : "",
        s === "Placed" ? a("Mark arrived", "arrive", "package-check", "") : "",
        placed ? a("Change ETA", "reschedule") : "",
        pickup || s === "Cancelled" ? a("Close & settle", "close") : "",
        !["Closed", "Cancelled"].includes(s)
          ? a("Send reminder", "remind")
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
 ${m.sent ? "Transfer sent · " + money(m.sent) + " · " + esc(m.reference) : ""}
 ${m.pending ? "Merchant refund pending · " + money(m.pending) : ""}
 ${m.refunding ? "Refund sent · " + money(m.refunding) : m.paid > m.due ? "Refund owed · " + money(m.paid - m.due) : ""}
 ${m.collector ? "Collector · " + esc(m.collector) : ""}
 ${actions(h && m.sent ? a("Confirm received", "received", "", "", i) + a("Not found", "rejectPayment", "", "warn", i) : "", h && i !== M.id && m.paid > m.due && !m.refunding ? a("Mark refund sent", "refund", "", "alt", i) : "", h && placed && !m.removed ? (m.pending ? a("Credit received", "creditReceived", "", "alt", i) : a("Missing item", "credit", "", "alt", i)) : "", h && pickup && !m.collected && !m.removed ? a("Check code", "collect", "", "", i) : "", h && i !== M.id && !m.removed && (locked || buy) ? a("Exclude", "exclude", "", "warn", i) : "")}</div>`;
  return (
    row(a("Orders", "nav", "arrow-left", "plain", "Orders"), badge(s)) +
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
          !h && (open || locked || buy)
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
    card(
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
          ? `<h3>Quote v${o.version} · ${money(o.bill)}</h3><p>Approve by ${time(o.deadline)}. Direct transfer to ${esc(o.pay)}. Verify the recipient independently. Payments are not protected.</p>${actions(!p.approved ? a("Approve " + money(p.due), "approve", "", "") : "", !h && p.approved && p.paid < p.due && !p.sent ? a("I sent " + money(p.due - p.paid), "sent", "", "") : "", a("Compare solo price", "compare"))}`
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
              : a("Dispute", "issue", "", "warn")
            : "",
          a("Contact reviewer", "report", "", "alt", o.id),
        ),
    ) +
    "</div></div>"
  );
}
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
      `<aside class="pickup-bot" role="status">${ic("bot")}<div><b>CartCircle Bot</b><div>Pickup point is: <strong>${esc(O ? O.pickup : G?.pickup) || "Please confirm in chat"}</strong><small>Confirm the meeting point with your group.</small></div></div></aside>` +
      btn("Earlier messages", "earlier") +
        `<div class="chat">${msgs.map((m) => `<div class="bubble ${m.uid === M.id ? "mine" : ""}"><b>${esc(m.name)}</b> <small>${time(m.stamp)}</small><br><small>${esc(m.reply)}</small><p>${esc(m.body)}</p>${actions(btn("Reply", "reply", "", "plain", m.id), m.uid !== M.id ? btn("Block", "block", "", "plain", m.uid) + btn("Report", "report", "", "plain", room + "/" + m.id) : "", G?.owner && !O ? btn("Delete", "removePost", "", "warn", m.id) : "")}</div>`).join("") || ""}</div>` +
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
        actions(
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
      "<h2>Support & appeals</h2>" +
        btn("New report", "report", "", "alt", "General") +
        S.cases
          .map(
            (c) =>
              `<div class="entry"><small>${esc(c.ref)}</small><p>${esc(c.body)}</p><b>${esc(c.answer || "Awaiting review")}</b>${S.admin ? btn("Respond", "answer", "", "alt", c.id) : btn("Appeal", "report", "", "alt", c.id)}</div>`,
          )
          .join(""),
    ) +
    "</div>"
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
        (M.exp>now()?'<label class="choice"><input type="checkbox" name="anchor" value="yes"><span>Include in GPS discovery using my current check-in (only if I am at the pickup point).</span></label>':"<p class='sub'>GPS is optional. People can find this circle by name or invitation.</p>") +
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
      return (
        "<p>Use merchant prices after item discounts and tax. Enter zero for unavailable items. A new quote resets approvals.</p>" +
        O.lines
          .map((l) => cash(l.id, l.qty + " × " + l.label, l.total / unit()))
          .join("") +
        cash("discount", "Basket discount", 0) +
        cash("fees", "Delivery and shared fees", 0) +
        cash("bill", "Actual checkout total") +
        field("pay", "Recipient name and transfer address", O.pay) +
        field("minutes", "Approval period in minutes", 10, "number")
      );
    case "sent":
      return field("reference", "Transfer reference (never enter a PIN)");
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
    case "issue":
      return field("body", "Describe the issue. Omit private payment details.");
  }
}
async function run(a, v = "", d = null) {
  if (a === "dismiss") return dlg.close();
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
    if (a === "choose") {
      gid = localStorage.gid = v;
      page = "Home";
    } else page = v;
    oid = room = reply = "";
    gid = localStorage.gid || gid;
    if (page === "Chat") {
      if (!G?.allowed) {
        page = "Circles";
        toast("Join a circle first");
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
    room = oid;
    return showView();
  }
  if (a === "earlier") {
    if (msgs.length) {
      let old = (await api("messages", { before: msgs[0].id })).messages;
      msgs = old.concat(msgs);
      render();
      $(".chat").scrollTop = 0;
    }
    return;
  }
  if (a === "reply") {
    let m = msgs.find((m) => m.id === v);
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
          ((o.status === "Open" && o.until - now() < 600000) ||
            (o.status === "Placing" && o.placeBy < now()) ||
            (o.status === "Collecting" && o.deadline < now())),
      )
      .map((o) =>
        row(
          "<b>" +
            esc(o.store) +
            " · " +
            (o.status === "Open"
              ? o.until < now()
                ? "Cutoff reached"
                : "Closing soon"
              : "Deadline passed") +
            "</b>",
          btn("Review", "alertOrder", "", "alt", o.id),
        ),
      )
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
      "<p>Use GPS for nearby search (up to 900 m), search manually, or skip location. GPS is never required to use your circle.</p>" +
        (M.exp>now()?btn("Clear check-in","clearLocation"):"") +
        actions(btn("Manual search","manual","search"),btn("Skip location","skipLocation")) + form("gps", radios(), "Use current location",v) +
        (S.local ? btn("Use demo campus", "demo", "map-pin","alt",v) : "") +
        "<details><summary>Use an on-site code</summary>" +
        form(
          "zone",
          field("zone", "Zone ID") + field("pin", "Current code") + radios(),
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
    link.download = "CartCircle.json";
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
          quote: "Confirm checkout prices",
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
    let p = O.people[M.id],
      cap = O.lines.filter(l=>l.uid===M.id).reduce((s, l) => s + l.max, 0);
    if (p.due > cap) {
      if (!confirm("Above your limit. Approve " + money(p.due) + " anyway?"))
        return;
      d.override = true;
    }
  }
  for (let k of ["qty", "limit", "radius", "minutes"])
    if (k in d) d[k] = Number(d[k]);
  for (let k of [
    "total",
    "target",
    "max",
    "bill",
    "fees",
    "discount",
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
  if (a === "quote") {
    d.prices = {};
    for (let l of O.lines)
      d.prices[l.id] = Math.round(Number(d[l.id]) * unit());
  }
  if (a === "joinOrder") {
    d.oid = v;
    d.rev = S.orders.find((o) => o.id === v).rev;
  }
  if (a === "send") d.reply = reply;
  if (["join", "leave"].includes(a)) d.gid = v;
  let r = await api(a, {
    ...d,
    who: v,
    line: v,
    mid: v,
    rid: v,
    ref: v,
    case: v,
  });
  if(a==="send" && r.message){
    reply="";
    msgs.push(r.message);
    render();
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
    !dlg.open &&
    !$("input:focus") &&
    !$("textarea:focus") &&
    !$("#search") &&
    !$("form input")?.value &&
    page !== "Account" &&
    !$(".chat")?.matches(":hover")
  )
    syncView();
}, 10000);
