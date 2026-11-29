/* =========================================================================
   CONSOLE DE L'ANIMATRICE
   ========================================================================= */
(function () {
  "use strict";
  var db = OLY.db, E = OLY.echap, TS = db.TS;
  var $ = function (id) { return document.getElementById(id); };

  var etat = { config: null, equipes: {}, codes: {}, partie: null, questions: {}, jouees: {}, resultats: {}, reponses: {} };
  var selection = null, clotureEnvoyee = null, stopReponses = null, lidEcoute = null, cleTableau = "";

  function R() { return OLY.reglages(etat.config); }
  function noms() { var o = {}; OLY.listeEquipes(etat.equipes).forEach(function (e) { o[e.id] = e; }); return o; }

  /* ============================================================ Questions */
  function rendreQuestions() {
    var liste = OLY.listeQuestions(etat.questions);
    var filtre = $("filtre-module").value, masquer = $("masquer-jouees").checked;
    var modules = [];
    liste.forEach(function (q) { if (q.module && modules.indexOf(q.module) < 0) modules.push(q.module); });
    var sel = $("filtre-module"), actuel = sel.value;
    sel.innerHTML = '<option value="">Tous les modules (' + liste.length + ')</option>' +
      modules.map(function (m) { return '<option' + (m === actuel ? " selected" : "") + '>' + E(m) + '</option>'; }).join("");

    var html = liste.filter(function (q) {
      return (!filtre || q.module === filtre) && (!masquer || !etat.jouees[q.id]);
    }).map(function (q) {
      var cl = "item-q" + (q.id === selection ? " choisie" : "") + (etat.jouees[q.id] ? " jouee" : "");
      return '<div class="' + cl + '" data-q="' + E(q.id) + '"><div class="meta">' +
        (etat.jouees[q.id] ? "✓ jouée (n°" + etat.jouees[q.id] + ") · " : "") + E(q.module) + " · niv. " + E(q.niveau) + " · " + E(q.duree) + " s</div>" +
        E(q.texte) + '</div>';
    }).join("");
    $("liste-questions").innerHTML = html || '<p class="note">Aucune question. Importez le fichier modele_questions.csv pour commencer.</p>';
    Array.prototype.forEach.call(document.querySelectorAll(".item-q"), function (el) {
      el.onclick = function () { selection = el.getAttribute("data-q"); rendreQuestions(); rendrePilotage(); };
    });
  }

  $("fichier-csv").onchange = function (ev) {
    var f = ev.target.files[0];
    if (!f) return;
    var lecteur = new FileReader();
    lecteur.onload = function () {
      var r = OLY.questionsDepuisCSV(String(lecteur.result), R().dureeParDefaut);
      var n = Object.keys(r.questions).length;
      var msg = $("import-msg");
      if (!n) { msg.innerHTML = '<span class="erreurs">' + E(r.erreurs.join("\n")) + '</span>'; return; }
      if (Object.keys(etat.questions).length && !confirm("Remplacer les " + Object.keys(etat.questions).length + " questions actuelles par les " + n + " questions du fichier ?")) return;
      db.set("prive/questions", r.questions).then(function () {
        msg.innerHTML = '<span class="ok">' + n + ' questions importées.</span>' +
          (r.erreurs.length ? '<div class="erreurs">' + E(r.erreurs.join("\n")) + '</div>' : "");
        selection = OLY.listeQuestions(r.questions)[0].id;
      });
      ev.target.value = "";
    };
    lecteur.readAsText(f, "UTF-8");
  };
  $("filtre-module").onchange = rendreQuestions;
  $("masquer-jouees").onchange = rendreQuestions;

  /* ============================================================ Pilotage */
  var LIBELLES = { lobby: "Salle d'attente", question: "Question en cours", cloture: "Temps écoulé",
    revelation: "Réponse révélée", classement: "Classement affiché", message: "Message affiché" };

  function apercu(q) {
    if (!q) return '<p class="note">Sélectionnez une question dans la liste de gauche.</p>';
    return '<div class="apercu-q"><div class="note">' + E(q.module) + " · niveau " + E(q.niveau) + " · " + E(q.duree) + " s · " + E(q.type.toUpperCase()) + '</div>' +
      '<div class="texte">' + E(q.texte) + '</div>' +
      Object.keys(q.options).map(function (L) {
        return '<div class="opt' + (L === q.reponse ? " ok" : "") + '">' + L + ". " + E(q.options[L]) + (L === q.reponse ? "  ✓" : "") + '</div>';
      }).join("") +
      (q.explication ? '<div class="note" style="margin-top:6px">' + E(q.explication) + '</div>' : "") + '</div>';
  }

  function tableauReponses() {
    var p = etat.partie;
    if (!p || !p.lid) return "";
    var rep = etat.reponses || {}, res = (etat.resultats[p.lid] || {}).equipes || {}, eqs = OLY.listeEquipes(etat.equipes);
    var n = Object.keys(rep).length;
    var lignes = eqs.map(function (e) {
      var r = rep[e.id], s = res[e.id];
      var t = r ? OLY.formatTemps(r.at - p.debut) : "";
      var verdict = s ? (s.correct ? '<span class="ok">juste +' + s.points + '</span>' : '<span class="ko">faux</span>') : "";
      return '<tr><td>' + OLY.num3(e.num) + '</td><td>' + E(e.nom || "") + '</td><td>' + (r ? E(r.choix) : '<span class="note">—</span>') +
        '</td><td>' + t + '</td><td>' + verdict + '</td></tr>';
    }).join("");
    return '<h3>Réponses reçues : ' + n + ' / ' + eqs.length + '</h3><table class="t"><tr><th>N°</th><th>Équipe</th><th>Choix</th><th>Temps</th><th></th></tr>' + lignes + '</table>';
  }

  function rendrePilotage() {
    var p = etat.partie || { phase: "lobby" }, q = etat.questions[selection];
    var enCours = p.phase === "question" || p.phase === "cloture";
    var qCourante = enCours || p.phase === "revelation" ? etat.questions[p.qid] : null;
    var h = '<div class="etat-partie">État : <b>' + E(LIBELLES[p.phase] || p.phase) + '</b>' +
      (p.numero && (enCours || p.phase === "revelation") ? " — question n°" + p.numero : "") + '</div>';

    if (enCours) {
      h += '<div class="gros-chrono" id="c-chrono">—</div>' + apercu(qCourante);
      h += '<div class="rangee">' +
        (p.phase === "question" ? '<button class="btn" id="b-clore">Clore maintenant</button>' : "") +
        '<button class="btn btn-or" id="b-reveler">Révéler la réponse</button></div>';
    } else {
      if (p.phase === "revelation" && qCourante) {
        h += '<div class="note">Question révélée :</div>' + apercu(qCourante) +
          '<div class="rangee" style="margin-bottom:12px"><button class="btn btn-danger btn-petit" id="b-annuler">Annuler cette question (retirer les points)</button></div>';
        h += '<div class="note">Prochaine question :</div>';
      }
      h += apercu(q);
      h += '<div class="rangee">' +
        '<button class="btn btn-rose" id="b-lancer"' + (q ? "" : " disabled") + '>' + (q && etat.jouees[q.id] ? "Relancer (remplace l'ancien résultat)" : "Lancer cette question") + '</button>' +
        '<button class="btn" id="b-suivante">Sélectionner la suivante</button></div>';
    }
    h += tableauReponses();
    $("pilotage").innerHTML = h;

    if ($("b-lancer")) $("b-lancer").onclick = lancer;
    if ($("b-suivante")) $("b-suivante").onclick = function () { suivante(false); };
    if ($("b-clore")) $("b-clore").onclick = function () { db.set("partie/phase", "cloture"); };
    if ($("b-reveler")) $("b-reveler").onclick = reveler;
    if ($("b-annuler")) $("b-annuler").onclick = annuler;
    tic();
  }

  function suivante(silencieux) {
    var liste = OLY.listeQuestions(etat.questions), filtre = $("filtre-module").value;
    var courante = etat.questions[selection], ordre = courante ? courante.ordre : 0;
    var candidates = liste.filter(function (q) { return !etat.jouees[q.id] && (!filtre || q.module === filtre); });
    var apres = candidates.filter(function (q) { return q.ordre > ordre; });
    var s = apres[0] || candidates[0];
    if (s) { selection = s.id; rendreQuestions(); rendrePilotage(); }
    else if (silencieux !== true) alert("Toutes les questions de cette sélection ont été jouées.");
  }

  function lancer() {
    var q = etat.questions[selection];
    if (!q) return;
    if (!Object.keys(etat.equipes).length) { alert("Créez d'abord les équipes (colonne de droite)."); return; }
    var lid = OLY.idUnique(), maj = {};
    var numero = etat.jouees[q.id] || (Object.keys(etat.jouees).length + 1);
    Object.keys(etat.resultats).forEach(function (l) { if (etat.resultats[l] && etat.resultats[l].qid === q.id) maj["resultats/" + l] = null; });
    maj.partie = {
      phase: "question", lid: lid, qid: q.id, numero: numero, debut: TS, dureeMs: Math.round(q.duree * 1000),
      question: { module: q.module || "", niveau: q.niveau || 1, type: q.type, texte: q.texte, options: q.options }
    };
    maj["prive/jouees/" + q.id] = numero;
    clotureEnvoyee = null;
    db.update("", maj);
  }

  function reveler() {
    var p = etat.partie, q = etat.questions[p.qid];
    if (!p || !q) return;
    db.get("reponses/" + p.lid).then(function (rep) {
      var res = OLY.calculerResultats(q, p, rep || {}, R()), maj = {};
      maj["resultats/" + p.lid] = { qid: p.qid, numero: p.numero, equipes: res };
      maj["partie/phase"] = "revelation";
      maj["partie/reponse"] = q.reponse;
      maj["partie/explication"] = q.explication || null;
      return db.update("", maj);
    }).then(function () { suivante(true); });
  }

  function annuler() {
    var p = etat.partie;
    if (!p || !confirm("Annuler la question n°" + p.numero + " ? Les points attribués seront retirés.")) return;
    var maj = {};
    maj["resultats/" + p.lid] = null;
    maj["prive/jouees/" + p.qid] = null;
    maj.partie = { phase: "lobby" };
    db.update("", maj);
  }

  /* Écran de l'arène */
  $("aff-lobby").onclick = function () { db.set("partie", { phase: "lobby" }); };
  $("aff-classement").onclick = function () { db.set("partie", { phase: "classement", qualifies: false }); };
  $("aff-qualifies").onclick = function () { db.set("partie", { phase: "classement", qualifies: true }); };
  $("aff-message").onclick = function () {
    var t = $("message-texte").value.trim();
    if (t) db.set("partie", { phase: "message", message: t });
  };
  $("ouvrir-arene").onclick = function () { window.open("arene.html", "arene"); };

  /* Chrono et clôture automatique (1,2 s de marge pour le réseau) */
  function tic() {
    var p = etat.partie, el = $("c-chrono");
    if (!p) return;
    var r = OLY.restantMs(p);
    if (el) el.textContent = p.phase === "cloture" ? "Temps écoulé" : Math.ceil(r / 1000) + " s";
    if (p.phase === "question" && p.debut && db.now() > p.debut + p.dureeMs + 1200 && clotureEnvoyee !== p.lid) {
      clotureEnvoyee = p.lid;
      db.set("partie/phase", "cloture");
    }
  }
  setInterval(tic, 250);

  /* ============================================================ Équipes */
  function codeAleatoire(pris) {
    var c;
    do { c = String(1000 + Math.floor(Math.random() * 9000)); } while (pris[c]);
    pris[c] = true; return c;
  }

  $("creer-equipes").onclick = function () {
    var n = R().nbEquipes, existantes = etat.equipes || {};
    if (Object.keys(existantes).length &&
        !confirm("Recréer " + n + " équipes ? De nouveaux codes seront générés : les téléphones devront se reconnecter.")) return;
    var eqs = {}, codes = {}, pris = {};
    for (var i = 1; i <= n; i++) {
      var id = OLY.idEquipe(i), ancienne = existantes[id] || {};
      eqs[id] = { num: i, nom: ancienne.nom || ("Équipe " + i), ajust: Number(ancienne.ajust) || 0 };
      codes[id] = { code: codeAleatoire(pris) };
    }
    db.update("", { equipes: eqs, "prive/equipes": codes, liaisons: null });
  };

  function rendreEquipes() {
    var eqs = OLY.listeEquipes(etat.equipes);
    var cle = JSON.stringify(eqs.map(function (e) { return [e.id, e.num, e.nom, (etat.codes[e.id] || {}).code]; }));
    if (cle !== cleTableau) {
      cleTableau = cle;
      if (!eqs.length) { $("tableau-equipes").innerHTML = '<p class="note">Aucune équipe. Réglez le nombre d\'équipes puis cliquez sur « Créer ».</p>'; return; }
      $("tableau-equipes").innerHTML = '<table class="t"><tr><th></th><th>N°</th><th>Nom</th><th>Code</th><th>Ajust.</th><th>Total</th></tr>' +
        eqs.map(function (e) {
          return '<tr><td><span class="pastille" id="p-' + e.id + '"></span></td><td>' + OLY.num3(e.num) + '</td>' +
            '<td><input data-nom="' + e.id + '" value="' + E(e.nom || "") + '"></td>' +
            '<td><b>' + E((etat.codes[e.id] || {}).code || "—") + '</b></td>' +
            '<td style="width:58px"><input type="number" data-ajust="' + e.id + '" value="' + (Number(e.ajust) || 0) + '"></td>' +
            '<td><b id="t-' + e.id + '"></b></td></tr>';
        }).join("") + '</table><p class="note">Pastille verte = téléphone connecté. « Ajust. » = points ajoutés ou retirés à la main.</p>';
      Array.prototype.forEach.call(document.querySelectorAll("[data-nom]"), function (inp) {
        inp.onchange = function () { db.set("equipes/" + inp.getAttribute("data-nom") + "/nom", inp.value.trim() || null); };
      });
      Array.prototype.forEach.call(document.querySelectorAll("[data-ajust]"), function (inp) {
        inp.onchange = function () { db.set("equipes/" + inp.getAttribute("data-ajust") + "/ajust", Number(inp.value) || 0); };
      });
    }
    majDynamique();
  }

  function majDynamique() {
    var tot = OLY.totaux(etat.equipes, etat.resultats);
    OLY.listeEquipes(etat.equipes).forEach(function (e) {
      var p = $("p-" + e.id), t = $("t-" + e.id), a = document.querySelector('[data-ajust="' + e.id + '"]');
      if (p) p.className = "pastille" + (OLY.enLigne(e) ? " on" : "");
      if (t) t.textContent = tot[e.id] || 0;
      if (a && document.activeElement !== a) a.value = Number(e.ajust) || 0;
    });
  }
  setInterval(majDynamique, 2000);

  $("imprimer-cartes").onclick = function () {
    var url = location.href.split("#")[0].split("?")[0].replace(/console\.html$/i, "equipe.html");
    var cartes = OLY.listeEquipes(etat.equipes).map(function (e) {
      return '<div class="carte"><div class="n">' + OLY.num3(e.num) + '</div><div class="nom">' + E(e.nom || "") + '</div>' +
        '<div class="code">Code : <b>' + E((etat.codes[e.id] || {}).code || "") + '</b></div><div class="url">' + E(url) + '</div></div>';
    }).join("");
    var w = window.open("", "cartes");
    w.document.write('<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Cartes des équipes</title><style>' +
      'body{font-family:Cambria,Georgia,serif;margin:20px}.g{display:grid;grid-template-columns:1fr 1fr;gap:14px}' +
      '.carte{border:2px solid #111;border-radius:12px;padding:18px;text-align:center;page-break-inside:avoid}' +
      '.n{font-size:54px;font-weight:bold;letter-spacing:.06em;color:#c2185b}.nom{font-size:18px;margin:4px 0 10px}' +
      '.code{font-size:22px}.url{font-size:11px;color:#555;margin-top:8px;word-break:break-all}</style></head><body>' +
      '<h2>' + E(R().titre) + ' — cartes des équipes</h2><div class="g">' + cartes + '</div><script>window.print()<\/script></body></html>');
    w.document.close();
  };

  /* ============================================================ Réglages */
  function remplirReglages() {
    var r = R();
    $("r-titre").value = r.titre || ""; $("r-sous").value = r.sousTitre || "";
    $("r-nb").value = r.nbEquipes; $("r-points").value = r.pointsBonneReponse;
    $("r-bonus").value = (r.bonusVitesse || []).join(", "); $("r-qualifies").value = r.qualifies || 6;
  }
  $("r-enregistrer").onclick = function () {
    var c = Object.assign({}, etat.config || {}, {
      titre: $("r-titre").value.trim() || "Olympiades de la Finance",
      sousTitre: $("r-sous").value.trim(),
      nbEquipes: Number($("r-nb").value) || 12,
      pointsBonneReponse: Number($("r-points").value) || 0,
      bonusVitesse: $("r-bonus").value.split(/[,; ]+/).filter(Boolean).map(Number),
      qualifies: Number($("r-qualifies").value) || 6
    });
    db.set("config", c).then(function () { $("r-msg").textContent = "Réglages enregistrés."; setTimeout(function () { $("r-msg").textContent = ""; }, 2500); });
  };
  $("raz-partie").onclick = function () {
    if (!confirm("Remettre tous les scores à zéro et effacer toutes les réponses ?")) return;
    var maj = { partie: { phase: "lobby" }, resultats: null, reponses: null, repondu: null, "prive/jouees": null };
    Object.keys(etat.equipes).forEach(function (id) { maj["equipes/" + id + "/ajust"] = 0; });
    db.update("", maj);
  };
  Array.prototype.forEach.call(document.querySelectorAll("[data-onglet]"), function (b) {
    b.onclick = function () {
      Array.prototype.forEach.call(document.querySelectorAll("[data-onglet]"), function (x) {
        x.classList.toggle("actif", x === b); $(x.getAttribute("data-onglet")).classList.toggle("cache", x !== b);
      });
    };
  });

  /* ============================================================ Démarrage */
  function bloquer(html) { $("blocage").innerHTML = html; $("blocage").classList.remove("cache"); }

  db.ready().then(function () {
    return db.get("admin").then(function (a) {
      if (!a) return db.set("admin", db.uid()).then(function () { return true; });
      return db.mode === "demo" || a === db.uid();
    });
  }).then(function (autorise) {
    if (!autorise) {
      bloquer('<h1>Console verrouillée</h1><p>Cette console est déjà attribuée à un autre navigateur.</p>' +
        '<p>Pour la reprendre depuis cet ordinateur : dans Firebase, onglet <b>Realtime Database → Données</b>, supprimez la clé <b>admin</b>, puis rechargez cette page.</p>');
      return;
    }
    $("console").classList.remove("cache");
    $("info-mode").textContent = db.mode === "demo" ? "Mode démo (local)" : "Connecté à Firebase";

    db.on("config", function (v) {
      var premier = etat.config === null;
      etat.config = v;
      if (!v) { var d = OLY.reglages({}); d.qualifies = 6; delete d.dureeParDefaut; db.set("config", d); return; }
      if (premier || !document.activeElement || !document.activeElement.id || document.activeElement.id.indexOf("r-") !== 0) remplirReglages();
    });
    db.on("equipes", function (v) { etat.equipes = v || {}; rendreEquipes(); });
    db.on("prive/equipes", function (v) { etat.codes = v || {}; rendreEquipes(); });
    db.on("prive/questions", function (v) {
      etat.questions = v || {};
      if (!etat.questions[selection]) { var l = OLY.listeQuestions(etat.questions).filter(function (q) { return !etat.jouees[q.id]; }); selection = l.length ? l[0].id : null; }
      rendreQuestions(); rendrePilotage();
    });
    db.on("prive/jouees", function (v) { etat.jouees = v || {}; rendreQuestions(); });
    db.on("resultats", function (v) { etat.resultats = v || {}; majDynamique(); rendrePilotage(); });
    db.on("partie", function (v) {
      etat.partie = v;
      var lid = v && v.lid;
      if (lid !== lidEcoute) {
        if (stopReponses) stopReponses();
        etat.reponses = {}; lidEcoute = lid;
        stopReponses = lid ? db.on("reponses/" + lid, function (r) { etat.reponses = r || {}; rendrePilotage(); }) : null;
      }
      rendrePilotage();
    });
  }).catch(function (e) {
    bloquer('<h1>Connexion impossible</h1><p class="ko">' + E(e.message) + '</p><p>Vérifiez la configuration dans js/config.js (voir LISEZMOI).</p>');
  });
})();
