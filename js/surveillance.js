/* =========================================================================
   SURVEILLANCE (jury) : écran de chaque téléphone, sorties du jeu, alertes
   À ouvrir dans le même navigateur que la console (accès réservé à l'admin).
   ========================================================================= */
(function () {
  "use strict";
  var db = OLY.db, E = OLY.echap;
  var $ = function (id) { return document.getElementById(id); };
  var etat = { equipes: {}, partie: {}, jeux: {}, surv: {}, repondu: {}, reponses: {}, resultats: {} };
  var CLE_VUS = "oly_surv_vus", vus = lire(CLE_VUS) || {}, cleGrille = "", miroirs = {}, alertesAvant = {};
  var stopRep = null, stopRepondu = null, lidEcoute = null;

  function lire(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function ecrire(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function duree(ms) {
    ms = Math.max(0, ms || 0);
    var s = Math.round(ms / 1000);
    return s < 60 ? s + " s" : Math.floor(s / 60) + " min " + ("0" + (s % 60)).slice(-2) + " s";
  }
  function heure(t) { var d = new Date(t); return ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2) + ":" + ("0" + d.getSeconds()).slice(-2); }
  function nomJeu(id) { return (OLY.JEUX[id] || {}).nom || ""; }
  function enQuestion() { var p = etat.partie || {}; return p.phase === "question" || p.phase === "action"; }
  function enJeu(eid) {
    var p = etat.partie || {}, S = p.jeu && etat.jeux[p.jeu];
    return !S || !S.equipes || !!S.equipes[eid];
  }

  /* Statut d'une équipe : dedans / dehors / injoignable / jamais connectée */
  function statut(eid) {
    var eq = etat.equipes[eid] || {}, sv = etat.surv[eid] || {}, now = db.now();
    if (!eq.vu) return { code: "jamais", txt: "⚪ Pas encore connectée" };
    if (sv.etat === "dehors") return { code: "dehors", txt: "🔴 Sortie du jeu depuis " + duree(now - (sv.depuis || now)) };
    if (!OLY.enLigne(eq)) return { code: "injoignable", txt: "🔴 Téléphone injoignable depuis " + duree(now - eq.vu) };
    return { code: "dedans", txt: "🟢 Dans le jeu" };
  }
  function logsNonVus(eid) {
    var lg = (etat.surv[eid] || {}).log || {};
    return Object.keys(lg).filter(function (k) { return lg[k].q && !vus[k]; });
  }

  /* ------------------------------------------------------------ grille */
  function construire() {
    var eqs = OLY.listeEquipes(etat.equipes), cle = eqs.map(function (e) { return e.id + e.nom; }).join("|");
    if (cle === cleGrille) return;
    cleGrille = cle; miroirs = {};
    $("sv-grille").innerHTML = eqs.map(function (e) {
      return '<div class="sv-carte" id="sv-' + e.id + '">' +
        '<div class="sv-tete"><b class="n">' + OLY.numEq(e) + '</b> <span>' + E(e.nom || "") + '</span></div>' +
        '<div class="sv-statut"></div>' +
        '<div class="sv-stats"></div>' +
        '<div class="sv-rep"></div>' +
        '<div class="sv-alerte"><span></span><button class="btn btn-petit" data-vu="' + e.id + '">✓ Vu</button></div>' +
        '<div class="sv-ecran"><div class="sv-miroir tel"></div><div class="sv-vide">Pas encore d\'écran reçu</div></div>' +
        '</div>';
    }).join("");
    Array.prototype.forEach.call(document.querySelectorAll("[data-vu]"), function (b) {
      b.onclick = function () { logsNonVus(b.getAttribute("data-vu")).forEach(function (k) { vus[k] = true; }); ecrire(CLE_VUS, vus); maj(); };
    });
    echelle();
  }
  function echelle() {
    var k = Number($("sv-taille").value) || 0.42;
    document.documentElement.style.setProperty("--sv-k", k);
    document.body.classList.toggle("sv-sans-ecrans", !$("sv-ecrans").checked);
  }
  /* Nettoyage du HTML reçu d'un téléphone : aucune balise ni attribut actif n'est conservé */
  var INTERDITS = /^(script|style|link|meta|iframe|frame|object|embed|base|form|textarea|select|option|audio|video|source|track|foreignobject|use|template|noscript|a|input)$/i;
  var ATTRS = /^(class|style|disabled|title|alt|width|height|viewbox|d|cx|cy|r|rx|ry|x|y|x1|x2|y1|y2|points|fill|stroke|stroke-width|stroke-linecap|stroke-linejoin|stroke-dasharray|opacity|fill-opacity|transform|offset|stop-color|stop-opacity|font-size|text-anchor|preserveaspectratio|xmlns|data-[\w-]+|aria-[\w-]+)$/i;
  function nettoyer(html) {
    var doc = new DOMParser().parseFromString('<div>' + html + '</div>', "text/html"), racine = doc.body.firstChild;
    (function marcher(n) {
      Array.prototype.slice.call(n.children).forEach(function (el) {
        if (INTERDITS.test(el.tagName)) { el.parentNode.removeChild(el); return; }
        Array.prototype.slice.call(el.attributes).forEach(function (a) {
          var ok = ATTRS.test(a.name) || (a.name === "src" && el.tagName.toLowerCase() === "img" && /^data:image\//i.test(a.value));
          if (ok && a.name === "style" && /url\s*\(|expression|@import/i.test(a.value)) ok = false;
          if (!ok) el.removeAttribute(a.name);
        });
        marcher(el);
      });
    })(racine);
    return racine.innerHTML;
  }

  function maj() {
    construire();
    var p = etat.partie || {}, now = db.now(), nDedans = 0, nDehors = 0, nAlertes = 0, bip = false;
    OLY.listeEquipes(etat.equipes).forEach(function (e) {
      var eid = e.id, c = $("sv-" + eid);
      if (!c) return;
      var st = statut(eid), sv = etat.surv[eid] || {}, rouge = st.code === "dehors" || st.code === "injoignable";
      if (st.code === "dedans") nDedans++;
      if (rouge) nDehors++;
      var direct = rouge && enQuestion() && enJeu(eid), nonVus = logsNonVus(eid).length, alerte = direct || nonVus > 0;
      if (alerte) nAlertes++;
      if (direct && !alertesAvant[eid]) bip = true;
      alertesAvant[eid] = direct;

      c.className = "sv-carte " + st.code + (direct ? " clignote" : "") + (alerte ? " alerte" : "") + (enJeu(eid) ? "" : " hors-manche") + (sv.aide ? " aide" : "");
      c.querySelector(".sv-statut").textContent = st.txt;
      c.querySelector(".sv-stats").innerHTML = 'Sorties : <b>' + (sv.sorties || 0) + '</b>' +
        (sv.sortiesQ ? ' <span class="ko">(dont ' + sv.sortiesQ + ' pendant une question)</span>' : "") +
        ' · Temps dehors : <b>' + duree((sv.dehorsMs || 0) + (sv.etat === "dehors" && sv.depuis ? now - sv.depuis : 0)) + '</b>';
      /* réponse envoyée à la question en cours */
      var rep = etat.reponses[eid], r = "";
      if (p.lid && (p.phase === "question" || p.phase === "cloture" || p.phase === "revelation")) {
        if (rep && rep.choix) {
          var t = p.debut ? rep.at - p.debut : null, res = ((etat.resultats[p.lid] || {}).equipes || {})[eid];
          r = 'Réponse envoyée : <b>' + E(String(rep.choix)) + '</b>' + (t != null ? ' · ' + OLY.formatTemps(t) : "") +
            (p.phase === "revelation" && res ? (res.correct ? ' <span class="ok">✔ juste</span>' : ' <span class="ko">✘ fausse</span>') : "");
        } else if (etat.repondu[eid]) r = 'Réponse envoyée';
        else if (enJeu(eid)) r = '<span class="note">Pas encore de réponse</span>';
      }
      c.querySelector(".sv-rep").innerHTML = r;
      c.querySelector(".sv-alerte span").textContent = direct ? "⚠️ Sortie pendant la question en cours !" :
        nonVus ? "⚠️ " + nonVus + " sortie" + (nonVus > 1 ? "s" : "") + " pendant une question (non vue" + (nonVus > 1 ? "s" : "") + ")" : "";
      /* miroir de l'écran */
      var m = sv.miroir || "";
      if (m !== miroirs[eid]) {
        miroirs[eid] = m;
        c.querySelector(".sv-miroir").innerHTML = m ? nettoyer(m) : "";
        c.querySelector(".sv-vide").style.display = m ? "none" : "";
      }
    });
    $("sv-resume").innerHTML = '<span>🟢 ' + nDedans + ' dans le jeu</span><span class="' + (nDehors ? "ko" : "") + '">🔴 ' + nDehors + ' dehors</span>' +
      '<span class="' + (nAlertes ? "ko" : "") + '">⚠️ ' + nAlertes + ' alerte' + (nAlertes > 1 ? "s" : "") + '</span>';
    var r = OLY.restantMs(p);
    $("sv-partie").textContent = p.jeu ? nomJeu(p.jeu) + (p.numero ? " · question " + p.numero : "") + " · " + libellePhase(p.phase) + (p.phase === "question" && r > 0 ? " · " + Math.ceil(r / 1000) + " s" : "")
      : libellePhase(p.phase);
    if (bip && $("sv-son").checked) bipper();
    aides();
    journal();
  }
  function libellePhase(ph) {
    return { lobby: "Salle d'attente", question: "question en cours", cloture: "réponses closes", revelation: "révélation", action: "choix sur les téléphones",
      compte: "décompte", fin: "fin du jeu", classement: "classement", pause: "pause", message: "message", recompenses: "palmarès",
      depart: "départ" }[ph] || ph || "";
  }

  /* Demandes d'assistance envoyées depuis les téléphones */
  var cleAides = "", dernierBipAide = 0;
  function aides() {
    var now = db.now(), l = Object.keys(etat.surv).filter(function (eid) { return (etat.surv[eid] || {}).aide && etat.equipes[eid]; })
      .sort(function (a, b) { return etat.surv[a].aide - etat.surv[b].aide; });
    var z = $("sv-aides");
    z.classList.toggle("cache", !l.length);
    var h = l.map(function (eid) {
      var e = etat.equipes[eid], m = OLY.membres(e);
      return '<div class="sv-aide"><span class="sv-aide-ic">🆘</span><b>' + OLY.numEq(e) + '</b> ' + E(e.nom || "") +
        (m.length ? ' <span class="note">(' + E(m.join(", ")) + ')</span>' : "") +
        ' demande de l\'aide <span class="note">· il y a ' + duree(now - etat.surv[eid].aide) + '</span>' +
        '<button class="btn btn-petit btn-vert" data-aide-ok="' + eid + '">✔ Pris en charge</button></div>';
    }).join("");
    if (h !== cleAides) {
      cleAides = h; z.innerHTML = h;
      Array.prototype.forEach.call(z.querySelectorAll("[data-aide-ok]"), function (b) {
        b.onclick = function () { db.set("surveillance/" + b.getAttribute("data-aide-ok") + "/aide", null); };
      });
    }
    if (l.length && $("sv-son").checked && now - dernierBipAide > 4000) { dernierBipAide = now; bipper(); }
    document.title = (l.length ? "🆘 (" + l.length + ") " : "") + "Surveillance";
  }

  var cleJournal = "";
  function journal() {
    var l = [];
    Object.keys(etat.surv).forEach(function (eid) {
      var lg = (etat.surv[eid] || {}).log || {};
      Object.keys(lg).forEach(function (k) { l.push(Object.assign({ k: k, eid: eid }, lg[k])); });
    });
    l.sort(function (a, b) { return b.debut - a.debut; });
    var cle = l.length + "|" + (l[0] ? l[0].k : "") + "|" + Object.keys(vus).length;
    if (cle === cleJournal) return;
    cleJournal = cle;
    $("sv-journal").innerHTML = l.length ? '<table class="t"><tr><th>Heure</th><th>Équipe</th><th>Jeu</th><th>Durée</th><th></th></tr>' + l.slice(0, 80).map(function (x) {
      var e = etat.equipes[x.eid] || {};
      return '<tr class="' + (x.q && !vus[x.k] ? "sv-ligne-alerte" : "") + '"><td>' + heure(x.debut) + '</td><td><b>' + OLY.numEq(e) + '</b> ' + E(e.nom || "") + '</td>' +
        '<td>' + E(nomJeu(x.jeu)) + (x.numero ? " · Q" + x.numero : "") + '</td><td>' + duree(x.duree) + '</td><td>' + (x.q ? "⚠️ pendant une question" : "hors question") + '</td></tr>';
    }).join("") + '</table>' : "Aucune sortie pour le moment.";
  }

  var ctxAudio = null;
  function bipper() {
    try {
      ctxAudio = ctxAudio || new (window.AudioContext || window.webkitAudioContext)();
      [0, 0.22].forEach(function (t) {
        var o = ctxAudio.createOscillator(), g = ctxAudio.createGain(), d = ctxAudio.currentTime + t;
        o.type = "square"; o.frequency.value = 880; g.gain.setValueAtTime(0.08, d); g.gain.exponentialRampToValueAtTime(0.001, d + 0.18);
        o.connect(g); g.connect(ctxAudio.destination); o.start(d); o.stop(d + 0.2);
      });
    } catch (e) {}
  }

  $("sv-son").onchange = function () { if (this.checked) bipper(); };
  $("sv-ecrans").onchange = echelle;
  $("sv-taille").onchange = echelle;
  $("sv-raz").onclick = function () {
    if (!confirm("Remettre à zéro les sorties, les temps et le journal de toutes les équipes ?")) return;
    var m = {};
    Object.keys(etat.surv).forEach(function (eid) { m[eid + "/sorties"] = 0; m[eid + "/sortiesQ"] = 0; m[eid + "/dehorsMs"] = 0; m[eid + "/log"] = null; });
    db.update("surveillance", m);
  };

  db.ready().then(function () {
    return db.get("admin").then(function (a) { return db.mode === "demo" || (a && a === db.uid()); });
  }).then(function (ok) {
    if (!ok) {
      $("blocage").innerHTML = '<h1>Surveillance réservée au jury</h1><p>Ouvrez cette page depuis le navigateur de la console (bouton « 🕵️ Surveillance » de la console).</p>';
      $("blocage").classList.remove("cache");
      return;
    }
    $("surv").classList.remove("cache");
    db.on("equipes", function (v) { etat.equipes = v || {}; maj(); });
    db.on("jeux", function (v) { etat.jeux = v || {}; maj(); });
    db.on("resultats", function (v) { etat.resultats = v || {}; maj(); });
    db.on("surveillance", function (v) { etat.surv = v || {}; maj(); });
    db.on("partie", function (v) {
      etat.partie = v || {};
      var lid = etat.partie.lid || null;
      if (lid !== lidEcoute) {
        lidEcoute = lid;
        if (stopRep) stopRep(); if (stopRepondu) stopRepondu();
        etat.reponses = {}; etat.repondu = {};
        stopRep = lid ? db.on("reponses/" + lid, function (r) { etat.reponses = r || {}; maj(); }) : null;
        stopRepondu = lid ? db.on("repondu/" + lid, function (r) { etat.repondu = r || {}; maj(); }) : null;
      }
      maj();
    });
    setInterval(maj, 1000);
  }).catch(function (e) { document.body.innerHTML = '<p class="centre ko">Connexion impossible : ' + E(e.message) + '</p>'; });
})();
