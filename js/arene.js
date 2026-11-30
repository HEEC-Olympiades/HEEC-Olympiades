/* =========================================================================
   ÉCRAN ARÈNE (vidéoprojecteur)
   ========================================================================= */
(function () {
  "use strict";
  var db = OLY.db, E = OLY.echap;
  var etat = { config: null, equipes: {}, partie: null, repondu: {}, resultats: {}, jeux: {}, actions: {} };
  var modeJeu = null, cleSquelette = "", htmlQ = "", htmlBandeau = "", stopActions = null, cleActions = null;
  var stopReponses = null, lidEcoute = null, dernierHTML = "", qrFait = false;
  var corps = document.getElementById("corps");

  function urlEquipe() {
    return location.href.split("#")[0].split("?")[0].replace(/arene\.html$/i, "equipe.html")
      .replace(/\/$/, "/equipe.html");
  }

  /* ---------------------------------------------------------- Rendus */
  function tuileJoueur(eq, classe, extra) {
    return '<div class="joueur ' + (classe || "") + '">' +
      '<div class="num">' + OLY.num3(eq.num) + '</div>' +
      '<div class="nom">' + E(eq.nom || "Équipe " + eq.num) + '</div>' +
      (extra != null ? '<div class="temps">' + extra + '</div>' : "") + '</div>';
  }

  function vueLobby() {
    var eqs = OLY.listeEquipes(etat.equipes);
    var n = eqs.filter(OLY.enLigne).length;
    return '<div class="lobby"><div>' +
      '<h2>Salle des joueurs</h2>' +
      '<div class="consigne">Scannez le QR code avec <b>un seul téléphone par équipe</b>, puis saisissez votre code d\'équipe. ' +
      '<b>' + n + ' / ' + eqs.length + '</b> équipes connectées.</div>' +
      '<div class="grille-joueurs">' + eqs.map(function (e) { return tuileJoueur(e, OLY.enLigne(e) ? "connecte" : ""); }).join("") + '</div>' +
      '</div><div class="lobby-qr"><div id="qr"></div><div class="url">' + E(urlEquipe()) + '</div></div></div>';
  }

  function vueQuestion(revele) {
    var p = etat.partie, q = p.question;
    if (!q) return '<p class="grand-message">Question introuvable</p>';
    var rep = etat.repondu || {}, res = (etat.resultats[p.lid] || {}).equipes || {};
    var eqs = OLY.listeEquipes(etat.equipes);
    var compte = {};
    Object.keys(res).forEach(function (eid) { compte[res[eid].choix] = (compte[res[eid].choix] || 0) + 1; });
    var nbRep = Object.keys(rep).length;

    var h = '<div class="q-meta"><span class="module">' + E(q.module || "Finance") + '</span>' +
      '<span>Niveau ' + E(q.niveau) + '</span><span>Question ' + E(p.numero || "") + '</span></div>';
    h += '<div class="q-texte">' + E(q.texte) + '</div>';
    h += '<div class="q-options">' + Object.keys(q.options).map(function (L) {
      var cl = revele ? (L === p.reponse ? "bonne" : "mauvaise") : "";
      return '<div class="q-option ' + cl + '" data-l="' + L + '"><span class="lettre">' + L + '</span><span>' + E(q.options[L]) + '</span>' +
        (revele ? '<span class="compte">' + (compte[L] || 0) + '</span>' : "") + '</div>';
    }).join("") + '</div>';

    if (!revele) {
      h += '<div class="chrono"><div class="chrono-barre"><div id="barre"></div></div><div class="chrono-valeur" id="chrono">—</div></div>';
      h += '<div class="compteur-reponses">' + nbRep + ' / ' + eqs.length + ' équipes ont répondu</div>';
      h += '<div class="grille-joueurs">' + eqs.map(function (e) { return tuileJoueur(e, rep[e.id] ? "a-repondu" : (OLY.enLigne(e) ? "connecte" : "")); }).join("") + '</div>';
    } else {
      var podium = eqs.filter(function (e) { return res[e.id] && res[e.id].correct; })
        .sort(function (a, b) { return res[a.id].rang - res[b.id].rang; }).slice(0, 3);
      if (p.explication) h += '<div class="explication">' + E(p.explication) + '</div>';
      if (podium.length) {
        h += '<div class="podium-vitesse">' + podium.map(function (e, i) {
          return '<div class="p"><b>' + (i + 1) + '</b> · ' + OLY.num3(e.num) + ' ' + E(e.nom || "") + ' — ' + OLY.formatTemps(res[e.id].tempsMs) + '</div>';
        }).join("") + '</div>';
      }
      h += '<div class="grille-joueurs">' + eqs.map(function (e) {
        var r = res[e.id];
        if (!r) return tuileJoueur(e, "faux", "pas de réponse");
        return tuileJoueur(e, r.correct ? "juste" : "faux", (r.correct ? "+" + r.points + " · " : "") + OLY.formatTemps(r.tempsMs));
      }).join("") + '</div>';
    }
    return h;
  }

  function vueClassement() {
    var cl = OLY.classement(etat.equipes, etat.resultats, etat.jeux);
    var detail = {};
    ["soleil", "biscuits", "billes"].forEach(function (id) { var S = etat.jeux[id]; if (S && S.equipes) detail[id] = OLY.score100(id, S); });
    var nq = etat.partie.qualifies ? Number(etat.config && etat.config.qualifies) || 6 : 0;
    var moitie = Math.ceil(cl.length / 2);
    function ligne(e, i) {
      return '<div class="ligne-classement ' + (i < nq ? "qualifie" : "") + '"><span class="rang">' + (i + 1) + '</span>' +
        '<span class="n">' + OLY.num3(e.num) + '</span><span>' + E(e.nom || "Équipe " + e.num) +
        '<small class="detail">' + Object.keys(detail).map(function (id) { return OLY.JEUX[id].nom + " " + (detail[id][e.id] || 0); }).join(" · ") + '</small></span><span class="pts">' + e.total + '</span></div>';
    }
    var g = cl.slice(0, moitie).map(function (e, i) { return ligne(e, i); }).join("");
    var d = cl.slice(moitie).map(function (e, i) { return ligne(e, i + moitie); }).join("");
    return '<h2 class="titre-ecran">' + (nq ? "Les " + nq + " équipes qualifiées" : "Classement") + '</h2>' +
      '<div class="classement"><div class="pile">' + g + '</div><div class="pile">' + d + '</div></div>';
  }

  function vueMessage() {
    var p = etat.partie;
    return '<p class="grand-message">' + E(p.message || "") + (p.sousMessage ? '<small>' + E(p.sousMessage) + '</small>' : "") + '</p>';
  }

  function rendre() {
    var c = OLY.reglages(etat.config);
    document.getElementById("titre").textContent = c.titre;
    document.getElementById("sous-titre").textContent = c.sousTitre || "";
    var p = etat.partie || { phase: "lobby" }, html;
    if (p.jeu && OLY.JEUX[p.jeu] && etat.jeux[p.jeu]) { rendreJeu(p); return; }
    if (modeJeu) { modeJeu = null; dernierHTML = ""; }
    if (p.phase === "question" || p.phase === "cloture") html = vueQuestion(false);
    else if (p.phase === "revelation") html = vueQuestion(true);
    else if (p.phase === "classement") html = vueClassement();
    else if (p.phase === "message") html = vueMessage();
    else html = vueLobby();
    if (html !== dernierHTML) {
      dernierHTML = html; corps.innerHTML = html; qrFait = false;
      tic();
    }
    if (document.getElementById("qr") && !qrFait) {
      qrFait = true;
      if (window.QRCode) { new QRCode(document.getElementById("qr"), { text: urlEquipe(), width: 512, height: 512, correctLevel: QRCode.CorrectLevel.M }); }
      else document.getElementById("qr").innerHTML = "<p>QR code indisponible (pas d'accès Internet) — utilisez l'adresse ci-dessous.</p>";
    }
  }


  /* ======================================================= Vue des jeux */
  function zoneQuestion(p, S, J, revele) {
    var q = p.question || {}, res = (etat.resultats[p.lid] || {}).equipes || {}, compte = {};
    Object.keys(res).forEach(function (eid) { if (res[eid].choix) compte[res[eid].choix] = (compte[res[eid].choix] || 0) + 1; });
    var h = '<div class="jq-texte">' + E(q.texte || "") + '</div><div class="q-options compact">' +
      Object.keys(q.options || {}).map(function (L) {
        var cl = revele ? (L === p.reponse ? "bonne" : "mauvaise") : "";
        return '<div class="q-option ' + cl + '" data-l="' + L + '"><span class="lettre">' + L + '</span><span>' + E(q.options[L]) + '</span>' +
          (revele ? '<span class="compte">' + (compte[L] || 0) + '</span>' : "") + '</div>';
      }).join("") + '</div>';
    if (revele && p.explication) h += '<div class="explication compact">' + E(p.explication) + '</div>';
    return h;
  }
  function barreChrono() {
    return '<div class="chrono"><div class="chrono-barre"><div id="barre"></div></div><div class="chrono-valeur" id="chrono">—</div></div>';
  }
  function zoneFin(id, S, J) {
    var ctxE = etat.equipes, h = '<h2 class="jq-titre">Résultat — ' + E(J.nom) + '</h2>';
    function nomE(eid) { var e = ctxE[eid] || {}; return '<b>' + OLY.num3(e.num || 0) + '</b> ' + E(e.nom || ""); }
    if (J.aScore) {
      var n = OLY.score100(id, S);
      h += '<div class="podium-jeu">' + J.classement(S).slice(0, 3).map(function (eid, i) {
        return '<div class="pj pj' + (i + 1) + '"><div class="pj-rang">' + (i + 1) + '</div><div>' + nomE(eid) + '</div><div class="pj-score">' + J.score(S.equipes[eid], S) + ' · ' + n[eid] + '/100</div></div>';
      }).join("") + '</div>';
    } else if (id === "corde") {
      var q = J.classement(S).filter(function (e) { return S.equipes[e].statut === "qualifie"; });
      h += '<div class="jq-centre">Qualifiées pour la finale : ' + q.map(nomE).join(" · ") + '</div>';
    } else if (id === "pont") {
      h += S.gagnant ? '<div class="champions">🏆 CHAMPIONS 🏆<div>' + nomE(S.gagnant) + '</div></div>' : '<div class="jq-centre">Finale terminée</div>';
    }
    return h;
  }

  function rendreJeu(p) {
    var id = p.jeu, S = etat.jeux[id], J = OLY.JEUX[id], VUE = OLY.VUES_ARENE[id];
    if (modeJeu !== id || !document.getElementById("jeu-arene")) {
      corps.innerHTML = '<div id="jeu-arene" class="jeu-arene" data-jeu="' + id + '"><div class="jeu-bandeau" id="j-bandeau"></div>' +
        '<div id="zone-q" class="zone-q"></div><div id="zone-jeu" class="zone-jeu"></div></div>';
      modeJeu = id; cleSquelette = ""; htmlQ = ""; htmlBandeau = ""; dernierHTML = "";
    }
    var feu = p.phase === "question" ? '<span class="feu vert">FEU VERT</span>' :
              (p.phase === "cloture" || p.phase === "revelation" || p.phase === "action") ? '<span class="feu rouge">FEU ROUGE</span>' : "";
    var b = '<span class="jb-titre">Jeu ' + J.num + ' · ' + E(J.nom) + '</span>' +
      (p.numero ? '<span>Question ' + p.numero + (p.total ? " / " + p.total : "") + '</span>' : "<span></span>") + feu + '<span id="jb-temps"></span>';
    if (b !== htmlBandeau) { htmlBandeau = b; document.getElementById("j-bandeau").innerHTML = b; }

    var nb = Object.keys(S.equipes || {}).length, zq = "";
    if (p.phase === "depart") zq = '<div class="jq-depart"><h2>Jeu ' + J.num + ' · ' + E(J.nom) + '</h2><p>' + VUE.regle + '</p><div class="pret">Prêts ?</div></div>';
    else if (p.phase === "action" && p.action) {
      var n = Object.keys(etat.actions || {}).length;
      zq = p.action.type === "forme"
        ? '<div class="jq-depart"><h2>Choisissez votre biscuit !</h2><p>Sur votre téléphone : cercle, triangle, étoile ou parapluie.</p>'
        : '<div class="jq-depart"><h2>Misez vos billes !</h2><p>Prochaine question : <b>' + E(p.action.module || "Finance") + '</b> · niveau ' + E(p.action.niveau) + '</p>';
      zq += '<div class="gros-chrono-arene" id="chrono-action"></div><p>' + n + ' / ' + nb + ' équipes ont ' + (p.action.type === "forme" ? "choisi" : "misé") + '</p></div>';
    }
    else if (p.phase === "question" || p.phase === "cloture") {
      zq = id === "biscuits" ? '<div class="jq-centre">Question ' + p.numero + ' — répondez sur votre téléphone</div>' : zoneQuestion(p, S, J, false);
      zq += barreChrono();
    }
    else if (p.phase === "revelation") zq = id === "biscuits" ? '<div class="jq-centre">Révélation…</div>' : zoneQuestion(p, S, J, true);
    else if (p.phase === "fin") zq = zoneFin(id, S, J);
    if (zq !== htmlQ) { htmlQ = zq; document.getElementById("zone-q").innerHTML = zq; tic(); }

    var ctx = { equipes: etat.equipes, partie: p, repondu: etat.repondu || {}, actions: etat.actions || {},
                res: (p.phase === "revelation" && p.lid) ? ((etat.resultats[p.lid] || {}).equipes || {}) : {} };
    var cle = VUE.cle(S, ctx);
    var zj = document.getElementById("zone-jeu");
    if (cle !== cleSquelette) { cleSquelette = cle; zj.innerHTML = VUE.squelette(S, ctx); }
    VUE.maj(S, ctx, zj);
  }

  /* Chrono : mis à jour 5 fois par seconde sans tout redessiner */
  function tic() {
    var p = etat.partie, el = document.getElementById("chrono"), barre = document.getElementById("barre");
    var ca = document.getElementById("chrono-action"), tj = document.getElementById("jb-temps");
    if (ca && p && p.action && p.action.debut) ca.textContent = Math.max(0, Math.ceil((p.action.debut + p.action.dureeMs - OLY.db.now()) / 1000));
    if (tj && p && p.jeu && etat.jeux[p.jeu]) {
      var S = etat.jeux[p.jeu], c = OLY.cfgJeu(p.jeu, S);
      tj.textContent = OLY.JEUX[p.jeu].phase === 1 && S.debut && S.etat === "en_cours" ? "⏱ " + OLY.formatMinutes(Math.max(0, S.debut + c.tempsMaxMin * 60000 - OLY.db.now())) : "";
    }
    if (!p || !el) return;
    var r = p.phase === "cloture" ? 0 : OLY.restantMs(p);
    el.textContent = r > 0 ? Math.ceil(r / 1000) : "0";
    if (barre) {
      barre.style.width = (p.dureeMs ? (100 * r / p.dureeMs) : 0) + "%";
      barre.className = r < 5000 ? "urgent" : "";
    }
  }
  setInterval(tic, 200);
  setInterval(function () { if (!etat.partie || etat.partie.phase === "lobby" || etat.partie.phase === "question") rendre(); }, 2000);

  /* -------------------------------------------------------- Écoutes */
  db.ready().then(function () {
    db.on("config", function (v) { etat.config = v; rendre(); });
    db.on("equipes", function (v) { etat.equipes = v || {}; rendre(); });
    db.on("resultats", function (v) { etat.resultats = v || {}; rendre(); });
    db.on("jeux", function (v) { etat.jeux = v || {}; rendre(); });
    db.on("partie", function (v) {
      etat.partie = v;
      var lid = v && v.lid;
      if (lid !== lidEcoute) {
        if (stopReponses) stopReponses();
        etat.repondu = {}; lidEcoute = lid;
        stopReponses = lid ? db.on("repondu/" + lid, function (r) { etat.repondu = r || {}; rendre(); }) : null;
      }
      var ca = v && v.phase === "action" && v.action ? v.action.cle : null;
      if (ca !== cleActions) {
        if (stopActions) stopActions();
        etat.actions = {}; cleActions = ca;
        stopActions = ca ? db.on("actions/" + ca, function (a) { etat.actions = a || {}; rendre(); }) : null;
      }
      rendre();
    });
  }).catch(function (e) { corps.innerHTML = '<p class="grand-message">Connexion impossible<small>' + E(e.message) + '</small></p>'; });
})();
