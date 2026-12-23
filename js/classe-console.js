/* =========================================================================
   MODE CLASSE — console de l'enseignante (onglet « 🎓 Classe »)
   - listes de classe (import Excel / CSV ou collage)
   - séance : individuel ou groupes formés par les étudiants
   - présences en direct, validation des groupes, téléphone répondant
   - note sur 20 : 20 × Σ coef × (points ÷ points max) ÷ Σ coef
   - publication des notes, export Excel, historique par classe
   ========================================================================= */
(function () {
  "use strict";
  if (!OLY.CLASSE) return;
  var db = OLY.db, E = OLY.echap, TS = db.TS;
  var $ = function (id) { return document.getElementById(id); };
  var K = {
    classes: {}, historique: {}, archives: {}, seance: null, presences: {}, groupes: {}, equipes: {}, codes: {}, liaisons: {},
    jeux: {}, resultats: {}, partie: null, affect: {}, notesPub: {}, config: null, cidSel: "", reglNotes: {}
  };
  var vue = null, cleRendu = "", minuteur = null;

  /* ---------------------------------------------------------- utilitaires */
  function cleSure(x) { return String(x == null ? "" : x).trim().replace(/[.#$\[\]\/]/g, "_").slice(0, 40); }
  function nomEtu(liste, mat) { var e = (liste || {})[mat]; return e ? ((e.prenom || "") + " " + (e.nom || "")).trim() : String(mat); }
  function enLigne(p) { return p && p.vu && db.now() - p.vu < 15000; }
  function jeuEnCours() {
    return Object.keys(K.jeux || {}).some(function (id) { var S = K.jeux[id]; return S && (S.etat === "en_cours" || S.etat === "prepare"); });
  }
  function dateFr(t) { var d = new Date(t || Date.now()); return ("0" + d.getDate()).slice(-2) + "/" + ("0" + (d.getMonth() + 1)).slice(-2) + "/" + d.getFullYear(); }
  function arrondi(x, n) { var p = Math.pow(10, n || 2); return Math.round(x * p) / p; }
  function nombreFr(x) { return String(x).replace(".", ","); }
  function codeAleatoire(pris) { var c; do { c = String(1000 + Math.floor(Math.random() * 9000)); } while (pris[c]); pris[c] = true; return c; }
  function sortNoms(liste) {
    return function (a, b) { var A = liste[a] || {}, B = liste[b] || {}; return ((A.nom || "") + " " + (A.prenom || "")).localeCompare((B.nom || "") + " " + (B.prenom || ""), "fr"); };
  }

  /* ---------------------------------------------------- lecture d'une liste */
  function normal(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, ""); }
  function lignesVersEtudiants(lignes) {
    lignes = lignes.filter(function (l) { return l && l.some(function (c) { return String(c == null ? "" : c).trim(); }); });
    if (!lignes.length) return { etudiants: {}, n: 0, erreurs: ["Fichier vide."] };
    var tete = -1, cM = -1, cN = -1, cP = -1, cNP = -1;
    for (var i = 0; i < Math.min(8, lignes.length) && tete < 0; i++) {
      lignes[i].forEach(function (c, k) {
        var n = normal(c);
        if (/^(matricule|mat|code|codeetudiant|cne|apogee|numero|num|id|massar|codemassar)$/.test(n) && cM < 0) cM = k;
        else if (/^(nomprenom|nometprenom|nomcomplet|etudiant)$/.test(n) && cNP < 0) cNP = k;
        else if (/^(nom|nomdefamille|lastname)$/.test(n) && cN < 0) cN = k;
        else if (/^(prenom|firstname)$/.test(n) && cP < 0) cP = k;
      });
      if (cN >= 0 || cNP >= 0) tete = i; else { cM = -1; cN = -1; cP = -1; cNP = -1; }
    }
    if (tete < 0) { tete = -1; cM = lignes[0].length >= 3 ? 0 : -1; cN = cM === 0 ? 1 : 0; cP = cN + 1; }
    var et = {}, n = 0, erreurs = [];
    lignes.slice(tete + 1).forEach(function (l, k) {
      var g = function (c) { return c >= 0 ? String(l[c] == null ? "" : l[c]).trim() : ""; };
      var nom = g(cN), prenom = g(cP);
      if (cNP >= 0 && !nom) { var parts = g(cNP).split(/\s+/); nom = parts.shift() || ""; prenom = parts.join(" "); }
      if (!nom && !prenom) return;
      var mat = cleSure(g(cM)) || ("E" + OLY.num3(n + 1));
      if (et[mat]) { erreurs.push("Ligne " + (k + tete + 2) + " : matricule « " + mat + " » en double (ignoré)."); return; }
      et[mat] = { nom: nom.slice(0, 40), prenom: prenom.slice(0, 40) }; n++;
    });
    return { etudiants: et, n: n, erreurs: erreurs };
  }
  function lireFichierListe(f, cb) {
    var nomF = (f.name || "").toLowerCase();
    var lr = new FileReader();
    if (/\.xlsx?$/.test(nomF)) {
      lr.onload = function () {
        try {
          var wb = XLSX.read(new Uint8Array(lr.result), { type: "array" }), ws = wb.Sheets[wb.SheetNames[0]];
          cb(lignesVersEtudiants(XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: "" })));
        } catch (e) { cb({ etudiants: {}, n: 0, erreurs: ["Lecture impossible : " + e.message] }); }
      };
      lr.readAsArrayBuffer(f);
    } else {
      lr.onload = function () { cb(texteVersEtudiants(String(lr.result || ""))); };
      lr.readAsText(f, "utf-8");
    }
  }
  function texteVersEtudiants(t) {
    t = t.replace(/^\ufeff/, "");
    var premiere = t.split(/\r?\n/)[0] || "", sep = premiere.indexOf("\t") >= 0 ? "\t" : (premiere.split(";").length >= premiere.split(",").length ? ";" : ",");
    return lignesVersEtudiants(t.split(/\r?\n/).map(function (l) { return l.split(sep).map(function (c) { return c.replace(/^"|"$/g, ""); }); }));
  }

  /* ---------------------------------------------------------------- notes */
  var NOMS_JEUX = function (id) { return id === "quiz" ? "Quiz (questions libres)" : ((OLY.JEUX[id] || {}).nom || id); };
  /* jeux joués pendant la séance, avec les points de chaque équipe */
  function jeuxJoues() {
    var out = [];
    (OLY.ORDRE_JEUX || []).forEach(function (id) {
      var S = K.jeux[id], J = OLY.JEUX[id];
      if (!S || !S.equipes || !J) return;
      var lids = Object.keys(K.resultats || {}).filter(function (l) { return (K.resultats[l] || {}).jeu === id; });
      var parQ = {}, justes = {}, posees = {};
      Object.keys(S.equipes).forEach(function (eid) { justes[eid] = 0; posees[eid] = lids.length; });
      lids.forEach(function (l) { var r = (K.resultats[l] || {}).equipes || {}; Object.keys(r).forEach(function (eid) { if (r[eid].correct) justes[eid] = (justes[eid] || 0) + 1; }); });
      if (id === "inseparables") {   /* questions de binôme : chaque binôme a joué à son rythme */
        var mx = 0; Object.keys(S.equipes).forEach(function (eid) { justes[eid] = Number(S.equipes[eid].reussites) || 0; mx = Math.max(mx, Number(S.equipes[eid].manches) || 0); });
        Object.keys(S.equipes).forEach(function (eid) { posees[eid] = mx; });
        lids = new Array(mx);
      }
      var pts;
      if (J.aScore) pts = OLY.scoreJeu(id, S);
      else { pts = {}; Object.keys(S.equipes).forEach(function (eid) { pts[eid] = justes[eid] || 0; }); }
      var best = 0; Object.keys(pts).forEach(function (eid) { best = Math.max(best, Number(pts[eid]) || 0); });
      out.push({ id: id, nom: NOMS_JEUX(id), pts: pts, justes: justes, posees: lids.length, meilleur: best, aScore: !!J.aScore, termine: S.etat === "termine", parQ: parQ });
    });
    /* questions posées hors jeu (quiz libre) */
    var lq = Object.keys(K.resultats || {}).filter(function (l) { return K.resultats[l] && !K.resultats[l].jeu; });
    if (lq.length) {
      var p = {}, j = {}, b = 0;
      lq.forEach(function (l) { var r = K.resultats[l].equipes || {}; Object.keys(r).forEach(function (eid) { p[eid] = (p[eid] || 0) + (Number(r[eid].points) || 0); if (r[eid].correct) j[eid] = (j[eid] || 0) + 1; }); });
      Object.keys(p).forEach(function (e) { b = Math.max(b, p[e]); });
      out.push({ id: "quiz", nom: NOMS_JEUX("quiz"), pts: p, justes: j, posees: lq.length, meilleur: b, aScore: true, termine: true });
    }
    return out;
  }
  function orgLabel(S) { S = S || K.seance || {}; return S.mode === "groupes" ? "groupes de " + (S.tailleMax || 3) : "individuel"; }
  /* jeux archivés (organisation précédente de la séance) puis jeux de l'organisation en cours */
  function colonnes() {
    var arch = Object.keys(K.archives || {}).map(function (k) { return K.archives[k]; }).filter(Boolean).sort(function (a, b) { return (a.ordre || 0) - (b.ordre || 0); })
      .map(function (a) { return { id: a.id, nom: a.nom, aScore: !!a.aScore, posees: a.posees || 0, meilleur: a.meilleur || 0, termine: true, archive: true, parMat: a.parMat || {} }; });
    var cour = jeuxJoues();
    if (arch.length) cour.forEach(function (g) { g.nom = g.nom + " — " + orgLabel(); });
    return arch.concat(cour);
  }
  function reglageJeu(g) {
    var r = (K.reglNotes || {})[g.id] || {}, base = (K.reglNotes || {}).base || "points";
    var defMax = base === "justes" ? g.posees : (g.aScore ? g.meilleur : g.posees);
    return { inclus: r.inclus !== false, coef: r.coef != null && r.coef !== "" ? Number(r.coef) : 1, max: r.max != null && r.max !== "" ? Number(r.max) : defMax, maxAuto: r.max == null || r.max === "", defMax: defMax };
  }
  /* équipe de chaque étudiant (matricule → eid) */
  function equipeDe() {
    var m = {};
    Object.keys(K.equipes || {}).forEach(function (eid) { var et = (K.equipes[eid] || {}).etus || {}; Object.keys(et).forEach(function (k) { m[et[k]] = eid; }); });
    return m;
  }
  function calculNotes() {
    var S = K.seance || {}, liste = S.liste || {}, base = (K.reglNotes || {}).base || "points", jeux = colonnes(), eq = equipeDe();
    var presentArch = {}; jeux.forEach(function (g) { if (g.archive) Object.keys(g.parMat).forEach(function (m) { presentArch[m] = 1; }); });
    var cols = jeux.map(function (g) { return Object.assign({ g: g }, reglageJeu(g)); }).filter(function (c) { return c.inclus; });
    var sc = 0; cols.forEach(function (c) { sc += c.coef; });
    var lignes = Object.keys(liste).sort(sortNoms(liste)).map(function (mat) {
      var eid = eq[mat], present = !!eid || !!presentArch[mat], det = [], somme = 0;
      cols.forEach(function (c) {
        var v;
        if (!present) v = null;
        else if (c.g.archive) { var pm = c.g.parMat[mat]; v = pm ? (base === "justes" ? (pm.justes || 0) : (Number(pm.pts) || 0)) : 0; }
        else v = !eid ? 0 : (base === "justes" ? (c.g.justes[eid] || 0) : (Number(c.g.pts[eid]) || 0));
        var ratio = (v == null || !(c.max > 0)) ? 0 : Math.max(0, Math.min(1, v / c.max));
        somme += c.coef * ratio;
        det.push({ id: c.g.id, jeu: c.g.nom, pts: v == null ? "—" : arrondi(v, 2), max: arrondi(c.max, 2), coef: c.coef });
      });
      var note = !present ? null : (sc > 0 ? arrondi(20 * somme / sc, 2) : 0);
      var e = liste[mat] || {};
      return { mat: mat, nom: e.nom || "", prenom: e.prenom || "", eid: eid || "", equipe: eid ? ((K.equipes[eid] || {}).nom || "") : "", note: note, detail: det };
    });
    return { cols: cols, lignes: lignes, base: base, sommeCoef: sc };
  }

  /* ------------------------------------------------------------- séance */
  function ouvrirSeance() {
    var cid = $("cl-classe").value, cl = K.classes[cid];
    if (!cl || !cl.etudiants || !Object.keys(cl.etudiants).length) { alert("Choisissez d'abord une classe avec sa liste d'étudiants."); return; }
    if (K.seance && K.seance.ouverte && !confirm("Une séance est déjà ouverte (« " + (K.seance.nom || "") + " »).\n\nLa fermer et en ouvrir une nouvelle ? Pensez à enregistrer les notes de la séance en cours avant.")) return;
    var nom = $("cl-snom").value.trim() || ("Séance du " + dateFr()), mode = $("cl-mode").value, taille = Math.max(2, Math.min(6, Number($("cl-taille").value) || 3));
    var id = "s" + Date.now().toString(36);
    var maj = {
      seance: { id: id, cid: cid, classeNom: cl.nom || cid, nom: nom, mode: mode, tailleMax: taille, ouverte: true, verrou: false, liste: cl.etudiants, date: TS },
      presences: null, groupes: null, affect: null, notesPub: null, "prive/archives": null,
      equipes: null, "prive/equipes": null, liaisons: null,
      partie: { phase: "lobby" }, resultats: null, reponses: null, repondu: null, jeux: null, actions: null, "prive/jouees": null, "prive/jeux": null,
      jokers: null, jokersUse: null, effets: null, annonces: null, "config/sauvees": null, "config/elim": null, "config/tournoi": null, surveillance: null,
      pontRep: null, carrRep: null, indicesRep: null, escalierSecu: null, insepRep: null, "prive/notesReglages": null,
      "config/titre": nom, "config/sousTitre": (cl.nom || "") + " — " + dateFr(), "config/jokersActifs": false,
      "config/joueurs": mode === "groupes" ? taille : 1, "config/nbEquipes": 2,
      "config/phasesJeux": { p1: ["libre", "soleil", "battle", "billes", "carrousel", "biscuits", "cartes", "sablier"], p2: ["corde", "indices", "escalier", "pont", "face"] }
    };
    db.update("", maj).then(function () { $("cl-snom").value = ""; }).catch(erreurFirebase);
  }
  function fermerSeance() {
    if (!K.seance) return;
    if (!confirm("Fermer la séance ? Les téléphones seront déconnectés. (Les notes déjà enregistrées dans l'historique sont conservées.)")) return;
    db.update("", { "seance/ouverte": false, affect: null, liaisons: null });
  }

  /* Validation : chaque groupe (ou chaque étudiant) devient une équipe de jeu */
  function construireEquipes(ajoutSeul) {
    var S = K.seance; if (!S) return;
    var liste = S.liste || {}, pres = K.presences || {}, uids = Object.keys(pres).filter(function (u) { return pres[u] && liste[pres[u].mat]; });
    var dejaEq = equipeDe(), maj = {}, pris = {}, nEx = Object.keys(K.equipes || {}).length;
    Object.keys(K.codes || {}).forEach(function (e) { pris[(K.codes[e] || {}).code] = true; });
    var nouveaux = [];   /* [{ nom, membres: [uid] }] */
    if (S.mode === "groupes") {
      var max = Number(S.tailleMax) || 3, parG = {}, seuls = [];
      uids.forEach(function (u) {
        if (ajoutSeul && dejaEq[pres[u].mat]) return;
        var g = pres[u].groupe; if (g && K.groupes[g]) (parG[g] = parG[g] || []).push(u);
        else if (ajoutSeul || enLigne(pres[u])) seuls.push(u);   /* parti sans groupe : absent (pourra être ajouté s'il revient) */
      });
      var info = OLY.clGroupes(K.groupes, K.presences, max);
      info.ordre.forEach(function (g) { if (parG[g]) nouveaux.push({ gid: g, nom: K.groupes[g].nom, membres: parG[g] }); });
      if (ajoutSeul) {
        /* retardataires : complètent les équipes déjà formées ou forment un nouveau groupe */
        seuls.forEach(function (u) {
          var cible = nouveaux.filter(function (x) { return x.membres.length < max; })[0];
          if (!cible) { cible = { nom: "Groupe " + OLY.clLettre(nEx + nouveaux.length), membres: [] }; nouveaux.push(cible); }
          cible.membres.push(u);
        });
      } else {
        /* personne sans groupe ni seul : les étudiants sans groupe vont dans les groupes les moins remplis */
        var plusPetit = function (sauf) {
          return nouveaux.filter(function (x) { return x !== sauf; }).sort(function (a, b) { return a.membres.length - b.membres.length; })[0];
        };
        seuls.forEach(function (u) {
          var cible = nouveaux.filter(function (x) { return x.membres.length < max; }).sort(function (a, b) { return a.membres.length - b.membres.length; })[0];
          if (!cible) {
            var pris = {}; nouveaux.forEach(function (x) { pris[x.nom] = 1; });
            var k = 0; while (pris["Groupe " + OLY.clLettre(k)]) k++;
            cible = { nom: "Groupe " + OLY.clLettre(k), membres: [] }; nouveaux.push(cible);
          }
          cible.membres.push(u);
        });
        /* un groupe d'un seul membre rejoint le plus petit des autres groupes */
        var change = true;
        while (change && nouveaux.length > 1) {
          change = false;
          var solo = nouveaux.filter(function (x) { return x.membres.length === 1; })[0];
          if (solo) { var c2 = plusPetit(solo); c2.membres.push(solo.membres[0]); nouveaux.splice(nouveaux.indexOf(solo), 1); change = true; }
        }
      }
    } else {
      uids.forEach(function (u) { if (!(ajoutSeul && dejaEq[pres[u].mat])) nouveaux.push({ nom: nomEtu(liste, pres[u].mat), membres: [u] }); });
    }
    if (!nouveaux.length) { if (!ajoutSeul) alert("Aucun étudiant connecté pour l'instant."); return; }
    if (nEx + nouveaux.length > 80) { alert("80 équipes au maximum."); return; }
    nouveaux.forEach(function (x, k) {
      var num = nEx + k + 1, eid = OLY.idEquipe(num), code = codeAleatoire(pris);
      var rep = x.membres.filter(function (u) { return u === x.gid && enLigne(pres[u]); })[0] || x.membres.filter(function (u) { return enLigne(pres[u]); })[0] || x.membres[0];
      var mb = {}, et = {};
      x.membres.forEach(function (u, i) { mb[i] = nomEtu(liste, pres[u].mat); et[i] = pres[u].mat; });
      maj["equipes/" + eid] = { num: num, nom: String(x.nom || ("Équipe " + num)).slice(0, 40), sigle: null, ecole: null, ajust: 0, membres: mb, etus: et };
      maj["prive/equipes/" + eid] = { code: code };
      maj["liaisons/" + eid] = {}; maj["liaisons/" + eid][code] = rep;
      x.membres.forEach(function (u) {
        maj["affect/" + u] = { eid: eid, seance: S.id, role: u === rep ? "repondant" : "spectateur", code: u === rep ? code : null, repondant: pres[rep].mat };
      });
    });
    maj["config/nbEquipes"] = Math.max(2, nEx + nouveaux.length);
    maj["seance/verrou"] = true;
    return db.update("", maj).catch(erreurFirebase);
  }
  /* Création des groupes A, B, C… d'après les étudiants connectés à cet instant (les autres sont absents) */
  function majGroupes(maj, taille) {
    var S = K.seance, pres = K.presences || {}, liste = (S && S.liste) || {};
    var presents = Object.keys(pres).filter(function (u) { return pres[u] && liste[pres[u].mat] && enLigne(pres[u]); });
    var nb = Math.max(1, Math.floor(presents.length / taille));
    maj.groupes = {};
    for (var i = 0; i < nb; i++) maj.groupes["g" + OLY.clLettre(i)] = { nom: "Groupe " + OLY.clLettre(i) };
    Object.keys(pres).forEach(function (u) { maj["presences/" + u + "/groupe"] = null; maj["presences/" + u + "/ok"] = null; maj["presences/" + u + "/j"] = null; });
    return { presents: presents.length, groupes: nb };
  }
  /* Groupes automatiques : tant que les groupes ne sont pas validés, le nombre de groupes suit le nombre
     d'étudiants présents (connectés ou déjà dans un groupe). Un étudiant jamais connecté est absent ;
     un retardataire ajoute un groupe si besoin. On ne supprime qu'un groupe vide (après 2 contrôles). */
  var baisse = 0;
  function nPresents() {
    var S = K.seance || {}, pres = K.presences || {}, liste = S.liste || {}, gr = K.groupes || {};
    return Object.keys(pres).filter(function (u) { var p = pres[u]; return p && liste[p.mat] && (enLigne(p) || (p.groupe && gr[p.groupe])); }).length;
  }
  function syncGroupes() {
    var S = K.seance; if (!S || !S.ouverte || S.verrou || S.mode !== "groupes") { baisse = 0; return; }
    var taille = Number(S.tailleMax) || 2, pres = K.presences || {}, liste = S.liste || {}, gr = K.groupes || {};
    var n = Object.keys(pres).filter(function (u) { var p = pres[u]; return p && liste[p.mat] && (enLigne(p) || (p.groupe && gr[p.groupe])); }).length;
    if (!n) { baisse = 0; return; }
    var cible = Math.max(1, Math.floor(n / taille)), ids = Object.keys(gr).filter(function (k) { return gr[k]; }), maj = {};
    if (cible > ids.length) {
      baisse = 0;
      var pris = {}, i = 0, nb = ids.length; ids.forEach(function (k) { pris[k] = 1; });
      while (nb < cible) { while (pris["g" + OLY.clLettre(i)]) i++; var L = OLY.clLettre(i); maj["groupes/g" + L] = { nom: "Groupe " + L }; pris["g" + L] = 1; nb++; }
    } else if (cible < ids.length) {
      if (++baisse < 2) return;
      var info = OLY.clGroupes(gr, pres, taille);
      info.ordre.filter(function (k) { return !info.g[k].membres.length; }).reverse().slice(0, ids.length - cible)
        .forEach(function (k) { maj["groupes/" + k] = null; });
      baisse = 0;
    } else baisse = 0;
    if (Object.keys(maj).length) db.update("", maj).catch(function () {});
  }
  function creerGroupes() {
    var S = K.seance; if (!S || S.verrou) return;
    var taille = Number(S.tailleMax) || 2, maj = {}, deja = Object.keys(K.groupes || {}).length;
    var pres = K.presences || {}, n = Object.keys(pres).filter(function (u) { return pres[u] && (S.liste || {})[pres[u].mat] && enLigne(pres[u]); }).length;
    if (!n) { alert("Aucun étudiant connecté pour l'instant."); return; }
    var nb = Math.max(1, Math.floor(n / taille));
    if (!confirm(n + " étudiant" + (n > 1 ? "s" : "") + " connecté" + (n > 1 ? "s" : "") + " : création de " + nb + " groupe" + (nb > 1 ? "s" : "") + " de " + taille + " (Groupe A, B, C…)." +
      (n % taille ? "\n" + (n % taille) + " étudiant(s) en plus rejoindront le groupe de leur choix." : "") +
      "\nLes étudiants non connectés maintenant sont considérés comme absents." + (deja ? "\n\nLes groupes actuels seront remplacés." : ""))) return;
    majGroupes(maj, taille);
    db.update("", maj).catch(erreurFirebase);
  }

  /* Changer d'organisation en cours de séance (individuel ↔ groupes, taille des groupes).
     Les jeux déjà joués sont archivés étudiant par étudiant : ils restent dans la note. */
  function reorganiser(mode, taille) {
    var S = K.seance; if (!S) return;
    if (jeuEnCours()) { alert("Un jeu est en cours ou préparé : terminez-le (ou annulez sa préparation) d'abord."); return; }
    taille = Math.max(2, Math.min(6, Number(taille) || 3));
    var joues = jeuxJoues();
    var txt = mode === "groupes" ? "Passer en groupes de " + taille + " ? Les groupes A, B, C… sont créés tout de suite d'après les étudiants connectés maintenant (les autres sont absents). Les étudiants rejoignent un groupe sur leur téléphone et le valident, puis vous validez les groupes."
      : "Passer en individuel ? Chaque étudiant connecté jouera seul (vous validez les joueurs).";
    if (!confirm(txt + (joues.length ? "\n\nLes " + joues.length + " jeu(x) déjà joué(s) sont gardés dans la note de chaque étudiant." : ""))) return;
    var maj = {}, eq = equipeDe(), t0 = Date.now();
    joues.forEach(function (g, i) {
      var key = "a" + (t0 + i).toString(36) + g.id, parMat = {};
      Object.keys(eq).forEach(function (mat) {
        var eid = eq[mat];
        if (g.pts[eid] != null || g.justes[eid] != null) parMat[mat] = { pts: Number(g.pts[eid]) || 0, justes: g.justes[eid] || 0 };
      });
      maj["prive/archives/" + key] = { id: key, jeu: g.id, nom: g.nom + " — " + orgLabel(S), aScore: !!g.aScore, posees: g.posees, meilleur: g.meilleur, parMat: parMat, ordre: t0 + i };
      var r = (K.reglNotes || {})[g.id];
      if (r) { maj["prive/notesReglages/" + key] = r; maj["prive/notesReglages/" + g.id] = null; }
    });
    Object.keys(K.presences || {}).forEach(function (u) { maj["presences/" + u + "/groupe"] = null; maj["presences/" + u + "/prendre"] = null; maj["presences/" + u + "/ok"] = null; maj["presences/" + u + "/j"] = null; });
    Object.assign(maj, {
      "seance/mode": mode, "seance/tailleMax": taille, "seance/verrou": false, groupes: null,
      equipes: null, "prive/equipes": null, liaisons: null, affect: null, notesPub: null,
      jeux: null, resultats: null, reponses: null, repondu: null, actions: null, partie: { phase: "lobby" },
      surveillance: null, pontRep: null, carrRep: null, indicesRep: null, escalierSecu: null, insepRep: null, "prive/jeux": null,
      "config/joueurs": mode === "groupes" ? taille : 1, "config/nbEquipes": 2
    });
    if (mode === "groupes") majGroupes(maj, taille);   /* groupes A, B, C… créés tout de suite pour les étudiants connectés */
    db.update("", maj).then(function () { message(""); }).catch(erreurFirebase);
  }
  function erreurFirebase(e) {
    alert("Firebase a refusé l'enregistrement : " + (e && e.message || e) + "\n\nVérifiez que les règles Firebase (database.rules.json) de la dernière mise à jour ont bien été publiées.");
    throw e;
  }
  /* Changer le téléphone qui répond pour un groupe */
  function changerRepondant(eid, nouvelUid) {
    var code = (K.codes[eid] || {}).code, eq = K.equipes[eid] || {}, et = eq.etus || {}, pres = K.presences || {}, maj = {};
    if (!code || !pres[nouvelUid]) return;
    maj["liaisons/" + eid] = {}; maj["liaisons/" + eid][code] = nouvelUid;
    Object.keys(pres).forEach(function (u) {
      var m = pres[u].mat, membre = Object.keys(et).some(function (k) { return et[k] === m; });
      if (!membre) return;
      maj["affect/" + u] = { eid: eid, seance: K.seance.id, role: u === nouvelUid ? "repondant" : "spectateur", code: u === nouvelUid ? code : null, repondant: pres[nouvelUid].mat };
      if (pres[u].prendre) maj["presences/" + u + "/prendre"] = null;
    });
    return db.update("", maj);
  }
  /* Ajouter un retardataire à une équipe existante (comme spectateur) */
  function ajouterA(u, eid) {
    var eq = K.equipes[eid], pres = K.presences[u]; if (!eq || !pres) return;
    var mb = OLY.membres(eq), et = eq.etus || {}, n = Object.keys(et).length, maj = {};
    maj["equipes/" + eid + "/membres/" + mb.length] = nomEtu(K.seance.liste, pres.mat);
    maj["equipes/" + eid + "/etus/" + n] = pres.mat;
    var a0 = null; Object.keys(K.affect || {}).forEach(function (x) { if (K.affect[x] && K.affect[x].eid === eid && K.affect[x].role === "repondant") a0 = K.affect[x]; });
    maj["affect/" + u] = { eid: eid, seance: K.seance.id, role: "spectateur", code: null, repondant: a0 ? a0.repondant : "" };
    return db.update("", maj);
  }
  /* demandes « Je veux répondre » : acceptées d'office entre deux jeux */
  function traiterDemandes() {
    if (!K.seance || !K.seance.verrou || jeuEnCours()) return;
    Object.keys(K.presences || {}).forEach(function (u) {
      var p = K.presences[u], a = K.affect[u];
      if (p && p.prendre && db.now() - p.prendre < 60000 && a && a.role === "spectateur" && !traiterDemandes["v" + u + p.prendre]) {
        traiterDemandes["v" + u + p.prendre] = 1; changerRepondant(a.eid, u);
      }
    });
  }

  /* ------------------------------------------------- publication & export */
  function enregistrerHistorique(silencieux) {
    var S = K.seance; if (!S) return Promise.resolve();
    var N = calculNotes(), notes = {};
    N.lignes.forEach(function (l) { notes[l.mat] = { nom: l.nom, prenom: l.prenom, note: l.note == null ? "ABS" : l.note, equipe: l.equipe, detail: l.detail }; });
    var h = { id: S.id, cid: S.cid, classeNom: S.classeNom, nom: S.nom, mode: S.mode, date: S.date || Date.now(), base: N.base,
      jeux: N.cols.map(function (c) { return { id: c.g.id, nom: c.g.nom, coef: c.coef, max: c.max }; }), notes: notes, enregistre: TS };
    return db.set("prive/historique/" + S.id, h).then(function () { if (!silencieux) message("Notes enregistrées dans l'historique de la classe."); });
  }
  function publier() {
    var S = K.seance; if (!S) return;
    var N = calculNotes();
    if (!N.cols.length) { alert("Aucun jeu n'est compté dans la note."); return; }
    if (!confirm("Publier la note sur 20 sur le téléphone de chaque étudiant ?\nElle est aussi enregistrée dans l'historique de la classe.")) return;
    var parMat = {}; N.lignes.forEach(function (l) { parMat[l.mat] = l; });
    var maj = {};
    Object.keys(K.presences || {}).forEach(function (u) {
      var l = parMat[K.presences[u].mat]; if (!l || l.note == null) return;
      maj["notesPub/" + u] = { seance: S.id, nom: (l.prenom + " " + l.nom).trim(), note: l.note, detail: l.detail.map(function (d) { return { jeu: d.jeu, pts: d.pts, max: d.max, coef: d.coef }; }) };
    });
    db.update("", maj).then(function () { return enregistrerHistorique(true); }).then(function () { message("Notes publiées sur les téléphones et enregistrées."); });
  }
  function masquerNotes() { db.set("notesPub", null).then(function () { message("Notes retirées des téléphones."); }); }
  function message(t) { var m = $("cl-msg-notes"); if (m) { m.textContent = t; setTimeout(function () { if (m.textContent === t) m.textContent = ""; }, 5000); } }
  function nomFichier(s) { return String(s || "notes").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 60) || "notes"; }
  function feuilleSeance(h) {
    var jeux = h.jeux || [], tete = ["Matricule", "Nom", "Prénom", "Équipe / groupe"].concat(jeux.map(function (j) { return j.nom + " (coef " + j.coef + ", max " + j.max + ")"; })).concat(["Note / 20"]);
    var rows = [tete];
    Object.keys(h.notes || {}).sort(function (a, b) { var A = h.notes[a], B = h.notes[b]; return ((A.nom || "") + (A.prenom || "")).localeCompare((B.nom || "") + (B.prenom || ""), "fr"); }).forEach(function (mat) {
      var n = h.notes[mat], det = n.detail || [];
      rows.push([mat, n.nom, n.prenom, n.equipe || ""].concat(jeux.map(function (j) { var d = det.filter(function (x) { return x.id === j.id; })[0]; return d && d.pts !== "—" ? Number(d.pts) : ""; })).concat([n.note === "ABS" ? "ABS" : Number(n.note)]));
    });
    var ws = XLSX.utils.aoa_to_sheet(rows);
    ws["!cols"] = tete.map(function (t, i) { return { wch: i < 4 ? 18 : Math.min(28, Math.max(10, t.length)) }; });
    return ws;
  }
  function exporterSeance() {
    if (!window.XLSX) { alert("Bibliothèque Excel absente."); return; }
    var S = K.seance; if (!S) return;
    var N = calculNotes(), notes = {};
    N.lignes.forEach(function (l) { notes[l.mat] = { nom: l.nom, prenom: l.prenom, note: l.note == null ? "ABS" : l.note, equipe: l.equipe, detail: l.detail }; });
    var h = { nom: S.nom, jeux: N.cols.map(function (c) { return { id: c.g.id, nom: c.g.nom, coef: c.coef, max: c.max }; }), notes: notes };
    var wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, feuilleSeance(h), "Notes");
    XLSX.writeFile(wb, nomFichier((S.classeNom || "") + "_" + S.nom) + ".xlsx");
  }
  function exporterClasse(cid) {
    if (!window.XLSX) { alert("Bibliothèque Excel absente."); return; }
    var hs = Object.keys(K.historique || {}).map(function (k) { return K.historique[k]; }).filter(function (h) { return h && h.cid === cid; }).sort(function (a, b) { return (a.date || 0) - (b.date || 0); });
    if (!hs.length) { alert("Aucune séance enregistrée pour cette classe."); return; }
    var cl = K.classes[cid] || {}, et = cl.etudiants || {}, mats = {};
    Object.keys(et).forEach(function (m) { mats[m] = 1; }); hs.forEach(function (h) { Object.keys(h.notes || {}).forEach(function (m) { mats[m] = 1; }); });
    var tete = ["Matricule", "Nom", "Prénom"].concat(hs.map(function (h) { return h.nom + " (" + dateFr(h.date) + ")"; })).concat(["Moyenne"]), rows = [tete];
    Object.keys(mats).sort(function (a, b) {
      var A = et[a] || {}, B = et[b] || {}; return ((A.nom || "") + (A.prenom || "")).localeCompare((B.nom || "") + (B.prenom || ""), "fr");
    }).forEach(function (m) {
      var e = et[m] || {}, vals = hs.map(function (h) { var n = (h.notes || {})[m]; return n ? (n.note === "ABS" ? "ABS" : Number(n.note)) : ""; });
      var num = vals.filter(function (v) { return typeof v === "number"; }), moy = num.length ? arrondi(num.reduce(function (a, b) { return a + b; }, 0) / num.length, 2) : "";
      if (!e.nom) { hs.some(function (h) { var n = (h.notes || {})[m]; if (n) { e = { nom: n.nom, prenom: n.prenom }; return true; } return false; }); }
      rows.push([m, e.nom || "", e.prenom || ""].concat(vals).concat([moy]));
    });
    var wb = XLSX.utils.book_new(), ws = XLSX.utils.aoa_to_sheet(rows);
    ws["!cols"] = tete.map(function (t, i) { return { wch: i < 3 ? 18 : 16 }; });
    XLSX.utils.book_append_sheet(wb, ws, "Récapitulatif");
    hs.forEach(function (h, i) { XLSX.utils.book_append_sheet(wb, feuilleSeance(h), ("S" + (i + 1) + " " + nomFichier(h.nom)).slice(0, 31)); });
    XLSX.writeFile(wb, nomFichier("Notes_" + (cl.nom || cid)) + ".xlsx");
  }

  /* -------------------------------------------------------------- rendu */
  function squelette() {
    vue.innerHTML =
      '<div class="cl-cs">' +
      '<div class="cs-carte"><h3>📚 Classes</h3>' +
        '<div class="rangee"><select id="cl-classe" class="btn" style="flex:1"></select><button class="btn btn-petit btn-danger" id="cl-suppr" title="Supprimer cette classe">🗑</button></div>' +
        '<div class="note" id="cl-info-classe"></div>' +
        '<details class="cl-det"><summary>➕ Nouvelle classe / mettre à jour la liste</summary>' +
          '<label class="champ">Nom de la classe<input id="cl-cnom" class="btn" placeholder="ex. M1 IMF — Méthodologie"></label>' +
          '<p class="note">Fichier Excel ou CSV avec les colonnes <b>Matricule</b>, <b>Nom</b>, <b>Prénom</b> (le matricule est facultatif). Vous pouvez aussi coller la liste depuis Excel.</p>' +
          '<label class="btn btn-petit">📄 Importer un fichier<input type="file" id="cl-fichier" accept=".xlsx,.xls,.csv,.txt" hidden></label>' +
          '<textarea id="cl-coller" class="btn" rows="4" style="width:100%;text-align:left;margin-top:6px" placeholder="Matricule ; Nom ; Prénom (une ligne par étudiant)"></textarea>' +
          '<button class="btn" id="cl-coller-ok">Enregistrer la liste collée</button><div class="note" id="cl-msg-liste"></div>' +
        '</details></div>' +
      '<div class="cs-carte"><h3>🎓 Séance</h3><div id="cl-seance"></div>' +
        '<details class="cl-det" id="cl-nouvelle"><summary>Ouvrir une nouvelle séance</summary>' +
          '<label class="champ">Titre de la séance<input id="cl-snom" class="btn" placeholder="Séance du ' + dateFr() + '"></label>' +
          '<div class="rangee"><label class="champ">Mode<select id="cl-mode" class="btn"><option value="individuel">Individuel</option><option value="groupes">Groupes formés par les étudiants</option></select></label>' +
          '<label class="champ">Taille max. d\'un groupe<input id="cl-taille" type="number" min="2" max="6" value="3" class="btn" style="width:70px"></label></div>' +
          '<button class="btn btn-or" id="cl-ouvrir">▶️ Ouvrir la séance</button>' +
          '<p class="note">Ouvrir une séance remet les jeux et les scores à zéro (questions, mots, présentations et réglages des jeux sont conservés).</p>' +
        '</details></div>' +
      '<div class="cs-carte cl-large"><h3>📱 Étudiants connectés</h3><div id="cl-presences"></div></div>' +
      '<div class="cs-carte cl-large"><h3>📝 Notes de la séance <span class="note">(visibles par les étudiants seulement après publication)</span></h3><div id="cl-notes"></div><div class="note" id="cl-msg-notes"></div></div>' +
      '<div class="cs-carte cl-large"><h3>🗂️ Historique de la classe</h3><div id="cl-histo"></div></div>' +
      '</div>';
    $("cl-classe").onchange = function () { K.cidSel = this.value; try { localStorage.setItem("oly_classe_sel", K.cidSel); } catch (e) {} rendre(true); };
    $("cl-suppr").onclick = function () {
      var c = K.classes[K.cidSel]; if (!c) return;
      if (confirm("Supprimer la classe « " + (c.nom || K.cidSel) + " » et sa liste ? (L'historique des notes est conservé.)")) db.set("prive/classes/" + K.cidSel, null);
    };
    $("cl-fichier").onchange = function (ev) { var f = ev.target.files[0]; ev.target.value = ""; if (f) lireFichierListe(f, enregistrerListe); };
    $("cl-coller-ok").onclick = function () { enregistrerListe(texteVersEtudiants($("cl-coller").value)); };
    $("cl-ouvrir").onclick = ouvrirSeance;
  }
  function enregistrerListe(r) {
    var msg = $("cl-msg-liste");
    if (!r.n) { msg.innerHTML = '<span class="erreurs">' + E((r.erreurs || []).join(" ") || "Aucun étudiant trouvé.") + '</span>'; return; }
    var nom = $("cl-cnom").value.trim(), cid = null;
    if (!nom && K.classes[K.cidSel]) { cid = K.cidSel; nom = K.classes[cid].nom; }
    if (!nom) { msg.innerHTML = '<span class="erreurs">Donnez un nom à la classe.</span>'; return; }
    Object.keys(K.classes).forEach(function (k) { if ((K.classes[k] || {}).nom === nom) cid = k; });
    if (cid && !confirm("Remplacer la liste de « " + nom + " » par ces " + r.n + " étudiants ?")) return;
    cid = cid || ("c" + Date.now().toString(36));
    db.set("prive/classes/" + cid, { nom: nom, etudiants: r.etudiants, maj: TS }).then(function () {
      K.cidSel = cid; try { localStorage.setItem("oly_classe_sel", cid); } catch (e) {}
      msg.innerHTML = '<span class="ok">✅ ' + r.n + ' étudiants enregistrés dans « ' + E(nom) + ' ».</span>' + (r.erreurs.length ? '<div class="erreurs">' + E(r.erreurs.join("\n")) + '</div>' : "");
      $("cl-coller").value = ""; $("cl-cnom").value = "";
    });
  }

  function rendreClasses() {
    var sel = $("cl-classe"), ids = Object.keys(K.classes || {}).sort(function (a, b) { return String((K.classes[a] || {}).nom).localeCompare(String((K.classes[b] || {}).nom), "fr"); });
    if (!K.cidSel || !K.classes[K.cidSel]) K.cidSel = (K.seance && K.classes[K.seance.cid]) ? K.seance.cid : (ids[0] || "");
    var h = ids.length ? ids.map(function (k) { return '<option value="' + k + '"' + (k === K.cidSel ? " selected" : "") + '>' + E(K.classes[k].nom || k) + ' (' + Object.keys(K.classes[k].etudiants || {}).length + ')</option>'; }).join("") : '<option value="">— aucune classe : importez une liste —</option>';
    if (sel.innerHTML !== h) sel.innerHTML = h;
    var c = K.classes[K.cidSel];
    $("cl-info-classe").textContent = c ? Object.keys(c.etudiants || {}).length + " étudiants dans la liste." : "";
  }
  function rendreSeance() {
    var S = K.seance, h;
    if (!S || !S.ouverte) h = '<p class="note">Aucune séance ouverte.</p>';
    else {
      var nP = Object.keys(K.presences || {}).filter(function (u) { return enLigne(K.presences[u]); }).length;
      h = '<div class="cl-seance-info"><b>' + E(S.nom) + '</b><span>' + E(S.classeNom) + ' · ' + (S.mode === "groupes" ? "groupes de " + S.tailleMax + " max." : "individuel") + '</span>' +
        '<span>' + nP + ' / ' + Object.keys(S.liste || {}).length + ' étudiants connectés</span>' +
        '<span>' + (S.verrou ? "🔒 " + (S.mode === "groupes" ? "groupes validés" : "joueurs validés") : "🟢 connexions ouvertes") + '</span></div>' +
        '<div class="rangee">' + (!S.verrou && S.mode === "groupes" ? '<button class="btn" id="cl-creer-groupes">🧩 ' + (Object.keys(K.groupes || {}).length ? "Refaire les groupes à zéro" : "Créer les groupes") + '</button>' : "") +
        (S.verrou ? "" : '<button class="btn btn-or" id="cl-valider">✅ Valider ' + (S.mode === "groupes" ? "les groupes" : "les joueurs") + ' et passer aux jeux</button>') +
        '<button class="btn btn-danger" id="cl-fermer">⏹ Fermer la séance</button></div>' +
        '<div class="cl-reorg"><b>🔄 Organisation des prochains jeux</b>' +
          '<div class="rangee"><select id="cl-reorg-mode" class="btn"><option value="individuel"' + (S.mode !== "groupes" ? " selected" : "") + '>Individuel</option>' +
          '<option value="groupes"' + (S.mode === "groupes" ? " selected" : "") + '>Groupes formés par les étudiants</option></select>' +
          '<label class="note">taille max. <input type="number" id="cl-reorg-taille" min="2" max="6" value="' + (S.tailleMax || 2) + '" class="btn" style="width:64px"></label>' +
          '<button class="btn" id="cl-reorg">Appliquer</button></div>' +
          '<p class="note">Entre deux jeux : par exemple un jeu en individuel, puis le suivant en groupes de 2. Les points déjà gagnés restent dans la note.</p></div>' +
        '<p class="note">Les étudiants scannent le QR code de la salle d\'attente (bouton « 📱 Salle d\'attente » des jeux) puis choisissent leur nom.</p>';
    }
    var z = $("cl-seance"), ae = document.activeElement;
    if (ae && z.contains(ae) && /SELECT|INPUT/.test(ae.tagName)) return;   /* ne pas gêner un choix en cours */
    if (z.getAttribute("data-h") !== h) { z.setAttribute("data-h", h); z.innerHTML = h; }
    if ($("cl-creer-groupes")) $("cl-creer-groupes").onclick = creerGroupes;
    if ($("cl-valider")) $("cl-valider").onclick = function () {
      if (S.mode === "groupes") {
        if (!Object.keys(K.groupes || {}).length) { alert("Créez d'abord les groupes (bouton 🧩), puis laissez les étudiants les rejoindre."); return; }
        var info = OLY.clGroupes(K.groupes, K.presences, S.tailleMax), pres = K.presences || {};
        var nonFiges = info.ordre.filter(function (g) { return info.g[g].membres.length && !info.g[g].fige; }).length;
        var sans = Object.keys(pres).filter(function (u) { return pres[u] && (S.liste || {})[pres[u].mat] && !(pres[u].groupe && info.g[pres[u].groupe]); }).length;
        if ((nonFiges || sans) && !confirm((nonFiges ? nonFiges + " groupe(s) ne sont pas encore figés. " : "") + (sans ? sans + " étudiant(s) sans groupe. " : "") +
          "\n\nValider quand même ? Les étudiants sans groupe ou seuls seront placés dans les groupes les moins remplis.")) return;
      }
      construireEquipes(false);
    };
    if ($("cl-reorg")) $("cl-reorg").onclick = function () { reorganiser($("cl-reorg-mode").value, $("cl-reorg-taille").value); };
    if ($("cl-fermer")) $("cl-fermer").onclick = fermerSeance;
    $("cl-nouvelle").open = !S || !S.ouverte;
  }
  function rendrePresences() {
    var S = K.seance, z = $("cl-presences");
    if (!S || !S.ouverte) { z.innerHTML = '<p class="note">—</p>'; return; }
    var liste = S.liste || {}, pres = K.presences || {}, parMat = {}, eqDe = equipeDe();
    Object.keys(pres).forEach(function (u) { if (pres[u] && pres[u].mat) parMat[pres[u].mat] = u; });
    var h = "";
    if (S.verrou) {
      /* équipes validées */
      var eids = Object.keys(K.equipes || {}).sort();
      h += '<div class="cl-equipes">' + eids.map(function (eid) {
        var eq = K.equipes[eid], et = eq.etus || {}, mats = Object.keys(et).map(function (k) { return et[k]; });
        /* téléphone répondant : celui que la console a désigné (affectation) ; à défaut, la liaison */
        var repU = Object.keys(K.affect || {}).filter(function (u) { var a = K.affect[u]; return a && a.eid === eid && a.role === "repondant" && a.seance === S.id; })[0] ||
          Object.keys((K.liaisons || {})[eid] || {}).map(function (c) { return K.liaisons[eid][c]; })[0];
        var repAbsent = !repU || !enLigne(pres[repU]);
        return '<div class="cl-eq"><div class="cl-eq-t"><b>' + E(OLY.num3(eq.num)) + '</b> ' + E(eq.nom) + '</div><ul>' + mats.map(function (m) {
          var u = parMat[m], p = u && pres[u], rep = u && u === repU, dem = p && p.prendre && db.now() - p.prendre < 60000 && !rep;
          /* bouton seulement si le téléphone répondant est déconnecté, ou si un membre demande à répondre */
          var bouton = S.mode === "groupes" && !rep && u && enLigne(p) && (dem || repAbsent);
          return '<li class="' + (enLigne(p) ? "on" : "off") + '">' + (S.mode === "groupes" ? (rep ? "✋ " : "👀 ") : "") + E(nomEtu(liste, m)) +
            (bouton ? ' <button class="btn btn-mini" data-rep="' + eid + '" data-u="' + u + '" title="Ce téléphone répondra pour le groupe">' + (dem ? "⚠️ demande à répondre : accepter" : "📱 le répondant est parti : faire répondre ce téléphone") + '</button>' : "") + '</li>';
        }).join("") + '</ul></div>';
      }).join("") + '</div>';
      if (S.mode === "groupes") h += '<p class="note">✋ téléphone qui répond pour le groupe · 👀 spectateur. Un bouton apparaît si le téléphone répondant se déconnecte ou si un spectateur demande à répondre.</p>';
      var tard = Object.keys(pres).filter(function (u) { return pres[u] && liste[pres[u].mat] && !eqDe[pres[u].mat]; });
      if (tard.length) {
        h += '<div class="cl-tard"><b>Arrivés après la validation :</b> ' + tard.map(function (u) {
          return '<span class="cl-tag">' + E(nomEtu(liste, pres[u].mat)) + (S.mode === "groupes" ? ' <select class="btn btn-mini" data-ajout="' + u + '"><option value="">ajouter à…</option>' +
            eids.map(function (eid) { return '<option value="' + eid + '">' + E(K.equipes[eid].nom) + '</option>'; }).join("") + '<option value="+">nouveau groupe</option></select>' : "") + '</span>';
        }).join(" ") + (S.mode !== "groupes" ? ' <button class="btn btn-petit" id="cl-tard-ok">➕ Ajouter comme joueurs</button>' : "") + '</div>';
      }
    } else if (S.mode === "groupes") {
      var info = OLY.clGroupes(K.groupes, K.presences, S.tailleMax), max = info.taille;
      if (!info.ordre.length) h += '<p class="note">Les groupes A, B, C… se créent automatiquement dès que les étudiants se connectent (1 groupe pour ' + max + ' étudiants présents ; les non-connectés sont absents).</p>';
      else h += '<p class="note">' + nPresents() + ' étudiants présents → ' + info.ordre.length + ' groupes de ' + max + ' · <b>' + info.ordre.filter(function (g) { return info.g[g].fige; }).length + ' figé(s)</b> (complets et validés par tous leurs membres).</p>';
      h += '<div class="cl-equipes">' + info.ordre.map(function (g) {
        var x = info.g[g];
        return '<div class="cl-eq' + (x.fige ? " fige" : "") + (x.membres.length > max ? " trop" : "") + '"><div class="cl-eq-t"><b>' + E(x.nom) + '</b> ' + (x.fige ? "🔒 " : "") + '<span class="note">' + x.membres.length + '/' + max + '</span></div><ul>' +
          (x.membres.length ? x.membres.map(function (u) { return '<li class="' + (enLigne(pres[u]) ? "on" : "off") + '">' + (pres[u].ok ? "✅ " : "") + E(nomEtu(liste, pres[u].mat)) + '</li>'; }).join("") : '<li class="note">vide</li>') + '</ul></div>';
      }).join("") + '</div>';
      var sans = Object.keys(pres).filter(function (u) { return pres[u] && liste[pres[u].mat] && enLigne(pres[u]) && !(pres[u].groupe && K.groupes[pres[u].groupe]); });
      if (sans.length) h += '<p class="note">⚠️ Connectés mais sans groupe (comptés dans le nombre de groupes ; placés dans les groupes les moins remplis à la validation) : ' + sans.map(function (u) { return E(nomEtu(liste, pres[u].mat)); }).join(", ") + '</p>';
    }
    var absents = Object.keys(liste).filter(function (m) { return !parMat[m]; }).sort(sortNoms(liste));
    var connectes = Object.keys(liste).filter(function (m) { return parMat[m]; });
    if (!S.verrou && S.mode !== "groupes") h += '<div class="cl-tags">' + connectes.sort(sortNoms(liste)).map(function (m) { return '<span class="cl-tag ' + (enLigne(pres[parMat[m]]) ? "on" : "off") + '">' + E(nomEtu(liste, m)) + '</span>'; }).join("") + '</div>';
    h += '<details class="cl-det"><summary>Pas encore connectés (' + absents.length + ')</summary><p class="note">' + absents.map(function (m) { return E(nomEtu(liste, m)); }).join(", ") + '</p></details>';
    if (z.getAttribute("data-h") !== h) {
      z.setAttribute("data-h", h); z.innerHTML = h;
      Array.prototype.forEach.call(z.querySelectorAll("[data-rep]"), function (b) {
        b.onclick = function () {
          if (jeuEnCours() && !confirm("Un jeu est en cours. Changer de téléphone répondant maintenant ?")) return;
          changerRepondant(b.getAttribute("data-rep"), b.getAttribute("data-u"));
        };
      });
      Array.prototype.forEach.call(z.querySelectorAll("[data-ajout]"), function (s) {
        s.onchange = function () { var v = s.value, u = s.getAttribute("data-ajout"); if (!v) return; if (v === "+") construireEquipesPour([u]); else ajouterA(u, v); };
      });
      if ($("cl-tard-ok")) $("cl-tard-ok").onclick = function () { construireEquipes(true); };
    }
  }
  function construireEquipesPour(uids) {
    /* nouveau groupe avec ces retardataires */
    var S = K.seance, pres = K.presences, maj = {}, pris = {}, nEx = Object.keys(K.equipes || {}).length;
    Object.keys(K.codes || {}).forEach(function (e) { pris[(K.codes[e] || {}).code] = true; });
    var num = nEx + 1, eid = OLY.idEquipe(num), code = codeAleatoire(pris), rep = uids[0], mb = {}, et = {};
    uids.forEach(function (u, i) { mb[i] = nomEtu(S.liste, pres[u].mat); et[i] = pres[u].mat; });
    maj["equipes/" + eid] = { num: num, nom: "Groupe " + num, sigle: null, ecole: null, ajust: 0, membres: mb, etus: et };
    maj["prive/equipes/" + eid] = { code: code };
    maj["liaisons/" + eid] = {}; maj["liaisons/" + eid][code] = rep;
    uids.forEach(function (u) { maj["affect/" + u] = { eid: eid, seance: S.id, role: u === rep ? "repondant" : "spectateur", code: u === rep ? code : null, repondant: pres[rep].mat }; });
    maj["config/nbEquipes"] = Math.max(2, num);
    db.update("", maj);
  }
  function rendreNotes() {
    var z = $("cl-notes"), S = K.seance;
    if (!S) { z.innerHTML = '<p class="note">—</p>'; return; }
    var ae = document.activeElement; if (ae && z.contains(ae) && ae.tagName === "INPUT") return;   /* ne pas gêner la saisie */
    var N = calculNotes(), tous = colonnes(), base = N.base;
    var h = '<div class="rangee"><label class="champ">Base de la note<select id="cl-base" class="btn">' +
      '<option value="points"' + (base === "points" ? " selected" : "") + '>Points obtenus dans les jeux</option>' +
      '<option value="justes"' + (base === "justes" ? " selected" : "") + '>Bonnes réponses (sur le nombre de questions posées)</option></select></label></div>';
    if (!tous.length) h += '<p class="note">Aucun jeu joué pour l\'instant. Les notes se calculent au fur et à mesure des jeux.</p>';
    else {
      h += '<table class="cl-table"><tr><th>Jeu</th><th>Compté</th><th>Coef.</th><th>Points max</th><th></th></tr>' + tous.map(function (g) {
        var r = reglageJeu(g);
        return '<tr><td>' + E(g.nom) + (g.termine ? "" : ' <span class="note">(en cours)</span>') + '</td>' +
          '<td><input type="checkbox" data-nj="' + g.id + '" data-k="inclus"' + (r.inclus ? " checked" : "") + '></td>' +
          '<td><input type="number" min="0" step="0.5" class="btn btn-mini" style="width:64px" data-nj="' + g.id + '" data-k="coef" value="' + r.coef + '"></td>' +
          '<td><input type="number" min="0" step="1" class="btn btn-mini" style="width:80px" data-nj="' + g.id + '" data-k="max" value="' + (r.maxAuto ? "" : r.max) + '" placeholder="' + arrondi(r.defMax, 2) + '"></td>' +
          '<td class="note">' + (base === "justes" ? g.posees + " questions posées" : (g.aScore ? "vide = meilleur score de la séance (" + arrondi(g.meilleur, 2) + ")" : "jeu en duel : 1 point par bonne réponse, vide = " + g.posees + " questions")) + '</td></tr>';
      }).join("") + '</table>';
      h += '<p class="note">Note = 20 × Σ (coef × points ÷ points max) ÷ Σ coef. Les points d\'un groupe comptent pour chacun de ses membres. Un résultat au-dessus du maximum est ramené au maximum.</p>';
      var notes = N.lignes.filter(function (l) { return l.note != null; }).map(function (l) { return l.note; });
      var moy = notes.length ? arrondi(notes.reduce(function (a, b) { return a + b; }, 0) / notes.length, 2) : null;
      h += '<div class="cl-notes-tete"><span>' + notes.length + ' étudiants notés' + (moy != null ? ' · moyenne <b>' + nombreFr(moy) + '</b>' : "") + '</span>' +
        '<span class="rangee"><button class="btn btn-or" id="cl-publier">📤 Publier les notes sur les téléphones</button><button class="btn" id="cl-masquer">🙈 Retirer</button>' +
        '<button class="btn" id="cl-export">⬇️ Excel de la séance</button><button class="btn" id="cl-histo-ok">💾 Enregistrer dans l\'historique</button></span></div>';
      h += '<div class="cl-scroll"><table class="cl-table cl-table-notes"><tr><th>Étudiant</th><th>Équipe</th>' + N.cols.map(function (c) { return '<th>' + E(c.g.nom) + '<small>×' + c.coef + ' / ' + arrondi(c.max, 2) + '</small></th>'; }).join("") + '<th>/ 20</th></tr>' +
        N.lignes.map(function (l) {
          return '<tr' + (l.note == null ? ' class="abs"' : "") + '><td>' + E((l.nom + " " + l.prenom).trim()) + '</td><td>' + E(l.equipe || "—") + '</td>' +
            l.detail.map(function (d) { return '<td>' + nombreFr(d.pts) + '</td>'; }).join("") + '<td><b>' + (l.note == null ? "ABS" : nombreFr(l.note)) + '</b></td></tr>';
        }).join("") + '</table></div>';
    }
    if (z.getAttribute("data-h") === h) return;
    z.setAttribute("data-h", h); z.innerHTML = h;
    $("cl-base").onchange = function () { db.set("prive/notesReglages/base", this.value); };
    Array.prototype.forEach.call(z.querySelectorAll("[data-nj]"), function (i) {
      i.onchange = function () {
        var id = i.getAttribute("data-nj"), k = i.getAttribute("data-k"), v = i.type === "checkbox" ? i.checked : (i.value === "" ? null : Number(i.value));
        db.set("prive/notesReglages/" + id + "/" + k, v);
      };
    });
    if ($("cl-publier")) $("cl-publier").onclick = publier;
    if ($("cl-masquer")) $("cl-masquer").onclick = masquerNotes;
    if ($("cl-export")) $("cl-export").onclick = exporterSeance;
    if ($("cl-histo-ok")) $("cl-histo-ok").onclick = function () { enregistrerHistorique(false); };
  }
  function rendreHisto() {
    var z = $("cl-histo"), cid = K.cidSel;
    var hs = Object.keys(K.historique || {}).map(function (k) { return K.historique[k]; }).filter(function (h) { return h && h.cid === cid; }).sort(function (a, b) { return (b.date || 0) - (a.date || 0); });
    var h = !cid ? '<p class="note">Choisissez une classe.</p>' : (!hs.length ? '<p class="note">Aucune séance enregistrée pour cette classe.</p>' :
      '<table class="cl-table"><tr><th>Date</th><th>Séance</th><th>Notés</th><th>Moyenne</th><th></th></tr>' + hs.map(function (x) {
        var v = Object.keys(x.notes || {}).map(function (m) { return x.notes[m].note; }).filter(function (n) { return typeof n === "number"; });
        var moy = v.length ? arrondi(v.reduce(function (a, b) { return a + b; }, 0) / v.length, 2) : "—";
        return '<tr><td>' + dateFr(x.date) + '</td><td>' + E(x.nom) + '</td><td>' + v.length + '</td><td>' + nombreFr(moy) + '</td><td><button class="btn btn-mini" data-hx="' + x.id + '">⬇️ Excel</button> <button class="btn btn-mini btn-danger" data-hs="' + x.id + '">🗑</button></td></tr>';
      }).join("") + '</table><button class="btn" id="cl-export-classe" style="margin-top:8px">⬇️ Excel de toutes les séances de la classe</button>');
    if (z.getAttribute("data-h") === h) return;
    z.setAttribute("data-h", h); z.innerHTML = h;
    Array.prototype.forEach.call(z.querySelectorAll("[data-hx]"), function (b) {
      b.onclick = function () { var x = K.historique[b.getAttribute("data-hx")]; var wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, feuilleSeance(x), "Notes"); XLSX.writeFile(wb, nomFichier((x.classeNom || "") + "_" + x.nom) + ".xlsx"); };
    });
    Array.prototype.forEach.call(z.querySelectorAll("[data-hs]"), function (b) {
      b.onclick = function () { if (confirm("Supprimer cette séance de l'historique ?")) db.set("prive/historique/" + b.getAttribute("data-hs"), null); };
    });
    if ($("cl-export-classe")) $("cl-export-classe").onclick = function () { exporterClasse(cid); };
  }
  function rendre() {
    if (!vue) return;
    rendreClasses(); rendreSeance(); rendrePresences(); rendreNotes(); rendreHisto();
    traiterDemandes();
  }
  var rendreBientot = (function () { var t = null; return function () { if (t) return; t = setTimeout(function () { t = null; rendre(); }, 120); }; })();

  OLY.classeNotes = calculNotes;   /* pour les tests */
  /* appelé par la console quand on prépare un jeu alors qu'aucun joueur n'est encore validé */
  /* Les Inséparables : étudiants d'une équipe (connectés, sauf si « tous ») avec leur prénom */
  OLY.insepMembres = function (eid, tous) {
    var S = K.seance || {}, aff = K.affect || {}, pres = K.presences || {}, liste = S.liste || {};
    return Object.keys(aff).filter(function (u) { var a = aff[u]; return a && a.eid === eid && a.seance === S.id && pres[u] && (tous || enLigne(pres[u])); })
      .map(function (u) { var e = liste[pres[u].mat] || {}; return { u: u, n: String(e.prenom || e.nom || pres[u].mat).split(" ")[0], mat: pres[u].mat }; })
      .sort(function (a, b) { return a.n.localeCompare(b.n, "fr"); });
  };
  OLY.classeValider = function (ensuite) {
    var S = K.seance;
    if (!S || !S.ouverte) { alert("Ouvrez d'abord une séance : onglet 🎓 Classe, « Ouvrir une nouvelle séance »."); return; }
    var pres = K.presences || {}, n = Object.keys(pres).filter(function (u) { return pres[u] && (S.liste || {})[pres[u].mat]; }).length;
    if (!n) { alert("Aucun étudiant n'est connecté à la séance « " + S.nom + " ».\n\nLes étudiants (ou les étudiants virtuels de la page 🤖) doivent d'abord se connecter."); return; }
    if (!confirm(n + " étudiant" + (n > 1 ? "s sont connectés" : " est connecté") + " mais " + (S.mode === "groupes" ? "les groupes ne sont pas encore validés" : "les joueurs ne sont pas encore validés") +
      ".\n\nValider maintenant et préparer le jeu ?")) return;
    var r = construireEquipes(false);
    if (r && r.then) r.then(function () { setTimeout(function () { if (ensuite) ensuite(); }, 900); });
  };
  OLY.classeConsoleDemarrer = function () {
    if (vue) return;
    vue = $("v-classe"); if (!vue) return;
    try { K.cidSel = localStorage.getItem("oly_classe_sel") || ""; } catch (e) {}
    squelette();
    var ecoute = function (path, cle) { db.on(path, function (v) { K[cle] = v || (cle === "seance" || cle === "partie" || cle === "config" ? null : {}); rendreBientot(); }); };
    ecoute("prive/classes", "classes"); ecoute("prive/historique", "historique"); ecoute("seance", "seance");
    db.on("presences", function () { setTimeout(syncGroupes, 300); });
    ecoute("presences", "presences"); ecoute("groupes", "groupes"); ecoute("equipes", "equipes"); ecoute("prive/equipes", "codes");
    ecoute("liaisons", "liaisons"); ecoute("jeux", "jeux"); ecoute("resultats", "resultats"); ecoute("partie", "partie");
    ecoute("affect", "affect"); ecoute("prive/notesReglages", "reglNotes"); ecoute("config", "config"); ecoute("prive/archives", "archives");
    if (minuteur) clearInterval(minuteur);
    minuteur = setInterval(function () { rendreBientot(); syncGroupes(); }, 4000);   /* statut « connecté » + groupes automatiques */
  };
  /* la console a pu être déverrouillée avant le chargement de ce fichier (mode démo) */
  if ($("console") && !$("console").classList.contains("cache")) OLY.classeConsoleDemarrer();
})();
