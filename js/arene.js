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
    var a = OLY.affEq(eq);
    return '<div class="joueur ' + (classe || "") + '">' +
      '<div class="t-nom">' + E(OLY.titreEq(eq)) + '</div>' + (a ? '<div class="t-aff">' + E(a) + '</div>' : "") +
      (extra != null ? '<div class="temps">' + extra + '</div>' : "") + '</div>';
  }

  /* Tuile de la salle des joueurs : numéro, puis les étudiants saisis à la connexion */
  function tuileLobby(e) {
    var mb = OLY.membres(e), co = OLY.enLigne(e), a = OLY.affEq(e);
    return '<div class="joueur ' + (co ? "connecte" : "") + '"><div class="t-nom">' + E(OLY.titreEq(e)) + '</div>' +
      (a ? '<div class="t-aff">' + E(a) + '</div>' : "") +
      '<div class="t-mb">' + (mb.length ? E(mb.map(function (n) { return String(n).split(" ")[0]; }).join(" · ")) : (co ? "connectée" : "en attente")) + '</div></div>';
  }
  function vueLobby() {
    if (OLY.CLASSE && OLY.classeLobby) { var hc = OLY.classeLobby(urlEquipe(), tuileLobby, etat.equipes); if (hc) return hc; }
    var p = etat.partie || {}, eqs = OLY.listeEquipes(etat.equipes);
    if (p.phase2) {
      var Tq = ((etat.config || {}).tournoi || {}).qualifiees;
      Tq = Tq ? (Array.isArray(Tq) ? Tq : Object.values(Tq)) : [];
      if (Tq.length) eqs = eqs.filter(function (e) { return Tq.indexOf(e.id) >= 0; });
    }
    var n = eqs.filter(OLY.enLigne).length;
    return '<div class="lobby"><div>' +
      '<h2>' + (p.phase2 ? "Phase 2 — reconnectez-vous" : "Salle des joueurs") + '</h2>' +
      '<div class="consigne">Scannez le QR code avec <b>un seul téléphone par équipe</b>, puis saisissez votre code d\'équipe. ' +
      '<b>' + n + ' / ' + eqs.length + '</b> équipes connectées.</div>' +
      grilleParEcole(eqs) +
      '</div><div class="lobby-qr"><div id="qr"></div><div class="url">' + E(urlEquipe()) + '</div></div></div>';
  }
  /* Tuiles regroupées par école (avec logo) quand les équipes ont une école */
  function grilleParEcole(eqs) {
    var parE = {}, ordre = [];
    eqs.forEach(function (e) { var k = e.ecole || ""; if (!parE[k]) { parE[k] = []; ordre.push(k); } parE[k].push(e); });
    if (ordre.length < 2) return '<div class="grille-joueurs">' + eqs.map(function (e) { return tuileLobby(e); }).join("") + '</div>';
    return '<div class="lobby-ecoles">' + ordre.map(function (k) {
      var l = parE[k];
      return '<div class="le-ligne"><div class="le-ecole"><span>' + E(k) + '</span></div>' +
        '<div class="grille-joueurs">' + l.map(function (e) { return tuileLobby(e); }).join("") + '</div></div>';
    }).join("") + '</div>';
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
          return '<div class="p"><b>' + (i + 1) + '</b> · ' + OLY.etiquetteEq(e) + ' — ' + OLY.formatTemps(res[e.id].tempsMs) + '</div>';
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
      return '<div class="ligne-classement v2 entree ' + (q ? "qualifie" : (nq ? "non-qualifie" : "")) + '" style="animation-delay:' + delai.toFixed(2) + 's"><span class="rang">' + (i + 1) + '</span>' +
        '<span class="lc-eq"><b>' + E(OLY.titreEq(e)) + '</b>' +
        '<small class="detail">' + (OLY.affEq(e) ? '<span class="et-aff">' + E(OLY.affEq(e)) + '</span>' + (Object.keys(detail).length ? " · " : "") : "") + Object.keys(detail).map(function (id) { return OLY.JEUX[id].nom + " " + (detail[id][e.id] || 0); }).join(" · ") +
        (sauvees[e.id] ? " · 🛡️ sauvée par immunité" : "") + '</small></span><span class="pts">' + e.total + '</span></div>';
    }
    var g = cl.slice(0, moitie).map(function (e, i) { return ligne(e, i); }).join("");
    var d = cl.slice(moitie).map(function (e, i) { return ligne(e, i + moitie); }).join("");
    return '<h2 class="titre-ecran">' + (etat.partie.titre && !nq ? E(etat.partie.titre) : nq ? "Les " + nq + " équipes qualifiées" + (function () { var ns = cl.filter(function (e, i) { return i >= nq && sauvees[e.id]; }).length; return ns ? " + " + ns + " sauvée" + (ns > 1 ? "s" : "") + " par immunité" : ""; })() : "Classement") + '</h2>' +
      '<div class="classement' + (cl.length > 16 ? " dense" : "") + '"><div class="pile">' + g + '</div><div class="pile">' + d + '</div></div>';
  }

  /* Palmarès de fin de matinée */
  /* ---------- Podium des 3 vainqueurs de la finale : équipe, école, étudiants ---------- */
  var podiumVu = {};
  function vuePodium() {
    var S = etat.jeux.face || {}, eqS = S.equipes || {}, rang = { champion: 1, deuxieme: 2, troisieme: 3 };
    var ids = Object.keys(eqS).filter(function (e) { return rang[eqS[e].statut] && etat.equipes[e]; })
      .sort(function (a, b) { return rang[eqS[a].statut] - rang[eqS[b].statut]; });
    if (!ids.length) return '<h2 class="titre-ecran">🏆 Podium</h2><p class="grand-message">Le podium s\'affichera à la fin de la finale.</p>';
    var ecs = OLY.ecolesConfig(etat.config);
    function ecole(e) {
      var m = String(e.sigle || "").match(/^[A-Za-z]+/), pre = m ? m[0].toUpperCase() : "";
      var c = ecs.filter(function (x) { return (pre && x.prefixe === pre) || (e.ecole && x.nom === e.ecole); })[0];
      return { nom: c ? c.nom : (e.ecole || pre), logo: c ? c.logo : OLY.logoPrefixe(pre) };
    }
    var titres = ["", "Champions", "2<sup>e</sup> place", "3<sup>e</sup> place"];
    function place(eid, r) {
      if (!eid) return '<div class="pd-place r' + r + ' pd-vide"></div>';
      var e = etat.equipes[eid] || {}, ec = ecole(e), mb = OLY.membres(e);
      return '<div class="pd-place r' + r + '"><div class="pd-carte">' +
        (ec.logo ? '<img class="pd-logo" src="' + E(ec.logo) + '" alt="">' : "") +
        '<div class="pd-nom">' + OLY.etiquetteEq(e) + '</div>' +
        (ec.nom ? '<div class="pd-ecole">' + E(ec.nom) + '</div>' : "") +
        (mb.length ? '<ul class="pd-membres">' + mb.map(function (n) { return '<li>' + E(n) + '</li>'; }).join("") + '</ul>' : "") +
        '</div><div class="pd-socle"><span>' + r + '</span><small>' + titres[r] + '</small></div></div>';
    }
    return '<div class="podium-final"><h2 class="pd-titre">🏆 Le podium des Olympiades de la Finance</h2>' +
      '<div class="pd-scene">' + place(ids[1], 2) + place(ids[0], 1) + place(ids[2], 3) + '</div></div>';
  }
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
    var nomE = function (e) { var q = eqs[e] || {}; return OLY.etiquetteEq(q); };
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
        return '<span><b>' + (i + 1) + '.</b> ' + OLY.etiquetteEq(e) + ' · ' + e.total + '</span>';
      }).join("") + '</div>';
    }
    return h;
  }
  function vueMessage() {
    var p = etat.partie;
    if (p.style === "chance") return '<div class="msg-chance"><div class="mc-ico">🔁</div><div class="mc-titre">Seconde chance</div><p>' + E(p.message || "") + '</p></div>';
    return '<p class="grand-message">' + E(p.message || "") + (p.sousMessage ? '<small>' + E(p.sousMessage) + '</small>' : "") + '</p>';
  }

  /* ---------- Salle des dalles : extinction des équipes éliminées ---------- */
  var dallesVues = {};
  function vueElimination(p) {
    var ordre = p.ordre || [], T = OLY.totaux(etat.equipes, etat.resultats, etat.jeux), n = Number(p.restantes) || 0;
    /* dalles rangées par école, comme dans la salle des joueurs (et non dans l'ordre du classement) */
    var dansOrdre = {}; ordre.forEach(function (e) { dansOrdre[e] = 1; });
    var eqs = OLY.listeEquipes(etat.equipes).filter(function (e) { return dansOrdre[e.id]; }), parE = {}, ecs = [];
    eqs.forEach(function (e) { var k = e.ecole || OLY.ecoleEquipe(e) || ""; if (!parE[k]) { parE[k] = []; ecs.push(k); } parE[k].push(e.id); });
    var maxL = Math.max.apply(null, ecs.map(function (k) { return parE[k].length; }).concat([1])), i0 = 0;
    var dalle = function (e) {
      var q = etat.equipes[e] || {}, i = i0++;
      return '<div class="dalle allumee" data-e="' + e + '" style="animation-delay:' + (i * 0.05).toFixed(2) + 's">' +
        '<span class="dl-num">' + E(OLY.titreEq(q)) + '</span>' + (OLY.affEq(q) ? '<span class="dl-aff">' + E(OLY.affEq(q)) + '</span>' : "") + '<span class="dl-pts">' + (T[e] || 0) + ' pts</span>' +
        ((p.sauvees || {})[e] ? '<span class="dl-sauve">🛡️ immunité</span>' : "") + '</div>';
    };
    return '<h2 class="titre-ecran" id="elim-titre">' + (p.etape === "extinction" ? "Élimination…" : "Fin de la phase 1 : " + ordre.length + " équipes, " + n + " places pour la phase 2") + '</h2>' +
      '<div class="dalles-ecoles">' + ecs.map(function (k) {
        return '<div class="de-ligne"><div class="de-ecole">' + E(k) + '</div><div class="dalles" style="grid-template-columns:repeat(' + Math.min(8, maxL) + ',minmax(0,1fr))">' + parE[k].map(dalle).join("") + '</div></div>';
      }).join("") + '</div>';
  }
  function ticElimination(p) {
    var st = OLY.etatElimination(p, OLY.db.now());
    Array.prototype.forEach.call(document.querySelectorAll(".dalle"), function (d) {
      var e = d.getAttribute("data-e"), off = !!st.eteintes[e];
      if (off && !d.classList.contains("eteinte")) {
        d.classList.add("eteinte"); d.classList.remove("allumee");
        if (!dallesVues[p.debut + e]) { dallesVues[p.debut + e] = 1; OLY.son.jouer("extinction"); var eq = etat.equipes[e] || {}; OLY.FX.fil("⬛ " + OLY.titreEq(eq) + (OLY.affEq(eq) ? " (" + OLY.affEq(eq) + ")" : "") + " est éliminée"); }
      }
      if (st.fini && !off) d.classList.add("qualifiee");
    });
    var t = document.getElementById("elim-titre");
    if (t && st.fini && !dallesVues["fin" + p.debut]) {
      dallesVues["fin" + p.debut] = 1;
      t.textContent = "Les " + (p.ordre.length - st.aEteindre.length) + " équipes qualifiées pour la phase 2";
      OLY.son.jouer("victoire"); OLY.FX.confettis(220);
    }
  }

  /* ---------- Tableau du tournoi ---------- */
  function vueTournoi() {
    var T = (etat.config || {}).tournoi || {}, tab = OLY.tableauComplet(T), enc = OLY.tourEnCours(T), fin = OLY.finalistes(T);
    var Sf = etat.jeux.face || {}, champion = Sf.champion || null;
    var nomB = function (e, cls, ph) { var q = etat.equipes[e] || {}; return e ? '<div class="tb-eq ' + (cls || "") + '">' + OLY.etiquetteEq(q) + '</div>' : '<div class="tb-eq vide">' + (ph || "?") + '</div>'; };
    if (!tab.length) return '<h2 class="titre-ecran">🏆 Tableau du tournoi</h2><p class="grand-message">Le tirage des face-à-face va commencer…</p>';
    var cols = tab.map(function (t, i) {
      var courant = enc ? enc.index === i : false, n = t.matchs.length;
      return '<div class="tb-col' + (courant ? " courant" : "") + (t.virtuel ? " avenir" : "") + (n > 4 ? " serre" : "") + '"><div class="tb-tour">' + E(OLY.nomTour(n * 2)) +
        (t.jeu && OLY.JEUX[t.jeu] ? '<small>' + E(OLY.JEUX[t.jeu].nom) + '</small>' : "") + (courant && !t.virtuel ? '<em>en cours</em>' : "") + '</div><div class="tb-matchs">' +
        t.matchs.map(function (m, k) {
          var ca = m.v ? (m.v === m.a ? "gagne" : "perd") : "", cb = m.v ? (m.v === m.b ? "gagne" : "perd") : "";
          var ph = i ? "vainq. " + (2 * k + 1) : "?", ph2 = i ? "vainq. " + (2 * k + 2) : "?";
          return '<div class="tb-match' + (m.v ? " fini" : "") + '" style="animation-delay:' + (i * 0.35 + k * 0.08).toFixed(2) + 's"><span class="tb-mn">' + (k + 1) + '</span>' + nomB(m.a, ca, ph) + nomB(m.b, cb, ph2) + '</div>';
        }).join("") + '</div></div>';
    });
    var der = tab[tab.length - 1], vainq = OLY.gagnantsTour(der);
    var cf = function (e) { return champion ? (e === champion ? "champion" : "perd") : (e ? "gagne" : ""); };
    var colRep = '<div class="tb-col tb-rep-col' + (enc ? "" : (!T.repeche ? " courant" : "")) + '"><div class="tb-tour">Repêchage<small>' + E((OLY.JEUX.pont || {}).nom || "") + '</small></div><div class="tb-matchs"><div class="tb-match rep">' +
      '<div class="tb-rep">les perdants des demi-finales et des tours précédents</div>' + nomB(T.repeche || "", T.repeche ? "gagne" : "", "repêchée") + '</div></div></div>';
    var colFin = '<div class="tb-col tb-finale' + (fin.length === 3 && !champion ? " courant" : "") + '"><div class="tb-tour">Finale à 3<small>' + E((OLY.JEUX.face || {}).nom || "") + '</small></div><div class="tb-matchs"><div class="tb-match finale">' +
      [0, 1].map(function (k) { return nomB(vainq[k] || "", cf(vainq[k]), "finaliste " + (k + 1)); }).join("") + nomB(T.repeche || "", cf(T.repeche), "repêchée") +
      '</div>' + (champion ? '<div class="tb-champion">🏆 ' + nomB(champion, "champion") + '</div>' : "") + '</div></div>';
    return '<h2 class="titre-ecran">🏆 Tableau du tournoi</h2><div class="tableau-tournoi n' + tab.length + '">' + cols.join("") + colRep + colFin + '</div>' +
      (fin.length === 3 && !champion ? '<div class="tb-finalistes">Les 3 finalistes sont connus !</div>' : "");
  }

  function vueAffiche(p) {
    var a = (etat.affiches || {})[p.quelle];
    if (!a || !a.data) return '<div class="vue-affiche vide"><p class="grand-message">Affiche non disponible</p></div>';
    return '<div class="vue-affiche"><div class="va-fond" style="background-image:url(' + a.data + ')"></div><img src="' + a.data + '" alt=""></div>';
  }

  OLY.rafraichirArene = function () { try { rendre(); } catch (e) {} };
  function rendre() {
    try { reagir(); reagirRevelation(); reagirDivers(); } catch (e) { console.warn(e); }
    var c = OLY.reglages(etat.config);
    var he = OLY.htmlEntete(etat.config);
    if (he !== htmlEntete) { htmlEntete = he; document.getElementById("entete").innerHTML = he; }
    var p = etat.partie || { phase: "lobby" }, html;
    document.body.classList.toggle("en-presentation", p.phase === "presentation");
    document.body.classList.toggle("en-affiche", p.phase === "affiche");
    if (p.phase !== "presentation") { diapoLocale = null; document.body.classList.remove("ecran-noir"); }
    if (p.jeu && OLY.JEUX[p.jeu] && etat.jeux[p.jeu]) { rendreJeu(p); return; }
    if (modeJeu) { modeJeu = null; dernierHTML = ""; }
    if (p.phase === "question" || p.phase === "cloture") html = vueQuestion(false);
    else if (p.phase === "revelation") html = vueQuestion(true);
    else if (p.phase === "classement") html = vueClassement();
    else if (p.phase === "message") html = vueMessage();
    else if (p.phase === "pause") html = vuePause(p);
    else if (p.phase === "recompenses") html = vueRecompenses();
    else if (p.phase === "podium") html = vuePodium();
    else if (p.phase === "presentation") html = vuePresentation(p);
    else if (p.phase === "elimination") html = vueElimination(p);
    else if (p.phase === "tournoi") html = vueTournoi();
    else if (p.phase === "affiche") html = vueAffiche(p);
    else html = vueLobby();
    if (html !== dernierHTML) {
      dernierHTML = html; corps.innerHTML = html; qrFait = false; ajusterDiapo();
      changerScene(p.phase + (p.phase === "classement" ? (p.qualifies ? "q" : "") : "") + (p.phase === "presentation" ? (p.type || "") + (p.jeuP || "") + indexDiapo(p) : ""));
      tic();
    }
    if (p.phase === "podium" && !podiumVu[p.debut]) {
      podiumVu[p.debut] = 1;
      setTimeout(function () { try { OLY.FX.confettis(260); } catch (e) {} }, 2400);
    }
    if (document.getElementById("qr") && !qrFait) {
      qrFait = true;
      if (window.qrcode) { var qg = qrcode(0, "M"); qg.addData(urlEquipe()); qg.make(); document.getElementById("qr").innerHTML = qg.createSvgTag({ cellSize: 8, margin: 2, scalable: true }); }
      else document.getElementById("qr").innerHTML = "<p>QR code indisponible (pas d'accès Internet) — utilisez l'adresse ci-dessous.</p>";
    }
  }


  /* ======================================================= Vue des jeux */
  function zoneQuestion(p, S, J, revele) {
    var q = p.question || {}, res = (etat.resultats[p.lid] || {}).equipes || {}, compte = {};
    if (p.indiv) {   /* Mode Classe : chacun sa question */
      var nb = Object.keys(S.qi || {}).filter(function (e) { return (S.qi[e] || {}).lid === p.lid; }).length;
      if (!revele) {
        var faits = Object.keys(etat.repondu || {}).length;
        return '<div class="jq-texte jq-indiv">📱 Question ' + (p.numero || "") + (p.total ? " / " + p.total : "") + ' — chacun répond à <b>sa</b> question, sur <b>son</b> téléphone</div>' +
          '<div class="jq-indiv-info">' + nb + ' questions différentes en jeu · <b>' + faits + '</b> / ' + nb + ' ont répondu</div>';
      }
      var ok = Object.keys(res).filter(function (e) { return res[e].correct; }).length;
      return '<div class="jq-texte jq-indiv">' + (ok ? "✅ <b>" + ok + "</b> bonne" + (ok > 1 ? "s" : "") + " réponse" + (ok > 1 ? "s" : "") + " sur " + nb : "😶 Aucune bonne réponse sur " + nb) + '</div>' +
        '<div class="jq-indiv-info">Chacun voit sa correction sur son téléphone.</div>';
    }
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
  /* Fin de la finale : podium des 3 finalistes, puis l'équipe championne seule avec ses étudiants */
  function finFinale(S, J) {
    var cf = J.classement(S), ch = S.champion || cf[0], e = etat.equipes[ch] || {};
    var place = function (eid, r) {
      var q = etat.equipes[eid] || {}; if (!eid) return "";
      return '<div class="ff-place r' + r + '"><div class="ff-nom">' + OLY.etiquetteEq(q) + '</div><div class="ff-socle"><span>' + r + '</span><small>' + (S.equipes[eid].points || 0) + ' pts</small></div></div>';
    };
    var mb = OLY.membres(e);
    return '<div class="fin-finale"><div class="ff-podium">' + place(cf[1], 2) + place(cf[0], 1) + place(cf[2], 3) + '</div>' +
      '<div class="ff-champion"><div class="ff-coupe">🏆</div><div class="ff-sur">Vainqueurs des Olympiades de la Finance</div>' +
      '<div class="ff-equipe">' + OLY.etiquetteEq(e) + '</div>' +
      (mb.length ? '<ul class="ff-membres">' + mb.map(function (n, i) { return '<li style="animation-delay:' + (11 + i * 0.5) + 's">' + E(n) + '</li>'; }).join("") + '</ul>' : "") + '</div></div>';
  }
  function zoneFin(id, S, J) {
    var ctxE = etat.equipes, h = '<h2 class="jq-titre">Résultat — ' + E(J.nom) + '</h2>';
    function nomE(eid) { var e = ctxE[eid] || {}; return OLY.etiquetteEq(e); }
    if (J.aScore) {
      var n = OLY.score100(id, S), bf = OLY.bonusFin(id, S), nbF = Object.keys(bf).filter(function (e) { return bf[e] > 0; }).length;
      h += '<div class="podium-jeu">' + OLY.classementJeu(id, S).slice(0, 3).map(function (eid, i) {
        return '<div class="pj pj' + (i + 1) + '"><div class="pj-rang">' + (i + 1) + '</div><div>' + nomE(eid) + '</div><div class="pj-score">' + (n[eid] || 0) + ' pts' +
          (bf[eid] ? ' <span class="pj-bonus">+' + bf[eid] + ' bonus</span>' : '') + '</div></div>';
      }).join("") + '</div>';
      if (nbF) h += '<div class="jq-centre bonus-fin">🏁 Bonus de fin selon l\'ordre (' + E((Array.isArray(OLY.cfgJeu(id, S).bonusFin) ? OLY.cfgJeu(id, S).bonusFin : String(OLY.cfgJeu(id, S).bonusFin || "").split(/[,; ]+/)).join(", ")) + ') pour les ' + nbF + ' premières équipes : ' + OLY.FIN_JEU[id] + '</div>';
    } else if (J.duels) {
      var q = J.classement(S).filter(function (e) { return S.equipes[e].statut === "qualifie"; });
      h += '<div class="jq-centre">Qualifiées pour le tour suivant : ' + q.map(nomE).join(" · ") + '</div>';
    } else if (id === "face") {
      return finFinale(S, J);
    } else if (id === "sablier") {
      h += '<div class="podium-jeu">' + J.classement(S).filter(function (e) { var t = S.equipes[e].statut; return t === "qualifie" || t === "champion"; }).map(function (eid, i) {
        var st = S.equipes[eid];
        return '<div class="pj pj' + (i + 1) + '"><div class="pj-rang">' + (st.statut === "champion" ? "🏆" : i + 1) + '</div><div>' + nomE(eid) + '</div>' +
          (id === "sablier" ? '<div class="pj-score">' + (st.points || 0) + ' pts</div>' : '<div class="pj-score">' + (st.statut === "champion" ? "champion" : "qualifiée") + '</div>') + '</div>';
      }).join("") + '</div>';
    } else if (id === "pont") {
      h += S.gagnant ? '<div class="champions">🌉 REPÊCHÉE 🌉<div>' + nomE(S.gagnant) + '</div><small>rejoint les finalistes</small></div>' : '<div class="jq-centre">Repêchage terminé</div>';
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
    var ja = document.getElementById("jeu-arene");
    if (ja.getAttribute("data-phase") !== p.phase) ja.setAttribute("data-phase", p.phase || "");
    var tAct = (p.phase === "action" && p.action && p.action.type) || "";
    if (ja.getAttribute("data-action") !== tAct) ja.setAttribute("data-action", tAct);
    var feu = J.perso ? "" : p.phase === "question" ? '<span class="feu vert">FEU VERT</span>' :
              (p.phase === "cloture" || p.phase === "revelation" || (p.phase === "action" && !(p.action && p.action.type === "joker"))) ? '<span class="feu rouge">FEU ROUGE</span>' : "";
    if (id === "soleil" && !(p.action && p.action.type === "joker")) feu = '<span class="feu-tour ' + (p.phase === "question" ? "vert" : (p.phase === "cloture" || p.phase === "revelation" || p.phase === "action") ? "rouge" : "orange") + '"><i></i><i></i><i></i></span>' + feu;
    var b = '<span class="jb-titre">' + (OLY.titreJeu(id) ? E(OLY.titreJeu(id)) + ' · ' : '') + E(J.nom) + '</span>' +
      (p.numero ? '<span>' + (J.libelleQ || "Question") + ' ' + p.numero + (p.total ? " / " + p.total : "") + '</span>' : "<span></span>") + feu +
      (S && S.prolongFin ? '<span class="feu rouge">⚖️ PROLONGATION</span>' : "") + '<span id="jb-temps"></span>';
    if (b !== htmlBandeau) { htmlBandeau = b; document.getElementById("j-bandeau").innerHTML = b; }

    var nb = Object.keys(S.equipes || {}).length, zq = "";
    var perso = VUE.zoneQ && p.phase !== "depart" && p.phase !== "fin" && p.phase !== "compte" && !(p.action && p.action.type === "joker") ? VUE.zoneQ(p, S, { equipes: etat.equipes, actions: etat.actions || {}, repondu: etat.repondu || {} }) : null;
    if (p.phase === "action" && p.action && p.action.type === "joker") zq = vueJoker(p);
    else if (p.phase === "compte") zq = '<div class="jq-depart"><h2>' + (OLY.titreJeu(id) ? E(OLY.titreJeu(id)) + ' · ' : '') + E(J.nom) + '</h2><p>' + VUE.regle + '</p></div>';
    else if (perso != null) zq = perso;
    else if (p.phase === "depart") zq = '<div class="jq-depart"><h2>' + (OLY.titreJeu(id) ? E(OLY.titreJeu(id)) + ' · ' : '') + E(J.nom) + '</h2><p>' + VUE.regle + '</p><div class="pret">Prêts ?</div></div>';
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
                res: ((p.phase === "revelation" || p.phase === "insep_rev") && p.lid) ? ((etat.resultats[p.lid] || {}).equipes || {}) : {} };
    var cle = VUE.cle(S, ctx);
    var zj = document.getElementById("zone-jeu");
    if (cle !== cleSquelette) { cleSquelette = cle; zj.innerHTML = VUE.squelette(S, ctx); }
    VUE.maj(S, ctx, zj);
    /* séries 🔥 : badge sur la tuile de chaque équipe (jeux à questions communes) */
    var serieOn = OLY.JEUX_SERIE && OLY.JEUX_SERIE.indexOf(id) >= 0;
    if (serieOn) Array.prototype.forEach.call(zj.querySelectorAll("[data-e]"), function (t) {
      var e = t.getAttribute("data-e"), sr = Number(((S.equipes || {})[e] || {}).serie) || 0, hote = t.querySelector(":scope > .c-nom") || t, bd = hote.querySelector(":scope > .serie-badge");
      if (sr >= 2) {
        if (!bd) { bd = document.createElement("span"); bd.className = "serie-badge"; if (hote !== t) hote.insertBefore(bd, hote.firstChild); else { if (getComputedStyle(hote).position === "static") hote.style.position = "relative"; hote.appendChild(bd); } }
        var tx = "🔥" + sr; if (bd.textContent !== tx) { bd.textContent = tx; bd.classList.remove("pop"); void bd.offsetWidth; bd.classList.add("pop"); }
        bd.classList.toggle("feu", sr >= 5);
      } else if (bd) bd.remove();
    });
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
  /* Une diapositive trop haute pour l'écran (projecteur basse résolution) est réduite pour tenir entière */
  function ajusterDiapo() {
    var cadre = document.querySelector(".diapo-cadre"), dp = cadre && cadre.firstElementChild;
    if (!dp) return;
    dp.style.zoom = 1;
    var cs = getComputedStyle(cadre), hDispo = cadre.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom),
        wDispo = cadre.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    var z = Math.min(1, hDispo / Math.max(1, dp.scrollHeight), wDispo / Math.max(1, dp.scrollWidth));
    if (z < 1) dp.style.zoom = Math.max(0.45, z * 0.98).toFixed(3);
    Array.prototype.forEach.call(dp.querySelectorAll("img"), function (im) { if (!im.complete) im.addEventListener("load", ajusterDiapo, { once: true }); });
  }
  window.addEventListener("resize", ajusterDiapo);
  function vuePresentation(p) {
    var l = diaposArene(p), i = indexDiapo(p), d = l[i];
    document.body.classList.toggle("ecran-noir", !!p.noir);
    if (!d) return '<p class="grand-message">Présentation vide</p>';
    var Z = OLY.zonesEntete(etat.config), logos = ["gauche", "centre", "droite"].map(function (k) { return Z[k].image; }).filter(Boolean);
    var eqs = OLY.listeEquipes(etat.equipes);
    var ctx = { logos: logos, jeu: p.type === "regles" ? p.jeuP : null, url: urlEquipe(), nbEquipes: eqs.length, connectees: eqs.filter(OLY.enLigne).length, ecoles: OLY.ecolesConfig(etat.config) };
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
    var rg = j.rang ? '<div class="jk-rang">' + (j.rang === 1 ? "🥇 1re" : j.rang === 2 ? "🥈 2e" : "🥉 3e") + ' place du jeu' + (j.sur > 1 ? " · joker " + j.rang + " / " + j.sur : "") + '</div>' : "";
    var h = '<div class="joker-scene">' + rg + '<div class="jk-titre">🃏 ' + (revele ? "Joker obtenu par" : "Tirage du joker pour") + ' ' + OLY.etiquetteEq(e) + '</div>';
    if (!revele) h += '<div class="jk-roue"><div class="jk-defile">' + cartes + cartes + cartes + '</div></div>';
    else {
      var mj = OLY.modeJoker(j.type);
      h += '<div class="jk-revele ' + (J.famille || "") + '"><div class="jk-famille">' + E(mj.famille) + '</div><div class="jk-ico">' + (J.icone || "🃏") + '</div><div class="jk-nom">' + E(J.nom || "") + '</div>' +
        '<div class="jk-desc">' + E(J.desc || "") + '</div><div class="jk-quand">' + E(mj.quand) + '</div></div>';
      if (p.action.resultat) h += '<div class="jk-resultat">' + E(p.action.resultat) + '</div>';
      else if (J.cible && J.mode === "immediat") h += '<div class="jk-attente">' + E(OLY.titreEq(e)) + ' choisit sa cible sur son téléphone…</div>';
    }
    return h + '</div>';
  }

  /* Réactions aux changements d'état : sons, flashs, éclats, fil d'actualité */
  function nomCourt(eid) { var e = etat.equipes[eid] || {}; return OLY.titreEq(e) + (OLY.affEq(e) ? " (" + OLY.affEq(e) + ")" : ""); }
  var feuArtifice = null;
  function reagir() {
    var p = etat.partie || {}, ph = p.phase, cle = ph + "|" + (p.lid || "") + "|" + (p.action ? p.action.cle : "");
    if (cle === phaseAvant) return;
    var ancien = phaseAvant; phaseAvant = cle;
    /* Boucles de jeu : jouées jusqu'à l'obtention des réponses */
    var bcl = null;
    /* musique du jeu pendant le chrono de la question ; coupée à la clôture, relancée à la question suivante */
    var PM = OLY.PHASES_MUSIQUE[p.jeu], Sm = p.jeu && etat.jeux[p.jeu];
    if (PM && PM.indexOf(ph) >= 0 && !(ph === "action" && (!p.action || p.action.type !== "buzz")) &&
        OLY.cfgJeu(p.jeu, Sm || {}).musique !== "aucune") bcl = p.jeu;
    /* fin de la finale : musique de victoire et feu d'artifice continu */
    var finale = p.jeu === "face" && ph === "fin" && (etat.jeux.face || {}).champion;
    /* champion : pas de son (la régie lance sa propre musique) */
    if (finale) bcl = null;
    if (finale && !feuArtifice) {
      OLY.FX.flash("rgba(255,215,100,.55)", 900); OLY.FX.confettis(260);
      feuArtifice = setInterval(function () { OLY.FX.confettis(120); }, 2200);
    } else if (!finale && feuArtifice) { clearInterval(feuArtifice); feuArtifice = null; }
    OLY.son.boucle(bcl, bcl && bcl !== "victoire" ? OLY.cfgJeu(p.jeu, Sm || {}).musique : "auto");
    if (p.jeu === "soleil" && ph === "cloture") OLY.son.jouer("poupee");
    OLY.son.attenuer(ph === "question" || ph === "action" && p.action && p.action.type === "buzz");
    if (ph === "cloture" && ancien && ancien.indexOf("question|") === 0) {
      OLY.son.jouer("gong");
      if (p.jeu === "soleil") OLY.FX.flash("rgba(120,190,255,.35)", 700);
    }
    if (ph === "action" && p.action && p.action.type === "joker") { OLY.son.jouer("joker"); var t0 = Date.now(), roue = setInterval(function () { OLY.son.jouer("roue"); if (Date.now() - t0 > 4000) { clearInterval(roue); OLY.son.jouer("victoire"); OLY.FX.confettis(80); rendre(); } }, 140); }
    if (ph === "fin" && p.jeu && !finsVues[p.jeu + (p.debutFin || "")]) {
      finsVues[p.jeu + (p.debutFin || "")] = 1;
      var jeuChampion = p.jeu === "face" || p.jeu === OLY.jeuFinal(etat.config);
      if (!jeuChampion) OLY.son.jouer("victoire");
      setTimeout(function () { OLY.FX.confettis(jeuChampion ? 400 : 160); }, 300);
    }
    if (ph === "indices_rev") { OLY.son.jouer("gong"); }
    if (ph === "carrousel_bilan") { setTimeout(function () { OLY.son.jouer("extinction"); }, 400); setTimeout(function () { OLY.son.jouer("gong"); OLY.FX.flash("rgba(247,181,18,.25)", 600); }, 2600); }
    if (ph === "carrousel_tour") OLY.son.jouer("whoosh");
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
    if (id === "battle") {
      var tomb = Object.keys(res).filter(function (e) { return res[e].elimine; }).sort(function (a, b) { return res[a].ordreElim - res[b].ordreElim; });
      tomb.forEach(function (e, i) {
        setTimeout(function () { OLY.son.jouer("extinction"); OLY.FX.flash("rgba(255,40,40,.45)", 450); OLY.FX.eclats(tuile(e), ["#7fb3ff", "#ffffff", "#ff4d4d"], 40); }, 300 + i * 450);
      });
      if (tomb.length) msgs.unshift("⬛ Éliminée" + (tomb.length > 1 ? "s" : "") + " : " + tomb.map(function (e) { return OLY.titreEq(etat.equipes[e] || {}); }).join(", "));
      var sv = Object.keys(res).filter(function (e) { return res[e].survivante; })[0];
      if (sv) { msgs.unshift("🏆 " + nomCourt(sv) + " est la dernière équipe debout !"); setTimeout(function () { OLY.son.jouer("victoire"); OLY.FX.confettis(200); }, 800 + tomb.length * 450); }
      if (Object.keys(res).some(function (e) { return res[e].sursisGeneral; })) msgs.unshift("😮 Toutes les équipes restantes se sont trompées : personne n'est éliminé !");
      var nbV = Object.keys(res).filter(function (e) { return !res[e].elimine; }).length; if (nbV > 1) msgs.push("❤️ Encore " + nbV + " équipes en vie");
    }
    if (id === "escalier") {
      Object.keys(res).forEach(function (e) {
        var r = res[e];
        if (r.chute) { msgs.push("💥 " + nomCourt(e) + " chute à la marche " + r.marche + " !"); OLY.son.jouer("casse"); }
        if (r.sommet) {
          msgs.unshift("🏆 " + nomCourt(e) + " atteint le sommet et se qualifie !");
          setTimeout(function () { OLY.son.jouer("victoire"); OLY.FX.confettis(120); }, 300);
          var adv = OLY.JEUX.escalier.adversaire(S, e);
          setTimeout(function () { OLY.son.jouer("extinction"); OLY.FX.flash("rgba(255,40,40,.45)", 600); OLY.FX.eclats(tuile(adv), ["#7fb3ff", "#ffffff"], 40); }, 900);
        }
      });
    }
    if (id === "carrousel") {
      var entres = Object.keys(res).filter(function (e) { return res[e].salle; }).sort(function (a, b) { return res[a].tempsMs - res[b].tempsMs; });
      if (entres.length) { OLY.son.jouer("porte"); msgs = ["🚪 " + (entres.length > 1 ? "Entrent" : "Entre") + " : " + entres.slice(0, 10).map(function (e) { return OLY.titreEq(etat.equipes[e] || {}); }).join(", ") + (entres.length > 10 ? "…" : "")]; }
      var fe = (res[Object.keys(res)[0]] || {}).fermees || [];
      fe.forEach(function (k) { msgs.push("🔒 La salle " + k + " est pleine : elle se ferme !"); });
      if (fe.length) setTimeout(function () { OLY.son.jouer("porte"); }, 500);
    }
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
  var indVus = {}, crVus = {};
  function reagirDivers() {
    var p = etat.partie || {};
    if (p.jeu === "carrousel" && (p.phase === "carrousel_rythme" || p.phase === "carrousel_bilan")) {
      var Sc = etat.jeux.carrousel || {}, Jc = OLY.JEUX.carrousel, mc = Jc.mancheNum(Sc), nouv = [];
      Jc.salles(Sc, mc).forEach(function (l, k) { l.forEach(function (e) { if (!crVus[mc + e + Sc.debut]) { crVus[mc + e + Sc.debut] = 1; nouv.push({ e: e, k: k }); } }); });
      if (nouv.length) { OLY.son.jouer("porte"); OLY.son.jouer("juste"); OLY.FX.flash("rgba(43,209,126,.38)", 500);
        nouv.forEach(function (x) { var sl = document.querySelector('.cr-salle2[data-s="' + x.k + '"]'); if (sl && OLY.FX.eclats) OLY.FX.eclats(sl, ["#2bd17e", "#ffffff", "#e9b949"], 26); });
        nouv.forEach(function (x) { OLY.FX.fil("🚪 " + OLY.titreEq(etat.equipes[x.e] || {}) + " entre dans la salle " + (x.k + 1)); }); }
    }
    if (p.jeu === "indices" && p.phase === "indices") {
      var Ci = (etat.jeux.indices || {}).courant || {}, ni = Object.keys(Ci.indices || {}).length, kv = Ci.lid + "|" + ni, nv = 0, nt = Object.keys(Ci.trouve || {}).length;
      Object.keys(Ci.tentes || {}).forEach(function (e) { nv += Object.keys(Ci.tentes[e] || {}).length; });
      if (Ci.lid && !indVus[kv]) { indVus[kv] = 1; OLY.son.jouer(ni > 1 ? "whoosh" : "depart"); if (ni > 1) OLY.FX.fil("💡 Personne n'a trouvé : indice " + ni + " dévoilé"); }
      if (Ci.lid && (indVus["v" + Ci.lid] || 0) < nv) { indVus["v" + Ci.lid] = nv; OLY.son.jouer("tic"); }
      if (Ci.lid && (indVus["t" + Ci.lid] || 0) < nt) {
        indVus["t" + Ci.lid] = nt; OLY.son.jouer("juste"); OLY.FX.flash("rgba(43,209,126,.3)", 400);
        Object.keys(Ci.trouve || {}).forEach(function (e) { if (!indVus["te" + Ci.lid + e]) { indVus["te" + Ci.lid + e] = 1; var el = document.querySelector('.ie[data-e="' + e + '"]'); if (el && OLY.FX.eclats) OLY.FX.eclats(el, ["#2bd17e", "#ffffff", "#e9b949"], 22); } });
      }
    }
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
  var chantVu = {};
  var ticInsep = 0;
  function tic() {
    var p = etat.partie, el = document.getElementById("chrono"), barre = document.getElementById("barre");
    if (p && p.phase === "elimination") ticElimination(p);
    var pt = document.getElementById("pont-temps");
    if (pt && p && p.jeu === "pont") {
      var Sp = etat.jeux.pont || {}, tm = (Number(OLY.cfgJeu("pont", Sp).tempsMaxMin) || 0) * 60000, rr = Sp.debut ? Math.max(0, Sp.debut + tm - OLY.db.now()) : tm;
      pt.textContent = OLY.formatMinutes ? OLY.formatMinutes(rr) : Math.ceil(rr / 1000) + " s";
    }
    /* 1, 2, 3 Soleil : la poupée chante (dos tourné) au début de chaque question */
    if (p && p.jeu === "soleil" && p.phase === "question" && p.lid && !chantVu[p.lid] && p.debut && OLY.db.now() > p.debut + 600) { chantVu[p.lid] = 1; OLY.son.chant(); }
    var crcd = document.getElementById("cr-cd");
    if (crcd && p && p.phase === "carrousel_tour") {
      var d1 = typeof p.debut === "number" ? p.debut : p.debutLocal, rc = d1 ? Math.max(0, d1 + (p.dureeMs || 8000) - OLY.db.now()) : 0, vc = rc > 0 ? String(Math.ceil(rc / 1000)) : "GO";
      if (crcd.textContent !== vc) { crcd.textContent = vc; crcd.classList.remove("pop"); void crcd.offsetWidth; crcd.classList.add("pop"); if (rc > 0 && rc < 5200) OLY.son.jouer("tic"); if (vc === "GO") OLY.son.jouer("gong"); }
    }
    var crs = document.getElementById("cr-suite");
    if (crs && p && p.phase === "carrousel_bilan") {
      var d2 = typeof p.debut === "number" ? p.debut : p.debutLocal, rs = d2 ? Math.max(0, d2 + (p.dureeMs || 15000) - OLY.db.now()) : 0;
      var ts = (p.manche || 1) < (p.manches || 1) ? (rs < 6000 ? "Manche suivante dans " + Math.ceil(rs / 1000) + "…" : "") : (rs < 6000 ? "Fin du jeu dans " + Math.ceil(rs / 1000) + "…" : "");
      if (crs.textContent !== ts) crs.textContent = ts;
    }
    var fac = document.getElementById("fa-compte");
    if (fac && p && p.phase === "face_annonce") {
      var d0 = typeof p.debut === "number" ? p.debut : p.debutLocal, rf = d0 ? Math.max(0, d0 + 3000 - OLY.db.now()) : 3000, vf = rf > 0 ? String(Math.ceil(rf / 1000)) : "GO";
      if (fac.textContent !== vf) { fac.textContent = vf; fac.classList.remove("pop"); void fac.offsetWidth; fac.classList.add("pop"); if (OLY.son && OLY.son.jouer) OLY.son.jouer(vf === "GO" ? "gong" : "tic"); }
    }
    var ich = document.getElementById("ind-chrono");
    if (ich && p && p.jeu === "indices") {
      var Si = etat.jeux.indices || {}, Li = OLY.dernierIndiceA(Si.courant);
      var rI = typeof Li === "number" ? Math.max(0, Li + (Number(OLY.cfgJeu("indices", Si).dureeIndice) || 60) * 1000 - OLY.db.now()) : 0;
      ich.textContent = Math.ceil(rI / 1000) + " s"; ich.className = rI < 10000 ? "urgent" : "";
    }
    var crc = document.getElementById("cr-chrono");
    if (crc && p && p.jeu === "carrousel") {
      var Sc = etat.jeux.carrousel || {}, Mc = Sc.manche || {}, dm = (Number(OLY.cfgJeu("carrousel", Sc).dureeMancheMin) || 7) * 60000;
      var rc = Mc.fermee ? 0 : Mc.debut ? Math.max(0, Mc.debut + dm - OLY.db.now()) : dm;
      crc.textContent = OLY.formatMinutes(rc);
      crc.parentNode.classList.toggle("urgent", !!Mc.debut && !Mc.fermee && rc < 30000);
    }
    var ic = document.getElementById("ins-chrono");
    if (ic && p && p.phase === "insep_q") {
      var ri = OLY.restantMs(p), ib = document.getElementById("ins-barre");
      ic.textContent = Math.ceil(ri / 1000) + " s"; ic.className = "chrono-valeur" + (ri < 5000 ? " urgent" : "");
      if (ib && p.dureeMs) { ib.style.width = (100 * ri / p.dureeMs).toFixed(1) + "%"; ib.className = ri < 5000 ? "urgent" : ""; }
      if (ri > 0 && ri < 5200 && Math.ceil(ri / 1000) !== ticInsep) { ticInsep = Math.ceil(ri / 1000); OLY.son.jouer("tic"); }
    }
    var dc = document.getElementById("dp-connectees");
    if (dc) dc.textContent = OLY.listeEquipes(etat.equipes).filter(OLY.enLigne).length;
    var ca = document.getElementById("chrono-action"), tj = document.getElementById("jb-temps");
    if (ca && p && p.action && p.action.debut) ca.textContent = Math.max(0, Math.ceil((p.action.debut + p.action.dureeMs - OLY.db.now()) / 1000));
    if (tj && p && p.jeu && etat.jeux[p.jeu]) {
      var S = etat.jeux[p.jeu], c = OLY.cfgJeu(p.jeu, S);
      var Jt = OLY.JEUX[p.jeu], avecT = (Jt.phase === 1 || Jt.limiteTemps || p.jeu === "indices" || p.jeu === "pont") && Number(c.tempsMaxMin) > 0;
      var rT = avecT && S.debut && S.etat === "en_cours" ? Math.max(0, S.debut + c.tempsMaxMin * 60000 - OLY.db.now()) : null;
      tj.textContent = rT != null ? "⏱ " + OLY.formatMinutes(rT) : "";
      tj.className = rT != null && rT < 60000 ? "urgent" : "";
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
    var testVu = null;
    db.on("config", function (v) {
      etat.config = v; var so = (v && v.son) || {}; OLY.son.regler(so);
      var th = (v && v.theme) || "nuit"; if (document.documentElement.getAttribute("data-theme") !== th) document.documentElement.setAttribute("data-theme", th);
      if (testVu !== null && so.test && so.test !== testVu) OLY.son.test();
      testVu = so.test || 0;
      rendre();
    });
    db.on("affiches", function (v) { etat.affiches = v || {}; dernierHTML = ""; rendre(); });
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
