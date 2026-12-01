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
      if (r) { l.choix = r.choix; l.tempsMs = r.at - partie.debut; l.correct = r.at <= fin && r.choix === question.reponse; }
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
    { id: "pause", label: "Pause après révélation (s)", type: "nombre" },
    { id: "module", label: "Module", type: "module" },
    { id: "ordre", label: "Ordre des questions", type: "choix", options: [["fichier", "Ordre du fichier"], ["hasard", "Au hasard"]] },
    { id: "dureeFichier", label: "utiliser la durée de chaque question du fichier", type: "case" },
    { id: "exclureJouees", label: "exclure les questions déjà jouées", type: "case" }
  ];
  var COMMUNS = { dureeFichier: false, pause: 6, module: "", ordre: "fichier", exclureJouees: true };

  var J = {};

  /* ================================================== 0. QUIZ */
  J.libre = {
    id: "libre", num: 0, nom: "Quiz", phase: 1, aScore: true, avecParticipants: true, compteOption: true,
    REGLAGES: Object.assign({}, COMMUNS, { nbQuestions: 20, dureeQ: 30, tempsMaxMin: 30, nbParticipants: 0,
      pointsBonne: 10, bonusVitesse: [3, 2, 1], compte: false, bonusFin: 10 }),
    champs: [{ id: "nbQuestions", label: "Nombre de questions", type: "nombre" },
             { id: "tempsMaxMin", label: "Temps maximum (min)", type: "nombre" },
             { id: "nbParticipants", label: "Équipes en jeu (0 = toutes)", type: "nombre", participants: true },
             { id: "pointsBonne", label: "Points par bonne réponse", type: "nombre" },
             { id: "bonusVitesse", label: "Bonus vitesse (1re, 2e, 3e…)", type: "liste" },
             { id: "bonusFin", label: "Bonus de fin de jeu (équipes ayant répondu à toutes les questions)", type: "nombre" },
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

  /* ================================================== 1. 1, 2, 3 SOLEIL */
  J.soleil = {
    id: "soleil", num: 1, nom: "1, 2, 3 Soleil", phase: 1, aScore: true, avecParticipants: true,
    REGLAGES: Object.assign({}, COMMUNS, { nbQuestions: 36, dureeQ: 40, tempsMaxMin: 30, nbParticipants: 0, distance: 54,
      bonusArrivee: [10, 7, 5, 3], bonusVitesse: [1, 1, 1], pasBonne: 2, pasSansReponse: 1, bonusFin: 10 }),
    champs: [{ id: "nbQuestions", label: "Nombre de questions", type: "nombre", distanceAuto: true },
             { id: "tempsMaxMin", label: "Temps maximum (min)", type: "nombre" },
             { id: "nbParticipants", label: "Équipes en jeu (0 = toutes)", type: "nombre", participants: true },
             { id: "distance", label: "Distance de la ligne (pas)", type: "nombre" },
             { id: "bonusArrivee", label: "Bonus d'arrivée (1er, 2e…)", type: "liste" },
             { id: "bonusFin", label: "Bonus de fin de jeu (équipes ayant franchi la ligne)", type: "nombre" }].concat(CHAMPS_COMMUNS),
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
    id: "biscuits", num: 2, nom: "Les Biscuits", phase: 1, aScore: true, avecParticipants: true, FORMES: FORMES,
    REGLAGES: Object.assign({}, COMMUNS, { nbQuestions: 25, dureeQ: 35, tempsMaxMin: 30, nbParticipants: 0, dureeChoix: 40,
      pointsBonne: 2, bonusVitesse: [1, 1, 1], bonusFin: 10 }),
    PRIVE: { cercle: 2, triangle: 3, etoile: 4, parapluie: 5 },
    champs: [{ id: "nbQuestions", label: "Nombre de questions", type: "nombre" },
             { id: "tempsMaxMin", label: "Temps maximum (min)", type: "nombre" },
             { id: "nbParticipants", label: "Équipes en jeu (0 = toutes)", type: "nombre", participants: true },
             { id: "dureeChoix", label: "Temps pour choisir la forme (s)", type: "nombre" },
             { id: "pointsBonne", label: "Points par bonne réponse", type: "nombre" },
             { id: "bonusFin", label: "Bonus de fin de jeu (biscuit intact à la fin)", type: "nombre" },
             { id: "cercle", label: "Fissures max · cercle (secret)", type: "nombre", prive: true },
             { id: "triangle", label: "Fissures max · triangle (secret)", type: "nombre", prive: true },
             { id: "etoile", label: "Fissures max · étoile (secret)", type: "nombre", prive: true },
             { id: "parapluie", label: "Fissures max · parapluie (secret)", type: "nombre", prive: true }].concat(CHAMPS_COMMUNS),
    actionDepart: "forme",
    init: function (eids) { var e = {}; eids.forEach(function (id) { e[id] = { fissures: 0, points: 0 }; }); return { equipes: e, nbCasses: 0 }; },
    appliquerAction: function (S, type, actions) {
      var maj = {};
      participants(S).forEach(function (eid) {
        var f = (actions || {})[eid];
        maj["equipes/" + eid + "/forme"] = FORMES.some(function (x) { return x.id === f; }) ? f : "cercle";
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
      return (f ? f.nom + " · " : "") + (st.fissures || 0) + " fissure" + ((st.fissures || 0) > 1 ? "s" : "") + " · " + (st.points || 0) + " pts";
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
      billesDepart: 10, miseMax: 5, bonusVitesse: [1, 1, 1], bonusFin: 10 }),
    champs: [{ id: "nbQuestions", label: "Nombre de questions", type: "nombre" },
             { id: "tempsMaxMin", label: "Temps maximum (min)", type: "nombre" },
             { id: "nbParticipants", label: "Équipes en jeu (0 = toutes)", type: "nombre", participants: true },
             { id: "dureeMise", label: "Temps pour miser (s)", type: "nombre" },
             { id: "billesDepart", label: "Billes au départ", type: "nombre" },
             { id: "miseMax", label: "Mise maximale", type: "nombre" },
             { id: "bonusFin", label: "Bonus de fin de jeu (équipes ayant encore des billes)", type: "nombre" }].concat(CHAMPS_COMMUNS),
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
    id: "corde", num: 4, nom: "Tir à la corde", phase: 2, aScore: false,
    REGLAGES: Object.assign({}, COMMUNS, { nbQuestions: 40, dureeQ: 30, crans: 3, maxQuestions: 15, nbParticipants: 6 }),
    champs: [{ id: "crans", label: "Crans pour gagner un duel", type: "nombre" },
             { id: "maxQuestions", label: "Questions avant la mort subite", type: "nombre" },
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
        else if (nbJouees >= c.maxQuestions && pos !== 0) v = pos < 0 ? d.a : d.b;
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
      return "Contre " + OLY.num3((equipes[adv] || {}).num || 0) + " · corde " + (avance > 0 ? "+" : "") + avance;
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

  /* ================================================== 5. PONT DE VERRE */
  J.pont = {
    id: "pont", num: 5, nom: "Pont de verre", phase: 2, aScore: false,
    REGLAGES: Object.assign({}, COMMUNS, { nbQuestions: 40, dureeQ: 25, dalles: 8, departage: "temps", types: "vf", nbParticipants: 3 }),
    champs: [{ id: "dalles", label: "Nombre de dalles", type: "nombre" },
             { id: "departage", label: "Si plusieurs équipes traversent", type: "choix", options: [["temps", "Temps de réponse cumulé"], ["mort_subite", "Mort subite"]] },
             { id: "types", label: "Questions utilisées", type: "choix", options: [["vf", "Vrai / faux seulement"], ["tous", "Toutes les questions"]] },
             { id: "nbParticipants", label: "Nombre d'équipes en jeu", type: "nombre", participants: true }].concat(CHAMPS_COMMUNS),
    avecParticipants: true,
    init: function (eids) { var e = {}; eids.forEach(function (id) { e[id] = { dalle: 0, temps: 0 }; }); return { equipes: e, nbChutes: 0 }; },
    actifs: function (S) {
      var c = cfgDe(this, S);
      return participants(S).filter(function (e) {
        var st = S.equipes[e];
        return !st.tombe && !(st.arrive && c.departage === "temps") && !S.gagnant;
      });
    },
    avancer: function (S, q, p, reps, ctx) {
      var c = cfgDe(this, S), act = this.actifs(S), ev = evaluer(q, p, reps, act, ctx.tol), maj = {}, res = {};
      var justes = act.filter(function (e) { return ev[e].correct; }), rejouee = justes.length === 0, nb = Number(S.nbChutes) || 0;
      var etats = {};
      participants(S).forEach(function (e) { etats[e] = Object.assign({}, S.equipes[e]); });
      act.forEach(function (eid) {
        var l = ev[eid], st = etats[eid];
        if (rejouee) { res[eid] = Object.assign(base(l), { rejouee: true, points: 0, unite: "dalle" }); return; }
        if (l.correct) { st.dalle = (st.dalle || 0) + 1; st.temps = (st.temps || 0) + l.tempsMs; if (st.dalle >= c.dalles) st.arrive = true; }
        else { st.tombe = true; st.ordreChute = ++nb; }
        maj["equipes/" + eid] = st;
        res[eid] = Object.assign(base(l), { points: l.correct ? 1 : 0, tombe: !!st.tombe, unite: "dalle" });
      });
      maj.nbChutes = nb;
      if (rejouee) maj.rejouee = (Number(S.rejouee) || 0) + 1;
      /* gagnant ? */
      var restants = Object.keys(etats).filter(function (e) { return !etats[e].tombe; });
      var enRoute = restants.filter(function (e) { return !etats[e].arrive; });
      var g = null;
      if (restants.length === 1) g = restants[0];
      else if (restants.length > 1 && enRoute.length === 0 && c.departage === "temps") {
        g = restants.sort(function (a, b) { return etats[a].temps - etats[b].temps; })[0];
      }
      if (g) maj.gagnant = g;
      return { maj: maj, resultats: res };
    },
    fini: function (S) { return !!S.gagnant; },
    forcer: function (S) {
      var r = participants(S).filter(function (e) { return !S.equipes[e].tombe; })
        .sort(function (a, b) { return (S.equipes[b].dalle - S.equipes[a].dalle) || (S.equipes[a].temps - S.equipes[b].temps); });
      return r.length ? { gagnant: r[0] } : {};
    },
    score: function () { return 0; },
    classement: function (S) {
      return participants(S).sort(function (a, b) {
        if (S.gagnant === a) return -1; if (S.gagnant === b) return 1;
        var x = S.equipes[a], y = S.equipes[b];
        return (!!x.tombe - !!y.tombe) || (y.dalle - x.dalle) || (x.temps - y.temps);
      });
    },
    entete: function (S, eid) { var st = S.equipes[eid] || {}; return "Dalle " + (st.dalle || 0) + " / " + cfgDe(this, S).dalles; },
    statut: function (S, eid) {
      var st = S.equipes[eid];
      if (!st) return { negatif: true, titre: "Hors jeu", texte: "Votre équipe ne participe pas à la finale." };
      if (S.gagnant === eid) return { titre: "CHAMPIONS !", texte: "Vous remportez les Olympiades de la Finance !" };
      if (st.tombe) return { negatif: true, titre: "Vous êtes tombés", texte: "Votre équipe quitte le pont. Bravo pour ce parcours !" };
      if (S.gagnant) return { titre: "Finale terminée", texte: "Bravo pour votre parcours jusqu'en finale !" };
      if (st.arrive && cfgDe(this, S).departage === "temps") return { titre: "Pont traversé !", texte: "Attendez les autres équipes : le temps cumulé départagera." };
      return null;
    },
    detailTable: function (S, eid) {
      var st = S.equipes[eid] || {};
      return [(st.dalle || 0) + " · " + OLY.formatTemps(st.temps || 0), S.gagnant === eid ? "🏆 champion" : st.tombe ? "💥 tombée" : st.arrive ? "traversé" : "sur le pont"];
    },
    colonnes: ["Dalle · temps", "État"]
  };

  /* ================================================== 6. DUEL DES CARTES */
  J.cartes = {
    id: "cartes", num: 6, nom: "Duel des cartes", phase: 1, aScore: true, avecParticipants: true,
    REGLAGES: Object.assign({}, COMMUNS, { nbQuestions: 25, dureeQ: 30, tempsMaxMin: 30, nbParticipants: 0, dureeCible: 12, pointsBonne: 2, vol: 2, bonusFin: 10 }),
    champs: [{ id: "nbQuestions", label: "Nombre de questions", type: "nombre" },
             { id: "tempsMaxMin", label: "Temps maximum (min)", type: "nombre" },
             { id: "nbParticipants", label: "Équipes en jeu (0 = toutes)", type: "nombre", participants: true },
             { id: "dureeCible", label: "Temps pour choisir sa cible (s)", type: "nombre" },
             { id: "pointsBonne", label: "Points par bonne réponse", type: "nombre" },
             { id: "vol", label: "Points volés par attaque", type: "nombre" },
             { id: "bonusFin", label: "Bonus de fin de jeu (équipes ayant répondu à toutes les questions)", type: "nombre" }].concat(CHAMPS_COMMUNS),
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
      return (st.points || 0) + " pts" + (st.cible ? " · cible " + OLY.num3(((equipes || {})[st.cible] || {}).num || 0) : "");
    },
    statut: function () { return null; },
    detailTable: function (S, eid, equipes) {
      var st = S.equipes[eid] || {};
      return [st.points || 0, st.cible ? "→ " + OLY.num3(((equipes || {})[st.cible] || {}).num || 0) : ""];
    },
    colonnes: ["Points", "Cible"]
  };

  /* ================================================== 7. LE SABLIER (relais) */
  J.sablier = {
    id: "sablier", num: 7, nom: "Le Sablier", phase: 2, aScore: false, perso: true, avecParticipants: true,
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

  /* ================================================== 8. LE FACE-À-FACE (buzzer) */
  J.face = {
    id: "face", num: 8, nom: "Le Face-à-face", phase: 2, aScore: false, perso: true, avecParticipants: true,
    REGLAGES: Object.assign({}, COMMUNS, { mode: "points", cible: 3, lecture: 3, dureeBuzz: 15, dureeReponse: 10, pause: 5,
      nbParticipants: 4, objectif: 1, nbQuestions: 400, ordre: "hasard" }),
    champs: [{ id: "mode", label: "Victoire d'un duel", type: "choix", options: [["points", "Premier à N points"], ["questions", "N questions (mort subite si égalité)"]] },
             { id: "cible", label: "N (points ou questions)", type: "nombre" },
             { id: "lecture", label: "Temps de lecture avant buzzer (s)", type: "nombre" },
             { id: "dureeBuzz", label: "Temps pour buzzer (s)", type: "nombre" },
             { id: "dureeReponse", label: "Temps pour répondre (s)", type: "nombre" },
             { id: "pause", label: "Pause après révélation (s)", type: "nombre" },
             { id: "objectif", label: "Tournoi : équipes restantes à la fin", type: "nombre" },
             { id: "nbParticipants", label: "Nombre d'équipes en jeu", type: "nombre", participants: true },
             { id: "module", label: "Module", type: "module" },
             { id: "ordre", label: "Ordre des questions", type: "choix", options: [["hasard", "Au hasard"], ["fichier", "Ordre du fichier"]] },
             { id: "exclureJouees", label: "exclure les questions déjà jouées", type: "case" }],
    /* Tableau : 1re contre dernière… ; nombre impair → la mieux classée est exemptée */
    ronde: function (eids, num) {
      var l = eids.slice(), exempts = [], duels = [];
      if (l.length % 2) exempts.push(l.shift());
      for (var i = 0; i < l.length / 2; i++) duels.push({ a: l[i], b: l[l.length - 1 - i], sa: 0, sb: 0, nq: 0 });
      return { num: num, duels: duels, exempts: exempts, courant: 0 };
    },
    init: function (eids) {
      var e = {};
      eids.forEach(function (id, i) { e[id] = { statut: "en_jeu", seed: i + 1 }; });
      return { equipes: e, ronde: this.ronde(eids, 1) };
    },
    duelActif: function (S) { return S && S.actif ? S.actif : null; },
    score: function () { return 0; },
    classement: function (S) {
      var o = { champion: 0, qualifie: 1, en_jeu: 2, elimine: 3 };
      return participants(S).sort(function (a, b) { return (o[S.equipes[a].statut] - o[S.equipes[b].statut]) || (S.equipes[a].seed - S.equipes[b].seed); });
    },
    entete: function (S, eid, equipes) {
      var d = this.duelActif(S);
      if (!d || (d.a !== eid && d.b !== eid)) return "";
      var moi = d.a === eid ? d.sa : d.sb, lui = d.a === eid ? d.sb : d.sa, adv = d.a === eid ? d.b : d.a;
      return "Contre " + OLY.num3(((equipes || {})[adv] || {}).num || 0) + " · " + moi + " – " + lui;
    },
    statut: function (S, eid, equipes) {
      var st = S.equipes[eid], d = this.duelActif(S);
      if (d && (d.a === eid || d.b === eid)) return null;
      if (st && st.statut === "champion") return { titre: "CHAMPIONS !", texte: "Vous remportez le tournoi du Face-à-face !" };
      if (st && st.statut === "elimine") return { negatif: true, titre: "Éliminés", texte: "Votre équipe a perdu son duel. Bravo pour votre parcours !" };
      if (st && st.statut === "qualifie") return { titre: "Qualifiés !", texte: "Vous avez gagné le tournoi jusqu'à la qualification." };
      if (d) return { titre: "Duel en cours", texte: OLY.num3(((equipes || {})[d.a] || {}).num || 0) + " contre " + OLY.num3(((equipes || {})[d.b] || {}).num || 0) + " — regardez l'arène." };
      if (!st) return { negatif: true, titre: "Hors jeu", texte: "Votre équipe ne participe pas à cette épreuve." };
      return { titre: "En attente", texte: "Votre prochain duel arrive. Regardez l'arène." };
    },
    detailTable: function (S, eid) {
      var st = S.equipes[eid] || {};
      return ["tête de série " + st.seed, { champion: "🏆 champion", qualifie: "✅ qualifiée", en_jeu: "en jeu", elimine: "❌ éliminée" }[st.statut]];
    },
    colonnes: ["Tableau", "Statut"],
    fini: function (S) { return S.etat === "termine"; }
  };

  OLY.JEUX = J;
  OLY.ORDRE_JEUX = ["libre", "soleil", "biscuits", "billes", "cartes", "corde", "pont", "sablier", "face"];
  OLY.cfgJeu = function (id, S) { return cfgDe(J[id], S); };

  /* Comptage des questions jouées / répondues (pour le bonus de fin du Quiz et des Cartes) */
  ["libre", "cartes"].forEach(function (id) {
    var f = J[id].avancer;
    J[id].avancer = function (S, q, p, reps, ctx) {
      var r = f.apply(this, arguments), gel = M(ctx).gel;
      r.maj["jouees"] = (Number(S.jouees) || 0) + 1;
      Object.keys(r.resultats || {}).forEach(function (e) {
        var x = r.resultats[e];
        if (!x.sansReponse || gel[e]) r.maj["equipes/" + e + "/repondues"] = (Number((S.equipes[e] || {}).repondues) || 0) + 1;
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
    billes: function (st, S) { return S.etat === "termine" && (Number(st.billes) || 0) > 0; }
  };
  OLY.FIN_JEU = { libre: "a répondu à toutes les questions", cartes: "a répondu à toutes les questions", soleil: "a franchi la ligne",
    biscuits: "biscuit intact", billes: "a encore des billes" };
  OLY.aFini = function (id, S, eid) { return !!(FIN[id] && S && S.equipes && S.equipes[eid] && FIN[id](S.equipes[eid], S)); };
  OLY.bonusFin = function (id, S) {
    var out = {}, b = Number(cfgDe(J[id], S).bonusFin) || 0;
    participants(S).forEach(function (eid) { out[eid] = b && OLY.aFini(id, S, eid) ? b : 0; });
    return out;
  };
  /* Score du jeu pour le classement : score sur 100 + bonus de fin */
  OLY.scoreJeu = function (id, S) {
    var n = OLY.score100(id, S), b = OLY.bonusFin(id, S), out = {};
    Object.keys(n).forEach(function (eid) { out[eid] = n[eid] + (b[eid] || 0); });
    return out;
  };
  OLY.classementJeu = function (id, S) {
    var jeu = J[id], ordre = jeu.classement(S);
    if (!jeu.aScore) return ordre;
    var t = OLY.scoreJeu(id, S);
    return ordre.slice().sort(function (a, b) { return (t[b] || 0) - (t[a] || 0) || ordre.indexOf(a) - ordre.indexOf(b); });
  };

  /* Score d'un jeu ramené sur 100 (le meilleur = 100) */
  OLY.score100 = function (id, S) {
    var jeu = J[id], brut = {}, max = 0, out = {};
    participants(S).forEach(function (eid) { brut[eid] = jeu.score(S.equipes[eid], S); if (brut[eid] > max) max = brut[eid]; });
    Object.keys(brut).forEach(function (eid) { out[eid] = max > 0 ? Math.round(100 * brut[eid] / max) : 0; });
    return out;
  };
})();
