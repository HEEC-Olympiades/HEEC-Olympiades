/* =========================================================================
   Outils communs : équipes, questions (CSV), calcul des résultats
   ========================================================================= */
(function () {
  "use strict";
  var OLY = window.OLY;

  OLY.reglages = function (configBase) {
    var r = Object.assign({}, window.OLY_REGLAGES || {}, configBase || {});
    if (!Array.isArray(r.bonusVitesse)) r.bonusVitesse = String(r.bonusVitesse || "").split(/[,; ]+/).filter(Boolean).map(Number);
    r.nbEquipes = Math.max(2, Math.min(OLY.CLASSE ? 80 : 40, Number(r.nbEquipes) || 24));
    return r;
  };

  OLY.idEquipe = function (n) { return "e" + (n < 10 ? "0" : "") + n; };
  OLY.num3 = function (n) { return ("00" + n).slice(-3); };
  /* Étiquette courte d'une équipe : sigle par école (HEEC001…) ou numéro 001 */
  OLY.numEq = function (e) { e = e || {}; return e.sigle || OLY.num3(e.num || 0); };
  /* Logos des écoles (dossier img/ecoles) et liste des écoles saisie dans la console */
  OLY.LOGOS = { HEEC: "img/ecoles/HEEC.png", ENCG: "img/ecoles/ENCG.jpg", FEGM: "img/ecoles/FEGM.jpg", FEGK: "img/ecoles/FEGK.jpg" };
  OLY.logoPrefixe = function (pref) { var l = OLY.LOGOS[String(pref || "").toUpperCase()]; return l ? (OLY.BASE || "") + l : null; };
  OLY.logoEquipe = function (e) { var m = String((e && e.sigle) || "").match(/^[A-Za-z]+/); return m ? OLY.logoPrefixe(m[0]) : null; };
  /* Indices : instant où le dernier indice est apparu (heure serveur, sinon heure de la console) */
  OLY.dernierIndiceA = function (C) {
    C = C || {}; var r = C.reveles || {}, l = C.revelesLocal || {}, n = Math.max(Object.keys(r).length, Object.keys(l).length), i = n - 1;
    if (i < 0) return null;
    return typeof r[i] === "number" ? r[i] : (typeof l[i] === "number" ? l[i] : null);
  };
  OLY.motifMot = function (C) {
    if (!C || !C.motif) return "";
    return '<span class="motif-mot">' + String(C.motif).split("").map(function (ch) { return ch === "_" ? "<i></i>" : ch === " " ? "<b class=\"esp\"></b>" : "<b>" + OLY.echap(ch) + "</b>"; }).join("") + '</span>';
  };
  OLY.membres = function (e) { var m = e && e.membres; return !m ? [] : (Array.isArray(m) ? m : Object.keys(m).sort().map(function (k) { return m[k]; })).filter(Boolean); };
  OLY.ecoleEquipe = function (e) { if (!e) return ""; if (e.ecole) return e.ecole; var m = String(e.sigle || "").match(/^[A-Za-z]+/); return m ? m[0].toUpperCase() : ""; };
  /* Nom choisi par l'équipe (vide si c'est le nom par défaut : nom de l'école ou « Équipe n ») */
  OLY.nomChoisi = function (e) { e = e || {}; var n = String(e.nom || "").trim(); return n && n !== e.ecole && !/^Équipe \d+$/.test(n) ? n : ""; };
  /* Nom mis en valeur : le nom choisi par l'équipe (sinon son code) */
  OLY.titreEq = function (e) { e = e || {}; return OLY.nomChoisi(e) || OLY.numEq(e); };
  /* Affiliation, en petit : le code de l'équipe (ENCG004, HEEC001…) quand elle a choisi un nom */
  OLY.affEq = function (e) {
    e = e || {};
    if (!OLY.nomChoisi(e) || (OLY.CLASSE && !e.sigle)) return "";
    return OLY.numEq(e);
  };
  /* Étiquette en ligne : nom en avant, affiliation en petit */
  OLY.etiquetteEq = function (e) {
    var E2 = OLY.echap || function (x) { return x; }, a = OLY.affEq(e);
    return '<b class="et-nom">' + E2(OLY.titreEq(e)) + '</b>' + (a ? ' <small class="et-aff">' + E2(a) + '</small>' : "");
  };
  OLY.ecolesConfig = function (config) {
    var txt = (config && config.ecoles) || "";
    return String(txt).split(/\n/).map(function (l) { return l.split("|").map(function (x) { return x.trim(); }); })
      .filter(function (c) { return c[0]; })
      .map(function (c) { var pref = (c[1] || c[0].replace(/[^A-Za-z]/g, "").slice(0, 4)).toUpperCase().replace(/\s+/g, ""); return { nom: c[0], prefixe: pref, n: Number(c[2]) || 0, logo: OLY.logoPrefixe(pref) }; });
  };
  OLY.echap = function (s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };
  OLY.formatTemps = function (ms) {
    if (ms == null || isNaN(ms)) return "—";
    return (Math.max(0, ms) / 1000).toFixed(2).replace(".", ",") + " s";
  };

  /* Liste triée des équipes à partir de l'objet stocké */
  OLY.listeEquipes = function (equipes) {
    return Object.keys(equipes || {}).sort().map(function (id) {
      return Object.assign({ id: id }, equipes[id]);
    });
  };
  OLY.enLigne = function (eq) { return !!(eq && eq.vu && OLY.db.now() - eq.vu < 12000); };

  /* ------------------------------------------------------------ CSV */
  function lireCSV(texte) {
    texte = texte.replace(/^﻿/, "");
    var premiere = texte.split(/\r?\n/)[0] || "";
    var sep = (premiere.split(";").length >= premiere.split(",").length) ? ";" : ",";
    var lignes = [], ligne = [], champ = "", guill = false;
    for (var i = 0; i < texte.length; i++) {
      var c = texte[i];
      if (guill) {
        if (c === '"') { if (texte[i + 1] === '"') { champ += '"'; i++; } else guill = false; }
        else champ += c;
      } else if (c === '"') guill = true;
      else if (c === sep) { ligne.push(champ); champ = ""; }
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && texte[i + 1] === "\n") i++;
        ligne.push(champ); champ = "";
        if (ligne.some(function (x) { return x.trim() !== ""; })) lignes.push(ligne);
        ligne = [];
      } else champ += c;
    }
    ligne.push(champ);
    if (ligne.some(function (x) { return x.trim() !== ""; })) lignes.push(ligne);
    return lignes;
  }

  function sansAccent(s) { return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim(); }

  /* Colonne « jeu » : nom ou identifiant du jeu → identifiant (null si inconnu, "" si vide ou « tous ») */
  OLY.jeuDepuisNom = function (nom) {
    var t = sansAccent(nom).replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
    if (!t || t === "tous" || t === "tous les jeux") return "";
    var T = [["soleil", "soleil"], ["battle", "battle"], ["bille", "billes"], ["carrousel", "carrousel"], ["carousel", "carrousel"], ["corde", "corde"],
      ["indice", "indices"], ["escalier", "escalier"], ["pont", "pont"], ["buzzer", "face"], ["finale", "face"], ["face", "face"], ["quiz", "libre"], ["libre", "libre"]];
    for (var i = 0; i < T.length; i++) if (t.indexOf(T[i][0]) >= 0) return T[i][1];
    return null;
  };
  /* Transforme le CSV en questions. Colonnes attendues :
     id ; module ; niveau ; type ; question ; A ; B ; C ; D ; reponse ; duree ; explication */
  OLY.questionsDepuisCSV = function (texte, dureeDefaut) {
    var lignes = lireCSV(texte), erreurs = [], questions = {};
    if (lignes.length < 2) return { questions: questions, erreurs: ["Le fichier ne contient aucune question."] };
    var entetes = lignes[0].map(sansAccent);
    function col(nom) { return entetes.indexOf(nom); }
    var iQ = col("question");
    if (iQ < 0) return { questions: questions, erreurs: ["Colonne « question » introuvable dans la première ligne."] };

    lignes.slice(1).forEach(function (l, k) {
      var n = k + 2;
      function v(nom) { var i = col(nom); return i >= 0 && l[i] != null ? String(l[i]).trim() : ""; }
      var texteQ = v("question");
      if (!texteQ) return;
      var type = sansAccent(v("type")) || "qcm";
      if (type === "vrai/faux" || type === "vraifaux" || type === "v/f") type = "vf";
      var options = {};
      if (type === "vf") { options = { A: "Vrai", B: "Faux" }; }
      else { ["A", "B", "C", "D"].forEach(function (L) { var t = v(L.toLowerCase()); if (t) options[L] = t; }); }
      if (Object.keys(options).length < 2) { erreurs.push("Ligne " + n + " : il faut au moins 2 options (A et B)."); return; }

      var rep = sansAccent(v("reponse")).toUpperCase();
      if (type === "vf") { if (rep === "VRAI" || rep === "V") rep = "A"; else if (rep === "FAUX" || rep === "F") rep = "B"; }
      if (!options[rep]) { erreurs.push("Ligne " + n + " : réponse « " + v("reponse") + " » invalide (attendu : " + Object.keys(options).join(", ") + ")."); return; }

      var id = (v("id") || ("q" + n)).replace(/[.#$\[\]\/]/g, "-");
      var jeu = OLY.jeuDepuisNom(v("jeu"));
      if (v("jeu") && jeu === null) erreurs.push("Ligne " + n + " : jeu « " + v("jeu") + " » inconnu — la question reste disponible pour tous les jeux.");
      questions[id] = {
        id: id, ordre: k + 1, jeu: jeu || "",
        module: v("module"), niveau: Number(v("niveau")) || 1, type: type,
        texte: texteQ, options: options, reponse: rep,
        duree: Number(String(v("duree")).replace(",", ".")) || dureeDefaut || 30,
        explication: v("explication")
      };
    });
    return { questions: questions, erreurs: erreurs };
  };

  /* Banque de mots du jeu des Indices. Colonnes : id ; mot ; variantes ; module ; indice1 ; indice2 ; …
     (variantes acceptées séparées par « / » ; autant de colonnes « indice » que voulu) */
  OLY.motsDepuisCSV = function (texte) {
    var lignes = lireCSV(texte), erreurs = [], mots = {};
    if (lignes.length < 2) return { mots: mots, erreurs: ["Le fichier ne contient aucun mot."] };
    var entetes = lignes[0].map(sansAccent), iMot = entetes.indexOf("mot");
    if (iMot < 0) return { mots: mots, erreurs: ["Colonne « mot » introuvable dans la première ligne."] };
    var iInd = []; entetes.forEach(function (h, i) { if (/^indice/.test(h)) iInd.push(i); });
    if (!iInd.length) return { mots: mots, erreurs: ["Aucune colonne « indice1 », « indice2 »… dans la première ligne."] };
    lignes.slice(1).forEach(function (l, k) {
      var n = k + 2;
      function v(nom) { var i = entetes.indexOf(nom); return i >= 0 && l[i] != null ? String(l[i]).trim() : ""; }
      var mot = l[iMot] != null ? String(l[iMot]).trim() : "";
      if (!mot) return;
      var ind = iInd.map(function (i) { return l[i] != null ? String(l[i]).trim() : ""; }).filter(Boolean);
      if (ind.length < 2) { erreurs.push("Ligne " + n + " : il faut au moins 2 indices."); return; }
      var id = "m-" + (v("id") || String(n)).replace(/[.#$\[\]\/]/g, "-");
      mots[id] = { id: id, ordre: k + 1, mot: mot, variantes: v("variantes").split("/").map(function (x) { return x.trim(); }).filter(Boolean),
                   module: v("module"), indices: ind, texte: mot };
    });
    return { mots: mots, erreurs: erreurs };
  };
  /* Comparaison tolérante d'une réponse tapée : accents, majuscules, articles, pluriels, petites fautes */
  OLY.normaliserMot = function (s) {
    return sansAccent(s).replace(/['’`]/g, " ").replace(/[^a-z0-9 ]+/g, " ")
      .split(/\s+/).filter(function (w) { return w && ["le", "la", "les", "l", "un", "une", "des", "du", "de", "d"].indexOf(w) < 0; })
      .map(function (w) { return w.length > 3 ? w.replace(/(s|x)$/, "") : w; }).join(" ");
  };
  function distance(a, b) {
    var m = a.length, n = b.length, d = [], i, j;
    for (i = 0; i <= m; i++) d[i] = [i];
    for (j = 0; j <= n; j++) d[0][j] = j;
    for (i = 1; i <= m; i++) for (j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[m][n];
  }
  OLY.motCorrespond = function (texte, motObj) {
    var t = OLY.normaliserMot(texte);
    if (!t) return false;
    return [motObj.mot].concat(motObj.variantes || []).some(function (v) {
      var c = OLY.normaliserMot(v);
      if (!c) return false;
      if (t === c || t.replace(/ /g, "") === c.replace(/ /g, "")) return true;
      var tol = c.length <= 4 ? 0 : c.length <= 8 ? 1 : 2;
      return distance(t, c) <= tol;
    });
  };

  OLY.listeQuestions = function (questions) {
    return Object.keys(questions || {}).map(function (k) { return questions[k]; })
      .sort(function (a, b) { return (a.ordre || 0) - (b.ordre || 0); });
  };

  /* --------------------------------------------- Résultats d'une question
     Bonne réponse = points de base ; les équipes justes sont classées par
     vitesse (heure serveur) et les premières reçoivent un bonus.          */
  OLY.calculerResultats = function (question, partie, reponses, reglages) {
    var fin = partie.debut + partie.dureeMs + (reglages.toleranceMs || 1500);
    var lignes = Object.keys(reponses || {}).map(function (eid) {
      var r = reponses[eid];
      var valide = r.at <= fin;
      return { eid: eid, choix: r.choix, tempsMs: r.at - partie.debut, valide: valide,
               correct: valide && r.choix === question.reponse };
    });
    var justes = lignes.filter(function (l) { return l.correct; }).sort(function (a, b) { return a.tempsMs - b.tempsMs; });
    justes.forEach(function (l, i) { l.rang = i + 1; });
    var res = {};
    lignes.forEach(function (l) {
      var bonus = l.correct ? (reglages.bonusVitesse[l.rang - 1] || 0) : 0;
      res[l.eid] = { choix: l.choix, tempsMs: l.tempsMs, valide: l.valide, correct: l.correct,
                     rang: l.rang || 0, points: l.correct ? (Number(reglages.pointsBonneReponse) || 0) + bonus : 0, bonus: bonus };
    });
    return res;
  };

  /* Total des points : ajustements manuels + questions du quiz libre + points des jeux */
  OLY.totaux = function (equipes, resultats, jeux) {
    var t = {};
    Object.keys(equipes || {}).forEach(function (eid) { t[eid] = Number(equipes[eid].ajust) || 0; });
    Object.keys(resultats || {}).forEach(function (lid) {
      var r = resultats[lid] || {};
      if (r.jeu) return;   // les questions jouées dans un jeu sont comptées par le jeu lui-même
      var eqs = r.equipes || {};
      Object.keys(eqs).forEach(function (eid) { if (eid in t) t[eid] += Number(eqs[eid].points) || 0; });
    });
    if (OLY.JEUX && jeux) {
      Object.keys(OLY.JEUX).forEach(function (id) {
        var J = OLY.JEUX[id], S = jeux[id];
        if (!J.aScore || !S || !S.equipes) return;
        if (J.compteOption && !(S.config || {}).compte) return;
        var n = OLY.scoreJeu(id, S);
        Object.keys(n).forEach(function (eid) { if (eid in t) t[eid] += n[eid]; });
      });
    }
    return t;
  };

  OLY.classement = function (equipes, resultats, jeux) {
    var t = OLY.totaux(equipes, resultats, jeux);
    return OLY.listeEquipes(equipes).map(function (e) { return Object.assign(e, { total: t[e.id] || 0 }); })
      .sort(function (a, b) { return b.total - a.total || a.num - b.num; });
  };

  /* En-tête à trois zones (gauche, centre, droite) : texte et/ou image */
  OLY.zonesEntete = function (config) {
    var r = OLY.reglages(config), e = (config && config.entete) || {};
    var z = function (k, def) { var v = e[k] || {}; return { texte: v.texte != null && v.texte !== "" ? v.texte : def, image: v.image || "" }; };
    return { gauche: z("gauche", ""), centre: z("centre", r.titre), droite: z("droite", r.sousTitre || "") };
  };
  OLY.htmlEntete = function (config) {
    var Z = OLY.zonesEntete(config);
    return ["gauche", "centre", "droite"].map(function (k) {
      var v = Z[k];
      return '<div class="ent-zone ent-' + k + '">' + (v.image ? '<img src="' + v.image + '" alt="">' : "") +
        (v.texte ? '<div class="ent-texte">' + OLY.echap(v.texte).replace(/\n/g, "<br>") + '</div>' : "") + '</div>';
    }).join("");
  };

  /* Horloge fiable même si l'onglet passe en arrière-plan
     (les minuteries classiques sont fortement ralenties par le navigateur) */
  OLY.horloge = function (fn, ms) {
    try {
      var code = "setInterval(function(){postMessage(0)}," + ms + ");";
      var w = new Worker(URL.createObjectURL(new Blob([code], { type: "text/javascript" })));
      var recu = false, repli = false;
      w.onmessage = function () { recu = true; fn(); };
      var secours = function () { if (!recu && !repli) { repli = true; try { w.terminate(); } catch (e) {} setInterval(fn, ms); } };
      w.onerror = secours;
      setTimeout(secours, 2000);
      return;
    } catch (e) { /* repli */ }
    setInterval(fn, ms);
  };

  OLY.formatMinutes = function (ms) {
    if (ms == null) return "—";
    var s = Math.ceil(ms / 1000), m = Math.floor(s / 60);
    return m + ":" + ("0" + (s % 60)).slice(-2);
  };

  /* Chrono partagé : temps restant selon l'heure du serveur */
  OLY.restantMs = function (partie) {
    if (!partie || !partie.debut || !partie.dureeMs) return 0;
    return Math.max(0, partie.debut + partie.dureeMs - OLY.db.now());
  };
})();
