/* =========================================================================
   TÉLÉPHONE D'ÉQUIPE
   ========================================================================= */
(function () {
  "use strict";
  var db = OLY.db, E = OLY.echap, TS = db.TS;
  var app = document.getElementById("app");
  var CLE_LOCALE = "oly_mon_equipe";

  var moi = null;           // { eid, code }
  var etat = { config: null, equipes: {}, partie: null, repondu: {}, resultats: {}, jeux: {}, actions: {} };
  var stopActions = null, cleActions = null, actionEnCours = false, actionErreur = "";
  var selection = null, envoiEnCours = false, erreurEnvoi = "", stopRepondu = null, lidEcoute = null;
  var dernierHTML = "", minuteurVu = null;

  function lireLocal(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function ecrireLocal(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  /* --------------------------------------------- Liaison téléphone/équipe */
  function verifierLiaisonDemo(eid) {
    return Promise.all([db.get("prive/equipes/" + eid + "/code"), db.get("liaisons/" + eid)]).then(function (r) {
      var code = r[0], l = r[1] || {};
      if (!code || l[code] !== db.uid()) throw new Error("non lié");
    });
  }
  function rejoindre(eid, code) {
    var faire = function () { return db.set("liaisons/" + eid + "/" + code, db.uid()); };
    if (db.mode === "demo") {
      return db.get("prive/equipes/" + eid + "/code").then(function (c) {
        if (String(c) !== String(code)) throw new Error("code");
        return faire();
      });
    }
    return faire();
  }
  function battement() {
    if (!moi) return Promise.resolve();
    var ecrire = function () { return db.set("equipes/" + moi.eid + "/vu", TS); };
    var p = db.mode === "demo" ? verifierLiaisonDemo(moi.eid).then(ecrire) : ecrire();
    return p.catch(function () { deconnecter("Ce code d'équipe est maintenant utilisé sur un autre téléphone."); });
  }
  function deconnecter(msg) {
    moi = null; ecrireLocal(CLE_LOCALE, null);
    if (minuteurVu) { clearInterval(minuteurVu); minuteurVu = null; }
    vueConnexion(msg || "");
  }
  function connecte(eid, code) {
    moi = { eid: eid, code: code }; ecrireLocal(CLE_LOCALE, moi);
    battement();
    if (minuteurVu) clearInterval(minuteurVu);
    minuteurVu = setInterval(battement, 5000);
    dernierHTML = ""; rendre();
  }

  /* ----------------------------------------------------- Écran de connexion */
  function vueConnexion(message) {
    dernierHTML = "";
    var eqs = OLY.listeEquipes(etat.equipes);
    var prec = lireLocal("oly_derniere_equipe") || "";
    app.innerHTML =
      '<h1>' + E(OLY.reglages(etat.config).titre) + '</h1>' +
      '<p class="centre">Un seul téléphone par équipe.</p>' +
      (message ? '<p class="centre ko">' + E(message) + '</p>' : "") +
      (eqs.length === 0 ? '<p class="centre">Les équipes ne sont pas encore créées. Patientez…</p>' :
        '<label class="champ" style="margin-top:18px">Votre numéro d\'équipe' +
        '<select id="choix-equipe" style="font-size:20px;padding:12px">' +
        eqs.map(function (e) { return '<option value="' + e.id + '"' + (e.id === prec ? " selected" : "") + '>' + OLY.num3(e.num) + " — " + E(e.nom || "Équipe " + e.num) + '</option>'; }).join("") +
        '</select></label>' +
        '<input id="code" class="saisie-code" inputmode="numeric" autocomplete="off" maxlength="6" placeholder="code">' +
        '<button class="btn-large btn-rose" id="entrer">Entrer dans l\'arène</button>');
    var b = document.getElementById("entrer");
    if (!b) return;
    var go = function () {
      var eid = document.getElementById("choix-equipe").value;
      var code = document.getElementById("code").value.trim();
      if (!code) return;
      b.disabled = true; b.textContent = "Vérification…";
      ecrireLocal("oly_derniere_equipe", eid);
      rejoindre(eid, code).then(function () { connecte(eid, code); })
        .catch(function () { vueConnexion("Code incorrect pour cette équipe. Vérifiez votre carte."); });
    };
    b.onclick = go;
    document.getElementById("code").onkeydown = function (e) { if (e.key === "Enter") go(); };
  }

  /* ------------------------------------------------------------ Réponse */
  function envoyer() {
    var p = etat.partie;
    if (!selection || !p || p.phase !== "question" || envoiEnCours) return;
    envoiEnCours = true; erreurEnvoi = ""; rendre(true);
    var lid = p.lid, eid = moi.eid, maj = {};
    maj["reponses/" + lid + "/" + eid] = { choix: selection, at: TS };
    maj["repondu/" + lid + "/" + eid] = TS;
    var controle = Promise.resolve();
    if (db.mode === "demo") {
      controle = Promise.all([verifierLiaisonDemo(eid), db.get("repondu/" + lid + "/" + eid), db.get("partie")]).then(function (r) {
        var pa = r[2];
        if (r[1] || !pa || pa.lid !== lid || pa.phase !== "question" ||
            db.now() > pa.debut + pa.dureeMs + (OLY.reglages(etat.config).toleranceMs || 1500)) throw new Error("refus");
      });
    }
    var choix = selection;
    controle.then(function () { return db.update("", maj); })
      .then(function () { ecrireLocal("oly_choix_" + lid, choix); })
      .catch(function () { erreurEnvoi = "Réponse refusée : temps écoulé ou réponse déjà envoyée."; })
      .then(function () { envoiEnCours = false; rendre(true); });
  }


  /* ------------------------------------------------ Choix avant le jeu / mises */
  var FORMES_TEL = {
    cercle: '<circle cx="50" cy="50" r="24"/>',
    triangle: '<polygon points="50,22 77,70 23,70"/>',
    etoile: '<polygon points="50,20 57,40 78,40 61,52 67,74 50,61 33,74 39,52 22,40 43,40"/>',
    parapluie: '<path d="M22,54 A28,26 0 0,1 78,54 Q71,48 64,54 Q57,48 50,54 Q43,48 36,54 Q29,48 22,54 Z M50,54 L50,74 Q50,81 43,79"/>'
  };
  function vueAction(p, S, J) {
    var a = p.action, deja = etat.actions[moi.eid], h = entete() + '<div class="tel-chrono" id="tchrono"></div>';
    if (a.type === "forme") {
      h += '<h1>Choisissez votre biscuit</h1>';
      if (deja) return h + '<div class="attente"><svg class="forme-tel choisie" viewBox="0 0 100 100"><circle class="b-fond" cx="50" cy="50" r="46"/>' + (FORMES_TEL[deja] || "") + '</svg><div class="centre">Forme enregistrée. Bonne chance…</div></div>';
      h += '<div class="formes-tel">' + J.FORMES.map(function (f) {
        return '<button class="forme-btn" data-action="' + f.id + '"' + (actionEnCours ? " disabled" : "") + '><svg class="forme-tel" viewBox="0 0 100 100"><circle class="b-fond" cx="50" cy="50" r="46"/>' + FORMES_TEL[f.id] + '</svg><span>' + E(f.nom) + '</span></button>';
      }).join("") + '</div><p class="centre note">Votre choix est définitif.</p>';
    } else {
      var st = S.equipes[moi.eid] || {}, billes = Number(st.billes) || 0, max = Math.min(Number(OLY.cfgJeu(p.jeu, S).miseMax) || 5, billes);
      h += '<h1>Misez vos billes</h1><p class="centre">Prochaine question : <b>' + E(a.module || "Finance") + '</b> · niveau ' + E(a.niveau) + '</p>';
      if (deja) return h + '<div class="attente"><div class="gros">' + E(deja) + '</div><div class="centre">bille' + (deja > 1 ? "s" : "") + ' misée' + (deja > 1 ? "s" : "") + ' — la question arrive</div></div>';
      if (billes <= 0) h += '<p class="centre">Plus de billes : vous jouez une <b>bille de secours</b> (rien à perdre).</p><div class="mises"><button class="mise-btn" data-action="1">1</button></div>';
      else {
        h += '<div class="mises">';
        for (var i = 1; i <= max; i++) h += '<button class="mise-btn" data-action="' + i + '"' + (actionEnCours ? " disabled" : "") + '>' + i + '</button>';
        h += '</div><p class="centre note">Vous avez ' + billes + ' billes. Sans mise, 1 bille est jouée.</p>';
      }
    }
    if (actionErreur) h += '<p class="centre ko">' + E(actionErreur) + '</p>';
    return h;
  }
  function envoyerAction(valeur) {
    var p = etat.partie;
    if (!p || p.phase !== "action" || actionEnCours) return;
    var cle = p.action.cle, eid = moi.eid, v = p.action.type === "mise" ? Number(valeur) : valeur;
    actionEnCours = true; actionErreur = ""; rendre(true);
    var controle = Promise.resolve();
    if (db.mode === "demo") {
      controle = Promise.all([verifierLiaisonDemo(eid), db.get("actions/" + cle + "/" + eid), db.get("partie")]).then(function (r) {
        var pa = r[2];
        if (r[1] != null || !pa || pa.phase !== "action" || pa.action.cle !== cle || db.now() > pa.action.debut + pa.action.dureeMs + 1500) throw new Error("refus");
      });
    }
    controle.then(function () { return db.set("actions/" + cle + "/" + eid, v); })
      .catch(function () { actionErreur = "Choix refusé : temps écoulé ou choix déjà envoyé."; })
      .then(function () { actionEnCours = false; rendre(true); });
  }

  /* ------------------------------------------------------------- Rendus */
  function entete() {
    var eq = etat.equipes[moi.eid] || {};
    var total = OLY.totaux(etat.equipes, etat.resultats, etat.jeux)[moi.eid] || 0;
    var p = etat.partie || {}, S = p.jeu && etat.jeux[p.jeu], info = "";
    if (S && S.equipes && S.equipes[moi.eid]) info = OLY.JEUX[p.jeu].entete(S, moi.eid, etat.equipes);
    return '<div class="tel-entete"><div class="num">' + OLY.num3(eq.num || 0) + '</div>' +
      '<div class="nom">' + E(eq.nom || "") + '<br><b>' + (info ? E(info) : total + ' pts') + '</b></div></div>';
  }

  function vueAttente(titre, texte, negatif) {
    return entete() + '<div class="attente"><div class="gros' + (negatif ? " negatif" : "") + '">' + E(titre) + '</div><div class="centre">' + E(texte || "") + '</div></div>';
  }

  function vueQuestion() {
    var p = etat.partie, q = p.question || {}, deja = etat.repondu[moi.eid];
    var monChoix = lireLocal("oly_choix_" + p.lid);
    var ouvert = p.phase === "question" && OLY.restantMs(p) > 0 && !deja;
    var h = entete();
    h += '<div class="tel-chrono" id="tchrono"></div>';
    h += '<div class="q-meta" style="font-size:13px;margin:0"><span class="module">' + E(q.module || "") + '</span></div>';
    h += '<div class="tel-q-texte">' + E(q.texte || "") + '</div>';
    if (deja) {
      h += '<div class="attente" style="flex:0;margin-top:10px"><div class="gros" style="font-size:40px">Réponse ' + E(monChoix || "") + '</div>' +
        '<div class="centre">enregistrée — regardez l\'écran</div></div>';
      return h;
    }
    if (!ouvert) return h + '<div class="attente" style="flex:0"><div class="gros" style="color:var(--rose)">Temps écoulé</div></div>';
    h += '<div class="tel-options">' + Object.keys(q.options || {}).map(function (L) {
      return '<button class="tel-option' + (selection === L ? " selection" : "") + '" data-l="' + L + '"' + (envoiEnCours ? " disabled" : "") + '>' +
        '<span class="lettre">' + L + '</span><span>' + E(q.options[L]) + '</span></button>';
    }).join("") + '</div>';
    h += '<button class="btn-large btn-vert valider" id="valider"' + (!selection || envoiEnCours ? " disabled" : "") + '>' +
      (envoiEnCours ? "Envoi…" : selection ? "Valider la réponse " + selection : "Choisissez une réponse") + '</button>';
    if (erreurEnvoi) h += '<p class="centre ko">' + E(erreurEnvoi) + '</p>';
    return h;
  }

  function vueRevelation() {
    var p = etat.partie, r = ((etat.resultats[p.lid] || {}).equipes || {})[moi.eid];
    var q = p.question || {};
    var h = entete() + '<div class="attente">';
    var u = (r && r.unite) || "pts", s = function (n) { return (n > 0 ? "+" : n < 0 ? "−" : "") + Math.abs(n) + " " + u; };
    if (!r) h += '<div class="verdict faux">Pas de réponse</div>';
    else if (r.rejouee) h += '<div class="verdict">Dalle rejouée</div><div class="score-tel">Personne n\'a trouvé : on rejoue cette dalle.</div>';
    else if (r.correct) h += '<div class="verdict juste">JUSTE</div><div class="score-tel">' +
      (p.jeu === "corde" ? (r.tire ? "Vous tirez la corde !" : "Votre adversaire a été plus rapide") : p.jeu === "pont" ? "Dalle franchie" : s(r.points)) +
      ' · ' + OLY.formatTemps(r.tempsMs) + (r.bonus ? ' · bonus vitesse +' + r.bonus : "") + (r.arrive ? " · ligne franchie !" : "") + '</div>';
    else h += '<div class="verdict faux">' + (r.sansReponse ? "Pas de réponse" : "FAUX") + '</div>' +
      (p.jeu === "biscuits" ? '<div class="score-tel">' + (r.casse ? "Votre biscuit se casse !" : "Votre biscuit se fissure…") + '</div>' :
       p.jeu === "pont" ? '<div class="score-tel">La vitre se brise…</div>' :
       r.points ? '<div class="score-tel">' + s(r.points) + '</div>' : "");
    h += '<div class="centre">Bonne réponse : <b>' + E(p.reponse) + ' — ' + E((q.options || {})[p.reponse] || "") + '</b></div></div>';
    return h;
  }

  function rendre(force) {
    if (!moi) return;
    var p = etat.partie || { phase: "lobby" }, html;
    if (!etat.equipes[moi.eid]) { deconnecter("Les équipes ont été recréées. Reconnectez-vous avec votre nouveau code."); return; }
    var S = p.jeu && etat.jeux[p.jeu], J = S && OLY.JEUX[p.jeu], stJ = J && J.statut(S, moi.eid);
    if (J && stJ && (p.phase !== "revelation" || !((etat.resultats[p.lid] || {}).equipes || {})[moi.eid])) html = vueAttente(stJ.titre, stJ.texte, stJ.negatif);
    else if (J && p.phase === "depart") html = vueAttente("Jeu " + J.num, J.nom + " — préparez-vous, regardez l'écran.");
    else if (J && p.phase === "fin") html = vueAttente("Fin du jeu", J.nom + " est terminé. Regardez l'écran.");
    else if (J && p.phase === "action") html = vueAction(p, S, J);
    else if (p.phase === "question" || p.phase === "cloture") html = vueQuestion();
    else if (p.phase === "revelation") html = vueRevelation();
    else if (p.phase === "classement") html = vueAttente("Classement", "Regardez l'écran de l'arène.");
    else if (p.phase === "message") html = vueAttente(p.message || "Pause", p.sousMessage || "");
    else html = vueAttente("Prêts ?", "Vous êtes connectés. La partie va commencer.");
    if (html === dernierHTML && !force) return;
    dernierHTML = html; app.innerHTML = html;
    Array.prototype.forEach.call(app.querySelectorAll(".tel-option"), function (b) {
      b.onclick = function () { selection = b.getAttribute("data-l"); rendre(true); };
    });
    var v = document.getElementById("valider"); if (v) v.onclick = envoyer;
    Array.prototype.forEach.call(app.querySelectorAll("[data-action]"), function (b) {
      b.onclick = function () { envoyerAction(b.getAttribute("data-action")); };
    });
    tic();
  }

  function tic() {
    var el = document.getElementById("tchrono"), p = etat.partie;
    if (!el || !p) return;
    var r = p.phase === "question" ? OLY.restantMs(p) : 0;
    if (p.phase === "action" && p.action && p.action.debut) r = Math.max(0, p.action.debut + p.action.dureeMs - db.now());
    el.textContent = r > 0 ? Math.ceil(r / 1000) + " s" : "";
    el.className = "tel-chrono" + (r < 5000 ? " urgent" : "");
    if (r <= 0 && p.phase === "question" && !etat.repondu[moi && moi.eid] && document.querySelector(".tel-option")) rendre(true);
  }
  setInterval(tic, 250);

  /* ------------------------------------------------------------ Écoutes */
  db.ready().then(function () {
    var premier = true;
    db.on("config", function (v) { etat.config = v; if (!moi) vueConnexion(); else rendre(); });
    db.on("resultats", function (v) { etat.resultats = v || {}; rendre(); });
    db.on("jeux", function (v) { etat.jeux = v || {}; rendre(); });
    db.on("equipes", function (v) {
      etat.equipes = v || {};
      if (premier) {
        premier = false;
        var sauve = lireLocal(CLE_LOCALE);
        if (sauve && etat.equipes[sauve.eid]) { connecte(sauve.eid, sauve.code); return; }
        vueConnexion();
        return;
      }
      if (!moi) { if (!document.getElementById("code") || !document.getElementById("choix-equipe")) vueConnexion(); }
      else rendre();
    });
    db.on("partie", function (v) {
      var ancien = etat.partie && etat.partie.lid;
      etat.partie = v;
      var lid = v && v.lid;
      if (lid !== ancien) { selection = null; erreurEnvoi = ""; }
      if (lid !== lidEcoute) {
        if (stopRepondu) stopRepondu();
        etat.repondu = {}; lidEcoute = lid;
        stopRepondu = lid ? db.on("repondu/" + lid, function (r) { etat.repondu = r || {}; rendre(); }) : null;
      }
      var ca = v && v.phase === "action" && v.action ? v.action.cle : null;
      if (ca !== cleActions) {
        if (stopActions) stopActions();
        etat.actions = {}; cleActions = ca; actionErreur = "";
        stopActions = ca ? db.on("actions/" + ca, function (a) { etat.actions = a || {}; rendre(); }) : null;
      }
      rendre();
    });
  }).catch(function (e) { app.innerHTML = '<p class="centre ko">Connexion impossible : ' + E(e.message) + '</p>'; });
})();
