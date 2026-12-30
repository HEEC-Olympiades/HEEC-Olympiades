/* =========================================================================
   CONSOLE DE L'ANIMATRICE
   ========================================================================= */
(function () {
  "use strict";
  var db = OLY.db, E = OLY.echap, TS = db.TS;
  var $ = function (id) { return document.getElementById(id); };

  var etat = { config: null, equipes: {}, codes: {}, partie: null, questions: {}, jouees: {}, resultats: {}, reponses: {}, jeux: {}, priveJeux: {}, jokers: {}, jokersUse: {}, effets: {}, mots: {}, indicesRep: {}, carrRep: {}, escalierSecu: {} };
  var stopActionsC = null, cleActionsC = null;
  var selection = null, clotureEnvoyee = null, stopReponses = null, lidEcoute = null, cleTableau = "";

  function R() { return OLY.reglages(etat.config); }
  function noms() { var o = {}; OLY.listeEquipes(etat.equipes).forEach(function (e) { o[e.id] = e; }); return o; }

  /* ============================================================ Questions */
  var questionsAJour = false;
  function rendreQuestions() {
    /* la liste (parfois plusieurs milliers de questions) n'est dessinée que si l'onglet Questions est ouvert */
    var vq = $("v-questions");
    if (vq && vq.classList.contains("cache")) { questionsAJour = false; return; }
    questionsAJour = true;
    var liste = OLY.listeQuestions(etat.questions);
    var filtre = $("filtre-module").value, masquer = $("masquer-jouees").checked;
    var modules = [];
    liste.forEach(function (q) { if (q.module && modules.indexOf(q.module) < 0) modules.push(q.module); });
    var sel = $("filtre-module"), actuel = sel.value;
    var jeuxQ = []; liste.forEach(function (q) { if (q.jeu && jeuxQ.indexOf(q.jeu) < 0) jeuxQ.push(q.jeu); });
    sel.innerHTML = '<option value="">Toutes les questions (' + liste.length + ')</option>' +
      (jeuxQ.length ? '<optgroup label="Par jeu">' + jeuxQ.map(function (j) { var v = "jeu:" + j, nb = liste.filter(function (q) { return q.jeu === j; }).length;
        return '<option value="' + v + '"' + (v === actuel ? " selected" : "") + '>' + E((JEUX[j] || {}).nom || j) + ' (' + nb + ')</option>'; }).join("") + '</optgroup>' : "") +
      '<optgroup label="Par module">' + modules.map(function (m) { return '<option' + (m === actuel ? " selected" : "") + '>' + E(m) + '</option>'; }).join("") + '</optgroup>';

    var html = liste.filter(function (q) {
      return (!filtre || (filtre.indexOf("jeu:") === 0 ? q.jeu === filtre.slice(4) : q.module === filtre)) && (!masquer || !etat.jouees[q.id]);
    }).map(function (q) {
      var cl = "item-q" + (q.id === selection ? " choisie" : "") + (etat.jouees[q.id] ? " jouee" : "");
      return '<div class="' + cl + '" data-q="' + E(q.id) + '"><div class="meta">' +
        (etat.jouees[q.id] ? "✓ jouée (n°" + etat.jouees[q.id] + ") · " : "") + (q.jeu ? "🎮 " + E((JEUX[q.jeu] || {}).nom || q.jeu) + " · " : "") + E(q.module) + " · niv. " + E(q.niveau) + " · " + E(q.duree) + " s</div>" +
        E(q.texte) + '</div>';
    }).join("");
    $("liste-questions").innerHTML = html || '<p class="note">Aucune question. Importez le fichier modele_questions.csv pour commencer.</p>';
    Array.prototype.forEach.call(document.querySelectorAll(".item-q"), function (el) {
      el.onclick = function () { selection = el.getAttribute("data-q"); rendreQuestions(); rendrePilotage(); };
    });
  }

  /* Lecture d'un fichier .xlsx (feuille « Questions » / « Mots », sinon la première) ou .csv → texte CSV */
  function lireFichierTableau(f, feuilles, suite) {
    var lecteur = new FileReader();
    if (/\.xlsx?$/i.test(f.name)) {
      lecteur.onload = function () {
        try {
          if (!window.XLSX) throw new Error("lecteur Excel non chargé");
          var wb = XLSX.read(new Uint8Array(lecteur.result), { type: "array" });
          var nom = wb.SheetNames.filter(function (n) { return feuilles.indexOf(n.toLowerCase().trim()) >= 0; })[0] || wb.SheetNames[0];
          suite(XLSX.utils.sheet_to_csv(wb.Sheets[nom], { FS: ";", blankrows: false }), null);
        } catch (e) { suite(null, "Fichier Excel illisible : " + e.message); }
      };
      lecteur.readAsArrayBuffer(f);
    } else {
      lecteur.onload = function () { suite(String(lecteur.result), null); };
      lecteur.readAsText(f, "UTF-8");
    }
  }
  function resumeParJeu(qs) {
    var c = {}; Object.keys(qs).forEach(function (k) { var j = qs[k].jeu || ""; c[j] = (c[j] || 0) + 1; });
    return Object.keys(c).map(function (j) { return (j ? (JEUX[j] || {}).nom || j : "tous les jeux") + " : " + c[j]; }).join(" · ");
  }
  $("fichier-csv").onchange = function (ev) {
    var f = ev.target.files[0];
    if (!f) return;
    var msg = $("import-msg");
    lireFichierTableau(f, ["questions", "question"], function (texte, err) {
      ev.target.value = "";
      if (err) { msg.innerHTML = '<span class="erreurs">' + E(err) + '</span>'; return; }
      var r = OLY.questionsDepuisCSV(texte, R().dureeParDefaut);
      var n = Object.keys(r.questions).length;
      if (!n) { msg.innerHTML = '<span class="erreurs">' + E(r.erreurs.join("\n") || "Aucune question remplie dans ce fichier.") + '</span>'; return; }
      var nAct = Object.keys(etat.questions).length, ajouter = false;
      if (nAct) {
        ajouter = confirm("Le fichier « " + f.name + " » contient " + n + " questions.\n\nOK : les AJOUTER aux " + nAct + " questions actuelles (une question de même identifiant est remplacée).\nAnnuler : choisir de remplacer toute la banque.");
        if (!ajouter && !confirm("Remplacer les " + nAct + " questions actuelles par les " + n + " questions du fichier ?")) return;
      }
      var doubles = ajouter ? Object.keys(r.questions).filter(function (k) { return etat.questions[k]; }).length : 0;
      var ecrit = ajouter ? db.update("prive/questions", r.questions) : db.set("prive/questions", r.questions);
      ecrit.then(function () {
        msg.innerHTML = '<span class="ok">' + n + ' questions ' + (ajouter ? "ajoutées" : "importées") + ' (' + E(resumeParJeu(r.questions)) + ').</span>' +
          (doubles ? '<div class="erreurs">' + doubles + ' identifiant(s) existaient déjà : ces questions ont été remplacées.</div>' : "") +
          (r.erreurs.length ? '<div class="erreurs">' + E(r.erreurs.join("\n")) + '</div>' : "");
        selection = OLY.listeQuestions(r.questions)[0].id;
      });
    });
  };
  $("fichier-mots").onchange = function (ev) {
    var f = ev.target.files[0];
    if (!f) return;
    lireFichierTableau(f, ["mots", "mot"], function (texte, err) {
      var msg = $("import-mots-msg");
      if (err) { msg.innerHTML = '<span class="erreurs">' + E(err) + '</span>'; ev.target.value = ""; return; }
      var r = OLY.motsDepuisCSV(texte), n = Object.keys(r.mots).length;
      if (!n) { msg.innerHTML = '<span class="erreurs">' + E(r.erreurs.join("\n")) + '</span>'; return; }
      if (Object.keys(etat.mots || {}).length && !confirm("Remplacer les " + Object.keys(etat.mots).length + " mots actuels par les " + n + " mots du fichier ?")) return;
      db.set("prive/mots", r.mots).then(function () {
        msg.innerHTML = '<span class="ok">' + n + ' mots importés.</span>' + (r.erreurs.length ? '<div class="erreurs">' + E(r.erreurs.join("\n")) + '</div>' : "");
      });
      ev.target.value = "";
    });
  };
  $("filtre-module").onchange = rendreQuestions;
  $("masquer-jouees").onchange = rendreQuestions;

  /* ============================================================ Pilotage */
  var LIBELLES = { lobby: "Salle d'attente", question: "Question en cours", cloture: "Temps écoulé",
    revelation: "Réponse révélée", classement: "Classement affiché", message: "Message affiché", pause: "Pause affichée", recompenses: "Palmarès affiché", podium: "Podium affiché", compte: "Compte à rebours" };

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
      return '<tr><td>' + OLY.numEq(e) + '</td><td>' + E(e.nom || "") + '</td><td>' + (r ? E(r.choix) : '<span class="note">—</span>') +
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
    var candidates = liste.filter(function (q) { return !etat.jouees[q.id] && (!filtre || (filtre.indexOf("jeu:") === 0 ? q.jeu === filtre.slice(4) : q.module === filtre)); });
    var apres = candidates.filter(function (q) { return q.ordre > ordre; });
    var s = apres[0] || candidates[0];
    if (s) { selection = s.id; rendreQuestions(); rendrePilotage(); }
    else if (silencieux !== true) alert("Toutes les questions de cette sélection ont été jouées.");
  }

  function lancer() {
    var q = etat.questions[selection];
    if (!q) return;
    if (jeuActif()) { alert("Un jeu est en cours : terminez-le avant de lancer une question libre."); return; }
    if (!Object.keys(etat.equipes).length) {
      if (OLY.CLASSE && OLY.classeValider) { OLY.classeValider(function () { lancer(); }); return; }
      alert("Créez d'abord les équipes (colonne de droite)."); return;
    }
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
  function afficherEcran(k) {
    if (k === "lobby") return db.set("partie", { phase: "lobby" });
    if (k === "classement") return db.set("partie", { phase: "classement", qualifies: false });
    if (k === "affiche-debut" || k === "affiche-fin") {
      var q = k === "affiche-debut" ? "debut" : "fin";
      if (!(etat.affiches || {})[q]) { alert("Aucune affiche « " + (q === "debut" ? "d'ouverture" : "de clôture") + " » : choisissez d'abord l'image dans « Écran & son »."); ouvrirVue("ecran"); return; }
      return db.set("partie", { phase: "affiche", quelle: q, debut: TS });
    }
  }
  Array.prototype.forEach.call(document.querySelectorAll("[data-ecran]"), function (b) { b.onclick = function () { afficherEcran(b.getAttribute("data-ecran")); }; });
  /* Affiches : l'image est réduite (1920 px au plus) puis enregistrée en ligne */
  Array.prototype.forEach.call(document.querySelectorAll("[data-affiche]"), function (inp) {
    inp.onchange = function () {
      var f = inp.files[0], q = inp.getAttribute("data-affiche");
      if (!f) return;
      var lec = new FileReader();
      lec.onload = function () {
        var img = new Image();
        img.onload = function () {
          var k = Math.min(1, 1920 / Math.max(img.width, img.height)), cv = document.createElement("canvas");
          cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
          var g = cv.getContext("2d"); g.fillStyle = "#000"; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(img, 0, 0, cv.width, cv.height);
          db.set("affiches/" + q, { data: cv.toDataURL("image/jpeg", 0.86), w: cv.width, h: cv.height, nom: f.name }).then(function () { inp.value = ""; });
        };
        img.src = lec.result;
      };
      lec.readAsDataURL(f);
    };
  });
  function rendreAffiches() {
    ["debut", "fin"].forEach(function (q) {
      var a = (etat.affiches || {})[q], el = $("ap-affiche-" + q);
      var h = a ? '<img src="' + a.data + '" alt=""><span class="note">' + E(a.nom || "") + ' · <a href="#" data-suppr-affiche="' + q + '">retirer</a></span>' : "aucune affiche";
      if (el.getAttribute("data-cle") !== (a ? a.nom + a.w : "")) {
        el.setAttribute("data-cle", a ? a.nom + a.w : ""); el.innerHTML = h;
        var x = el.querySelector("[data-suppr-affiche]");
        if (x) x.onclick = function (ev) { ev.preventDefault(); if (confirm("Retirer cette affiche ?")) db.set("affiches/" + q, null); };
      }
    });
  }
  /* Noms des étudiants : « HEEC001 ; Nom 1 ; Nom 2 ; Nom 3 » par ligne */
  $("membres-importer").onclick = function () {
    var maj = {}, n = 0, inconnus = [], parNum = {};
    OLY.listeEquipes(etat.equipes).forEach(function (e) { parNum[OLY.numEq(e).toUpperCase()] = e.id; parNum[String(e.num)] = e.id; parNum[String(e.nom || "").toUpperCase()] = parNum[String(e.nom || "").toUpperCase()] || e.id; });
    $("membres-lot").value.split(/\n/).forEach(function (l) {
      var c = l.split(/[;\t]|,(?=\s*\S)/).map(function (x) { return x.trim(); }).filter(Boolean);
      if (c.length < 2) return;
      var id = parNum[c[0].toUpperCase()];
      if (!id) { inconnus.push(c[0]); return; }
      maj["equipes/" + id + "/membres"] = c.slice(1, 9); n++;
    });
    if (!n) { $("membres-msg").textContent = "Aucune ligne reconnue." + (inconnus.length ? " Équipes inconnues : " + inconnus.join(", ") : ""); return; }
    db.update("", maj).then(function () { $("membres-msg").textContent = n + " équipe(s) mises à jour." + (inconnus.length ? " Inconnues : " + inconnus.join(", ") : ""); $("membres-lot").value = ""; });
  };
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
  /* Thème de l'arène (lisibilité au projecteur) : 2 sombres, 2 clairs */
  var THEMES = [
    { id: "nuit", nom: "Nuit", det: "sombre · thème d'origine", fond: "#0e1013", txt: "#f2efe9", acc: "#e5336f" },
    { id: "contraste", nom: "Contraste", det: "sombre · noir pur, textes plus vifs, sans décor", fond: "#000", txt: "#fff", acc: "#ffd54a" },
    { id: "jour", nom: "Jour", det: "clair · fond blanc bleuté (salle très éclairée)", fond: "#eef1f6", txt: "#10141c", acc: "#c2185b" },
    { id: "sable", nom: "Sable", det: "clair · fond crème, plus doux pour les yeux", fond: "#f3ead8", txt: "#2a1f12", acc: "#a8124a" }];
  OLY.THEMES = THEMES;
  $("btn-theme").onclick = function (ev) {
    ev.stopPropagation();
    var m = document.getElementById("theme-menu");
    if (m) { m.remove(); return; }
    var cur = (etat.config || {}).theme || "nuit";
    m = document.createElement("div"); m.id = "theme-menu"; m.className = "theme-menu";
    m.innerHTML = '<h4>Thème de l\'écran projeté (arène)</h4>' + THEMES.map(function (t) {
      return '<button class="theme-choix' + (t.id === cur ? " actif" : "") + '" data-theme="' + t.id + '"><span class="theme-apercu" style="background:' + t.fond + ';color:' + t.txt + ';border-color:' + t.acc + '">Aa</span><span><b>' + t.nom + '</b><small>' + t.det + '</small></span></button>';
    }).join("") + '<p class="note" style="margin:4px 0 0">Changement immédiat sur l\'arène, même pendant un jeu. Les téléphones ne changent pas.</p>';
    document.body.appendChild(m);
    Array.prototype.forEach.call(m.querySelectorAll("[data-theme]"), function (b) {
      b.onclick = function () { if (!etat.config) { alert("Patientez une seconde : la console se connecte."); return; } db.set("config/theme", b.getAttribute("data-theme") === "nuit" ? null : b.getAttribute("data-theme")); m.remove(); majBoutonTheme(b.getAttribute("data-theme")); };
    });
    setTimeout(function () { document.addEventListener("click", function f(e) { if (!m.contains(e.target)) { m.remove(); document.removeEventListener("click", f); } }); }, 0);
  };
  function majBoutonTheme(id) { var t = THEMES.filter(function (x) { return x.id === (id || "nuit"); })[0] || THEMES[0]; $("btn-theme").textContent = "🎨 " + t.nom; }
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
  function appliquerEquipes(liste) {
    /* liste = [{ nom, sigle, ecole }] dans l'ordre des numéros */
    var n = liste.length, existantes = etat.equipes || {}, maj = {}, pris = {};
    Object.keys(etat.codes || {}).forEach(function (id) { pris[(etat.codes[id] || {}).code] = true; });
    var retirees = Object.keys(existantes).filter(function (id) { return (existantes[id].num || 0) > n; });
    if (retirees.length && !confirm("Retirer " + retirees.length + " équipe(s) (" + retirees.map(function (id) { return OLY.numEq(existantes[id]); }).join(", ") + ") ? Leurs points seront supprimés.")) return;
    liste.forEach(function (x, k) {
      var i = k + 1, id = OLY.idEquipe(i), ex = existantes[id];
      if (ex) {
        maj["equipes/" + id + "/sigle"] = x.sigle || null; maj["equipes/" + id + "/ecole"] = x.ecole || null;
        if (x.forcerNom || !ex.nom) maj["equipes/" + id + "/nom"] = x.nom;
      } else {
        maj["equipes/" + id] = { num: i, nom: x.nom, sigle: x.sigle || null, ecole: x.ecole || null, ajust: 0 };
        maj["prive/equipes/" + id] = { code: codeAleatoire(pris) };
      }
    });
    retirees.forEach(function (id) { maj["equipes/" + id] = null; maj["prive/equipes/" + id] = null; maj["liaisons/" + id] = null; });
    maj["config/nbEquipes"] = n;
    db.update("", maj);
  }
  $("creer-equipes").onclick = function () {
    var n = Math.max(2, Math.min(40, Number($("nb-equipes").value) || R().nbEquipes)), l = [];
    for (var i = 1; i <= n; i++) l.push({ nom: "Équipe " + i, sigle: null, ecole: null });
    appliquerEquipes(l);
  };
  function lireEcoles(txt) {
    return String(txt || "").split(/\n/).map(function (l) { return l.split("|").map(function (x) { return x.trim(); }); })
      .filter(function (c) { return c[0]; })
      .map(function (c) { return { nom: c[0], prefixe: (c[1] || c[0].replace(/[^A-Za-z]/g, "").slice(0, 4)).toUpperCase().replace(/\s+/g, ""), n: Math.max(0, Math.min(20, Number(c[2]) || 0)) }; });
  }
  $("creer-ecoles").onclick = function () {
    var ec = lireEcoles($("ecoles").value), l = [];
    if (!ec.length) { alert("Saisissez au moins une école (une ligne : Nom | Préfixe | Nombre d'équipes)."); return; }
    ec.forEach(function (e) { for (var k = 1; k <= e.n; k++) l.push({ nom: e.nom, sigle: e.prefixe + OLY.num3(k), ecole: e.nom, forcerNom: true }); });
    if (l.length < 2) { alert("Il faut au moins 2 équipes."); return; }
    db.update("config", { ecoles: $("ecoles").value, joueurs: Math.max(1, Number($("nb-joueurs").value) || 3) });
    appliquerEquipes(l);
  };
  $("nb-joueurs").onchange = function () { db.set("config/joueurs", Math.max(1, Number(this.value) || 3)); };
  $("regenerer-codes").onclick = function () {
    if (!confirm("Générer de nouveaux codes pour toutes les équipes ? Tous les téléphones devront se reconnecter avec leur nouvelle carte.")) return;
    var maj = { liaisons: null }, pris = {};
    Object.keys(etat.equipes || {}).forEach(function (id) { maj["prive/equipes/" + id] = { code: codeAleatoire(pris) }; });
    db.update("", maj);
  };

  /* Sélection d'équipes (déconnexion, impression) */
  var selEq = {};
  function idsSelection() { return OLY.listeEquipes(etat.equipes).filter(function (e) { return selEq[e.id]; }).map(function (e) { return e.id; }); }
  function deconnecterEquipes(ids) {
    var maj = {}, pris = {};
    Object.keys(etat.codes || {}).forEach(function (id) { pris[(etat.codes[id] || {}).code] = true; });
    ids.forEach(function (id) { maj["prive/equipes/" + id + "/code"] = codeAleatoire(pris); maj["liaisons/" + id] = null; maj["equipes/" + id + "/vu"] = null; });
    return db.update("", maj);
  }
  OLY.deconnecterEquipes = deconnecterEquipes;
  $("sel-toutes").onclick = function () { OLY.listeEquipes(etat.equipes).forEach(function (e) { selEq[e.id] = true; }); cleTableau = ""; rendreEquipes(); };
  $("sel-aucune").onclick = function () { selEq = {}; cleTableau = ""; rendreEquipes(); };
  $("sel-eliminees").onclick = function () {
    var el = (etat.config || {}).elim || {};
    selEq = {}; Object.keys(el).forEach(function (id) { if (el[id]) selEq[id] = true; });
    cleTableau = ""; rendreEquipes();
  };
  $("deconnecter-sel").onclick = function () {
    var ids = idsSelection();
    if (!ids.length) { alert("Sélectionnez d'abord les équipes (cases à gauche du tableau)."); return; }
    if (!confirm("Déconnecter " + ids.length + " équipe(s) et changer leur code ?\n" + ids.map(function (id) { return OLY.numEq(etat.equipes[id]); }).join(", ") +
      "\n\nLeur téléphone est déconnecté et l'ancien code ne fonctionne plus. Pour les faire revenir plus tard, imprimez leurs nouvelles cartes.")) return;
    deconnecterEquipes(ids);
  };

  /* ---------------------------------------------------------- vérification des noms d'équipe
     Les équipes proposent un nom sur leur téléphone (equipes/<id>/nomPropose). Par défaut il ne s'affiche
     qu'une fois accepté ici (copié dans equipes/<id>/nom). Un nom corrigé par la console est « fixé » :
     l'équipe ne peut plus l'écraser. */
  var MOTS_A_VERIFIER = ["con", "conne", "connard", "connasse", "pute", "putain", "merde", "encul", "salop", "nique", "niqu", "batard", "bâtard", "bordel",
    "chienne", "pd", "fdp", "ntm", "tg", "zebi", "zeb", "zab", "9a7ba", "qahba", "kahba", "7mar", "hmar", "zamel", "zml", "tabon", "t9wad", "fuck", "shit", "bitch", "dick", "sex", "porn"];
  OLY.nomSuspect = function (t) { return nomSuspect(t); };
  function nomSuspect(t) {
    var mots = String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    var l = mots.split(/[^a-z0-9]+/).filter(Boolean);
    return MOTS_A_VERIFIER.some(function (m) { return l.some(function (w) { return w === m || (m.length >= 5 && w.indexOf(m) === 0); }); });
  }
  function fixerNom(id, val) {
    val = String(val || "").replace(/\s+/g, " ").trim().slice(0, 40);
    var maj = {}; maj["equipes/" + id + "/nom"] = val || null; maj["equipes/" + id + "/nomPropose"] = null; maj["equipes/" + id + "/nomFixe"] = val ? true : null;
    return db.update("", maj);
  }
  function nomsEnAttente() {
    return OLY.listeEquipes(etat.equipes).filter(function (e) { return e.nomPropose && e.nomPropose !== e.nom; });
  }
  var cleNoms = "";
  function rendreNoms() {
    var z = $("noms-verif"); if (!z) return;
    var cfg = etat.config || {}, libres = cfg.nomsLibres === true, att = nomsEnAttente();
    var b = document.querySelector('#console nav [data-vue="equipes"]') || document.querySelector('[data-vue="equipes"]');
    if (b) { if (!b.getAttribute("data-txt")) b.setAttribute("data-txt", b.innerHTML); b.innerHTML = b.getAttribute("data-txt") + (att.length ? ' <span class="badge-noms">' + att.length + '</span>' : ""); }
    var cle = JSON.stringify([libres, att.map(function (e) { return [e.id, e.nomPropose, e.nom]; })]);
    if (cle === cleNoms || (document.activeElement && z.contains(document.activeElement))) return;
    cleNoms = cle;
    var h = '<div class="rangee"><b>✏️ Noms choisis par les équipes</b>' +
      '<label class="note"><input type="checkbox" id="noms-verifier"' + (libres ? "" : " checked") + '> vérifier chaque nom avant qu\'il s\'affiche à l\'écran</label>' +
      (att.length > 1 ? '<button class="btn btn-petit btn-vert" id="noms-tout">✔ Tout accepter</button>' : "") + '</div>';
    if (!att.length) h += '<p class="note">' + (libres ? "Les noms s'affichent dès que l'équipe les saisit. Corrigez-les dans la colonne « Nom » du tableau si besoin." :
      "Aucun nom en attente. Les noms proposés apparaîtront ici ; tant qu'ils ne sont pas acceptés, l'écran affiche « Équipe n ».") + ' Un nom modifié dans le tableau est définitif : l\'équipe ne peut plus le changer.</p>';
    else h += att.map(function (e) {
      var sus = nomSuspect(e.nomPropose);
      return '<div class="nv-ligne' + (sus ? " suspect" : "") + '"><b>' + E(OLY.numEq(e)) + '</b>' + (sus ? '<span class="nv-alerte">⚠️ mot à vérifier</span>' : "") +
        '<input data-nv="' + e.id + '" maxlength="40" value="' + E(e.nomPropose) + '">' +
        '<button class="btn btn-petit btn-vert" data-nv-ok="' + e.id + '">✔ Accepter</button>' +
        '<button class="btn btn-petit" data-nv-non="' + e.id + '" title="L\'équipe garde « ' + E(e.nom || ("Équipe " + e.num)) + ' »">✖ Refuser</button></div>';
    }).join("");
    z.innerHTML = h;
    $("noms-verifier").onchange = function () { db.set("config/nomsLibres", this.checked ? null : true); };
    if ($("noms-tout")) $("noms-tout").onclick = function () {
      var l = nomsEnAttente(), sus = l.filter(function (e) { return nomSuspect(e.nomPropose); });
      if (sus.length && !confirm(sus.length + " nom(s) contiennent un mot à vérifier (" + sus.map(function (e) { return "« " + e.nomPropose + " »"; }).join(", ") + "). Les accepter quand même ?")) return;
      var maj = {}; l.forEach(function (e) { maj["equipes/" + e.id + "/nom"] = e.nomPropose; maj["equipes/" + e.id + "/nomPropose"] = null; });
      cleNoms = ""; db.update("", maj);
    };
    Array.prototype.forEach.call(z.querySelectorAll("[data-nv-ok]"), function (bt) {
      bt.onclick = function () {
        var id = bt.getAttribute("data-nv-ok"), inp = z.querySelector('[data-nv="' + id + '"]'), e = etat.equipes[id] || {}, v = inp.value.replace(/\s+/g, " ").trim();
        if (!v) return alert("Le nom est vide.");
        var maj = {}; maj["equipes/" + id + "/nom"] = v.slice(0, 40); maj["equipes/" + id + "/nomPropose"] = null;
        if (v !== e.nomPropose) maj["equipes/" + id + "/nomFixe"] = true;   /* corrigé : l'équipe ne peut plus le changer */
        cleNoms = ""; db.update("", maj);
      };
    });
    Array.prototype.forEach.call(z.querySelectorAll("[data-nv-non]"), function (bt) {
      bt.onclick = function () { cleNoms = ""; db.set("equipes/" + bt.getAttribute("data-nv-non") + "/nomPropose", null); };
    });
  }

  function rendreEquipes() {
    rendreNoms();
    var eqs = OLY.listeEquipes(etat.equipes), cfg = etat.config || {}, el = cfg.elim || {};
    if (document.activeElement !== $("nb-equipes") && eqs.length) $("nb-equipes").value = eqs.length;
    if (document.activeElement !== $("ecoles")) {
      var txtE = cfg.ecoles != null ? cfg.ecoles : "ENCG Marrakech | ENCG | 6\nFEG El Kelâa des Sraghna | FEGK | 6\nFEG Marrakech | FEGM | 6\nHEEC Marrakech | HEEC | 6";
      if ($("ecoles").value !== txtE) $("ecoles").value = txtE;
    }
    if (document.activeElement !== $("nb-joueurs")) $("nb-joueurs").value = Number(cfg.joueurs) || 3;
    var cle = JSON.stringify([eqs.map(function (e) { return [e.id, e.num, e.nom, e.sigle, e.ecole, (etat.codes[e.id] || {}).code, e.membres]; }), selEq, el]);
    if (cle !== cleTableau) {
      cleTableau = cle;
      if (!eqs.length) { $("tableau-equipes").innerHTML = '<p class="note">Aucune équipe. Créez-les par école ou avec le nombre d\'équipes.</p>'; return; }
      $("tableau-equipes").innerHTML = '<table class="t"><tr><th></th><th></th><th>Équipe</th><th>Nom</th><th>Étudiants (dans l\'ordre de la finale)</th><th>Code</th><th>Ajust.</th><th>Total</th><th></th></tr>' +
        eqs.map(function (e) {
          return '<tr class="' + (el[e.id] ? "ligne-elim" : "") + '"><td><input type="checkbox" data-sel="' + e.id + '"' + (selEq[e.id] ? " checked" : "") + '></td>' +
            '<td><span class="pastille" id="p-' + e.id + '"></span></td><td><b>' + E(OLY.numEq(e)) + '</b>' + (el[e.id] ? ' <span class="note ko">éliminée</span>' : "") + '</td>' +
            '<td><input data-nom="' + e.id + '" value="' + E(e.nom || "") + '"></td>' +
            '<td><input data-membres="' + e.id + '" value="' + E(OLY.membres(e).join(" ; ")) + '" placeholder="Nom 1 ; Nom 2 ; Nom 3"></td>' +
            '<td><b>' + E((etat.codes[e.id] || {}).code || "—") + '</b></td>' +
            '<td style="width:58px"><input type="number" data-ajust="' + e.id + '" value="' + (Number(e.ajust) || 0) + '"></td>' +
            '<td><b id="t-' + e.id + '"></b></td>' +
            '<td><button class="btn btn-petit" title="Déconnecter et changer le code" data-kick="' + e.id + '">🔌</button></td></tr>';
        }).join("") + '</table><p class="note">Pastille verte = téléphone connecté. « Ajust. » = points ajoutés ou retirés à la main. 🔌 = déconnecter le téléphone et changer le code.</p>';
      Array.prototype.forEach.call(document.querySelectorAll("[data-nom]"), function (inp) {
        inp.onchange = function () { fixerNom(inp.getAttribute("data-nom"), inp.value); };
      });
      Array.prototype.forEach.call(document.querySelectorAll("[data-membres]"), function (inp) {
        inp.onchange = function () { var l = inp.value.split(/[;,]/).map(function (x) { return x.trim(); }).filter(Boolean); db.set("equipes/" + inp.getAttribute("data-membres") + "/membres", l.length ? l : null); };
      });
      Array.prototype.forEach.call(document.querySelectorAll("[data-ajust]"), function (inp) {
        inp.onchange = function () { db.set("equipes/" + inp.getAttribute("data-ajust") + "/ajust", Number(inp.value) || 0); };
      });
      Array.prototype.forEach.call(document.querySelectorAll("[data-sel]"), function (c) {
        c.onchange = function () { selEq[c.getAttribute("data-sel")] = c.checked; };
      });
      Array.prototype.forEach.call(document.querySelectorAll("[data-kick]"), function (b) {
        b.onclick = function () {
          var id = b.getAttribute("data-kick");
          if (confirm("Déconnecter " + OLY.numEq(etat.equipes[id]) + " et changer son code ?")) deconnecterEquipes([id]);
        };
      });
    }
    majDynamique();
  }

  function majDynamique() {
    var tot = OLY.totaux(etat.equipes, etat.resultats, etat.jeux);
    var eqL = OLY.listeEquipes(etat.equipes), nOn = eqL.filter(function (e) { return OLY.enLigne(e); }).length;
    $("cs-connectees").innerHTML = '<i class="' + (nOn === eqL.length && nOn ? "ok" : "") + '"></i>' + nOn + " / " + eqL.length + " connectées";
    OLY.listeEquipes(etat.equipes).forEach(function (e) {
      var p = $("p-" + e.id), t = $("t-" + e.id), a = document.querySelector('[data-ajust="' + e.id + '"]');
      if (p) p.className = "pastille" + (OLY.enLigne(e) ? " on" : "");
      if (t) t.textContent = tot[e.id] || 0;
      if (a && document.activeElement !== a) a.value = Number(e.ajust) || 0;
    });
  }
  setInterval(majDynamique, 2000);

  /* Cartes d'équipe (avec QR code de connexion) et étiquettes des boîtes à téléphones — 4 par page A4.
     Style « jeu » : fond noir, rose et vert, numéros d'équipe façon dossard ; pas de logo ni de nom d'équipe. */
  var POLICES_IMPR = '<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Anton&family=Inter:wght@400;600;800&family=Share+Tech+Mono&display=swap" rel="stylesheet">';
  function fenetreImpression(titre, corps, css, avecQR) {
    var w = window.open("", "impression" + Date.now());
    w.document.write('<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>' + E(titre) + '</title>' + POLICES_IMPR +
      (avecQR ? '<script src="' + E(absolu("js/lib/qrcode.js")) + '"><\/script>' : "") +
      '<style>@page{size:A4;margin:10mm}*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
      'body{font-family:Inter,Arial,sans-serif;margin:0;color:#fff;background:#fff}' +
      '.g{display:grid;grid-template-columns:1fr 1fr;grid-auto-rows:136mm;gap:5mm}' +
      '.mono{font-family:"Share Tech Mono","Courier New",monospace}.anton{font-family:Anton,Impact,"Arial Narrow",sans-serif;font-weight:400}' +
      '.formes{display:flex;gap:3mm;align-items:center;justify-content:center}.formes i{display:block}' +
      '.f-o{width:5mm;height:5mm;border:.6mm solid #ff2d7a;border-radius:50%}.f-c{width:5mm;height:5mm;border:.6mm solid #ff2d7a}' +
      '.f-t{width:0;height:0;border-left:3mm solid transparent;border-right:3mm solid transparent;border-bottom:5.2mm solid #ff2d7a}' +
      css + '</style></head><body>' + corps +
      '<script>function go(){' + (avecQR ? 'document.querySelectorAll("[data-qr]").forEach(function(el){var q=qrcode(0,"M");q.addData(el.getAttribute("data-qr"));q.make();el.innerHTML=q.createSvgTag({cellSize:4,margin:1});});' : "") +
      'var f=document.fonts&&document.fonts.ready?document.fonts.ready:Promise.resolve();var t=setTimeout(function(){window.print();},2500);' +
      'f.then(function(){clearTimeout(t);setTimeout(function(){window.print();},500);});}' +
      'if(document.readyState==="complete")go();else window.addEventListener("load",go);<\/script></body></html>');
    w.document.close();
  }
  function equipesAImprimer() { var ids = idsSelection(); return OLY.listeEquipes(etat.equipes).filter(function (e) { return !ids.length || selEq[e.id]; }); }
  function absolu(chemin) { try { return new URL(chemin, location.href).href; } catch (e) { return chemin; } }
  /* « HEEC001 » → { pre: "HEEC", num: "001" } */
  function dossard(e) {
    var s = String(OLY.numEq(e) || ""), m = /^(.*?)(\d+)$/.exec(s);
    return m ? { pre: m[1].trim(), num: m[2] } : { pre: "", num: s };
  }
  var FORMES = '<div class="formes"><i class="f-o"></i><i class="f-t"></i><i class="f-c"></i></div>';
  $("imprimer-cartes").onclick = function () {
    var url = location.href.split("#")[0].split("?")[0].replace(/console\.html$/i, "equipe.html"), titre = R().titre || "Olympiades de la Finance";
    var cartes = equipesAImprimer().map(function (e) {
      var code = (etat.codes[e.id] || {}).code || "", d = dossard(e);
      return '<div class="carte"><div class="haut mono"><span>' + E(titre.toUpperCase()) + '</span><span class="gris">CONFIDENTIEL</span></div>' +
        FORMES +
        '<div class="eq mono">ÉQUIPE</div><div class="dos">' + (d.pre ? '<span class="pre anton">' + E(d.pre) + '</span>' : "") + '<span class="num mono">' + E(d.num) + '</span></div>' +
        '<div class="qr" data-qr="' + E(url + "?e=" + encodeURIComponent(e.id) + "&c=" + encodeURIComponent(code)) + '"></div>' +
        '<div class="scan">Scannez avec <b>un seul</b> téléphone de l\'équipe</div>' +
        '<div class="code"><span class="mono gris">CODE</span><b class="mono">' + E(code) + '</b></div>' +
        '<div class="url mono">' + E(url) + '</div>' +
        '<div class="pied anton">NE MONTREZ CETTE CARTE À PERSONNE</div></div>';
    }).join("");
    fenetreImpression("Cartes des équipes", '<div class="g">' + cartes + '</div>',
      '.carte{position:relative;background:#0b0b0f;border:.9mm solid #ff2d7a;border-radius:3mm;padding:6mm 6mm 0;display:flex;flex-direction:column;align-items:center;gap:2.2mm;page-break-inside:avoid;overflow:hidden;' +
      'box-shadow:inset 0 0 0 1.6mm #0b0b0f,inset 0 0 0 1.9mm rgba(255,45,122,.45)}' +
      '.haut{width:100%;display:flex;justify-content:space-between;font-size:7.5pt;letter-spacing:.18em;color:#ff2d7a}.gris{color:#6b6b78}' +
      '.eq{font-size:8pt;letter-spacing:.4em;color:#9a9aa8;margin-top:1mm}' +
      '.dos{display:flex;align-items:baseline;gap:2.5mm;line-height:.9;margin-top:-1mm}.pre{font-size:22pt;color:#1fd1a5;letter-spacing:.04em}.num{font-size:50pt;color:#fff}' +
      '.qr{background:#fff;border-radius:2mm;padding:2mm;line-height:0}.qr svg{width:40mm;height:40mm;display:block}' +
      '.scan{font-size:9.5pt;color:#e9e9ef}.scan b{color:#ff2d7a}' +
      '.code{display:flex;align-items:center;gap:3mm;border:.4mm dashed #ff2d7a;border-radius:2mm;padding:1.2mm 4mm}.code span{font-size:7.5pt;letter-spacing:.3em}.code b{font-size:19pt;letter-spacing:.22em;color:#fff;font-weight:400}' +
      '.url{font-size:6.5pt;color:#6b6b78;word-break:break-all;text-align:center}' +
      '.pied{margin-top:auto;align-self:stretch;margin-left:-6mm;margin-right:-6mm;background:#ff2d7a;color:#0b0b0f;text-align:center;font-size:12pt;letter-spacing:.06em;padding:2.4mm 0}', true);
  };
  $("imprimer-etiquettes").onclick = function () {
    var etiq = equipesAImprimer().map(function (e) {
      var d = dossard(e);
      return '<div class="etq"><div class="haut mono"><span>DÉPÔT DES TÉLÉPHONES</span><span class="gris">CONFIDENTIEL</span></div>' +
        FORMES +
        '<div class="tenue">' + (d.pre ? '<div class="pre anton">' + E(d.pre) + '</div>' : "") + '<div class="patch mono">' + E(d.num) + '</div></div>' +
        '<div class="msg">Téléphones de l\'équipe<br><b>rendus à la fin du jeu</b></div>' +
        '<div class="pied anton">NE PAS OUVRIR AVANT LA FIN DE LA PARTIE</div></div>';
    }).join("");
    fenetreImpression("Étiquettes des boîtes", '<div class="g">' + etiq + '</div>',
      '.etq{background:#0b0b0f;border:.9mm solid #ff2d7a;border-radius:3mm;padding:6mm 6mm 0;display:flex;flex-direction:column;align-items:center;gap:4mm;page-break-inside:avoid;overflow:hidden}' +
      '.haut{width:100%;display:flex;justify-content:space-between;font-size:7.5pt;letter-spacing:.16em;color:#ff2d7a;white-space:nowrap}.gris{color:#6b6b78}' +
      '.tenue{width:100%;flex:1;background:#127c63;background:linear-gradient(180deg,#1fd1a5 0%,#13997a 100%);border-radius:2mm;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3mm;' +
      'box-shadow:inset 0 0 0 .8mm rgba(255,255,255,.18)}' +
      '.pre{font-size:30pt;color:#fff;letter-spacing:.08em;line-height:1}' +
      '.patch{background:#fff;color:#0b0b0f;font-size:72pt;line-height:1;padding:1mm 7mm 0;border-radius:1mm;box-shadow:0 1mm 0 rgba(0,0,0,.25)}' +
      '.msg{text-align:center;font-size:12pt;color:#c9c9d4;line-height:1.35}.msg b{color:#fff}' +
      '.pied{align-self:stretch;margin:0 -6mm;background:#ff2d7a;color:#0b0b0f;text-align:center;font-size:12pt;letter-spacing:.05em;padding:2.4mm 0}', false);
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
    if (!confirm("Tout remettre à zéro ?\n\nSont effacés : scores, jeux, réponses, jokers, éliminations (équipes éteintes), tableau du tournoi, repêchage, surveillance et cases du déroulé.\nSont conservés : équipes, codes, noms des étudiants, questions, mots, présentations et réglages.")) return;
    var maj = { partie: { phase: "lobby" }, resultats: null, reponses: null, repondu: null, jeux: null, actions: null, "prive/jouees": null, "prive/jeux": null,
      jokers: null, jokersUse: null, effets: null, annonces: null, "config/sauvees": null, "config/elim": null, "config/tournoi": null, surveillance: null,
      pontRep: null, carrRep: null, indicesRep: null, escalierSecu: null, insepRep: null, "prive/deroule/faits": null };
    Object.keys(etat.equipes).forEach(function (id) { maj["equipes/" + id + "/ajust"] = 0; });
    envoyes = {}; cleTournoi = ""; cleTableau = "";
    db.update("", maj).then(function () { alert("Remise à zéro effectuée. Rechargez aussi l'arène (Ctrl + F5)."); });
  };
  /* ============================================================ NAVIGATION (vues) */
  var vueCourante = "phase1";
  var VUES = { phase1: "v-jeux", phase2: "v-jeux", ecran: "v-ecran", equipes: "v-equipes", questions: "v-questions", jokers: "v-jokers", pres: "v-pres", reglages: "v-reglages" };
  if (document.getElementById("v-classe")) VUES.classe = "v-classe";
  if (document.getElementById("v-inscriptions")) VUES.inscriptions = "v-inscriptions";
  if (document.getElementById("v-satisfaction")) VUES.satisfaction = "v-satisfaction";
  function ouvrirVue(v) {
    if (!VUES[v]) return;
    vueCourante = v;
    try { localStorage.setItem("oly_vue_console", v); } catch (e) {}
    Array.prototype.forEach.call(document.querySelectorAll("#cs-nav [data-vue]"), function (b) { b.classList.toggle("actif", b.getAttribute("data-vue") === v); });
    Object.keys(VUES).forEach(function (k) { $(VUES[k]).classList.toggle("cache", VUES[k] !== VUES[v]); });
    if (v === "questions" && !questionsAJour) rendreQuestions();
    if (v === "phase1" || v === "phase2") { var avant = jeuOuvert; rendrePuces(); if (avant !== jeuOuvert && typeof rendreJeu === "function") rendreJeu(); }
    window.scrollTo(0, 0);
  }
  Array.prototype.forEach.call(document.querySelectorAll("#cs-nav [data-vue]"), function (b) { b.onclick = function () { ouvrirVue(b.getAttribute("data-vue")); }; });
  OLY.ouvrirVueConsole = ouvrirVue;

  /* ============================================================ LES JEUX */
  var JEUX = OLY.JEUX, ORDRE = OLY.ORDRE_JEUX;
  var jeuOuvert = "libre", envoyes = {}, cleChamps = "", cleParticipants = "";

  function SJ(id) { return (etat.jeux && etat.jeux[id]) || null; }
  function jeuActif() {
    for (var i = 0; i < ORDRE.length; i++) { var s = SJ(ORDRE[i]); if (s && (s.etat === "en_cours" || s.etat === "prepare")) return ORDRE[i]; }
    return null;
  }
  /* réglages : valeurs par défaut < brouillon enregistré dans la console < réglages du jeu préparé */
  function cfgJ(id) {
    var S = SJ(id), br = (((etat.config || {}).brouillons || {})[id]) || {};
    if (S && S.config) return OLY.cfgJeu(id, S);
    return Object.assign({}, OLY.cfgJeu(id, null), br);
  }
  function priveJ(id) { return Object.assign({}, JEUX[id].PRIVE || {}, (etat.priveJeux || {})[id] || {}); }

  /* ---------- jeux de chaque phase (choisis par l'animatrice) ---------- */
  var PHASES_DEFAUT = { p1: ["soleil", "battle", "billes", "carrousel"], p2: ["corde", "indices", "escalier", "pont", "face"] };
  function jeuxPhase(ph) {
    var c = ((etat.config || {}).phasesJeux || {})["p" + ph];
    var l = c ? (Array.isArray(c) ? c : Object.values(c)) : PHASES_DEFAUT["p" + ph];
    /* Mode Classe : Les Inséparables apparaît dans les jeux à points (tant que la liste n'a pas été modifiée depuis) */
    if (OLY.CLASSE && ph === 1 && l.indexOf("inseparables") < 0 && !(etat.config || {}).insepVu) l = l.concat(["inseparables"]);
    return ORDRE.filter(function (id) { return l.indexOf(id) >= 0; });
  }
  function phaseVue() { return vueCourante === "phase2" ? 2 : 1; }
  var clePuces = "";
  function rendrePuces() {
    var ph = phaseVue(), l = jeuxPhase(ph), bar = $("onglets-jeux"), actif = jeuActif();
    if (l.indexOf(jeuOuvert) < 0) {
      jeuOuvert = (actif && l.indexOf(actif) >= 0) ? actif : (l[0] || jeuOuvert);
      cleChamps = ""; cleParticipants = "";
    }
    $("phase-titre").textContent = OLY.CLASSE ? (ph === 1 ? "Jeux à points" : "Duels & finale") : (ph === 1 ? "Phase 1 — les jeux à points" : "Phase 2 — le tournoi");
    $("phase-sous").textContent = OLY.CLASSE ? (ph === 1 ? "chaque jeu compte dans la note de la séance (onglet 🎓 Classe)" : "duels, indices, pont de verre, finale au buzzer") : (ph === 1 ? "24 équipes · classement général" : "duels à élimination directe, repêchage et finale à 3");
    $("bloc-fin-p1").classList.toggle("cache", ph !== 1);
    $("bloc-tournoi").classList.toggle("cache", ph !== 2);
    var cle = ph + "|" + l.join(",") + "|" + jeuOuvert + "|" + l.map(function (id) { var S = SJ(id); return S ? S.etat : ""; }).join(",");
    if (cle !== clePuces) {
      clePuces = cle;
      bar.innerHTML = l.map(function (id) {
        var S = SJ(id), st = !S ? "" : S.etat === "termine" ? "fait" : (S.etat === "en_cours" || S.etat === "prepare") ? "encours" : "";
        return '<button class="cs-puce ' + st + (id === jeuOuvert ? " actif" : "") + '" data-jeu="' + id + '"><span class="cs-puce-n">' + E(OLY.titreJeu(id)) + '</span>' + E(JEUX[id].nom) +
          (st === "fait" ? ' <i>✓</i>' : st === "encours" ? ' <i class="cs-live">●</i>' : "") + '</button>';
      }).join("") || '<span class="note">Aucun jeu dans cette phase : cliquez sur « Jeux de la phase ».</span>';
      Array.prototype.forEach.call(bar.querySelectorAll("[data-jeu]"), function (b) {
        b.onclick = function () {
          jeuOuvert = b.getAttribute("data-jeu");
          $("o-quiz").classList.toggle("cache", jeuOuvert !== "quiz");
          $("o-jeu").classList.toggle("cache", jeuOuvert === "quiz");
          cleChamps = ""; cleParticipants = ""; clePuces = "";
          rendrePuces(); rendreJeu();
        };
      });
    }
    var ch = $("choix-jeux");
    if (!ch.classList.contains("cache")) {
      ch.innerHTML = '<p class="note">Jeux affichés dans la phase ' + ph + ' :</p>' + ORDRE.map(function (id) {
        return '<label class="cs-coche"><input type="checkbox" data-phjeu="' + id + '"' + (l.indexOf(id) >= 0 ? " checked" : "") + '> ' + E(OLY.titreJeu(id)) + ' · ' + E(JEUX[id].nom) + '</label>';
      }).join("");
      Array.prototype.forEach.call(ch.querySelectorAll("[data-phjeu]"), function (c) {
        c.onchange = function () {
          var nl = Array.prototype.filter.call(ch.querySelectorAll("[data-phjeu]"), function (x) { return x.checked; }).map(function (x) { return x.getAttribute("data-phjeu"); });
          db.set("config/phasesJeux/p" + ph, nl); if (OLY.CLASSE) db.set("config/insepVu", true);
        };
      });
    }
  }
  $("choisir-jeux").onclick = function () { $("choix-jeux").classList.toggle("cache"); clePuces = ""; rendrePuces(); };

  /* ---------- réglages ---------- */
  function modules(id) {
    var m = [];
    OLY.listeQuestions(id && JEUX[id] && JEUX[id].banque === "mots" ? etat.mots : etat.questions).forEach(function (q) { if (q.module && m.indexOf(q.module) < 0) m.push(q.module); });
    return m;
  }
  function rendreChamps(id, verrou) {
    var J = JEUX[id], c = cfgJ(id), pv = priveJ(id), mods = modules(id);
    var cle = id + "|" + verrou + "|" + mods.join(",") + "|" + JSON.stringify(SJ(id) && SJ(id).config) + JSON.stringify(pv);
    if (cle === cleChamps) return;
    cleChamps = cle;
    var cases = [], groupes = { temps: "", regles: "", questions: "", son: "" };
    var TEMPS = ["dureeQ", "pause", "tempsMaxMin", "dureeMise", "dureeChoix", "dureeMancheMin", "tour", "dureeIndice", "lecture", "dureeBuzz", "dureeReponse", "penalite", "dureeMembre", "dureeCible", "prolongation"];
    var QUEST = ["module", "ordre", "nbQuestions", "nbMots", "maxQuestions", "nbN1", "nbN2", "nbN3"];
    J.champs.forEach(function (ch) {
      var v = ch.prive ? pv[ch.id] : c[ch.id], dis = verrou ? " disabled" : "", attr = ' data-champ="' + ch.id + '"' + (ch.prive ? ' data-prive="1"' : "") + dis;
      if (ch.type === "case") { cases.push('<label class="cs-coche"><input type="checkbox"' + attr + (v ? " checked" : "") + '> ' + E(ch.label) + '</label>'); return; }
      var h = '<label class="champ' + (ch.prive ? " secret" : "") + '">' + E(ch.label);
      if (ch.type === "nombre") h += '<input type="number"' + attr + ' value="' + E(v) + '">';
      else if (ch.type === "liste") h += '<input' + attr + ' value="' + E((v || []).join ? v.join(", ") : v) + '">';
      else if (ch.type === "choix") h += '<select' + attr + '>' + ch.options.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === v ? " selected" : "") + '>' + E(o[1]) + '</option>'; }).join("") + '</select>';
      else if (ch.type === "module") h += '<select' + attr + '><option value="">Tous les modules</option>' + mods.map(function (m) { return '<option' + (m === v ? " selected" : "") + '>' + E(m) + '</option>'; }).join("") + '</select>';
      h += '</label>';
      groupes[ch.id === "musique" ? "son" : TEMPS.indexOf(ch.id) >= 0 ? "temps" : QUEST.indexOf(ch.id) >= 0 ? "questions" : "regles"] += h;
    });
    var h2 = (groupes.temps ? '<div class="cs-groupe"><h4>⏱ Temps</h4><div class="grille-champs">' + groupes.temps + '</div></div>' : "") +
      (groupes.regles ? '<div class="cs-groupe"><h4>🎯 Règles et points</h4><div class="grille-champs">' + groupes.regles + '</div></div>' : "") +
      (groupes.questions ? '<div class="cs-groupe"><h4>📚 Questions</h4><div class="grille-champs">' + groupes.questions + '</div>' + blocFichierJeu(id, verrou) + '</div>' : "") +
      (groupes.son ? '<div class="cs-groupe"><h4>🎵 Son pendant le chrono des questions</h4><div class="grille-champs">' + groupes.son + '</div>' + blocSonJeu(id) + '</div>' : "") +
      (cases.length ? '<div class="cs-groupe"><h4>✔ Options</h4><div class="cs-cases">' + cases.join("") + '</div></div>' : "") +
      (verrou ? '<p class="note">🔒 Réglages verrouillés pendant le jeu. Pour les changer : « Annuler la préparation » ou « Rejouer ce jeu ».</p>' : "");
    $("jeu-reglages").innerHTML = h2;
    brancherFichierJeu(id); brancherSonJeu(id);
    Array.prototype.forEach.call($("jeu-reglages").querySelectorAll("[data-champ]"), function (el) {
      el.addEventListener("change", function () {
        var ch = J.champs.filter(function (x) { return x.id === el.getAttribute("data-champ"); })[0];
        if (ch && ch.distanceAuto && J.distanceAuto) { var d = $("jeu-reglages").querySelector('[data-champ="distance"]'); if (d) d.value = J.distanceAuto(Number(el.value) || 1); }
        if (ch && ch.participants) cleParticipants = "";
        infoJeu(id); rendreParticipants(id, false);
        if (!ch || !ch.prive) {   /* brouillon : les réglages restent en mémoire même si vous changez de jeu */
          var cf = lireChamps(id).cfg, br = {};
          J.champs.forEach(function (x) { if (!x.prive && cf[x.id] !== undefined) br[x.id] = cf[x.id]; });
          cleChamps = id + "|" + verrou + "|" + mods.join(",") + "|" + JSON.stringify(SJ(id) && SJ(id).config) + JSON.stringify(pv);
          db.set("config/brouillons/" + id, br);
        }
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
  /* Fichier de questions propre à un jeu : ses questions lui sont réservées (colonne « jeu » imposée) */
  var msgFichierJeu = { id: "", html: "" };
  function msgJeu(id) { return msgFichierJeu.id === id ? msgFichierJeu.html : ""; }
  /* ---------- son du chrono importé pour ce jeu (gardé dans ce navigateur) ---------- */
  function infoSonJeu(id) {
    var m = OLY.sonsLocaux && OLY.sonsLocaux.meta(id);
    return m ? '✅ Son importé : <b>' + E(m.fichier) + '</b> (' + (m.taille >= 1048576 ? (Math.round(m.taille / 104857.6) / 10).toString().replace(".", ",") + ' Mo)' : Math.max(1, Math.round(m.taille / 1024)) + ' Ko)') : "Aucun son importé pour ce jeu.";
  }
  function blocSonJeu(id) {
    return '<div class="cs-son-jeu"><div class="note" id="sj-info">' + infoSonJeu(id) + '</div><div class="rangee">' +
      '<label class="btn btn-petit">🎵 Importer un son pour ce jeu<input type="file" id="sj-fichier" accept="audio/*,.mp3,.m4a,.wav,.ogg" hidden></label>' +
      '<button class="btn btn-petit" id="sj-ecouter">▶ Écouter 10 s</button><button class="btn btn-petit" id="sj-stop">⏹</button>' +
      '<button class="btn btn-petit btn-danger" id="sj-suppr">🗑 Retirer le son importé</button></div>' +
      '<p class="note">Le son importé est gardé dans ce navigateur : ouvrez l\'arène sur le même ordinateur que la console. « Écouter » suit le choix de la liste ci-dessus.</p></div>';
  }
  function brancherSonJeu(id) {
    var f = $("sj-fichier"); if (!f || !OLY.sonsLocaux) return;
    var maj = function () { var z = $("sj-info"); if (z) z.innerHTML = infoSonJeu(id); };
    f.onchange = function (ev) {
      var fi = ev.target.files[0]; ev.target.value = ""; if (!fi) return;
      $("sj-info").textContent = "Import en cours…";
      OLY.sonsLocaux.enregistrer(id, fi).then(function () {
        maj();
        var s = $("jeu-reglages").querySelector('[data-champ="musique"]');
        if (s && (s.value === "aucune" || s.value === "dossier" || s.value === "melodie")) { s.value = "importe"; s.dispatchEvent(new Event("change")); }
      }).catch(function (e) { $("sj-info").innerHTML = '<span class="erreurs">' + E(e.message) + '</span>'; });
    };
    $("sj-ecouter").onclick = function () {
      var s = $("jeu-reglages").querySelector('[data-champ="musique"]'), mode = s ? s.value : "auto";
      if (mode === "aucune") { alert("Ce jeu est réglé sur « Aucune » : choisissez un son dans la liste."); return; }
      if (mode === "importe" && !OLY.sonsLocaux.url(id)) { alert("Aucun son importé pour ce jeu."); return; }
      if (OLY.son) OLY.son.essai(id, mode);
    };
    $("sj-stop").onclick = function () { if (OLY.son) OLY.son.arreterEssai(); };
    $("sj-suppr").onclick = function () { if (OLY.sonsLocaux.meta(id) && confirm("Retirer le son importé pour ce jeu ?")) OLY.sonsLocaux.supprimer(id).then(maj); };
    if (!brancherSonJeu.ecoute) { brancherSonJeu.ecoute = true; OLY.sonsLocaux.surChangement(function () { var z = $("sj-info"); if (z && jeuOuvert) z.innerHTML = infoSonJeu(jeuOuvert); }); }
  }
  function blocFichierJeu(id, verrou) {
    var J = JEUX[id];
    if (J.banque === "mots") {
      var nm = Object.keys(etat.mots || {}).length;
      return '<div class="cs-fichier-jeu"><b>📄 Fichier des mots de ce jeu</b> <span class="note">' + nm + ' mot' + (nm > 1 ? "s" : "") + ' dans la banque</span>' +
        (verrou ? "" : '<label class="btn btn-petit">Importer (Excel ou CSV)<input type="file" id="jq-fichier" accept=".csv,.xlsx" hidden></label>') + '<div class="note" id="jq-msg">' + msgJeu(id) + '</div></div>';
    }
    var tout = OLY.listeQuestions(etat.questions), propres = tout.filter(function (q) { return q.jeu === id; }).length, communes = tout.filter(function (q) { return !q.jeu; }).length;
    var nv = [1, 2, 3].map(function (n) { return tout.filter(function (q) { return (!q.jeu || q.jeu === id) && (Number(q.niveau) || 1) === n; }).length; });
    return '<div class="cs-fichier-jeu"><b>📄 Fichier de questions propre à ce jeu</b> <span class="note">' + propres + ' question' + (propres > 1 ? "s" : "") + ' réservée' + (propres > 1 ? "s" : "") + ' à ce jeu · ' + communes + ' dans la banque commune · disponibles par niveau : ' + nv[0] + ' faciles, ' + nv[1] + ' moyennes, ' + nv[2] + ' difficiles</span>' +
      (verrou ? "" : '<label class="btn btn-petit">Importer un fichier pour ce jeu (Excel ou CSV)<input type="file" id="jq-fichier" accept=".csv,.xlsx" hidden></label>') + '<div class="note" id="jq-msg">' + msgJeu(id) + '</div></div>';
  }
  function brancherFichierJeu(id) {
    var inp = $("jq-fichier"); if (!inp) return;
    inp.onchange = function (ev) {
      var f = ev.target.files[0], msg = $("jq-msg"); if (!f) return;
      var mots = JEUX[id].banque === "mots";
      lireFichierTableau(f, mots ? ["mots", "mot"] : ["questions", "question"], function (texte, err) {
        ev.target.value = "";
        if (err) { msg.innerHTML = '<span class="erreurs">' + E(err) + '</span>'; return; }
        if (mots) {
          var rm = OLY.motsDepuisCSV(texte), nm = Object.keys(rm.mots).length;
          if (!nm) { msg.innerHTML = '<span class="erreurs">' + E(rm.erreurs.join(" ") || "Aucun mot dans ce fichier.") + '</span>'; return; }
          if (Object.keys(etat.mots || {}).length && !confirm("Remplacer les mots actuels par les " + nm + " mots du fichier ?")) return;
          return db.set("prive/mots", rm.mots).then(function () { msgFichierJeu = { id: id, html: '<span class="ok">✅ ' + nm + ' mots importés.</span>' }; cleChamps = ""; rendreJeu(); });
        }
        var r = OLY.questionsDepuisCSV(texte, R().dureeParDefaut), qs = {}, n = 0, pre = id.toUpperCase() + "-";
        Object.keys(r.questions).forEach(function (k) {
          var q = Object.assign({}, r.questions[k]), nid = k.indexOf(pre) === 0 ? k : pre + k;
          q.id = nid; q.jeu = id; qs[nid] = q; n++;
        });
        if (!n) { msg.innerHTML = '<span class="erreurs">' + E(r.erreurs.join(" ") || "Aucune question remplie dans ce fichier.") + '</span>'; return; }
        var anciennes = OLY.listeQuestions(etat.questions).filter(function (q) { return q.jeu === id; }), maj = {};
        var remplacer = anciennes.length && confirm(n + " questions pour « " + JEUX[id].nom + " ».\n\nOK : REMPLACER les " + anciennes.length + " questions déjà réservées à ce jeu.\nAnnuler : les AJOUTER.");
        if (remplacer) anciennes.forEach(function (q) { maj["prive/questions/" + q.id] = null; });
        Object.keys(qs).forEach(function (k) { maj["prive/questions/" + k] = qs[k]; });
        db.update("", maj).then(function () {
          msgFichierJeu = { id: id, html: '<span class="ok">✅ ' + n + ' questions ' + (remplacer ? "importées (anciennes remplacées)" : "ajoutées") + ' pour ce jeu.</span>' + (r.erreurs.length ? '<div class="erreurs">' + E(r.erreurs.join("\n")) + '</div>' : "") };
          cleChamps = ""; rendreJeu();
        });
      });
    };
  }
  function questionsPour(id, c) {
    var l = OLY.listeQuestions(JEUX[id] && JEUX[id].banque === "mots" ? etat.mots : etat.questions).filter(function (q) {
      return (!q.jeu || q.jeu === id) && (!c.module || q.module === c.module) && (!c.exclureJouees || !etat.jouees[q.id]) && (id !== "pont" || c.types !== "vf" || q.type === "vf");
    });
    if (c.ordre === "hasard") for (var i = l.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = l[i]; l[i] = l[j]; l[j] = t; }
    if (c.croissante) l = l.map(function (q, i) { return { q: q, i: i }; }).sort(function (a, b) { return ((Number(a.q.niveau) || 1) - (Number(b.q.niveau) || 1)) || (a.i - b.i); }).map(function (x) { return x.q; });
    /* répartition par niveau : les faciles d'abord, puis les moyennes, puis les difficiles */
    var nN = [Number(c.nbN1) || 0, Number(c.nbN2) || 0, Number(c.nbN3) || 0];
    if (JEUX[id] && JEUX[id].banque !== "mots" && nN[0] + nN[1] + nN[2] > 0) {
      var res = [];
      [1, 2, 3].forEach(function (n, k) { res = res.concat(l.filter(function (q) { return (Number(q.niveau) || 1) === n; }).slice(0, nN[k])); });
      res.niveaux = true;
      return res;
    }
    return l;
  }
  /* nombre de questions qu'on peut poser pendant le temps maximum */
  function estimNbQ(id, c) {
    var cyc = (Number(c.dureeQ) || 20) + (Number(c.pause) || 0) + 3 + (id === "billes" ? (Number(c.dureeMise) || 15) + 2 : 0);
    return Math.max(1, Math.floor((Number(c.tempsMaxMin) || 0) * 60 / cyc));
  }
  /* Durée estimée de chaque jeu, calculée à partir de ses réglages */
  function estimerDuree(id, c, dispo) {
    var n = Object.keys(etat.equipes || {}).length || 24, cyc = (Number(c.dureeQ) || 20) + (Number(c.pause) || 0) + 3, m = 0, plafond = Number(c.tempsMaxMin) || 0, det = "";
    function q(nb) { return Math.min(Number(nb) || 0, dispo || Number(nb) || 0); }
    if (id === "billes") cyc += (Number(c.dureeMise) || 15) + 2;
    if (OLY.jusquAuTemps(id, c)) {
      m = plafond; det = "questions jusqu'à la fin du temps (environ " + estimNbQ(id, c) + ")";
    } else if (["libre", "soleil", "battle", "billes", "biscuits", "cartes"].indexOf(id) >= 0) {
      m = q(c.nbQuestions) * cyc / 60 + (id === "biscuits" ? (Number(c.dureeChoix) || 20) / 60 : 0) + 0.5;
      det = cyc + " s par question";
      if (id === "battle") { m = Math.min(m, (6 + 2 * (Number(c.maxErreurs) || 2)) * cyc / 60 + 0.5); det += " · s'arrête dès qu'il ne reste qu'une équipe"; }
    } else if (id === "carrousel") {
      m = (Number(c.manches) || 1) * ((Number(c.tour) || 4) + (Number(c.dureeMancheMin) || 5) * 60 * 0.85 + 10) / 60;
      det = (Number(c.manches) || 1) + " manches de " + (Number(c.dureeMancheMin) || 5) + " min au plus";
    } else if (id === "corde") {
      var nq = Math.min(Number(c.maxQuestions) || 15, plafond ? Math.floor(plafond * 60 / cyc) : 99);
      m = nq * cyc / 60 + 0.5; det = cyc + " s par question · prolongation possible : " + Math.round((Number(c.prolongation) || 10) * cyc / 60) + " min";
    } else if (id === "indices") {
      m = Math.min(Number(c.nbMots) || 6, dispo || 99) * ((Number(c.dureeIndice) || 60) * Math.min(Number(c.nbIndices) || 5, 5) * 0.6 + (Number(c.pause) || 7) + 3) / 60;
      det = (Number(c.nbMots) || 6) + " mots";
    } else if (id === "escalier") {
      m = (Number(c.marches) || 8) * 2.2 * cyc / 60; det = "≈ " + Math.round((Number(c.marches) || 8) * 2.2) + " questions";
    } else if (id === "pont") { m = plafond || 15; det = "chaque équipe joue à son rythme"; }
    else if (id === "inseparables") { m = plafond || 15; det = "questions au même chrono pour tous, révélation, puis question suivante, jusqu'à la fin du temps"; }
    else if (id === "face") {
      m = (Number(c.manches) || 3) * ((Number(c.qParManche) || 5) * (3 + (Number(c.lecture) || 3) + (Number(c.dureeBuzz) || 12) * 0.5 + (Number(c.dureeReponse) || 12) * 0.5 + (Number(c.pause) || 5) + 2) + 20) / 60;
      det = (Number(c.manches) || 3) + " manches de " + (Number(c.qParManche) || 5) + " questions";
    } else if (id === "sablier") { m = Math.round((Number(c.nbParticipants) || 2) * (Number(c.membres) || 3) * ((Number(c.dureeMembre) || 30) + 15) / 60); }
    if (plafond && id !== "pont") m = Math.min(m, plafond + 0.5);
    return { min: Math.max(1, Math.round(m)), plafond: plafond, det: det };
  }
  function infoJeu(id) {
    var J = JEUX[id], c = lireChamps(id).cfg, dispo = questionsPour(id, c).length;
    var est = estimerDuree(id, c, dispo);
    $("jeu-duree").textContent = "· ⏱ durée estimée ≈ " + est.min + " min";
    var tete = '<div class="cs-duree">⏱ Durée estimée : <b>≈ ' + est.min + ' min</b>' + (est.plafond ? ' <span class="note">(temps maximum réglé : ' + est.plafond + ' min)</span>' : "") + (est.det ? '<br><span class="note">' + E(est.det) + '</span>' : "") + '</div>';
    var ancien = $("jeu-info");
    infoJeuDetail(id, J, c, dispo);
    ancien.innerHTML = tete + ancien.innerHTML;
  }
  function infoJeuDetail(id, J, c, dispo) {
    if (id === "indices") {
      var nIq = Number(c.nbParticipants) || 2, mIq = Math.round(Math.min(c.nbMots, dispo) * (c.dureeIndice * Math.min(c.nbIndices, 5) * 0.6 + c.pause + 3) / 60);
      $("jeu-info").innerHTML = "Mots disponibles : <b>" + dispo + "</b>" + (dispo ? "" : ' · <span class="ko">importez la banque de mots (colonne de gauche)</span>') +
        " · " + Math.floor(nIq / 2) + " duel(s) joués en même temps" +
        (dispo < c.nbMots ? ' · <span class="ko">pas assez de mots</span>' : "");
      return;
    }
    if (id === "sablier" || id === "face") {
      var nEq = Number(c.nbParticipants) || 2, m;
      if (id === "sablier") m = Math.round(nEq * c.membres * (c.dureeMembre + 15) / 60);
      else m = Math.round((nEq - 1) * (c.mode === "points" ? 2 * c.cible - 1 : c.cible) * (c.lecture + 5 + c.dureeReponse + c.pause + 2) / 60) + nEq;
      $("jeu-info").innerHTML = "Questions disponibles : <b>" + dispo + "</b>" +
        (id === "sablier" ? "<br>Aucune question n'est jamais reposée : prévoyez environ " + Math.round(nEq * c.membres * c.dureeMembre / 8) + " questions." : "");
      return;
    }
    var parQ = c.dureeQ + c.pause + 3 + (id === "billes" ? c.dureeMise + 2 : 0);
    var h = "Questions disponibles : <b>" + dispo + "</b> · environ <b>" + parQ + " s</b> par question";
    if (OLY.jusquAuTemps(id, c)) {
      var nbT = estimNbQ(id, c), dispoT = questionsPour(id, Object.assign({}, c, { nbN1: 0, nbN2: 0, nbN3: 0 })).length;
      var besoinT = nbT * (OLY.CLASSE && c.qIndiv && OLY.JEUX_INDIV && OLY.JEUX_INDIV.indexOf(id) >= 0 ? Math.max(1, Object.keys(etat.equipes || {}).length) : 1);
      h += '<br>⏱ Questions posées <b>jusqu\'à la fin des ' + c.tempsMaxMin + ' min</b> : environ <b>' + nbT + ' questions</b>' +
        (OLY.CLASSE && c.qIndiv && OLY.JEUX_INDIV && OLY.JEUX_INDIV.indexOf(id) >= 0 ? " par joueur" : "") +
        (id === "soleil" ? ' · distance conseillée : <b>' + Math.max(4, Math.round(nbT * 1.5)) + ' pas</b>' : "") +
        (dispoT < besoinT ? ' · <span class="ko">pas assez de questions pour tout le temps (' + dispoT + ' disponibles pour environ ' + besoinT + ' nécessaires)</span>' : "");
    } else if (J.phase === 1) {
      var estim = Math.round(Math.min(c.nbQuestions, dispo) * parQ / 60);
      if (estim > c.tempsMaxMin) h += ' · <span class="ko">le temps maximum arrêtera le jeu avant la dernière question</span>';
      if (dispo < c.nbQuestions) h += ' · <span class="ko">pas assez de questions</span>';
    }
    if (id === "carrousel") {
      var tRepC = Math.min(25, 0.6 * (Number(c.dureeQ) || 20)) + 0.4 * (Number(c.penalite) || 0) + 1;
      var parEqC = Math.ceil((Number(c.manches) || 1) * (Number(c.dureeMancheMin) || 5) * 60 / tRepC), nEqC = Math.max(1, Object.keys(etat.equipes || {}).length);
      h += '<br>🎠 Une équipe répond au plus à environ <b>' + parEqC + ' questions</b> sur l\'ensemble des manches. ' + (c.ordreParEquipe ?
        'Mêmes questions pour toutes les équipes, chacune dans son ordre, jamais la même au même moment : une réserve d\'environ <b>' + (parEqC + 2 * nEqC) + '</b> questions suffit (' + parEqC + ' + 2 × ' + nEqC + ' équipes).' :
        'Questions différentes pour chaque équipe : prévoyez une réserve d\'environ <b>' + parEqC * nEqC + '</b> questions (' + parEqC + ' × ' + nEqC + ' équipes).');
    }
    if (id === "biscuits") h += '<br>Les réglages marqués d\'un cadenas sont secrets : ils ne sont jamais envoyés aux téléphones.';
    $("jeu-info").innerHTML = h;
  }

  /* ---------- participants (phase 2) ---------- */
  function participantsDefaut(id, n) {
    var cl = OLY.classement(etat.equipes, etat.resultats, etat.jeux).map(function (e) { return e.id; });
    var pt = participantsTournoi(id);
    if (pt) return { ordre: cl, choisis: cl.filter(function (e) { return pt.indexOf(e) >= 0; }) };
    var choisis = cl.slice(0, n), sv = (etat.config || {}).sauvees || {};
    if (JEUX[id].phase === 2) Object.keys(sv).forEach(function (e) { if (sv[e] && choisis.indexOf(e) < 0 && cl.indexOf(e) >= 0) choisis.push(e); });
    return { ordre: cl, choisis: choisis };
  }
  function rendreParticipants(id, verrou) {
    var J = JEUX[id], zone = $("jeu-participants");
    if (!J.avecParticipants) { zone.innerHTML = ""; return; }
    var S = SJ(id);
    if (verrou && S) {
      zone.innerHTML = '<p class="note">Équipes en jeu : ' + Object.keys(S.equipes || {}).map(function (e) { return OLY.numEq((etat.equipes[e] || {})); }).join(", ") + '</p>';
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
          (i + 1) + '. ' + OLY.numEq(e) + ' ' + E(e.nom || "") + '</label>';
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
    if (J.phase === 2) { try { syncTournoi(); } catch (e) {} }
    if (autre && autre !== id) { alert("Le jeu « " + JEUX[autre].nom + " » est en cours. Terminez-le d'abord."); return; }
    if (!Object.keys(etat.equipes).length) {
      if (OLY.CLASSE && OLY.classeValider) { OLY.classeValider(function () { cleParticipants = ""; try { rendreParticipants(id, false); } catch (e) {} preparerJeu(id); }); return; }
      alert("Créez d'abord les équipes."); return;
    }
    if (S && S.etat === "termine" && !confirm("Préparer une nouvelle manche efface les résultats actuels de « " + J.nom + " ». Continuer ?")) return;
    var lu = lireChamps(id), c = lu.cfg, l = questionsPour(id, c);
    if (!l.length) { alert(J.banque === "mots" ? "Aucun mot disponible : importez la banque de mots (colonne de gauche, « Banque de mots — jeu des Indices »)." : "Aucune question disponible avec ces critères."); return; }
    var parTemps = OLY.jusquAuTemps(id, c);
    /* phase 2 : la répartition par niveau fixe l'ORDRE (faciles, moyennes, difficiles), pas le nombre de questions.
       Sans cela, une petite répartition (ex. 5 faciles) vidait la file : la finale s'arrêtait après la 1re manche. */
    if ((parTemps || J.phase === 2) && l.niveaux) {   /* la répartition d'abord (progression), puis toutes les autres questions disponibles */
      var dejaL = {}; l.forEach(function (q) { dejaL[q.id] = 1; });
      var resteL = questionsPour(id, Object.assign({}, c, { nbN1: 0, nbN2: 0, nbN3: 0 })).filter(function (q) { return !dejaL[q.id]; });
      l = l.concat(resteL); l.niveaux = true;
    }
    var n = parTemps || J.fileComplete ? l.length : l.niveaux ? l.length : J.phase === 1 ? c.nbQuestions : Math.min(l.length, J.perso ? 400 : 100);
    if (id === "face") {
      var besoin = (Number(c.manches) || 3) * (Number(c.qParManche) || 5);
      if (Math.min(n, l.length) < besoin + 2 && !confirm("Finale : " + Math.min(n, l.length) + " question(s) disponible(s) pour " + (Number(c.manches) || 3) + " manches de " + (Number(c.qParManche) || 5) + " questions (" + besoin + " nécessaires, plus quelques-unes pour une mort subite).\nLa finale s'arrêtera dès qu'il n'y aura plus de questions. Continuer quand même ?")) return;
    }
    if (l.niveaux && !parTemps && J.phase !== 2) {
      var dem = (Number(c.nbN1) || 0) + (Number(c.nbN2) || 0) + (Number(c.nbN3) || 0);
      if (l.length < dem && !confirm("Répartition demandée : " + dem + " questions, mais seulement " + l.length + " disponibles aux niveaux voulus. Continuer avec " + l.length + " questions ?")) return;
    }
    if (J.phase === 1 && !J.fileComplete && !l.niveaux && !parTemps && l.length < n) {
      if (!confirm("Seulement " + l.length + " questions disponibles. Jouer avec " + l.length + " questions ?")) return;
      n = l.length;
    }
    c.nbQuestions = n;
    var eids = J.avecParticipants ? participantsChoisis() : OLY.listeEquipes(etat.equipes).map(function (e) { return e.id; });
    if (eids.length < 2) { alert("Il faut au moins 2 équipes en jeu."); return; }
    if (J.duels) eids = ordreDuels(eids);
    var maj = {};
    maj["jeux/" + id] = Object.assign({ config: c, etat: "prepare", file: l.slice(0, n).map(function (q) { return q.id; }), index: 0, auto: true }, J.init(eids, c));
    if (J.PRIVE) maj["prive/jeux/" + id] = lu.prive;
    else maj["prive/jeux/" + id] = null;
    if (J.phase === 1 && OLY.JEUX_INDIV && OLY.JEUX_INDIV.indexOf(id) >= 0 && OLY.CLASSE && c.qIndiv) {
      var dispoI = OLY.listeQuestions(etat.questions).filter(function (q) { return (!q.jeu || q.jeu === id) && (!c.module || q.module === c.module) && (!c.exclureJouees || !etat.jouees[q.id]); }).length;
      var besoinI = eids.length * (parTemps ? estimNbQ(id, c) : n);
      if (dispoI < besoinI && !confirm("Questions individuelles : " + eids.length + " joueurs × " + n + " questions = " + besoinI + " questions nécessaires au maximum, mais " + dispoI + " disponibles.\nQuand il n'y en a plus assez, les joueurs reçoivent des questions déjà posées. Continuer ?")) return;
    }
    if (id === "indices") maj.indicesRep = null;
    if (id === "carrousel") maj.carrRep = null;
    if (id === "escalier") maj.escalierSecu = null;
    if (id === "inseparables") {
      maj.insepRep = null;
      var nbEt = 0; eids.forEach(function (e) { nbEt += OLY.insepMembres ? OLY.insepMembres(e, true).length : 0; });
      var parEt = nbEt ? Math.floor(l.length / nbEt) : 0;
      if (nbEt && parEt < 15 && !confirm("Les Inséparables : " + l.length + " questions disponibles pour " + nbEt + " étudiants, soit environ " + parEt + " questions par étudiant (chaque question n'est posée qu'une fois).\nUn binôme qui n'a plus de question s'arrête. Continuer ?")) return;
    }
    maj.partie = { phase: "depart", jeu: id };
    db.update("", maj);
  }

  function ouvrirAction(id, type, i, extra) {
    var S = SJ(id), c = cfgJ(id), q = etat.questions[(S.file || [])[i]] || {}, maj = extra || {};
    maj.partie = { phase: "action", jeu: id, numero: i + 1, total: OLY.jusquAuTemps(id, c) ? null : (S.file || []).length,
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
    maj.partie = { phase: "question", jeu: id, lid: OLY.idUnique(), qid: q.id, numero: i + 1, total: J.phase === 1 && !J.reserve && !OLY.jusquAuTemps(id, c) ? file.length : null,
      debut: TS, dureeMs: Math.round((c.dureeFichier ? q.duree : c.dureeQ) * 1000),
      question: { module: q.module || "", niveau: q.niveau || 1, type: q.type, texte: q.texte, options: q.options } };
    maj["jeux/" + id + "/index"] = i + 1;
    maj["prive/jouees/" + q.id] = J.num + "-" + (i + 1);
    if (indivActif(id)) {
      var di = distribuerIndiv(id, S, c, q, maj.partie.lid, maj.partie.dureeMs);
      Object.keys(di).forEach(function (k) { maj[k] = di[k]; });
      maj.partie.indiv = true;
      maj.partie.question = { module: q.module || "", niveau: q.niveau || 1, type: "indiv", texte: "", options: {} };
    }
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
  /* Carrousel « mêmes questions, ordre différent » : permutation de 0..L-1 propre à chaque équipe (déterministe) */
  var cachePerm = {}, carrAttribuees = {};
  function ordreEquipe(eid, L) {
    var cle = eid + ":" + L;
    if (cachePerm[cle]) return cachePerm[cle];
    var h = 2166136261;
    for (var i = 0; i < eid.length; i++) { h ^= eid.charCodeAt(i); h = Math.imul(h, 16777619); }
    var x = h >>> 0, alea = function () { x = (x + 0x6D2B79F5) >>> 0; var t = Math.imul(x ^ (x >>> 15), 1 | x); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    var p = []; for (var k = 0; k < L; k++) p.push(k);
    for (var j = L - 1; j > 0; j--) { var r = Math.floor(alea() * (j + 1)), t = p[j]; p[j] = p[r]; p[r] = t; }
    return (cachePerm[cle] = p);
  }
  /* ---------- questions individuelles (Mode Classe : Soleil, Battle royale) ---------- */
  function indivActif(id) {
    var S = SJ(id), c = S ? cfgJ(id) : {};
    return !!(OLY.CLASSE && OLY.JEUX_INDIV && OLY.JEUX_INDIV.indexOf(id) >= 0 && c.qIndiv);
  }
  /* une question différente pour chaque joueur encore en jeu : même niveau que la question prévue,
     et même durée si la durée du fichier est utilisée ; jamais déjà posée */
  function distribuerIndiv(id, S, c, modele, lid, dureeMs) {
    var J = JEUX[id], act = J.actifs ? J.actifs(S) : Object.keys(S.equipes || {}), pris = S.pris || {}, maj = {}, qi = {};
    var duree = function (q) { return Math.round((c.dureeFichier ? q.duree : c.dureeQ) * 1000); };
    var dispo = OLY.listeQuestions(etat.questions).filter(function (q) {
      return q.id !== modele.id && (!q.jeu || q.jeu === id) && (!c.module || q.module === c.module) && !pris[q.id] && (!c.exclureJouees || !etat.jouees[q.id]);
    });
    for (var i = dispo.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = dispo[i]; dispo[i] = dispo[j]; dispo[j] = t; }
    var niv = Number(modele.niveau) || 1, rangs = [
      function (q) { return (Number(q.niveau) || 1) === niv && duree(q) === dureeMs; },
      function (q) { return (Number(q.niveau) || 1) === niv && duree(q) <= dureeMs; },
      function (q) { return duree(q) <= dureeMs; },
      function () { return true; }];
    var ordre = act.slice();
    for (var k = ordre.length - 1; k > 0; k--) { var m = Math.floor(Math.random() * (k + 1)), u = ordre[k]; ordre[k] = ordre[m]; ordre[m] = u; }
    var utilises = {};
    ordre.forEach(function (eid, n) {
      var q = null;
      if (n === 0 && !pris[modele.id]) q = modele;   /* la question prévue va à un joueur tiré au sort (si elle n'a pas déjà servi) */
      for (var r = 0; r < rangs.length && !q; r++) q = dispo.filter(function (x) { return !utilises[x.id] && rangs[r](x); })[0] || null;
      if (!q) {   /* plus assez de questions neuves : on réutilise une question déjà posée dans ce jeu */
        var deja = Object.keys(pris).filter(function (x) { return etat.questions[x] && !utilises[x]; });
        q = etat.questions[deja[Math.floor(Math.random() * deja.length)]] || modele;
      }
      utilises[q.id] = true;
      qi[eid] = { lid: lid, qid: q.id, question: qPub(q) };
      maj["jeux/" + id + "/pris/" + q.id] = true;
      maj["prive/jouees/" + q.id] = J.num + "-i";
    });
    maj["jeux/" + id + "/qi"] = qi;
    return maj;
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
      var rel = J.appliquerAction(SJ(id), a.type, acts || {}, priveJ(id)), maj = {};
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
      var qEval = q, qiEq = {};
      if (p.indiv) {
        qEval = Object.assign({}, q, { parEq: {} });
        Object.keys(S.qi || {}).forEach(function (e) { var x = S.qi[e]; if (x && x.lid === p.lid && etat.questions[x.qid]) { qiEq[e] = etat.questions[x.qid]; qEval.parEq[e] = qiEq[e].reponse; } });
      }
      var out = J.avancer(S, qEval, p, rep || {}, { tol: R().toleranceMs, prive: priveJ(id), mods: mods }), maj = {};
      if (p.indiv) Object.keys(out.resultats || {}).forEach(function (e) {
        var qq = qiEq[e]; if (!qq) return;
        out.resultats[e].bonne = qq.reponse; out.resultats[e].expl = qq.explication || null;
      });
      Object.keys(out.maj).forEach(function (k) { maj["jeux/" + id + "/" + k] = out.maj[k]; });
      Object.keys(mods.malediction || {}).forEach(function (e) {
        var r = out.resultats[e];
        if (r && !r.correct) { maj["effets/" + e + "/malediction"] = null; if (r.maudit) annoncer(maj, "☠️ La malédiction frappe " + nomEq(e) + " !"); }
      });
      protegerEliminations(maj, id);
      /* séries 🔥 : on salue les belles séries */
      Object.keys(out.resultats || {}).forEach(function (e) {
        var sr = Number(out.resultats[e].serie) || 0;
        if (sr === 3 || sr === 5 || sr === 7 || (sr >= 10 && sr % 5 === 0)) annoncer(maj, "🔥 " + nomEq(e) + " : " + sr + " bonnes réponses d'affilée" + (out.resultats[e].bonusSerie ? " (+" + out.resultats[e].bonusSerie + " bonus)" : "") + " !");
      });
      maj["resultats/" + p.lid] = { qid: p.qid, numero: p.numero, jeu: id, equipes: out.resultats };
      maj["partie/phase"] = "revelation"; maj["partie/reponse"] = p.indiv ? null : q.reponse;
      maj["partie/explication"] = p.indiv ? null : (q.explication || null); maj["partie/reveleA"] = TS;
      return db.update("", maj);
    });
  }
  function tempsEcoule(id) {
    var S = SJ(id), c = cfgJ(id);
    return (JEUX[id].phase === 1 || JEUX[id].limiteTemps) && S && S.debut && c.tempsMaxMin && db.now() > S.debut + c.tempsMaxMin * 60000;
  }
  function suivanteJeu(id) {
    var J = JEUX[id], S = SJ(id);
    if (!S) return;
    if (J.fini(S)) return terminerJeu(id);
    if (tempsEcoule(id) && J.surTemps && !S.tempsFini && (S.index || 0) < (S.file || []).length) {
      var st = J.surTemps(S);
      if (st) {
        var mt = {}; Object.keys(st.maj).forEach(function (k) { mt["jeux/" + id + "/" + k] = st.maj[k]; });
        if (!st.continuer) return terminerJeu(id, mt);
        annoncer(mt, "⏱️ Fin du chrono ! " + st.egalites + " duel" + (st.egalites > 1 ? "s" : "") + " à égalité : prolongation de " + (Number(cfgJ(id).prolongation) || 10) + " questions");
        return db.update("", mt).then(function () { avantQuestion(id, S.index || 0); });
      }
    }
    if ((S.index || 0) >= (S.file || []).length || (tempsEcoule(id) && !S.tempsFini)) {
      var maj = {};
      if (J.forcer) { var f = J.forcer(S); Object.keys(f).forEach(function (k) { maj["jeux/" + id + "/" + k] = f[k]; }); }
      return terminerJeu(id, maj);
    }
    avantQuestion(id, S.index || 0);
  }
  function terminerJeu(id, extra) {
    var maj = protegerEliminations(extra || {}, id), J = JEUX[id];
    maj["jeux/" + id + "/etat"] = "termine"; maj["jeux/" + id + "/fin"] = TS;
    var pioche = J.phase === 1 && jokersActifs() && !estFinale(id) && jokersDuJeu(id).length < nbPodium();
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
    if (p.phase === "fin" && p.jokerAVenir && p.debutFin && db.now() > p.debutFin + (p.jokerSuivant ? 2500 : 7000) && !envoyes["jk:" + id + p.debutFin]) return tirerJokerFin(id);
    if (!S || S.etat !== "en_cours") return;
    if (p.phase === "compte") {
      if (p.debut && db.now() > p.debut + 4100 && !envoyes["compte:" + p.debut]) { envoyes["compte:" + p.debut] = 1; demarrerApresCompte(id); }
      return;
    }
    if (MOTEURS[id]) return MOTEURS[id].tick(p, S);
    if (id === "escalier") traiterSecu(p, S);
    var now = db.now();
    if (p.phase === "action" && p.action && p.action.type === "forme") {
      var acF = etat.actionsCourantes || {}, pvF = priveJ(id), mF = {};
      Object.keys(acF).forEach(function (eid) {
        var f = acF[eid];
        if (S.equipes[eid] && pvF[f] != null && !envoyes["mf:" + p.action.cle + eid]) {
          envoyes["mf:" + p.action.cle + eid] = 1;
          mF["jeux/" + id + "/equipes/" + eid + "/maxFissures"] = Number(pvF[f]) || 2;
          mF["jeux/" + id + "/equipes/" + eid + "/formeChoisie"] = f;
        }
      });
      if (Object.keys(mF).length) db.update("", mF);
    }
    if (p.phase === "action" && p.action && p.action.debut && now > p.action.debut + p.action.dureeMs + 1200 && !envoyes["act:" + p.action.cle]) fermerAction();
    /* validation automatique : toutes les équipes encore en jeu ont répondu */
    if (p.phase === "question" && p.lid && clotureEnvoyee !== p.lid && cfgJ(id).autoValider !== false && !JEUX[id].perso) {
      var actQ = (JEUX[id].repondants ? JEUX[id].repondants(S, p) : JEUX[id].actifs(S)), repQ = etat.reponses || {};
      if (p.debut && now > p.debut + 1500 && actQ.length && actQ.every(function (e) { return repQ[e]; })) { clotureEnvoyee = p.lid; db.set("partie/phase", "cloture"); }
    }
    if (p.phase === "cloture" && !envoyes["rev:" + p.lid]) revelerJeu();
    if (p.phase === "revelation" && S.auto && p.reveleA && !envoyes["next:" + p.lid] && now > p.reveleA + cfgJ(id).pause * 1000) {
      envoyes["next:" + p.lid] = 1; suivanteJeu(id);
    }
  }
  OLY.horloge(function () { moteurJeux(); majChronoJeu(); }, 250);

  /* L'Escalier : une équipe sécurise sa marche (une seule fois, pendant une question) */
  function traiterSecu(p, S) {
    var dem = etat.escalierSecu || {}, maj = {};
    Object.keys(dem).forEach(function (eid) {
      var st = (S.equipes || {})[eid], d = dem[eid];
      if (!st || st.secu != null || st.statut !== "en_jeu" || envoyes["secu:" + S.debut + eid]) return;
      envoyes["secu:" + S.debut + eid] = 1;
      maj["jeux/escalier/equipes/" + eid + "/secu"] = Number(st.marche) || 0;
      maj["jeux/escalier/equipes/" + eid + "/secuQ"] = d.lid || null;
      annoncer(maj, "🔒 " + nomEq(eid) + " sécurise la marche " + (Number(st.marche) || 0));
    });
    if (Object.keys(maj).length) db.update("", maj);
  }

  function majChronoJeu() {
    var p = etat.partie, el = $("j-chrono"), eg = $("j-chrono-jeu");
    if (el && p) {
      el.textContent = p.phase === "question" || p.phase === "insep_q" ? Math.ceil(OLY.restantMs(p) / 1000) + " s" :
        p.phase === "action" && p.action && p.action.debut ? "choix : " + Math.max(0, Math.ceil((p.action.debut + p.action.dureeMs - db.now()) / 1000)) + " s" :
        p.phase === "cloture" ? "temps écoulé" : p.phase === "revelation" || p.phase === "insep_rev" ? "révélation" : "";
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
  /* ---------- Pont de verre : chaque équipe avance à son rythme ---------- */
  MOTEURS.pont = {
    demarrer: function () {
      var S = SJ("pont"), maj = {}, self = this, eqs = Object.keys(S.equipes);
      maj["jeux/pont/etat"] = "en_cours"; maj["jeux/pont/debut"] = TS;
      eqs.forEach(function (eid) { self.question(maj, S, eid, S.equipes[eid]); });
      maj.partie = { phase: "pont", jeu: "pont", debut: TS };
      db.update("", maj);
    },
    question: function (maj, S, eid, st) {
      var file = S.file || [], n = file.length, eqs = Object.keys(S.equipes).sort(), i = eqs.indexOf(eid), pas = Math.max(1, Math.floor(n / Math.max(1, eqs.length)));
      if (!n) return;
      var qid = null;
      for (var k = 0; k < n && !qid; k++) { var c = file[(i * pas + (st.nbQ || 0) + k) % n]; if (etat.questions[c]) qid = c; }
      if (!qid) return;
      maj["jeux/pont/q/" + eid] = { lid: OLY.idUnique(), qid: qid, question: qPub(etat.questions[qid]), debut: TS, dureeMs: (Number(cfgJ("pont").dureeQ) || 30) * 1000, dalle: st.dalle || 0, dernier: st.dernier || null };
      maj["prive/jouees/" + qid] = "pont";
    },
    tick: function (p, S) {
      if (p.phase !== "pont" || S.etat !== "en_cours") return;
      var now = db.now(), J = JEUX.pont, lim = J.limites(S), rep = etat.pontRep || {}, maj = {}, self = this, sts = {}, change = false, gagnant = S.gagnant || null;
      Object.keys(S.equipes).forEach(function (e) { sts[e] = Object.assign({}, S.equipes[e]); });
      var tMax = (Number(cfgJ("pont").tempsMaxMin) || 0) * 60000;
      Object.keys(S.equipes).forEach(function (eid) {
        var st = sts[eid], Q = (S.q || {})[eid];
        if (gagnant || st.statut || !Q || typeof Q.debut !== "number") return;
        var r = (rep[eid] || {})[Q.lid], expire = now > Q.debut + Q.dureeMs + 1500;
        if ((!r && !expire) || envoyes["pq:" + Q.lid]) return;
        envoyes["pq:" + Q.lid] = 1; change = true;
        var q = etat.questions[Q.qid] || {}, juste = !!(r && r.choix === q.reponse);
        st.nbQ = (st.nbQ || 0) + 1;
        st.temps = (st.temps || 0) + (r ? Math.max(0, r.at - Q.debut) : Q.dureeMs);
        if (juste) {
          st.dalle = (st.dalle || 0) + 1; st.erreurs = 0; st.dernier = { res: "juste", t: now };
          if (st.dalle >= lim.length) { st.statut = "gagnant"; gagnant = eid; annoncer(maj, "🌉 " + nomEq(eid) + " traverse le pont de verre !"); }
        } else {
          st.erreurs = (st.erreurs || 0) + 1; st.erreursTot = (st.erreursTot || 0) + 1; st.dernier = { res: r ? "faux" : "temps", t: now };
          if (st.erreurs >= lim[st.dalle]) { st.statut = "tombe"; st.casseA = now; annoncer(maj, "💥 La dalle " + (st.dalle + 1) + " se brise sous " + nomEq(eid) + " !"); }
        }
        if (!st.statut) self.question(maj, S, eid, st);
      });
      var actifs = Object.keys(sts).filter(function (e) { return !sts[e].statut; });
      var finTemps = tMax && S.debut && now > S.debut + tMax;
      if (!gagnant && (actifs.length === 0 || finTemps) && !envoyes["pontfin:" + S.debut]) {
        /* personne n'a traversé : l'équipe allée le plus loin est repêchée */
        var Sx = Object.assign({}, S, { equipes: sts, gagnant: null });
        gagnant = J.classement(Sx)[0]; change = true;
        annoncer(maj, "🌉 " + nomEq(gagnant) + " est allée le plus loin sur le pont : elle est repêchée !");
      }
      if (gagnant && !envoyes["pontfin:" + S.debut]) {
        envoyes["pontfin:" + S.debut] = 1;
        Object.keys(sts).forEach(function (e) {
          if (e === gagnant) sts[e].statut = "gagnant";
          else if (!sts[e].statut) { sts[e].statut = "tombe"; sts[e].tombePar = gagnant; sts[e].casseA = now; }
          maj["jeux/pont/equipes/" + e] = sts[e];
        });
        maj["jeux/pont/gagnant"] = gagnant;
        return terminerJeu("pont", maj);
      }
      if (!change) return;
      Object.keys(sts).forEach(function (e) { if (JSON.stringify(sts[e]) !== JSON.stringify(S.equipes[e])) maj["jeux/pont/equipes/" + e] = sts[e]; });
      db.update("", maj);
    },
    boutons: function () { return ""; },
    brancher: function () {}
  };

  /* ---------- Les Inséparables : même chrono pour tous ; chaque étudiant a SA question (unique dans tout le jeu) ;
     révélation commune ; le binôme marque si tous ses membres ont juste ---------- */
  MOTEURS.inseparables = {
    demarrer: function () {
      var maj = {};
      maj["jeux/inseparables/etat"] = "en_cours"; maj["jeux/inseparables/debut"] = TS; maj["jeux/inseparables/auto"] = true;
      maj["jeux/inseparables/tour"] = null; maj["jeux/inseparables/dernier"] = null;
      if (!this.question(maj, 1)) { alert("Les Inséparables : aucun étudiant connecté dans les binômes, ou pas assez de questions."); return; }
      db.update("", maj);
    },
    /* questions de l'étape : toutes différentes, jamais déjà posées dans ce jeu, de même durée */
    choisir: function (S, c, M) {
      var pris = S.pris || {}, d0 = Number(c.dureeQ) || 30;
      var dispo = (S.file || []).filter(function (q) { return etat.questions[q] && !pris[q]; });
      if (dispo.length < M) return null;
      var duree = function (q) { return Number(etat.questions[q].duree) || d0; };
      if (!c.dureeFichier) return { qids: dispo.slice(0, M), dureeMs: d0 * 1000 };
      var groupes = {}, ordreD = [];
      dispo.forEach(function (q) { var d = duree(q); if (!groupes[d]) { groupes[d] = []; ordreD.push(d); } groupes[d].push(q); });
      var d = ordreD.filter(function (x) { return groupes[x].length >= M; })[0];
      if (d != null) return { qids: groupes[d].slice(0, M), dureeMs: Number(d) * 1000 };
      var l = dispo.slice(0, M);
      return { qids: l, dureeMs: Math.max.apply(null, l.map(duree)) * 1000 };
    },
    question: function (maj, k) {
      var S = SJ("inseparables"), c = cfgJ("inseparables"), joueurs = {}, M = 0;
      Object.keys(S.equipes || {}).forEach(function (eid) {
        var l = OLY.insepMembres ? OLY.insepMembres(eid) : [];
        if (l.length) { joueurs[eid] = l; M += l.length; }
      });
      if (!M) return false;
      var ch = this.choisir(S, c, M);
      if (!ch) return false;
      var qs = ch.qids.slice();
      for (var i = qs.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = qs[i]; qs[i] = qs[j]; qs[j] = t; }
      var lid = OLY.idUnique(), Q = {}, eq = {}, n = 0;
      Object.keys(joueurs).forEach(function (eid) {
        eq[eid] = joueurs[eid].map(function (m) {
          var qid = qs[n++];
          Q[m.u] = { lid: lid, qid: qid, eid: eid, question: qPub(etat.questions[qid]) };
          maj["jeux/inseparables/pris/" + qid] = true;
          maj["prive/jouees/" + qid] = "insep";
          return { u: m.u, n: m.n };
        });
      });
      maj["jeux/inseparables/q"] = Q;
      maj["jeux/inseparables/repondus"] = null;
      maj["jeux/inseparables/manche"] = { num: k, lid: lid, eq: eq };
      maj["jeux/inseparables/index"] = k;
      var nbQ = Number(c.maxQuestions) || 0;
      maj.partie = { phase: "insep_q", jeu: "inseparables", lid: lid, numero: k, total: nbQ || null, debut: TS, dureeMs: ch.dureeMs };
      return true;
    },
    tick: function (p, S) {
      if (S.etat !== "en_cours") return;
      var now = db.now(), c = cfgJ("inseparables"), M = S.manche || {};
      if (p.phase === "insep_q" && p.lid && p.lid === M.lid) {
        var rep = (etat.insepRep || {})[p.lid] || {}, maj = {}, tous = true;
        Object.keys(M.eq || {}).forEach(function (eid) {
          (M.eq[eid] || []).forEach(function (m) {
            if (!rep[m.u]) { tous = false; return; }
            if ((S.repondus || {})[m.u] !== p.lid && !envoyes["ir:" + p.lid + m.u]) { envoyes["ir:" + p.lid + m.u] = 1; maj["jeux/inseparables/repondus/" + m.u] = p.lid; }
          });
        });
        if (Object.keys(maj).length) db.update("", maj);
        var depuis = typeof p.debut === "number" ? now - p.debut : 0;
        var fin = typeof p.debut === "number" && now > p.debut + p.dureeMs + 1500;
        if ((fin || (tous && c.autoValider !== false && depuis > 1500)) && !envoyes["irev:" + p.lid]) { envoyes["irev:" + p.lid] = 1; this.reveler(p); }
      } else if (p.phase === "insep_rev" && S.auto !== false && p.reveleA && now > p.reveleA + (Number(c.pause) || 6) * 1000 && !envoyes["inext:" + p.lid]) {
        envoyes["inext:" + p.lid] = 1; this.suivante();
      }
    },
    reveler: function (p) {
      db.get("insepRep/" + p.lid).then(function (rep) {
        rep = rep || {};
        var S = SJ("inseparables"), M = S.manche || {}, J = JEUX.inseparables, maj = {}, res = {}, unis = 0, nb = 0, limite = p.debut + p.dureeMs + 1500;
        Object.keys(M.eq || {}).forEach(function (eid) {
          var st = Object.assign({}, S.equipes[eid] || {}), membres = {}, tousJ = true;
          (M.eq[eid] || []).forEach(function (m) {
            var Q = (S.q || {})[m.u] || {}, q = etat.questions[Q.qid] || {}, r = rep[m.u], ok = !!(r && r.at <= limite && r.choix === q.reponse);
            membres[m.u] = { n: m.n, correct: ok, choix: r ? r.choix : null, sansReponse: !r, bonne: q.reponse || null };
            if (!ok) tousJ = false;
            st.justesInd = (Number(st.justesInd) || 0) + (ok ? 1 : 0); st.questionsInd = (Number(st.questionsInd) || 0) + 1;
          });
          var serieAvant = Number(st.serie) || 0, gain = tousJ ? J.gain(S, serieAvant) : 0;
          st.manches = (Number(st.manches) || 0) + 1;
          if (tousJ) { st.reussites = (Number(st.reussites) || 0) + 1; st.serie = serieAvant + 1; st.serieMax = Math.max(Number(st.serieMax) || 0, st.serie); unis++; }
          else st.serie = 0;
          st.points = (Number(st.points) || 0) + gain; nb++;
          maj["jeux/inseparables/equipes/" + eid] = st;
          res[eid] = { correct: tousJ, points: gain, unite: "pts", serie: st.serie, membres: membres,
                       sansReponse: Object.keys(membres).every(function (u) { return membres[u].sansReponse; }) };
          if (tousJ && st.serie >= 3 && st.serie % 2 === 1) annoncer(maj, "🔥 " + nomEq(eid) + " : " + st.serie + " réussites d'affilée, inséparables !");
        });
        maj["resultats/" + p.lid] = { jeu: "inseparables", numero: M.num || p.numero, equipes: res };
        maj["partie/phase"] = "insep_rev"; maj["partie/reveleA"] = TS; maj["partie/unis"] = unis; maj["partie/nbEq"] = nb;
        annoncer(maj, unis ? "💞 Question " + (M.num || p.numero) + " : " + unis + " binôme" + (unis > 1 ? "s" : "") + " sur " + nb + " " + (unis > 1 ? "restent inséparables" : "reste inséparable") + " !" :
          "💔 Question " + (M.num || p.numero) + " : aucun binôme n'a résisté…");
        return db.update("", maj);
      });
    },
    suivante: function () {
      var S = SJ("inseparables"), c = cfgJ("inseparables"), k = (S.manche || {}).num || 0, maj = {}, nbQ = Number(c.maxQuestions) || 0;
      var tMax = (Number(c.tempsMaxMin) || 0) * 60000, tempsFini = tMax && typeof S.debut === "number" && db.now() > S.debut + tMax;
      if ((nbQ && k >= nbQ) || tempsFini || !this.question(maj, k + 1)) {
        var fin = {}; annoncer(fin, tempsFini ? "⏱️ Temps écoulé : fin des Inséparables !" : (nbQ && k >= nbQ) ? "🏁 Fin des Inséparables !" : "🏁 Fin des Inséparables : plus assez de questions");
        return terminerJeu("inseparables", fin);
      }
      db.update("", maj);
    },
    boutons: function (S, p) {
      if (S.etat !== "en_cours") return "";
      var b = S.auto !== false ? '<button class="btn" id="ins-pause">⏸ Pause après cette question</button>' : '<button class="btn btn-vert" id="ins-reprendre">▶ Reprendre l\'enchaînement</button>';
      if (p.jeu === "inseparables" && p.phase === "insep_q") b += '<button class="btn btn-or" id="ins-reveler">Révéler maintenant</button>';
      else if (p.jeu === "inseparables" && p.phase === "insep_rev" && S.auto === false) b += '<button class="btn btn-rose" id="ins-suivante">Question suivante</button>';
      return b;
    },
    brancher: function () {
      var self = this;
      if ($("ins-pause")) $("ins-pause").onclick = function () { db.set("jeux/inseparables/auto", false); };
      if ($("ins-reprendre")) $("ins-reprendre").onclick = function () {
        db.set("jeux/inseparables/auto", true);
        var pp = etat.partie || {};
        if (pp.phase === "insep_rev" && !envoyes["inext:" + pp.lid]) { envoyes["inext:" + pp.lid] = 1; self.suivante(); }
      };
      if ($("ins-reveler")) $("ins-reveler").onclick = function () { var pp = etat.partie || {}; if (pp.phase === "insep_q" && !envoyes["irev:" + pp.lid]) { envoyes["irev:" + pp.lid] = 1; self.reveler(pp); } };
      if ($("ins-suivante")) $("ins-suivante").onclick = function () { var pp = etat.partie || {}; if (!envoyes["inext:" + pp.lid]) { envoyes["inext:" + pp.lid] = 1; self.suivante(); } };
    }
  };

  /* ---------- Le Carrousel : manches, salles qui se remplissent puis se ferment ---------- */
  MOTEURS.carrousel = {
    tour: function (maj, m) {
      var S = SJ("carrousel"), J = JEUX.carrousel, c = cfgJ("carrousel");
      maj["jeux/carrousel/manche"] = { num: m, salles: J.nbSalles(S, m), parSalle: J.parSalle(S, m) };
      maj.partie = { phase: "carrousel_tour", jeu: "carrousel", manche: m, manches: Number(c.manches) || 1, debut: TS, debutLocal: db.now(), dureeMs: Math.max(5, Number(c.tour) || 8) * 1000,
                     salles: J.nbSalles(S, m), parSalle: J.parSalle(S, m) };
    },
    demarrer: function () {
      var maj = {};
      maj["jeux/carrousel/etat"] = "en_cours"; maj["jeux/carrousel/debut"] = TS; maj["jeux/carrousel/auto"] = true;
      this.tour(maj, 1);
      db.update("", maj);
    },
    rythme: function () { return true; },
    /* (ordreEquipe : permutation de la réserve, toujours la même pour une équipe donnée) */
    /* mode « à son rythme » : question propre à chaque équipe (après une éventuelle attente) */
    questionR: function (maj, S, eid, apresMs, dernier) {
      var file = S.file || [], L = file.length, eqs = Object.keys(S.equipes).sort(), i = eqs.indexOf(eid), pas = Math.max(1, Math.floor(L / Math.max(1, eqs.length)));
      var n = (Number((S.equipes[eid] || {}).nq) || 0) + 1, qid = null;
      if (cfgJ("carrousel").ordreParEquipe) {
        /* même réserve pour toutes les équipes, ordre propre à chaque équipe ; jamais une question déjà vue par
           l'équipe, ni une question affichée au même moment sur le téléphone d'une autre équipe */
        var perm = ordreEquipe(eid, L), vus = (S.vus || {})[eid] || {}, encours = {}, now0 = db.now();
        Object.keys(S.q || {}).forEach(function (e) { var x = S.q[e]; if (e !== eid && x && x.qid) encours[x.qid] = 1; });
        Object.keys(carrAttribuees).forEach(function (q) { if (now0 - carrAttribuees[q].t < 4000 && carrAttribuees[q].e !== eid) encours[q] = 1; });
        var essais = [function (q) { return !vus[q] && !encours[q]; }, function (q) { return !vus[q]; }, function (q) { return !encours[q]; }, function () { return true; }];
        for (var r = 0; r < essais.length && !qid; r++)
          for (var k = 0; k < L && !qid; k++) { var c0 = file[perm[(n - 1 + k) % L]]; if (etat.questions[c0] && essais[r](c0)) qid = c0; }
        if (qid) { carrAttribuees[qid] = { t: now0, e: eid }; maj["jeux/carrousel/vus/" + eid + "/" + qid] = true; }
      } else
      for (var k = 0; k < L && !qid; k++) { var c = file[(i * pas + n + k) % L]; if (etat.questions[c]) qid = c; }
      if (!qid) return;
      var Q = { lid: OLY.idUnique(), qid: qid, dernier: dernier || null };
      if (apresMs > 0) Q.attenteFin = db.now() + apresMs;
      else { Q.question = qPub(etat.questions[qid]); Q.debut = TS; Q.dureeMs = (Number(cfgJ("carrousel").dureeQ) || 20) * 1000; }
      maj["jeux/carrousel/q/" + eid] = Q;
      maj["jeux/carrousel/equipes/" + eid + "/nq"] = n;
      maj["prive/jouees/" + qid] = "carrousel";
    },
    tickRythme: function (p, S) {
      var J = JEUX.carrousel, c = cfgJ("carrousel"), self = this, now = db.now(), m = J.mancheNum(S), M = S.manche || {};
      var Y = J.parSalle(S, m), sal = J.salles(S, m), ordre = J.assis(S, m).length, cap = J.capacite(S, m), rep = etat.carrRep || {}, maj = {}, change = false, arrivees = [];
      var pen = Math.max(0, Number(c.penalite) || 0) * 1000;
      J.actifs(S).forEach(function (eid) {
        var Q = (S.q || {})[eid];
        if (!Q) return;
        if (Q.attenteFin && !Q.question) {
          if (now >= Q.attenteFin && !envoyes["cra:" + Q.lid]) {
            envoyes["cra:" + Q.lid] = 1; change = true;
            var b = "jeux/carrousel/q/" + eid + "/";
            maj[b + "question"] = qPub(etat.questions[Q.qid] || { options: {} }); maj[b + "debut"] = TS; maj[b + "dureeMs"] = (Number(c.dureeQ) || 20) * 1000; maj[b + "attenteFin"] = null;
          }
          return;
        }
        if (typeof Q.debut !== "number" || envoyes["crq:" + Q.lid]) return;
        var r = (rep[eid] || {})[Q.lid];
        if (r && typeof r.at === "number") arrivees.push({ eid: eid, Q: Q, r: r });
        else if (now > Q.debut + Q.dureeMs + 1500) { envoyes["crq:" + Q.lid] = 1; change = true; self.questionR(maj, S, eid, 0, { res: "temps" }); }
      });
      var N = Math.max(1, Number(c.justesRequises) || 1);
      arrivees.sort(function (a, b) { return a.r.at - b.r.at; }).forEach(function (x) {
        envoyes["crq:" + x.Q.lid] = 1; change = true;
        var q = etat.questions[x.Q.qid] || {}, st = S.equipes[x.eid] || {}, e = "jeux/carrousel/equipes/" + x.eid + "/";
        if (x.r.choix === q.reponse) {
          var jm = (Number((st.justesM || {})[m]) || 0) + 1;
          maj[e + "justesM/" + m] = jm;
          maj[e + "justes"] = (Number(st.justes) || 0) + 1;
          maj[e + "tempsJustes"] = (Number(st.tempsJustes) || 0) + Math.max(0, x.r.at - x.Q.debut);
          maj[e + "dernierJuste"] = x.r.at;
          if (jm < N) { self.questionR(maj, S, x.eid, 0, { res: "juste", n: jm }); return; }
          var k = -1;
          for (var i = 0; i < sal.length; i++) if (sal[i].length < Y) { k = i; break; }
          if (k < 0) { maj["jeux/carrousel/q/" + x.eid] = null; return; }
          sal[k].push(x.eid); ordre++;
          maj[e + "places/" + m] = { salle: k, ordre: ordre, t: Math.max(0, x.r.at - (M.debut || x.r.at)) };
          maj[e + "bonusSalles"] = (Number(st.bonusSalles) || 0) + J.pointsSalle(S, k);
          maj["jeux/carrousel/q/" + x.eid] = null;
        } else self.questionR(maj, S, x.eid, pen, { res: "faux" });
      });
      var parTemps = (M.debut && now > M.debut + (Number(c.dureeMancheMin) || 5) * 60000) || tempsEcoule("carrousel");
      if (ordre >= cap) return this.bilan(S, maj, "pleines");
      if (parTemps) {
        /* chrono de la manche écoulé : les places restantes vont aux équipes qui ont le plus de bonnes réponses (sans bonus) */
        var S2 = JSON.parse(JSON.stringify(S));
        Object.keys(maj).forEach(function (k2) {
          var mm = k2.match(/^jeux\/carrousel\/equipes\/([^/]+)\/(justesM\/\d+|justes|dernierJuste|places\/\d+)$/);
          if (!mm) return;
          var st2 = S2.equipes[mm[1]] = S2.equipes[mm[1]] || {}, parts = mm[2].split("/");
          if (parts.length === 2) { st2[parts[0]] = st2[parts[0]] || {}; st2[parts[0]][parts[1]] = maj[k2]; } else st2[parts[0]] = maj[k2];
        });
        var candidats = J.actifs(S2).filter(function (e2) { return J.justesManche(S2, e2) > 0; }).sort(function (a, b) {
          return J.justesManche(S2, b) - J.justesManche(S2, a) || ((S2.equipes[a].dernierJuste || 0) - (S2.equipes[b].dernierJuste || 0));
        });
        var sal2 = J.salles(S2, m);
        candidats.forEach(function (e2) {
          var k3 = -1;
          for (var i2 = 0; i2 < sal2.length; i2++) if (sal2[i2].length < Y) { k3 = i2; break; }
          if (k3 < 0) return;
          sal2[k3].push(e2); ordre++;
          maj["jeux/carrousel/equipes/" + e2 + "/places/" + m] = { salle: k3, ordre: ordre, t: now - (M.debut || now), auto: true };
        });
        return this.bilan(S, maj, "temps");
      }
      if (change) db.update("", maj);
    },
    bilan: function (S, extra, raison) {
      var maj = extra || {}, m = JEUX.carrousel.mancheNum(S);
      if (envoyes["cbil:" + S.debut + m]) return;
      envoyes["cbil:" + S.debut + m] = 1;
      maj["jeux/carrousel/q"] = null;
      Object.keys(maj).forEach(function (k) { if (k.indexOf("jeux/carrousel/q/") === 0) delete maj[k]; });
      maj["jeux/carrousel/manche/fermee"] = true; maj["jeux/carrousel/manche/finA"] = TS;
      maj["jeux/carrousel/manchesJouees"] = m;
      maj.partie = { phase: "carrousel_bilan", jeu: "carrousel", manche: m, manches: Number(cfgJ("carrousel").manches) || 1, debut: TS, debutLocal: db.now(), dureeMs: 15000, raison: raison || "pleines" };
      db.update("", maj);
    },
    finManche: function (S) {
      var c = cfgJ("carrousel"), M = S.manche || {};
      return JEUX.carrousel.mancheFinie(S) || (M.debut && db.now() > M.debut + (Number(c.dureeMancheMin) || 7) * 60000) ||
        (S.index || 0) >= (S.file || []).length || tempsEcoule("carrousel");
    },
    tick: function (p, S) {
      var id = "carrousel", now = db.now(), c = cfgJ(id), J = JEUX[id], M = S.manche || {};
      if (p.phase === "carrousel_tour") {
        if (p.debut && now > p.debut + p.dureeMs && !envoyes["ctour:" + p.debut]) {
          envoyes["ctour:" + p.debut] = 1;
          var maj = {}; maj["jeux/carrousel/manche/debut"] = TS;
          if (this.rythme()) {
            var selfR = this;
            J.actifs(S).forEach(function (eid) { selfR.questionR(maj, S, eid, 0, null); });
            maj.partie = { phase: "carrousel_rythme", jeu: id, manche: J.mancheNum(S), manches: Number(c.manches) || 1, debut: TS, penalite: Number(c.penalite) || 0 };
            return db.update("", maj);
          }
          if ((S.index || 0) >= (S.file || []).length) return this.bilan(S);
          lancerJeu(id, S.index || 0, maj);
        }
        return;
      }
      if (p.phase === "carrousel_rythme") return this.tickRythme(p, S);
      if (p.phase === "question") {
        var act = J.actifs(S), rep = etat.reponses || {};
        if (p.debut && clotureEnvoyee !== p.lid && act.length && act.every(function (e) { return rep[e]; })) { clotureEnvoyee = p.lid; db.set("partie/phase", "cloture"); }
        return;
      }
      if (p.phase === "cloture" && !envoyes["rev:" + p.lid]) return revelerJeu();
      if (p.phase === "revelation" && p.reveleA && S.auto && !envoyes["next:" + p.lid] && now > p.reveleA + (Number(c.pause) || 4) * 1000) {
        if (!(etat.resultats[p.lid])) return;   /* attendre que les places soient écrites */
        envoyes["next:" + p.lid] = 1;
        if (this.finManche(S)) return this.bilan(S);
        return lancerJeu(id, S.index || 0);
      }
      if (p.phase === "carrousel_bilan" && p.debut && now > p.debut + p.dureeMs && !envoyes["cbfin:" + p.debut]) {
        envoyes["cbfin:" + p.debut] = 1;
        var m = J.mancheNum(S);
        if (m < (Number(c.manches) || 1) && !tempsEcoule(id) && (this.rythme() || (S.index || 0) < (S.file || []).length)) { var mj = {}; this.tour(mj, m + 1); return db.update("", mj); }
        return terminerJeu(id);
      }
    },
    boutons: function (S, p) {
      if (S.etat !== "en_cours" || p.jeu !== "carrousel") return "";
      var b = "";
      if (p.phase === "question") b += '<button class="btn btn-or" id="cr-reveler">Révéler maintenant</button>';
      if (p.phase === "question" || p.phase === "revelation" || p.phase === "cloture" || p.phase === "carrousel_rythme") b += '<button class="btn btn-rose" id="cr-clore">🚪 Clore la manche</button>';
      if (p.phase === "carrousel_rythme") return b;
      b += S.auto ? '<button class="btn" id="cr-pause">⏸ Pause après cette question</button>' : '<button class="btn btn-vert" id="cr-reprendre">▶ Reprendre</button>';
      return b;
    },
    brancher: function (S, p) {
      var self = this;
      if ($("cr-reveler")) $("cr-reveler").onclick = function () { clotureEnvoyee = p.lid; db.set("partie/phase", "cloture"); };
      if ($("cr-clore")) $("cr-clore").onclick = function () {
        if (!confirm("Clore la manche maintenant ? Les équipes encore sur le carrousel restent sans salle pour cette manche (elles gardent les points de leurs bonnes réponses).")) return;
        if (p.lid) { envoyes["next:" + p.lid] = 1; envoyes["rev:" + p.lid] = 1; clotureEnvoyee = p.lid; }
        self.bilan(SJ("carrousel"));
      };
      if ($("cr-pause")) $("cr-pause").onclick = function () { db.set("jeux/carrousel/auto", false); };
      if ($("cr-reprendre")) $("cr-reprendre").onclick = function () { db.set("jeux/carrousel/auto", true); if (p.lid) delete envoyes["next:" + p.lid]; };
    }
  };


  /* ---------- Les Indices : un mot, des indices dévoilés un à un, une tentative par équipe ---------- */
  MOTEURS.indices = {
    mot: function (maj, S, k) {
      var id = (S.file || [])[k], m = etat.mots[id], c = cfgJ("indices");
      if (!m) return false;
      var nbI = Math.max(1, Math.min(Number(c.nbIndices) || 5, m.indices.length));
      var motTxt = String(m.mot || ""), lettres = motTxt.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ0-9]/g, "").length;
      maj["jeux/indices/courant"] = { k: k, lid: OLY.idUnique(), n: 0, nbIndices: nbI, indices: { 0: m.indices[0] }, reveles: { 0: TS }, revelesLocal: { 0: db.now() }, module: m.module || "", tentes: null, essais: null, trouve: null, dres: null, mot: null, fin: null,
        motif: motTxt.replace(/[A-Za-zÀ-ÖØ-öø-ÿ0-9]/g, "_"), lettres: lettres };
      maj["jeux/indices/index"] = k + 1;
      maj["prive/jouees/" + id] = "indices";
      maj.partie = { phase: "indices", jeu: "indices", numero: (Number(S.joues) || 0) + 1, total: S.prolong ? null : (Number(c.nbMots) || null), debut: TS, prolong: !!S.prolong || null };
      return true;
    },
    demarrer: function () {
      var S = SJ("indices"), maj = {};
      maj["jeux/indices/etat"] = "en_cours"; maj["jeux/indices/debut"] = TS; maj["jeux/indices/joues"] = 0;
      if (!this.mot(maj, S, 0)) { alert("Mot introuvable dans la banque."); return; }
      db.update("", maj);
    },
    motCourant: function (S) { var C = S.courant || {}; return etat.mots[(S.file || [])[C.k]] || null; },
    niveauA: function (C, at) {
      var n = 0; Object.keys(C.reveles || {}).forEach(function (i) { var t = C.reveles[i]; if (typeof t === "number" && t <= at) n = Math.max(n, Number(i) + 1); });
      return Math.max(1, n);
    },
    privees: function (S) { var C = S.courant || {}; return ((priveJ("indices").rep || {})[C.k]) || {}; },
    /* Une tentative par indice et par équipe. Dans chaque duel : si une équipe a juste, le duel a trouvé le mot
       (les deux réponses de l'indice sont comparées) ; si les deux ont faux, on passe à l'indice suivant.
       Le mot est le même pour tous les duels : on dévoile l'indice suivant quand tous les duels encore en
       course ont tenté leur chance, et on révèle le mot quand tous les duels l'ont trouvé ou après le dernier indice. */
    duelDe: function (S, eid) { var st = S.equipes[eid] || {}; return st.duel != null ? String(st.duel) : null; },
    tick: function (p, S) {
      var now = db.now(), C = S.courant || {}, c = cfgJ("indices"), J = JEUX.indices, self = this;
      if (p.phase === "indices") {
        if (typeof (C.reveles || {})[0] !== "number") return;
        var reps = (etat.indicesRep || {})[C.lid] || {}, pv = this.privees(S), m = this.motCourant(S), maj = {}, nouv = 0, n = Number(C.n) || 0, dres = C.dres || {};
        /* 1. nouvelles tentatives à l'indice courant */
        J.actifs(S).forEach(function (eid) {
          var dk = self.duelDe(S, eid), r = (reps[eid] || {})[n];
          if (dk == null || dres[dk] || !r || typeof r.at !== "number" || envoyes["ir:" + C.lid + eid + ":" + n]) return;
          if (((pv[eid] || {}).essais || {})[n]) return;
          envoyes["ir:" + C.lid + eid + ":" + n] = 1; nouv++;
          var ok = !!(m && OLY.motCorrespond(r.texte, m)), txt = String(r.texte || "").slice(0, 60);
          var base = "prive/jeux/indices/rep/" + C.k + "/" + eid;
          maj[base + "/essais/" + n] = { texte: txt, ok: ok, t: Math.max(0, r.at - C.reveles[0]) };
          maj[base + "/texte"] = txt; maj[base + "/niveau"] = n + 1; maj[base + "/t"] = Math.max(0, r.at - C.reveles[0]);
          if (!(pv[eid] || {}).ok) { maj[base + "/ok"] = ok; maj[base + "/pts"] = ok ? J.pointsIndice(S, n + 1) : 0; maj[base + "/auto"] = ok; }
          maj["jeux/indices/courant/tentes/" + eid + "/" + n] = true;
        });
        if (nouv) return db.update("", maj);
        /* 2. bilan de l'indice dans chaque duel encore en course */
        var dernier = C.reveles[n], expire = typeof dernier === "number" && now > dernier + (Number(c.dureeIndice) || 60) * 1000;
        var enAttente = 0, encore = 0;
        Object.keys(S.duels || {}).forEach(function (k) {
          if (dres[k] || envoyes["idu:" + C.lid + k + ":" + n]) { if (!dres[k]) encore++; return; }
          var d = S.duels[k], eqs = [d.a, d.b].filter(function (e) { return S.equipes[e] && !S.equipes[e].exempt; });
          var fait = function (e) { return !!(((pv[e] || {}).essais || {})[n]); };
          if (!expire && !eqs.every(fait)) { enAttente++; encore++; return; }
          envoyes["idu:" + C.lid + k + ":" + n] = 1;
          var gagnants = eqs.filter(function (e) { var x = ((pv[e] || {}).essais || {})[n]; return x && x.ok; });
          eqs.forEach(function (e) { var x = ((pv[e] || {}).essais || {})[n]; if (x && !x.ok) maj["jeux/indices/courant/essais/" + e + "/" + n] = x.texte; });
          if (gagnants.length) {
            maj["jeux/indices/courant/dres/" + k] = n + 1;
            gagnants.forEach(function (e) { maj["jeux/indices/courant/trouve/" + e] = n + 1; maj["jeux/indices/equipes/" + e + "/points"] = (Number((S.equipes[e] || {}).points) || 0) + J.pointsIndice(S, n + 1); });
            annoncer(maj, "🔎 " + gagnants.map(nomEq).join(" et ") + " " + (gagnants.length > 1 ? "trouvent" : "trouve") + " le mot à l'indice " + (n + 1) + " ! (+" + J.pointsIndice(S, n + 1) + " pts)");
          } else encore++;
        });
        if (Object.keys(maj).length) return db.update("", maj);
        if (enAttente) return;
        /* 3. tous les duels ont joué cet indice */
        if (!encore) return this.reveler(S);
        if (n + 1 < C.nbIndices) return this.indiceSuivant(S);
        return this.reveler(S);
      }
      if (p.phase === "indices_rev" && p.debut && now > p.debut + (Number(c.pause) || 7) * 1000 && !envoyes["inext:" + C.lid] && S.auto !== false) {
        envoyes["inext:" + C.lid] = 1;
        return this.suite(S);
      }
    },
    indiceSuivant: function (S) {
      var C = S.courant || {}, m = this.motCourant(S), i = Object.keys(C.reveles || {}).length;
      if (!m || i >= C.nbIndices || envoyes["ii:" + C.lid + i]) return;
      envoyes["ii:" + C.lid + i] = 1;
      var maj = {}; maj["jeux/indices/courant/indices/" + i] = m.indices[i]; maj["jeux/indices/courant/reveles/" + i] = TS; maj["jeux/indices/courant/revelesLocal/" + i] = db.now();
      maj["jeux/indices/courant/n"] = i;
      db.update("", maj);
    },
    reveler: function (S) {
      var C = S.courant || {}, m = this.motCourant(S), pv = this.privees(S), J = JEUX.indices, maj = {};
      if (envoyes["irev:" + C.lid]) return;
      envoyes["irev:" + C.lid] = 1;
      maj["jeux/indices/courant/mot"] = m ? m.mot : "?"; maj["jeux/indices/courant/fin"] = TS;
      J.actifs(S).forEach(function (eid) {
        var r = pv[eid] ? Object.assign({}, pv[eid]) : { texte: "", niveau: 0, ok: false, pts: 0, sansReponse: true };
        if (r.ok) { var ess = r.essais || {}, kOk = Object.keys(ess).filter(function (i) { return ess[i].ok; })[0]; if (kOk != null) { r.texte = ess[kOk].texte; r.niveau = Number(kOk) + 1; r.t = ess[kOk].t; } }
        maj["jeux/indices/equipes/" + eid + "/mots/" + C.k] = r;
      });
      maj["jeux/indices/joues"] = (Number(S.joues) || 0) + 1;
      Object.assign(maj, this.totaux(S, C.k, pv));
      maj.partie = Object.assign({}, etat.partie, { phase: "indices_rev", debut: TS });
      db.update("", maj);
    },
    /* recalcule points / mots trouvés / temps de chaque équipe (après correction du jury éventuelle) */
    totaux: function (S, kCourant, pvCourant) {
      var maj = {};
      JEUX.indices.actifs(S).forEach(function (eid) {
        var mots = Object.assign({}, (S.equipes[eid] || {}).mots || {});
        if (kCourant != null) mots[kCourant] = (pvCourant || {})[eid] || { ok: false, pts: 0 };
        var pts = 0, tr = 0, tps = 0;
        Object.keys(mots).forEach(function (k) { var r = mots[k] || {}; if (r.ok) { pts += Number(r.pts) || 0; tr++; tps += Number(r.t) || 0; } });
        maj["jeux/indices/equipes/" + eid + "/points"] = pts; maj["jeux/indices/equipes/" + eid + "/trouves"] = tr; maj["jeux/indices/equipes/" + eid + "/temps"] = tps;
      });
      return maj;
    },
    suite: function (S) {
      var c = cfgJ("indices"), J = JEUX.indices, joues = Number(S.joues) || 0, maj = {};
      var reste = (S.index || 0) < (S.file || []).length, temps = S.debut && c.tempsMaxMin && db.now() > S.debut + c.tempsMaxMin * 60000;
      var egalites = Object.keys(S.duels || {}).filter(function (k) { return !J.vainqueurDuel(S, S.duels[k]); });
      if (joues < (Number(c.nbMots) || 1) && reste && !temps) { if (this.mot(maj, S, S.index || 0)) return db.update("", maj); }
      if (egalites.length && reste && (Number(S.prolongations) || 0) < 3) {
        maj["jeux/indices/prolong"] = true; maj["jeux/indices/prolongations"] = (Number(S.prolongations) || 0) + 1;
        annoncer(maj, "⚖️ Égalité dans " + egalites.length + " duel" + (egalites.length > 1 ? "s" : "") + " : mot décisif !");
        S = Object.assign({}, S, { prolong: true });
        if (this.mot(maj, S, S.index || 0)) return db.update("", maj);
      }
      return this.finir(S);
    },
    finir: function (S) {
      var J = JEUX.indices, maj = {};
      Object.keys(S.duels || {}).forEach(function (k) {
        var d = S.duels[k], v = J.vainqueurDuel(S, d);
        if (!v) v = Math.random() < 0.5 ? d.a : d.b;   /* égalité parfaite après 3 mots décisifs : tirage au sort */
        maj["jeux/indices/duels/" + k + "/vainqueur"] = v;
        maj["jeux/indices/equipes/" + d.a + "/statut"] = v === d.a ? "qualifie" : "elimine";
        maj["jeux/indices/equipes/" + d.b + "/statut"] = v === d.b ? "qualifie" : "elimine";
      });
      terminerJeu("indices", maj);
    },
    juger: function (eid, ok) {
      var S = SJ("indices"), C = S.courant || {}, p = etat.partie || {}, J = JEUX.indices, maj = {};
      if (p.phase === "indices") {
        var r = this.privees(S)[eid]; if (!r) return;
        maj["prive/jeux/indices/rep/" + C.k + "/" + eid + "/ok"] = ok;
        maj["prive/jeux/indices/rep/" + C.k + "/" + eid + "/pts"] = ok ? J.pointsIndice(S, r.niveau) : 0;
      } else {
        var rr = (((S.equipes[eid] || {}).mots) || {})[C.k]; if (!rr || rr.sansReponse) return;
        var nouv = Object.assign({}, rr, { ok: ok, pts: ok ? J.pointsIndice(S, rr.niveau) : 0, jury: true });
        maj["jeux/indices/equipes/" + eid + "/mots/" + C.k] = nouv;
        var S2 = JSON.parse(JSON.stringify(S)); S2.equipes[eid].mots[C.k] = nouv;
        Object.assign(maj, this.totaux(S2));
      }
      db.update("", maj);
    },
    boutons: function (S, p) {
      if (S.etat !== "en_cours" || p.jeu !== "indices") return "";
      var C = S.courant || {}, m = this.motCourant(S), J = JEUX.indices, nbRev = Object.keys(C.reveles || {}).length, self = this;
      var src = p.phase === "indices" ? this.privees(S) : null;
      var lignes = J.actifs(S).map(function (eid) {
        var r = src ? src[eid] : ((S.equipes[eid] || {}).mots || {})[C.k];
        var e = etat.equipes[eid] || {}, txt = !r ? '<span class="note">—</span>' : r.sansReponse ? '<span class="note">pas de réponse</span>' : '« ' + E(r.texte) + ' » <span class="note">(indice ' + r.niveau + ')</span>';
        var etatR = !r || r.sansReponse ? "" : r.ok ? '<span class="ok">✔ ' + r.pts + ' pts</span>' : '<span class="ko">✘ 0</span>';
        var btn = r && !r.sansReponse ? ' <button class="btn btn-petit" data-juger="' + eid + '" data-ok="' + (r.ok ? 0 : 1) + '">' + (r.ok ? "Refuser" : "Accepter") + '</button>' : "";
        return '<tr><td>' + OLY.numEq(e) + '</td><td>' + E(e.nom || "") + '</td><td>' + txt + '</td><td>' + etatR + btn + '</td></tr>';
      }).join("");
      return '<div class="bloc-indices"><div><b>Mot ' + (Number(S.joues) + (p.phase === "indices" ? 1 : 0)) + ' :</b> <span class="mot-secret">' + E(m ? m.mot : "?") + '</span>' +
        (m && m.variantes && m.variantes.length ? ' <span class="note">(acceptés : ' + E(m.variantes.join(" / ")) + ')</span>' : "") +
        ' · indices dévoilés <b>' + nbRev + ' / ' + C.nbIndices + '</b></div>' +
        (m ? '<ol class="note">' + m.indices.slice(0, C.nbIndices).map(function (x, i) { return '<li' + (i < nbRev ? ' style="font-weight:700"' : "") + '>' + E(x) + '</li>'; }).join("") + '</ol>' : "") +
        '<table class="t"><tr><th>N°</th><th>Équipe</th><th>Réponse</th><th>Jury</th></tr>' + lignes + '</table></div>' +
        (p.phase === "indices" ? (nbRev < C.nbIndices ? '<button class="btn btn-or" id="ind-indice">➕ Indice suivant maintenant</button>' : "") + '<button class="btn btn-rose" id="ind-reveler">Révéler le mot</button>' :
         '<button class="btn btn-rose" id="ind-suite">Mot suivant</button>') +
        (S.auto === false ? '<button class="btn btn-vert" id="ind-reprendre">▶ Reprendre l\'enchaînement</button>' : '<button class="btn" id="ind-pause">⏸ Pause après ce mot</button>');
    },
    brancher: function (S, p) {
      var self = this;
      Array.prototype.forEach.call(document.querySelectorAll("[data-juger]"), function (b) {
        b.onclick = function () { self.juger(b.getAttribute("data-juger"), b.getAttribute("data-ok") === "1"); };
      });
      if ($("ind-indice")) $("ind-indice").onclick = function () { self.indiceSuivant(SJ("indices")); };
      if ($("ind-reveler")) $("ind-reveler").onclick = function () { self.reveler(SJ("indices")); };
      if ($("ind-suite")) $("ind-suite").onclick = function () { var C = SJ("indices").courant || {}; envoyes["inext:" + C.lid] = 1; self.suite(SJ("indices")); };
      if ($("ind-pause")) $("ind-pause").onclick = function () { db.set("jeux/indices/auto", false); };
      if ($("ind-reprendre")) $("ind-reprendre").onclick = function () { db.set("jeux/indices/auto", true); };
    }
  };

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
    joueurs: function (S) { var m = S.mortSubite; return m ? (Array.isArray(m) ? m : Object.values(m)) : Object.keys(S.equipes); },
    demarrer: function () {
      var maj = {};
      maj["jeux/face/etat"] = "en_cours"; maj["jeux/face/debut"] = TS; maj["jeux/face/manche"] = 1; maj["jeux/face/qManche"] = 0;
      maj.partie = { phase: "face_intro", jeu: "face", manche: 1 };
      db.update("", maj);
    },
    buzz: function (maj) {
      var S = SJ("face"), c = cfgJ("face"), q = prochaineQuestion("face", S, maj);
      if (!q) { annoncer(maj, "⚠️ Plus de questions disponibles : la finale s'arrête ici."); return this.finir(maj, null); }
      /* annonce « QUESTION N° X » + compte à rebours de 3 s, puis la question */
      maj.partie = { phase: "face_annonce", jeu: "face", qid: q.id, manche: S.manche || 1, numero: (S.qManche || 0) + 1, cle: OLY.idUnique(),
        total: S.mortSubite ? null : Number(c.qParManche), mortSubite: S.mortSubite || null, debut: TS, debutLocal: db.now(), dureeMs: 3000 };
      db.update("", maj);
    },
    lancerQ: function (p) {
      var c = cfgJ("face"), q = etat.questions[p.qid];
      if (!q) return this.buzz({});
      db.set("partie", { phase: "action", jeu: "face", qid: q.id, question: qPub(q), manche: p.manche || 1, numero: p.numero, total: p.total || null, mortSubite: p.mortSubite || null,
        action: { cle: "buzz-" + OLY.idUnique(), type: "buzz", debut: TS, dureeMs: (Number(c.lecture) + Number(c.dureeBuzz)) * 1000, lectureMs: Number(c.lecture) * 1000 } });
    },
    fermerBuzz: function (p) {
      var acts = etat.actionsCourantes || {}, seuil = p.action.debut + (p.action.lectureMs || 0) - 300, S = SJ("face");
      var ordre = this.joueurs(S).filter(function (e) { return acts[e] != null && Number(acts[e]) >= seuil; }).sort(function (a, b) { return acts[a] - acts[b]; });
      if (!ordre.length) return this.reveler(p, null, [], []);
      this.donnerMain(p, ordre, [], 0);
    },
    donnerMain: function (p, ordre, faux, k) {
      var c = cfgJ("face");
      db.set("partie", { phase: "question", jeu: "face", lid: OLY.idUnique(), qid: p.qid, question: p.question, debut: TS, dureeMs: Number(c.dureeReponse) * 1000,
        repondant: ordre[k], ordre: ordre, essai: k, faux: faux, manche: p.manche, numero: p.numero, total: p.total || null, mortSubite: p.mortSubite || null });
    },
    evaluer: function (p, r) {
      var q = etat.questions[p.qid] || {}, ok = !!(r && r.choix === q.reponse), faux = (p.faux ? (Array.isArray(p.faux) ? p.faux : Object.values(p.faux)) : []);
      var ordre = Array.isArray(p.ordre) ? p.ordre : Object.values(p.ordre || {});
      if (ok) return this.reveler(p, p.repondant, faux, ordre);
      faux = faux.concat([p.repondant]);
      if (p.essai + 1 < ordre.length) return this.donnerMain(p, ordre, faux, p.essai + 1);
      this.reveler(p, null, faux, ordre);
    },
    reveler: function (p, gagnant, faux, ordre) {
      var S = SJ("face"), c = cfgJ("face"), q = etat.questions[p.qid] || {}, maj = {}, pts = Number(c.points) || 1, m = S.manche || 1;
      if (gagnant) {
        var st = S.equipes[gagnant] || {};
        maj["jeux/face/equipes/" + gagnant + "/points"] = (Number(st.points) || 0) + pts;
        maj["jeux/face/equipes/" + gagnant + "/justes"] = (Number(st.justes) || 0) + 1;
        maj["jeux/face/equipes/" + gagnant + "/manches/" + m] = (Number((st.manches || {})[m]) || 0) + pts;
        annoncer(maj, "🔔 " + nomEq(gagnant) + " marque " + pts + " point" + (pts > 1 ? "s" : "") + " !");
      }
      maj["jeux/face/qManche"] = (Number(S.qManche) || 0) + 1;
      maj.partie = { phase: "revelation", jeu: "face", qid: p.qid, question: p.question, manche: p.manche, numero: p.numero, total: p.total || null,
        gagnantQ: gagnant || null, faux: faux || [], ordre: ordre || [], reponse: (gagnant || c.reveler) ? q.reponse : null, explication: (gagnant || c.reveler) ? (q.explication || "") : "",
        reveleA: TS, mortSubite: p.mortSubite || null };
      db.update("", maj);
    },
    apres: function (p) {
      var S = SJ("face"), c = cfgJ("face"), maj = {};
      if (S.mortSubite) return p.gagnantQ ? this.finir(maj, p.gagnantQ) : this.buzz(maj);
      if ((Number(S.qManche) || 0) < Number(c.qParManche)) return this.buzz(maj);
      if ((S.manche || 1) < Number(c.manches)) { maj.partie = { phase: "face_manche", jeu: "face", manche: S.manche || 1 }; return db.update("", maj); }
      var eqs = Object.keys(S.equipes), max = Math.max.apply(null, eqs.map(function (e) { return Number(S.equipes[e].points) || 0; }));
      var top = eqs.filter(function (e) { return (Number(S.equipes[e].points) || 0) === max; });
      if (top.length > 1) {
        maj["jeux/face/mortSubite"] = top;
        maj.partie = { phase: "face_manche", jeu: "face", manche: S.manche || 1, mortSubite: top };
        annoncer(maj, "⚖️ Égalité ! Mort subite entre " + top.map(nomEq).join(" et "));
        return db.update("", maj);
      }
      this.finir(maj, top[0]);
    },
    mancheSuivante: function () {
      var S = SJ("face"), p = etat.partie || {}, maj = {};
      if (p.mortSubite || S.mortSubite) maj.partie = { phase: "face_intro", jeu: "face", manche: S.manche || 1, mortSubite: S.mortSubite || p.mortSubite };
      else { maj["jeux/face/manche"] = (S.manche || 1) + 1; maj["jeux/face/qManche"] = 0; maj.partie = { phase: "face_intro", jeu: "face", manche: (S.manche || 1) + 1 }; }
      db.update("", maj);
    },
    finir: function (maj, champion) {
      var S = SJ("face"), eqs = Object.keys(S.equipes).sort(function (a, b) {
        return ((b === champion) - (a === champion)) || ((S.equipes[b].points || 0) - (S.equipes[a].points || 0)) || ((S.equipes[b].justes || 0) - (S.equipes[a].justes || 0));
      });
      eqs.forEach(function (e, i) { maj["jeux/face/equipes/" + e + "/statut"] = ["champion", "deuxieme", "troisieme"][i] || "finaliste"; });
      if (eqs[0]) { maj["jeux/face/champion"] = eqs[0]; annoncer(maj, "🏆 " + nomEq(eqs[0]) + " remporte les Olympiades !"); }
      terminerJeu("face", maj);
    },
    tick: function (p, S) {
      var now = db.now(), c = cfgJ("face");
      if (p.phase === "face_annonce") {
        var d0 = typeof p.debut === "number" ? p.debut : p.debutLocal;
        if (d0 && now > d0 + 3300 && !envoyes["fan:" + p.cle]) { envoyes["fan:" + p.cle] = 1; this.lancerQ(p); }
        return;
      }
      if (p.phase === "action" && p.action && p.action.type === "buzz") {
        var acts = etat.actionsCourantes || {}, tous = this.joueurs(S).every(function (e) { return acts[e] != null; });
        if (!envoyes["fb:" + p.action.cle] && p.action.debut && (tous || now > p.action.debut + p.action.dureeMs + 300)) { envoyes["fb:" + p.action.cle] = 1; this.fermerBuzz(p); }
      } else if (p.phase === "question" && p.repondant) {
        var r = (etat.reponses || {})[p.repondant];
        if (!envoyes["fq:" + p.lid] && (r || (p.debut && now > p.debut + p.dureeMs + 1200))) { envoyes["fq:" + p.lid] = 1; this.evaluer(p, r || null); }
      } else if (p.phase === "revelation" && p.reveleA && !envoyes["fr:" + p.reveleA] && now > p.reveleA + (Number(c.pause) || 5) * 1000) {
        envoyes["fr:" + p.reveleA] = 1; this.apres(p);
      }
    },
    boutons: function (S, p) {
      if (p.jeu !== "face" || S.etat !== "en_cours") return "";
      if (p.phase === "face_intro") return '<button class="btn btn-vert" id="fa-go">▶ Lancer ' + (S.mortSubite ? "la mort subite" : "la manche " + (S.manche || 1)) + '</button>';
      if (p.phase === "face_manche") return '<button class="btn btn-vert" id="fa-suite">▶ ' + (S.mortSubite ? "Préparer la mort subite" : "Manche suivante (étudiants n°" + ((S.manche || 1) + 1) + ")") + '</button>';
      return "";
    },
    brancher: function (S, p) {
      var self = this;
      if ($("fa-go")) $("fa-go").onclick = function () { self.buzz({}); };
      if ($("fa-suite")) $("fa-suite").onclick = function () { self.mancheSuivante(); };
    }
  };


  /* ======================================================= SON (réglages de l'arène) */
  var SOURCES_MUSIQUE = [["generee", "Suspense (générée)"], ["tambours", "Tambours de l'arène (générée)"], ["electro", "Électro sombre (générée)"], ["horloge", "Compte à rebours (générée)"],
    ["fichier", "Mon fichier son/ambiance.mp3"], ["fichier2", "Mon fichier son/ambiance2.mp3"], ["fichier3", "Mon fichier son/ambiance3.mp3"]];
  $("son-source").innerHTML = SOURCES_MUSIQUE.map(function (o) { return '<option value="' + o[0] + '">' + E(o[1]) + '</option>'; }).join("");
  function rendreSon() {
    var s = Object.assign({ musique: true, source: "generee", volMusique: 0.35, volEffets: 0.8, silence: false, boucles: true, volBoucle: 0.6, chant: true }, (etat.config && etat.config.son) || {});
    $("son-musique").checked = !!s.musique; $("son-source").value = s.source; $("son-chant").checked = s.chant !== false;
    $("son-vm").value = s.volMusique; $("son-ve").value = s.volEffets;
    $("son-boucles").checked = s.boucles !== false; $("son-vb").value = s.volBoucle;
    $("son-silence").textContent = s.silence ? "🔊 Rétablir le son" : "🔇 Silence";
    $("son-silence").classList.toggle("btn-rose", !!s.silence);
  }
  function enregistrerSon(maj) {
    var s = Object.assign({ musique: true, source: "generee", volMusique: 0.35, volEffets: 0.8, silence: false, boucles: true, volBoucle: 0.6 }, (etat.config && etat.config.son) || {}, maj);
    db.set("config/son", s);
  }
  $("son-musique").onchange = function () { enregistrerSon({ musique: this.checked }); };
  $("son-source").onchange = function () { enregistrerSon({ source: this.value }); };
  $("son-vm").onchange = function () { enregistrerSon({ volMusique: Number(this.value) }); };
  $("son-ve").onchange = function () { enregistrerSon({ volEffets: Number(this.value) }); };
  $("son-boucles").onchange = function () { enregistrerSon({ boucles: this.checked }); };
  $("son-vb").onchange = function () { enregistrerSon({ volBoucle: Number(this.value) }); };
  $("son-chant").onchange = function () { enregistrerSon({ chant: this.checked }); };
  $("son-test").onclick = function () { enregistrerSon({ test: Date.now() }); };
  $("son-silence").onclick = function () { enregistrerSon({ silence: !((etat.config && etat.config.son) || {}).silence }); };
  $("aff-recompenses").onclick = function () { db.set("partie", { phase: "recompenses" }); };
  /* Podium des 3 vainqueurs (après la finale) : équipe, école et étudiants */
  $("aff-podium").onclick = $("aff-podium2").onclick = function () {
    var S = SJ("face");
    if (!S || S.etat !== "termine" || !S.champion) { alert("Le podium s'affiche une fois la finale terminée : il présente le champion, la 2e et la 3e équipe."); return; }
    db.set("partie", { phase: "podium", debut: TS });
  };

  /* ======================================================= JOKERS */
  var JK = OLY.JOKERS;
  function annoncer(maj, texte) { maj["annonces/" + OLY.idUnique()] = { texte: texte, at: TS }; }
  function nomEq(eid) { var e = (etat.equipes || {})[eid] || {}; return OLY.titreEq(e) + (OLY.affEq(e) ? " (" + OLY.affEq(e) + ")" : ""); }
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
    /* pas d'immunité dans les duels du tournoi : chaque duel doit avoir un seul vainqueur, sinon le tableau se bloque */
    if (!jokersActifs() || estFinale(id) || (JEUX[id] && JEUX[id].duels)) return maj;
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
  /* Jokers du podium : les N premières équipes du jeu reçoivent chacune un joker différent, tiré au sort (cumulable) */
  function nbPodium() { var n = Number((etat.config || {}).jokersPodium); return n >= 1 && n <= 3 ? n : 3; }
  function jokersDuJeu(id) { return Object.keys(etat.jokers || {}).map(function (k) { return etat.jokers[k]; }).filter(function (j) { return j.source === id; }); }
  function tirerJokerFin(id) {
    var S = SJ(id);
    envoyes["jk:" + id + (etat.partie.debutFin || "")] = 1;
    var deja = Object.keys(etat.jokers || {}).map(function (k) { return etat.jokers[k]; }), duJeu = jokersDuJeu(id);
    var rang = duJeu.length;
    if (rang >= nbPodium()) return;
    var cl = OLY.classementJeu(id, S), eid = cl[rang];
    if (!eid) return db.set("partie/jokerAVenir", null);
    var typesJeu = duJeu.map(function (j) { return j.type; }), poids = etat.config && etat.config.jokersPoids;
    var type = OLY.tirerJoker(deja.map(function (j) { return j.type; }), poids);
    if (typesJeu.indexOf(type) >= 0) type = OLY.tirerJoker(typesJeu, poids);
    var def = JK[type], jid = OLY.idUnique(), maj = {};
    maj["jokers/" + jid] = { eid: eid, type: type, source: id, rang: rang + 1, etat: def.mode === "immediat" ? "en_cours" : "dispo", usages: def.usages || 1, tire: TS };
    maj.partie = { phase: "action", jeu: id, action: { cle: "joker-" + jid, type: "joker", debut: TS,
      dureeMs: 0, joker: { jid: jid, eid: eid, type: type, rang: rang + 1, sur: Math.min(nbPodium(), cl.length) } } };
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
    maj["partie/action/resultat"] = texte;
    maj["partie/action/applique"] = true;
    db.update("", maj);
  }
  /* Le jury ferme l'écran du joker quand l'animateur a fini d'expliquer */
  function fermerJoker(cibleForcee) {
    var p = etat.partie || {}, a = p.action;
    if (!a || a.type !== "joker") return;
    var go = function () {
      var pp = etat.partie || {}, jj = pp.jeu, encore = jj && JEUX[jj] && jokersActifs() && jokersDuJeu(jj).length < Math.min(nbPodium(), OLY.classementJeu(jj, SJ(jj)).length);
      db.set("partie", { phase: "fin", jeu: jj, joker: { texte: (pp.action && pp.action.resultat) || "" },
        jokerAVenir: encore || null, jokerSuivant: encore || null, debutFin: encore ? TS : null });
    };
    if (!a.applique) {
      if (cibleForcee) { var m = {}; m["actions/" + a.cle + "/" + a.joker.eid] = cibleForcee; etat.actionsCourantes = Object.assign({}, etat.actionsCourantes, (function () { var o = {}; o[a.joker.eid] = cibleForcee; return o; })()); db.update("", m); }
      finirJoker(p);
      setTimeout(go, 800);
    } else go();
  }
  function moteurJoker(p) {
    var a = p.action, j = a.joker, def = JK[j.type], now = db.now();
    if (envoyes["jkfin:" + a.cle] || !a.debut || a.applique) return;
    if (now < a.debut + 5200) return;
    if (def.cible && def.mode === "immediat") { if ((etat.actionsCourantes || {})[j.eid]) finirJoker(p); return; }
    finirJoker(p);
  }
  function rendreJokerBarre() {
    var p = etat.partie || {}, b = $("joker-barre");
    if (!b) return;
    if (p.phase !== "action" || !p.action || p.action.type !== "joker") { b.className = "joker-barre cache"; b.innerHTML = ""; return; }
    var a = p.action, j = a.joker, def = JK[j.type] || {}, attenteCible = def.cible && def.mode === "immediat" && !a.applique;
    b.className = "joker-barre";
    b.innerHTML = '<b>🃏 Joker « ' + E(def.nom || "") + ' » pour ' + E(nomEq(j.eid)) + '</b> <span class="note">' + E(a.resultat || (attenteCible ? "L'équipe choisit sa cible sur son téléphone…" : "Révélation en cours…")) + '</span>' +
      '<div class="rangee">' + (attenteCible ? '<select id="jkb-cible" class="btn btn-petit"><option value="">Cible : laisser l\'équipe choisir (ou la 1re au classement)</option>' +
        OLY.listeEquipes(etat.equipes).filter(function (e) { return e.id !== j.eid; }).map(function (e) { return '<option value="' + e.id + '">' + E(OLY.numEq(e) + " " + (e.nom || "")) + '</option>'; }).join("") + '</select>' : "") +
      '<button class="btn btn-vert" id="jkb-continuer">▶ Continuer (fermer le joker)</button></div>';
    $("jkb-continuer").onclick = function () { fermerJoker($("jkb-cible") ? $("jkb-cible").value : null); };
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
    $("jk-actifs").checked = jokersActifs(); $("jk-podium").value = String(nbPodium());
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
    $("jk-eq").innerHTML = eqs.map(function (e) { return '<option value="' + e.id + '">' + OLY.numEq(e) + " " + E(e.nom || "") + '</option>'; }).join("");
    $("jk-type").innerHTML = types.filter(function (t) { return JK[t].mode !== "immediat"; }).map(function (t) { return '<option value="' + t + '">' + JK[t].icone + " " + E(JK[t].nom) + '</option>'; }).join("");
    var poids = (etat.config && etat.config.jokersPoids) || {};
    $("jk-poids").innerHTML = types.map(function (t) {
      return '<label class="champ">' + JK[t].icone + " " + E(JK[t].nom) + '<input type="number" min="0" data-poids="' + t + '" value="' + (poids[t] != null ? poids[t] : JK[t].poids) + '"></label>';
    }).join("");
  }
  $("jk-actifs").onchange = function () { db.set("config/jokersActifs", this.checked); };
  $("jk-podium").onchange = function () { db.set("config/jokersPodium", Number(this.value)); };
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

  /* Question en cours (ou à venir pendant les choix), avec la bonne réponse : visible du jury seulement */
  function blocQuestionEnCours(id, S, p) {
    if (p.jeu !== id || S.etat !== "en_cours") return "";
    var qid = p.qid || (p.phase === "action" && p.action && p.action.index != null ? (S.file || [])[p.action.index] : null), q = qid && etat.questions[qid];
    if (!q) return "";
    var avant = !p.qid;
    if (p.indiv && !avant) {
      var nq = Object.keys(S.qi || {}).filter(function (e) { return (S.qi[e] || {}).lid === p.lid; }).length;
      return '<div class="q-console"><div class="note">Question ' + (p.numero || "") + (p.total ? " / " + p.total : "") + ' · niveau ' + E(q.niveau || 1) + '</div>' +
        '<div class="qc-texte">📱 Questions individuelles : ' + nq + ' joueurs, ' + nq + ' questions différentes</div></div>';
    }
    return '<div class="q-console"><div class="note">' + (avant ? "Question à venir (les équipes ne la voient pas encore)" : "Question en cours") +
      (p.numero ? " · n° " + p.numero : "") + (q.module ? " · " + E(q.module) : "") + '</div><div class="qc-texte">' + E(q.question || "") + '</div>' +
      '<div class="qc-options">' + Object.keys(q.options || {}).map(function (L) {
        return '<span class="' + (L === q.reponse ? "bonne" : "") + '"><b>' + L + '</b> ' + E(q.options[L]) + '</span>';
      }).join("") + '</div></div>';
  }
  /* Informations propres à un jeu (formes des Biscuits…) */
  function blocSpecifique(id, S, p) {
    if (id !== "biscuits") return "";
    var pv = priveJ(id), par = {};
    Object.keys(S.equipes).forEach(function (eid) { var f = S.equipes[eid].forme; if (f) (par[f] = par[f] || []).push(eid); });
    if (!Object.keys(par).length) return "";
    return '<div class="q-console"><div class="note">🍪 Formes choisies</div><table class="t"><tr><th>Forme</th><th>Équipes</th><th>Le biscuit casse à la…</th><th>Erreurs permises</th></tr>' +
      JEUX.biscuits.FORMES.map(function (f) {
        var l = par[f.id] || [], m = Number(pv[f.id]) || 2;
        return '<tr><td><b>' + E(f.nom) + '</b></td><td>' + (l.length ? l.map(function (e) { return E(OLY.numEq(etat.equipes[e])); }).join(", ") : '<span class="note">aucune</span>') + '</td>' +
          '<td>' + m + (m === 1 ? "re" : "e") + ' mauvaise réponse</td><td>' + (m - 1) + '</td></tr>';
      }).join("") + '</table></div>';
  }

  /* ---------- rendu du panneau ---------- */
  var LIB_ETAT = { prepare: "Prêt à démarrer", en_cours: "En cours", termine: "Terminé" };
  var etatParam = null;
  function rendreJeu() {
    if (jeuOuvert === "quiz") return;
    if (vueCourante === "phase1" || vueCourante === "phase2") rendrePuces();
    var id = jeuOuvert, J = JEUX[id], S = SJ(id), p = etat.partie || {}, c = cfgJ(id);
    var verrou = !!(S && (S.etat === "en_cours" || S.etat === "prepare"));
    var ep = id + "|" + (S ? S.etat : "");
    if (ep !== etatParam) { etatParam = ep; $("jeu-param").open = !(S && S.etat === "en_cours"); }
    rendreChamps(id, verrou);
    infoJeu(id);
    rendreParticipants(id, verrou);

    var txt = !S ? "Non préparé" : LIB_ETAT[S.etat] + (S.etat === "en_cours" ? (S.auto ? " — enchaînement automatique" : " — pause après cette question") : "");
    $("jeu-etat").innerHTML = '<div class="etat-partie">' + E(J.nom) + ' : <b>' + E(txt) + '</b>' +
      (S && S.file ? " · " + (J.libelleQ || "question").toLowerCase() + " " + (J.fileComplete ? (S.index || 0) + (Number((S.config || {}).maxQuestions) ? " / " + S.config.maxQuestions : "") + " · " + Object.keys(S.pris || {}).length + " questions d'étudiants posées sur " + S.file.length + " disponibles" : Math.min(S.index || 0, S.file.length) + (J.phase === 1 ? " / " + S.file.length : "")) : "") +
      (S && S.etat === "en_cours" && p.jeu === id ? ' · <span id="j-chrono"></span>' : "") +
      (S && S.etat === "en_cours" && (J.phase === 1 || J.limiteTemps) ? ' · temps de jeu restant <b id="j-chrono-jeu"></b>' : "") + '</div>';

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
    if (S) b += '<button class="btn btn-petit cs-rejouer" id="j-rejouer" title="Efface ce jeu et ses points pour le rejouer">↺ Rejouer ce jeu</button>';
    $("jeu-boutons").innerHTML = b;
    if (MOTEURS[id] && S) MOTEURS[id].brancher(S, p);
    if ($("j-rejouer")) $("j-rejouer").onclick = function () {
      if (!confirm("Rejouer « " + J.nom + " » ?\n\nLe jeu en cours ou terminé est effacé, ainsi que tous les points marqués dans ce jeu. Vous pourrez ensuite le préparer à nouveau.")) return;
      var m = {}; m["jeux/" + id] = null; m["prive/jeux/" + id] = null;
      if (p.jeu === id) m.partie = { phase: "lobby" };
      if (id === "carrousel") m.carrRep = null; if (id === "pont") m.pontRep = null; if (id === "inseparables") m.insepRep = null; if (id === "indices") m.indicesRep = null; if (id === "escalier") m.escalierSecu = null;
      Object.keys(envoyes).forEach(function (k) { delete envoyes[k]; });
      db.update("", m);
    };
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
          return '<tr><td>' + (i + 1) + '</td><td>' + OLY.numEq(e) + '</td><td>' + E(e.nom || "") + '</td>' +
            J.detailTable(S, eid, etat.equipes).map(function (x) { return '<td>' + E(x) + '</td>'; }).join("") +
            (J.aScore ? '<td><b>' + J.score(S.equipes[eid], S) + '</b></td><td>' + n100[eid] + '</td><td>' + (bf[eid] ? '<span class="ok">+' + bf[eid] + '</span>' : '—') + '</td><td><b>' + (n100[eid] + (bf[eid] || 0)) + '</b></td>' : "") + '<td>' + d + '</td></tr>';
        }).join("") + '</table>';
    } else $("jeu-suivi").innerHTML = '<p class="note">Réglez le jeu puis cliquez sur « Préparer le jeu » : l\'arène affiche l\'écran de départ.</p>';
    if (S && S.equipes) $("jeu-suivi").innerHTML = blocQuestionEnCours(id, S, p) + blocSpecifique(id, S, p) + $("jeu-suivi").innerHTML;
    majChronoJeu();
  }

  /* ======================================================= FIN DE PHASE 1 ET TOURNOI */
  var MSG_CHANCE = "Équipes éliminées : ce n'est pas fini ! Une compétition de repêchage entre toutes les équipes éliminées aura lieu dans peu de temps. La meilleure rejoindra les finalistes. Restez prêtes !";
  function T() { return (etat.config || {}).tournoi || {}; }
  function elimMap() { return (etat.config || {}).elim || {}; }
  $("aff-final-p1").onclick = function () { db.set("partie", { phase: "classement", qualifies: false, titre: "Classement final de la phase 1" }); };
  $("elim-allumer").onclick = function () {
    var n = Math.max(2, Number($("elim-restantes").value) || Number(R().qualifies) || 16);
    var ordre = OLY.classement(etat.equipes, etat.resultats, etat.jeux).map(function (e) { return e.id; });
    if (n >= ordre.length) { alert("Le nombre d'équipes restantes doit être inférieur au nombre d'équipes (" + ordre.length + ")."); return; }
    db.update("", { "config/qualifies": n, partie: { phase: "elimination", etape: "allume", ordre: ordre, restantes: n, intervalle: Math.max(0.5, Number($("elim-intervalle").value) || 1.5) } });
  };
  $("elim-eteindre").onclick = function () {
    var p = etat.partie || {};
    if (p.phase !== "elimination") { alert("Cliquez d'abord sur « Afficher les dalles »."); return; }
    if (p.etape === "extinction") { alert("L'extinction est déjà lancée."); return; }
    var ordre = p.ordre || [], n = Number(p.restantes) || 16, maj = {}, sauvees = {};
    if (Object.keys(T()).length && !confirm("Un tournoi existe déjà. Le remplacer par les équipes restantes de cette élimination ?")) return;
    if (jokersActifs()) ordre.slice(n).forEach(function (e) {
      var im = jokerDispo(e, "immunite");
      if (im) { sauvees[e] = true; consommer(maj, im); annoncer(maj, "🛡️ " + nomEq(e) + " est sauvée de l'élimination grâce à son immunité !"); }
    });
    var restantes = ordre.slice(0, n).concat(ordre.slice(n).filter(function (e) { return sauvees[e]; }));
    var elim = {};
    ordre.slice(n).forEach(function (e) { if (!sauvees[e]) elim[e] = "phase1"; });
    maj["partie/etape"] = "extinction"; maj["partie/debut"] = TS; maj["partie/sauvees"] = sauvees;
    maj["config/elim"] = elim;
    maj["config/sauvees"] = Object.assign({}, (etat.config || {}).sauvees || {}, sauvees);
    maj["config/tournoi"] = { qualifiees: restantes, tours: null, repeche: null };
    db.update("", maj);
  };
  $("aff-chance").onclick = function () { var t = $("msg-chance").value.trim() || MSG_CHANCE; db.set("partie", { phase: "message", message: t, style: "chance" }); };
  $("aff-lobby2").onclick = function () { db.set("partie", { phase: "lobby", phase2: true }); };
  $("aff-tournoi").onclick = $("tr-afficher").onclick = function () { db.set("partie", { phase: "tournoi", debut: TS }); };

  /* --- gestion du tableau --- */
  function ecrireTours(tours) { return db.set("config/tournoi/tours", tours.map(function (t) { return { jeu: t.jeu || "", matchs: t.matchs.map(function (m) { return { a: m.a || "", b: m.b || "", v: m.v || "" }; }) }; })); }
  /* Tirage au sort sans face-à-face entre deux équipes de la même école (si c'est possible) */
  function melangerSansMemeEcole(l) {
    var ec = function (e) { return OLY.ecoleEquipe(etat.equipes[e] || {}); }, meilleur = null, mScore = 1e9;
    for (var essai = 0; essai < 4000; essai++) {
      var x = l.slice();
      for (var i = x.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = x[i]; x[i] = x[j]; x[j] = t; }
      var conflits = 0;
      for (var k = 0; k + 1 < x.length; k += 2) if (ec(x[k]) && ec(x[k]) === ec(x[k + 1])) conflits++;
      if (conflits < mScore) { mScore = conflits; meilleur = x; }
      if (!conflits) break;
    }
    return meilleur || l;
  }
  function apparier(l, mode) {
    l = l.slice();
    if (mode === "hasard") l = melangerSansMemeEcole(l);
    var m = [], n = l.length;
    if (mode === "classement") { for (var i = 0; i < Math.floor(n / 2); i++) m.push({ a: l[i], b: l[n - 1 - i], v: "" }); }
    else for (var k = 0; k + 1 < n; k += 2) m.push({ a: l[k], b: l[k + 1], v: "" });
    return m;
  }
  function equipesDuTour(i) {
    var tours = OLY.toursTournoi(T());
    if (i === 0) {
      var cl = OLY.classement(etat.equipes, etat.resultats, etat.jeux).map(function (e) { return e.id; }), q = (T().qualifiees ? (Array.isArray(T().qualifiees) ? T().qualifiees : Object.values(T().qualifiees)) : []);
      return cl.filter(function (e) { return q.indexOf(e) >= 0; });
    }
    return OLY.gagnantsTour(tours[i - 1]).filter(Boolean);
  }
  var JEUX_TOUR = OLY.JEUX_TOUR;
  function creerTour(i, mode) {
    var tours = OLY.toursTournoi(T()), l = equipesDuTour(i);
    if (l.length < 2 || l.length % 2) { alert("Il faut un nombre pair d'équipes (actuellement " + l.length + ")."); return; }
    var t = { jeu: (tours[i] && tours[i].jeu) || JEUX_TOUR[i] || "", matchs: apparier(l, mode) };
    if (tours[i] && tours[i].matchs.some(function (m) { return m.v; }) && !confirm("Des vainqueurs sont déjà désignés pour ce tour. Refaire les face-à-face ?")) return;
    tours = tours.slice(0, i); tours[i] = t;
    var el = Object.assign({}, elimMap());
    Object.keys(el).forEach(function (e) { if (el[e] !== "phase1" && Number(String(el[e]).replace("tour", "")) >= i) delete el[e]; });
    db.update("", { "config/elim": el }).then(function () { return ecrireTours(tours); });
  }
  function fixerVainqueurs(liste) {
    var tours = OLY.toursTournoi(T()), el = Object.assign({}, elimMap()), iMax = 0;
    liste.forEach(function (x) {
      var i = x[0], m = tours[i].matchs[x[1]], v = x[2];
      [m.a, m.b].forEach(function (e) { if (e && el[e] === "tour" + i) delete el[e]; });
      m.v = v || "";
      if (v) { var perdant = v === m.a ? m.b : m.a; if (perdant) el[perdant] = "tour" + i; }
      iMax = Math.max(iMax, i);
    });
    tours = tours.slice(0, iMax + 1);   /* les tours suivants sont à refaire */
    var maj = { "config/elim": el, "config/tournoi/tours": tours.map(function (t) { return { jeu: t.jeu || "", matchs: t.matchs.map(function (m) { return { a: m.a || "", b: m.b || "", v: m.v || "" }; }) }; }) };
    return db.update("", maj);
  }
  function fixerVainqueur(i, k, v) { return fixerVainqueurs([[i, k, v]]); }
  OLY.fixerVainqueurTournoi = fixerVainqueur;
  $("tr-depuis-classement").onclick = function () {
    var n = Math.max(2, Number(R().qualifies) || 16), cl = OLY.classement(etat.equipes, etat.resultats, etat.jeux).map(function (e) { return e.id; });
    if (!confirm("Créer le tournoi avec les " + n + " premières équipes du classement ? (le nombre se règle dans « équipes restantes »)")) return;
    var el = {}; cl.slice(n).forEach(function (e) { el[e] = "phase1"; });
    db.update("", { "config/tournoi": { qualifiees: cl.slice(0, n), tours: null, repeche: null }, "config/elim": el });
  };
  $("tr-raz").onclick = function () { if (confirm("Effacer le tableau du tournoi (face-à-face, vainqueurs, repêchage) et les éliminations ?")) db.update("", { "config/tournoi": null, "config/elim": null }); };
  var cleTournoi = "";
  function rendreTournoi() {
    var t = T(), tours = OLY.toursTournoi(t), q = equipesDuTour(0), el = elimMap(), cle = JSON.stringify([t, el, Object.keys(etat.equipes).length]);
    if (cle === cleTournoi) return;
    cleTournoi = cle;
    var nomE = function (e) { var x = etat.equipes[e] || {}; return e ? OLY.numEq(x) + " " + (x.nom || "") : "—"; };
    var opt = function (l, v) { return '<option value="">—</option>' + l.map(function (e) { return '<option value="' + e + '"' + (e === v ? " selected" : "") + '>' + E(nomE(e)) + '</option>'; }).join(""); };
    var h = '<h3>Équipes du tournoi (' + q.length + ')</h3>' + (q.length ? '<p class="note">' + q.map(function (e) { return E(OLY.numEq(etat.equipes[e] || {})); }).join(" · ") + '</p>' : '<p class="note">Pas encore d\'équipes : utilisez la salle des dalles (Pilotage) ou « Reprendre les N premières du classement ».</p>');
    tours.forEach(function (tr, i) {
      var l = equipesDuTour(i), jeuSel = '<select class="btn btn-petit" data-trjeu="' + i + '"><option value="">jeu à définir</option>' + ORDRE.filter(function (id) { return JEUX[id].phase === 2; }).map(function (id) { return '<option value="' + id + '"' + (tr.jeu === id ? " selected" : "") + '>' + E(JEUX[id].nom) + '</option>'; }).join("") + '</select>';
      h += '<div class="tr-tour"><h3>' + E(OLY.nomTour(tr.matchs.length * 2)) + ' ' + jeuSel + '</h3>' +
        '<div class="rangee"><button class="btn btn-petit" data-trnouv="' + i + '" data-mode="hasard">🎲 Tirage au sort (écoles séparées)</button><button class="btn btn-petit" data-trnouv="' + i + '" data-mode="classement">1re contre dernière</button><button class="btn btn-petit" data-trnouv="' + i + '" data-mode="ordre">Dans l\'ordre du tableau</button></div>' +
        tr.matchs.map(function (m, k) {
          return '<div class="tr-match"><span class="tr-n">' + (k + 1) + '</span><div class="tr-sel"><select class="btn btn-petit" data-trsel="' + i + ',' + k + ',a">' + opt(l, m.a) + '</select><b>contre</b><select class="btn btn-petit" data-trsel="' + i + ',' + k + ',b">' + opt(l, m.b) + '</select></div>' +
            '<div class="tr-v"><span class="note">vainqueur :</span>' + [m.a, m.b].map(function (e) { return e ? '<button class="btn btn-petit' + (m.v === e ? " btn-vert" : "") + '" data-trv="' + i + ',' + k + ',' + e + '">' + E(OLY.numEq(etat.equipes[e] || {})) + '</button>' : ""; }).join("") +
            (m.v ? '<button class="btn btn-petit" data-trv="' + i + ',' + k + '," title="Annuler">↺</button>' : "") + '</div></div>';
        }).join("") + '</div>';
    });
    var n = tours.length, dernier = tours[n - 1];
    if (!n && q.length >= 2) h += '<div class="rangee" style="margin-top:8px"><b>Créer les ' + E(OLY.nomTour(q.length)) + ' :</b><button class="btn btn-petit btn-or" data-trnouv="0" data-mode="hasard">🎲 tirage au sort (jamais deux équipes de la même école)</button><button class="btn btn-petit" data-trnouv="0" data-mode="classement">1re contre dernière</button></div>';
    if (dernier && OLY.tourComplet(dernier) && dernier.matchs.length > 2) {
      var w = OLY.gagnantsTour(dernier).length;
      h += '<div class="rangee" style="margin-top:8px"><b>Créer les ' + E(OLY.nomTour(w)) + ' :</b><button class="btn btn-petit btn-or" data-trnouv="' + n + '" data-mode="ordre">dans l\'ordre du tableau</button><button class="btn btn-petit" data-trnouv="' + n + '" data-mode="hasard">🎲 au hasard</button></div>';
    }
    var elims = Object.keys(el).filter(function (e) { return el[e]; });
    h += '<h3>Repêchage (Pont de verre)</h3><div class="rangee"><select class="btn btn-petit" id="tr-repeche">' + opt(elims.concat(t.repeche && elims.indexOf(t.repeche) < 0 ? [t.repeche] : []), t.repeche || "") + '</select><span class="note">' + elims.length + ' équipe(s) éliminée(s) peuvent jouer le repêchage.</span></div>';
    var fin = OLY.finalistes(t);
    h += '<h3>Finale à 3</h3><p>' + (fin.length ? fin.map(function (e) { return '<b>' + E(nomE(e)) + '</b>'; }).join(" · ") : '<span class="note">Les finalistes apparaîtront ici.</span>') + '</p>';
    $("tr-contenu").innerHTML = h;
    var all = function (sel, f) { Array.prototype.forEach.call($("tr-contenu").querySelectorAll(sel), f); };
    all("[data-trnouv]", function (b) { b.onclick = function () { creerTour(Number(b.getAttribute("data-trnouv")), b.getAttribute("data-mode")); }; });
    all("[data-trv]", function (b) { b.onclick = function () { var x = b.getAttribute("data-trv").split(","); fixerVainqueur(Number(x[0]), Number(x[1]), x[2]); }; });
    all("[data-trsel]", function (s) {
      s.onchange = function () {
        var x = s.getAttribute("data-trsel").split(","), tours2 = OLY.toursTournoi(T()), m = tours2[Number(x[0])].matchs[Number(x[1])];
        m[x[2]] = s.value; m.v = "";
        var vus = {}, doublon = false;
        tours2[Number(x[0])].matchs.forEach(function (mm) { [mm.a, mm.b].forEach(function (e) { if (e) { if (vus[e]) doublon = true; vus[e] = 1; } }); });
        if (doublon) alert("Attention : une équipe apparaît dans deux face-à-face.");
        ecrireTours(tours2.slice(0, Number(x[0]) + 1));
      };
    });
    all("[data-trjeu]", function (s) { s.onchange = function () { db.set("config/tournoi/tours/" + s.getAttribute("data-trjeu") + "/jeu", s.value); }; });
    if ($("tr-repeche")) $("tr-repeche").onchange = function () { db.set("config/tournoi/repeche", this.value || null); };
  }
  /* Résultats des jeux reportés automatiquement dans le tableau */
  function syncTournoi() {
    var t = T(), cur = OLY.tourEnCours(t);
    if (cur) {
      var lot = [];
      cur.tour.matchs.forEach(function (m, k) {
        if (m.v || !m.a || !m.b) return;
        ORDRE.filter(function (id) { return JEUX[id].phase === 2 && id !== "pont" && id !== "face"; }).forEach(function (id) {
          var S = SJ(id); if (!S || !S.equipes || !S.equipes[m.a] || !S.equipes[m.b] || envoyes["trs:" + cur.index + k + m.a + m.b]) return;
          var sa = S.equipes[m.a].statut, sb = S.equipes[m.b].statut;
          if (sa === "qualifie" && sb === "elimine") { envoyes["trs:" + cur.index + k + m.a + m.b] = 1; lot.push([cur.index, k, m.a]); }
          else if (sb === "qualifie" && sa === "elimine") { envoyes["trs:" + cur.index + k + m.a + m.b] = 1; lot.push([cur.index, k, m.b]); }
        });
      });
      if (lot.length) fixerVainqueurs(lot);
    }
    /* tour terminé : le suivant se crée tout seul, dans l'ordre du tableau (jusqu'aux demi-finales) */
    var tours = OLY.toursTournoi(t), der = tours[tours.length - 1];
    if (der && OLY.tourComplet(der) && der.matchs.length > 2 && !envoyes["trauto:" + tours.length + JSON.stringify(OLY.gagnantsTour(der))]) {
      envoyes["trauto:" + tours.length + JSON.stringify(OLY.gagnantsTour(der))] = 1;
      creerTour(tours.length, "ordre");
    }
    var P = SJ("pont");
    if (P && P.etat === "termine" && P.gagnant && !t.repeche && !envoyes["trp:" + P.gagnant]) { envoyes["trp:" + P.gagnant] = 1; db.set("config/tournoi/repeche", P.gagnant); }
  }
  /* Participants proposés : tour en cours (duels), éliminées (repêchage), finalistes (finale) */
  function participantsTournoi(id) {
    var t = T();
    if (id === "pont") { var el = elimMap(), l = Object.keys(el).filter(function (e) { return el[e] && etat.equipes[e]; }); return l.length >= 2 ? l : null; }
    if (id === "face") { var f = OLY.finalistes(t); return f.length >= 2 ? f : null; }
    var cur = OLY.tourEnCours(t);
    if (cur && JEUX[id].phase === 2) { var l2 = []; cur.tour.matchs.forEach(function (m) { if (m.a) l2.push(m.a); if (m.b) l2.push(m.b); }); return l2.length >= 2 ? l2 : null; }
    return null;
  }
  /* Ordre des duels : a1, a2, … puis …, b2, b1 (le moteur oppose i et n-1-i) */
  function ordreDuels(eids) {
    var cur = OLY.tourEnCours(T());
    if (!cur) return eids;
    var A = [], B = [];
    cur.tour.matchs.forEach(function (m) { if (eids.indexOf(m.a) >= 0 && eids.indexOf(m.b) >= 0) { A.push(m.a); B.unshift(m.b); } });
    return A.length * 2 === eids.length ? A.concat(B) : eids;
  }

  /* ======================================================= PRÉSENTATIONS */
  etat.pres = {}; etat.deroule = null;
  function ouvrirOnglet(id) {
    var ph = jeuxPhase(2).indexOf(id) >= 0 && jeuxPhase(1).indexOf(id) < 0 ? 2 : (JEUX[id] && JEUX[id].phase === 2 && jeuxPhase(1).indexOf(id) < 0 ? 2 : 1);
    if (vueCourante !== "phase" + ph) ouvrirVue("phase" + ph);
    if (jeuOuvert !== id) {
      jeuOuvert = id; cleChamps = ""; cleParticipants = ""; clePuces = "";
      $("o-quiz").classList.toggle("cache", id !== "quiz"); $("o-jeu").classList.toggle("cache", id === "quiz");
      rendrePuces(); rendreJeu();
    }
  }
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
    pause: ["Aller à la pause", function () { ouvrirVue("ecran"); $("pause-raison").focus(); }],
    palmares: ["▶ Afficher", function () { $("aff-recompenses").click(); }],
    equipes: ["Ouvrir", function () { ouvrirVue("equipes"); }],
    presentations: ["Ouvrir", function () { ouvrirVue("pres"); }],
    reglages: ["Ouvrir", function () { ouvrirVue("reglages"); }],
    questions: ["Ouvrir", function () { ouvrirVue("questions"); }],
    affiche: ["▶ Afficher", function () { afficherEcran("affiche-debut"); }],
    afficheFin: ["▶ Afficher", function () { afficherEcran("affiche-fin"); }],
    finalp1: ["▶ Afficher", function () { $("aff-final-p1").click(); }],
    dalles: ["Aller aux dalles", function () { ouvrirVue("phase1"); $("elim-restantes").scrollIntoView({ block: "center" }); }],
    chance: ["▶ Afficher", function () { $("aff-chance").click(); }],
    lobby2: ["▶ Afficher", function () { $("aff-lobby2").click(); }],
    tournoi: ["Ouvrir", function () { ouvrirVue("phase2"); }],
    tableau: ["▶ Afficher", function () { $("aff-tournoi").click(); }]
  };
  function actionEtape(a) {
    if (!a) return null;
    var m = String(a).split(":");
    if (m[0] === "regles" && JEUX[m[1]]) return ["📖 Présenter", function () { lancerPresentation("regles", m[1]); }];
    if (m[0] === "jeu" && JEUX[m[1]]) return ["Ouvrir le jeu", function () { ouvrirOnglet(m[1]); }];
    return ACTIONS[m[0]] || null;
  }
  function derouleDefaut() {
    var n = 0, l = [];
    function e(g, t, a) { l.push({ id: "d" + (++n), groupe: g, texte: t, action: a || "" }); }
    var G1 = "Avant le jour J", G2 = "Installation (le matin)", G3 = "Accueil des équipes", G4 = "Phase 1", G5 = "Fin de la phase 1",
        G6 = "Phase 2 — le tournoi", G7 = "Repêchage", G8 = "Finale", G9 = "Clôture";
    e(G1, "Republier les règles Firebase (après chaque mise à jour)");
    e(G1, "Importer la banque de questions (CSV)", "questions");
    e(G1, "Importer la banque de mots du jeu des Indices (CSV)", "questions");
    e(G1, "Déposer les musiques son/soleil.mp3 et son/carrousel.mp3 (facultatif)");
    e(G1, "Créer les équipes par école et imprimer les cartes avec les codes", "equipes");
    e(G1, "Vérifier l'en-tête (logos) et les titres", "reglages");
    e(G1, "Relire la présentation générale et les règles des jeux", "presentations");
    e(G1, "Faire une répétition complète avec les équipes virtuelles");
    e(G2, "Brancher le vidéoprojecteur (écran étendu) et la télécommande");
    e(G2, "Ouvrir l'arène, la passer en plein écran (F11)", "arene");
    e(G2, "Cliquer sur « Activer le son » sur l'arène et régler le volume");
    e(G2, "Ouvrir la surveillance (second écran ou collègue du jury)", "surveillance");
    e(G2, "Vérifier la connexion Internet de la salle");
    e(G2, "Remettre la partie à zéro après les essais (Réglages → Nouvelle partie)", "reglages");
    e(G3, "Afficher la salle d'attente (QR code)", "lobby");
    e(G3, "Distribuer les cartes (équipe et code) aux équipes");
    e(G3, "Présentation générale", "ouverture");
    e(G3, "Vérifier que toutes les équipes sont connectées", "lobby");
    ["soleil", "battle", "billes", "carrousel"].forEach(function (id) {
      e(G4, "Règles : " + JEUX[id].nom, "regles:" + id);
      e(G4, "Jouer : " + JEUX[id].nom, "jeu:" + id);
    });
    e(G5, "Afficher le classement final de la phase 1", "finalp1");
    e(G5, "Lancer la pause (durée et raison)", "pause");
    e(G5, "Salle des dalles : afficher puis éteindre les équipes éliminées", "dalles");
    e(G5, "Message « seconde chance » pour les équipes éliminées", "chance");
    e(G5, "Déconnecter les équipes éliminées (onglet Équipes → sélection « éliminées » → 🔌)", "equipes");
    e(G5, "Salle d'attente de la phase 2 : reconnexion des qualifiées", "lobby2");
    e(G6, "Tirage des face-à-face (onglet Tournoi) et affichage du tableau", "tournoi");
    e(G6, "Règles : Tir à la corde", "regles:corde");
    e(G6, "Jouer : Tir à la corde (16 → 8) — le tableau se met à jour", "jeu:corde");
    e(G6, "Tour suivant (8 → 4) : créer le tour dans l'onglet Tournoi", "tournoi");
    e(G6, "Règles : Les Indices", "regles:indices");
    e(G6, "Jouer : Les Indices (8 → 4) — le tableau se met à jour", "jeu:indices");
    e(G6, "Tour suivant (4 → 2) : créer les demi-finales dans l'onglet Tournoi", "tournoi");
    e(G6, "Règles : L'Escalier", "regles:escalier");
    e(G6, "Jouer : L'Escalier (4 → 2) — le tableau se met à jour", "jeu:escalier");
    e(G6, "Afficher le tableau du tournoi", "tableau");
    e(G7, "Redonner l'accès aux équipes éliminées (nouvelles cartes si besoin)", "equipes");
    e(G7, "Règles : Pont de verre", "regles:pont");
    e(G7, "Jouer : Pont de verre (l'équipe repêchée rejoint la finale)", "jeu:pont");
    e(G8, "Afficher le tableau : les 3 finalistes", "tableau");
    e(G8, "Règles : la finale au buzzer", "regles:face");
    e(G8, "Jouer la finale (3 manches, une par étudiant)", "jeu:face");
    e(G9, "Afficher le palmarès", "palmares");
    e(G9, "Remise des prix et photo de groupe");
    e(G9, "Noter ou photographier le classement final", "classement");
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
    $("info-mode").textContent = db.mode === "demo" ? "Mode démo" : "";
    var vueSauvee = null; try { vueSauvee = localStorage.getItem("oly_vue_console"); } catch (e) {}
    ouvrirVue(VUES[vueSauvee] ? vueSauvee : (VUES.classe ? "classe" : "phase1"));
    if (OLY.classeConsoleDemarrer) OLY.classeConsoleDemarrer();
    /* demandes d'assistance des téléphones : pastille rouge sur le bouton Surveillance */
    db.on("surveillance", function (v) {
      var n = 0; Object.keys(v || {}).forEach(function (eid) { if ((v[eid] || {}).aide) n++; });
      var b = $("ouvrir-surveillance"); if (!b) return;
      b.textContent = n ? "🆘 " + n : "🕵️"; b.classList.toggle("btn-alerte-aide", !!n);
      b.title = n ? n + " demande" + (n > 1 ? "s" : "") + " d'assistance : ouvrez la surveillance" : "Surveillance des téléphones";
    });
    db.on("affiches", function (v) { etat.affiches = v || {}; rendreAffiches(); });

    db.on("config", function (v) {
      var premier = etat.config === null;
      etat.config = v;
      try { majBoutonTheme(v && v.theme); } catch (e) {}
      if (!v) { var d = OLY.reglages({}); d.qualifies = 16; delete d.dureeParDefaut; db.set("config", d); return; }
      var ae = document.activeElement;
      if (premier || !ae || !((ae.id && ae.id.indexOf("r-") === 0) || ae.hasAttribute("data-zone"))) remplirReglages();
      rendreSon(); rendreJokers(); rendreEquipes(); rendreTournoi(); syncTournoi(); if (etat.deroule) rendreEtapeCourante();
      clePuces = ""; if (vueCourante === "phase1" || vueCourante === "phase2") rendrePuces();
      if (document.activeElement !== $("elim-restantes")) $("elim-restantes").value = Number(R().qualifies) || 16;
      if (!$("msg-chance").value) $("msg-chance").value = MSG_CHANCE;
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
    db.on("jeux", function (v) { etat.jeux = v || {}; majDynamique(); rendreJeu(); syncTournoi(); });
    db.on("prive/jeux", function (v) { etat.priveJeux = v || {}; });
    db.on("pontRep", function (v) { etat.pontRep = v || {}; });
    db.on("insepRep", function (v) { etat.insepRep = v || {}; });
    db.on("carrRep", function (v) { etat.carrRep = v || {}; });
    db.on("escalierSecu", function (v) { etat.escalierSecu = v || {}; });
    db.on("prive/mots", function (v) { etat.mots = v || {}; var n = Object.keys(etat.mots).length; $("info-mots").textContent = n ? n + " mots dans la banque" : "aucun mot"; rendreJeu(); });
    db.on("indicesRep", function (v) { etat.indicesRep = v || {}; if (jeuOuvert === "indices") rendreJeu(); });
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
      rendrePilotage(); rendreJeu(); rendrePresBarre(); rendreJokerBarre();
    });
  }).catch(function (e) {
    bloquer('<h1>Connexion impossible</h1><p class="ko">' + E(e.message) + '</p><p>Vérifiez la configuration dans js/config.js (voir LISEZMOI).</p>');
  });
})();
