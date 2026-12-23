/* =========================================================================
   Console — onglet 📝 Inscriptions
   Suivi du formulaire inscription.html : ouverture/fermeture, lien + QR,
   réglages de l'évènement, tableau des équipes inscrites (corrections, suppression),
   export Excel et transfert vers les équipes (nom fixé + noms des 3 étudiants).
   ========================================================================= */
(function () {
  "use strict";
  if (OLY.CLASSE || !document.getElementById("v-inscriptions")) return;
  var db = OLY.db, TS = db.TS;
  function $(id) { return document.getElementById(id); }
  function E(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  var ECOLES_DEFAUT = "ENCG Marrakech | ENCG | 6\nFEG El Kelâa des Sraghna | FEGK | 6\nFEG Marrakech | FEGM | 6\nHEEC Marrakech | HEEC | 6";
  var DEFAUT = { evenement: "2026-12-29T09:00", heureFin: "13:00", lieu: "HEEC Marrakech" };
  var S = { cfg: null, ecoles: null, insc: {}, noms: {}, equipes: {} };

  function sansAccents(t) { return String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, ""); }
  function cleNom(t) { return sansAccents(t).toLowerCase().replace(/[^a-z0-9]/g, ""); }
  function suspect(t) { return OLY.nomSuspect ? OLY.nomSuspect(t) : false; }
  function C() { return Object.assign({}, DEFAUT, S.cfg || {}); }
  function ecoles() {
    return String(S.ecoles != null ? S.ecoles : ECOLES_DEFAUT).split(/\n/).map(function (l) { return l.split("|").map(function (x) { return x.trim(); }); })
      .filter(function (c) { return c[0]; })
      .map(function (c) { return { nom: c[0], prefixe: (c[1] || c[0].replace(/[^A-Za-z]/g, "").slice(0, 4)).toUpperCase().replace(/\s+/g, ""), n: Math.max(0, Number(c[2]) || 0) }; });
  }
  function membres(d) { var m = (d && d.membres) || []; return (Array.isArray(m) ? m : Object.keys(m).sort().map(function (k) { return m[k]; })).filter(Boolean); }
  function lien() { return location.href.split("#")[0].split("?")[0].replace(/console\.html$/i, "inscription.html").replace(/\/$/, "/inscription.html"); }
  function dateTxt(t) { if (!t) return ""; var d = new Date(t); return d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" }) + " " + d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }); }
  function versLocal(t) { if (!t) return ""; var d = new Date(t), p = function (x) { return ("0" + x).slice(-2); }; return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + "T" + p(d.getHours()) + ":" + p(d.getMinutes()); }
  function depuisLocal(v) { var m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(v || ""); return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]).getTime() : null; }
  function ouvert() { var c = S.cfg || {}; return c.ouvert === true && !(c.fin && db.now() > c.fin); }

  /* liste triée (école puis ordre d'arrivée) avec rang dans l'école et liste d'attente */
  function liste() {
    var ec = ecoles(), ordreEc = {}, cap = {};
    ec.forEach(function (e, i) { ordreEc[e.prefixe] = i; cap[e.prefixe] = e.n; });
    var l = Object.keys(S.insc || {}).map(function (id) { return Object.assign({ id: id }, S.insc[id]); }).filter(function (x) { return x && x.equipe; });
    l.sort(function (a, b) {
      var ea = ordreEc[a.ecolePrefixe] != null ? ordreEc[a.ecolePrefixe] : 99, eb = ordreEc[b.ecolePrefixe] != null ? ordreEc[b.ecolePrefixe] : 99;
      return ea - eb || (a.cree || 0) - (b.cree || 0);
    });
    var rangs = {};
    l.forEach(function (x) { rangs[x.ecolePrefixe] = (rangs[x.ecolePrefixe] || 0) + 1; x.rang = rangs[x.ecolePrefixe]; x.horsPlaces = !!(cap[x.ecolePrefixe] && x.rang > cap[x.ecolePrefixe]); });
    return l;
  }

  /* ------------------------------------------------------------ rendu */
  var cleRendu = "";
  function rendre() {
    var l = liste(), c = C(), cfg = S.cfg || {};
    var badge = $("insc-badge");
    if (badge) { badge.textContent = l.length; badge.classList.toggle("cache", !l.length); }
    var et = $("ic-etat");
    et.className = "ic-etat " + (ouvert() ? "ouvert" : cfg.ouvert != null ? "ferme" : "");
    et.innerHTML = (ouvert() ? "🟢 <b>Inscriptions ouvertes</b>" : cfg.ouvert === true ? "🔴 <b>Inscriptions closes</b> (date de clôture dépassée)" : cfg.ouvert === false ? "🔴 <b>Inscriptions fermées</b>" : "⚪ <b>Inscriptions pas encore ouvertes</b>") +
      " · " + l.length + " équipe" + (l.length > 1 ? "s" : "") + " inscrite" + (l.length > 1 ? "s" : "") +
      (cfg.fin ? '<br><span class="note">Clôture automatique : ' + E(new Date(cfg.fin).toLocaleString("fr-FR", { dateStyle: "full", timeStyle: "short" })) + "</span>" : "");
    $("ic-ouvrir").disabled = ouvert(); $("ic-fermer").disabled = cfg.ouvert !== true;
    var ch = [["ic-evt", c.evenement], ["ic-hfin", c.heureFin], ["ic-lieu", c.lieu], ["ic-fin", versLocal(cfg.fin)]];
    ch.forEach(function (x) { var el = $(x[0]); if (document.activeElement !== el && el.value !== (x[1] || "")) el.value = x[1] || ""; });
    if ($("ic-lien").value !== lien()) { $("ic-lien").value = lien(); dessinerQR(); }

    /* compteurs par école */
    var ec = ecoles();
    $("ic-compteurs").innerHTML = ec.map(function (e) {
      var n = l.filter(function (x) { return x.ecolePrefixe === e.prefixe; }).length;
      return '<span class="ic-cpt' + (e.n && n >= e.n ? " plein" : "") + '">' + E(e.nom) + " : <b>" + n + "</b>" + (e.n ? " / " + e.n : "") + (e.n && n > e.n ? " (" + (n - e.n) + " de plus que d'équipes prévues)" : "") + "</span>";
    }).join("");

    var cle = JSON.stringify([l, S.equipes && Object.keys(S.equipes).length]);
    var t = $("ic-tableau");
    if (cle === cleRendu || (document.activeElement && t.contains(document.activeElement) && document.activeElement.tagName === "INPUT")) return;
    cleRendu = cle;
    if (!l.length) { t.innerHTML = '<p class="note">Aucune inscription pour l\'instant. Ouvrez les inscriptions, puis envoyez le lien aux étudiants.</p>'; return; }
    t.innerHTML = '<div style="overflow-x:auto"><table class="ic-t"><tr><th>#</th><th>École</th><th>Nom de l\'équipe</th><th>★ Chef d\'équipe</th><th>Joueur 2</th><th>Joueur 3</th><th>Téléphone</th><th>Inscrite le</th><th></th><th></th></tr>' +
      l.map(function (x) {
        var m = membres(x), tags = "";
        if (x.horsPlaces) tags += '<span class="ic-tag att">au-delà des équipes prévues</span>';
        if (suspect(x.equipe)) tags += '<span class="ic-tag sus">⚠️ mot à vérifier</span>';
        if (x.eid) tags += '<span class="ic-tag tr">→ ' + E(OLY.numEq((S.equipes || {})[x.eid] || {}) || x.eid) + '</span>';
        if (x.eid && x.transfere && x.maj && x.maj > x.transfere + 2000) tags += '<span class="ic-tag mod">modifiée depuis le transfert</span>';
        var jo = function (i) {
          var j = m[i] || {};
          return '<td><div class="ic-jo"><input data-ic="' + x.id + '" data-m="' + i + '" data-c="prenom" value="' + E(j.prenom || "") + '" title="Prénom"><input data-ic="' + x.id + '" data-m="' + i + '" data-c="nom" value="' + E(j.nom || "") + '" title="Nom"></div></td>';
        };
        return '<tr class="' + (x.horsPlaces ? "attente" : "") + '"><td>' + x.rang + '</td><td><b>' + E(x.ecolePrefixe || "") + '</b></td>' +
          '<td><input class="ic-eq" data-ic="' + x.id + '" data-c="equipe" value="' + E(x.equipe) + '" maxlength="30"></td>' + jo(0) + jo(1) + jo(2) +
          '<td>' + E(x.tel || "") + '</td><td class="note">' + E(dateTxt(x.cree)) + '</td><td>' + tags + '</td>' +
          '<td><button class="btn btn-petit btn-danger" data-icsup="' + x.id + '" title="Supprimer l\'inscription">🗑</button></td></tr>';
      }).join("") + '</table></div><p class="note">Vous pouvez corriger un nom directement dans le tableau (Entrée ou clic ailleurs pour enregistrer). Les numéros (#) suivent l\'ordre d\'arrivée dans chaque école.</p>';
    Array.prototype.forEach.call(t.querySelectorAll("input[data-ic]"), function (inp) { inp.onchange = function () { corriger(inp); }; });
    Array.prototype.forEach.call(t.querySelectorAll("[data-icsup]"), function (b) { b.onclick = function () { supprimer(b.getAttribute("data-icsup")); }; });
  }

  function corriger(inp) {
    var id = inp.getAttribute("data-ic"), c = inp.getAttribute("data-c"), x = S.insc[id], v = String(inp.value || "").replace(/\s+/g, " ").trim();
    if (!x) return;
    if (c === "equipe") {
      var k = cleNom(v);
      if (k.length < 2) { alert("Nom d'équipe trop court."); inp.value = x.equipe; return; }
      var pris = S.noms[k];
      if (pris && pris.i !== id) { alert("Ce nom est déjà utilisé par une autre équipe."); inp.value = x.equipe; return; }
      var maj = {}, anc = S.noms[x.cleNom] || {};
      maj["inscriptions/" + id + "/equipe"] = v; maj["inscriptions/" + id + "/cleNom"] = k; maj["inscriptions/" + id + "/maj"] = TS;
      if (x.cleNom !== k) { maj["inscriptionsNoms/" + x.cleNom] = null; maj["inscriptionsNoms/" + k] = { u: x.u, i: id, e: x.ecolePrefixe, c: anc.c || x.cree || TS }; }
      return db.update("", maj);
    }
    var i = inp.getAttribute("data-m");
    v = c === "nom" ? v.toLocaleUpperCase("fr") : v.toLocaleLowerCase("fr").replace(/(^|[\s\-'’])(\p{L})/gu, function (m, a, b) { return a + b.toLocaleUpperCase("fr"); });
    inp.value = v;
    var u = {}; u["inscriptions/" + id + "/membres/" + i + "/" + c] = v; u["inscriptions/" + id + "/maj"] = TS;
    db.update("", u);
  }
  function supprimer(id) {
    var x = S.insc[id]; if (!x) return;
    if (!confirm("Supprimer l'inscription de « " + x.equipe + " » (" + (x.ecole || "") + ") ?\nLe nom redevient disponible. Cette action est définitive.")) return;
    var maj = {}; maj["inscriptions/" + id] = null;
    if (x.cleNom && S.noms[x.cleNom] && S.noms[x.cleNom].i === id) maj["inscriptionsNoms/" + x.cleNom] = null;
    db.update("", maj);
  }

  /* ------------------------------------------------------------ ouverture, réglages, lien */
  $("ic-ouvrir").onclick = function () {
    var c = S.cfg || {}, maj = { ouvert: true };
    if (c.fin && db.now() > c.fin) { if (!confirm("La date de clôture automatique est dépassée : elle sera supprimée. Continuer ?")) return; maj.fin = null; }
    ["evenement", "heureFin", "lieu"].forEach(function (k) { if (c[k] == null) maj[k] = DEFAUT[k]; });
    db.update("config/inscriptions", maj);
  };
  $("ic-fermer").onclick = function () {
    if (confirm("Fermer les inscriptions ? Le formulaire affichera « Les inscriptions sont closes » et plus aucune équipe ne pourra s'inscrire ni se modifier.")) db.set("config/inscriptions/ouvert", false);
  };
  $("ic-evt").onchange = function () { db.set("config/inscriptions/evenement", this.value || null); };
  $("ic-hfin").onchange = function () { db.set("config/inscriptions/heureFin", this.value || null); };
  $("ic-lieu").onchange = function () { db.set("config/inscriptions/lieu", this.value.trim() || null); };
  $("ic-fin").onchange = function () { db.set("config/inscriptions/fin", depuisLocal(this.value)); };
  $("ic-copier").onclick = function () {
    var b = this, l = lien();
    var ok = function () { b.textContent = "✓ Copié"; setTimeout(function () { b.textContent = "📋 Copier le lien"; }, 1500); };
    if (navigator.clipboard) navigator.clipboard.writeText(l).then(ok, function () { $("ic-lien").select(); document.execCommand("copy"); ok(); });
    else { $("ic-lien").select(); document.execCommand("copy"); ok(); }
  };
  $("ic-voir").onclick = function () { window.open(lien(), "_blank"); };
  function svgQR(txt, taille) {
    if (typeof qrcode !== "function") return "";
    var q = qrcode(0, "M"); q.addData(txt); q.make(); return q.createSvgTag({ cellSize: taille || 4, margin: 2 });
  }
  function dessinerQR() { $("ic-qr").innerHTML = svgQR(lien(), 4); }
  $("ic-affiche").onclick = function () {
    var c = C(), m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(c.evenement || ""), d = m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : null;
    var quand = d ? d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" }) + " · " + m[4] + "h" + m[5] : "";
    var w = window.open("", "affiche" + Date.now());
    w.document.write('<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Affiche — Inscriptions</title><style>' +
      '@page{size:A4;margin:0}*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
      'body{margin:0;font-family:Cambria,Georgia,serif;background:#07080a;color:#f3eee8}' +
      '.a{width:210mm;min-height:297mm;margin:0 auto;padding:22mm 18mm;display:flex;flex-direction:column;align-items:center;text-align:center;background:radial-gradient(120% 70% at 50% 0%,#2a0f1c 0%,#0b0b10 55%,#050507 100%)}' +
      '.f{display:flex;gap:16px;align-items:center;margin-bottom:12mm}.r{width:34px;height:34px;border:4px solid #ff2d78;border-radius:50%}.c{width:34px;height:34px;border:4px solid #ff2d78}' +
      '.t{width:0;height:0;border-left:20px solid transparent;border-right:20px solid transparent;border-bottom:34px solid #ff2d78}' +
      '.k{letter-spacing:.4em;font-size:13pt;color:#ff2d78}h1{font-size:44pt;line-height:1.05;margin:6mm 0 4mm}p{font-size:16pt;color:#d9d2ca;margin:2mm 0}' +
      '.q{margin:12mm 0 6mm;padding:8mm;background:#fff;border-radius:6mm}.q svg{width:80mm;height:80mm;display:block}.l{font-size:12pt;color:#a69e96;word-break:break-all}' +
      '.w{margin-top:auto;font-size:15pt;color:#fff;border-top:1px solid #3a3d45;padding-top:6mm;width:100%}.w b{color:#ff2d78}' +
      '</style></head><body><div class="a"><div class="f"><span class="r"></span><span class="t"></span><span class="c"></span></div>' +
      '<div class="k">VOUS AVEZ ÉTÉ INVITÉ(E)</div><h1>' + "Olympiades<br>de la Finance" + '</h1>' +
      '<p>Une compétition 100 % digitale. Des épreuves secrètes.<br>Une seule équipe au sommet.</p>' +
      '<div class="q">' + svgQR(lien(), 6) + '</div><p><b>Chef d\'équipe : scannez et inscrivez vos 3 joueurs.</b></p><div class="l">' + E(lien()) + '</div>' +
      '<div class="w">' + E(quand.replace(/^./, function (x) { return x.toUpperCase(); })) + (c.lieu ? " · <b>" + E(c.lieu) + "</b>" : "") + '</div></div>' +
      '<script>setTimeout(function(){window.print();},600);<\/script></body></html>');
    w.document.close();
  };

  /* ------------------------------------------------------------ export Excel */
  $("ic-excel").onclick = function () {
    var l = liste();
    if (!l.length) { alert("Aucune inscription à exporter."); return; }
    var lignes = l.map(function (x) {
      var m = membres(x), j = function (i, k) { return (m[i] || {})[k] || ""; };
      return { "École": x.ecole || "", "Préfixe": x.ecolePrefixe || "", "N° dans l'école": x.rang, "Nom de l'équipe": x.equipe, "Chef — prénom": j(0, "prenom"), "Chef — nom": j(0, "nom"), "Joueur 2 — prénom": j(1, "prenom"), "Joueur 2 — nom": j(1, "nom"),
        "Joueur 3 — prénom": j(2, "prenom"), "Joueur 3 — nom": j(2, "nom"), "Téléphone": x.tel || "", "Inscrite le": dateTxt(x.cree), "Équipe attribuée": x.eid ? OLY.numEq((S.equipes || {})[x.eid] || {}) : "" };
    });
    var ws = XLSX.utils.json_to_sheet(lignes), wb = XLSX.utils.book_new();
    ws["!cols"] = [18, 8, 8, 24, 14, 16, 14, 16, 14, 16, 16, 16, 12].map(function (w) { return { wch: w }; });
    XLSX.utils.book_append_sheet(wb, ws, "Inscriptions");
    XLSX.writeFile(wb, "Inscriptions_Olympiades.xlsx");
  };

  /* ------------------------------------------------------------ transfert vers les équipes */
  $("ic-transferer").onclick = function () {
    var l = liste(), eqs = OLY.listeEquipes(S.equipes || {}), plan = [], manques = [], resume = [];
    ecoles().forEach(function (ec) {
      var ins = l.filter(function (x) { return x.ecolePrefixe === ec.prefixe; });
      if (!ins.length) return;
      var dispo = eqs.filter(function (e) { var s = e.sigle || ""; return s.indexOf(ec.prefixe) === 0 && /^\d+$/.test(s.slice(ec.prefixe.length)); })
        .sort(function (a, b) { return String(a.sigle).localeCompare(String(b.sigle)); });
      if (!dispo.length) { manques.push(ec.nom); return; }
      ins.forEach(function (x, i) { if (dispo[i]) plan.push({ x: x, e: dispo[i] }); });
      resume.push(ec.nom + " : " + Math.min(ins.length, dispo.length) + " équipe(s) → " + dispo[0].sigle + (Math.min(ins.length, dispo.length) > 1 ? " à " + dispo[Math.min(ins.length, dispo.length) - 1].sigle : "") +
        (ins.length > dispo.length ? " (" + (ins.length - dispo.length) + " sans équipe disponible : ajoutez des équipes à cette école dans 👥 Équipes)" : ""));
    });
    if (!plan.length) {
      alert(manques.length ? "Créez d'abord les équipes par école dans l'onglet 👥 Équipes (aucune équipe pour : " + manques.join(", ") + ")." : "Aucune inscription à transférer.");
      return;
    }
    var sus = plan.filter(function (p) { return suspect(p.x.equipe); }).map(function (p) { return "« " + p.x.equipe + " »"; });
    if (!confirm("Transférer les inscriptions vers les équipes ?\n\n" + resume.join("\n") + (sus.length ? "\n\n⚠️ Nom(s) à vérifier avant le transfert : " + sus.join(", ") : "") + (manques.length ? "\n\nPas d'équipe créée pour : " + manques.join(", ") : "") +
      "\n\nPour chaque équipe : le nom choisi (fixé, l'équipe ne pourra plus le changer) et les 3 étudiants, le chef d'équipe en premier.")) return;
    var maj = {};
    plan.forEach(function (p) {
      var m = membres(p.x).map(function (j) { return ((j.prenom || "") + " " + (j.nom || "")).trim(); }).filter(Boolean);
      maj["equipes/" + p.e.id + "/nom"] = p.x.equipe; maj["equipes/" + p.e.id + "/nomFixe"] = true; maj["equipes/" + p.e.id + "/nomPropose"] = null;
      maj["equipes/" + p.e.id + "/membres"] = m.length ? m : null;
      maj["inscriptions/" + p.x.id + "/eid"] = p.e.id; maj["inscriptions/" + p.x.id + "/transfere"] = TS;
    });
    db.update("", maj).then(function () { alert(plan.length + " équipe(s) mises à jour. Vérifiez-les dans l'onglet 👥 Équipes."); });
  };

  /* ------------------------------------------------------------ écoute */
  db.ready().then(function () {
    db.on("config/inscriptions", function (v) { S.cfg = v; rendre(); });
    db.on("config/ecoles", function (v) { S.ecoles = v; rendre(); });
    db.on("inscriptions", function (v) { S.insc = v || {}; rendre(); });
    db.on("inscriptionsNoms", function (v) { S.noms = v || {}; rendre(); });
    db.on("equipes", function (v) { S.equipes = v || {}; rendre(); });
  });
  setInterval(function () { if (S.cfg && S.cfg.fin) rendre(); }, 30000);
})();
