(()=>{
 const key="gatebasket-theme";
 function apply(mode){
  const dark=mode==="dark";
  document.documentElement.dataset.theme=dark?"dark":"light";
  const meta=document.querySelector('meta[name="theme-color"]');
  if(meta)meta.content=dark?"#000000":"#ffffff";
  const button=document.getElementById("switch-theme");
  if(button){
   button.setAttribute("aria-pressed",String(dark));
   button.title=dark?"Switch to white background":"Switch to black background";
   button.querySelector("span").textContent=dark?"Light":"Dark";
  }
 }
 let saved;
 try{saved=localStorage.getItem(key)}catch{}
 apply(saved || (matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"));
 window.addEventListener("storage",e=>{if(e.key===key)apply(e.newValue)});
 document.addEventListener("DOMContentLoaded",()=>{
  const bar=document.createElement("div");
  bar.className="gb-tools";
  bar.innerHTML='<button type="button" class="alt" id="switch-theme" aria-label="Dark mode"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path fill="currentColor" d="M12 3a9 9 0 0 0 0 18Z"/></svg><span></span></button>';
  if(document.getElementById("root"))bar.insertAdjacentHTML("beforeend",'<button type="button" id="ask-gate"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M5 18H3V4h18v14h-9l-6 4v-4Z"/><path d="M7 9h10M7 13h6"/></svg>Ask GateBasket</button>');
  document.body.prepend(bar);
  apply(document.documentElement.dataset.theme);
  bar.querySelector("#switch-theme").onclick=()=>{
    const mode=document.documentElement.dataset.theme==="dark"?"light":"dark";
    apply(mode);
    try{localStorage.setItem(key,mode)}catch{}
  };
 });
})();
