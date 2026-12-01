/* =========================================================================
   ÉCRAN ARÈNE (vidéoprojecteur)
   ========================================================================= */
(function () {
  "use strict";
  var db = OLY.db, E = OLY.echap;
  var etat = { config: null, equipes: {}, partie: null, repondu: {}, resultats: {}, jeux: {}, actions: {}, jokers: {} };
  var sceneCle = "", revelationsVues = {}, dernierTic = null, phaseAvant = null, finsVues = {}, qualifsVues = {}, buzzVu = {};
  var htmlEntete = "";
  var modeJeu = null, cleSquelette = "", htmlQ = "", htmlBandeau = "", stopActions = null, cleActions = null;
  var stopReponses = null, lidEcoute = null, dernierHTML = "", qrFait = false;
  var corps = document.getElementById("corps");
  OLY.FX.init();
  document.getElementById("activer-son").onclick = function () {
    if (OLY.son.activer()) { this.classList.add("cache"); OLY.son.jouer("joker"); }
  };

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
    ["libre", "soleil", "biscuits", "billes", "cartes"].forEach(function (id) { var S = etat.jeux[id]; if (S && S.equipes && !(OLY.JEUX[id].compteOption && !(S.config || {}).compte)) detail[id] = OLY.scoreJeu(id, S); });
    var nq = etat.partie.qualifies ? Number(etat.config && etat.config.qualifies) || 6 : 0;
    var moitie = Math.ceil(cl.length / 2);
    var sauvees = (etat.config && etat.config.sauvees) || {};
    function ligne(e, i) {
      var q = i < nq || (nq && sauvees[e.id]);
      var delai = nq ? (q ? (nq - Math.min(i, nq - 1)) * 1.1 + 0.4 : 0) : i * 0.06;
      return '<div class="ligne-classement entree ' + (q ? "qualifie" : (nq ? "non-qualifie" : "")) + '" style="animation-delay:' + delai.toFixed(2) + 's"><span class="rang">' + (i + 1) + '</span>' +
        '<span class="n">' + OLY.num3(e.num) + '</span><span>' + E(e.nom || "Équipe " + e.num) +
        '<small class="detail">' + Object.keys(detail).map(function (id) { return OLY.JEUX[id].nom + " " + (detail[id][e.id] || 0); }).join(" · ") +
        (sauvees[e.id] ? " · 🛡️ sauvée par immunité" : "") + '</small></span><span class="pts">' + e.total + '</span></div>';
    }
    var g = cl.slice(0, moitie).map(function (e, i) { return ligne(e, i); }).join("");
    var d = cl.slice(moitie).map(function (e, i) { return ligne(e, i + moitie); }).join("");
    return '<h2 class="titre-ecran">' + (nq ? "Les " + nq + " équipes qualifiées" + (function () { var ns = cl.filter(function (e, i) { return i >= nq && sauvees[e.id]; }).length; return ns ? " + " + ns + " sauvée" + (ns > 1 ? "s" : "") + " par immunité" : ""; })() : "Classement") + '</h2>' +
      '<div class="classement"><div class="pile">' + g + '</div><div class="pile">' + d + '</div></div>';
  }

  /* Palmarès de fin de matinée */
  function vueRecompenses() {
    var eqs = etat.equipes, st = {};
    Object.keys(eqs).forEach(function (e) { st[e] = { justes: 0, donnees: 0, temps: 0, vols: 0 }; });
    Object.keys(etat.resultats || {}).forEach(function (lid) {
      var r = etat.resultats[lid] || {};
      Object.keys(r.equipes || {}).forEach(function (e) {
        var x = r.equipes[e], s = st[e]; if (!s) return;
        if (!x.sansReponse) s.donnees++;
        if (x.correct) { s.justes++; s.temps += x.tempsMs || 0; }
        if (x.attaque && x.attaque.issue === "reussie") s.vols++;
      });
    });
    var nomE = function (e) { var q = eqs[e] || {}; return '<b>' + OLY.num3(q.num || 0) + '</b> ' + E(q.nom || ""); };
    var meilleur = function (f, filtre) { var l = Object.keys(st).filter(filtre || function () { return true; }); l.sort(function (a, b) { return f(b) - f(a); }); return l[0]; };
    var prix = [];
    var rapide = meilleur(function (e) { return -st[e].temps / st[e].justes; }, function (e) { return st[e].justes >= 3; });
    if (rapide) prix.push(["⚡", "Les plus rapides", rapide, OLY.formatTemps(st[rapide].temps / st[rapide].justes) + " en moyenne"]);
    var precis = meilleur(function (e) { return st[e].justes / st[e].donnees; }, function (e) { return st[e].donnees >= 5; });
    if (precis) prix.push(["🎯", "Les plus précis", precis, Math.round(100 * st[precis].justes / st[precis].donnees) + " % de bonnes réponses"]);
    var savants = meilleur(function (e) { return st[e].justes; });
    if (savants && st[savants].justes) prix.push(["🧠", "Les plus savants", savants, st[savants].justes + " bonnes réponses"]);
    var voleur = meilleur(function (e) { return st[e].vols; });
    if (voleur && st[voleur].vols) prix.push(["🗡️", "Les voleurs", voleur, st[voleur].vols + " vols réussis"]);
    var Sb = etat.jeux.sablier;
    if (Sb && Sb.equipes) { var se = Object.keys(Sb.equipes).sort(function (a, b) { return (Sb.equipes[b].serieMax || 0) - (Sb.equipes[a].serieMax || 0); })[0];
      if (se && Sb.equipes[se].serieMax) prix.push(["🔥", "La plus belle série", se, Sb.equipes[se].serieMax + " bonnes réponses d'affilée"]); }
    var So = etat.jeux.soleil;
    if (So && So.equipes) { var pr = Object.keys(So.equipes).filter(function (e) { return So.equipes[e].arrive === 1; })[0]; if (pr) prix.push(["🏁", "Premiers sur la ligne", pr, "1, 2, 3 Soleil"]); }
    return '<h2 class="titre-ecran">Palmarès</h2><div class="recompenses">' + prix.map(function (x, i) {
      return '<div class="recompense entree" style="animation-delay:' + (i * 0.9 + 0.3) + 's"><div class="rc-ico">' + x[0] + '</div><div class="rc-titre">' + x[1] + '</div><div class="rc-eq">' + nomE(x[2]) + '</div><div class="rc-det">' + x[3] + '</div></div>';
    }).join("") + '</div>';
  }

  function vuePause(p) {
    var fin = new Date(Date.now() + (p.debut + p.dureeMs - OLY.db.now()));
    var h = '<div class="pause-ecran"><div class="pause-titre">PAUSE</div><div class="pause-raison">' + E(p.raison || "") + '</div>' +
      '<div class="pause-chrono" id="chrono-pause">—</div><div class="pause-reprise">Reprise prévue à ' + ("0" + fin.getHours()).slice(-2) + "h" + ("0" + fin.getMinutes()).slice(-2) + '</div></div>';
    if (p.classement) {
      var cl = OLY.classement(etat.equipes, etat.resultats, etat.jeux).slice(0, 6);
      h += '<div class="pause-classement">' + cl.map(function (e, i) {
        return '<span><b>' + (i + 1) + '.</b> ' + OLY.num3(e.num) + ' ' + E(e.nom || "") + ' · ' + e.total + '</span>';
      }).join("") + '</div>';
    }
    return h;
  }
  function vueMessage() {
    var p = etat.partie;
    return '<p class="grand-message">' + E(p.message || "") + (p.sousMessage ? '<small>' + E(p.sousMessage) + '</small>' : "") + '</p>';
  }

  function rendre() {
    try { reagir(); reagirRevelation(); reagirDivers(); } catch (e) { console.warn(e); }
    var c = OLY.reglages(etat.config);
    var he = OLY.htmlEntete(etat.config);
    if (he !== htmlEntete) { htmlEntete = he; document.getElementById("entete").innerHTML = he; }
    var p = etat.partie || { phase: "lobby" }, html;
    document.body.classList.toggle("en-presentation", p.phase === "presentation");
    if (p.phase !== "presentation") { diapoLocale = null; document.body.classList.remove("ecran-noir"); }
    if (p.jeu && OLY.JEUX[p.jeu] && etat.jeux[p.jeu]) { rendreJeu(p); return; }
    if (modeJeu) { modeJeu = null; dernierHTML = ""; }
    if (p.phase === "question" || p.phase === "cloture") html = vueQuestion(false);
    else if (p.phase === "revelation") html = vueQuestion(true);
    else if (p.phase === "classement") html = vueClassement();
    else if (p.phase === "message") html = vueMessage();
    else if (p.phase === "pause") html = vuePause(p);
    else if (p.phase === "recompenses") html = vueRecompenses();
    else if (p.phase === "presentation") html = vuePresentation(p);
    else html = vueLobby();
    if (html !== dernierHTML) {
      dernierHTML = html; corps.innerHTML = html; qrFait = false;
      changerScene(p.phase + (p.phase === "classement" ? (p.qualifies ? "q" : "") : "") + (p.phase === "presentation" ? (p.type || "") + (p.jeuP || "") + indexDiapo(p) : ""));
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
      var n = OLY.score100(id, S), bf = OLY.bonusFin(id, S), nbF = Object.keys(bf).filter(function (e) { return bf[e] > 0; }).length;
      h += '<div class="podium-jeu">' + OLY.classementJeu(id, S).slice(0, 3).map(function (eid, i) {
        return '<div class="pj pj' + (i + 1) + '"><div class="pj-rang">' + (i + 1) + '</div><div>' + nomE(eid) + '</div><div class="pj-score">' + J.score(S.equipes[eid], S) + ' · ' + n[eid] + '/100' +
          (bf[eid] ? ' <span class="pj-bonus">+' + bf[eid] + ' bonus</span>' : '') + '</div></div>';
      }).join("") + '</div>';
      if (nbF) h += '<div class="jq-centre bonus-fin">🏁 Bonus de fin de jeu (+' + (Number(OLY.cfgJeu(id, S).bonusFin) || 0) + ') pour ' + nbF + ' équipe' + (nbF > 1 ? "s" : "") + ' : ' + OLY.FIN_JEU[id] + '</div>';
    } else if (id === "corde") {
      var q = J.classement(S).filter(function (e) { return S.equipes[e].statut === "qualifie"; });
      h += '<div class="jq-centre">Qualifiées pour la finale : ' + q.map(nomE).join(" · ") + '</div>';
    } else if (id === "sablier" || id === "face") {
      h += '<div class="podium-jeu">' + J.classement(S).filter(function (e) { var t = S.equipes[e].statut; return t === "qualifie" || t === "champion"; }).map(function (eid, i) {
        var st = S.equipes[eid];
        return '<div class="pj pj' + (i + 1) + '"><div class="pj-rang">' + (st.statut === "champion" ? "🏆" : i + 1) + '</div><div>' + nomE(eid) + '</div>' +
          (id === "sablier" ? '<div class="pj-score">' + (st.points || 0) + ' pts</div>' : '<div class="pj-score">' + (st.statut === "champion" ? "champion" : "qualifiée") + '</div>') + '</div>';
      }).join("") + '</div>';
    } else if (id === "pont") {
      h += S.gagnant ? '<div class="champions">🏆 CHAMPIONS 🏆<div>' + nomE(S.gagnant) + '</div></div>' : '<div class="jq-centre">Finale terminée</div>';
    }
    return h;
  }

  function rendreJeu(p) {
    var id = p.jeu, S = etat.jeux[id], J = OLY.JEUX[id], VUE = OLY.VUES_ARENE[id];
    if (modeJeu !== id || !document.getElementById("jeu-arene")) { changerScene("jeu-" + id);
      corps.innerHTML = '<div id="jeu-arene" class="jeu-arene" data-jeu="' + id + '"><div class="jeu-bandeau" id="j-bandeau"></div>' +
        '<div id="zone-q" class="zone-q"></div><div id="zone-jeu" class="zone-jeu"></div></div>';
      modeJeu = id; cleSquelette = ""; htmlQ = ""; htmlBandeau = ""; dernierHTML = "";
    }
    var feu = J.perso ? "" : p.phase === "question" ? '<span class="feu vert">FEU VERT</span>' :
              (p.phase === "cloture" || p.phase === "revelation" || (p.phase === "action" && !(p.action && p.action.type === "joker"))) ? '<span class="feu rouge">FEU ROUGE</span>' : "";
    if (id === "soleil" && !(p.action && p.action.type === "joker")) feu = '<span class="feu-tour ' + (p.phase === "question" ? "vert" : (p.phase === "cloture" || p.phase === "revelation" || p.phase === "action") ? "rouge" : "orange") + '"><i></i><i></i><i></i></span>' + feu;
    var b = '<span class="jb-titre">' + (J.num ? 'Jeu ' + J.num + ' · ' : '') + E(J.nom) + '</span>' +
      (p.numero ? '<span>Question ' + p.numero + (p.total ? " / " + p.total : "") + '</span>' : "<span></span>") + feu + '<span id="jb-temps"></span>';
    if (b !== htmlBandeau) { htmlBandeau = b; document.getElementById("j-bandeau").innerHTML = b; }

    var nb = Object.keys(S.equipes || {}).length, zq = "";
    var perso = VUE.zoneQ && p.phase !== "depart" && p.phase !== "fin" && p.phase !== "compte" && !(p.action && p.action.type === "joker") ? VUE.zoneQ(p, S, { equipes: etat.equipes }) : null;
    if (p.phase === "action" && p.action && p.action.type === "joker") zq = vueJoker(p);
    else if (p.phase === "compte") zq = '<div class="jq-depart"><h2>' + (J.num ? 'Jeu ' + J.num + ' · ' : '') + E(J.nom) + '</h2><p>' + VUE.regle + '</p></div>';
    else if (perso != null) zq = perso;
    else if (p.phase === "depart") zq = '<div class="jq-depart"><h2>' + (J.num ? 'Jeu ' + J.num + ' · ' : '') + E(J.nom) + '</h2><p>' + VUE.regle + '</p><div class="pret">Prêts ?</div></div>';
    else if (p.phase === "action" && p.action) {
      var n = Object.keys(etat.actions || {}).length;
      zq = p.action.type === "forme"
        ? '<div class="jq-depart"><h2>Choisissez votre biscuit !</h2><p>Sur votre téléphone : cercle, triangle, étoile ou parapluie.</p>'
        : p.action.type === "cible"
        ? '<div class="jq-depart"><h2>Choisissez votre cible !</h2><p>Prochaine question : <b>' + E(p.action.module || "Finance") + '</b> · niveau ' + E(p.action.niveau) + '</p>'
        : '<div class="jq-depart"><h2>Misez vos billes !</h2><p>Prochaine question : <b>' + E(p.action.module || "Finance") + '</b> · niveau ' + E(p.action.niveau) + '</p>';
      zq += '<div class="gros-chrono-arene" id="chrono-action"></div><p>' + n + ' / ' + nb + ' équipes ont ' + (p.action.type === "mise" ? "misé" : "choisi") + '</p></div>';
    }
    else if (p.phase === "question" || p.phase === "cloture") {
      zq = id === "biscuits" ? '<div class="jq-centre">Question ' + p.numero + ' — répondez sur votre téléphone</div>' : zoneQuestion(p, S, J, false);
      zq += barreChrono();
    }
    else if (p.phase === "revelation") zq = id === "biscuits" ? '<div class="jq-centre">Révélation…</div>' : zoneQuestion(p, S, J, true);
    else if (p.phase === "fin") zq = zoneFin(id, S, J) + (p.joker ? '<div class="joker-bandeau">' + E(p.joker.texte || "") + '</div>' : "");
    if (zq !== htmlQ) { htmlQ = zq; document.getElementById("zone-q").innerHTML = zq; tic(); }

    var ctx = { equipes: etat.equipes, partie: p, repondu: etat.repondu || {}, actions: etat.actions || {},
                res: (p.phase === "revelation" && p.lid) ? ((etat.resultats[p.lid] || {}).equipes || {}) : {} };
    var cle = VUE.cle(S, ctx);
    var zj = document.getElementById("zone-jeu");
    if (cle !== cleSquelette) { cleSquelette = cle; zj.innerHTML = VUE.squelette(S, ctx); }
    VUE.maj(S, ctx, zj);
    var ef = p.phase === "question" ? (p.effets || {}) : {};
    Array.prototype.forEach.call(zj.querySelectorAll("[data-e]"), function (t) {
      var e = t.getAttribute("data-e");
      t.classList.toggle("fx-gele", !!(ef.gel && ef.gel[e]));
      t.classList.toggle("fx-brouille", !!(ef.brouillard && ef.brouillard[e]));
    });
  }


  /* ======================================================= Scènes, sons, réactions */
  /* ------------------------------------------------------ Présentations */
  var diapoLocale = null;
  function diaposArene(p) { return OLY.diaposEnCours(p, etat.pres, etat.config); }
  function indexDiapo(p) {
    var n = diaposArene(p).length, i = diapoLocale != null ? diapoLocale : Number(p.diapo) || 0;
    return Math.max(0, Math.min(n - 1, i));
  }
  function vuePresentation(p) {
    var l = diaposArene(p), i = indexDiapo(p), d = l[i];
    document.body.classList.toggle("ecran-noir", !!p.noir);
    if (!d) return '<p class="grand-message">Présentation vide</p>';
    var Z = OLY.zonesEntete(etat.config), logos = ["gauche", "centre", "droite"].map(function (k) { return Z[k].image; }).filter(Boolean);
    var eqs = OLY.listeEquipes(etat.equipes);
    var ctx = { logos: logos, jeu: p.type === "regles" ? p.jeuP : null, url: urlEquipe(), nbEquipes: eqs.length, connectees: eqs.filter(OLY.enLigne).length };
    var pied = (p.type === "regles" ? "Règles — " + ((OLY.JEUX[p.jeuP] || {}).nom || "") : (OLY.reglages(etat.config).titre || "Présentation"));
    return '<div class="diapo-cadre">' + OLY.htmlDiapo(d, ctx) + '</div>' +
      '<div class="diapo-pied"><span>' + E(pied) + '</span><span class="diapo-points">' + l.map(function (x, k) { return '<i class="' + (k === i ? "on" : "") + '"></i>'; }).join("") + '</span><span>' + (i + 1) + ' / ' + l.length + '</span></div>';
  }
  /* Télécommande / clavier : suivant, précédent, écran noir */
  document.addEventListener("keydown", function (ev) {
    var p = etat.partie || {};
    if (p.phase !== "presentation") return;
    var k = ev.key, suiv = ["ArrowRight", "ArrowDown", "PageDown", " ", "Enter", "n", "N"], prec = ["ArrowLeft", "ArrowUp", "PageUp", "Backspace", "p", "P"];
    var n = diaposArene(p).length, i = indexDiapo(p), maj = null;
    if (suiv.indexOf(k) >= 0) maj = { diapo: Math.min(n - 1, i + 1), noir: false };
    else if (prec.indexOf(k) >= 0) maj = { diapo: Math.max(0, i - 1), noir: false };
    else if (k === "Home") maj = { diapo: 0, noir: false };
    else if (k === "End") maj = { diapo: n - 1, noir: false };
    else if (k === "b" || k === "B" || k === "." || k === ",") maj = { noir: !p.noir };
    if (!maj) return;
    ev.preventDefault();
    if (maj.diapo != null) diapoLocale = maj.diapo;
    if (maj.noir != null) document.body.classList.toggle("ecran-noir", maj.noir);
    rendre();
    db.update("partie", maj).then(function () { diapoLocale = null; }).catch(function () { /* arène sans droits : navigation locale */ });
  });

  function changerScene(cle) {
    if (cle === sceneCle) return;
    sceneCle = cle;
    corps.classList.remove("scene-entree"); void corps.offsetWidth; corps.classList.add("scene-entree");
    OLY.son.jouer("whoosh");
  }

  function vueJoker(p) {
    var j = p.action.joker || {}, J = OLY.JOKERS[j.type] || {}, e = etat.equipes[j.eid] || {};
    var ecoule = OLY.db.now() - (p.action.debut || 0), revele = ecoule > 4200;
    var cartes = Object.keys(OLY.JOKERS).map(function (t) { return '<div class="jk-carte"><span>' + OLY.JOKERS[t].icone + '</span>' + E(OLY.JOKERS[t].nom) + '</div>'; }).join("");
    var h = '<div class="joker-scene"><div class="jk-titre">🃏 JOKER pour <b>' + OLY.num3(e.num || 0) + ' ' + E(e.nom || "") + '</b></div>';
    if (!revele) h += '<div class="jk-roue"><div class="jk-defile">' + cartes + cartes + cartes + '</div></div>';
    else {
      h += '<div class="jk-revele ' + (J.famille || "") + '"><div class="jk-ico">' + (J.icone || "🃏") + '</div><div class="jk-nom">' + E(J.nom || "") + '</div><div class="jk-desc">' + E(J.desc || "") + '</div></div>';
      if (J.cible && J.mode === "immediat") h += '<div class="jk-attente">' + OLY.num3(e.num || 0) + ' choisit sa cible sur son téléphone… <span id="chrono-action"></span></div>';
    }
    return h + '</div>';
  }

  /* Réactions aux changements d'état : sons, flashs, éclats, fil d'actualité */
  function nomCourt(eid) { var e = etat.equipes[eid] || {}; return OLY.num3(e.num || 0) + " " + (e.nom || ""); }
  function reagir() {
    var p = etat.partie || {}, ph = p.phase, cle = ph + "|" + (p.lid || "") + "|" + (p.action ? p.action.cle : "");
    if (cle === phaseAvant) return;
    var ancien = phaseAvant; phaseAvant = cle;
    OLY.son.attenuer(ph === "question" || ph === "action" && p.action && p.action.type === "buzz");
    if (ph === "cloture" && ancien && ancien.indexOf("question|") === 0) {
      OLY.son.jouer("gong");
      if (p.jeu === "soleil") OLY.FX.flash("rgba(120,190,255,.35)", 700);
    }
    if (ph === "action" && p.action && p.action.type === "joker") { OLY.son.jouer("joker"); var t0 = Date.now(), roue = setInterval(function () { OLY.son.jouer("roue"); if (Date.now() - t0 > 4000) { clearInterval(roue); OLY.son.jouer("victoire"); OLY.FX.confettis(80); rendre(); } }, 140); }
    if (ph === "fin" && p.jeu && !finsVues[p.jeu + (p.debutFin || "")]) {
      finsVues[p.jeu + (p.debutFin || "")] = 1;
      OLY.son.jouer("victoire"); setTimeout(function () { OLY.FX.confettis(p.jeu === OLY.jeuFinal(etat.config) ? 400 : 160); }, 300);
    }
    if (ph === "face_fin") { OLY.son.jouer("victoire"); OLY.FX.confettis(120); }
    if (ph === "classement" && p.qualifies) {
      var nq = Number(etat.config && etat.config.qualifies) || 6;
      setTimeout(function () { OLY.son.jouer("victoire"); OLY.FX.confettis(220); }, (nq * 1.1 + 0.8) * 1000);
    }
    if (ph === "recompenses") setTimeout(function () { OLY.FX.confettis(200); }, 600);
    if (p.evenement) OLY.FX.fil(p.evenement);
  }

  function reagirRevelation() {
    var p = etat.partie || {};
    if (p.phase !== "revelation" || !p.jeu) return;
    var cle = p.lid || p.reveleA;
    if (!cle || revelationsVues[cle]) return;
    var res = p.lid ? ((etat.resultats[p.lid] || {}).equipes) : null;
    if (p.lid && !res && p.jeu !== "face") return;   /* résultats pas encore arrivés */
    revelationsVues[cle] = 1;
    res = res || {};
    var id = p.jeu, S = etat.jeux[id] || {}, msgs = [], justes = Object.keys(res).filter(function (e) { return res[e].correct; });
    OLY.son.jouer(justes.length || p.gagnantQ ? "juste" : "faux");
    var rapide = justes.sort(function (a, b) { return res[a].tempsMs - res[b].tempsMs; })[0];
    if (rapide && id !== "face") msgs.push("⚡ " + nomCourt(rapide) + " : la plus rapide (" + OLY.formatTemps(res[rapide].tempsMs) + ")");
    var zone = document.getElementById("zone-jeu");
    var tuile = function (eid) { return zone && zone.querySelector('[data-e="' + eid + '"]'); };
    Object.keys(res).forEach(function (eid) {
      var r = res[eid];
      if (r.arrive) msgs.push("🏁 " + nomCourt(eid) + " franchit la ligne en " + r.arrive + (r.arrive === 1 ? "re" : "e") + " position !");
      if (r.casse) { msgs.push("💥 Le biscuit de " + nomCourt(eid) + " se casse !"); OLY.son.jouer("casse"); OLY.FX.eclats(tuile(eid), ["#c8913c", "#8a5a1a", "#e2b36a"], 50); OLY.FX.flash(); }
      else if (r.fissure && id === "biscuits") OLY.son.jouer("craque");
      if (r.tombe) { msgs.push("🪟 " + nomCourt(eid) + " tombe du pont !"); OLY.son.jouer("verre"); OLY.FX.eclats(tuile(eid), ["#bfe3ff", "#7fc4ff", "#ffffff"], 70); OLY.FX.flash(); }
      if (r.attaque && r.attaque.issue === "reussie") { msgs.push("🗡️ " + nomCourt(eid) + " vole des points à " + nomCourt(r.attaque.cible) + " !"); OLY.son.jouer("epee"); }
      if (r.attaque && r.attaque.issue === "ratee") msgs.push("🛡️ " + nomCourt(r.attaque.cible) + " repousse l'attaque de " + nomCourt(eid) + " !");
      if (id === "billes" && r.points <= -3) OLY.FX.eclats(tuile(eid), ["#7fb3ff", "#2a5fb0"], 25);
      if (id === "billes" && r.points >= 5) msgs.push("🔵 " + nomCourt(eid) + " rafle " + r.points + " billes !");
      if (r.neutre) msgs.push("⏭️ " + nomCourt(eid) + " utilise un joker Passe");
    });
    if (id === "soleil" && justes.length) OLY.son.jouer("pas");
    if (id === "corde") {
      OLY.son.jouer("corde");
      Object.keys(S.duels || {}).forEach(function (k) {
        var d = S.duels[k]; if (d.vainqueur && !revelationsVues["duel" + k + d.vainqueur]) { revelationsVues["duel" + k + d.vainqueur] = 1;
          msgs.push("🪢 " + nomCourt(d.vainqueur) + " remporte son duel !"); OLY.son.jouer("elimination"); OLY.FX.flash("rgba(233,185,73,.35)"); }
      });
    }
    if (id === "face") msgs.push(p.gagnantQ ? "🔔 Point pour " + nomCourt(p.gagnantQ) : "Personne ne marque sur cette question");
    msgs.slice(0, 5).forEach(OLY.FX.fil);
  }

  /* Sablier : bonus de série ; Face-à-face : buzz */
  function reagirDivers() {
    var p = etat.partie || {};
    if (p.jeu === "face" && p.phase === "action" && p.action && p.action.type === "buzz") {
      var a = etat.actions || {}, k = Object.keys(a);
      if (k.length && !buzzVu[p.action.cle]) { buzzVu[p.action.cle] = 1; OLY.son.jouer("buzz"); OLY.FX.flash("rgba(255,255,255,.35)", 300); }
    }
    if (p.jeu === "sablier" && p.phase === "question" && p.sablier && p.sablier.dernier && !revelationsVues["sab" + p.lid]) {
      revelationsVues["sab" + p.lid] = 1;
      var d = p.sablier.dernier;
      OLY.son.jouer(d.res === "juste" ? "juste" : d.res === "faux" ? "faux" : "whoosh");
      if (d.bonus) OLY.FX.fil("🔥 Série ! Bonus pour " + nomCourt(p.sablier.eid));
    }
  }

  /* Chrono : mis à jour 5 fois par seconde sans tout redessiner */
  function tic() {
    var p = etat.partie, el = document.getElementById("chrono"), barre = document.getElementById("barre");
    var dc = document.getElementById("dp-connectees");
    if (dc) dc.textContent = OLY.listeEquipes(etat.equipes).filter(OLY.enLigne).length;
    var ca = document.getElementById("chrono-action"), tj = document.getElementById("jb-temps");
    if (ca && p && p.action && p.action.debut) ca.textContent = Math.max(0, Math.ceil((p.action.debut + p.action.dureeMs - OLY.db.now()) / 1000));
    if (tj && p && p.jeu && etat.jeux[p.jeu]) {
      var S = etat.jeux[p.jeu], c = OLY.cfgJeu(p.jeu, S);
      tj.textContent = OLY.JEUX[p.jeu].phase === 1 && S.debut && S.etat === "en_cours" ? "⏱ " + OLY.formatMinutes(Math.max(0, S.debut + c.tempsMaxMin * 60000 - OLY.db.now())) : "";
    }
    var cp = document.getElementById("chrono-pause");
    if (cp && p && p.phase === "pause" && p.debut) { var rp = p.debut + p.dureeMs - OLY.db.now(); cp.textContent = rp > 0 ? OLY.formatMinutes(rp) : "Reprise imminente"; cp.className = "pause-chrono" + (rp <= 60000 ? " bientot" : ""); }
    var sc = document.getElementById("sab-chrono");
    if (sc && p && p.sablier && p.sablier.fin) {
      var rs = Math.max(0, p.sablier.fin - OLY.db.now()); sc.textContent = OLY.formatMinutes(rs); sc.className = "sab-sablier" + (rs < 15000 ? " urgent" : "");
      var tot = (OLY.cfgJeu("sablier", etat.jeux.sablier).dureeMembre || 120) * 1000, fr = Math.max(0, Math.min(1, rs / tot));
      var sh = document.getElementById("sb-sable-haut"), sbb = document.getElementById("sb-sable-bas");
      if (sh) { sh.setAttribute("y", 50 - 46 * fr); sh.setAttribute("height", 46 * fr); }
      if (sbb) { sbb.setAttribute("y", 96 - 46 * (1 - fr)); sbb.setAttribute("height", 46 * (1 - fr)); }
    }
    var be = document.getElementById("buzz-etat");
    if (be && p && p.action && p.action.type === "buzz" && p.action.debut) {
      var lu = p.action.debut + (p.action.lectureMs || 0) - OLY.db.now();
      be.textContent = lu > 0 ? "Lisez la question… " + Math.ceil(lu / 1000) : "BUZZEZ ! " + Math.max(0, Math.ceil((p.action.debut + p.action.dureeMs - OLY.db.now()) / 1000)) + " s";
      be.className = "buzz-etat" + (lu > 0 ? "" : " actif");
    }
    if (p && p.phase === "compte" && p.debut) {
      var ec = OLY.db.now() - p.debut, n = ec < 600 ? null : ec < 1500 ? 3 : ec < 2400 ? 2 : ec < 3300 ? 1 : ec < 4000 ? 0 : null;
      OLY.FX.compte(n);
    } else OLY.FX.compte(null);
    var urgent = false;
    if (p && p.phase === "question" && p.dureeMs) {
      var rq = (p.sablier && p.sablier.fin ? p.sablier.fin - OLY.db.now() : OLY.restantMs(p));
      if (rq > 0 && rq <= 5000) {
        urgent = true;
        var sec = Math.ceil(rq / 1000);
        if (sec !== dernierTic) { dernierTic = sec; OLY.son.jouer(sec % 2 ? "tic" : "tac"); }
      }
    }
    document.body.classList.toggle("urgence", urgent);
    var cr = document.getElementById("chrono-rep");
    if (cr && p && p.phase === "question") cr.textContent = Math.ceil(OLY.restantMs(p) / 1000) + " s";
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
    db.on("config", function (v) { etat.config = v; OLY.son.regler((v && v.son) || {}); rendre(); });
    db.on("jokers", function (v) { etat.jokers = v || {}; });
    db.on("presentations", function (v) { etat.pres = v || {}; rendre(); });
    var annoncesVues = null;
    db.on("annonces", function (v) {
      v = v || {};
      var cles = Object.keys(v).sort(function (a, b) { return (v[a].at || 0) - (v[b].at || 0); });
      if (annoncesVues === null) { annoncesVues = {}; cles.forEach(function (k) { annoncesVues[k] = 1; }); return; }
      cles.forEach(function (k) {
        if (annoncesVues[k]) return;
        annoncesVues[k] = 1;
        OLY.FX.fil(v[k].texte);
        OLY.son.jouer(/❄️/.test(v[k].texte) ? "gel" : "joker");
      });
    });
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
