# Zapnutí přihlášení a editace vozového parku

1. Otevři Google tabulku → **Rozšíření → Apps Script**. Smaž vše v souboru `Code.gs` a vlož obsah `apps-script/Code.gs`. Ulož.
2. Vlevo **Nastavení projektu (ozubené kolo) → Vlastnosti skriptu → Přidat vlastnost**:
   - název: `USERS`
   - hodnota: `{"petr":"silne-heslo-1","jana":"silne-heslo-2"}`  (jména piš malými písmeny)
3. **Nasadit → Nová nasazení → Webová aplikace**: Spustit jako: **Já**, Přístup: **Kdokoli**. Povol oprávnění.
4. Zkopíruj adresu webové aplikace (končí na `/exec`) a vlož ji do `app.js` místo `window.CB_API=""`.
5. Po každé změně skriptu: **Nasadit → Spravovat nasazení → upravit → Nová verze**.
