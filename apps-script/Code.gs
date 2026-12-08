/**
 * ConnectBus – přihlášení a ukládání vozového parku do Google tabulky.
 * Skript patří do TÉŽE tabulky (Rozšíření → Apps Script) a nasazuje se jako webová aplikace.
 * Přihlašovací údaje se NEUKLÁDAJÍ do tohoto kódu, ale do Vlastností skriptu (viz NAVOD.md).
 */
const SHEET_GID = 358848920;   // gid listu s vozovým parkem (číslo za "gid=" v adrese tabulky)
const COLS = 9;                // Typ, Ev. č., SPZ, Rok, Provozovna, Nátěr, Stav, Převodovka, Poznámky
const MAX_ROWS = 500;
const DEPOT_SHEET = "Provozovny";   // list s provozovnami (vytvoří se sám, pokud neexistuje)
const MAX_DEPOTS = 50;
const MONTHS_SHEET = "Měsíce výpravy";   // seznam vytvořených měsíců po provozovnách (vytvoří se sám)
const DISPATCH_SHEET = "Výprava";   // list s výpravou (vytvoří se sám): Provozovna | Datum | Evidenční číslo | Pořadí
const DEFAULT_ORDERS = { "nad": "XL4, XR22, XS32, XR23" };   // jednorázové předvyplnění pořadí v listu Provozovny
const TOKEN_SECONDS = 6 * 60 * 60;   // přihlášení platí 6 hodin

function json_(o){ return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function sheet_(){
  const s = SpreadsheetApp.getActiveSpreadsheet().getSheets().find(x => x.getSheetId() === SHEET_GID);
  if (!s) throw new Error("List nenalezen");
  return s;
}
function safeEq_(a, b){
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

// Čtení (veřejné): aktuální data bez zpoždění publikované tabulky
function doGet(e){
  if (e && e.parameter && e.parameter.action === "list"){
    const sh = sheet_(), n = sh.getLastRow();
    const rows = n > 1 ? sh.getRange(2, 1, n - 1, COLS).getDisplayValues() : [];
    return json_({ rows: rows });
  }
  if (e && e.parameter && e.parameter.action === "depots"){
    const sh = depotSheet_(), n = sh.getLastRow();
    const rows = n > 1 ? sh.getRange(2, 1, n - 1, 3).getDisplayValues() : [];
    return json_({ rows: rows });
  }
  if (e && e.parameter && e.parameter.action === "dispatch"){
    const depot = String(e.parameter.depot || "").toLowerCase(), month = String(e.parameter.month || "");
    const sh = dispatchSheet_(), n = sh.getLastRow();
    const all = n > 1 ? sh.getRange(2, 1, n - 1, 4).getDisplayValues() : [];
    const rows = all.filter(r => String(r[0]).toLowerCase() === depot && String(r[1]).indexOf(month) === 0)
                    .map(r => [r[1], r[2], r[3]]);
    return json_({ rows: rows, created: monthCreated_(String(e.parameter.depot || ""), month) });
  }
  return json_({ error: "unknown" });
}

// List „Provozovny“: sloupec A = název, sloupec B = krátký text (více řádků)
function depotSheet_(){
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let s = ss.getSheetByName(DEPOT_SHEET);
  if (!s){
    s = ss.insertSheet(DEPOT_SHEET);
    s.getRange(1, 1, 1, 3).setValues([["Název", "Text", "Pořadí"]]);
    s.getRange(2, 1, 1, 3).setNumberFormat("@").setValues([["NAD", "Oblast: Česká Lípa – Doksy, Mělník – Štětí\nLinky: XL4, XR22, XS32, XR23\nPočet vozidel: zatím 4", DEFAULT_ORDERS.nad]]);
  } else if (!String(s.getRange(1, 3).getValue()).trim()){
    // jednorázová úprava staršího listu: přidání sloupce Pořadí
    s.getRange(1, 3).setValue("Pořadí");
    const n = s.getLastRow();
    if (n > 1){
      const names = s.getRange(2, 1, n - 1, 1).getValues();
      names.forEach((r, i) => {
        const d = DEFAULT_ORDERS[String(r[0]).trim().toLowerCase()];
        if (d) s.getRange(i + 2, 3).setNumberFormat("@").setValue(d);
      });
    }
  }
  return s;
}

function monthsSheet_(){
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let s = ss.getSheetByName(MONTHS_SHEET);
  if (!s){
    s = ss.insertSheet(MONTHS_SHEET);
    s.getRange(1, 1, 1, 4).setValues([["Provozovna", "Měsíc", "Vytvořil", "Vytvořeno"]]);
    s.getRange("A:D").setNumberFormat("@");
  } else if (String(s.getRange(1, 1).getValue()).trim() === "Měsíc"){
    // starší verze (měsíce platily pro všechny provozovny): přidání sloupce Provozovna; prázdná hodnota = všechny provozovny
    s.insertColumnBefore(1);
    s.getRange(1, 1).setValue("Provozovna");
  }
  return s;
}
// měsíc je pro provozovnu vytvořený, pokud je v seznamu (prázdná provozovna = všechny), nebo pokud už pro něj existují záznamy výpravy
function monthCreated_(depot, month){
  depot = String(depot || "").trim().toLowerCase();
  const ms = monthsSheet_(), mn = ms.getLastRow();
  if (mn > 1 && ms.getRange(2, 1, mn - 1, 2).getDisplayValues().some(r => {
    const d = String(r[0]).trim().toLowerCase();
    return String(r[1]).trim() === month && (d === "" || d === depot);
  })) return true;
  const ds = dispatchSheet_(), dn = ds.getLastRow();
  return dn > 1 && ds.getRange(2, 1, dn - 1, 2).getDisplayValues().some(r =>
    String(r[0]).trim().toLowerCase() === depot && String(r[1]).indexOf(month) === 0);
}

function dispatchSheet_(){
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let s = ss.getSheetByName(DISPATCH_SHEET);
  if (!s){
    s = ss.insertSheet(DISPATCH_SHEET);
    s.getRange(1, 1, 1, 4).setValues([["Provozovna", "Datum", "Evidenční číslo", "Pořadí"]]);
    s.getRange("A:D").setNumberFormat("@");
  }
  return s;
}

function doPost(e){
  let d;
  try { d = JSON.parse(e.postData.contents); } catch (_) { return json_({ error: "bad" }); }
  if (d.action === "login") return login_(d);
  if (d.action === "save") return save_(d);
  if (d.action === "saveDepots") return saveDepots_(d);
  if (d.action === "saveDispatch") return saveDispatch_(d);
  if (d.action === "createMonth") return createMonth_(d);
  return json_({ error: "unknown" });
}

function login_(d){
  const users = JSON.parse(PropertiesService.getScriptProperties().getProperty("USERS") || "{}");
  const cache = CacheService.getScriptCache();
  const name = String(d.user || "").trim().toLowerCase().slice(0, 60);
  const fails = Number(cache.get("f_" + name) || 0);
  if (fails >= 5) return json_({ error: "locked" });           // 5 chybných pokusů = 10 minut pauza
  const pass = users[name];
  const ok = typeof pass === "string" && safeEq_(pass, String(d.pass || ""));
  if (!ok){ cache.put("f_" + name, String(fails + 1), 600); return json_({ error: "login" }); }
  cache.remove("f_" + name);
  const token = Utilities.getUuid() + Utilities.getUuid();
  cache.put("t_" + token, name, TOKEN_SECONDS);
  return json_({ ok: true, user: name, token: token });
}

function save_(d){
  const cache = CacheService.getScriptCache();
  const who = cache.get("t_" + String(d.token || ""));
  if (!who) return json_({ error: "auth" });
  if (!Array.isArray(d.rows) || d.rows.length > MAX_ROWS) return json_({ error: "bad" });
  const rows = d.rows.map(r => {
    const out = [];
    for (let i = 0; i < COLS; i++) out.push(String((r && r[i]) == null ? "" : r[i]).slice(0, 200));
    return out;
  });
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = sheet_(), last = sh.getLastRow();
    // provozovna smí být jen z listu Provozovny (hodnoty, které už v tabulce jsou, zůstávají povolené)
    const dep = depotSheet_(), dn = dep.getLastRow();
    const ok = {};
    if (dn > 1) dep.getRange(2, 1, dn - 1, 1).getDisplayValues().forEach(r => { ok[String(r[0]).trim().toLowerCase()] = true; });
    if (last > 1) sh.getRange(2, 5, last - 1, 1).getDisplayValues().forEach(r => { ok[String(r[0]).trim().toLowerCase()] = true; });
    ok[""] = true;
    if (rows.some(r => !ok[String(r[4]).trim().toLowerCase()])) return json_({ error: "depot" });
    if (last > 1) sh.getRange(2, 1, last - 1, COLS).clearContent();
    if (rows.length){
      const rg = sh.getRange(2, 1, rows.length, COLS);
      rg.setNumberFormat("@");          // text: nic se nepřevede na datum/vzorec
      rg.setValues(rows);
    }
  } finally { lock.releaseLock(); }
  return json_({ ok: true, user: who });
}

function saveDepots_(d){
  const who = CacheService.getScriptCache().get("t_" + String(d.token || ""));
  if (!who) return json_({ error: "auth" });
  if (!Array.isArray(d.rows) || d.rows.length > MAX_DEPOTS) return json_({ error: "bad" });
  const rows = d.rows.map(r => [
    String((r && r[0]) == null ? "" : r[0]).slice(0, 100),
    String((r && r[1]) == null ? "" : r[1]).slice(0, 1000),
    String((r && r[2]) == null ? "" : r[2]).slice(0, 4000)
  ]);
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = depotSheet_(), last = sh.getLastRow();
    if (last > 1) sh.getRange(2, 1, last - 1, 3).clearContent();
    if (rows.length){
      const rg = sh.getRange(2, 1, rows.length, 3);
      rg.setNumberFormat("@");
      rg.setValues(rows);
    }
  } finally { lock.releaseLock(); }
  return json_({ ok: true, user: who });
}

// Uložení výpravy jedné provozovny na jeden měsíc: rows = [[datum "RRRR-MM-DD", evidenční číslo, pořadí], ...]
function saveDispatch_(d){
  const who = CacheService.getScriptCache().get("t_" + String(d.token || ""));
  if (!who) return json_({ error: "auth" });
  const depot = String(d.depot || "").trim().slice(0, 100), month = String(d.month || "");
  if (!depot || !/^\d{4}-\d{2}$/.test(month) || !Array.isArray(d.rows) || d.rows.length > 3500) return json_({ error: "bad" });
  if (!monthCreated_(depot, month)) return json_({ error: "nomonth" });
  // povolená pořadí provozovny (sloupec C v listu Provozovny)
  const dep = depotSheet_(), dn = dep.getLastRow();
  let allowed = null;
  if (dn > 1){
    dep.getRange(2, 1, dn - 1, 3).getDisplayValues().forEach(r => {
      if (String(r[0]).trim().toLowerCase() === depot.toLowerCase()) allowed = parseOrders_(r[2]);
    });
  }
  if (!allowed) return json_({ error: "bad" });
  // už uložené záznamy tohoto měsíce (u nich se omezení dne znovu nekontroluje)
  const dsh = dispatchSheet_(), dl = dsh.getLastRow(), existing = {};
  if (dl > 1) dsh.getRange(2, 1, dl - 1, 4).getDisplayValues().forEach(r => {
    if (String(r[0]).toLowerCase() === depot.toLowerCase() && String(r[1]).indexOf(month) === 0) existing[r[1] + "|" + r[2] + "|" + r[3]] = true;
  });
  const seenOrder = {}, seenCar = {}, clean = [];
  for (const r of d.rows){
    const date = String(r && r[0] || ""), no = String(r && r[1] || "").trim().slice(0, 50), ord = String(r && r[2] || "").trim();
    if (date.indexOf(month) !== 0 || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !no) return json_({ error: "bad" });
    const def = allowed.find(o => o.name === ord);
    if (!def) return json_({ error: "bad" });
    if (!existing[date + "|" + no + "|" + ord] && def.days && def.days.indexOf(dayCode_(date)) < 0) return json_({ error: "day" });
    if (seenOrder[date + "|" + ord] || seenCar[date + "|" + no]) return json_({ error: "conflict" });
    seenOrder[date + "|" + ord] = seenCar[date + "|" + no] = true;
    clean.push([depot, date, no, ord]);
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = dispatchSheet_(), last = sh.getLastRow();
    const old = last > 1 ? sh.getRange(2, 1, last - 1, 4).getDisplayValues() : [];
    const keep = old.filter(r => !(String(r[0]).toLowerCase() === depot.toLowerCase() && String(r[1]).indexOf(month) === 0));
    const out = keep.concat(clean);
    if (last > 1) sh.getRange(2, 1, last - 1, 4).clearContent();
    if (out.length){
      const rg = sh.getRange(2, 1, out.length, 4);
      rg.setNumberFormat("@");
      rg.setValues(out);
    }
  } finally { lock.releaseLock(); }
  return json_({ ok: true, user: who });
}

// Vytvoření výpravy na nový měsíc pro jednu provozovnu (tlačítko na webu)
function createMonth_(d){
  const who = CacheService.getScriptCache().get("t_" + String(d.token || ""));
  if (!who) return json_({ error: "auth" });
  const month = String(d.month || ""), depot = String(d.depot || "").trim().slice(0, 100);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || !depot) return json_({ error: "bad" });
  const dep = depotSheet_(), dn = dep.getLastRow();
  const known = dn > 1 && dep.getRange(2, 1, dn - 1, 1).getDisplayValues().some(r => String(r[0]).trim().toLowerCase() === depot.toLowerCase());
  if (!known) return json_({ error: "bad" });
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    if (!monthCreated_(depot, month)){
      const ms = monthsSheet_(), r = ms.getLastRow() + 1;
      ms.getRange(r, 1, 1, 4).setNumberFormat("@").setValues([[depot, month, who, new Date().toISOString()]]);
    }
  } finally { lock.releaseLock(); }
  return json_({ ok: true, user: who });
}

// české státní svátky (pevné + Velký pátek a Velikonoční pondělí)
function easter_(y){
  const a=y%19,b=Math.floor(y/100),c=y%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3);
  const h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451);
  const mo=Math.floor((h+l-7*m+114)/31), da=((h+l-7*m+114)%31)+1;
  return new Date(Date.UTC(y,mo-1,da));
}
function isHoliday_(iso){
  const y=+iso.slice(0,4), md=iso.slice(5);
  if(["01-01","05-01","05-08","07-05","07-06","09-28","10-28","11-17","12-24","12-25","12-26"].indexOf(md)>=0) return true;
  const e=easter_(y), t=Date.UTC(y,+iso.slice(5,7)-1,+iso.slice(8,10)), day=86400000;
  return t===e.getTime()+day || (y>=2016 && t===e.getTime()-2*day);
}
// kód dne: po, ut, st, ct, pa, so, ne; státní svátek se počítá jako neděle
function dayCode_(iso){
  if(isHoliday_(iso)) return "ne";
  const w=new Date(Date.UTC(+iso.slice(0,4),+iso.slice(5,7)-1,+iso.slice(8,10))).getUTCDay();
  return ["ne","po","ut","st","ct","pa","so"][w];
}
// pořadí ve tvaru "XL4, 370/1 (Po-Pá), 370/2 (So Ne)"; bez závorky = každý den; starší (PD) = Po-Pá, (SN) = So Ne, dřívější Sv = Ne
const DAY_CODES_ = ["po","ut","st","ct","pa","so","ne"];
function splitTop_(text){
  const out=[]; let cur="", dp=0; const s=String(text||"");
  for(let i=0;i<s.length;i++){ const ch=s.charAt(i);
    if(ch==="(") dp++; else if(ch===")") dp=Math.max(0,dp-1);
    if(ch===","&&dp===0){out.push(cur);cur=""} else cur+=ch }
  out.push(cur);
  return out.map(x=>x.trim()).filter(Boolean);
}
function parseDays_(r){
  let t=String(r).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/\s*[-–—]\s*/g,"-"), set={};
  if(/\bpd\b|pracovn|vsedni/.test(t)) [0,1,2,3,4].forEach(i=>{set[DAY_CODES_[i]]=1});
  if(/\bsn\b|vikend|svat/.test(t)) [5,6].forEach(i=>{set[DAY_CODES_[i]]=1});
  t=t.replace(/(^|[^a-z])sv($|[^a-z])/g,"$1ne$2");
  t.split(/[\s,;+\/]+/).forEach(tok=>{
    const m=/^([a-z]{2})-([a-z]{2})$/.exec(tok);
    if(m){const a=DAY_CODES_.indexOf(m[1]), b=DAY_CODES_.indexOf(m[2]); if(a>=0&&b>=a) for(let i=a;i<=b;i++) set[DAY_CODES_[i]]=1}
    else if(DAY_CODES_.indexOf(tok)>=0) set[tok]=1;
  });
  const days=DAY_CODES_.filter(c=>set[c]);
  return (days.length&&days.length<DAY_CODES_.length)?days:null;     // null = každý den
}
function parseOrders_(text){
  return splitTop_(text).map(tok=>{
    const m=/^(.*?)\s*\((.*)\)\s*$/.exec(tok), name=(m?m[1]:tok).trim();
    return {name:name,days:m?parseDays_(m[2]):null};
  }).filter(o=>o.name);
}
