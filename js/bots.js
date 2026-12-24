/* =========================================================================
   ÉQUIPES VIRTUELLES : des « joueurs ordinateur » pour tester la matinée
   sans les 12 équipes. Chaque équipe virtuelle se lie à son équipe (comme un
   téléphone) puis répond, mise, choisit, buzze… selon les réglages.
   À ouvrir dans le même navigateur que la console (accès admin requis).
   ========================================================================= */
(function () {
  "use strict";
  var db = OLY.db, E = OLY.echap, TS = db.TS;
  var $ = function (id) { return document.getElementById(id); };
  var CLE = "oly_bots_reglages";
  var etat = { equipes: {}, partie: {}, jeux: {}, config: null, questions: {}, mots: {}, codes: {}, repondu: {}, jokers: {}, resultats: {} };
  var R = Object.assign({ acc: 65, min: 2, max: 12, sans: 5, varie: true, jokers: true, sorties: false, actives: null, marche: false }, lire(CLE) || {});
  var plan = {}, journal = {}, stopRepondu = null, lidEcoute = null, dernierVu = 0;

  function lire(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function sauver() { try { localStorage.setItem(CLE, JSON.stringify(R)); } catch (e) {} }
  function hasard(a, b) { return a + Math.random() * (b - a); }
  function pioche(l) { return l[Math.floor(Math.random() * l.length)]; }
  function eqs() { return OLY.listeEquipes(etat.equipes); }
  function actif(eid) { return R.marche && R.actives && R.actives[eid]; }
  function nomEq(eid) { var e = etat.equipes[eid] || {}; return OLY.numEq(e) + " " + (e.nom || ""); }
  function noter(eid, txt) { journal[eid] = txt; }

  /* Niveau de chaque équipe : identique, ou réparti de −20 à +20 points */
  function niveau(eid) {
    var base = Number(R.acc) || 0;
    if (!R.varie) return base;
    var l = eqs(), i = l.map(function (e) { return e.id; }).indexOf(eid), n = l.length;
    var decal = n > 1 ? -20 + 40 * ((i * 7) % n) / (n - 1) : 0;
    return Math.max(5, Math.min(98, Math.round(base + decal)));
  }
  function delaiReponse(dureeMs) {
    var mn = Math.max(0, Number(R.min) || 0) * 1000, mx = Math.max(mn + 200, (Number(R.max) || 1) * 1000);
    return Math.min(hasard(mn, mx), Math.max(300, (dureeMs || 30000) - 900));
  }
  function choisirReponse(q, eid, caches) {
    var opts = Object.keys(q.options || {}).filter(function (L) { return (caches || []).indexOf(L) < 0; });
    if (Math.random() * 100 < niveau(eid) && opts.indexOf(q.reponse) >= 0) return q.reponse;
    var faux = opts.filter(function (L) { return L !== q.reponse; });
    return faux.length ? pioche(faux) : q.reponse;
  }
  function peutJouer(S, J, eid) {
    return S && J && S.equipes && S.equipes[eid] && !J.statut(S, eid, etat.equipes);
  }
  /* planifie une action une seule fois par clé et par équipe */
  function planifier(eid, cle, delai, fn) {
    var k = eid + "|" + cle;
    if (plan[k]) return;
    plan[k] = { at: db.now() + delai, fn: fn, fait: false };
  }

  /* ------------------------------------------------- écritures (comme un téléphone) */
  function repondre(eid, lid, choix) {
    var m = {};
    m["reponses/" + lid + "/" + eid] = { choix: choix, at: TS };
    m["repondu/" + lid + "/" + eid] = TS;
    return db.update("", m).then(function () { noter(eid, "Réponse " + choix); }).catch(function () { noter(eid, "Réponse refusée (trop tard)"); });
  }
  function agir(eid, cle, v, txt) {
    return db.set("actions/" + cle + "/" + eid, v).then(function () { noter(eid, txt); }).catch(function () { noter(eid, "Choix refusé (trop tard)"); });
  }
  function utiliserJoker(eid, j, cible, lid) {
    var k = "u" + (j.usages || 1) + "-" + OLY.idUnique().slice(-4), def = OLY.JOKERS[j.type];
    return db.set("jokersUse/" + j.id + "/" + k, { eid: eid, lid: lid || null, cible: cible || null, at: TS })
      .then(function () { noter(eid, "🃏 " + def.nom + (cible ? " → " + nomEq(cible) : "")); }).catch(function () {});
  }

  /* ------------------------------------------------------------ cerveau */
  function reflechir() {
    var p = etat.partie || {}, now = db.now(), J = p.jeu && OLY.JEUX[p.jeu], S = p.jeu && etat.jeux[p.jeu];
    eqs().forEach(function (e) {
      var eid = e.id;
      if (!actif(eid)) return;
      /* 1. Questions des jeux où toutes les équipes répondent */
      if (p.phase === "question" && J && !J.perso && peutJouer(S, J, eid) && !etat.repondu[eid]) {
        var ef = p.effets || {};
        if (ef.gel && ef.gel[eid]) { noter(eid, "❄️ Gelée"); return; }
        var q = etat.questions[p.qid];
        if (p.indiv) { var qiB = (S.qi || {})[eid]; q = qiB && qiB.lid === p.lid ? etat.questions[qiB.qid] : null; }
        if (!q) return;
        if (R.jokers) envisagerJoker(eid, p, S);
        var d = delaiReponse(p.dureeMs) + (ef.brouillard && ef.brouillard[eid] ? 5000 : 0);
        planifier(eid, "q:" + p.lid, Math.max(0, p.debut + d - now), function () {
          if (Math.random() * 100 < (Number(R.sans) || 0)) { noter(eid, "Pas de réponse"); return; }
          repondre(eid, p.lid, choisirReponse(q, eid, (p.cinquante || {})[eid]));
        });
        if (R.sorties) envisagerSortie(eid, p);
      }
      /* 2. Choix avant la question : forme, mise, cible */
      if (p.phase === "action" && p.action && J && ["forme", "mise", "cible"].indexOf(p.action.type) >= 0 && peutJouer(S, J, eid)) {
        var a = p.action, dl = Math.min(hasard(1000, 7000), Math.max(500, a.dureeMs - 1500));
        planifier(eid, "a:" + a.cle, Math.max(0, a.debut + dl - now), function () {
          if (a.type === "forme") { var f = pioche(J.FORMES).id; agir(eid, a.cle, f, "Forme : " + f); }
          else if (a.type === "mise") {
            var st = S.equipes[eid] || {}, billes = Number(st.billes) || 0, max = Math.min(Number(OLY.cfgJeu(p.jeu, S).miseMax) || 5, billes);
            var m = billes <= 0 ? 1 : Math.max(1, Math.min(max, Math.round(max * (0.3 + 0.7 * niveau(eid) / 100) * hasard(0.6, 1.1))));
            agir(eid, a.cle, m, "Mise : " + m + " bille" + (m > 1 ? "s" : ""));
          } else {
            var autres = Object.keys(S.equipes).filter(function (x) { return x !== eid && !J.statut(S, x, etat.equipes); });
            var c = !autres.length || Math.random() < 0.1 ? "aucune" : pioche(autres);
            agir(eid, a.cle, c, c === "aucune" ? "Pas d'attaque" : "Attaque " + nomEq(c));
          }
        });
      }
      /* 3. Sablier : prêt, puis questions en série */
      if (p.jeu === "sablier" && p.sablier && p.sablier.eid === eid) {
        if (p.phase === "action" && p.action && p.action.type === "pret")
          planifier(eid, "a:" + p.action.cle, hasard(1500, 3000), function () { agir(eid, p.action.cle, "pret", "Membre " + p.sablier.membre + " prêt"); });
        if (p.phase === "question" && !etat.repondu[eid] && etat.questions[p.qid]) {
          var qs = etat.questions[p.qid];
          planifier(eid, "q:" + p.lid, hasard(1500, 5000), function () {
            repondre(eid, p.lid, Math.random() < 0.1 ? "PASSER" : choisirReponse(qs, eid));
          });
        }
      }
      /* 4. Face-à-face : buzzer, puis réponse quand on a la main */
      if (p.jeu === "face" && J && S) {
        if (p.phase === "action" && p.action && p.action.type === "buzz" && peutJouer(S, J, eid)) {
          var ab = p.action, rapide = niveau(eid) / 100;
          if (Math.random() < 0.9 || plan[eid + "|a:" + ab.cle])
            planifier(eid, "a:" + ab.cle, Math.max(0, ab.debut + (ab.lectureMs || 0) + hasard(300, 2500 + 4000 * (1 - rapide)) - now), function () { agir(eid, ab.cle, TS, "BUZZ !"); });
          else planifier(eid, "a:" + ab.cle, 0, function () { noter(eid, "Ne buzze pas"); });
        }
        if (p.phase === "question" && p.repondant === eid && !etat.repondu[eid] && etat.questions[p.qid]) {
          var qf = etat.questions[p.qid];
          planifier(eid, "q:" + p.lid + ":" + (p.chance || 1), Math.max(0, (p.debut || now) + Math.min(hasard(1500, 5000), (p.dureeMs || 10000) - 1200) - now), function () {
            repondre(eid, p.lid, choisirReponse(qf, eid, p.exclues || []));
          });
        }
      }
      /* 4 bis. Pont de verre : chaque équipe répond à son rythme */
      if (p.phase === "pont" && p.jeu === "pont" && S && S.equipes && S.equipes[eid] && !S.equipes[eid].statut) {
        var Qp = (S.q || {})[eid], qp = Qp && etat.questions[Qp.qid];
        if (Qp && qp && typeof Qp.debut === "number") planifier(eid, "pq:" + Qp.lid, Math.max(0, Qp.debut + delaiReponse(Qp.dureeMs) - now), function () {
          if (Math.random() * 100 < (Number(R.sans) || 0)) { noter(eid, "Pas de réponse (pont)"); return; }
          var ch = choisirReponse(qp, eid);
          db.set("pontRep/" + eid + "/" + Qp.lid, { choix: ch, at: TS }).then(function () { noter(eid, "Pont : réponse " + ch); }).catch(function () {});
        });
      }
      /* 4 bis a. L'Escalier : sécuriser parfois sa marche */
      if (p.phase === "question" && p.jeu === "escalier" && S && S.equipes && S.equipes[eid] && S.equipes[eid].statut === "en_jeu" && S.equipes[eid].secu == null && (S.equipes[eid].marche || 0) >= 3) {
        planifier(eid, "secu:" + p.lid, hasard(1000, 4000), function () {
          if (Math.random() < 0.35) db.set("escalierSecu/" + eid, { lid: p.lid, at: TS }).then(function () { noter(eid, "Escalier : sécurise sa marche"); }).catch(function () {});
        });
      }
      /* 4 bis b. Carrousel « à son rythme » */
      if (p.phase === "carrousel_rythme" && p.jeu === "carrousel" && S && S.equipes && S.equipes[eid]) {
        var Qc = (S.q || {})[eid], qc = Qc && etat.questions[Qc.qid];
        if (Qc && qc && Qc.question && typeof Qc.debut === "number") planifier(eid, "cq:" + Qc.lid, Math.max(0, Qc.debut + delaiReponse(Qc.dureeMs) - now), function () {
          if (Math.random() * 100 < (Number(R.sans) || 0)) { noter(eid, "Pas de réponse (carrousel)"); return; }
          var ch = choisirReponse(qc, eid);
          db.set("carrRep/" + eid + "/" + Qc.lid, { choix: ch, at: TS }).then(function () { noter(eid, "Carrousel : réponse " + ch); }).catch(function () {});
        });
      }
      /* 4 ter. Les Indices : une tentative par indice (plus de chances de trouver quand les indices s'accumulent) */
      if (p.phase === "indices" && p.jeu === "indices" && S && S.equipes && S.equipes[eid] && !S.equipes[eid].exempt) {
        var Ci = S.courant || {}, ni = Number(Ci.n) || 0, ti = (Ci.reveles || {})[ni], mi = etat.mots[(S.file || [])[Ci.k]], sti = S.equipes[eid];
        var finiD = (Ci.trouve || {})[eid] || (sti.duel != null && (Ci.dres || {})[sti.duel]) || ((Ci.tentes || {})[eid] || {})[ni];
        if (Ci.lid && typeof ti === "number" && mi && !finiD) {
          var di = (Number(OLY.cfgJeu("indices", S).dureeIndice) || 60) * 1000;
          planifier(eid, "ind:" + Ci.lid + ":" + ni, Math.max(0, ti + hasard(2500, Math.min(di - 1500, 12000)) - now), function () {
            if (Math.random() * 100 < (Number(R.sans) || 0)) { noter(eid, "Indices : pas de tentative"); return; }
            var chance = Math.min(0.9, ((Number(R.acc) || 70) / 100) * (0.35 + 0.25 * ni));
            var ok = Math.random() < chance;
            var txt = ok ? (Math.random() < 0.3 ? mi.mot.toLowerCase() + "s" : mi.mot) : ["je ne sais pas", "fournisseur", "stock", "logistique", "client", "marge"][Math.floor(Math.random() * 6)];
            db.set("indicesRep/" + Ci.lid + "/" + eid + "/" + ni, { texte: txt, at: TS }).then(function () { noter(eid, "Indices (indice " + (ni + 1) + ") : « " + txt + " »"); }).catch(function () {});
          });
        }
      }
      /* 5. Joker Vol : choisir la cible */
      if (p.phase === "action" && p.action && p.action.type === "joker" && p.action.joker && p.action.joker.eid === eid) {
        var def = OLY.JOKERS[p.action.joker.type] || {};
        if (def.mode === "immediat" && def.cible) {
          var cl = OLY.classement(etat.equipes, etat.resultats, etat.jeux).map(function (x) { return x.id || x.eid || x; }).filter(function (x) { return x !== eid; });
          planifier(eid, "a:" + p.action.cle, Math.max(0, p.action.debut + hasard(5500, 9000) - now), function () {
            var c = Math.random() < 0.6 && cl.length ? cl[0] : pioche(Object.keys(etat.equipes).filter(function (x) { return x !== eid; }));
            agir(eid, p.action.cle, c, "🗡️ Vol sur " + nomEq(c));
          });
        }
      }
    });
    /* exécution des actions arrivées à échéance */
    Object.keys(plan).forEach(function (k) {
      var x = plan[k];
      if (!x.fait && db.now() >= x.at) { x.fait = true; try { x.fn(); } catch (e) { console.warn(e); } }
    });
  }
  function envisagerJoker(eid, p, S) {
    var k = eid + "|j:" + p.lid;
    if (plan[k]) return;
    plan[k] = { fait: true };
    if (!p.jeu || OLY.JEUX_JOKER_DEMANDE.indexOf(p.jeu) < 0 || p.jeu === OLY.jeuFinal(etat.config) || !S || S.etat !== "en_cours") return;
    if ((etat.config || {}).jokersActifs === false) return;
    var mes = OLY.jokersDe(etat.jokers, eid).filter(function (j) { return (OLY.JOKERS[j.type] || {}).mode === "demande"; });
    if (!mes.length || Math.random() > 0.3) return;
    var j = pioche(mes), def = OLY.JOKERS[j.type], cible = null;
    if (def.cible) {
      var autres = Object.keys(S.equipes).filter(function (x) { return x !== eid && !OLY.JEUX[p.jeu].statut(S, x, etat.equipes); });
      if (!autres.length) return;
      cible = pioche(autres);
    }
    plan[eid + "|ju:" + p.lid] = { at: db.now() + hasard(600, 1800), fait: false, fn: function () { utiliserJoker(eid, j, cible, p.lid); } };
  }
  function envisagerSortie(eid, p) {
    var k = eid + "|s:" + p.lid;
    if (plan[k]) return;
    plan[k] = { fait: true };
    if (Math.random() > 0.04) return;
    var duree = hasard(2500, 9000), debut = db.now() + hasard(500, 3000);
    plan[eid + "|s1:" + p.lid] = { at: debut, fait: false, fn: function () {
      db.update("surveillance/" + eid, { etat: "dehors", depuis: TS, enQuestion: true, ctxJeu: p.jeu || "", ctxNumero: p.numero || 0 }).catch(function () {});
      noter(eid, "🚪 Sortie du jeu (simulée)");
    } };
    plan[eid + "|s2:" + p.lid] = { at: debut + duree, fait: false, fn: function () {
      db.get("surveillance/" + eid).then(function (v) {
        v = v || {};
        var m = { etat: "dedans", depuis: TS, enQuestion: false, sorties: (Number(v.sorties) || 0) + 1, sortiesQ: (Number(v.sortiesQ) || 0) + 1, dehorsMs: (Number(v.dehorsMs) || 0) + Math.round(duree) };
        m["log/" + OLY.idUnique()] = { debut: Math.round(debut), duree: Math.round(duree), jeu: p.jeu || "", numero: p.numero || 0, q: true };
        return db.update("surveillance/" + eid, m);
      }).catch(function () {});
    } };
  }

  /* -------------------------------------------- démarrage / liaison des équipes */
  function demarrer() {
    var l = eqs().filter(function (e) { return R.actives && R.actives[e.id]; });
    if (!l.length) { alert("Cochez au moins une équipe virtuelle."); return; }
    var m = {};
    l.forEach(function (e) { var code = etat.codes[e.id] && etat.codes[e.id].code; if (code) m["liaisons/" + e.id + "/" + code] = db.uid(); });
    db.update("", m).then(function () {
      R.marche = true; sauver(); battement(); rendre();
    }).catch(function (err) { alert("Impossible de connecter les équipes virtuelles : " + err.message); });
  }
  function arreter() { R.marche = false; sauver(); rendre(); }
  function battement() {
    if (!R.marche) return;
    var m = {};
    eqs().forEach(function (e) { if (actif(e.id)) m["equipes/" + e.id + "/vu"] = TS; });
    if (Object.keys(m).length) db.update("", m).catch(function () {});
  }

  /* accès pour le Mode Classe (classe-bots.js) */
  OLY.botsAPI = { R: R, etat: etat, demarrer: function () { demarrer(); }, arreter: function () { arreter(); }, rendre: function () { cleListe = ""; rendre(); }, sauver: function () { sauver(); } };

  /* ---------------------------------------------------------- affichage */
  var cleListe = "";
  function rendre() {
    $("bt-demarrer").textContent = R.marche ? "⏹ Arrêter les équipes virtuelles" : "▶ Démarrer les équipes virtuelles";
    $("bt-demarrer").className = "btn " + (R.marche ? "btn-danger" : "btn-vert");
    if (OLY.botsBouton) OLY.botsBouton($("bt-demarrer"));
    $("bt-acc-val").textContent = R.acc + " %";
    var tot = OLY.totaux(etat.equipes, etat.resultats, etat.jeux), l = eqs();
    var cle = JSON.stringify([l.map(function (e) { return e.id + e.nom; }), R, tot, journal]);
    if (cle === cleListe) return;
    cleListe = cle;
    $("bt-liste").innerHTML = l.map(function (e) {
      var on = R.actives && R.actives[e.id];
      return '<tr class="' + (on ? "" : "bt-off") + '"><td><input type="checkbox" data-bot="' + e.id + '"' + (on ? " checked" : "") + (R.marche ? " disabled" : "") + '></td>' +
        '<td><b>' + OLY.numEq(e) + '</b> ' + E(e.nom || "") + (on ? "" : ' <span class="note">(téléphone réel)</span>') + '</td>' +
        '<td>' + (on ? niveau(e.id) + " %" : "—") + '</td><td>' + (tot[e.id] || 0) + '</td><td>' + E(on ? (journal[e.id] || (R.marche ? "En attente…" : "—")) : "") + '</td></tr>';
    }).join("");
    Array.prototype.forEach.call(document.querySelectorAll("[data-bot]"), function (c) {
      c.onchange = function () { R.actives = R.actives || {}; R.actives[c.getAttribute("data-bot")] = c.checked; sauver(); rendre(); };
    });
    var p = etat.partie || {};
    $("bt-partie").textContent = (p.jeu ? ((OLY.JEUX[p.jeu] || {}).nom || "") + (p.numero ? " · question " + p.numero : "") + " · " : "") + ({ lobby: "salle d'attente", question: "question en cours", cloture: "réponses closes", revelation: "révélation", action: "choix sur les téléphones", compte: "décompte", fin: "fin du jeu", classement: "classement", pause: "pause", presentation: "présentation", depart: "départ" }[p.phase] || p.phase || "");
  }
  function lierReglages() {
    $("bt-acc").value = R.acc; $("bt-min").value = R.min; $("bt-max").value = R.max; $("bt-sans").value = R.sans;
    $("bt-varie").checked = !!R.varie; $("bt-jokers").checked = !!R.jokers; $("bt-sorties").checked = !!R.sorties;
    $("bt-acc").oninput = function () { R.acc = Number(this.value); sauver(); rendre(); };
    $("bt-min").onchange = function () { R.min = Math.max(0, Number(this.value) || 0); sauver(); };
    $("bt-max").onchange = function () { R.max = Math.max(1, Number(this.value) || 1); sauver(); };
    $("bt-sans").onchange = function () { R.sans = Math.max(0, Math.min(100, Number(this.value) || 0)); sauver(); };
    $("bt-varie").onchange = function () { R.varie = this.checked; sauver(); rendre(); };
    $("bt-jokers").onchange = function () { R.jokers = this.checked; sauver(); };
    $("bt-sorties").onchange = function () { R.sorties = this.checked; sauver(); };
    function tout(f) { R.actives = {}; eqs().forEach(function (e) { R.actives[e.id] = f(e); }); sauver(); rendre(); }
    $("bt-toutes").onclick = function () { if (!R.marche) tout(function () { return true; }); };
    $("bt-aucune").onclick = function () { if (!R.marche) tout(function () { return false; }); };
    $("bt-sauf1").onclick = function () { if (!R.marche) tout(function (e) { return e.num !== 1; }); };
    $("bt-demarrer").onclick = function () { if (OLY.botsClic) return OLY.botsClic(); if (R.marche) arreter(); else demarrer(); };
  }

  db.ready().then(function () {
    return db.get("admin").then(function (a) { return db.mode === "demo" || (a && a === db.uid()); });
  }).then(function (ok) {
    if (!ok) {
      $("blocage").innerHTML = '<h1>Page réservée au jury</h1><p>Ouvrez les équipes virtuelles depuis le navigateur de la console (bouton « 🤖 Équipes virtuelles »).</p>';
      $("blocage").classList.remove("cache");
      return;
    }
    $("bots").classList.remove("cache");
    lierReglages();
    db.on("config", function (v) { etat.config = v; });
    db.on("equipes", function (v) {
      etat.equipes = v || {};
      if (!R.actives) { R.actives = {}; eqs().forEach(function (e) { R.actives[e.id] = true; }); sauver(); }
      rendre();
    });
    db.on("prive/equipes", function (v) { etat.codes = v || {}; });
    db.on("prive/questions", function (v) { etat.questions = v || {}; });
    db.on("prive/mots", function (v) { etat.mots = v || {}; });
    db.on("jeux", function (v) { etat.jeux = v || {}; });
    db.on("jokers", function (v) { etat.jokers = v || {}; });
    db.on("resultats", function (v) { etat.resultats = v || {}; });
    db.on("partie", function (v) {
      etat.partie = v || {};
      var lid = etat.partie.lid || null;
      if (lid !== lidEcoute) {
        lidEcoute = lid;
        if (stopRepondu) stopRepondu();
        etat.repondu = {};
        stopRepondu = lid ? db.on("repondu/" + lid, function (r) { etat.repondu = r || {}; }) : null;
      }
    });
    if (R.marche) demarrer();
    OLY.horloge(function () {
      if (R.marche) { try { reflechir(); } catch (e) { console.warn(e); } }
      if (Date.now() - dernierVu > 5000) { dernierVu = Date.now(); battement(); }
      rendre();
    }, 300);
  }).catch(function (e) { document.body.innerHTML = '<p class="centre ko">Connexion impossible : ' + E(e.message) + '</p>'; });
})();
