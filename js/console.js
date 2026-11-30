/* =========================================================================
   CONSOLE DE L'ANIMATRICE
   ========================================================================= */
(function () {
  "use strict";
  var db = OLY.db, E = OLY.echap, TS = db.TS;
  var $ = function (id) { return document.getElementById(id); };

  var etat = { config: null, equipes: {}, codes: {}, partie: null, questions: {}, jouees: {}, resultats: {}, reponses: {}, jeux: {}, priveJeux: {} };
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
    if (jeuActif()) { alert("Un jeu est en cours : terminez-le avant de lancer une question libre."); return; }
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
  OLY.horloge(tic, 250);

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
    var tot = OLY.totaux(etat.equipes, etat.resultats, etat.jeux);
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
    var maj = { partie: { phase: "lobby" }, resultats: null, reponses: null, repondu: null, jeux: null, actions: null, "prive/jouees": null };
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

  /* ============================================================ LES JEUX */
  var JEUX = OLY.JEUX, ORDRE = OLY.ORDRE_JEUX;
  var jeuOuvert = "quiz", envoyes = {}, cleChamps = "", cleParticipants = "";

  function SJ(id) { return (etat.jeux && etat.jeux[id]) || null; }
  function jeuActif() {
    for (var i = 0; i < ORDRE.length; i++) { var s = SJ(ORDRE[i]); if (s && (s.etat === "en_cours" || s.etat === "prepare")) return ORDRE[i]; }
    return null;
  }
  function cfgJ(id) { return OLY.cfgJeu(id, SJ(id)); }
  function priveJ(id) { return Object.assign({}, JEUX[id].PRIVE || {}, (etat.priveJeux || {})[id] || {}); }

  /* ---------- onglets ---------- */
  (function () {
    var bar = $("onglets-jeux");
    ORDRE.forEach(function (id) {
      var b = document.createElement("button");
      b.className = "btn"; b.setAttribute("data-jeu", id);
      b.textContent = JEUX[id].num + " · " + JEUX[id].nom;
      bar.appendChild(b);
    });
    Array.prototype.forEach.call(bar.querySelectorAll("[data-jeu]"), function (b) {
      b.onclick = function () {
        jeuOuvert = b.getAttribute("data-jeu");
        Array.prototype.forEach.call(bar.querySelectorAll("[data-jeu]"), function (x) { x.classList.toggle("actif", x === b); });
        $("o-quiz").classList.toggle("cache", jeuOuvert !== "quiz");
        $("o-jeu").classList.toggle("cache", jeuOuvert === "quiz");
        cleChamps = ""; cleParticipants = "";
        rendreJeu();
      };
    });
  })();

  /* ---------- réglages ---------- */
  function modules() {
    var m = [];
    OLY.listeQuestions(etat.questions).forEach(function (q) { if (q.module && m.indexOf(q.module) < 0) m.push(q.module); });
    return m;
  }
  function rendreChamps(id, verrou) {
    var J = JEUX[id], c = cfgJ(id), pv = priveJ(id), mods = modules();
    var cle = id + "|" + verrou + "|" + mods.join(",") + "|" + JSON.stringify(SJ(id) && SJ(id).config) + JSON.stringify(pv);
    if (cle === cleChamps) return;
    cleChamps = cle;
    var cases = [], h = '<div class="grille-champs">';
    J.champs.forEach(function (ch) {
      var v = ch.prive ? pv[ch.id] : c[ch.id], dis = verrou ? " disabled" : "", attr = ' data-champ="' + ch.id + '"' + (ch.prive ? ' data-prive="1"' : "") + dis;
      if (ch.type === "case") { cases.push('<label class="note"><input type="checkbox"' + attr + (v ? " checked" : "") + '> ' + E(ch.label) + '</label>'); return; }
      h += '<label class="champ' + (ch.prive ? " secret" : "") + '">' + E(ch.label);
      if (ch.type === "nombre") h += '<input type="number"' + attr + ' value="' + E(v) + '">';
      else if (ch.type === "liste") h += '<input' + attr + ' value="' + E((v || []).join ? v.join(", ") : v) + '">';
      else if (ch.type === "choix") h += '<select' + attr + '>' + ch.options.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === v ? " selected" : "") + '>' + E(o[1]) + '</option>'; }).join("") + '</select>';
      else if (ch.type === "module") h += '<select' + attr + '><option value="">Tous les modules</option>' + mods.map(function (m) { return '<option' + (m === v ? " selected" : "") + '>' + E(m) + '</option>'; }).join("") + '</select>';
      h += '</label>';
    });
    h += '</div><div class="rangee">' + cases.join("") + '</div>';
    $("jeu-reglages").innerHTML = h;
    Array.prototype.forEach.call($("jeu-reglages").querySelectorAll("[data-champ]"), function (el) {
      el.addEventListener("change", function () {
        var ch = J.champs.filter(function (x) { return x.id === el.getAttribute("data-champ"); })[0];
        if (ch && ch.distanceAuto && J.distanceAuto) { var d = $("jeu-reglages").querySelector('[data-champ="distance"]'); if (d) d.value = J.distanceAuto(Number(el.value) || 1); }
        if (ch && ch.participants) cleParticipants = "";
        infoJeu(id); rendreParticipants(id, false);
      });
    });
  }
  function lireChamps(id) {
    var J = JEUX[id], cfg = Object.assign({}, cfgJ(id)), pv = priveJ(id);
    Array.prototype.forEach.call($("jeu-reglages").querySelectorAll("[data-champ]"), function (el) {
      var k = el.getAttribute("data-champ"), ch = J.champs.filter(function (x) { return x.id === k; })[0], v;
      if (ch.type === "case") v = el.checked;
      else if (ch.type === "nombre") v = Number(el.value) || J.REGLAGES[k] || (J.PRIVE || {})[k] || 0;
      else if (ch.type === "liste") v = el.value.split(/[,; ]+/).filter(Boolean).map(Number);
      else v = el.value;
      if (ch.prive) pv[k] = v; else cfg[k] = v;
    });
    return { cfg: cfg, prive: pv };
  }
  function questionsPour(id, c) {
    var l = OLY.listeQuestions(etat.questions).filter(function (q) {
      return (!c.module || q.module === c.module) && (!c.exclureJouees || !etat.jouees[q.id]) && (id !== "pont" || c.types !== "vf" || q.type === "vf");
    });
    if (c.ordre === "hasard") for (var i = l.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = l[i]; l[i] = l[j]; l[j] = t; }
    return l;
  }
  function infoJeu(id) {
    var J = JEUX[id], c = lireChamps(id).cfg, dispo = questionsPour(id, c).length;
    var parQ = c.dureeQ + c.pause + 3 + (id === "billes" ? c.dureeMise + 2 : 0);
    var h = "Questions disponibles : <b>" + dispo + "</b> · environ <b>" + parQ + " s</b> par question";
    if (J.phase === 1) {
      var estim = Math.round(Math.min(c.nbQuestions, dispo) * parQ / 60);
      h += " · durée estimée <b>≈ " + estim + " min</b> (plafond " + c.tempsMaxMin + " min)";
      if (estim > c.tempsMaxMin) h += ' · <span class="ko">le temps maximum arrêtera le jeu avant la dernière question</span>';
      if (dispo < c.nbQuestions) h += ' · <span class="ko">pas assez de questions</span>';
    }
    if (id === "biscuits") h += '<br>Les réglages marqués d\'un cadenas sont secrets : ils ne sont jamais envoyés aux téléphones.';
    $("jeu-info").innerHTML = h;
  }

  /* ---------- participants (phase 2) ---------- */
  function participantsDefaut(id, n) {
    var cl = OLY.classement(etat.equipes, etat.resultats, etat.jeux).map(function (e) { return e.id; });
    if (id === "pont") {
      var C = SJ("corde");
      if (C && C.etat === "termine") {
        var q = cl.filter(function (e) { return C.equipes[e] && C.equipes[e].statut === "qualifie"; });
        if (q.length >= 2) return { ordre: cl, choisis: q };
      }
    }
    return { ordre: cl, choisis: cl.slice(0, n) };
  }
  function rendreParticipants(id, verrou) {
    var J = JEUX[id], zone = $("jeu-participants");
    if (!J.avecParticipants) { zone.innerHTML = ""; return; }
    var S = SJ(id);
    if (verrou && S) {
      zone.innerHTML = '<p class="note">Équipes en jeu : ' + Object.keys(S.equipes || {}).map(function (e) { return OLY.num3((etat.equipes[e] || {}).num || 0); }).join(", ") + '</p>';
      cleParticipants = ""; return;
    }
    var nEl = $("jeu-reglages").querySelector('[data-champ="nbParticipants"]'), n = Number(nEl && nEl.value) || 6;
    var d = participantsDefaut(id, n), cle = id + "|" + n + "|" + d.ordre.join(",") + "|" + d.choisis.join(",");
    if (cle === cleParticipants) return;
    cleParticipants = cle;
    zone.innerHTML = '<h3>Équipes en jeu (dans l\'ordre du classement : 1re contre dernière…)</h3><div class="rangee">' +
      d.ordre.map(function (eid, i) {
        var e = etat.equipes[eid] || {};
        return '<label class="note" style="min-width:150px"><input type="checkbox" data-part="' + eid + '"' + (d.choisis.indexOf(eid) >= 0 ? " checked" : "") + '> ' +
          (i + 1) + '. ' + OLY.num3(e.num || 0) + ' ' + E(e.nom || "") + '</label>';
      }).join("") + '</div>';
  }
  function participantsChoisis() {
    return Array.prototype.filter.call(document.querySelectorAll("[data-part]"), function (x) { return x.checked; })
      .map(function (x) { return x.getAttribute("data-part"); });
  }

  /* ---------- déroulement ---------- */
  function preparerJeu(id) {
    var J = JEUX[id], S = SJ(id), autre = jeuActif();
    if (autre && autre !== id) { alert("Le jeu « " + JEUX[autre].nom + " » est en cours. Terminez-le d'abord."); return; }
    if (!Object.keys(etat.equipes).length) { alert("Créez d'abord les équipes."); return; }
    if (S && S.etat === "termine" && !confirm("Préparer une nouvelle manche efface les résultats actuels de « " + J.nom + " ». Continuer ?")) return;
    var lu = lireChamps(id), c = lu.cfg, l = questionsPour(id, c);
    if (!l.length) { alert("Aucune question disponible avec ces critères."); return; }
    var n = J.phase === 1 ? c.nbQuestions : Math.min(l.length, 100);
    if (J.phase === 1 && l.length < n) {
      if (!confirm("Seulement " + l.length + " questions disponibles. Jouer avec " + l.length + " questions ?")) return;
      n = l.length;
    }
    c.nbQuestions = n;
    var eids = J.avecParticipants ? participantsChoisis() : OLY.listeEquipes(etat.equipes).map(function (e) { return e.id; });
    if (eids.length < 2) { alert("Il faut au moins 2 équipes en jeu."); return; }
    var maj = {};
    maj["jeux/" + id] = Object.assign({ config: c, etat: "prepare", file: l.slice(0, n).map(function (q) { return q.id; }), index: 0, auto: true }, J.init(eids, c));
    if (J.PRIVE) maj["prive/jeux/" + id] = lu.prive;
    maj.partie = { phase: "depart", jeu: id };
    db.update("", maj);
  }

  function ouvrirAction(id, type, i, extra) {
    var S = SJ(id), c = cfgJ(id), q = etat.questions[(S.file || [])[i]] || {}, maj = extra || {};
    maj.partie = { phase: "action", jeu: id, numero: i + 1, total: (S.file || []).length,
      action: { cle: type + "-" + OLY.idUnique(), type: type, index: i, debut: TS,
                dureeMs: 1000 * (type === "forme" ? c.dureeChoix : c.dureeMise), module: q.module || "", niveau: q.niveau || 1 } };
    db.update("", maj);
  }
  function avantQuestion(id, i, extra) {
    var J = JEUX[id];
    if (J.actionAvantQuestion) ouvrirAction(id, J.actionAvantQuestion, i, extra);
    else lancerJeu(id, i, extra);
  }
  function lancerJeu(id, i, extra) {
    var J = JEUX[id], S = SJ(id), c = cfgJ(id), file = S.file || [], maj = extra || {};
    var q = etat.questions[file[i]];
    if (!q) { if (i + 1 < file.length) return lancerJeu(id, i + 1, maj); maj["jeux/" + id + "/index"] = file.length; return db.update("", maj); }
    maj.partie = { phase: "question", jeu: id, lid: OLY.idUnique(), qid: q.id, numero: i + 1, total: J.phase === 1 ? file.length : null,
      debut: TS, dureeMs: Math.round((c.dureeFichier ? q.duree : c.dureeQ) * 1000),
      question: { module: q.module || "", niveau: q.niveau || 1, type: q.type, texte: q.texte, options: q.options } };
    maj["jeux/" + id + "/index"] = i + 1;
    maj["prive/jouees/" + q.id] = J.num + "-" + (i + 1);
    clotureEnvoyee = null;
    db.update("", maj);
  }
  function demarrerJeu(id) {
    var J = JEUX[id], maj = {};
    maj["jeux/" + id + "/etat"] = "en_cours"; maj["jeux/" + id + "/debut"] = TS; maj["jeux/" + id + "/auto"] = true;
    if (J.actionDepart) ouvrirAction(id, J.actionDepart, 0, maj);
    else avantQuestion(id, 0, maj);
  }
  function fermerAction() {
    var p = etat.partie, id = p.jeu, J = JEUX[id], a = p.action;
    envoyes["act:" + a.cle] = 1;
    db.get("actions/" + a.cle).then(function (acts) {
      var rel = J.appliquerAction(SJ(id), a.type, acts || {}), maj = {};
      Object.keys(rel).forEach(function (k) { maj["jeux/" + id + "/" + k] = rel[k]; });
      lancerJeu(id, a.index, maj);
    });
  }
  function revelerJeu() {
    var p = etat.partie, id = p && p.jeu, J = JEUX[id], S = SJ(id), q = p && etat.questions[p.qid];
    if (!J || !S || !q) return;
    envoyes["rev:" + p.lid] = 1;
    db.get("reponses/" + p.lid).then(function (rep) {
      var out = J.avancer(S, q, p, rep || {}, { tol: R().toleranceMs, prive: priveJ(id) }), maj = {};
      Object.keys(out.maj).forEach(function (k) { maj["jeux/" + id + "/" + k] = out.maj[k]; });
      maj["resultats/" + p.lid] = { qid: p.qid, numero: p.numero, jeu: id, equipes: out.resultats };
      maj["partie/phase"] = "revelation"; maj["partie/reponse"] = q.reponse;
      maj["partie/explication"] = q.explication || null; maj["partie/reveleA"] = TS;
      return db.update("", maj);
    });
  }
  function tempsEcoule(id) {
    var S = SJ(id), c = cfgJ(id);
    return JEUX[id].phase === 1 && S && S.debut && c.tempsMaxMin && db.now() > S.debut + c.tempsMaxMin * 60000;
  }
  function suivanteJeu(id) {
    var J = JEUX[id], S = SJ(id);
    if (!S) return;
    if (J.fini(S)) return terminerJeu(id);
    if ((S.index || 0) >= (S.file || []).length || tempsEcoule(id)) {
      var maj = {};
      if (J.forcer) { var f = J.forcer(S); Object.keys(f).forEach(function (k) { maj["jeux/" + id + "/" + k] = f[k]; }); }
      return terminerJeu(id, maj);
    }
    avantQuestion(id, S.index || 0);
  }
  function terminerJeu(id, extra) {
    var maj = extra || {};
    maj["jeux/" + id + "/etat"] = "termine"; maj["jeux/" + id + "/fin"] = TS;
    maj.partie = { phase: "fin", jeu: id };
    db.update("", maj);
  }

  /* Enchaînement automatique */
  function moteurJeux() {
    var p = etat.partie;
    if (!p || !p.jeu || !JEUX[p.jeu]) return;
    var id = p.jeu, S = SJ(id);
    if (!S || S.etat !== "en_cours") return;
    var now = db.now();
    if (p.phase === "action" && p.action && p.action.debut && now > p.action.debut + p.action.dureeMs + 1200 && !envoyes["act:" + p.action.cle]) fermerAction();
    if (p.phase === "cloture" && !envoyes["rev:" + p.lid]) revelerJeu();
    if (p.phase === "revelation" && S.auto && p.reveleA && !envoyes["next:" + p.lid] && now > p.reveleA + cfgJ(id).pause * 1000) {
      envoyes["next:" + p.lid] = 1; suivanteJeu(id);
    }
  }
  OLY.horloge(function () { moteurJeux(); majChronoJeu(); }, 250);

  function majChronoJeu() {
    var p = etat.partie, el = $("j-chrono"), eg = $("j-chrono-jeu");
    if (el && p) {
      el.textContent = p.phase === "question" ? Math.ceil(OLY.restantMs(p) / 1000) + " s" :
        p.phase === "action" && p.action && p.action.debut ? "choix : " + Math.max(0, Math.ceil((p.action.debut + p.action.dureeMs - db.now()) / 1000)) + " s" :
        p.phase === "cloture" ? "temps écoulé" : p.phase === "revelation" ? "révélation" : "";
    }
    if (eg && jeuOuvert !== "quiz") {
      var S = SJ(jeuOuvert), c = cfgJ(jeuOuvert);
      eg.textContent = S && S.debut ? OLY.formatMinutes(Math.max(0, S.debut + c.tempsMaxMin * 60000 - db.now())) : "";
    }
  }

  /* ---------- rendu du panneau ---------- */
  var LIB_ETAT = { prepare: "Prêt à démarrer", en_cours: "En cours", termine: "Terminé" };
  function rendreJeu() {
    if (jeuOuvert === "quiz") return;
    var id = jeuOuvert, J = JEUX[id], S = SJ(id), p = etat.partie || {}, c = cfgJ(id);
    var verrou = !!(S && (S.etat === "en_cours" || S.etat === "prepare"));
    rendreChamps(id, verrou);
    infoJeu(id);
    rendreParticipants(id, verrou);

    var txt = !S ? "Non préparé" : LIB_ETAT[S.etat] + (S.etat === "en_cours" ? (S.auto ? " — enchaînement automatique" : " — pause après cette question") : "");
    $("jeu-etat").innerHTML = '<div class="etat-partie">' + E(J.nom) + ' : <b>' + E(txt) + '</b>' +
      (S && S.file ? " · question " + Math.min(S.index || 0, S.file.length) + (J.phase === 1 ? " / " + S.file.length : "") : "") +
      (S && S.etat === "en_cours" && p.jeu === id ? ' · <span id="j-chrono"></span>' : "") +
      (S && S.etat === "en_cours" && J.phase === 1 ? ' · temps de jeu restant <b id="j-chrono-jeu"></b>' : "") + '</div>';

    var b = "";
    if (!S || S.etat === "termine") {
      b += '<button class="btn btn-rose" id="j-preparer">' + (S ? "Préparer une nouvelle manche" : "Préparer le jeu") + '</button>';
      if (S) b += '<button class="btn btn-or" id="j-resultat">Afficher le résultat du jeu</button>';
    } else if (S.etat === "prepare") {
      b += '<button class="btn btn-vert" id="j-demarrer">▶ Démarrer le jeu</button><button class="btn" id="j-annuler">Annuler la préparation</button>';
    } else {
      b += S.auto ? '<button class="btn" id="j-pause">⏸ Pause après cette question</button>' : '<button class="btn btn-vert" id="j-reprendre">▶ Reprendre l\'enchaînement</button>';
      if (p.jeu === id && p.phase === "action") b += '<button class="btn btn-or" id="j-fermer">Fermer les choix maintenant</button>';
      else if (p.jeu === id && (p.phase === "question" || p.phase === "cloture")) b += '<button class="btn btn-or" id="j-reveler">Révéler maintenant</button>';
      else if (!S.auto || p.jeu !== id || p.phase !== "revelation") b += '<button class="btn btn-rose" id="j-suivante">Question suivante</button>';
      b += '<button class="btn btn-danger" id="j-terminer">⏹ Terminer le jeu</button>';
    }
    $("jeu-boutons").innerHTML = b;
    var on = function (k, f) { if ($(k)) $(k).onclick = f; };
    on("j-preparer", function () { preparerJeu(id); });
    on("j-resultat", function () { db.set("partie", { phase: "fin", jeu: id }); });
    on("j-demarrer", function () { demarrerJeu(id); });
    on("j-annuler", function () { var m = {}; m["jeux/" + id] = null; m.partie = { phase: "lobby" }; db.update("", m); });
    on("j-pause", function () { db.set("jeux/" + id + "/auto", false); });
    on("j-reprendre", function () { db.set("jeux/" + id + "/auto", true); if (p.lid) delete envoyes["next:" + p.lid]; });
    on("j-fermer", fermerAction);
    on("j-reveler", revelerJeu);
    on("j-suivante", function () { if (p.lid) envoyes["next:" + p.lid] = 1; suivanteJeu(id); });
    on("j-terminer", function () {
      if (!confirm("Terminer « " + J.nom + " » maintenant ? La question en cours ne sera pas comptée.")) return;
      var maj = {};
      if (J.forcer && !J.fini(S)) { var f = J.forcer(S); Object.keys(f).forEach(function (k) { maj["jeux/" + id + "/" + k] = f[k]; }); }
      terminerJeu(id, maj);
    });

    /* suivi */
    if (S && S.equipes) {
      var res = p.jeu === id && p.lid ? ((etat.resultats[p.lid] || {}).equipes || {}) : {}, n100 = J.aScore ? OLY.score100(id, S) : null;
      $("jeu-suivi").innerHTML = '<h3>Équipes</h3><table class="t"><tr><th>#</th><th>N°</th><th>Équipe</th>' +
        J.colonnes.map(function (x) { return '<th>' + E(x) + '</th>'; }).join("") +
        (J.aScore ? '<th>Score</th><th>/100</th>' : "") + '<th>Dernière question</th></tr>' +
        J.classement(S).map(function (eid, i) {
          var e = etat.equipes[eid] || {}, r = res[eid], d = "";
          if (r && p.phase === "revelation") d = r.sansReponse ? '<span class="ko">sans réponse</span>' : r.correct ? '<span class="ok">juste' + (r.points ? " +" + r.points : "") + '</span>' : '<span class="ko">faux</span>';
          if (r && r.rejouee) d = '<span class="note">dalle rejouée</span>';
          return '<tr><td>' + (i + 1) + '</td><td>' + OLY.num3(e.num || 0) + '</td><td>' + E(e.nom || "") + '</td>' +
            J.detailTable(S, eid).map(function (x) { return '<td>' + E(x) + '</td>'; }).join("") +
            (J.aScore ? '<td><b>' + J.score(S.equipes[eid], S) + '</b></td><td>' + n100[eid] + '</td>' : "") + '<td>' + d + '</td></tr>';
        }).join("") + '</table>';
    } else $("jeu-suivi").innerHTML = '<p class="note">Réglez le jeu puis cliquez sur « Préparer le jeu » : l\'arène affiche l\'écran de départ.</p>';
    majChronoJeu();
  }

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
      rendreQuestions(); rendrePilotage(); rendreJeu();
    });
    db.on("prive/jouees", function (v) { etat.jouees = v || {}; rendreQuestions(); });
    db.on("resultats", function (v) { etat.resultats = v || {}; majDynamique(); rendrePilotage(); });
    db.on("jeux", function (v) { etat.jeux = v || {}; majDynamique(); rendreJeu(); });
    db.on("prive/jeux", function (v) { etat.priveJeux = v || {}; });
    db.on("partie", function (v) {
      etat.partie = v;
      var lid = v && v.lid;
      if (lid !== lidEcoute) {
        if (stopReponses) stopReponses();
        etat.reponses = {}; lidEcoute = lid;
        stopReponses = lid ? db.on("reponses/" + lid, function (r) { etat.reponses = r || {}; rendrePilotage(); }) : null;
      }
      rendrePilotage(); rendreJeu();
    });
  }).catch(function (e) {
    bloquer('<h1>Connexion impossible</h1><p class="ko">' + E(e.message) + '</p><p>Vérifiez la configuration dans js/config.js (voir LISEZMOI).</p>');
  });
})();
