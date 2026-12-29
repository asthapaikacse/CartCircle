(()=>{
 const key="gatebasket-theme";
 let toggle;
 function apply(mode){
  const dark=mode==="dark";
  document.documentElement.dataset.theme=dark?"dark":"light";
  const meta=document.querySelector('meta[name="theme-color"]');
  if(meta)meta.content=dark?"#000000":"#ffffff";
  if(toggle){
   toggle.title=dark?"Switch to Light mode":"Switch to Dark mode";
   toggle.setAttribute("aria-label",toggle.title);
  }
 }
 let saved;
 try{saved=localStorage.getItem(key)}catch{}
 apply(saved || (matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"));
 window.addEventListener("storage",e=>{if(e.key===key)apply(e.newValue)});
 document.addEventListener("DOMContentLoaded",()=>{
  const root=document.getElementById("root");
  toggle=document.createElement("button");
  toggle.type="button";
  toggle.className="plain";
  toggle.id="switch-theme";
  toggle.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><g class="sun"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></g><path class="moon" d="M21 13A9 9 0 0 1 11 3a7.3 7.3 0 0 0 10 10Z"/></svg>';
  apply(document.documentElement.dataset.theme);
  toggle.onclick=()=>{
    const mode=document.documentElement.dataset.theme==="dark"?"light":"dark";
    apply(mode);
    try{localStorage.setItem(key,mode)}catch{}
  };
  function position(){
    const bell=root?.querySelector('header [data-a="alerts"]');
    if(bell){
      bell.setAttribute("aria-label","Notifications"+(bell.textContent.trim()?" ("+bell.textContent.trim()+")":""));
      const loc=root.querySelector('header [data-a="location"]');
      if(loc){loc.title=loc.textContent;loc.setAttribute("aria-label",loc.textContent)}
      bell.before(toggle);
    }else document.body.prepend(toggle);
  }
  position();
  if(!root)return;
  // The app replaces the entire header on navigation and refresh.
  new MutationObserver(position).observe(root,{childList:true});
  document.body.insertAdjacentHTML("beforeend",'<button type="button" id="ask-gate" title="Ask GateBasket" aria-label="Ask GateBasket" aria-haspopup="dialog" aria-controls="gate-help"><svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M16 5v4M3 16v5m26-5v5"/><circle cx="16" cy="4" r="2" fill="#d5f581" stroke="none"/><rect x="6" y="9" width="20" height="18" rx="6"/><path d="M12 15v2m8-2v2m-7 5q3 2 6 0"/></svg></button>');
 });
})();
