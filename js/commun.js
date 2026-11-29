/* =========================================================================
   Outils communs : équipes, questions (CSV), calcul des résultats
   ========================================================================= */
(function () {
  "use strict";
  var OLY = window.OLY;

  OLY.reglages = function (configBase) {
    var r = Object.assign({}, window.OLY_REGLAGES || {}, configBase || {});
    if (!Array.isArray(r.bonusVitesse)) r.bonusVitesse = String(r.bonusVitesse || "").split(/[,; ]+/).filter(Boolean).map(Number);
    r.nbEquipes = Math.max(2, Math.min(30, Number(r.nbEquipes) || 12));
    return r;
  };

  OLY.idEquipe = function (n) { return "e" + (n < 10 ? "0" : "") + n; };
  OLY.num3 = function (n) { return ("00" + n).slice(-3); };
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
      questions[id] = {
        id: id, ordre: k + 1,
        module: v("module"), niveau: Number(v("niveau")) || 1, type: type,
        texte: texteQ, options: options, reponse: rep,
        duree: Number(String(v("duree")).replace(",", ".")) || dureeDefaut || 30,
        explication: v("explication")
      };
    });
    return { questions: questions, erreurs: erreurs };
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

  /* Total des points : somme des résultats + ajustements manuels */
  OLY.totaux = function (equipes, resultats) {
    var t = {};
    Object.keys(equipes || {}).forEach(function (eid) { t[eid] = Number(equipes[eid].ajust) || 0; });
    Object.keys(resultats || {}).forEach(function (lid) {
      var eqs = (resultats[lid] && resultats[lid].equipes) || {};
      Object.keys(eqs).forEach(function (eid) { if (eid in t) t[eid] += Number(eqs[eid].points) || 0; });
    });
    return t;
  };

  OLY.classement = function (equipes, resultats) {
    var t = OLY.totaux(equipes, resultats);
    return OLY.listeEquipes(equipes).map(function (e) { return Object.assign(e, { total: t[e.id] || 0 }); })
      .sort(function (a, b) { return b.total - a.total || a.num - b.num; });
  };

  /* Chrono partagé : temps restant selon l'heure du serveur */
  OLY.restantMs = function (partie) {
    if (!partie || !partie.debut || !partie.dureeMs) return 0;
    return Math.max(0, partie.debut + partie.dureeMs - OLY.db.now());
  };
})();
