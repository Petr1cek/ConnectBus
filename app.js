try{if(localStorage.getItem("cb-theme")==="dark")document.documentElement.dataset.theme="dark"}catch(e){}
document.addEventListener("DOMContentLoaded",function(){
  const root=document.documentElement, tb=document.getElementById("theme");
  if(!tb) return;
  const SUN='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4.5"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/></svg>';
  const MOON='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/></svg>';
  function paint(){const d=root.dataset.theme==="dark";tb.innerHTML=d?SUN:MOON;const l=d?"Přepnout na světlý režim":"Přepnout na tmavý režim";tb.setAttribute("aria-label",l);tb.title=l;tb.setAttribute("aria-pressed",d)}
  tb.onclick=function(){
    const d=root.dataset.theme!=="dark";
    if(d)root.dataset.theme="dark";else delete root.dataset.theme;
    try{localStorage.setItem("cb-theme",d?"dark":"light")}catch(e){}
    paint();
  };
  paint();
});
