/* =========================================================================
   LES JEUX — règles et calculs (partagés par la console, l'arène et les téléphones)
   Chaque jeu décrit : ses réglages, l'état initial des équipes, l'effet d'une
   question sur chaque équipe, sa condition de fin et ce qu'affiche le téléphone.
   ========================================================================= */
(function () {
  "use strict";
  var OLY = window.OLY;

  /* ---------------------------------------------------------- outils */
  function evaluer(question, partie, reponses, eids, toleranceMs) {
    var fin = partie.debut + partie.dureeMs + (toleranceMs || 1500), out = {};
    eids.forEach(function (eid) {
      var r = (reponses || {})[eid], l = { sansReponse: !r, correct: false, choix: null, tempsMs: null };
      /* questions individuelles (Mode Classe) : chaque équipe a sa propre bonne réponse */
      var bonne = question.parEq ? question.parEq[eid] : question.reponse;
      if (r) { l.choix = r.choix; l.tempsMs = r.at - partie.debut; l.correct = r.at <= fin && bonne != null && r.choix === bonne; }
      out[eid] = l;
    });
    eids.filter(function (e) { return out[e].correct; })
      .sort(function (a, b) { return out[a].tempsMs - out[b].tempsMs; })
      .forEach(function (e, i) { out[e].rang = i + 1; });
    return out;
  }
  /* Effets des jokers sur une question : gel (réponse ignorée), passe, double, malédiction */
  function M(ctx) { var m = (ctx && ctx.mods) || {}; return { passe: m.passe || {}, double: m.double || {}, gel: m.gel || {}, mal: m.malediction || {} }; }
  function sansGel(reps, gel) {
    var o = {}; Object.keys(reps || {}).forEach(function (e) { if (!gel[e]) o[e] = reps[e]; }); return o;
  }
  function base(l) {
    return { choix: l.choix, tempsMs: l.tempsMs, correct: l.correct, sansReponse: l.sansReponse, rang: l.rang || 0 };
  }
  function cfgDe(J, S) { return Object.assign({}, J.REGLAGES, (S && S.config) || {}); }
  function participants(S) { return Object.keys((S && S.equipes) || {}); }
  function liste(v) { return Array.isArray(v) ? v : String(v || "").split(/[,; ]+/).filter(Boolean).map(Number); }

  var CHAMPS_COMMUNS = [
    { id: "dureeQ", label: "Durée par question (s)", type: "nombre" },
    { id: "autoValider", label: "valider automatiquement dès que toutes les équipes ont répondu", type: "case" },
    { id: "pause", label: "Pause après révélation (s)", type: "nombre" },
    { id: "module", label: "Module", type: "module" },
    { id: "ordre", label: "Ordre des questions", type: "choix", options: [["fichier", "Ordre du fichier"], ["hasard", "Au hasard"]] },
    { id: "dureeFichier", label: "utiliser la durée de chaque question du fichier", type: "case" },
    { id: "exclureJouees", label: "exclure les questions déjà jouées", type: "case" }
  ];
  var COMMUNS = { dureeFichier: false, pause: 6, module: "", ordre: "fichier", exclureJouees: true, autoValider: true };

  var J = {};

  /* ================================================== 0. QUIZ */
  J.libre = {
    id: "libre", num: 0, nom: "Quiz", phase: 1, aScore: true, avecParticipants: true, compteOption: true,
    REGLAGES: Object.assign({}, COMMUNS, { nbQuestions: 20, dureeQ: 30, tempsMaxMin: 30, nbParticipants: 0,
      pointsBonne: 10, bonusVitesse: [3, 2, 1], compte: false, bonusFin: [10, 8, 6, 4, 2] }),
    champs: [{ id: "nbQuestions", label: "Nombre de questions", type: "nombre" },
             { id: "tempsMaxMin", label: "Temps maximum (min)", type: "nombre" },
             { id: "nbParticipants", label: "Équipes en jeu (0 = toutes)", type: "nombre", participants: true },
             { id: "pointsBonne", label: "Points par bonne réponse", type: "nombre" },
             { id: "bonusVitesse", label: "Bonus vitesse (1re, 2e, 3e…)", type: "liste" },
             { id: "bonusFin", label: "Bonus de fin selon l'ordre (1re, 2e, 3e…) — équipes ayant répondu à toutes les questions ; rien pour les autres", type: "liste" },
             { id: "compte", label: "compter ce quiz dans le classement général (sur 100)", type: "case" }].concat(CHAMPS_COMMUNS),
    init: function (eids) { var e = {}; eids.forEach(function (id) { e[id] = { points: 0 }; }); return { equipes: e }; },
    actifs: function (S) { return participants(S); },
    avancer: function (S, q, p, reps, ctx) {
      var md = M(ctx), c = cfgDe(this, S), act = this.actifs(S), ev = evaluer(q, p, sansGel(reps, md.gel), act, ctx.tol), maj = {}, res = {};
      act.forEach(function (eid) {
        var l = ev[eid], bonus = l.correct ? (liste(c.bonusVitesse)[l.rang - 1] || 0) : 0, gain = l.correct ? (Number(c.pointsBonne) || 0) + bonus : 0;
        if (l.correct && md.double[eid]) gain *= 2;
        maj["equipes/" + eid + "/points"] = (Number(S.equipes[eid].points) || 0) + gain;
        res[eid] = Object.assign(base(l), { bonus: bonus, points: gain, unite: "pts", double: !!(l.correct && md.double[eid]), gele: !!md.gel[eid] });
      });
      return { maj: maj, resultats: res };
    },
    fini: function () { return false; },
    score: function (st) { return Number(st.points) || 0; },
    classement: function (S) { return participants(S).sort(function (a, b) { return (S.equipes[b].points || 0) - (S.equipes[a].points || 0); }); },
    entete: function (S, eid) { return ((S.equipes[eid] || {}).points || 0) + " pts"; },
    statut: function () { return null; },
    detailTable: function (S, eid) { return [(S.equipes[eid] || {}).points || 0]; },
    colonnes: ["Points"]
  };

  /* ================================================== LES INSÉPARABLES (Mode Classe, en binômes) */
  /* Chaque étudiant reçoit sur son téléphone une question différente de celle de son binôme et de celles
     de tous les autres. Le binôme marque seulement si TOUS ses membres répondent juste ; une seule erreur
     (ou absence de réponse) et c'est 0 point. Même chrono pour tout le monde, puis révélation, puis
     question suivante, jusqu'au temps maximum. */
  J.inseparables = {
    id: "inseparables", num: 0, nom: "Les Inséparables", phase: 1, aScore: true, avecParticipants: true, perso: true, classe: true, fileComplete: true,
    REGLAGES: Object.assign({}, COMMUNS, { tempsMaxMin: 15, nbParticipants: 0, dureeQ: 30, dureeFichier: true, pointsPaire: 10, bonusSerie: 0, pause: 6, maxQuestions: 0, ordre: "hasard" }),
    champs: [{ id: "tempsMaxMin", label: "Temps maximum du jeu (min)", type: "nombre" },
             { id: "maxQuestions", label: "Nombre de questions au plus (0 = jusqu'à la fin du temps)", type: "nombre" },
             { id: "nbParticipants", label: "Binômes en jeu (0 = tous)", type: "nombre", participants: true },
             { id: "pointsPaire", label: "Points quand tous les membres du binôme répondent juste", type: "nombre" },
             { id: "bonusSerie", label: "Bonus de série 🔥 : points en plus par réussite d'affilée à partir de la 2e (0 = aucun)", type: "nombre" },
             { id: "dureeQ", label: "Durée d'une question (s) — si la durée du fichier n'est pas utilisée", type: "nombre" },
             { id: "dureeFichier", label: "utiliser la durée des questions du fichier (à chaque question, tout le monde a des questions de même durée)", type: "case" },
             { id: "autoValider", label: "révéler dès que tous les étudiants ont répondu", type: "case" },
             { id: "pause", label: "Durée de la révélation avant la question suivante (s)", type: "nombre" },
             { id: "module", label: "Module", type: "module" },
             { id: "ordre", label: "Ordre des questions", type: "choix", options: [["hasard", "Au hasard"], ["fichier", "Ordre du fichier"]] },
             { id: "exclureJouees", label: "exclure les questions déjà jouées", type: "case" }],
    init: function (eids) { var e = {}; eids.forEach(function (id) { e[id] = { points: 0, reussites: 0, manches: 0, serie: 0, serieMax: 0, justesInd: 0, questionsInd: 0 }; }); return { equipes: e }; },
    actifs: function (S) { return participants(S); },
    fini: function (S) { return S.etat === "termine"; },
    score: function (st) { return Number((st || {}).points) || 0; },
    classement: function (S) {
      return participants(S).sort(function (a, b) {
        var x = S.equipes[a], y = S.equipes[b];
        return ((y.points || 0) - (x.points || 0)) || ((y.reussites || 0) - (x.reussites || 0)) || ((y.justesInd || 0) - (x.justesInd || 0));
      });
    },
    /* points d'une question réussie : base + bonus de série (à partir de la 2e réussite d'affilée) */
    gain: function (S, serieAvant) {
      var c = cfgDe(this, S), b = Number(c.bonusSerie) || 0;
      return (Number(c.pointsPaire) || 0) + (serieAvant >= 1 ? b * serieAvant : 0);
    },
    entete: function (S, eid) { var st = S.equipes[eid] || {}; return (st.points || 0) + " pts · " + (st.reussites || 0) + " / " + (st.manches || 0) + " réussies"; },
    statut: function () { return null; },
    detailTable: function (S, eid) { var st = S.equipes[eid] || {}; return [st.points || 0, (st.reussites || 0) + " / " + (st.manches || 0), (st.justesInd || 0) + " / " + (st.questionsInd || 0), st.serieMax || 0]; },
    colonnes: ["Points", "Questions réussies (binôme)", "Réponses justes (individuelles)", "Meilleure série"]
  };

  /* ================================================== 1. 1, 2, 3 SOLEIL */
  J.soleil = {
    id: "soleil", num: 1, nom: "1, 2, 3 Soleil", phase: 1, aScore: true, avecParticipants: true,
    REGLAGES: Object.assign({}, COMMUNS, { nbQuestions: 36, dureeQ: 40, tempsMaxMin: 30, nbParticipants: 0, distance: 54,
      bonusArrivee: [10, 7, 5, 3], bonusVitesse: [1, 1, 1], pasBonne: 2, pasSansReponse: 1, bonusFin: [] }),
    champs: [{ id: "nbQuestions", label: "Nombre de questions", type: "nombre", distanceAuto: true },
             { id: "tempsMaxMin", label: "Temps maximum (min)", type: "nombre" },
             { id: "nbParticipants", label: "Équipes en jeu (0 = toutes)", type: "nombre", participants: true },
             { id: "distance", label: "Distance de la ligne (pas)", type: "nombre" },
             { id: "bonusArrivee", label: "Bonus d'arrivée (1er, 2e…)", type: "liste" }].concat(CHAMPS_COMMUNS),
    distanceAuto: function (n) { return Math.max(5, Math.round(n * 1.5)); },
    init: function (eids) { var e = {}; eids.forEach(function (id) { e[id] = { pas: 0 }; }); return { equipes: e, nbArrives: 0 }; },
    actifs: function (S) { return participants(S).filter(function (e) { return !S.equipes[e].arrive; }); },
    avancer: function (S, q, p, reps, ctx) {
      var md = M(ctx), c = cfgDe(this, S), act = this.actifs(S), ev = evaluer(q, p, sansGel(reps, md.gel), act, ctx.tol);
      var maj = {}, res = {}, nb = Number(S.nbArrives) || 0, arrivants = [];
      act.forEach(function (eid) {
        var l = ev[eid], avant = Number(S.equipes[eid].pas) || 0, bonus = 0, d;
        if (l.sansReponse) d = -c.pasSansReponse;
        else if (l.correct) { bonus = liste(c.bonusVitesse)[l.rang - 1] || 0; d = c.pasBonne + bonus; }
        else d = 0;
        if (l.correct && md.double[eid]) d *= 2;
        if (!l.correct && d < 0 && md.passe[eid]) d = 0;
        if (!l.correct && d < 0 && md.mal[eid]) d *= 2;
        var pas = Math.max(0, avant + d);
        var st = { pas: Math.min(pas, c.distance) };
        if (pas >= c.distance) arrivants.push({ eid: eid, t: l.tempsMs });
        maj["equipes/" + eid] = st;
        res[eid] = Object.assign(base(l), { bonus: bonus, points: st.pas - avant, unite: "pas", double: !!(l.correct && md.double[eid]), neutre: !!(!l.correct && md.passe[eid]), maudit: !!(!l.correct && md.mal[eid] && !md.passe[eid]), gele: !!md.gel[eid] });
      });
      var ba = liste(c.bonusArrivee);
      arrivants.sort(function (a, b) { return a.t - b.t; }).forEach(function (a) {
        nb++;
        maj["equipes/" + a.eid].arrive = nb;
        maj["equipes/" + a.eid].bonus = ba[nb - 1] != null ? ba[nb - 1] : (ba.length ? ba[ba.length - 1] : 0);
        res[a.eid].arrive = nb;
      });
      maj.nbArrives = nb;
      return { maj: maj, resultats: res };
    },
    fini: function (S) { return this.actifs(S).length === 0; },
    score: function (st) { return (Number(st.pas) || 0) + (Number(st.bonus) || 0); },
    classement: function (S) {
      return participants(S).sort(function (a, b) {
        var x = S.equipes[a], y = S.equipes[b];
        if (x.arrive && y.arrive) return x.arrive - y.arrive;
        if (x.arrive || y.arrive) return x.arrive ? -1 : 1;
        return (y.pas || 0) - (x.pas || 0);
      });
    },
    entete: function (S, eid) { var st = S.equipes[eid] || {}; return (st.pas || 0) + " / " + cfgDe(this, S).distance + " pas"; },
    statut: function (S, eid) {
      var st = S.equipes[eid];
      if (st && st.arrive) return { titre: "Ligne franchie !", texte: "Arrivés en " + st.arrive + (st.arrive === 1 ? "re" : "e") + " position · bonus +" + (st.bonus || 0) };
      return null;
    },
    detailTable: function (S, eid) {
      var st = S.equipes[eid] || {};
      return [st.pas || 0, st.arrive ? "🏁 " + st.arrive + "e (+" + (st.bonus || 0) + ")" : ""];
    },
    colonnes: ["Pas", "Arrivée"]
  };

  /* ================================================== 2. LES BISCUITS */
  var FORMES = [{ id: "cercle", nom: "Cercle" }, { id: "triangle", nom: "Triangle" }, { id: "etoile", nom: "Étoile" }, { id: "parapluie", nom: "Parapluie" }];
  J.biscuits = {
    id: "biscuits", num: 0, etiquette: "Jeu de réserve", nom: "Les Biscuits", phase: 1, aScore: true, avecParticipants: true, FORMES: FORMES,
    REGLAGES: Object.assign({}, COMMUNS, { nbQuestions: 25, dureeQ: 35, tempsMaxMin: 30, nbParticipants: 0, dureeChoix: 40,
      pointsBonne: 2, bonusVitesse: [1, 1, 1], bonusFin: [10, 8, 6, 4, 2] }),
    PRIVE: { cercle: 2, triangle: 3, etoile: 4, parapluie: 5 },
    champs: [{ id: "nbQuestions", label: "Nombre de questions", type: "nombre" },
             { id: "tempsMaxMin", label: "Temps maximum (min)", type: "nombre" },
             { id: "nbParticipants", label: "Équipes en jeu (0 = toutes)", type: "nombre", participants: true },
             { id: "dureeChoix", label: "Temps pour choisir la forme (s)", type: "nombre" },
             { id: "pointsBonne", label: "Points par bonne réponse", type: "nombre" },
             { id: "bonusFin", label: "Bonus de fin selon l'ordre (1re, 2e, 3e…) — biscuit intact à la fin ; rien pour les autres", type: "liste" },
             { id: "cercle", label: "Fissures max · cercle (secret)", type: "nombre", prive: true },
             { id: "triangle", label: "Fissures max · triangle (secret)", type: "nombre", prive: true },
             { id: "etoile", label: "Fissures max · étoile (secret)", type: "nombre", prive: true },
             { id: "parapluie", label: "Fissures max · parapluie (secret)", type: "nombre", prive: true }].concat(CHAMPS_COMMUNS),
    actionDepart: "forme",
    init: function (eids) { var e = {}; eids.forEach(function (id) { e[id] = { fissures: 0, points: 0 }; }); return { equipes: e, nbCasses: 0 }; },
    appliquerAction: function (S, type, actions, prive) {
      var maj = {}, pv = Object.assign({}, this.PRIVE, prive || {});
      participants(S).forEach(function (eid) {
        var f = (actions || {})[eid];
        f = FORMES.some(function (x) { return x.id === f; }) ? f : "cercle";
        maj["equipes/" + eid + "/forme"] = f;
        maj["equipes/" + eid + "/maxFissures"] = Number(pv[f]) || 2;
      });
      return maj;
    },
    actifs: function (S) { return participants(S).filter(function (e) { return !S.equipes[e].casse; }); },
    avancer: function (S, q, p, reps, ctx) {
      var c = cfgDe(this, S), prive = Object.assign({}, this.PRIVE, ctx.prive || {});
      var md = M(ctx), act = this.actifs(S), ev = evaluer(q, p, sansGel(reps, md.gel), act, ctx.tol), maj = {}, res = {}, nb = Number(S.nbCasses) || 0;
      act.forEach(function (eid) {
        var l = ev[eid], st = Object.assign({}, S.equipes[eid]), bonus = 0, gain = 0;
        if (l.correct) { bonus = liste(c.bonusVitesse)[l.rang - 1] || 0; gain = Number(c.pointsBonne) + bonus; if (md.double[eid]) gain *= 2; st.points = (st.points || 0) + gain; }
        else if (md.passe[eid]) { /* joker Passe : pas de fissure */ }
        else {
          st.fissures = (st.fissures || 0) + (md.mal[eid] ? 2 : 1);
          if (st.fissures >= (Number(prive[st.forme || "cercle"]) || 2)) { st.casse = true; st.ordreCasse = ++nb; }
        }
        maj["equipes/" + eid] = st;
        res[eid] = Object.assign(base(l), { bonus: bonus, points: gain, unite: "pts", fissure: !l.correct && !md.passe[eid], casse: !!st.casse && !S.equipes[eid].casse,
          double: !!(l.correct && md.double[eid]), neutre: !!(!l.correct && md.passe[eid]), maudit: !!(!l.correct && md.mal[eid] && !md.passe[eid]), gele: !!md.gel[eid] });
      });
      maj.nbCasses = nb;
      return { maj: maj, resultats: res };
    },
    fini: function (S) { return this.actifs(S).length === 0; },
    score: function (st) { return Number(st.points) || 0; },
    classement: function (S) {
      var self = this;
      return participants(S).sort(function (a, b) { return self.score(S.equipes[b], S) - self.score(S.equipes[a], S); });
    },
    entete: function (S, eid) {
      var st = S.equipes[eid] || {}, f = FORMES.filter(function (x) { return x.id === st.forme; })[0];
      return (f ? f.nom + " · " : "") + (st.fissures || 0) + (st.maxFissures ? "/" + st.maxFissures : "") + " fissure" + ((st.fissures || 0) > 1 ? "s" : "") + " · " + (st.points || 0) + " pts";
    },
    statut: function (S, eid) {
      var st = S.equipes[eid];
      if (st && st.casse) return { negatif: true, titre: "Biscuit cassé", texte: "Votre équipe est éliminée de ce jeu. Attendez la fin de la manche." };
      return null;
    },
    detailTable: function (S, eid) {
      var st = S.equipes[eid] || {};
      return [(st.forme || "—") + " · " + (st.fissures || 0) + " fiss.", st.casse ? "💥 cassé" : (st.points || 0) + " pts"];
    },
    colonnes: ["Forme", "État"]
  };

  /* ================================================== 3. LES BILLES */
  J.billes = {
    id: "billes", num: 3, nom: "Les Billes", phase: 1, aScore: true, avecParticipants: true,
    REGLAGES: Object.assign({}, COMMUNS, { nbQuestions: 30, dureeQ: 30, tempsMaxMin: 30, nbParticipants: 0, dureeMise: 15,
      billesDepart: 10, miseMax: 10, bonusVitesse: [1, 1, 1], bonusFin: [10, 8, 6, 4, 2] }),
    champs: [{ id: "nbQuestions", label: "Nombre de questions", type: "nombre" },
             { id: "tempsMaxMin", label: "Temps maximum (min)", type: "nombre" },
             { id: "nbParticipants", label: "Équipes en jeu (0 = toutes)", type: "nombre", participants: true },
             { id: "dureeMise", label: "Temps pour miser (s)", type: "nombre" },
             { id: "billesDepart", label: "Billes au départ", type: "nombre" },
             { id: "miseMax", label: "Mise maximale", type: "nombre" },
             { id: "bonusFin", label: "Bonus de fin selon l'ordre (1re, 2e, 3e…) — équipes ayant encore des billes ; rien pour les autres", type: "liste" }].concat(CHAMPS_COMMUNS),
    actionAvantQuestion: "mise",
    init: function (eids, c) { var e = {}; eids.forEach(function (id) { e[id] = { billes: Number(c.billesDepart) || 10 }; }); return { equipes: e }; },
    appliquerAction: function (S, type, actions) {
      var c = cfgDe(this, S), maj = {};
      participants(S).forEach(function (eid) {
        var b = Number(S.equipes[eid].billes) || 0, m = parseInt((actions || {})[eid], 10), secours = b <= 0;
        if (secours) m = 1; else m = Math.max(1, Math.min(isNaN(m) ? 1 : m, Number(c.miseMax) || 5, b));
        maj["equipes/" + eid + "/mise"] = m;
        maj["equipes/" + eid + "/secours"] = secours;
      });
      return maj;
    },
    actifs: function (S) { return participants(S); },
    avancer: function (S, q, p, reps, ctx) {
      var md = M(ctx), c = cfgDe(this, S), act = this.actifs(S), ev = evaluer(q, p, sansGel(reps, md.gel), act, ctx.tol), maj = {}, res = {};
      act.forEach(function (eid) {
        var l = ev[eid], st = S.equipes[eid], b = Number(st.billes) || 0, m = Number(st.mise) || 1, bonus = 0, d;
        if (l.correct) { bonus = liste(c.bonusVitesse)[l.rang - 1] || 0; d = m + bonus; if (md.double[eid]) d *= 2; }
        else d = st.secours || md.passe[eid] ? 0 : -m * (md.mal[eid] ? 2 : 1);
        var nb = Math.max(0, b + d);
        maj["equipes/" + eid + "/billes"] = nb;
        res[eid] = Object.assign(base(l), { bonus: bonus, points: nb - b, mise: m, unite: "billes",
          double: !!(l.correct && md.double[eid]), neutre: !!(!l.correct && md.passe[eid]), maudit: !!(!l.correct && md.mal[eid] && !md.passe[eid]), gele: !!md.gel[eid] });
      });
      return { maj: maj, resultats: res };
    },
    fini: function () { return false; },
    score: function (st) { return Number(st.billes) || 0; },
    classement: function (S) { return participants(S).sort(function (a, b) { return (S.equipes[b].billes || 0) - (S.equipes[a].billes || 0); }); },
    entete: function (S, eid) { var st = S.equipes[eid] || {}; return (st.billes || 0) + " billes"; },
    statut: function () { return null; },
    detailTable: function (S, eid) { var st = S.equipes[eid] || {}; return [st.billes || 0, st.mise ? "mise " + st.mise + (st.secours ? " (secours)" : "") : ""]; },
    colonnes: ["Billes", "Dernière mise"]
  };

  /* ================================================== 4. TIR À LA CORDE */
  J.corde = {
    id: "corde", num: 5, nom: "Tir à la corde", phase: 2, aScore: false, duels: true,
    limiteTemps: true,
    REGLAGES: Object.assign({}, COMMUNS, { nbQuestions: 40, dureeQ: 25, crans: 3, maxQuestions: 40, tempsMaxMin: 10, prolongation: 10, nbParticipants: 16 }),
    champs: [{ id: "tempsMaxMin", label: "Chrono de la partie (min) — à 0, la corde la plus tirée gagne", type: "nombre" },
             { id: "crans", label: "Crans pour gagner un duel avant la fin du chrono", type: "nombre" },
             { id: "prolongation", label: "Questions supplémentaires pour les duels à égalité", type: "nombre" },
             { id: "maxQuestions", label: "Questions au plus (hors prolongation)", type: "nombre" },
             { id: "nbParticipants", label: "Nombre d'équipes en jeu", type: "nombre", participants: true }].concat(CHAMPS_COMMUNS),
    avecParticipants: true,
    /* participants donnés dans l'ordre du classement : 1 contre dernier, 2 contre avant-dernier… */
    init: function (eids) {
      var e = {}, duels = {}, n = eids.length, k = 0;
      for (var i = 0; i < Math.floor(n / 2); i++) {
        var a = eids[i], b = eids[n - 1 - i];
        duels[k] = { a: a, b: b, pos: 0 };
        e[a] = { statut: "en_jeu", duel: k, cote: "a" }; e[b] = { statut: "en_jeu", duel: k, cote: "b" };
        k++;
      }
      if (n % 2) e[eids[Math.floor(n / 2)]] = { statut: "qualifie", exempt: true };
      return { equipes: e, duels: duels };
    },
    actifs: function (S) { return participants(S).filter(function (e) { return S.equipes[e].statut === "en_jeu"; }); },
    avancer: function (S, q, p, reps, ctx) {
      var md = M(ctx), c = cfgDe(this, S), act = this.actifs(S), ev = evaluer(q, p, sansGel(reps, md.gel), act, ctx.tol), maj = {}, res = {};
      var nbJouees = Number(S.index) || 0;
      Object.keys(S.duels || {}).forEach(function (k) {
        var d = S.duels[k];
        if (d.vainqueur) return;
        var ra = ev[d.a], rb = ev[d.b], tire = null;
        if (ra.correct && rb.correct) tire = ra.tempsMs <= rb.tempsMs ? "a" : "b";
        else if (ra.correct) tire = "a";
        else if (rb.correct) tire = "b";
        var perdant = tire === "a" ? d.b : tire === "b" ? d.a : null, force = 1;
        if (tire && perdant && !ev[perdant].correct && md.passe[perdant]) tire = null;          /* Passe : l'adversaire ne tire pas */
        else if (tire) {
          if (md.double[tire === "a" ? d.a : d.b]) force = 2;                                    /* Double : 2 crans */
          if (perdant && !ev[perdant].correct && md.mal[perdant]) force = 2;                     /* Malédiction */
        }
        var pos = d.pos + (tire === "a" ? -force : tire === "b" ? force : 0), v = null;
        if (Math.abs(pos) >= c.crans) v = pos < 0 ? d.a : d.b;
        else if (d.prolongFin && nbJouees >= d.prolongFin && pos !== 0) v = pos < 0 ? d.a : d.b;   /* fin de prolongation, puis mort subite */
        else if (!d.prolongFin && nbJouees >= c.maxQuestions && pos !== 0) v = pos < 0 ? d.a : d.b;
        maj["duels/" + k + "/pos"] = pos;
        if (v) {
          maj["duels/" + k + "/vainqueur"] = v;
          maj["equipes/" + v + "/statut"] = "qualifie";
          maj["equipes/" + (v === d.a ? d.b : d.a) + "/statut"] = "elimine";
        }
        res[d.a] = Object.assign(base(ra), { tire: tire === "a", points: tire === "a" ? 1 : 0, unite: "cran" });
        res[d.b] = Object.assign(base(rb), { tire: tire === "b", points: tire === "b" ? 1 : 0, unite: "cran" });
      });
      return { maj: maj, resultats: res };
    },
    fini: function (S) { return this.actifs(S).length === 0; },
    /* chrono écoulé : la corde décide ; les duels à égalité partent en prolongation (N questions, puis mort subite) */
    surTemps: function (S) {
      var c = cfgDe(this, S), maj = {}, egal = 0, fin = (Number(S.index) || 0) + (Number(c.prolongation) || 10);
      if (S.tempsFini) return null;
      maj.tempsFini = true;
      Object.keys(S.duels || {}).forEach(function (k) {
        var d = S.duels[k];
        if (d.vainqueur) return;
        if (d.pos === 0) { egal++; maj["duels/" + k + "/prolongFin"] = fin; return; }
        var v = d.pos < 0 ? d.a : d.b;
        maj["duels/" + k + "/vainqueur"] = v;
        maj["equipes/" + v + "/statut"] = "qualifie";
        maj["equipes/" + (v === d.a ? d.b : d.a) + "/statut"] = "elimine";
      });
      return { maj: maj, continuer: egal > 0, egalites: egal };
    },
    /* questions épuisées : la corde décide, puis le temps */
    forcer: function (S) {
      var maj = {};
      Object.keys(S.duels || {}).forEach(function (k) {
        var d = S.duels[k];
        if (d.vainqueur) return;
        var v = d.pos < 0 ? d.a : d.pos > 0 ? d.b : (Math.random() < 0.5 ? d.a : d.b);
        maj["duels/" + k + "/vainqueur"] = v;
        maj["equipes/" + v + "/statut"] = "qualifie";
        maj["equipes/" + (v === d.a ? d.b : d.a) + "/statut"] = "elimine";
      });
      return maj;
    },
    score: function () { return 0; },
    classement: function (S) {
      var ordre = { qualifie: 0, en_jeu: 1, elimine: 2 };
      return participants(S).sort(function (a, b) { return ordre[S.equipes[a].statut] - ordre[S.equipes[b].statut]; });
    },
    adversaire: function (S, eid) {
      var st = S.equipes[eid]; if (!st || st.duel == null) return null;
      var d = S.duels[st.duel]; return d ? (d.a === eid ? d.b : d.a) : null;
    },
    entete: function (S, eid, equipes) {
      var st = S.equipes[eid] || {}, adv = this.adversaire(S, eid);
      if (!adv) return "";
      var d = S.duels[st.duel], avance = st.cote === "a" ? -d.pos : d.pos;
      return "Contre " + OLY.numEq((equipes[adv] || {})) + " · corde " + (avance > 0 ? "+" : "") + avance;
    },
    statut: function (S, eid) {
      var st = S.equipes[eid];
      if (!st) return { negatif: true, titre: "Hors jeu", texte: "Votre équipe ne participe pas à cette épreuve." };
      if (st.statut === "qualifie") return { titre: "Qualifiés !", texte: st.exempt ? "Exemptés de duel : direction la finale." : "Vous avez gagné votre duel : direction la finale." };
      if (st.statut === "elimine") return { negatif: true, titre: "Éliminés", texte: "Votre équipe a perdu son duel. Merci et bravo !" };
      return null;
    },
    detailTable: function (S, eid) {
      var st = S.equipes[eid] || {};
      return [st.duel != null ? "duel " + (Number(st.duel) + 1) : "exempt", { qualifie: "✅ qualifiée", en_jeu: "en jeu", elimine: "❌ éliminée" }[st.statut]];
    },
    colonnes: ["Duel", "Statut"]
  };

  /* ================================================== 5. PONT DE VERRE (repêchage, chaque équipe à son rythme) */
  J.pont = {
    id: "pont", num: 0, etiquette: "Repêchage", nom: "Pont de verre", phase: 2, aScore: false, perso: true,
    REGLAGES: Object.assign({}, COMMUNS, { nbQuestions: 400, dureeQ: 30, tempsMaxMin: 15, limites: [3, 3, 2, 2, 2, 1], nbParticipants: 0, ordre: "hasard" }),
    champs: [{ id: "limites", label: "Dalles : mauvaises réponses qui brisent chaque dalle (ex. 3,3,2,2,1 = 5 dalles)", type: "liste" },
             { id: "dureeQ", label: "Temps maximum par question (s) — au-delà, compte comme une erreur", type: "nombre" },
             { id: "tempsMaxMin", label: "Temps maximum du jeu (min)", type: "nombre" },
             { id: "nbParticipants", label: "Équipes en jeu (0 = toutes les cochées)", type: "nombre", participants: true },
             { id: "module", label: "Module", type: "module" },
             { id: "exclureJouees", label: "exclure les questions déjà jouées", type: "case" }],
    avecParticipants: true,
    limites: function (S) { var l = liste(cfgDe(this, S).limites).map(function (x) { return Math.max(1, Number(x) || 1); }); return l.length ? l : [3, 3, 2, 2, 1]; },
    init: function (eids) {
      var e = {};
      eids.forEach(function (id, i) { e[id] = { dalle: 0, erreurs: 0, erreursTot: 0, nbQ: 0, temps: 0, rang: i }; });
      return { equipes: e };
    },
    actifs: function (S) { return participants(S).filter(function (e) { var st = S.equipes[e]; return !st.statut; }); },
    fini: function (S) { return !!S.gagnant || this.actifs(S).length === 0; },
    classement: function (S) {
      return participants(S).sort(function (a, b) {
        var x = S.equipes[a], y = S.equipes[b];
        return ((S.gagnant === b) - (S.gagnant === a)) || ((y.dalle || 0) - (x.dalle || 0)) || ((x.erreursTot || 0) - (y.erreursTot || 0)) || ((x.temps || 0) - (y.temps || 0));
      });
    },
    forcer: function (S) {
      var g = this.classement(S)[0], maj = { gagnant: g };
      participants(S).forEach(function (e) { maj["equipes/" + e + "/statut"] = e === g ? "gagnant" : (S.equipes[e].statut || "tombe"); });
      return maj;
    },
    entete: function (S, eid) {
      var st = S.equipes[eid] || {}, l = this.limites(S);
      if (st.statut === "gagnant") return "Pont traversé !";
      if (st.statut === "tombe") return "Tombés en dalle " + (Math.min(st.dalle, l.length - 1) + 1);
      return "Dalle " + (st.dalle + 1) + " / " + l.length + " · erreurs " + (st.erreurs || 0) + " / " + l[st.dalle];
    },
    statut: function (S, eid) {
      var st = S.equipes[eid];
      if (!st) return null;
      if (st.statut === "gagnant") return { titre: S.gagnant === eid && st.dalle < this.limites(S).length ? "Repêchés !" : "Pont traversé !", texte: "Votre équipe rejoint les finalistes. Bravo !" };
      if (st.statut === "tombe") return { titre: "La vitre s'est brisée…", texte: st.tombePar ? "Une autre équipe a traversé le pont en premier." : "Trop d'erreurs sur la dalle " + (st.dalle + 1) + ".", negatif: true };
      return null;
    },
    detailTable: function (S, eid) {
      var st = S.equipes[eid] || {}, l = this.limites(S);
      return [Math.min(st.dalle, l.length) + " / " + l.length, st.statut ? "—" : (st.erreurs || 0) + " / " + l[st.dalle], st.erreursTot || 0,
        st.statut === "gagnant" ? "🏆 gagnante" : st.statut === "tombe" ? "💥 tombée" : "en jeu"];
    },
    colonnes: ["Dalles franchies", "Erreurs dalle", "Erreurs total", "État"]
  };



  /* ================================================== 2. BATTLE ROYALE (phase 1) */
  /* Même question pour toutes les équipes encore en vie. Au bout de N mauvaises réponses
     (ou absences de réponse), la dalle de l'équipe s'éteint. Dernière équipe debout = survivante. */
  J.battle = {
    id: "battle", num: 2, nom: "Battle royale", phase: 1, aScore: true, avecParticipants: true,
    REGLAGES: Object.assign({}, COMMUNS, { nbQuestions: 60, dureeQ: 25, pause: 5, tempsMaxMin: 25, nbParticipants: 0, maxErreurs: 2,
      pointsBonne: 2, bonusVitesse: [1, 1, 1], bonusSurvie: 30, bonusFin: [] }),
    champs: [{ id: "maxErreurs", label: "Mauvaises réponses avant élimination", type: "nombre" },
             { id: "nbQuestions", label: "Nombre de questions (au plus)", type: "nombre" },
             { id: "tempsMaxMin", label: "Temps maximum (min)", type: "nombre" },
             { id: "nbParticipants", label: "Équipes en jeu (0 = toutes)", type: "nombre", participants: true },
             { id: "pointsBonne", label: "Points par bonne réponse", type: "nombre" },
             { id: "bonusVitesse", label: "Bonus vitesse (1re, 2e, 3e…)", type: "liste" },
             { id: "bonusSurvie", label: "Bonus de survie de la survivante (les autres selon leur ordre d'élimination)", type: "nombre" }].concat(CHAMPS_COMMUNS),
    init: function (eids) { var e = {}; eids.forEach(function (id) { e[id] = { points: 0, erreurs: 0 }; }); return { equipes: e, nbElim: 0 }; },
    actifs: function (S) { return participants(S).filter(function (e) { return !S.equipes[e].elimine; }); },
    vies: function (S, eid) { var st = S.equipes[eid] || {}; return Math.max(0, (Number(cfgDe(this, S).maxErreurs) || 2) - (Number(st.erreurs) || 0)); },
    avancer: function (S, q, p, reps, ctx) {
      var self = this, md = M(ctx), c = cfgDe(this, S), act = this.actifs(S), ev = evaluer(q, p, sansGel(reps, md.gel), act, ctx.tol), maj = {}, res = {};
      var max = Number(c.maxErreurs) || 2, tombent = [];
      act.forEach(function (eid) {
        var l = ev[eid], st = S.equipes[eid], bonus = 0, gain = 0, err = Number(st.erreurs) || 0;
        if (l.correct) { bonus = liste(c.bonusVitesse)[l.rang - 1] || 0; gain = (Number(c.pointsBonne) || 0) + bonus; if (md.double[eid]) gain *= 2; }
        else if (!md.passe[eid]) err += md.mal[eid] ? 2 : 1;
        res[eid] = Object.assign(base(l), { bonus: bonus, points: gain, unite: "pts", erreur: !l.correct && !md.passe[eid], double: !!(l.correct && md.double[eid]),
          neutre: !!(!l.correct && md.passe[eid]), maudit: !!(!l.correct && md.mal[eid] && !md.passe[eid]), gele: !!md.gel[eid] });
        maj["equipes/" + eid + "/points"] = (Number(st.points) || 0) + gain;
        maj["equipes/" + eid + "/erreurs"] = Math.min(err, max);
        if (err >= max) tombent.push(eid);
      });
      /* tout le monde tomberait d'un coup : personne n'est éliminé, chacun garde une vie */
      if (tombent.length && tombent.length === act.length) {
        tombent.forEach(function (eid) { maj["equipes/" + eid + "/erreurs"] = max - 1; res[eid].sauve = true; });
        maj.sursis = (Number(S.sursis) || 0) + 1;
        Object.keys(res).forEach(function (e) { res[e].sursisGeneral = true; });
        return { maj: maj, resultats: res };
      }
      /* ordre d'élimination entre équipes tombées sur la même question : la moins bonne d'abord */
      var nb = Number(S.nbElim) || 0;
      tombent.sort(function (a, b) {
        var x = S.equipes[a], y = S.equipes[b];
        return ((x.points || 0) + (res[a].points || 0)) - ((y.points || 0) + (res[b].points || 0)) || (Number(x.justes) || 0) - (Number(y.justes) || 0);
      }).forEach(function (eid) {
        nb++; maj["equipes/" + eid + "/elimine"] = true; maj["equipes/" + eid + "/ordreElim"] = nb; maj["equipes/" + eid + "/numeroQ"] = p.numero || 0;
        res[eid].elimine = true; res[eid].ordreElim = nb;
      });
      maj.nbElim = nb;
      if (act.length - tombent.length === 1) { var surv = act.filter(function (e) { return tombent.indexOf(e) < 0; })[0]; maj.survivante = surv; res[surv].survivante = true; }
      return { maj: maj, resultats: res };
    },
    fini: function (S) { return this.actifs(S).length <= 1; },
    bonusRang: function (S, eid) {
      var st = S.equipes[eid] || {}, n = participants(S).length, b = Number(cfgDe(this, S).bonusSurvie) || 0;
      if (n < 2 || !b) return 0;
      if (st.elimine) return Math.round(b * ((Number(st.ordreElim) || 1) - 1) / (n - 1));
      if (this.actifs(S).length === 1) return b;
      return Math.round(b * (Number(S.nbElim) || 0) / (n - 1));
    },
    score: function (st, S) { var eid = null; Object.keys((S && S.equipes) || {}).forEach(function (e) { if (S.equipes[e] === st) eid = e; }); return (Number(st.points) || 0) + (eid ? this.bonusRang(S, eid) : 0); },
    classement: function (S) {
      return participants(S).sort(function (a, b) {
        var x = S.equipes[a], y = S.equipes[b];
        return (!!x.elimine - !!y.elimine) || ((y.ordreElim || 0) - (x.ordreElim || 0)) || ((x.erreurs || 0) - (y.erreurs || 0)) || ((y.points || 0) - (x.points || 0));
      });
    },
    entete: function (S, eid) {
      var st = S.equipes[eid] || {};
      if (st.elimine) return "Éliminés · " + (st.points || 0) + " pts";
      var v = this.vies(S, eid), h = ""; for (var i = 0; i < v; i++) h += "❤️";
      return (h || "—") + " · " + (st.points || 0) + " pts";
    },
    statut: function (S, eid) {
      var st = S.equipes[eid];
      if (!st) return null;
      if (st.elimine) return { titre: "Votre dalle s'est éteinte", texte: "Votre équipe est éliminée du Battle royale (" + (participants(S).length - st.ordreElim + 1) + "e). Vos points restent acquis. Regardez la suite à l'écran !", negatif: true };
      if (S.survivante === eid) return { titre: "🏆 Dernière équipe debout !", texte: "Vous êtes la survivante du Battle royale." };
      return null;
    },
    detailTable: function (S, eid) {
      var st = S.equipes[eid] || {};
      return [st.elimine ? "⬛ éliminée (" + (participants(S).length - st.ordreElim + 1) + "e)" : S.survivante === eid ? "🏆 survivante" : "en vie", this.vies(S, eid), st.points || 0, this.bonusRang(S, eid)];
    },
    colonnes: ["État", "Vies", "Points", "Bonus survie"]
  };

  /* ================================================== 7. L'ESCALIER (phase 2, demi-finales) */
  /* Deux équipes par escalier. Bonne réponse : +1 marche ; erreur : −1 (jamais sous la marche sécurisée) ;
     à la Ne erreur, retour à la marche sécurisée (ou au pied) et compteur remis à zéro. */
  J.escalier = {
    id: "escalier", num: 7, nom: "L'Escalier", phase: 2, aScore: false, duels: true, limiteTemps: true, avecParticipants: true,
    REGLAGES: Object.assign({}, COMMUNS, { nbQuestions: 60, dureeQ: 25, pause: 5, marches: 8, recul: 1, erreursChute: 3, tempsMaxMin: 12,
      nbParticipants: 4, croissante: true }),
    champs: [{ id: "marches", label: "Nombre de marches", type: "nombre" },
             { id: "recul", label: "Marches perdues par mauvaise réponse", type: "nombre" },
             { id: "erreursChute", label: "Mauvaises réponses avant la chute (retour au palier sécurisé)", type: "nombre" },
             { id: "tempsMaxMin", label: "Temps maximum (min) — ensuite, la plus haute gagne", type: "nombre" },
             { id: "nbQuestions", label: "Questions au plus", type: "nombre" },
             { id: "nbParticipants", label: "Nombre d'équipes en jeu", type: "nombre", participants: true },
             { id: "croissante", label: "difficulté croissante (niveau 1, puis 2, puis 3 d'après le fichier)", type: "case" }].concat(CHAMPS_COMMUNS),
    init: function (eids) {
      var e = {}, duels = {}, n = eids.length, k = 0;
      for (var i = 0; i < Math.floor(n / 2); i++) {
        var a = eids[i], b = eids[n - 1 - i];
        duels[k] = { a: a, b: b };
        e[a] = { statut: "en_jeu", duel: k, cote: "a", marche: 0, erreurs: 0, erreursTot: 0 };
        e[b] = { statut: "en_jeu", duel: k, cote: "b", marche: 0, erreurs: 0, erreursTot: 0 };
        k++;
      }
      if (n % 2) e[eids[Math.floor(n / 2)]] = { statut: "qualifie", exempt: true, marche: 0 };
      return { equipes: e, duels: duels };
    },
    actifs: function (S) { return participants(S).filter(function (e) { return S.equipes[e].statut === "en_jeu"; }); },
    compare: function (x, y) {   /* < 0 : x devant */
      return ((y.marche || 0) - (x.marche || 0)) || ((x.erreursTot || 0) - (y.erreursTot || 0)) || ((y.justes || 0) - (x.justes || 0)) || ((x.tempsJustes || 0) - (y.tempsJustes || 0));
    },
    avancer: function (S, q, p, reps, ctx) {
      var self = this, md = M(ctx), c = cfgDe(this, S), act = this.actifs(S), ev = evaluer(q, p, sansGel(reps, md.gel), act, ctx.tol), maj = {}, res = {}, sts = {};
      var N = Math.max(2, Number(c.marches) || 8), recul = Math.max(0, Number(c.recul) || 0), chuteA = Math.max(1, Number(c.erreursChute) || 3);
      act.forEach(function (eid) {
        var l = ev[eid], st = Object.assign({}, S.equipes[eid]), avant = st.marche || 0, plancher = st.secu != null ? Number(st.secu) : 0, r = {};
        if (l.correct) {
          st.marche = Math.min(N, avant + (md.double[eid] ? 2 : 1));
          st.justes = (st.justes || 0) + 1; st.tempsJustes = (st.tempsJustes || 0) + Math.max(0, l.tempsMs || 0);
        } else if (!md.passe[eid]) {
          var n = md.mal[eid] ? 2 : 1;
          st.erreurs = (st.erreurs || 0) + n; st.erreursTot = (st.erreursTot || 0) + n;
          if (st.erreurs >= chuteA) { st.marche = plancher; st.erreurs = 0; r.chute = true; }
          else st.marche = Math.max(plancher, avant - recul * n);
        }
        sts[eid] = st;
        res[eid] = Object.assign(base(l), r, { points: st.marche - avant, unite: "marche", marche: st.marche, double: !!(l.correct && md.double[eid]),
          neutre: !!(!l.correct && md.passe[eid]), gele: !!md.gel[eid] });
      });
      Object.keys(S.duels || {}).forEach(function (k) {
        var d = S.duels[k], A = sts[d.a], B = sts[d.b];
        if (d.vainqueur || !A || !B) return;
        var hautA = A.marche >= N, hautB = B.marche >= N, v = null;
        if (hautA && hautB) v = (ev[d.a].tempsMs || 0) <= (ev[d.b].tempsMs || 0) ? d.a : d.b;
        else if (hautA) v = d.a; else if (hautB) v = d.b;
        if (v) {
          maj["duels/" + k + "/vainqueur"] = v;
          sts[v].statut = "qualifie"; sts[v === d.a ? d.b : d.a].statut = "elimine";
          res[v].sommet = true;
        }
      });
      Object.keys(sts).forEach(function (e) { maj["equipes/" + e] = sts[e]; });
      return { maj: maj, resultats: res };
    },
    fini: function (S) { return this.actifs(S).length === 0; },
    /* temps écoulé ou questions épuisées : la plus haute de chaque duel l'emporte */
    forcer: function (S) {
      var self = this, maj = {};
      Object.keys(S.duels || {}).forEach(function (k) {
        var d = S.duels[k];
        if (d.vainqueur) return;
        var c = self.compare(S.equipes[d.a] || {}, S.equipes[d.b] || {}), v = c < 0 ? d.a : c > 0 ? d.b : (Math.random() < 0.5 ? d.a : d.b);
        maj["duels/" + k + "/vainqueur"] = v;
        maj["equipes/" + v + "/statut"] = "qualifie";
        maj["equipes/" + (v === d.a ? d.b : d.a) + "/statut"] = "elimine";
      });
      return maj;
    },
    score: function () { return 0; },
    classement: function (S) {
      var self = this, ordre = { qualifie: 0, en_jeu: 1, elimine: 2 };
      return participants(S).sort(function (a, b) { return (ordre[S.equipes[a].statut] - ordre[S.equipes[b].statut]) || self.compare(S.equipes[a], S.equipes[b]); });
    },
    adversaire: function (S, eid) { var st = S.equipes[eid]; if (!st || st.duel == null) return null; var d = S.duels[st.duel]; return d ? (d.a === eid ? d.b : d.a) : null; },
    entete: function (S, eid, equipes) {
      var st = S.equipes[eid] || {}, c = cfgDe(this, S), adv = this.adversaire(S, eid);
      return "Marche " + (st.marche || 0) + "/" + c.marches + " · erreurs " + (st.erreurs || 0) + "/" + c.erreursChute + (st.secu != null ? " · 🔒 " + st.secu : "") +
        (adv ? " · adv. marche " + ((S.equipes[adv] || {}).marche || 0) : "");
    },
    statut: function (S, eid) {
      var st = S.equipes[eid];
      if (!st) return { negatif: true, titre: "Hors jeu", texte: "Votre équipe ne participe pas à cette épreuve." };
      if (st.statut === "qualifie") return { titre: "Qualifiés !", texte: st.exempt ? "Exemptés de duel : direction la finale." : "Vous avez gagné votre duel : direction la finale." };
      if (st.statut === "elimine") return { negatif: true, titre: "Éliminés", texte: "Votre équipe a perdu son duel… rendez-vous au repêchage !" };
      return null;
    },
    detailTable: function (S, eid, eqs) {
      var st = S.equipes[eid] || {}, c = cfgDe(this, S), adv = this.adversaire(S, eid);
      return [adv ? OLY.numEq((eqs || {})[adv] || {}) : "exempt", (st.marche || 0) + " / " + c.marches, (st.erreurs || 0) + " / " + c.erreursChute, st.secu != null ? "🔒 " + st.secu : "—",
        { qualifie: "✅ qualifiée", en_jeu: "en jeu", elimine: "❌ éliminée" }[st.statut]];
    },
    colonnes: ["Adversaire", "Marche", "Erreurs", "Sécurisée", "État"]
  };

  /* ================================================== 4. LE CARROUSEL */
  /* X salles de Y équipes : les premières bonnes réponses entrent dans les salles,
     une salle pleine se ferme ; la manche s'arrête quand toutes les salles sont pleines
     ou que le chrono de la manche est écoulé. */
  J.carrousel = {
    id: "carrousel", num: 4, nom: "Le Carrousel", phase: 1, aScore: true, avecParticipants: true, reserve: true,
    rythme: true,
    REGLAGES: Object.assign({}, COMMUNS, { nbQuestions: 150, dureeQ: 20, pause: 3, tempsMaxMin: 20, nbParticipants: 0, manches: 3,
      salles: [6, 5, 4], groupes: [3], justesRequises: 3, pointsBonne: 2, points: [10, 8, 6, 5, 4, 3], dureeMancheMin: 5, tour: 8,
      bonusFin: [], ordre: "hasard", mode: "rythme", penalite: 5, ordreParEquipe: false }),
    champs: [{ id: "justesRequises", label: "Bonnes réponses à cumuler pour entrer dans une salle", type: "nombre" },
             { id: "penalite", label: "Attente après une erreur (s)", type: "nombre" },
             { id: "manches", label: "Nombre de manches", type: "nombre" },
             { id: "salles", label: "Salles par manche (ex. 6,5,4 — la dernière valeur se répète)", type: "liste" },
             { id: "groupes", label: "Équipes par salle (ex. 3, ou 3,3,2 selon la manche)", type: "liste" },
             { id: "pointsBonne", label: "Points par bonne réponse", type: "nombre" },
             { id: "points", label: "Bonus selon la salle (1re salle remplie, 2e, 3e…) — seulement pour les équipes entrées par leurs bonnes réponses", type: "liste" },
             { id: "dureeMancheMin", label: "Chrono d'une manche (min)", type: "nombre" },
             { id: "tour", label: "Compte à rebours avant chaque manche (s)", type: "nombre" },
             { id: "tempsMaxMin", label: "Temps maximum du jeu (min)", type: "nombre" },
             { id: "nbQuestions", label: "Réserve de questions", type: "nombre" },
             { id: "ordreParEquipe", label: "mêmes questions pour toutes les équipes, chacune dans un ordre différent (sinon : questions différentes pour chaque équipe)", type: "case" },
             { id: "nbParticipants", label: "Équipes en jeu (0 = toutes)", type: "nombre", participants: true }].concat(CHAMPS_COMMUNS.filter(function (c) { return c.id !== "autoValider" && c.id !== "dureeFichier"; })),
    val: function (l, m) { l = liste(l); return l.length ? Number(l[Math.min(m - 1, l.length - 1)]) || 1 : 1; },
    nbSalles: function (S, m) { return Math.max(1, this.val(cfgDe(this, S).salles, m)); },
    parSalle: function (S, m) { return Math.max(1, this.val(cfgDe(this, S).groupes, m)); },
    pointsSalle: function (S, k) { var l = liste(cfgDe(this, S).points); return l.length ? Number(l[Math.min(k, l.length - 1)]) || 0 : 0; },
    mancheNum: function (S) { return Number((S.manche || {}).num) || 1; },
    /* salles[k] = équipes assises dans la salle k (ordre d'arrivée) pour la manche m */
    salles: function (S, m) {
      var n = this.nbSalles(S, m), out = [];
      for (var k = 0; k < n; k++) out.push([]);
      participants(S).forEach(function (e) {
        var pl = ((S.equipes[e] || {}).places || {})[m];
        if (pl && out[pl.salle]) out[pl.salle].push({ eid: e, ordre: pl.ordre });
      });
      return out.map(function (l) { return l.sort(function (a, b) { return a.ordre - b.ordre; }).map(function (x) { return x.eid; }); });
    },
    capacite: function (S, m) { return Math.min(participants(S).length, this.nbSalles(S, m) * this.parSalle(S, m)); },
    assis: function (S, m) { return participants(S).filter(function (e) { return !!(((S.equipes[e] || {}).places || {})[m]); }); },
    init: function (eids) { var e = {}; eids.forEach(function (id) { e[id] = { points: 0 }; }); return { equipes: e, manche: { num: 1 } }; },
    actifs: function (S) { var m = this.mancheNum(S); return participants(S).filter(function (e) { return !(((S.equipes[e] || {}).places || {})[m]); }); },
    mancheFinie: function (S) { var m = this.mancheNum(S); return this.assis(S, m).length >= this.capacite(S, m); },
    avancer: function (S, q, p, reps, ctx) {
      var self = this, md = M(ctx), m = this.mancheNum(S), act = this.actifs(S), ev = evaluer(q, p, sansGel(reps, md.gel), act, ctx.tol);
      var maj = {}, res = {}, Y = this.parSalle(S, m), sal = this.salles(S, m), ordre = this.assis(S, m).length;
      var justes = act.filter(function (e) { return ev[e].correct; }).sort(function (a, b) { return ev[a].tempsMs - ev[b].tempsMs; });
      var fermees = [];
      act.forEach(function (eid) { res[eid] = Object.assign(base(ev[eid]), { points: 0, unite: "pts", gele: !!md.gel[eid] }); });
      justes.forEach(function (eid) {
        var k = -1;
        for (var i = 0; i < sal.length; i++) if (sal[i].length < Y) { k = i; break; }
        if (k < 0) { res[eid].plein = true; return; }
        sal[k].push(eid); ordre++;
        var gain = self.pointsSalle(S, k);
        if (md.double[eid]) gain *= 2;
        maj["equipes/" + eid + "/places/" + m] = { salle: k, ordre: ordre, t: ev[eid].tempsMs };
        maj["equipes/" + eid + "/points"] = (Number(S.equipes[eid].points) || 0) + gain;
        res[eid].points = gain; res[eid].salle = k + 1; res[eid].double = !!md.double[eid];
        if (sal[k].length >= Y) fermees.push(k + 1);
      });
      if (fermees.length) Object.keys(res).forEach(function (e) { res[e].fermees = fermees; });
      return { maj: maj, resultats: res };
    },
    fini: function (S) { return S.etat === "termine"; },
    score: function (st, S) { return (Number(st.justes) || 0) * (Number(cfgDe(this, S).pointsBonne) || 0) + (Number(st.bonusSalles) || 0); },
    classement: function (S) {
      var self = this;
      return participants(S).sort(function (a, b) {
        var x = S.equipes[a], y = S.equipes[b];
        return self.score(y, S) - self.score(x, S) || Object.keys(y.places || {}).length - Object.keys(x.places || {}).length;
      });
    },
    justesManche: function (S, eid) { return Number((((S.equipes || {})[eid] || {}).justesM || {})[this.mancheNum(S)]) || 0; },
    placeCourante: function (S, eid) { return (((S.equipes || {})[eid] || {}).places || {})[this.mancheNum(S)] || null; },
    entete: function (S, eid) {
      var pl = this.placeCourante(S, eid), st = S.equipes[eid] || {};
      return (pl ? "Salle " + (pl.salle + 1) : this.justesManche(S, eid) + "/" + (Number(cfgDe(this, S).justesRequises) || 1) + " bonnes réponses") + " · " + this.score(st, S) + " pts";
    },
    statut: function (S, eid) {
      if (!S || !S.equipes || !S.equipes[eid]) return null;
      var pl = this.placeCourante(S, eid), m = this.mancheNum(S);
      if (pl) return { titre: "🚪 Salle " + (pl.salle + 1), texte: pl.auto ? "Fin du chrono : votre équipe a été placée dans une salle grâce à ses bonnes réponses (sans bonus). Attendez la manche suivante." :
        "Votre équipe est à l'abri pour la manche " + m + " (bonus +" + this.pointsSalle(S, pl.salle) + " pts). Attendez la manche suivante en regardant l'arène." };
      if ((S.manche || {}).fermee) return { titre: "Pas de salle…", texte: "Toutes les salles sont fermées : aucun point sur la manche " + m + ".", negatif: true };
      return null;
    },
    detailTable: function (S, eid) {
      var st = S.equipes[eid] || {}, n = Number(S.manchesJouees) || this.mancheNum(S), l = [];
      for (var m = 1; m <= n; m++) { var pl = (st.places || {})[m]; l.push("M" + m + " : " + (pl ? "S" + (pl.salle + 1) + (pl.auto ? "*" : "") : "—")); }
      return [l.join(" · "), (st.justes || 0) + " (" + this.justesManche(S, eid) + " cette manche)", st.bonusSalles || 0, this.score(st, S)];
    },
    colonnes: ["Salles (par manche)", "Bonnes réponses", "Bonus salles", "Points"]
  };


  /* ================================================== 6. LES INDICES (phase 2, duels) */
  /* Un mot à deviner, des indices dévoilés un à un. Une seule tentative par mot :
     plus on valide tôt, plus on marque ; une réponse fausse vaut 0. */
  J.indices = {
    id: "indices", num: 6, nom: "Les Indices", phase: 2, aScore: false, perso: true, duels: true, banque: "mots", libelleQ: "Mot",
    REGLAGES: Object.assign({}, COMMUNS, { nbMots: 6, nbIndices: 5, points: [10, 8, 6, 4, 2], dureeIndice: 60, pause: 7, tempsMaxMin: 30, nbParticipants: 8, ordre: "hasard" }),
    champs: [{ id: "nbMots", label: "Nombre de mots à deviner", type: "nombre" },
             { id: "nbIndices", label: "Nombre d'indices par mot (au plus)", type: "nombre" },
             { id: "points", label: "Points selon l'indice (validé après l'indice 1, 2, 3…)", type: "liste" },
             { id: "dureeIndice", label: "Délai avant l'indice suivant (s)", type: "nombre" },
             { id: "pause", label: "Pause après la révélation du mot (s)", type: "nombre" },
             { id: "tempsMaxMin", label: "Temps maximum du jeu (min)", type: "nombre" },
             { id: "nbParticipants", label: "Nombre d'équipes en jeu", type: "nombre", participants: true },
             { id: "module", label: "Module", type: "module" },
             { id: "ordre", label: "Ordre des mots", type: "choix", options: [["fichier", "Ordre du fichier"], ["hasard", "Au hasard"]] },
             { id: "exclureJouees", label: "exclure les mots déjà joués", type: "case" }],
    avecParticipants: true,
    pointsIndice: function (S, niveau) { var l = liste(cfgDe(this, S).points); return l.length ? Number(l[Math.min(Math.max(1, niveau) - 1, l.length - 1)]) || 0 : 0; },
    init: function (eids) {
      var e = {}, duels = {}, n = eids.length, k = 0;
      for (var i = 0; i < Math.floor(n / 2); i++) {
        var a = eids[i], b = eids[n - 1 - i];
        duels[k] = { a: a, b: b };
        e[a] = { statut: "en_jeu", duel: k, cote: "a", points: 0, trouves: 0, temps: 0 };
        e[b] = { statut: "en_jeu", duel: k, cote: "b", points: 0, trouves: 0, temps: 0 };
        k++;
      }
      if (n % 2) e[eids[Math.floor(n / 2)]] = { statut: "qualifie", exempt: true, points: 0, trouves: 0, temps: 0 };
      return { equipes: e, duels: duels };
    },
    actifs: function (S) { return participants(S).filter(function (e) { return !S.equipes[e].exempt; }); },
    /* comparaison dans un duel : points, puis mots trouvés, puis temps cumulé le plus court */
    compare: function (x, y) { return ((y.points || 0) - (x.points || 0)) || ((y.trouves || 0) - (x.trouves || 0)) || ((x.temps || 0) - (y.temps || 0)); },
    vainqueurDuel: function (S, d) {
      var c = this.compare(S.equipes[d.a] || {}, S.equipes[d.b] || {});
      return c < 0 ? d.a : c > 0 ? d.b : null;
    },
    fini: function (S) { return S.etat === "termine"; },
    /* « Terminer le jeu » avant la fin : chaque duel est décidé sur les mots déjà joués
       (points, puis mots trouvés, puis temps ; égalité parfaite : tirage au sort) */
    forcer: function (S) {
      var self = this, maj = {};
      Object.keys(S.duels || {}).forEach(function (k) {
        var d = S.duels[k];
        if (!d || d.vainqueur || !S.equipes[d.a] || !S.equipes[d.b]) return;
        var v = self.vainqueurDuel(S, d) || (Math.random() < 0.5 ? d.a : d.b);
        maj["duels/" + k + "/vainqueur"] = v;
        maj["equipes/" + d.a + "/statut"] = v === d.a ? "qualifie" : "elimine";
        maj["equipes/" + d.b + "/statut"] = v === d.b ? "qualifie" : "elimine";
      });
      return maj;
    },
    classement: function (S) {
      var self = this;
      return participants(S).sort(function (a, b) {
        var x = S.equipes[a], y = S.equipes[b], q = (y.statut === "qualifie") - (x.statut === "qualifie");
        return q || self.compare(x, y);
      });
    },
    entete: function (S, eid) { var st = S.equipes[eid] || {}; return (st.points || 0) + " pts · " + (st.trouves || 0) + " mot" + ((st.trouves || 0) > 1 ? "s" : ""); },
    statut: function (S, eid, eqs) {
      var st = S.equipes[eid];
      if (!st) return null;
      if (st.exempt) return { titre: "Qualifiés d'office", texte: "Votre équipe n'a pas d'adversaire dans ce tour." };
      if (S.etat === "termine" && st.statut === "qualifie") return { titre: "Qualifiés !", texte: "Vous remportez votre duel des Indices." };
      if (S.etat === "termine" && st.statut === "elimine") return { titre: "Éliminés…", texte: "Votre adversaire a marqué plus de points.", negatif: true };
      return null;
    },
    adversaire: function (S, eid) { var st = S.equipes[eid] || {}, d = (S.duels || {})[st.duel]; return d ? (d.a === eid ? d.b : d.a) : null; },
    detailTable: function (S, eid, eqs) {
      var st = S.equipes[eid] || {}, adv = this.adversaire(S, eid);
      return [adv ? OLY.numEq((eqs || {})[adv] || {}) : "—", st.points || 0, st.trouves || 0, ((st.temps || 0) / 1000).toFixed(1) + " s",
        st.statut === "qualifie" ? "✅ qualifiée" : st.statut === "elimine" ? "❌ éliminée" : "en jeu"];
    },
    colonnes: ["Adversaire", "Points", "Mots trouvés", "Temps", "État"]
  };

  /* ================================================== DUEL DES CARTES (jeu de réserve) */
  J.cartes = {
    id: "cartes", num: 0, etiquette: "Jeu de réserve", nom: "Duel des cartes", phase: 1, aScore: true, avecParticipants: true,
    REGLAGES: Object.assign({}, COMMUNS, { nbQuestions: 25, dureeQ: 30, tempsMaxMin: 30, nbParticipants: 0, dureeCible: 12, pointsBonne: 2, vol: 2, bonusFin: [10, 8, 6, 4, 2] }),
    champs: [{ id: "nbQuestions", label: "Nombre de questions", type: "nombre" },
             { id: "tempsMaxMin", label: "Temps maximum (min)", type: "nombre" },
             { id: "nbParticipants", label: "Équipes en jeu (0 = toutes)", type: "nombre", participants: true },
             { id: "dureeCible", label: "Temps pour choisir sa cible (s)", type: "nombre" },
             { id: "pointsBonne", label: "Points par bonne réponse", type: "nombre" },
             { id: "vol", label: "Points volés par attaque", type: "nombre" },
             { id: "bonusFin", label: "Bonus de fin selon l'ordre (1re, 2e, 3e…) — équipes ayant répondu à toutes les questions ; rien pour les autres", type: "liste" }].concat(CHAMPS_COMMUNS),
    actionAvantQuestion: "cible",
    init: function (eids) { var e = {}; eids.forEach(function (id) { e[id] = { points: 0 }; }); return { equipes: e }; },
    appliquerAction: function (S, type, actions) {
      var maj = {};
      participants(S).forEach(function (eid) {
        var c = (actions || {})[eid];
        maj["equipes/" + eid + "/cible"] = (c && c !== eid && S.equipes[c]) ? c : null;
      });
      return maj;
    },
    actifs: function (S) { return participants(S); },
    avancer: function (S, q, p, reps, ctx) {
      var md = M(ctx), c = cfgDe(this, S), act = this.actifs(S), ev = evaluer(q, p, sansGel(reps, md.gel), act, ctx.tol), delta = {}, res = {}, maj = {};
      var vol = Number(c.vol) || 0;
      act.forEach(function (eid) {
        delta[eid] = ev[eid].correct ? (Number(c.pointsBonne) || 0) * (md.double[eid] ? 2 : 1) : 0;
        res[eid] = Object.assign(base(ev[eid]), { unite: "pts", attaques: [], subies: [] });
      });
      act.forEach(function (att) {
        var cib = S.equipes[att].cible;
        if (!cib || !ev[cib]) return;
        var a = ev[att].correct, t = ev[cib].correct, issue = "neutre";
        if (a && !t) { delta[att] += vol; delta[cib] -= vol; issue = "reussie"; }
        else if (!a && t) { delta[att] -= vol; delta[cib] += vol; issue = "ratee"; }
        res[att].attaque = { cible: cib, issue: issue };
        res[cib].subies.push({ par: att, issue: issue });
      });
      act.forEach(function (eid) {
        if (delta[eid] < 0 && md.passe[eid]) { delta[eid] = 0; res[eid].neutre = true; }
        if (delta[eid] < 0 && md.mal[eid]) { delta[eid] *= 2; res[eid].maudit = true; }
        var avant = Number(S.equipes[eid].points) || 0, apres = Math.max(0, avant + delta[eid]);
        maj["equipes/" + eid + "/points"] = apres;
        res[eid].points = apres - avant;
        if (!res[eid].subies.length) delete res[eid].subies;
        delete res[eid].attaques;
      });
      return { maj: maj, resultats: res };
    },
    fini: function () { return false; },
    score: function (st) { return Number(st.points) || 0; },
    classement: function (S) { return participants(S).sort(function (a, b) { return (S.equipes[b].points || 0) - (S.equipes[a].points || 0); }); },
    entete: function (S, eid, equipes) {
      var st = S.equipes[eid] || {};
      return (st.points || 0) + " pts" + (st.cible ? " · cible " + OLY.numEq(((equipes || {})[st.cible] || {})) : "");
    },
    statut: function () { return null; },
    detailTable: function (S, eid, equipes) {
      var st = S.equipes[eid] || {};
      return [st.points || 0, st.cible ? "→ " + OLY.numEq(((equipes || {})[st.cible] || {})) : ""];
    },
    colonnes: ["Points", "Cible"]
  };

  /* ================================================== 7. LE SABLIER (relais) */
  J.sablier = {
    id: "sablier", num: 0, etiquette: "Jeu de réserve", nom: "Le Sablier", phase: 2, aScore: false, perso: true, avecParticipants: true,
    REGLAGES: Object.assign({}, COMMUNS, { dureeMembre: 120, membres: 4, serie: 3, bonusSerie: 1, penalite: 1,
      nbParticipants: 6, nbQualifies: 3, ordreJeu: "faible", nbQuestions: 400, ordre: "hasard" }),
    champs: [{ id: "dureeMembre", label: "Chrono par membre (s)", type: "nombre" },
             { id: "membres", label: "Membres par équipe", type: "nombre" },
             { id: "serie", label: "Série pour un bonus (bonnes réponses d'affilée)", type: "nombre" },
             { id: "bonusSerie", label: "Bonus de série (points)", type: "nombre" },
             { id: "penalite", label: "Pénalité par mauvaise réponse", type: "nombre" },
             { id: "nbQualifies", label: "Équipes qualifiées à l'issue", type: "nombre" },
             { id: "ordreJeu", label: "Ordre de passage", type: "choix", options: [["faible", "La moins bien classée d'abord"], ["fort", "La mieux classée d'abord"]] },
             { id: "nbParticipants", label: "Nombre d'équipes en jeu", type: "nombre", participants: true },
             { id: "module", label: "Module", type: "module" },
             { id: "exclureJouees", label: "exclure les questions déjà jouées", type: "case" }],
    init: function (eids, c) {
      var e = {}, ordre = c.ordreJeu === "fort" ? eids.slice() : eids.slice().reverse();
      ordre.forEach(function (id, i) { e[id] = { points: 0, passage: i + 1 }; });
      return { equipes: e, ordre: ordre, tour: { i: 0, membre: 1, etat: "attente" } };
    },
    equipeEnCours: function (S) { return S && S.ordre && S.tour ? S.ordre[S.tour.i] : null; },
    score: function (st) { return Number(st.points) || 0; },
    classement: function (S) { return participants(S).sort(function (a, b) { return (S.equipes[b].points || 0) - (S.equipes[a].points || 0); }); },
    entete: function (S, eid) {
      var st = S.equipes[eid] || {}, c = cfgDe(this, S);
      return (st.points || 0) + " pts" + (this.equipeEnCours(S) === eid ? " · membre " + S.tour.membre + "/" + c.membres : "");
    },
    statut: function (S, eid) {
      var st = S.equipes[eid];
      if (!st) return { negatif: true, titre: "Hors jeu", texte: "Votre équipe ne participe pas à cette épreuve." };
      if (st.statut === "qualifie") return { titre: "Qualifiés !", texte: "Score final : " + (st.points || 0) + " points." };
      if (st.statut === "elimine") return { negatif: true, titre: "Éliminés", texte: "Score final : " + (st.points || 0) + " points. Bravo pour votre parcours !" };
      if (this.equipeEnCours(S) !== eid || S.etat !== "en_cours") {
        return st.fait ? { titre: (st.points || 0) + " pts", texte: "Votre tour est terminé. Regardez les autres équipes sur l'arène." }
                       : { titre: "Passage n°" + st.passage, texte: "Ce n'est pas encore votre tour. Préparez l'ordre de passage de vos membres !" };
      }
      return null;
    },
    detailTable: function (S, eid) {
      var st = S.equipes[eid] || {}, m = st.membres || {};
      return ["n°" + st.passage, Object.keys(m).sort().map(function (k) { return "M" + k + " : " + (m[k].points || 0); }).join(" · ") +
        (st.statut === "qualifie" ? " ✅" : st.statut === "elimine" ? " ❌" : "")];
    },
    colonnes: ["Passage", "Membres"],
    fini: function (S) { return S.etat === "termine"; }
  };

  /* ================================================== 8. LA FINALE AU BUZZER (3 équipes, une manche par étudiant) */
  J.face = {
    id: "face", num: 0, etiquette: "Finale", nom: "La Finale au buzzer", phase: 2, aScore: false, perso: true, avecParticipants: true,
    REGLAGES: Object.assign({}, COMMUNS, { qParManche: 5, manches: 3, points: 1, lecture: 3, dureeBuzz: 12, dureeReponse: 12, pause: 5,
      nbParticipants: 3, nbQuestions: 400, ordre: "hasard", reveler: true }),
    champs: [{ id: "qParManche", label: "Questions par manche", type: "nombre" },
             { id: "manches", label: "Nombre de manches (un étudiant de chaque équipe par manche)", type: "nombre" },
             { id: "points", label: "Points par bonne réponse", type: "nombre" },
             { id: "lecture", label: "Temps de lecture avant le buzzer (s)", type: "nombre" },
             { id: "dureeBuzz", label: "Temps pour buzzer (s)", type: "nombre" },
             { id: "dureeReponse", label: "Temps pour répondre (s)", type: "nombre" },
             { id: "pause", label: "Pause après chaque question (s)", type: "nombre" },
             { id: "reveler", label: "montrer la bonne réponse quand personne ne trouve", type: "case" },
             { id: "nbParticipants", label: "Équipes en jeu (finalistes)", type: "nombre", participants: true },
             { id: "module", label: "Module", type: "module" },
             { id: "exclureJouees", label: "exclure les questions déjà jouées", type: "case" }],
    init: function (eids) {
      var e = {};
      eids.forEach(function (id, i) { e[id] = { points: 0, manches: {}, justes: 0, seed: i + 1 }; });
      return { equipes: e, manche: 1, qManche: 0 };
    },
    score: function (st) { return Number(st.points) || 0; },
    classement: function (S) {
      var o = { champion: 0 };
      return participants(S).sort(function (a, b) {
        var x = S.equipes[a], y = S.equipes[b];
        return ((o[y.statut] === 0) - (o[x.statut] === 0)) || ((y.points || 0) - (x.points || 0)) || ((y.justes || 0) - (x.justes || 0)) || (x.seed - y.seed);
      });
    },
    entete: function (S, eid) { var st = S.equipes[eid] || {}; return "Manche " + (S.manche || 1) + " · " + (st.points || 0) + " pt" + ((st.points || 0) > 1 ? "s" : ""); },
    statut: function (S, eid) {
      var st = S.equipes[eid];
      if (!st) return { negatif: true, titre: "Finale", texte: "Les 3 équipes finalistes s'affrontent. Regardez l'arène !" };
      if (st.statut === "champion") return { titre: "🏆 CHAMPIONS !", texte: "Votre équipe remporte les Olympiades !" };
      if (st.statut === "deuxieme") return { titre: "2e place", texte: "Superbe finale !" };
      if (st.statut === "troisieme") return { titre: "3e place", texte: "Bravo pour votre parcours jusqu'en finale !" };
      if (S.mortSubite && S.mortSubite.indexOf && S.mortSubite.indexOf(eid) < 0 && S.etat === "en_cours") return { titre: "Mort subite", texte: "Les équipes à égalité se départagent. Regardez l'arène." };
      return null;
    },
    detailTable: function (S, eid) {
      var st = S.equipes[eid] || {}, m = st.manches || {};
      return [Object.keys(m).sort().map(function (k) { return "M" + k + " : " + m[k]; }).join(" · ") || "—", st.points || 0,
        { champion: "🏆 1re", deuxieme: "2e", troisieme: "3e" }[st.statut] || "en jeu"];
    },
    colonnes: ["Manches", "Points", "Place"],
    fini: function (S) { return S.etat === "termine"; }
  };

  /* Musique jouée pendant le chrono de chaque question (fichier son/<jeu>.mp3) */
  OLY.PHASES_MUSIQUE = { libre: ["question"], soleil: ["question"], battle: ["question"], billes: ["question"], corde: ["question"], escalier: ["question"],
    carrousel: ["question", "carrousel_rythme"], inseparables: ["insep_q"], indices: ["indices"], pont: ["pont"], face: ["action"], biscuits: ["question"], cartes: ["question"], sablier: ["question"] };
  Object.keys(J).forEach(function (id) {
    var j = J[id];
    j.REGLAGES = Object.assign({ musique: "auto" }, j.REGLAGES);
    /* Répartition des questions par niveau : d'abord les faciles, puis les moyennes, puis les difficiles */
    if (j.banque !== "mots" && !(j.champs || []).some(function (c) { return c.id === "nbN1"; })) {
      j.REGLAGES = Object.assign({ nbN1: 0, nbN2: 0, nbN3: 0 }, j.REGLAGES);
      j.champs = (j.champs || []).concat([
        { id: "nbN1", label: "Questions faciles (niveau 1) — 0 partout = pas de répartition", type: "nombre" },
        { id: "nbN2", label: "Questions moyennes (niveau 2)", type: "nombre" },
        { id: "nbN3", label: "Questions difficiles (niveau 3)", type: "nombre" }]);
    }
    if (!(j.champs || []).some(function (c) { return c.id === "musique"; }))
      j.champs = (j.champs || []).concat([{ id: "musique", label: "Musique pendant le chrono des questions" + (id === "carrousel" ? " (en boucle jusqu'à ce que les salles soient pleines)" : ""),
        type: "choix", options: [["auto", "Automatique : mon son importé, sinon son/" + id + ".mp3" + (id === "soleil" || id === "carrousel" ? ", sinon la mélodie du jeu" : "")],
          ["importe", "Mon son importé (bouton ci-dessous)"], ["dossier", "Fichier du dossier son/" + id + ".mp3"]]
          .concat(id === "soleil" || id === "carrousel" ? [["melodie", "Mélodie intégrée du jeu"]] : [])
          .concat([["tambours", "Son généré : tambours de l'arène"], ["electro", "Son généré : électro"], ["horloge", "Son généré : horloge (tic-tac)"], ["aucune", "Aucun : garder la musique d'ambiance"]]) }]);
  });
  OLY.JEUX = J;
  /* Les Inséparables n'existe qu'en Mode Classe (chaque étudiant a son téléphone) */
  OLY.ORDRE_JEUX = ["libre", "soleil", "battle", "billes", "inseparables", "carrousel", "biscuits", "cartes", "corde", "indices", "escalier", "sablier", "pont", "face"]
    .filter(function (id) { return J[id] && (!J[id].classe || OLY.CLASSE); });
  /* « Jeu 3 · Les Billes », « Repêchage · Pont de verre », « Finale · … » */
  OLY.titreJeu = function (id) { var j = J[id] || {}; return j.etiquette ? j.etiquette : j.num ? "Jeu " + j.num : ""; };
  OLY.cfgJeu = function (id, S) { return cfgDe(J[id], S); };

  /* Option « jusqu'à la fin du temps » : le jeu pose des questions tant que le temps maximum n'est pas écoulé */
  OLY.JEUX_TEMPS = ["libre", "soleil", "biscuits", "billes", "battle", "cartes", "escalier"];
  OLY.JEUX_TEMPS.forEach(function (id) {
    if (!J[id]) return;
    J[id].REGLAGES = Object.assign({}, J[id].REGLAGES, { jusquAuTemps: false });
    var ch = J[id].champs.slice(), k = ch.map(function (x) { return x.id; }).indexOf("nbQuestions");
    ch.splice(k >= 0 ? k + 1 : ch.length, 0, { id: "jusquAuTemps", label: "poser des questions jusqu'à la fin du temps maximum (le nombre de questions ne compte plus)", type: "case" });
    J[id].champs = ch;
  });
  OLY.jusquAuTemps = function (id, c) { return !!(c && c.jusquAuTemps && OLY.JEUX_TEMPS.indexOf(id) >= 0 && Number(c.tempsMaxMin) > 0); };

  /* Mode Classe : 1, 2, 3 Soleil et Battle royale en questions individuelles
     (chaque joueur reçoit sa propre question, même chrono pour tous, révélation commune) */
  OLY.JEUX_INDIV = ["soleil", "battle"];
  if (OLY.CLASSE) OLY.JEUX_INDIV.forEach(function (id) {
    J[id].REGLAGES = Object.assign({}, J[id].REGLAGES, { qIndiv: true });
    J[id].champs = J[id].champs.concat([{ id: "qIndiv", label: "questions individuelles : chaque joueur reçoit une question différente (même chrono pour tous)", type: "case" }]);
  });

  /* Comptage des questions jouées / répondues (pour le bonus de fin du Quiz et des Cartes) */
  /* + compteurs de départage : bonnes réponses et temps cumulé des bonnes réponses */
  ["libre", "cartes", "soleil", "biscuits", "billes", "carrousel", "battle"].forEach(function (id) {
    var f = J[id].avancer;
    J[id].avancer = function (S, q, p, reps, ctx) {
      var r = f.apply(this, arguments), gel = M(ctx).gel;
      function poser(e, champ, v) {
        var k = "equipes/" + e;
        if (r.maj[k] && typeof r.maj[k] === "object") r.maj[k][champ] = v; else r.maj[k + "/" + champ] = v;
      }
      if (id === "libre" || id === "cartes") r.maj["jouees"] = (Number(S.jouees) || 0) + 1;
      Object.keys(r.resultats || {}).forEach(function (e) {
        var x = r.resultats[e], st = S.equipes[e] || {};
        if ((id === "libre" || id === "cartes") && (!x.sansReponse || gel[e])) poser(e, "repondues", (Number(st.repondues) || 0) + 1);
        if (x.correct) {
          poser(e, "justes", (Number(st.justes) || 0) + 1);
          poser(e, "tempsJustes", (Number(st.tempsJustes) || 0) + Math.max(0, Number(x.tempsMs) || 0));
        }
      });
      return r;
    };
  });

  /* Séries 🔥 : bonnes réponses d'affilée. Affichées dans tous les jeux à questions communes ;
     dans les jeux à points, un bonus optionnel récompense chaque bonne réponse à partir de la 2e d'affilée. */
  OLY.JEUX_SERIE = ["libre", "soleil", "battle", "billes", "biscuits", "cartes", "corde", "escalier"];
  OLY.JEUX_SERIE.forEach(function (id) {
    var j = J[id]; if (!j || !j.avancer) return;
    if (j.aScore) {
      j.REGLAGES = Object.assign({ bonusSerie: 0 }, j.REGLAGES);
      var champ = { id: "bonusSerie", label: "Bonus de série 🔥 : points en plus par bonne réponse d'affilée à partir de la 2e (0 = séries affichées, sans bonus)", type: "nombre" };
      var k = (j.champs || []).map(function (c) { return c.id; }).indexOf("dureeQ");
      if (k < 0) j.champs.push(champ); else j.champs.splice(k, 0, champ);
      var sc = j.score;
      j.score = function (st) { return sc.apply(this, arguments) + (Number((st || {}).serieBonus) || 0); };
    }
    var f = j.avancer;
    j.avancer = function (S, q, p, reps, ctx) {
      var r = f.apply(this, arguments), b = j.aScore ? Number(cfgDe(j, S).bonusSerie) || 0 : 0;
      function poser(e, champ, v) {
        var cle = "equipes/" + e;
        if (r.maj[cle] && typeof r.maj[cle] === "object") r.maj[cle][champ] = v; else r.maj[cle + "/" + champ] = v;
      }
      Object.keys(r.resultats || {}).forEach(function (e) {
        var x = r.resultats[e], st = S.equipes[e] || {}, av = Number(st.serie) || 0, nv = x.correct ? av + 1 : 0;
        poser(e, "serie", nv); x.serie = nv;
        if (nv > (Number(st.serieMax) || 0)) poser(e, "serieMax", nv);
        if (x.correct && b && av >= 1) { var g = b * av; poser(e, "serieBonus", (Number(st.serieBonus) || 0) + g); x.bonusSerie = g; }
      });
      return r;
    };
  });

  /* Bonus de fin de jeu : condition « a fini le jeu » propre à chaque jeu */
  var FIN = {
    libre: function (st, S) { return S.etat === "termine" && (Number(S.jouees) || 0) > 0 && (Number(st.repondues) || 0) >= Number(S.jouees); },
    cartes: function (st, S) { return S.etat === "termine" && (Number(S.jouees) || 0) > 0 && (Number(st.repondues) || 0) >= Number(S.jouees); },
    soleil: function (st) { return !!st.arrive; },
    biscuits: function (st, S) { return S.etat === "termine" && !st.casse; },
    billes: function (st, S) { return S.etat === "termine" && (Number(st.billes) || 0) > 0; },
    battle: function (st, S) { return S.etat === "termine" && !st.elimine; },
    carrousel: function (st, S) { var n = Number(S.manchesJouees) || 0; return S.etat === "termine" && n > 0 && Object.keys(st.places || {}).length >= n; }
  };
  OLY.FIN_JEU = { libre: "a répondu à toutes les questions", cartes: "a répondu à toutes les questions", soleil: "a franchi la ligne",
    biscuits: "biscuit intact", billes: "a encore des billes", carrousel: "est entrée dans une salle à chaque manche", battle: "est encore en vie à la fin" };
  OLY.aFini = function (id, S, eid) { return !!(FIN[id] && S && S.equipes && S.equipes[eid] && FIN[id](S.equipes[eid], S)); };
  /* Bonus de fin : selon l'ordre dans lequel les équipes ont fini (1re, 2e…) ; aucune pour celles qui n'ont pas fini */
  OLY.bonusFin = function (id, S) {
    var out = {}, l = liste(cfgDe(J[id], S).bonusFin), k = 0;
    participants(S).forEach(function (eid) { out[eid] = 0; });
    if (!l.length || !S || !S.equipes) return out;
    J[id].classement(S).forEach(function (eid) {
      if (!OLY.aFini(id, S, eid)) return;
      out[eid] = Number(l[Math.min(k, l.length - 1)]) || 0;
      if (k >= l.length) out[eid] = 0;
      k++;
    });
    return out;
  };
  /* Score du jeu pour le classement : points marqués dans le jeu + bonus de fin (ordre d'arrivée) */
  OLY.scoreJeu = function (id, S) {
    var n = OLY.score100(id, S), b = OLY.bonusFin(id, S), out = {};
    Object.keys(n).forEach(function (eid) { out[eid] = n[eid] + (b[eid] || 0); });
    return out;
  };
  OLY.classementJeu = function (id, S) {
    var jeu = J[id], ordre = jeu.classement(S);
    if (!jeu.aScore) return ordre;
    var t = OLY.scoreJeu(id, S);
    /* départage : plus de bonnes réponses, puis plus rapide en cumulé : une seule équipe pioche le joker */
    return ordre.slice().sort(function (a, b) {
      var A = S.equipes[a] || {}, B = S.equipes[b] || {};
      return (t[b] || 0) - (t[a] || 0) || (Number(B.justes) || 0) - (Number(A.justes) || 0) ||
        (Number(A.tempsJustes) || 0) - (Number(B.tempsJustes) || 0) || ordre.indexOf(a) - ordre.indexOf(b);
    });
  };

  /* Score d'un jeu ramené sur 100 (le meilleur = 100) */
  /* Points marqués dans le jeu (plus de ramenée sur 100 : la première équipe ne reçoit plus 100 d'office) */
  OLY.score100 = function (id, S) {
    var jeu = J[id], out = {};
    participants(S).forEach(function (eid) { out[eid] = Math.round(Number(jeu.score(S.equipes[eid], S)) || 0); });
    return out;
  };
})();
