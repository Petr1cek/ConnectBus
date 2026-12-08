// Adresa Apps Script webové aplikace pro přihlášení a ukládání (viz apps-script/NAVOD.md). Prázdné = přihlášení vypnuto.
window.CB_API="https://script.google.com/macros/s/AKfycbyJ7keBjtldtUMM0Wdf4ufYY5QuKE6VhvTQX-9hDFVPefjXsHk2-IO3SbtX9Xhb6BcI/exec";
// Pořadí (kurzy) provozovny: "XL4, 370/1 (Po-Pá), 370/2 (So Ne)". Bez závorky = jezdí každý den. Státní svátek se počítá jako neděle.
// Staré zápisy (PD) = Po-Pá, (SN) = So Ne a dřívější "Sv" (= Ne) se čtou dál.
window.cbOrders=(function(){
  var CODES=["po","ut","st","ct","pa","so","ne"], LABELS=["Po","Út","St","Čt","Pá","So","Ne"];
  var strip=function(s){return String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"")};
  function splitTop(text){
    var out=[],cur="",dp=0,s=String(text||""),i,ch;
    for(i=0;i<s.length;i++){ch=s.charAt(i);
      if(ch==="(")dp++;else if(ch===")")dp=Math.max(0,dp-1);
      if(ch===","&&dp===0){out.push(cur);cur=""}else cur+=ch}
    out.push(cur);
    return out.map(function(x){return x.trim()}).filter(Boolean);
  }
  function parseDays(r){
    var t=strip(r).replace(/\s*[-–—]\s*/g,"-"), set={};
    if(/\bpd\b|pracovn|vsedni/.test(t)) [0,1,2,3,4].forEach(function(i){set[CODES[i]]=1});
    if(/\bsn\b|vikend|svat/.test(t)) [5,6].forEach(function(i){set[CODES[i]]=1});
    t=t.replace(/(^|[^a-z])sv($|[^a-z])/g,"$1ne$2");
    t.split(/[\s,;+\/]+/).forEach(function(tok){
      var m=/^([a-z]{2})-([a-z]{2})$/.exec(tok), a, b, i;
      if(m){a=CODES.indexOf(m[1]);b=CODES.indexOf(m[2]);if(a>=0&&b>=a)for(i=a;i<=b;i++)set[CODES[i]]=1}
      else if(CODES.indexOf(tok)>=0) set[tok]=1;
    });
    var days=CODES.filter(function(c){return set[c]});
    return (days.length&&days.length<CODES.length)?days:null;      // null = každý den
  }
  function parse(text){
    return splitTop(text).map(function(tok){
      var m=/^(.*?)\s*\((.*)\)\s*$/.exec(tok), name=(m?m[1]:tok).trim();
      return {name:name,days:m?parseDays(m[2]):null};
    }).filter(function(o){return o.name});
  }
  function daysText(days){
    if(!days||days.length>=CODES.length) return "";
    var out=[],i=0,j;
    while(i<days.length){
      var a=CODES.indexOf(days[i]); j=i;
      while(j+1<days.length&&CODES.indexOf(days[j+1])===CODES.indexOf(days[j])+1) j++;
      out.push(j-i>=2?LABELS[a]+"-"+LABELS[CODES.indexOf(days[j])]:days.slice(i,j+1).map(function(c){return LABELS[CODES.indexOf(c)]}).join(" "));
      i=j+1;
    }
    return out.join(" ");
  }
  function serialize(list){
    return list.map(function(o){var d=daysText(o.days);return o.name+(d?" ("+d+")":"")}).join(", ");
  }
  return {CODES:CODES,LABELS:LABELS,parse:parse,serialize:serialize,daysText:daysText,
    allows:function(o,code){return !o.days||o.days.indexOf(code)>=0},
    label:function(code){return LABELS[CODES.indexOf(code)]}};
})();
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

  // ===== Přihlášení =====
  const KEY="cb-auth";
  const read=()=>{try{return JSON.parse(sessionStorage.getItem(KEY)||"null")}catch(e){return null}};
  window.cbAuth={
    get:read,
    clear(silent){try{sessionStorage.removeItem(KEY)}catch(e){} paintLogin(); if(!silent)window.dispatchEvent(new Event("cb-auth-change"))},
    // Stav editace (pamatuje se napříč stránkami, dokud trvá přihlášení v tomto okně prohlížeče)
    editing(){try{return !!read()&&sessionStorage.getItem("cb-edit")==="1"}catch(e){return false}},
    setEditing(v){
      if(!v&&window.cbCanLeaveEdit&&!window.cbCanLeaveEdit()) return;
      try{sessionStorage.setItem("cb-edit",v?"1":"0")}catch(e){}
      paintEdit(); window.dispatchEvent(new Event("cb-edit-change"));
    }
  };
  const PENCIL='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9a2.800 2.800 0 0 0-4-4L4 16z"/><path d="M13.500 6.500l4 4"/></svg>';
  let eb=null;
  function paintEdit(){
    if(!read()){if(eb){eb.remove();eb=null}return}
    if(!eb){
      eb=document.createElement("button"); eb.type="button"; eb.className="theme editbtn"; eb.id="editbtn"; eb.innerHTML=PENCIL;
      eb.onclick=()=>window.cbAuth.setEditing(!window.cbAuth.editing());
      const box=tb.parentNode; box.insertBefore(eb,box.firstChild);
    }
    const on=window.cbAuth.editing(), l=on?"Vypnout editaci":"Zapnout editaci";
    eb.classList.toggle("on",on); eb.setAttribute("aria-pressed",on); eb.setAttribute("aria-label",l); eb.title=l;
  }
  const USER='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8.5" r="4"/><path d="M4.5 20.5c1.2-4 4-6 7.500-6s6.300 2 7.500 6"/></svg>';
  const OUT='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4.5H5.500a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1H9"/><path d="M15 8l4 4-4 4M19 12H9.500"/></svg>';
  const lb=document.createElement("button");
  lb.type="button"; lb.className="theme login"; lb.id="login";
  tb.after(lb);
  function paintLogin(){
    const s=read(), l=s?"Odhlásit se (přihlášen: "+s.user+")":"Přihlásit se";
    lb.innerHTML=s?OUT:USER; lb.setAttribute("aria-label",l); lb.title=l; lb.classList.toggle("on",!!s);
    paintEdit();
  }
  paintLogin();

  const dlg=document.createElement("dialog");
  dlg.className="login-dlg"; dlg.setAttribute("aria-labelledby","login-h");
  dlg.innerHTML='<form id="login-form" novalidate><h2 id="login-h">Přihlášení</h2>'
    +'<label>Přihlašovací jméno<input name="u" autocomplete="username" required></label>'
    +'<label>Heslo<input name="p" type="password" autocomplete="current-password" required></label>'
    +'<p class="login-msg" role="alert"></p>'
    +'<div class="login-btns"><button type="button" class="btn ghost" data-x>Zrušit</button><button type="submit" class="btn primary">Přihlásit se</button></div></form>';
  document.body.appendChild(dlg);
  const form=dlg.querySelector("form"), msg=dlg.querySelector(".login-msg");
  dlg.querySelector("[data-x]").onclick=()=>dlg.close();
  dlg.addEventListener("click",e=>{if(e.target===dlg)dlg.close()});
  lb.onclick=function(){
    if(read()){window.cbAuth.clear();return}
    msg.textContent="";
    form.reset(); dlg.showModal(); form.u.focus();
  };
  form.onsubmit=async function(e){
    e.preventDefault();
    if(!form.u.value.trim()||!form.p.value){msg.textContent="Vyplňte jméno i heslo.";return}
    const btn=form.querySelector(".primary"); btn.disabled=true; msg.textContent="Přihlašuji…";
    try{
      const r=await fetch(window.CB_API,{method:"POST",body:JSON.stringify({action:"login",user:form.u.value,pass:form.p.value})});
      const j=await r.json();
      if(j.ok){
        try{sessionStorage.setItem(KEY,JSON.stringify({user:j.user,token:j.token}));sessionStorage.setItem("cb-edit","0")}catch(_){}
        dlg.close(); paintLogin();
        window.dispatchEvent(new Event("cb-auth-change"));
      } else msg.textContent=j.error==="locked"?"Příliš mnoho pokusů, zkuste to za 10 minut.":"Nesprávné jméno nebo heslo.";
    }catch(err){msg.textContent="Spojení se nepovedlo, zkuste to znovu."}
    btn.disabled=false;
  };
});
