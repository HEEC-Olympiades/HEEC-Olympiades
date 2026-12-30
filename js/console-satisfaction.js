/* =========================================================================
   Console : onglet ⭐ Satisfaction
   Ouverture/fermeture du questionnaire satisfaction.html, lien + QR,
   lien vers les photos (écran de fin), résultats (moyennes /5 par affirmation
   et par volet), suggestions, export Excel, remise à zéro.
   ========================================================================= */
(function () {
  "use strict";
  if (OLY.CLASSE || !document.getElementById("v-satisfaction")) return;
  var db = OLY.db, Q = window.OLY_SATISF, NP = Q.points || 5;
  function $(id) { return document.getElementById(id); }
  function E(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  var S = { cfg: null, rep: {} };

  function lien() { return location.href.split("#")[0].split("?")[0].replace(/console\.html$/i, "satisfaction.html").replace(/\/$/, "/satisfaction.html"); }
  /* jour seulement, sans l'heure : l'heure d'envoi pourrait aider à reconnaître un étudiant */
  function dateTxt(t) { if (!t) return ""; return new Date(t).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" }); }
  function fr(x, d) { return x == null || isNaN(x) ? "–" : x.toLocaleString("fr-FR", { minimumFractionDigits: d == null ? 2 : d, maximumFractionDigits: d == null ? 2 : d }); }
  function reponses() {
    return Object.keys(S.rep || {}).map(function (id) { return Object.assign({ id: id }, S.rep[id]); })
      .filter(function (x) { return x && x.r; }).sort(function (a, b) { return (a.at || 0) - (b.at || 0); });
  }
  function moy(l) { var v = l.filter(function (x) { return typeof x === "number"; }); return v.length ? v.reduce(function (a, b) { return a + b; }, 0) / v.length : null; }
  function stats() {
    var l = reponses(), parQ = {}, parV = [];
    Q.volets.forEach(function (v) {
      var tous = [];
      v.questions.forEach(function (q) {
        var vals = l.map(function (x) { return x.r[q.id]; }).filter(function (x) { return x >= 1 && x <= NP; });
        var dist = []; for (var d = 0; d < NP; d++) dist.push(0); vals.forEach(function (x) { dist[x - 1]++; });
        parQ[q.id] = { moy: moy(vals), n: vals.length, dist: dist, satisf: vals.length ? vals.filter(function (x) { return x >= NP - 1; }).length / vals.length : null };
        tous = tous.concat(vals);
      });
      parV.push({ v: v, moy: moy(tous) });
    });
    var tout = []; l.forEach(function (x) { Object.keys(x.r).forEach(function (k) { if (x.r[k] >= 1 && x.r[k] <= NP) tout.push(x.r[k]); }); });
    return { l: l, parQ: parQ, parV: parV, global: moy(tout) };
  }
  function couleur(m) { return m == null ? "#555" : m >= 4 ? "#19c08a" : m >= 3 ? "#f0c04a" : "#e2554d"; }
  function barre(m) {
    var p = m == null ? 0 : Math.round(100 * (m - 1) / (NP - 1));
    return '<div class="sat-barre"><i style="width:' + p + "%;background:" + couleur(m) + '"></i></div>';
  }

  /* ------------------------------------------------------------ rendu */
  function rendre() {
    var cfg = S.cfg || {}, st = stats(), n = st.l.length;
    var badge = $("sat-badge"); if (badge) { badge.textContent = n; badge.classList.toggle("cache", !n); }
    var et = $("sat-etat");
    et.className = "ic-etat " + (cfg.ouvert === true ? "ouvert" : cfg.ouvert === false ? "ferme" : "");
    et.innerHTML = (cfg.ouvert === true ? "🟢 <b>Questionnaire ouvert</b>" : cfg.ouvert === false ? "🔴 <b>Questionnaire fermé</b>" : "⚪ <b>Questionnaire pas encore ouvert</b>") +
      " · " + n + " réponse" + (n > 1 ? "s" : "");
    $("sat-ouvrir").disabled = cfg.ouvert === true; $("sat-fermer").disabled = cfg.ouvert !== true;
    if ($("sat-lien").value !== lien()) { $("sat-lien").value = lien(); dessinerQR(); }
    var ph = $("sat-photos"); if (document.activeElement !== ph && ph.value !== (cfg.lienPhotos || "")) ph.value = cfg.lienPhotos || "";

    $("sat-resume").innerHTML = n ? '<div class="sat-resume"><div><b>' + n + '</b><small>réponse' + (n > 1 ? "s" : "") + '</small></div>' +
      '<div><b style="color:' + couleur(st.global) + '">' + fr(st.global) + '</b><small>moyenne générale / 5</small></div>' +
      '<div><b>' + fr(st.parQ.q16.satisf == null ? null : 100 * st.parQ.q16.satisf, 0) + ' %</b><small>globalement satisfaits (4 ou 5)</small></div></div>'
      : '<p class="note">Aucune réponse pour l\'instant.</p>';

    $("sat-tableau").innerHTML = n ? '<table class="t sat-tab"><thead><tr><th>Affirmation</th><th>Moyenne / 5</th><th></th><th>% d\'accord</th></tr></thead><tbody>' +
      st.parV.map(function (pv, i) {
        return '<tr class="sat-v"><td>' + (i + 1) + ". " + E(pv.v.titre) + '</td><td><b style="color:' + couleur(pv.moy) + '">' + fr(pv.moy) + "</b></td><td>" + barre(pv.moy) + "</td><td></td></tr>" +
          pv.v.questions.map(function (q) {
            var s = st.parQ[q.id];
            return "<tr><td>" + E(q.txt) + '</td><td>' + fr(s.moy) + "</td><td>" + barre(s.moy) + "</td><td>" + fr(s.satisf == null ? null : 100 * s.satisf, 0) + " %</td></tr>";
          }).join("");
      }).join("") + "</tbody></table><p class=\"note\">% d'accord = part des réponses 4 ou 5 (1 = pas du tout d'accord, 5 = tout à fait d'accord).</p>" : "";

    var sug = st.l.filter(function (x) { return x.s; }).sort(function () { return 0; });
    $("sat-sugg").innerHTML = sug.length ? sug.map(function (x) { return '<div class="sat-s"><div>' + E(x.s) + '</div><small>' + E(dateTxt(x.at)) + "</small></div>"; }).join("")
      : '<p class="note">Aucune suggestion pour l\'instant.</p>';
  }

  /* ------------------------------------------------------------ actions */
  $("sat-ouvrir").onclick = function () { db.update("config/satisfaction", { ouvert: true }); };
  $("sat-fermer").onclick = function () {
    if (confirm("Fermer le questionnaire ? Les étudiants verront « Le questionnaire est clos » (avec le lien vers les photos s'il est renseigné).")) db.set("config/satisfaction/ouvert", false);
  };
  $("sat-copier").onclick = function () {
    var b = this, l = lien();
    var ok = function () { b.textContent = "✓ Copié"; setTimeout(function () { b.textContent = "📋 Copier le lien"; }, 1500); };
    if (navigator.clipboard) navigator.clipboard.writeText(l).then(ok, function () { $("sat-lien").select(); document.execCommand("copy"); ok(); });
    else { $("sat-lien").select(); document.execCommand("copy"); ok(); }
  };
  $("sat-voir").onclick = function () { window.open(lien(), "_blank"); };
  $("sat-photos-ok").onclick = function () {
    var v = $("sat-photos").value.trim();
    if (v && !/^https?:\/\//i.test(v)) { $("sat-photos-msg").textContent = "Le lien doit commencer par https://"; return; }
    db.set("config/satisfaction/lienPhotos", v || null).then(function () {
      $("sat-photos-msg").textContent = v ? "✓ Lien enregistré" : "✓ Lien retiré"; setTimeout(function () { $("sat-photos-msg").textContent = ""; }, 2500);
    });
  };
  $("sat-effacer").onclick = function () {
    var n = reponses().length;
    if (!n) { alert("Aucune réponse à effacer."); return; }
    if (!confirm("Effacer les " + n + " réponse(s) du questionnaire ? Cette action est définitive.")) return;
    if (!confirm("Dernière confirmation : toutes les réponses et suggestions seront supprimées. Pensez à exporter l'Excel avant. Continuer ?")) return;
    db.remove("satisfaction");
  };
  function svgQR(txt, taille) {
    if (typeof qrcode !== "function") return "";
    var q = qrcode(0, "M"); q.addData(txt); q.make(); return q.createSvgTag({ cellSize: taille || 4, margin: 2 });
  }
  function dessinerQR() { $("sat-qr").innerHTML = svgQR(lien(), 4); }
  $("sat-qr-grand").onclick = function () {
    var w = window.open("", "qrsatisf" + Date.now());
    w.document.write('<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Questionnaire de satisfaction</title><style>' +
      'body{margin:0;min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:Cambria,Georgia,serif;background:radial-gradient(120% 70% at 50% 0%,#2a0f1c 0%,#0b0b10 55%,#050507 100%);color:#f3eee8;text-align:center}' +
      '.k{letter-spacing:.4em;font-size:2.2vh;color:#ff2d78}h1{font-size:6vh;margin:1.5vh 0 3vh}.q{padding:2.5vh;background:#fff;border-radius:2vh}.q svg{width:52vh;height:52vh;display:block}' +
      'p{font-size:2.6vh;color:#d9d2ca;margin-top:3vh}</style></head><body><div class="k">○ △ □ &nbsp; VOTRE AVIS COMPTE</div><h1>Questionnaire de satisfaction</h1>' +
      '<div class="q">' + svgQR(lien(), 8) + '</div><p>Scannez avec votre téléphone · 3 minutes · 100 % anonyme</p></body></html>');
    w.document.close();
  };

  /* ------------------------------------------------------------ export Excel */
  $("sat-excel").onclick = function () {
    var st = stats();
    if (!st.l.length) { alert("Aucune réponse à exporter."); return; }
    var qs = []; Q.volets.forEach(function (v) { v.questions.forEach(function (q) { qs.push({ q: q, v: v }); }); });
    var lignes = st.l.map(function (x, i) {
      var o = { "N°": i + 1, "Date": dateTxt(x.at) };
      qs.forEach(function (e, k) { o["Q" + (k + 1)] = x.r[e.q.id] || ""; });
      o["Suggestion"] = x.s || "";
      return o;
    });
    var moyennes = [];
    st.parV.forEach(function (pv, i) {
      moyennes.push({ "Volet": (i + 1) + ". " + pv.v.titre, "Code": "", "Affirmation": "MOYENNE DU VOLET", "Moyenne / 5": pv.moy == null ? "" : Math.round(pv.moy * 100) / 100, "% d'accord (4 ou 5)": "", "Réponses": "" });
      pv.v.questions.forEach(function (q) {
        var s = st.parQ[q.id], k = qs.map(function (e) { return e.q.id; }).indexOf(q.id) + 1;
        var o = { "Volet": (i + 1) + ". " + pv.v.titre, "Code": "Q" + k, "Affirmation": q.txt, "Moyenne / 5": s.moy == null ? "" : Math.round(s.moy * 100) / 100,
          "% d'accord (4 ou 5)": s.satisf == null ? "" : Math.round(s.satisf * 100), "Réponses": s.n };
        for (var x = 1; x <= NP; x++) o["Nb de " + x] = s.dist[x - 1];
        moyennes.push(o);
      });
    });
    moyennes.push({ "Volet": "ENSEMBLE", "Code": "", "Affirmation": "Moyenne générale", "Moyenne / 5": st.global == null ? "" : Math.round(st.global * 100) / 100, "% d'accord (4 ou 5)": "", "Réponses": st.l.length });
    var wb = XLSX.utils.book_new();
    var w1 = XLSX.utils.json_to_sheet(moyennes); w1["!cols"] = [26, 7, 60, 12, 16, 10, 8, 8, 8, 8, 8, 8, 8].map(function (w) { return { wch: w }; });
    XLSX.utils.book_append_sheet(wb, w1, "Moyennes");
    var w2 = XLSX.utils.json_to_sheet(lignes); XLSX.utils.book_append_sheet(wb, w2, "Réponses");
    var w3 = XLSX.utils.json_to_sheet(qs.map(function (e, k) { return { "Code": "Q" + (k + 1), "Volet": e.v.titre, "Affirmation": e.q.txt }; }));
    w3["!cols"] = [{ wch: 7 }, { wch: 26 }, { wch: 70 }]; XLSX.utils.book_append_sheet(wb, w3, "Questions");
    var ech = []; for (var v = 1; v <= NP; v++) ech.push({ "Valeur": v, "Signification": v === 1 ? Q.bornes[0] : v === NP ? Q.bornes[1] : "(intermédiaire)" });
    var w4 = XLSX.utils.json_to_sheet(ech);
    XLSX.utils.book_append_sheet(wb, w4, "Échelle");
    XLSX.writeFile(wb, "Satisfaction_Olympiades.xlsx");
  };

  /* ------------------------------------------------------------ écoute */
  db.ready().then(function () {
    db.on("config/satisfaction", function (v) { S.cfg = v; rendre(); });
    db.on("satisfaction", function (v) { S.rep = v || {}; rendre(); });
  });
})();
