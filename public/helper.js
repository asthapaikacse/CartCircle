// Local help only. No request, persistence, community chat or payment commands.
function gateAnswer(input,ctx={}){
 const q=input.toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
 const reply=(text,section)=>({text,section:ctx.signed?section:undefined});
 if(/\b(delete|erase|remove|close) (my )?(account|profile)\b/.test(q))return reply("In Account, select Delete account. Resolve payments, close or withdraw from orders and leave your circles first. If you’re stuck, use New report.","Account");
 if(/\b(resolve|finish|close|settle|complete|clear)\b/.test(q)){
  const o=ctx.order;
  if(!o)return reply("Go to Orders → View order, then tap the robot and choose Resolve order. For a personal dispute, select Resolve my issue only after the problem is fixed.","Orders");
  const me=o.people?.[ctx.uid];
  if(me?.issue)return reply("Once your issue is fixed, select Resolve my issue in the order. If it remains unresolved, use Contact reviewer. Resolving an issue does not confirm payment or close the order.");
  const host=o.host===ctx.uid;
  const steps={
   Open:"Choose Lock cart when items are ready. If the order is no longer needed, choose Cancel order.",
   Locked:"Choose Prepare quote and enter the final store bill, or Cancel order if you are not buying.",
   Collecting:o.ready?"Choose Claim checkout and place the order once at the store.":"Check each member’s approval and balance. Confirm received only after checking your bank. Resolve disputes or refunds before Claim checkout. You can cancel before checkout once pending transfers are reconciled.",
   Placing:"Check the store’s order history first. If purchased, use Record purchase. Only if no purchase was made, choose I did not place this order to return to Locked.",
   Placed:"Wait for delivery, then select Mark arrived.",
   Pickup:"Use Check code when each member collects their items, including yourself if you ordered. Settle any outstanding refunds, credits or disputes, then select Close & settle.",
   Cancelled:"Return outstanding refunds and select Mark refund sent. Buyers must confirm receipt. Resolve disputes and refresh to archive, or use Close & settle when available."
  };
  const buyer=me?.refunding?"Check your bank before choosing Confirm refund received.":o.status==="Pickup"?"Show the organiser your collection code at pickup. The organiser closes the order.":o.status==="Collecting"?"Review your share and approval. If a transfer is pending, check your bank before trying again. Only the organiser can close the order.":"Only the organiser can close or cancel the order. Contact them in order chat or use Contact reviewer for an unresolved issue.";
  return reply(o.status+" · "+(host?steps[o.status]||"Check Account → Order history.":buyer));
 }
 if(/\b(otp|pin|password|sign in|login|log in|gmail|google|verification code)\b/.test(q))return reply("Use a verified Gmail account and accept the terms and privacy notice. If email codes are enabled, you can also sign in with a code. Never share a PIN, password or code here.");
 if(/\b(theme|dark|white|black|light|night)\b/.test(q))return reply("Tap the sun for Light mode or the moon for Dark mode beside the bell. On the sign-in page, look at the top right. Your choice is saved on this device.");
 if(/\b(refund|refunds|dispute|debited|not found|paid twice|failed|pending|fraud|money deducted|stuck payment)\b/.test(q))return reply("If money was debited or is pending, check your bank before trying again. In the order, report a successful transfer or open a dispute. For a refund, confirm receipt only after the credit appears. For member requests, check Orders → Payments.","Orders");
 if(/\b(qr|upi|scan|pay|payment|payments|owe|owed|paisa|paise)\b/.test(q))return reply("For a shared order, the organiser saves a UPI ID in Account → Receive money, then enters only the final bill. Choose Approve & show QR to see your own amount. Verify the recipient before paying. For a separate request, open Orders → Payments.","Orders");
 if(/\b(cost|fees|fee|share|discount|split|bill|price|amount)\b/.test(q))return reply("Enter the final bill once. Net savings are split by item value and net extras equally among shoppers with items. The QR also deducts confirmed payments. Review the quote before approving.","Orders");
 if(/\b(history|past|previous|completed|expired|cancelled|canceled|archive|old orders?)\b/.test(q))return reply("Account → Order history has filters for completed, cancelled, expired and excluded orders. Unresolved payments and pickups stay in Orders.","Account");
 if(/\b(pick ?up|collect|collection|meet|landmark|kahan)\b/.test(q)){
  const point=ctx.order?.pickup || ctx.pickup;
  return reply(point?"The pickup point for "+(ctx.order?.pickup?"this order":"your selected circle")+" is "+point+". Check the latest time in Orders.":"Open your circle chat to see the pickup reminder. The order also shows the agreed time and meeting point.",ctx.order?"Orders":"Circles");
 }
 if(/\b(cancel|withdraw|leave order)\b/.test(q))return reply("Open your order. Organisers can cancel before checkout. Buyers can withdraw while eligible. Resolve any payments first. If the store already has the order, check with the organiser.","Orders");
 if(/\b(stuck|placing|locked|status|my orders?|active|where is my order)\b/.test(q)){
  const o=ctx.order;
  const advice={Open:"Add your items before cutoff.",Locked:"The organiser can prepare a quote.",Collecting:"Review the quote and check any outstanding balance.",Placing:"Check the store before ordering again.",Placed:"Check the ETA with the organiser.",Pickup:"Meet at the public pickup point.",Cancelled:"Check for a pending refund."};
  return reply(o?o.store+" is marked "+o.status+". "+(advice[o.status]||"Check the order details."):ctx.signed?"You have "+ctx.count+" active or unresolved orders in the current view. Open an order and ask again for its status.":"Sign in and open Orders to check your carts.","Orders");
 }
 if(/\b(location|gps|nearby|radius|distance)\b/.test(q))return reply("GPS is optional. In Circles, use Manual search or My circles only. Nearby GPS uses a maximum of 900 m. Some chats require a fresh check-in or an on-site code.","Circles");
 if(/\b(chat|message|messages|reply)\b/.test(q))return reply("Select a joined circle, then Chat. For a location-based circle, check in first. Use Reply beneath a message to keep the conversation together.","Circles");
 if(/\b(circle|circles|group|community|join|invite|hostel)\b/.test(q))return reply("Open Circles and search for your hostel, PG or area. Choose Join, request approval, or create a circle with a public pickup point.","Circles");
 if(/\b(order|cart|buy|item|items|delivery|blinkit|zepto)\b/.test(q))return reply("Choose a circle. On Home, open a live cart or select Start order. Add your items, quantity and maximum price. The organiser places the purchase separately with the store.","Home");
 if(/\b(report|bug|support|complaint|block|human|contact)\b/.test(q))return reply("For a private ticket, sign in and go to Account → Support & appeals → New report. To report or block a chat participant, use the controls under their message. I don’t send reports.","Account");
 return reply("I can help with circles, orders, pickup, QR payments, refunds and account settings. Try “Where is my pickup?” or choose a topic below.");
}
document.addEventListener("DOMContentLoaded",()=>{
 const trigger=document.getElementById("ask-gate");
 if(!trigger)return;
 const panel=document.createElement("dialog");
 panel.id="gate-help";
 panel.setAttribute("aria-labelledby","gate-title");
 document.body.append(panel);
 panel.addEventListener("close",()=>{panel.replaceChildren();trigger.focus()});
 trigger.onclick=()=>{
  if(busy || dlg.open)return;
  const user=M?.id;
  panel.innerHTML=`<div class="row"><h2 id="gate-title">Ask GateBasket</h2><button type="button" class="plain" aria-label="Close help">Close</button></div>
  <small>Built-in help · No AI service. Messages clear when you close.</small>
  <div class="help-log" role="log" aria-live="polite"></div>
  <div class="help-topics"></div>
  <form autocomplete="off"><input type="text" aria-label="Ask a question" placeholder="Ask about GateBasket…" maxlength="240" required><button>Send</button></form>`;
  const log=panel.querySelector(".help-log"),box=panel.querySelector("input");
  panel.querySelector(".plain").onclick=()=>panel.close();
  function message(value,mine=false){
   const node=document.createElement("div");
   node.className=mine?"bubble mine":"bubble";
   node.textContent=value;log.append(node);
   while(log.children.length>32)log.firstChild.remove();
   log.scrollTop=log.scrollHeight;
   return node;
  }
  function ask(value){
   if(!value.trim())return;
   if(user!==M?.id){panel.close();return;}
   box.value="";
   if(/\d{4,}|@|https?:|\b(my pin is|my password is)\b/i.test(value)){
    message("Leave out codes, contact details and payment references. Ask in general terms.");return;
   }
   message(value,true);
   const answer=gateAnswer(value,{signed:!!user,uid:user,count:S?.orders.filter(o=>o.joined&&o.status!=="Closed").length||0,order:O?.joined&&!O.excluded?O:null,pickup:G?.member?G.pickup:null});
   const node=message(answer.text);
   if(answer.section){
    const go=document.createElement("button");
    go.type="button";go.textContent="Open "+answer.section;
    go.onclick=()=>{if(user!==M?.id)return panel.close();panel.close();act("nav",answer.section,null,null)};
    node.append(go);
   }
   log.scrollTop=log.scrollHeight;
  }
  message("What would you like help with? Please leave out private details and payment codes.");
  for(const label of user?["Resolve order","My orders","Pickup","QR payments","Refunds","History","Support"]:["Sign in","Join a circle","Start an order","Location","Support"]){
   const b=document.createElement("button");b.className="alt";b.textContent=label;b.onclick=()=>ask(label);panel.querySelector(".help-topics").append(b);
  }
  panel.querySelector("form").onsubmit=e=>{e.preventDefault();e.stopPropagation();ask(box.value)};
  panel.showModal();
 };
 window.addEventListener("pagehide",()=>{if(panel.open)panel.close()});
});
