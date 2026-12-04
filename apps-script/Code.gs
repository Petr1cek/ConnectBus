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
    const rows = n > 1 ? sh.getRange(2, 1, n - 1, 2).getDisplayValues() : [];
    return json_({ rows: rows });
  }
  return json_({ error: "unknown" });
}

// List „Provozovny“: sloupec A = název, sloupec B = krátký text (více řádků)
function depotSheet_(){
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let s = ss.getSheetByName(DEPOT_SHEET);
  if (!s){
    s = ss.insertSheet(DEPOT_SHEET);
    s.getRange(1, 1, 1, 2).setValues([["Název", "Text"]]);
    s.getRange(2, 1, 1, 2).setNumberFormat("@").setValues([["NAD", "Oblast: Česká Lípa – Doksy, Mělník – Štětí\nLinky: XL4, XR22, XS32, XR23\nPočet vozidel: zatím 4"]]);
  }
  return s;
}

function doPost(e){
  let d;
  try { d = JSON.parse(e.postData.contents); } catch (_) { return json_({ error: "bad" }); }
  if (d.action === "login") return login_(d);
  if (d.action === "save") return save_(d);
  if (d.action === "saveDepots") return saveDepots_(d);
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
    String((r && r[1]) == null ? "" : r[1]).slice(0, 1000)
  ]);
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = depotSheet_(), last = sh.getLastRow();
    if (last > 1) sh.getRange(2, 1, last - 1, 2).clearContent();
    if (rows.length){
      const rg = sh.getRange(2, 1, rows.length, 2);
      rg.setNumberFormat("@");
      rg.setValues(rows);
    }
  } finally { lock.releaseLock(); }
  return json_({ ok: true, user: who });
}
