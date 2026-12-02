/* =========================================================================
   CONSOLE DE L'ANIMATRICE
   ========================================================================= */
(function () {
  "use strict";
  var db = OLY.db, E = OLY.echap, TS = db.TS;
  var $ = function (id) { return document.getElementById(id); };

  var etat = { config: null, equipes: {}, codes: {}, partie: null, questions: {}, jouees: {}, resultats: {}, reponses: {}, jeux: {}, priveJeux: {}, jokers: {}, jokersUse: {}, effets: {} };
  var stopActionsC = null, cleActionsC = null;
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
    revelation: "Réponse révélée", classement: "Classement affiché", message: "Message affiché", pause: "Pause affichée", recompenses: "Palmarès affiché", compte: "Compte à rebours" };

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
  $("aff-qualifies").onclick = function () {
    var nq = Number(R().qualifies) || 6, cl = OLY.classement(etat.equipes, etat.resultats, etat.jeux), maj = {}, sauvees = Object.assign({}, (etat.config || {}).sauvees || {});
    if (jokersActifs()) cl.slice(nq).forEach(function (e) {
      var im = jokerDispo(e.id, "immunite");
      if (im && !sauvees[e.id]) { sauvees[e.id] = true; consommer(maj, im); annoncer(maj, "🛡️ " + nomEq(e.id) + " est repêchée grâce à son immunité !"); }
    });
    maj["config/sauvees"] = sauvees;
    maj.partie = { phase: "classement", qualifies: true };
    db.update("", maj);
  };
  $("aff-pause").onclick = function () {
    var min = Math.max(1, Number($("pause-min").value) || 15);
    db.set("partie", { phase: "pause", raison: $("pause-raison").value.trim() || "Pause", debut: TS, dureeMs: min * 60000, classement: $("pause-classement").checked });
  };
  $("aff-message").onclick = function () {
    var t = $("message-texte").value.trim();
    if (t) db.set("partie", { phase: "message", message: t });
  };
  $("ouvrir-arene").onclick = function () { window.open("arene.html", "arene"); };
  $("ouvrir-surveillance").onclick = function () { window.open("surveillance.html", "surveillance"); };
  $("ouvrir-bots").onclick = function () { window.open("bots.html", "bots"); };

  /* Chrono et clôture automatique (1,2 s de marge pour le réseau) */
  function tic() {
    var p = etat.partie, el = $("c-chrono");
    if (!p) return;
    var r = OLY.restantMs(p);
    if (el) el.textContent = p.phase === "cloture" ? "Temps écoulé" : Math.ceil(r / 1000) + " s";
    if (p.phase === "question" && p.debut && db.now() > p.debut + p.dureeMs + 1200 && clotureEnvoyee !== p.lid && !(p.jeu && OLY.JEUX[p.jeu] && OLY.JEUX[p.jeu].perso)) {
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

  /* Créer ou ajuster le nombre d'équipes : les équipes existantes gardent leur nom,
     leur code et leur téléphone ; on ajoute ou on retire seulement la différence. */
  $("creer-equipes").onclick = function () {
    var n = Math.max(2, Math.min(40, Number($("nb-equipes").value) || R().nbEquipes)), existantes = etat.equipes || {};
    var ids = Object.keys(existantes), maj = {}, pris = {};
    Object.keys(etat.codes || {}).forEach(function (id) { pris[(etat.codes[id] || {}).code] = true; });
    var retirees = ids.filter(function (id) { return (existantes[id].num || 0) > n; });
    if (retirees.length && !confirm("Retirer " + retirees.length + " équipe(s) (n° " + retirees.map(function (id) { return OLY.num3(existantes[id].num); }).join(", ") + ") ? Leurs points seront supprimés.")) return;
    for (var i = 1; i <= n; i++) {
      var id = OLY.idEquipe(i);
      if (existantes[id]) continue;
      maj["equipes/" + id] = { num: i, nom: "Équipe " + i, ajust: 0 };
      maj["prive/equipes/" + id] = { code: codeAleatoire(pris) };
    }
    retirees.forEach(function (id) { maj["equipes/" + id] = null; maj["prive/equipes/" + id] = null; maj["liaisons/" + id] = null; });
    maj["config/nbEquipes"] = n;
    db.update("", maj);
  };
  $("regenerer-codes").onclick = function () {
    if (!confirm("Générer de nouveaux codes pour toutes les équipes ? Tous les téléphones devront se reconnecter avec leur nouvelle carte.")) return;
    var maj = { liaisons: null }, pris = {};
    Object.keys(etat.equipes || {}).forEach(function (id) { maj["prive/equipes/" + id] = { code: codeAleatoire(pris) }; });
    db.update("", maj);
  };

  function rendreEquipes() {
    var eqs = OLY.listeEquipes(etat.equipes);
    if (document.activeElement !== $("nb-equipes") && eqs.length) $("nb-equipes").value = eqs.length;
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
    if (document.activeElement !== $("nb-equipes")) $("nb-equipes").value = Object.keys(etat.equipes || {}).length || r.nbEquipes;
    $("r-bonus").value = (r.bonusVitesse || []).join(", "); $("r-qualifies").value = r.qualifies || 6;
    var e = (etat.config && etat.config.entete) || {};
    ["gauche", "centre", "droite"].forEach(function (k) {
      var t = document.querySelector('[data-zone="' + k + '"]'), z = e[k] || {};
      if (document.activeElement !== t) t.value = z.texte != null ? z.texte : (k === "centre" ? r.titre : k === "droite" ? (r.sousTitre || "") : "");
      $("ap-" + k).innerHTML = z.image ? '<img src="' + z.image + '" alt=""><button class="btn btn-petit btn-danger" data-retirer="' + k + '">Retirer l\'image</button>' : '<span class="note">Pas d\'image</span>';
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-retirer]"), function (b) {
      b.onclick = function () { db.set("config/entete/" + b.getAttribute("data-retirer") + "/image", null); };
    });
  }
  /* Image d'en-tête : redimensionnée dans le navigateur avant d'être enregistrée */
  Array.prototype.forEach.call(document.querySelectorAll("[data-image]"), function (inp) {
    inp.onchange = function () {
      var f = inp.files[0], k = inp.getAttribute("data-image");
      if (!f) return;
      var lecteur = new FileReader();
      lecteur.onload = function () {
        var img = new Image();
        img.onload = function () {
          var ech = Math.min(1, 600 / img.width, 240 / img.height), cv = document.createElement("canvas");
          cv.width = Math.round(img.width * ech); cv.height = Math.round(img.height * ech);
          cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
          var url = cv.toDataURL("image/png");
          if (url.length > 400000) url = cv.toDataURL("image/jpeg", 0.85);
          db.set("config/entete/" + k + "/image", url);
          inp.value = "";
        };
        img.onerror = function () { alert("Image illisible : utilisez un fichier PNG ou JPG."); };
        img.src = lecteur.result;
      };
      lecteur.readAsDataURL(f);
    };
  });
  $("r-enregistrer-2").onclick = function () { $("r-enregistrer").onclick(); };
  $("r-enregistrer").onclick = function () {
    var ent = JSON.parse(JSON.stringify((etat.config && etat.config.entete) || {}));
    ["gauche", "centre", "droite"].forEach(function (k) {
      ent[k] = ent[k] || {}; ent[k].texte = document.querySelector('[data-zone="' + k + '"]').value;
    });
    var c = Object.assign({}, etat.config || {}, {
      entete: ent,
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
    var maj = { partie: { phase: "lobby" }, resultats: null, reponses: null, repondu: null, jeux: null, actions: null, "prive/jouees": null,
      jokers: null, jokersUse: null, effets: null, annonces: null, "config/sauvees": null, surveillance: null };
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
  var jeuOuvert = "libre", envoyes = {}, cleChamps = "", cleParticipants = "";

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
      b.textContent = JEUX[id].num ? JEUX[id].num + " · " + JEUX[id].nom : JEUX[id].nom;
      if (id === jeuOuvert) b.classList.add("actif");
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
    if (id === "sablier" || id === "face") {
      var nEq = Number(c.nbParticipants) || 2, m;
      if (id === "sablier") m = Math.round(nEq * c.membres * (c.dureeMembre + 15) / 60);
      else m = Math.round((nEq - 1) * (c.mode === "points" ? 2 * c.cible - 1 : c.cible) * (c.lecture + 5 + c.dureeReponse + c.pause + 2) / 60) + nEq;
      $("jeu-info").innerHTML = "Questions disponibles : <b>" + dispo + "</b> · durée estimée <b>≈ " + m + " min</b>" +
        (id === "sablier" ? " (" + nEq + " équipes × " + c.membres + " membres × " + c.dureeMembre + " s + transitions)" : " (tournoi, ordre de grandeur)") +
        (id === "sablier" ? "<br>Aucune question n'est jamais reposée : prévoyez environ " + Math.round(nEq * c.membres * c.dureeMembre / 8) + " questions." : "");
      return;
    }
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
    var choisis = cl.slice(0, n), sv = (etat.config || {}).sauvees || {};
    if (JEUX[id].phase === 2) Object.keys(sv).forEach(function (e) { if (sv[e] && choisis.indexOf(e) < 0 && cl.indexOf(e) >= 0) choisis.push(e); });
    return { ordre: cl, choisis: choisis };
  }
  function rendreParticipants(id, verrou) {
    var J = JEUX[id], zone = $("jeu-participants");
    if (!J.avecParticipants) { zone.innerHTML = ""; return; }
    var S = SJ(id);
    if (verrou && S) {
      zone.innerHTML = '<p class="note">Équipes en jeu : ' + Object.keys(S.equipes || {}).map(function (e) { return OLY.num3((etat.equipes[e] || {}).num || 0); }).join(", ") + '</p>';
      cleParticipants = ""; return;
    }
    var nEl = $("jeu-reglages").querySelector('[data-champ="nbParticipants"]'), n = Number(nEl && nEl.value);
    if (!(n > 0)) n = Object.keys(etat.equipes || {}).length;
    var d = participantsDefaut(id, n), cle = id + "|" + n + "|" + d.ordre.join(",") + "|" + d.choisis.join(",");
    if (cle === cleParticipants) return;
    cleParticipants = cle;
    zone.innerHTML = '<h3>Équipes en jeu' + (J.phase === 2 ? ' (dans l\'ordre du classement : 1re contre dernière…)' : '') + ' — ' + d.choisis.length + ' cochée(s)</h3><div class="rangee">' +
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
    var pc = etat.partie || {};
    if ((pc.phase === "action" && pc.action && pc.action.type === "joker") || (pc.phase === "fin" && pc.jokerAVenir)) {
      alert("Un joker est en cours de tirage : attendez la fin de l'animation (quelques secondes)."); return;
    }
    var J = JEUX[id], S = SJ(id), autre = jeuActif();
    if (autre && autre !== id) { alert("Le jeu « " + JEUX[autre].nom + " » est en cours. Terminez-le d'abord."); return; }
    if (!Object.keys(etat.equipes).length) { alert("Créez d'abord les équipes."); return; }
    if (S && S.etat === "termine" && !confirm("Préparer une nouvelle manche efface les résultats actuels de « " + J.nom + " ». Continuer ?")) return;
    var lu = lireChamps(id), c = lu.cfg, l = questionsPour(id, c);
    if (!l.length) { alert("Aucune question disponible avec ces critères."); return; }
    var n = J.phase === 1 ? c.nbQuestions : Math.min(l.length, J.perso ? 400 : 100);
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
                dureeMs: 1000 * (Number({ forme: c.dureeChoix, mise: c.dureeMise, cible: c.dureeCible }[type]) || 15), module: q.module || "", niveau: q.niveau || 1 } };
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
    if (OLY.JEUX_JOKER_DEMANDE.indexOf(id) >= 0 && !estFinale(id)) {
      var ef = { gel: {}, brouillard: {} }, n = 0;
      Object.keys(etat.effets || {}).forEach(function (e) {
        if (!S.equipes || !S.equipes[e]) return;
        ["gel", "brouillard"].forEach(function (t) { if ((etat.effets[e] || {})[t]) { ef[t][e] = true; maj["effets/" + e + "/" + t] = null; n++; } });
      });
      if (n) maj.partie.effets = ef;
    }
    clotureEnvoyee = null;
    db.update("", maj);
  }
  function demarrerJeu(id) {
    var m = {};
    m["jeux/" + id + "/etat"] = "en_cours"; m["jeux/" + id + "/debut"] = TS; m["jeux/" + id + "/auto"] = true;
    m.partie = { phase: "compte", jeu: id, debut: TS };
    db.update("", m);
  }
  function demarrerApresCompte(id) {
    if (MOTEURS[id]) return MOTEURS[id].demarrer();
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
      var mal = {};
      Object.keys(etat.effets || {}).forEach(function (e) { if ((etat.effets[e] || {}).malediction) mal[e] = true; });
      var mods = { passe: (p.mods || {}).passe || {}, double: (p.mods || {}).double || {}, gel: (p.effets || {}).gel || {}, malediction: mal };
      if (estFinale(id) || !jokersActifs()) mods = {};
      var out = J.avancer(S, q, p, rep || {}, { tol: R().toleranceMs, prive: priveJ(id), mods: mods }), maj = {};
      Object.keys(out.maj).forEach(function (k) { maj["jeux/" + id + "/" + k] = out.maj[k]; });
      Object.keys(mods.malediction || {}).forEach(function (e) {
        var r = out.resultats[e];
        if (r && !r.correct) { maj["effets/" + e + "/malediction"] = null; if (r.maudit) annoncer(maj, "☠️ La malédiction frappe " + nomEq(e) + " !"); }
      });
      protegerEliminations(maj, id);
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
    var maj = protegerEliminations(extra || {}, id), J = JEUX[id];
    maj["jeux/" + id + "/etat"] = "termine"; maj["jeux/" + id + "/fin"] = TS;
    var pioche = J.phase === 1 && jokersActifs() && !estFinale(id) &&
      !Object.keys(etat.jokers || {}).some(function (k) { return etat.jokers[k].source === id; });
    maj.partie = { phase: "fin", jeu: id, debutFin: TS, jokerAVenir: pioche || null };
    db.update("", maj);
  }

  /* Enchaînement automatique */
  function moteurJeux() {
    var p = etat.partie;
    if (!p || !p.jeu || !JEUX[p.jeu]) return;
    var id = p.jeu, S = SJ(id);
    traiterJokersUtilises();
    if (p.phase === "action" && p.action && p.action.type === "joker") return moteurJoker(p);
    if (p.phase === "fin" && p.jokerAVenir && p.debutFin && db.now() > p.debutFin + 7000 && !envoyes["jk:" + id + p.debutFin]) return tirerJokerFin(id);
    if (!S || S.etat !== "en_cours") return;
    if (p.phase === "compte") {
      if (p.debut && db.now() > p.debut + 4100 && !envoyes["compte:" + p.debut]) { envoyes["compte:" + p.debut] = 1; demarrerApresCompte(id); }
      return;
    }
    if (MOTEURS[id]) return MOTEURS[id].tick(p, S);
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


  /* ======================================================= JEUX « PERSONNALISÉS »
     Le Sablier et le Face-à-face ont leur propre déroulement. */
  var MOTEURS = {};
  function qPub(q, sansOptions) {
    var o = {};
    Object.keys(q.options).forEach(function (L) { if (!sansOptions || sansOptions.indexOf(L) < 0) o[L] = q.options[L]; });
    return { module: q.module || "", niveau: q.niveau || 1, type: q.type, texte: q.texte, options: o };
  }
  function prochaineQuestion(id, S, maj) {
    var file = S.file || [], i = S.index || 0;
    while (i < file.length && !etat.questions[file[i]]) i++;
    if (i >= file.length) return null;
    maj["jeux/" + id + "/index"] = i + 1;
    maj["prive/jouees/" + file[i]] = JEUX[id].num + "-" + (i + 1);
    return etat.questions[file[i]];
  }

  /* ---------------------------------------------------------- 7. LE SABLIER */
  MOTEURS.sablier = {
    demarrer: function () {
      var maj = {}; maj["jeux/sablier/etat"] = "en_cours"; maj["jeux/sablier/debut"] = TS;
      this.attente({ i: 0, membre: 1 }, maj, null);
    },
    attente: function (tour, maj, bilan) {
      var S = SJ("sablier");
      delete maj["jeux/sablier/tour/serie"];
      maj["jeux/sablier/tour"] = { i: tour.i, membre: tour.membre, etat: "attente" };
      maj.partie = { phase: "action", jeu: "sablier", action: { cle: "pret-" + OLY.idUnique(), type: "pret", debut: TS, dureeMs: 3600000 },
                     sablier: { eid: S.ordre[tour.i], membre: tour.membre, bilan: bilan || null } };
      db.update("", maj);
    },
    lancerMembre: function () {
      var S = SJ("sablier"), c = cfgJ("sablier"), maj = {}, fin = db.now() + c.dureeMembre * 1000;
      var tour = { i: S.tour.i, membre: S.tour.membre, etat: "en_cours", fin: fin, serie: 0 };
      maj["jeux/sablier/tour"] = tour;
      this.question(maj, tour, null);
    },
    question: function (maj, tour, dernier) {
      var S = SJ("sablier"), q = prochaineQuestion("sablier", S, maj);
      if (!q) return this.finMembre(maj, tour, dernier);
      maj.partie = { phase: "question", jeu: "sablier", lid: OLY.idUnique(), qid: q.id, debut: TS,
        dureeMs: Math.max(1500, tour.fin - db.now()), question: qPub(q),
        sablier: { eid: S.ordre[tour.i], membre: tour.membre, fin: tour.fin, serie: tour.serie || 0, dernier: dernier || null } };
      db.update("", maj);
    },
    traiter: function (p, r) {
      var S = SJ("sablier"), c = cfgJ("sablier"), q = etat.questions[p.qid], eid = p.sablier.eid, st = S.equipes[eid];
      var k = S.tour.membre, m = Object.assign({ points: 0, justes: 0, faux: 0, passes: 0 }, (st.membres || {})[k]);
      var serie = S.tour.serie || 0, gain = 0, res, bonus = 0;
      if (r.choix === "PASSER") { res = "passe"; serie = 0; m.passes++; }
      else if (r.choix === q.reponse) { res = "juste"; serie++; gain = 1; if (c.serie > 0 && serie % c.serie === 0) { bonus = Number(c.bonusSerie) || 0; gain += bonus; } m.justes++; }
      else { res = "faux"; serie = 0; gain = -(Number(c.penalite) || 0); m.faux++; }
      m.points += gain;
      var maj = {};
      maj["jeux/sablier/equipes/" + eid + "/points"] = (Number(st.points) || 0) + gain;
      maj["jeux/sablier/equipes/" + eid + "/membres/" + k] = m;
      if (serie > (Number(st.serieMax) || 0)) maj["jeux/sablier/equipes/" + eid + "/serieMax"] = serie;
      var tour = Object.assign({}, S.tour, { serie: serie });
      maj["jeux/sablier/tour/serie"] = serie;
      var dernier = { res: res, gain: gain, bonus: bonus, bonne: q.reponse, choix: r.choix };
      if (tour.fin - db.now() > 1500) this.question(maj, tour, dernier);
      else this.finMembre(maj, tour, dernier);
    },
    finMembre: function (maj, tour, dernier) {
      var S = SJ("sablier"), c = cfgJ("sablier"), eid = S.ordre[tour.i];
      var pts = (maj["jeux/sablier/equipes/" + eid + "/points"] != null) ? maj["jeux/sablier/equipes/" + eid + "/points"] : (S.equipes[eid].points || 0);
      var mk = maj["jeux/sablier/equipes/" + eid + "/membres/" + tour.membre] || ((S.equipes[eid].membres || {})[tour.membre]) || { points: 0 };
      var bilan = { eid: eid, membre: tour.membre, points: mk.points || 0, total: pts, dernier: dernier || null };
      if (tour.membre < c.membres) return this.attente({ i: tour.i, membre: tour.membre + 1 }, maj, bilan);
      maj["jeux/sablier/equipes/" + eid + "/fait"] = true;
      if (tour.i + 1 < S.ordre.length) return this.attente({ i: tour.i + 1, membre: 1 }, maj, bilan);
      /* fin : les meilleures équipes sont qualifiées */
      var total = {};
      Object.keys(S.equipes).forEach(function (e) { total[e] = e === eid ? pts : (S.equipes[e].points || 0); });
      var bilanM = function (e) {   /* départage : plus de bonnes réponses, puis moins d'erreurs */
        var mm = Object.assign({}, S.equipes[e].membres || {}), j = 0, f = 0;
        if (e === eid) mm[tour.membre] = mk;
        Object.keys(mm).forEach(function (k) { j += mm[k].justes || 0; f += mm[k].faux || 0; });
        return { j: j, f: f };
      };
      Object.keys(total).sort(function (a, b) {
        var x = bilanM(a), y = bilanM(b);
        return (total[b] - total[a]) || (y.j - x.j) || (x.f - y.f);
      }).forEach(function (e, i) {
        maj["jeux/sablier/equipes/" + e + "/statut"] = i < c.nbQualifies ? "qualifie" : "elimine";
      });
      terminerJeu("sablier", maj);
    },
    tick: function (p, S) {
      var now = db.now();
      if (p.phase === "action" && p.action && p.action.type === "pret") {
        if ((etat.actionsCourantes || {})[p.sablier.eid] != null && !envoyes["pret:" + p.action.cle]) { envoyes["pret:" + p.action.cle] = 1; this.lancerMembre(); }
      } else if (p.phase === "question" && p.sablier) {
        var r = (etat.reponses || {})[p.sablier.eid];
        if (r && !envoyes["sab:" + p.lid]) { envoyes["sab:" + p.lid] = 1; this.traiter(p, r); }
        else if (!r && now > p.sablier.fin + 300 && !envoyes["sabfin:" + p.lid]) { envoyes["sabfin:" + p.lid] = 1; this.finMembre({}, S.tour, null); }
      }
    },
    boutons: function (S, p) {
      var b = "";
      if (p.jeu === "sablier" && p.phase === "action") b += '<button class="btn btn-vert" id="sab-go">▶ Lancer le chrono sans attendre le téléphone</button>';
      if (p.jeu === "sablier" && p.phase === "question") b += '<button class="btn btn-or" id="sab-stop">⏭ Terminer le tour de ce membre</button>';
      return b;
    },
    brancher: function (S, p) {
      var self = this;
      if ($("sab-go")) $("sab-go").onclick = function () { envoyes["pret:" + p.action.cle] = 1; self.lancerMembre(); };
      if ($("sab-stop")) $("sab-stop").onclick = function () { envoyes["sab:" + p.lid] = 1; envoyes["sabfin:" + p.lid] = 1; self.finMembre({}, S.tour, null); };
    }
  };

  /* ---------------------------------------------------------- 8. LE FACE-À-FACE */
  MOTEURS.face = {
    demarrer: function () {
      var maj = {}; maj["jeux/face/etat"] = "en_cours"; maj["jeux/face/debut"] = TS;
      this.prochainDuel(maj);
    },
    prochainDuel: function (maj) {
      var S = SJ("face"), c = cfgJ("face"), r = S.ronde, duels = r.duels || [];
      if ((r.courant || 0) < duels.length) return this.intro(duels[r.courant], false, maj);
      var gagnants = (r.exempts || []).concat(duels.map(function (d) { return d.v; }).filter(Boolean))
        .concat(Object.keys(r.repeches || {}).filter(function (e) { return r.repeches[e] && S.equipes[e] && S.equipes[e].statut !== "elimine"; }));
      if (gagnants.length <= Math.max(1, c.objectif)) {
        gagnants.forEach(function (e) { maj["jeux/face/equipes/" + e + "/statut"] = c.objectif <= 1 ? "champion" : "qualifie"; });
        maj["jeux/face/actif"] = null;
        return terminerJeu("face", maj);
      }
      var ronde = JEUX.face.ronde(gagnants, (r.num || 1) + 1);
      maj["jeux/face/ronde"] = ronde;
      this.intro(ronde.duels[0], false, maj);
    },
    intro: function (d, libre, maj) {
      maj["jeux/face/actif"] = { a: d.a, b: d.b, sa: 0, sb: 0, nq: 0, libre: !!libre };
      maj.partie = { phase: "face_intro", jeu: "face", debut: TS };
      db.update("", maj);
    },
    buzz: function (maj) {
      maj = maj || {};
      var S = SJ("face"), c = cfgJ("face"), q = prochaineQuestion("face", S, maj);
      if (!q) {   /* plus de questions : l'équipe qui mène gagne */
        var a = S.actif; return this.finDuel(a.sa >= a.sb ? a.a : a.b, maj);
      }
      maj.partie = { phase: "action", jeu: "face", qid: q.id, numero: (S.actif.nq || 0) + 1, question: qPub(q),
        action: { cle: "buzz-" + OLY.idUnique(), type: "buzz", debut: TS, dureeMs: (c.lecture + c.dureeBuzz) * 1000, lectureMs: c.lecture * 1000 } };
      db.update("", maj);
    },
    repondre: function (p, eid, exclues, chance) {
      var c = cfgJ("face"), q = etat.questions[p.qid], maj = {};
      maj.partie = { phase: "question", jeu: "face", lid: OLY.idUnique(), qid: p.qid, numero: p.numero, debut: TS,
        dureeMs: c.dureeReponse * 1000, question: qPub(q, exclues), repondant: eid, exclues: exclues, chance: chance };
      db.update("", maj);
    },
    reveler: function (p, gagnant, essais) {
      var S = SJ("face"), q = etat.questions[p.qid], a = S.actif, maj = {};
      maj["jeux/face/actif/nq"] = (a.nq || 0) + 1;
      if (gagnant) maj["jeux/face/actif/" + (gagnant === a.a ? "sa" : "sb")] = (gagnant === a.a ? a.sa : a.sb) + 1;
      maj.partie = { phase: "revelation", jeu: "face", qid: p.qid, numero: p.numero, question: qPub(q), reponse: q.reponse,
        explication: q.explication || null, gagnantQ: gagnant || null, essais: essais || null, reveleA: TS };
      db.update("", maj);
    },
    finDuel: function (v, maj) {
      var S = SJ("face"), a = S.actif, perdant = v === a.a ? a.b : a.a;
      maj = maj || {};
      maj["jeux/face/actif/vainqueur"] = v;
      if (!a.libre) {
        var k = S.ronde.courant || 0;
        maj["jeux/face/ronde/duels/" + k + "/v"] = v;
        maj["jeux/face/ronde/duels/" + k + "/sa"] = a.sa; maj["jeux/face/ronde/duels/" + k + "/sb"] = a.sb;
        maj["jeux/face/ronde/courant"] = k + 1;
        maj["jeux/face/equipes/" + perdant + "/statut"] = "elimine";
      }
      maj.partie = { phase: "face_fin", jeu: "face", vainqueur: v, debut: TS };
      protegerEliminations(maj, "face");
      db.update("", maj);
    },
    tick: function (p, S) {
      var now = db.now(), c = cfgJ("face"), a = S.actif, self = this;
      if (!a) return;
      if (p.phase === "face_intro" && p.debut && now > p.debut + 3500 && !envoyes["intro:" + p.debut]) { envoyes["intro:" + p.debut] = 1; this.buzz(); }
      else if (p.phase === "action" && p.action && p.action.type === "buzz" && p.action.debut) {
        var acts = etat.actionsCourantes || {}, seuil = p.action.debut + (p.action.lectureMs || 0) - 300;
        var cand = [a.a, a.b].filter(function (e) { return acts[e] != null && acts[e] >= seuil; })
          .sort(function (x, y) { return acts[x] - acts[y]; });
        if (cand.length && (cand.length === 2 || now - acts[cand[0]] > 400) && !envoyes["buzz:" + p.action.cle]) {
          envoyes["buzz:" + p.action.cle] = 1; this.repondre(p, cand[0], [], 1);
        } else if (!cand.length && now > p.action.debut + p.action.dureeMs + 800 && !envoyes["buzz:" + p.action.cle]) {
          envoyes["buzz:" + p.action.cle] = 1; this.reveler(p, null, null);
        }
      }
      else if (p.phase === "question" && p.repondant) {
        var r = (etat.reponses || {})[p.repondant];
        if ((r || now > p.debut + p.dureeMs + 1200) && !envoyes["face:" + p.lid]) {
          envoyes["face:" + p.lid] = 1;
          var q = etat.questions[p.qid], essai = { eid: p.repondant, choix: r ? r.choix : null, juste: !!(r && r.choix === q.reponse) };
          if (essai.juste) return this.reveler(p, p.repondant, [essai]);
          if (p.chance === 1) {
            var autre = p.repondant === a.a ? a.b : a.a, excl = (p.exclues || []).concat(r ? [r.choix] : []);
            envoyes["essai1:" + p.qid] = essai;
            return this.repondre(p, autre, excl, 2);
          }
          var es = [envoyes["essai1:" + p.qid], essai].filter(function (x) { return x && x.eid; });
          return this.reveler(p, null, es);
        }
      }
      else if (p.phase === "revelation" && p.reveleA && now > p.reveleA + c.pause * 1000 && !envoyes["frev:" + p.reveleA]) {
        envoyes["frev:" + p.reveleA] = 1;
        var fini = c.mode === "points" ? (a.sa >= c.cible || a.sb >= c.cible) : (a.nq >= c.cible && a.sa !== a.sb);
        if (fini) this.finDuel(a.sa > a.sb ? a.a : a.b); else this.buzz();
      }
      else if (p.phase === "face_fin" && p.debut && now > p.debut + 5000 && !envoyes["ffin:" + p.debut]) {
        envoyes["ffin:" + p.debut] = 1;
        var maj = {};
        if (a.libre) { maj["jeux/face/actif"] = null; maj.partie = { phase: "face_attente", jeu: "face" }; db.update("", maj); }
        else self.prochainDuel(maj);
      }
    },
    boutons: function (S, p) {
      var opts = OLY.listeEquipes(etat.equipes).map(function (e) { return '<option value="' + e.id + '">' + OLY.num3(e.num) + " " + E(e.nom || "") + '</option>'; }).join("");
      var b = "";
      if (p.jeu === "face" && p.phase === "face_attente") b += '<button class="btn btn-vert" id="face-tournoi">▶ Reprendre le tournoi</button>';
      if (!S.actif) b += '<span class="rangee" style="gap:6px">Duel libre : <select id="face-a" class="btn btn-petit">' + opts + '</select> contre <select id="face-b" class="btn btn-petit">' + opts + '</select>' +
        '<button class="btn btn-or" id="face-libre">Lancer le duel libre</button></span>';
      return b;
    },
    brancher: function (S, p) {
      var self = this;
      if ($("face-b") && $("face-b").options.length > 1) $("face-b").selectedIndex = 1;
      if ($("face-tournoi")) $("face-tournoi").onclick = function () { self.prochainDuel({}); };
      if ($("face-libre")) $("face-libre").onclick = function () {
        var x = $("face-a").value, y = $("face-b").value;
        if (x === y) return alert("Choisissez deux équipes différentes.");
        var maj = {};
        if (SJ("face").etat !== "en_cours") { maj["jeux/face/etat"] = "en_cours"; maj["jeux/face/debut"] = TS; }
        self.intro({ a: x, b: y }, true, maj);
      };
    }
  };


  /* ======================================================= SON (réglages de l'arène) */
  function rendreSon() {
    var s = Object.assign({ musique: true, source: "generee", volMusique: 0.35, volEffets: 0.8, silence: false }, (etat.config && etat.config.son) || {});
    $("son-musique").checked = !!s.musique; $("son-source").value = s.source;
    $("son-vm").value = s.volMusique; $("son-ve").value = s.volEffets;
    $("son-silence").textContent = s.silence ? "🔊 Rétablir le son" : "🔇 Silence";
    $("son-silence").classList.toggle("btn-rose", !!s.silence);
  }
  function enregistrerSon(maj) {
    var s = Object.assign({ musique: true, source: "generee", volMusique: 0.35, volEffets: 0.8, silence: false }, (etat.config && etat.config.son) || {}, maj);
    db.set("config/son", s);
  }
  $("son-musique").onchange = function () { enregistrerSon({ musique: this.checked }); };
  $("son-source").onchange = function () { enregistrerSon({ source: this.value }); };
  $("son-vm").onchange = function () { enregistrerSon({ volMusique: Number(this.value) }); };
  $("son-ve").onchange = function () { enregistrerSon({ volEffets: Number(this.value) }); };
  $("son-silence").onclick = function () { enregistrerSon({ silence: !((etat.config && etat.config.son) || {}).silence }); };
  $("aff-recompenses").onclick = function () { db.set("partie", { phase: "recompenses" }); };

  /* ======================================================= JOKERS */
  var JK = OLY.JOKERS;
  function annoncer(maj, texte) { maj["annonces/" + OLY.idUnique()] = { texte: texte, at: TS }; }
  function nomEq(eid) { var e = etat.equipes[eid] || {}; return OLY.num3(e.num || 0) + " " + (e.nom || ""); }
  function jokersActifs() { return !etat.config || etat.config.jokersActifs !== false; }
  function estFinale(id) { return id === OLY.jeuFinal(etat.config); }
  function jokerDispo(eid, type) { return OLY.jokersDe(etat.jokers, eid, type)[0] || null; }
  function consommer(maj, j) {
    var reste = (Number(j.usages) || 1) - 1;
    if (reste > 0) maj["jokers/" + j.id + "/usages"] = reste;
    else maj["jokers/" + j.id + "/etat"] = "utilise";
  }
  /* Le bouclier de la cible bloque-t-il l'attaque ? (il est alors consommé) */
  function bloque(maj, cible, par, nomJoker) {
    var b = jokerDispo(cible, "bouclier");
    if (!b) return false;
    consommer(maj, b);
    annoncer(maj, "🪞 Le bouclier de " + nomEq(cible) + " bloque le joker « " + nomJoker + " » de " + nomEq(par) + " !");
    return true;
  }

  /* Immunité : une élimination annulée une fois (sauf dans le jeu final) */
  function protegerEliminations(maj, id) {
    if (!jokersActifs() || estFinale(id)) return maj;
    Object.keys(maj).forEach(function (k) {
      var m = k.match(/^jeux\/(\w+)\/equipes\/(\w+)\/statut$/);
      if (!m || maj[k] !== "elimine") return;
      var eid = m[2], im = jokerDispo(eid, "immunite");
      if (!im) return;
      maj[k] = "qualifie";
      if (m[1] === "face") maj["jeux/face/ronde/repeches/" + eid] = true;
      consommer(maj, im);
      annoncer(maj, "🛡️ " + nomEq(eid) + " est sauvée de l'élimination par son immunité !");
    });
    return maj;
  }

  /* Tirage à la fin d'un jeu de la phase 1 */
  function tirerJokerFin(id) {
    var S = SJ(id), J = JEUX[id];
    envoyes["jk:" + id + (etat.partie.debutFin || "")] = 1;
    var deja = Object.keys(etat.jokers || {}).map(function (k) { return etat.jokers[k]; });
    if (deja.some(function (j) { return j.source === id; })) return;
    var gagnant = OLY.classementJeu(id, S)[0];
    if (!gagnant) return;
    var type = OLY.tirerJoker(deja.map(function (j) { return j.type; }), etat.config && etat.config.jokersPoids);
    var def = JK[type], jid = OLY.idUnique(), maj = {};
    maj["jokers/" + jid] = { eid: gagnant, type: type, source: id, etat: def.mode === "immediat" ? "en_cours" : "dispo", usages: def.usages || 1, tire: TS };
    maj.partie = { phase: "action", jeu: id, action: { cle: "joker-" + jid, type: "joker", debut: TS,
      dureeMs: def.mode === "immediat" && def.cible ? 35000 : 10000, joker: { jid: jid, eid: gagnant, type: type } } };
    db.update("", maj);
  }
  function finirJoker(p) {
    var a = p.action, j = a.joker, def = JK[j.type], maj = {}, texte;
    envoyes["jkfin:" + a.cle] = 1;
    var T = OLY.totaux(etat.equipes, etat.resultats, etat.jeux), V = OLY.JOKERS_VALEURS;
    var ajust = function (eid, d) { var base = Number((etat.equipes[eid] || {}).ajust) || 0, cle = "equipes/" + eid + "/ajust"; maj[cle] = (maj[cle] != null ? maj[cle] : base) + d; };
    if (def.mode !== "immediat") texte = def.icone + " " + nomEq(j.eid) + " obtient le joker « " + def.nom + " »";
    else if (j.type === "bonus") { ajust(j.eid, V.bonus); texte = "💰 " + nomEq(j.eid) + " gagne " + V.bonus + " points !"; }
    else if (j.type === "vol") {
      var c = (etat.actionsCourantes || {})[j.eid];
      if (!c || !etat.equipes[c] || c === j.eid) {   /* pas de choix : le leader (ou le 2e) */
        c = OLY.classement(etat.equipes, etat.resultats, etat.jeux).map(function (e) { return e.id; }).filter(function (e) { return e !== j.eid; })[0];
      }
      if (bloque(maj, c, j.eid, def.nom)) texte = "🪞 Vol bloqué par le bouclier de " + nomEq(c);
      else { ajust(c, -V.vol); ajust(j.eid, V.vol); texte = "🗡️ " + nomEq(j.eid) + " vole " + V.vol + " points à " + nomEq(c) + " !"; }
    } else if (j.type === "echange") {
      var cl = OLY.classement(etat.equipes, etat.resultats, etat.jeux).map(function (e) { return e.id; }), i = cl.indexOf(j.eid);
      if (i <= 0) { ajust(j.eid, V.bonus); texte = "🔄 " + nomEq(j.eid) + " est déjà 1re : l'échange devient un bonus de " + V.bonus + " points !"; }
      else {
        var devant = cl[i - 1];
        if (bloque(maj, devant, j.eid, def.nom)) texte = "🪞 Échange bloqué par le bouclier de " + nomEq(devant);
        else { var d = T[devant] - T[j.eid]; ajust(j.eid, d); ajust(devant, -d); texte = "🔄 " + nomEq(j.eid) + " échange sa place avec " + nomEq(devant) + " !"; }
      }
    } else if (j.type === "seisme") {
      Object.keys(etat.equipes).forEach(function (e) { if (e !== j.eid && !bloque(maj, e, j.eid, def.nom)) ajust(e, -V.seisme); });
      texte = "🌋 Séisme ! Toutes les autres équipes perdent " + V.seisme + " points.";
    }
    if (def.mode === "immediat") maj["jokers/" + j.jid + "/etat"] = "utilise";
    annoncer(maj, texte);
    maj.partie = { phase: "fin", jeu: p.jeu, joker: { texte: texte } };
    db.update("", maj);
  }
  function moteurJoker(p) {
    var a = p.action, j = a.joker, def = JK[j.type], now = db.now();
    if (envoyes["jkfin:" + a.cle] || !a.debut) return;
    var choisi = def.cible && def.mode === "immediat" && (etat.actionsCourantes || {})[j.eid];
    if ((choisi && now > a.debut + 6500) || now > a.debut + a.dureeMs) finirJoker(p);
  }

  /* Jokers utilisés depuis les téléphones */
  function traiterJokersUtilises() {
    var U = etat.jokersUse || {}, p = etat.partie || {};
    Object.keys(U).forEach(function (jid) {
      Object.keys(U[jid] || {}).forEach(function (k) {
        var j = etat.jokers[jid] && Object.assign({ id: jid }, etat.jokers[jid]), u = U[jid][k], cle = jid + "/" + k;
        if (!j || (j.traites && j.traites[k]) || envoyes["use:" + cle]) return;
        envoyes["use:" + cle] = 1;
        var def = JK[j.type], maj = {}, ok = true, texte = "";
        maj["jokers/" + jid + "/traites/" + k] = true;
        var Sj = p.jeu && SJ(p.jeu), autorise = jokersActifs() && j.etat === "dispo" && u.eid === j.eid && def.mode === "demande" &&
          p.jeu && OLY.JEUX_JOKER_DEMANDE.indexOf(p.jeu) >= 0 && !estFinale(p.jeu) && Sj && Sj.etat === "en_cours" && Sj.equipes && Sj.equipes[j.eid];
        var surQuestion = p.phase === "question" && u.lid === p.lid && !(etat.reponses || {})[j.eid];
        if (!autorise) ok = false;
        else if (j.type === "passe" || j.type === "double") { if (!surQuestion) ok = false; else maj["partie/mods/" + j.type + "/" + j.eid] = true; }
        else if (j.type === "cinquante") {
          var q = etat.questions[p.qid];
          if (!surQuestion || !q) ok = false;
          else {
            var faux = Object.keys(q.options).filter(function (L) { return L !== q.reponse; }).sort(function () { return Math.random() - 0.5; });
            var nRet = faux.length >= 3 ? 2 : faux.length - 1;
            if (nRet < 1) ok = false; else maj["partie/cinquante/" + j.eid] = faux.slice(0, nRet);
          }
        } else {   /* gel, brouillard, malédiction */
          var c = u.cible;
          if (!c || c === j.eid || !Sj.equipes[c]) ok = false;
          else if (!bloque(maj, c, j.eid, def.nom)) { maj["effets/" + c + "/" + j.type] = { par: j.eid }; texte = def.icone + " " + nomEq(j.eid) + " lance « " + def.nom + " » sur " + nomEq(c) + " !"; }
          else texte = "-";
        }
        if (ok) {
          consommer(maj, j);
          if (texte !== "-") annoncer(maj, texte || def.icone + " " + nomEq(j.eid) + " utilise son joker « " + def.nom + " »");
        } else maj["jokers/" + jid + "/refus/" + k] = true;
        db.update("", maj);
      });
    });
  }

  /* ---------- panneau Jokers ---------- */
  var cleJk = "";
  function rendreJokers() {
    var eqs = OLY.listeEquipes(etat.equipes), types = Object.keys(JK);
    var cle = JSON.stringify([etat.jokers, eqs.map(function (e) { return e.id + e.nom; }), etat.config && etat.config.finale, etat.config && etat.config.jokersActifs, etat.config && etat.config.jokersPoids]);
    if (cle === cleJk) return;
    cleJk = cle;
    $("jk-actifs").checked = jokersActifs();
    $("jk-finale").innerHTML = OLY.ORDRE_JEUX.map(function (id) { return '<option value="' + id + '"' + (id === OLY.jeuFinal(etat.config) ? " selected" : "") + '>' + E(JEUX[id].nom) + '</option>'; }).join("");
    var l = Object.keys(etat.jokers || {}).map(function (k) { return Object.assign({ id: k }, etat.jokers[k]); });
    $("jk-liste").innerHTML = l.length ? '<table class="t"><tr><th>Équipe</th><th>Joker</th><th>Source</th><th>État</th><th></th></tr>' + l.map(function (j) {
      var d = JK[j.type] || {};
      return '<tr><td>' + E(nomEq(j.eid)) + '</td><td>' + (d.icone || "") + " " + E(d.nom || j.type) + (j.usages > 1 && j.etat === "dispo" ? " (×" + j.usages + ")" : "") + '</td><td>' + E(j.source && JEUX[j.source] ? JEUX[j.source].nom : "manuel") + '</td><td>' +
        ({ dispo: "disponible", utilise: "utilisé", en_cours: "en cours" }[j.etat] || j.etat) + '</td><td><button class="btn btn-petit btn-danger" data-jk-suppr="' + j.id + '">Retirer</button></td></tr>';
    }).join("") + '</table>' : '<p class="note">Aucun joker pour l\'instant.</p>';
    Array.prototype.forEach.call(document.querySelectorAll("[data-jk-suppr]"), function (b) {
      b.onclick = function () { if (confirm("Retirer ce joker ?")) db.set("jokers/" + b.getAttribute("data-jk-suppr"), null); };
    });
    $("jk-eq").innerHTML = eqs.map(function (e) { return '<option value="' + e.id + '">' + OLY.num3(e.num) + " " + E(e.nom || "") + '</option>'; }).join("");
    $("jk-type").innerHTML = types.filter(function (t) { return JK[t].mode !== "immediat"; }).map(function (t) { return '<option value="' + t + '">' + JK[t].icone + " " + E(JK[t].nom) + '</option>'; }).join("");
    var poids = (etat.config && etat.config.jokersPoids) || {};
    $("jk-poids").innerHTML = types.map(function (t) {
      return '<label class="champ">' + JK[t].icone + " " + E(JK[t].nom) + '<input type="number" min="0" data-poids="' + t + '" value="' + (poids[t] != null ? poids[t] : JK[t].poids) + '"></label>';
    }).join("");
  }
  $("jk-actifs").onchange = function () { db.set("config/jokersActifs", this.checked); };
  $("jk-finale").onchange = function () { db.set("config/finale", this.value); };
  $("jk-donner").onclick = function () {
    var t = $("jk-type").value, maj = {};
    maj["jokers/" + OLY.idUnique()] = { eid: $("jk-eq").value, type: t, source: "manuel", etat: "dispo", usages: JK[t].usages || 1, tire: TS };
    annoncer(maj, JK[t].icone + " " + nomEq($("jk-eq").value) + " reçoit le joker « " + JK[t].nom + " »");
    db.update("", maj);
  };
  $("jk-poids-ok").onclick = function () {
    var p = {};
    Array.prototype.forEach.call(document.querySelectorAll("[data-poids]"), function (x) { p[x.getAttribute("data-poids")] = Number(x.value) || 0; });
    db.set("config/jokersPoids", p);
  };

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

    var b = (!S || S.etat === "termine" || S.etat === "prepare") ? '<button class="btn" id="j-regles">📖 Présenter les règles</button>' : "";
    if (!S || S.etat === "termine") {
      b += '<button class="btn btn-rose" id="j-preparer">' + (S ? "Préparer une nouvelle manche" : "Préparer le jeu") + '</button>';
      if (S) b += '<button class="btn btn-or" id="j-resultat">Afficher le résultat du jeu</button>';
    } else if (S.etat === "prepare") {
      b += '<button class="btn btn-vert" id="j-demarrer">▶ Démarrer le jeu</button><button class="btn" id="j-annuler">Annuler la préparation</button>';
      if (MOTEURS[id]) b += MOTEURS[id].boutons(S, p);
    } else if (MOTEURS[id]) {
      b += MOTEURS[id].boutons(S, p) + '<button class="btn btn-danger" id="j-terminer">⏹ Terminer le jeu</button>';
    } else {
      b += S.auto ? '<button class="btn" id="j-pause">⏸ Pause après cette question</button>' : '<button class="btn btn-vert" id="j-reprendre">▶ Reprendre l\'enchaînement</button>';
      if (p.jeu === id && p.phase === "action") b += '<button class="btn btn-or" id="j-fermer">Fermer les choix maintenant</button>';
      else if (p.jeu === id && (p.phase === "question" || p.phase === "cloture")) b += '<button class="btn btn-or" id="j-reveler">Révéler maintenant</button>';
      else if (!S.auto || p.jeu !== id || p.phase !== "revelation") b += '<button class="btn btn-rose" id="j-suivante">Question suivante</button>';
      b += '<button class="btn btn-danger" id="j-terminer">⏹ Terminer le jeu</button>';
    }
    $("jeu-boutons").innerHTML = b;
    if (MOTEURS[id] && S) MOTEURS[id].brancher(S, p);
    var on = function (k, f) { if ($(k)) $(k).onclick = f; };
    on("j-preparer", function () { preparerJeu(id); });
    on("j-regles", function () { lancerPresentation("regles", id); });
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
      var res = p.jeu === id && p.lid ? ((etat.resultats[p.lid] || {}).equipes || {}) : {}, n100 = J.aScore ? OLY.score100(id, S) : null, bf = J.aScore ? OLY.bonusFin(id, S) : null;
      $("jeu-suivi").innerHTML = '<h3>Équipes</h3><table class="t"><tr><th>#</th><th>N°</th><th>Équipe</th>' +
        J.colonnes.map(function (x) { return '<th>' + E(x) + '</th>'; }).join("") +
        (J.aScore ? '<th>Score</th><th>/100</th><th title="' + E(OLY.FIN_JEU[id] || '') + '">Bonus fin</th><th>Total jeu</th>' : "") + '<th>Dernière question</th></tr>' +
        (J.aScore ? OLY.classementJeu(id, S) : J.classement(S)).map(function (eid, i) {
          var e = etat.equipes[eid] || {}, r = res[eid], d = "";
          if (r && p.phase === "revelation") d = r.sansReponse ? '<span class="ko">sans réponse</span>' : r.correct ? '<span class="ok">juste' + (r.points ? " +" + r.points : "") + '</span>' : '<span class="ko">faux</span>';
          if (r && r.rejouee) d = '<span class="note">dalle rejouée</span>';
          return '<tr><td>' + (i + 1) + '</td><td>' + OLY.num3(e.num || 0) + '</td><td>' + E(e.nom || "") + '</td>' +
            J.detailTable(S, eid, etat.equipes).map(function (x) { return '<td>' + E(x) + '</td>'; }).join("") +
            (J.aScore ? '<td><b>' + J.score(S.equipes[eid], S) + '</b></td><td>' + n100[eid] + '</td><td>' + (bf[eid] ? '<span class="ok">+' + bf[eid] + '</span>' : '—') + '</td><td><b>' + (n100[eid] + (bf[eid] || 0)) + '</b></td>' : "") + '<td>' + d + '</td></tr>';
        }).join("") + '</table>';
    } else $("jeu-suivi").innerHTML = '<p class="note">Réglez le jeu puis cliquez sur « Préparer le jeu » : l\'arène affiche l\'écran de départ.</p>';
    majChronoJeu();
  }

  /* ======================================================= PRÉSENTATIONS */
  etat.pres = {}; etat.deroule = null;
  function ouvrirOnglet(id) { var b = document.querySelector('#onglets-jeux [data-jeu="' + id + '"]'); if (b && jeuOuvert !== id) b.click(); }
  function valsJeu(id) {
    ouvrirOnglet(id);
    var c = $("jeu-reglages").querySelector("[data-champ]") ? lireChamps(id).cfg : cfgJ(id);
    return OLY.valeursJeu(id, c, { nbEquipes: Object.keys(etat.equipes).length });
  }
  function jeuEnCours() {
    return Object.keys(etat.jeux || {}).filter(function (id) { return etat.jeux[id] && etat.jeux[id].etat === "en_cours"; })[0];
  }
  function lancerPresentation(type, id) {
    var pc = etat.partie || {}, enCours = jeuEnCours();
    if (enCours) { alert("Le jeu « " + JEUX[enCours].nom + " » est en cours : terminez-le avant d'afficher une présentation."); return; }
    if ((pc.phase === "action" && pc.action && pc.action.type === "joker") || (pc.phase === "fin" && pc.jokerAVenir)) { alert("Un joker est en cours de tirage : attendez la fin de l'animation."); return; }
    db.set("partie", { phase: "presentation", type: type, jeuP: id || null, diapo: 0, noir: false, vals: type === "regles" ? valsJeu(id) : null });
  }
  function diaposConsole() { return OLY.diaposEnCours(etat.partie, etat.pres, etat.config); }
  function indexConsole() { var n = diaposConsole().length; return Math.max(0, Math.min(n - 1, Number((etat.partie || {}).diapo) || 0)); }
  function allerDiapo(n) { var l = diaposConsole().length; db.update("partie", { diapo: Math.max(0, Math.min(l - 1, n)), noir: false }); }
  $("pres-ouverture").onclick = function () { lancerPresentation("ouverture"); };

  var clePres = "";
  function rendrePresBarre() {
    var p = etat.partie || {}, b = $("pres-barre");
    if (p.phase !== "presentation") { if (clePres) { b.classList.add("cache"); b.innerHTML = ""; clePres = ""; } return; }
    var l = diaposConsole(), i = indexConsole(), d = l[i] || {}, suiv = l[i + 1];
    var cle = JSON.stringify([i, p.noir, p.type, p.jeuP, l.map(function (x) { return x.titre + "|" + x.notes; })]);
    if (cle === clePres) return;
    clePres = cle;
    b.classList.remove("cache");
    b.innerHTML = '<div class="pb-haut"><b>' + (p.type === "regles" ? "📖 Règles — " + E((JEUX[p.jeuP] || {}).nom || "") : "🎬 Présentation générale") + '</b>' +
      '<span class="note">Télécommande ou flèches du clavier · touche B : écran noir</span></div>' +
      '<div class="rangee"><button class="btn" id="pb-prec">◀ Précédente</button><span class="pb-num">' + (i + 1) + ' / ' + l.length + '</span>' +
      '<button class="btn btn-vert" id="pb-suiv">Suivante ▶</button><button class="btn btn-petit' + (p.noir ? " btn-or" : "") + '" id="pb-noir">⬛ Écran noir</button>' +
      (p.type === "regles" ? '<button class="btn btn-rose" id="pb-preparer">▶ Préparer le jeu</button>' : '') +
      '<button class="btn btn-petit" id="pb-fin">⏹ Terminer la présentation</button></div>' +
      '<div class="pb-diapos">' + l.map(function (x, k) { return '<button class="btn btn-petit' + (k === i ? " actif" : "") + '" data-pb="' + k + '">' + (k + 1) + '. ' + E(x.titre || x.type) + '</button>'; }).join("") + '</div>' +
      '<div class="pb-notes"><div class="note">🗒️ Notes pour le présentateur — ' + E(d.titre || "") + '</div>' + (d.notes ? E(d.notes).replace(/\n/g, "<br>") : '<span class="note">Pas de notes pour cette diapositive.</span>') + '</div>' +
      '<div class="note">' + (suiv ? "Diapositive suivante : " + E(suiv.titre || "") : "C'est la dernière diapositive.") + '</div>';
    $("pb-prec").onclick = function () { allerDiapo(i - 1); };
    $("pb-suiv").onclick = function () { allerDiapo(i + 1); };
    $("pb-noir").onclick = function () { db.update("partie", { noir: !p.noir }); };
    $("pb-fin").onclick = function () { db.set("partie", { phase: "lobby" }); };
    if ($("pb-preparer")) $("pb-preparer").onclick = function () { var id = p.jeuP; ouvrirOnglet(id); db.set("partie", { phase: "lobby" }).then(function () { preparerJeu(id); }); };
    Array.prototype.forEach.call(b.querySelectorAll("[data-pb]"), function (x) { x.onclick = function () { allerDiapo(Number(x.getAttribute("data-pb"))); }; });
  }
  /* télécommande branchée sur l'ordinateur de la console */
  document.addEventListener("keydown", function (ev) {
    var p = etat.partie || {};
    if (p.phase !== "presentation") return;
    var t = ev.target, tag = ((t && t.tagName) || "").toLowerCase();
    if (tag === "input" || tag === "textarea" || tag === "select" || (t && t.isContentEditable)) return;
    var k = ev.key, i = indexConsole();
    if (["ArrowRight", "ArrowDown", "PageDown", " ", "Enter"].indexOf(k) >= 0) allerDiapo(i + 1);
    else if (["ArrowLeft", "ArrowUp", "PageUp", "Backspace"].indexOf(k) >= 0) allerDiapo(i - 1);
    else if (k === "Home") allerDiapo(0);
    else if (k === "End") allerDiapo(9999);
    else if (k === "b" || k === "B" || k === "." || k === ",") db.update("partie", { noir: !p.noir });
    else return;
    ev.preventDefault();
  });

  /* ---------- éditeur des diapositives ---------- */
  var edCle = "ouverture", edListe = null, edSale = false, cleEd = "";
  function cheminEd() { return edCle === "ouverture" ? "presentations/ouverture" : "presentations/regles/" + edCle; }
  $("ed-cle").innerHTML = '<option value="ouverture">Présentation générale</option>' + ORDRE.map(function (id) { return '<option value="' + id + '">Règles — ' + E(JEUX[id].nom) + '</option>'; }).join("");
  $("ed-cle").onchange = function () {
    if (edSale && !confirm("Les modifications non enregistrées seront perdues. Continuer ?")) { this.value = edCle; return; }
    edCle = this.value; chargerEditeur(true);
  };
  function chargerEditeur(force) {
    if (edSale && !force) return;
    var l = OLY.listeDiapos(etat.pres, edCle), cle = JSON.stringify(l) + edCle;
    if (!force && cle === cleEd) return;
    cleEd = cle; edListe = JSON.parse(JSON.stringify(l)); edSale = false; rendreEditeur();
  }
  function rendreEditeur() {
    $("ed-aide").innerHTML = edCle === "ouverture"
      ? "Mots remplacés automatiquement : {titre}, {sousTitre}, {nbEquipes}. Le titre et le sous-titre viennent de l'onglet Réglages ; les logos, de l'en-tête."
      : "Les mots entre accolades sont remplacés par les réglages du jeu au moment de la présentation : " +
        Object.keys(JEUX[edCle].REGLAGES).filter(function (k) { return ["module", "ordre", "exclureJouees", "dureeFichier"].indexOf(k) < 0; }).map(function (k) { return "{" + k + "}"; }).join(", ") +
        ". Une ligne qui commence par {?champ} ne s'affiche que si ce réglage est non nul ; {!champ}, seulement s'il est nul.";
    $("ed-liste").innerHTML = edListe.map(function (d, i) {
      return '<div class="ed-diapo' + (d.masque ? " masquee" : "") + '" data-i="' + i + '">' +
        '<div class="rangee"><b>' + (i + 1) + '</b><select class="btn btn-petit" data-f="type">' + OLY.TYPES_DIAPO.map(function (t) { return '<option value="' + t[0] + '"' + (t[0] === d.type ? " selected" : "") + '>' + E(t[1]) + '</option>'; }).join("") + '</select>' +
        '<label class="note"><input type="checkbox" data-f="masque"' + (d.masque ? " checked" : "") + '> masquer</label>' +
        '<button class="btn btn-petit" data-mv="-1">↑</button><button class="btn btn-petit" data-mv="1">↓</button><button class="btn btn-petit btn-danger" data-suppr="1">✕</button></div>' +
        '<label class="champ">Titre <input data-f="titre" value="' + E(d.titre || "") + '"></label>' +
        '<label class="champ">Sous-titre <input data-f="sous" value="' + E(d.sous || "") + '"></label>' +
        '<label class="champ">Lignes (une par ligne' + (d.type === "deroule" ? ', format « 10h00 | Accueil »' : '') + ') <textarea data-f="lignes" rows="' + Math.max(2, (d.lignes || []).length + 1) + '">' + E((d.lignes || []).join("\n")) + '</textarea></label>' +
        '<label class="champ">Notes pour le présentateur <textarea data-f="notes" rows="2">' + E(d.notes || "") + '</textarea></label>' +
        '<div class="rangee"><label class="note">Image <input type="file" accept="image/*" data-img="1"></label>' +
        (d.image ? '<img class="ed-mini" src="' + d.image + '" alt=""><button class="btn btn-petit" data-sansimg="1">Retirer l\'image</button>' : '') + '</div></div>';
    }).join("");
    Array.prototype.forEach.call($("ed-liste").querySelectorAll(".ed-diapo"), function (bloc) {
      var i = Number(bloc.getAttribute("data-i")), d = edListe[i];
      Array.prototype.forEach.call(bloc.querySelectorAll("[data-f]"), function (el) {
        var f = el.getAttribute("data-f");
        el.oninput = el.onchange = function () {
          if (f === "masque") d.masque = el.checked;
          else if (f === "lignes") d.lignes = el.value.split("\n").map(function (x) { return x.replace(/\s+$/, ""); }).filter(function (x) { return x.trim(); });
          else d[f] = el.value;
          edSale = true; $("ed-msg").textContent = "Modifications non enregistrées";
          if (f === "type" || f === "masque") rendreEditeur();
        };
      });
      bloc.querySelector("[data-suppr]").onclick = function () { if (confirm("Supprimer cette diapositive ?")) { edListe.splice(i, 1); edSale = true; rendreEditeur(); } };
      Array.prototype.forEach.call(bloc.querySelectorAll("[data-mv]"), function (b) {
        b.onclick = function () { var j = i + Number(b.getAttribute("data-mv")); if (j < 0 || j >= edListe.length) return; var t = edListe[i]; edListe[i] = edListe[j]; edListe[j] = t; edSale = true; rendreEditeur(); };
      });
      if (bloc.querySelector("[data-sansimg]")) bloc.querySelector("[data-sansimg]").onclick = function () { delete d.image; edSale = true; rendreEditeur(); };
      bloc.querySelector("[data-img]").onchange = function () {
        var f = this.files[0]; if (!f) return;
        var lecteur = new FileReader();
        lecteur.onload = function () {
          var img = new Image();
          img.onload = function () {
            var ech = Math.min(1, 1280 / img.width, 720 / img.height), cv = document.createElement("canvas");
            cv.width = Math.round(img.width * ech); cv.height = Math.round(img.height * ech);
            cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
            var url = cv.toDataURL("image/jpeg", 0.85);
            if (/png/i.test(f.type)) { var u2 = cv.toDataURL("image/png"); if (u2.length < 500000) url = u2; }
            d.image = url; edSale = true; rendreEditeur();
          };
          img.src = lecteur.result;
        };
        lecteur.readAsDataURL(f);
      };
    });
  }
  function enregistrerEditeur() {
    var propre = edListe.map(function (d) {
      var o = { type: d.type || "liste", titre: d.titre || "", sous: d.sous || "", lignes: d.lignes || [], notes: d.notes || "" };
      if (d.masque) o.masque = true; if (d.image) o.image = d.image;
      return o;
    });
    return db.set(cheminEd(), propre).then(function () { edSale = false; cleEd = ""; $("ed-msg").textContent = "Enregistré ✔"; });
  }
  $("ed-enregistrer").onclick = function () { enregistrerEditeur(); };
  $("ed-ajouter").onclick = function () { edListe.push({ type: "liste", titre: "Nouvelle diapositive", sous: "", lignes: [], notes: "" }); edSale = true; rendreEditeur(); };
  $("ed-origine").onclick = function () {
    if (!confirm("Revenir au texte d'origine pour cette présentation ? Vos modifications seront effacées.")) return;
    db.set(cheminEd(), null).then(function () { edSale = false; chargerEditeur(true); $("ed-msg").textContent = "Texte d'origine rétabli"; });
  };
  $("ed-voir").onclick = function () {
    var go = function () { lancerPresentation(edCle === "ouverture" ? "ouverture" : "regles", edCle === "ouverture" ? null : edCle); };
    if (edSale) enregistrerEditeur().then(go); else go();
  };

  $("ed-imprimer").onclick = function () {
    var r = OLY.reglages(etat.config), type = edCle === "ouverture" ? "ouverture" : "regles";
    var vals = Object.assign({ titre: r.titre || "", sousTitre: r.sousTitre || "", nbEquipes: Object.keys(etat.equipes).length }, type === "regles" ? valsJeu(edCle) : {});
    var l = edListe.filter(function (d) { return !d.masque; }).map(function (d) { return OLY.preparerDiapo(d, vals); });
    var titre = type === "regles" ? "Règles — " + JEUX[edCle].nom : "Présentation générale";
    var w = window.open("", "_blank");
    if (!w) { alert("Autorisez les fenêtres pop-up pour imprimer la fiche."); return; }
    w.document.write('<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Fiche présentateur — ' + E(titre) + '</title><style>' +
      'body{font-family:Cambria,Georgia,serif;margin:28px;color:#111}h1{font-size:22px;margin:0 0 4px}.s{color:#666;margin-bottom:18px}' +
      '.d{border:1px solid #bbb;border-radius:8px;padding:10px 14px;margin-bottom:12px;page-break-inside:avoid}.d h2{font-size:16px;margin:0 0 6px}' +
      '.d ul{margin:4px 0 8px 18px;padding:0}.n{background:#f4efe1;border-left:4px solid #c9a23a;padding:6px 10px;font-size:15px}</style></head><body>' +
      '<h1>Fiche du présentateur — ' + E(titre) + '</h1><div class="s">' + E(r.titre || "") + ' · ' + l.length + ' diapositives</div>' +
      l.map(function (d, i) {
        return '<div class="d"><h2>' + (i + 1) + '. ' + E(d.titre || "") + (d.sous ? ' — <i>' + E(d.sous) + '</i>' : "") + '</h2>' +
          (d.lignes.length ? '<ul>' + d.lignes.map(function (x) { return '<li>' + E(x) + '</li>'; }).join("") + '</ul>' : "") +
          (d.notes ? '<div class="n">🗒️ ' + E(d.notes).replace(/\n/g, "<br>") + '</div>' : "") + '</div>';
      }).join("") + '</body></html>');
    w.document.close(); w.focus(); setTimeout(function () { try { w.print(); } catch (e) {} }, 300);
  };

  /* ======================================================= DÉROULÉ DE LA JOURNÉE */
  var ACTIONS = {
    arene: ["Ouvrir l'arène", function () { $("ouvrir-arene").click(); }],
    surveillance: ["Ouvrir", function () { $("ouvrir-surveillance").click(); }],
    ouverture: ["▶ Lancer", function () { lancerPresentation("ouverture"); }],
    lobby: ["▶ Afficher", function () { $("aff-lobby").click(); }],
    classement: ["▶ Afficher", function () { $("aff-classement").click(); }],
    qualifies: ["▶ Annoncer", function () { $("aff-qualifies").click(); }],
    pause: ["Aller à la pause", function () { $("pause-raison").scrollIntoView({ block: "center" }); $("pause-raison").focus(); }],
    palmares: ["▶ Afficher", function () { $("aff-recompenses").click(); }],
    equipes: ["Ouvrir l'onglet", function () { document.querySelector('[data-onglet="o-equipes"]').click(); }],
    presentations: ["Ouvrir l'onglet", function () { document.querySelector('[data-onglet="o-pres"]').click(); }],
    reglages: ["Ouvrir l'onglet", function () { document.querySelector('[data-onglet="o-reglages"]').click(); }],
    questions: ["Importer", function () { $("fichier-csv").scrollIntoView({ block: "center" }); $("fichier-csv").focus(); }]
  };
  function actionEtape(a) {
    if (!a) return null;
    var m = String(a).split(":");
    if (m[0] === "regles" && JEUX[m[1]]) return ["📖 Présenter", function () { lancerPresentation("regles", m[1]); }];
    if (m[0] === "jeu" && JEUX[m[1]]) return ["Ouvrir le jeu", function () { ouvrirOnglet(m[1]); $("o-jeu").scrollIntoView({ block: "start" }); }];
    return ACTIONS[m[0]] || null;
  }
  function derouleDefaut() {
    var fin = OLY.jeuFinal(etat.config), n = 0, l = [];
    function e(g, t, a) { l.push({ id: "d" + (++n), groupe: g, texte: t, action: a || "" }); }
    var G1 = "Avant le jour J", G2 = "Installation (le matin)", G3 = "Accueil des équipes", G4 = "Phase 1", G5 = "Pause", G6 = "Phase 2", G7 = "Finale", G8 = "Clôture";
    e(G1, "Republier les règles Firebase (après chaque mise à jour)");
    e(G1, "Importer la banque de questions (CSV)", "questions");
    e(G1, "Créer les équipes et imprimer les cartes avec les codes", "equipes");
    e(G1, "Vérifier l'en-tête (logos) et les titres", "reglages");
    e(G1, "Relire la présentation générale et les règles des jeux", "presentations");
    e(G1, "Faire une répétition avec 2 ou 3 téléphones");
    e(G2, "Brancher le vidéoprojecteur (écran étendu) et la télécommande");
    e(G2, "Ouvrir l'arène, la passer en plein écran (F11)", "arene");
    e(G2, "Cliquer sur « Activer le son » sur l'arène et régler le volume");
    e(G2, "Ouvrir la surveillance (second écran ou collègue du jury)", "surveillance");
    e(G2, "Vérifier la connexion Internet de la salle");
    e(G2, "Remettre la partie à zéro après les essais (Réglages → Nouvelle partie)", "reglages");
    e(G3, "Afficher la salle d'attente (QR code)", "lobby");
    e(G3, "Distribuer les cartes (numéro et code) aux équipes");
    e(G3, "Présentation générale", "ouverture");
    e(G3, "Vérifier que toutes les équipes sont connectées", "lobby");
    ["libre", "soleil", "biscuits", "billes", "cartes"].forEach(function (id) {
      e(G4, "Règles : " + JEUX[id].nom, "regles:" + id);
      e(G4, "Jouer : " + JEUX[id].nom, "jeu:" + id);
    });
    e(G5, "Afficher le classement de la phase 1", "classement");
    e(G5, "Annoncer les qualifiés", "qualifies");
    e(G5, "Lancer la pause (durée et raison)", "pause");
    ["corde", "pont", "sablier", "face"].filter(function (id) { return id !== fin; }).forEach(function (id) {
      e(G6, "Règles : " + JEUX[id].nom, "regles:" + id);
      e(G6, "Jouer : " + JEUX[id].nom, "jeu:" + id);
    });
    e(G7, "Règles : " + JEUX[fin].nom, "regles:" + fin);
    e(G7, "Jouer la finale : " + JEUX[fin].nom, "jeu:" + fin);
    e(G8, "Afficher le palmarès", "palmares");
    e(G8, "Remise des prix et photo de groupe");
    e(G8, "Noter ou photographier le classement final", "classement");
    return l;
  }
  function enTab(v) { if (!v) return null; if (Array.isArray(v)) return v.filter(Boolean); return Object.keys(v).sort(function (a, b) { return a - b; }).map(function (k) { return v[k]; }).filter(Boolean); }
  function etapesJour() { var l = enTab(etat.deroule && etat.deroule.etapes); return l && l.length ? l : derouleDefaut(); }
  function faitsJour() { return (etat.deroule && etat.deroule.faits) || {}; }
  var drEdition = false, drBrouillon = null;
  function heureCourte(t) { var d = new Date(t); return ("0" + d.getHours()).slice(-2) + "h" + ("0" + d.getMinutes()).slice(-2); }
  function rendreDeroule() {
    var l = drEdition ? drBrouillon : etapesJour(), f = faitsJour(), faites = l.filter(function (x) { return f[x.id]; }).length;
    var courante = l.filter(function (x) { return !f[x.id]; })[0];
    $("dr-barre").style.width = (l.length ? Math.round(100 * faites / l.length) : 0) + "%";
    $("dr-compte").textContent = faites + " / " + l.length + " étapes";
    $("dr-edit").textContent = drEdition ? "✔ Terminer la modification" : "✏️ Modifier";
    var groupes = [];
    l.forEach(function (x) { if (groupes.indexOf(x.groupe) < 0) groupes.push(x.groupe); });
    $("dr-liste").innerHTML = groupes.map(function (g) {
      var et = l.filter(function (x) { return x.groupe === g; }), ok = et.filter(function (x) { return f[x.id]; }).length;
      return '<div class="dr-groupe"><div class="dr-gtitre">' + E(g) + ' <span class="note">' + ok + '/' + et.length + '</span></div>' + et.map(function (x) {
        var idx = l.indexOf(x), act = actionEtape(x.action);
        if (drEdition) return '<div class="dr-etape edition" data-idx="' + idx + '"><input class="btn" data-dr-texte="' + idx + '" value="' + E(x.texte) + '">' +
          '<button class="btn btn-petit" data-dr-mv="-1" data-idx="' + idx + '">↑</button><button class="btn btn-petit" data-dr-mv="1" data-idx="' + idx + '">↓</button>' +
          '<button class="btn btn-petit btn-danger" data-dr-suppr="' + idx + '">✕</button></div>';
        return '<div class="dr-etape' + (f[x.id] ? " faite" : "") + (courante === x ? " courante" : "") + '">' +
          '<label><input type="checkbox" data-dr-coche="' + E(x.id) + '"' + (f[x.id] ? " checked" : "") + '> <span>' + E(x.texte) + '</span></label>' +
          (f[x.id] ? '<span class="note">' + heureCourte(f[x.id]) + '</span>' : "") +
          (act ? '<button class="btn btn-petit" data-dr-action="' + idx + '">' + E(act[0]) + '</button>' : "") +
          (courante === x ? '<span class="dr-ici">◀ vous êtes ici</span>' : "") + '</div>';
      }).join("") + (drEdition ? '<button class="btn btn-petit" data-dr-ajout="' + E(g) + '">＋ Ajouter une étape</button>' : "") + '</div>';
    }).join("");
    $("dr-bas").innerHTML = drEdition
      ? '<button class="btn btn-petit" id="dr-nvgroupe">＋ Nouveau groupe</button><button class="btn btn-petit" id="dr-origine">Revenir à la liste d\'origine</button>'
      : '<button class="btn btn-petit" id="dr-decocher">Tout décocher</button>';
    Array.prototype.forEach.call(document.querySelectorAll("[data-dr-coche]"), function (c) {
      c.onchange = function () { db.set("prive/deroule/faits/" + c.getAttribute("data-dr-coche"), c.checked ? TS : null); };
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-dr-action]"), function (b) {
      b.onclick = function () { var x = l[Number(b.getAttribute("data-dr-action"))], a = actionEtape(x && x.action); if (a) a[1](); };
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-dr-texte]"), function (inp) {
      inp.oninput = function () { drBrouillon[Number(inp.getAttribute("data-dr-texte"))].texte = inp.value; };
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-dr-mv]"), function (b) {
      b.onclick = function () { var i = Number(b.getAttribute("data-idx")), j = i + Number(b.getAttribute("data-dr-mv")); if (j < 0 || j >= drBrouillon.length) return; var t = drBrouillon[i]; drBrouillon[i] = drBrouillon[j]; drBrouillon[j] = t; if (drBrouillon[i].groupe !== drBrouillon[j].groupe) { var g = drBrouillon[i].groupe; drBrouillon[i].groupe = drBrouillon[j].groupe; drBrouillon[j].groupe = g; } rendreDeroule(); };
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-dr-suppr]"), function (b) {
      b.onclick = function () { drBrouillon.splice(Number(b.getAttribute("data-dr-suppr")), 1); rendreDeroule(); };
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-dr-ajout]"), function (b) {
      b.onclick = function () {
        var g = b.getAttribute("data-dr-ajout"), last = -1;
        drBrouillon.forEach(function (x, k) { if (x.groupe === g) last = k; });
        drBrouillon.splice(last + 1, 0, { id: OLY.idUnique(), groupe: g, texte: "Nouvelle étape", action: "" }); rendreDeroule();
      };
    });
    if ($("dr-nvgroupe")) $("dr-nvgroupe").onclick = function () { var g = prompt("Nom du nouveau groupe d'étapes :"); if (g) { drBrouillon.push({ id: OLY.idUnique(), groupe: g, texte: "Nouvelle étape", action: "" }); rendreDeroule(); } };
    if ($("dr-origine")) $("dr-origine").onclick = function () { if (confirm("Revenir à la liste d'origine ?")) { drBrouillon = derouleDefaut(); rendreDeroule(); } };
    if ($("dr-decocher")) $("dr-decocher").onclick = function () { if (confirm("Décocher toutes les étapes ?")) db.set("prive/deroule/faits", null); };
    rendreEtapeCourante();
  }
  function rendreEtapeCourante() {
    var l = etapesJour(), f = faitsJour(), c = l.filter(function (x) { return !f[x.id]; })[0], n = l.indexOf(c) + 1;
    var act = c && actionEtape(c.action);
    $("etape-courante").innerHTML = c ? '<span>📍 Étape ' + n + '/' + l.length + ' · <span class="note">' + E(c.groupe) + '</span> — <b>' + E(c.texte) + '</b></span>' +
      (act ? '<button class="btn btn-petit" id="ec-action">' + E(act[0]) + '</button>' : "") + '<button class="btn btn-petit btn-vert" id="ec-fait">✓ Fait</button>'
      : '<span>🎉 Toutes les étapes de la journée sont faites.</span>';
    if ($("ec-action")) $("ec-action").onclick = act[1];
    if ($("ec-fait")) $("ec-fait").onclick = function () { db.set("prive/deroule/faits/" + c.id, TS); };
  }
  $("ouvrir-deroule").onclick = function () { $("deroule").classList.toggle("cache"); rendreDeroule(); };
  $("dr-fermer").onclick = function () { $("deroule").classList.add("cache"); };
  $("dr-edit").onclick = function () {
    if (!drEdition) { drEdition = true; drBrouillon = JSON.parse(JSON.stringify(etapesJour())); rendreDeroule(); return; }
    var propre = drBrouillon.filter(function (x) { return String(x.texte).trim(); }).map(function (x) { return { id: x.id, groupe: x.groupe, texte: x.texte, action: x.action || "" }; });
    drEdition = false; drBrouillon = null;
    db.set("prive/deroule/etapes", propre);
  };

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
      var ae = document.activeElement;
      if (premier || !ae || !((ae.id && ae.id.indexOf("r-") === 0) || ae.hasAttribute("data-zone"))) remplirReglages();
      rendreSon(); rendreJokers(); if (etat.deroule) rendreEtapeCourante();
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
    db.on("jokers", function (v) { etat.jokers = v || {}; rendreJokers(); });
    db.on("jokersUse", function (v) { etat.jokersUse = v || {}; });
    db.on("presentations", function (v) { etat.pres = v || {}; chargerEditeur(); clePres = ""; rendrePresBarre(); });
    db.on("prive/deroule", function (v) { etat.deroule = v || {}; if (!drEdition) rendreDeroule(); else rendreEtapeCourante(); });
    db.on("effets", function (v) { etat.effets = v || {}; });
    db.on("partie", function (v) {
      etat.partie = v;
      var lid = v && v.lid;
      if (lid !== lidEcoute) {
        if (stopReponses) stopReponses();
        etat.reponses = {}; lidEcoute = lid;
        stopReponses = lid ? db.on("reponses/" + lid, function (r) { etat.reponses = r || {}; rendrePilotage(); }) : null;
      }
      var ca = v && v.phase === "action" && v.action ? v.action.cle : null;
      if (ca !== cleActionsC) {
        if (stopActionsC) stopActionsC();
        etat.actionsCourantes = {}; cleActionsC = ca;
        stopActionsC = ca ? db.on("actions/" + ca, function (a) { etat.actionsCourantes = a || {}; }) : null;
      }
      rendrePilotage(); rendreJeu(); rendrePresBarre();
    });
  }).catch(function (e) {
    bloquer('<h1>Connexion impossible</h1><p class="ko">' + E(e.message) + '</p><p>Vérifiez la configuration dans js/config.js (voir LISEZMOI).</p>');
  });
})();
