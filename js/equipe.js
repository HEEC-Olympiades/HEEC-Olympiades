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
  var trayOuvert = false, trayCible = null, trayMsg = "", vibresVues = {};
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
    if (!moi || moi.spectateur) return Promise.resolve();
    var ecrire = function () { return db.set("equipes/" + moi.eid + "/vu", TS); };
    var p = db.mode === "demo" ? verifierLiaisonDemo(moi.eid).then(ecrire) : ecrire();
    return p.catch(function () { deconnecter("Votre accès a été fermé (code changé par le jury ou utilisé sur un autre téléphone)."); });
  }
  function deconnecter(msg) {
    moi = null; ecrireLocal(CLE_LOCALE, null); ecouterAide(null);
    if (minuteurVu) { clearInterval(minuteurVu); minuteurVu = null; }
    vueConnexion(msg || "");
  }
  var aideEnCours = null, stopAide = null;
  function ecouterAide(eid) {
    if (stopAide) { stopAide(); stopAide = null; }
    aideEnCours = null;
    if (!eid) return;
    stopAide = db.on("surveillance/" + eid + "/aide", function (v) { aideEnCours = v || null; if (moi) rendre(true); });
  }
  function connecte(eid, code, spectateur) {
    moi = { eid: eid, code: code, spectateur: !!spectateur }; if (!OLY.CLASSE) ecrireLocal(CLE_LOCALE, moi);
    app.classList.toggle("spectateur", !!spectateur); if (!spectateur) ecouterAide(eid); else ecouterAide(null);
    battement();
    if (minuteurVu) clearInterval(minuteurVu);
    minuteurVu = setInterval(battement, 5000);
    dernierHTML = ""; miroirEnvoye = ""; rendre();
    if (!document.hidden && !spectateur) { if (lireLocal(CLE_SURV)) revenir(); else db.update("surveillance/" + eid, { etat: "dedans", depuis: TS }).catch(function () {}); garderEcran(); }
  }

  /* ----------------------------------------------------- Écran de connexion */
  function vueConnexion(message) {
    dernierHTML = "";
    if (OLY.CLASSE && OLY.classeConnexion) { app.classList.remove("spectateur"); return OLY.classeConnexion(message || ""); }
    var eqs = OLY.listeEquipes(etat.equipes);
    var prec = lireLocal("oly_derniere_equipe") || "";
    app.innerHTML =
      '<h1>' + E(OLY.reglages(etat.config).titre) + '</h1>' +
      '<p class="centre">Un seul téléphone par équipe.</p>' +
      (message ? '<p class="centre ko">' + E(message) + '</p>' : "") +
      (eqs.length === 0 ? '<p class="centre">Les équipes ne sont pas encore créées. Patientez…</p>' :
        '<label class="champ" style="margin-top:18px">Votre numéro d\'équipe' +
        '<select id="choix-equipe" style="font-size:20px;padding:12px">' +
        eqs.map(function (e) { return '<option value="' + e.id + '"' + (e.id === prec ? " selected" : "") + '>' + OLY.numEq(e) + " — " + E(e.nom || "Équipe " + e.num) + '</option>'; }).join("") +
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
      .then(function () { ecrireLocal("oly_choix_" + lid + "_" + eid, choix); })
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
  function nomEq(eid) { var e = etat.equipes[eid] || {}; return OLY.titreEq(e) + (OLY.affEq(e) ? " (" + OLY.affEq(e) + ")" : ""); }
  function vueAction(p, S, J) {
    var a = p.action, deja = etat.actions[moi.eid], h = entete() + '<div class="tel-chrono" id="tchrono"></div>';
    if (a.type === "cible") {
      h += '<h1>Qui attaquez-vous ?</h1><p class="centre">Prochaine question : <b>' + E(a.module || "Finance") + '</b> · niveau ' + E(a.niveau) + '</p>';
      if (deja) return h + '<div class="attente"><div class="gros" style="font-size:40px">' + (deja === "aucune" ? "Pas d'attaque" : "⚔ " + E(nomEq(deja))) + '</div><div class="centre">Cible enregistrée — la question arrive</div></div>';
      return h + '<div class="cibles">' + Object.keys(S.equipes).filter(function (e) { return e !== moi.eid; })
        .sort(function (x, y) { return ((etat.equipes[x] || {}).num || 0) - ((etat.equipes[y] || {}).num || 0); })
        .map(function (e) { return '<button class="cible-btn" data-action="' + e + '"' + (actionEnCours ? " disabled" : "") + '><span>' + OLY.etiquetteEq(etat.equipes[e] || {}) + '</span><i>' + ((S.equipes[e] || {}).points || 0) + ' pts</i></button>'; }).join("") +
        '</div><button class="btn-large" style="margin-top:12px;background:var(--fond-3);color:var(--texte)" data-action="aucune">Ne pas attaquer</button>' +
        (actionErreur ? '<p class="centre ko">' + E(actionErreur) + '</p>' : "");
    }
    if (a.type === "pret") {
      var c = OLY.cfgJeu("sablier", S), b = p.sablier.bilan;
      h = entete();
      if (b && b.eid === moi.eid) h += '<p class="centre">Membre ' + b.membre + ' : <b>' + (b.points > 0 ? "+" : "") + b.points + ' pts</b></p>';
      if (deja) return h + '<div class="attente"><div class="gros">C\'est parti !</div></div>';
      return h + '<div class="attente"><div class="gros" style="font-size:44px">Membre ' + p.sablier.membre + ' / ' + c.membres + '</div>' +
        '<div class="centre">Prenez le téléphone. Vous aurez <b>' + OLY.formatMinutes(c.dureeMembre * 1000) + '</b> pour répondre au maximum de questions.</div>' +
        '<button class="btn-large btn-vert" data-action="pret">Je suis prêt — lancer le sablier</button></div>';
    }
    if (a.type === "buzz") {
      var q = p.question || {};
      h = entete() + '<div class="tel-q-texte">' + E(q.texte || "") + '</div><div class="tel-options lecture">' + Object.keys(q.options || {}).map(function (L) {
        return '<div class="tel-option" data-l="' + L + '"><span class="lettre">' + L + '</span><span>' + E(q.options[L]) + '</span></div>';
      }).join("") + '</div>';
      if (deja != null) return h + '<div class="buzzer fait">BUZZ !</div>';
      return h + '<button class="buzzer" id="buzzer" data-action="buzz" disabled>…</button>';
    }
    if (a.type === "forme") {
      h += '<h1>Choisissez votre biscuit</h1>';
      if (deja) {
        var mx = Number((S.equipes[moi.eid] || {}).maxFissures) || 0;
        return h + '<div class="attente"><svg class="forme-tel choisie" viewBox="0 0 100 100"><circle class="b-fond" cx="50" cy="50" r="46"/>' + (FORMES_TEL[deja] || "") + '</svg>' +
          (mx ? '<div class="info-max"><div>Votre biscuit casse à la <b>' + mx + (mx === 1 ? "re" : "e") + ' mauvaise réponse</b>.</div><div class="gros">' + (mx - 1) + ' erreur' + (mx - 1 > 1 ? "s" : "") + ' permise' + (mx - 1 > 1 ? "s" : "") + '</div><div class="note">Une absence de réponse compte comme une erreur.</div></div>'
              : '<div class="centre">Forme enregistrée…</div>') + '</div>';
      }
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
    var cle = p.action.cle, eid = moi.eid, v = p.action.type === "mise" ? Number(valeur) : p.action.type === "buzz" ? TS : valeur;
    actionEnCours = true; actionErreur = ""; rendre(true);
    var controle = Promise.resolve();
    if (db.mode === "demo") {
      controle = Promise.all([verifierLiaisonDemo(eid), db.get("actions/" + cle + "/" + eid), db.get("partie")]).then(function (r) {
        var pa = r[2];
        if (r[1] != null || !pa || pa.phase !== "action" || pa.action.cle !== cle || (pa.action.dureeMs && db.now() > pa.action.debut + pa.action.dureeMs + 1500)) throw new Error("refus");
      });
    }
    controle.then(function () { return db.set("actions/" + cle + "/" + eid, v); })
      .catch(function () { actionErreur = "Choix refusé : temps écoulé ou choix déjà envoyé."; })
      .then(function () { actionEnCours = false; rendre(true); });
  }

  function boutonsOptions(q) {
    return '<div class="tel-options">' + Object.keys(q.options || {}).map(function (L) {
      return '<button class="tel-option" data-l="' + L + '" data-direct="' + L + '"' + (envoiEnCours ? " disabled" : "") + '><span class="lettre">' + L + '</span><span>' + E(q.options[L]) + '</span></button>';
    }).join("") + '</div>';
  }
  function vueSablier(p, S) {
    var q = p.question || {}, sb = p.sablier, d = sb.dernier, h = entete();
    h += '<div class="tel-chrono" id="tsab"></div>';
    if (d) h += '<div class="sab-dernier-tel ' + d.res + '">' + (d.res === "juste" ? "✓ Juste +" + d.gain : d.res === "faux" ? "✗ Faux " + d.gain : "Passée") + '</div>';
    h += '<div class="tel-q-texte">' + E(q.texte || "") + '</div>';
    if (etat.repondu[moi.eid]) return h + '<p class="centre">Envoyé…</p>';
    return h + boutonsOptions(q) + '<button class="btn-large" style="margin-top:12px;background:var(--fond-3);color:var(--texte)" data-direct="PASSER">Passer ⏭</button>';
  }
  function liste_(v) { return v ? (Array.isArray(v) ? v : Object.values(v)) : []; }
  function vueFaceQ(p, S) {
    var q = p.question || {}, ordre = liste_(p.ordre), faux = liste_(p.faux), h = entete() + '<div class="tel-chrono" id="tchrono"></div><div class="tel-q-texte">' + E(q.texte || "") + '</div>';
    if (faux.indexOf(moi.eid) >= 0) return h + '<div class="attente" style="flex:0"><div class="verdict faux">✘ Mauvaise réponse</div><div class="centre">La main passe à ' + E(nomEq(p.repondant)) + '.</div></div>';
    if (p.repondant !== moi.eid) {
      var k = ordre.indexOf(moi.eid);
      return h + '<div class="attente" style="flex:0"><div class="gros" style="font-size:30px">' + E(nomEq(p.repondant)) + ' répond…</div>' +
        (k > p.essai ? '<div class="centre">Vous êtes <b>' + (k + 1) + (k === 0 ? "er" : "e") + '</b> au buzzer : si elle se trompe, la main peut passer à vous.</div>' : k < 0 ? '<div class="centre">Vous n\'avez pas buzzé sur cette question.</div>' : "") + '</div>';
    }
    if (etat.repondu[moi.eid]) return h + '<div class="attente" style="flex:0"><div class="gros" style="font-size:34px">Réponse envoyée</div></div>';
    return h + '<p class="centre"><b>' + (p.essai ? "La main passe : à vous !" : "Vous avez la main !") + '</b></p>' + boutonsOptions(q);
  }
  function vueFaceRev(p, S) {
    var q = p.question || {}, h = entete() + '<div class="attente">';
    if (p.gagnantQ === moi.eid) h += '<div class="verdict juste">✔ Point pour vous !</div>';
    else if (p.gagnantQ) h += '<div class="verdict faux">Point pour ' + E(nomEq(p.gagnantQ)) + '</div>';
    else h += '<div class="verdict">Personne ne marque</div>';
    return h + (p.reponse ? '<div class="centre">Bonne réponse : <b>' + E(p.reponse) + ' — ' + E((q.options || {})[p.reponse] || "") + '</b></div>' : "") + '</div>';
  }

  /* ------------------------------------------------------------- Rendus */
  function entete() {
    var eq = etat.equipes[moi.eid] || {};
    var total = OLY.totaux(etat.equipes, etat.resultats, etat.jeux)[moi.eid] || 0;
    var p = etat.partie || {}, S = p.jeu && etat.jeux[p.jeu], info = "";
    if (S && S.equipes && S.equipes[moi.eid]) info = OLY.JEUX[p.jeu].entete(S, moi.eid, etat.equipes);
    var serieTel = S && S.equipes && S.equipes[moi.eid] && OLY.JEUX_SERIE && OLY.JEUX_SERIE.indexOf(p.jeu) >= 0 ? Number(S.equipes[moi.eid].serie) || 0 : 0;
    var mesJk = OLY.jokersDe(etat.jokers, moi.eid), md = (p.mods || {});
    var etatsJk = (md.double && md.double[moi.eid] ? '<span class="jk-actif">✖️2 activé</span>' : "") + (md.passe && md.passe[moi.eid] ? '<span class="jk-actif">⏭️ passe activée</span>' : "");
    if (p.jeu === "biscuits" && S && S.equipes && S.equipes[moi.eid] && S.equipes[moi.eid].maxFissures && !S.equipes[moi.eid].casse && p.phase !== "action") {
      var stB = S.equipes[moi.eid], resteB = Number(stB.maxFissures) - 1 - (Number(stB.fissures) || 0);
      etatsJk += '<div class="bandeau-biscuit' + (resteB <= 0 ? " danger" : "") + '">🍪 ' + (resteB <= 0 ? "Attention : la prochaine erreur casse votre biscuit !" : "Encore " + resteB + " erreur" + (resteB > 1 ? "s" : "") + " permise" + (resteB > 1 ? "s" : "") + " avant la casse") + '</div>';
    }
    return '<div class="tel-entete"><div class="num">' + OLY.numEq(eq) + '</div>' +
      (moi.spectateur ? "" : '<button class="btn-aide' + (aideEnCours ? " envoyee" : "") + '" data-aide="1">' + (aideEnCours ? "🆘 Demandée" : "🆘 Aide") + '</button>') +
      (mesJk.length ? '<button class="btn-jokers" data-tray="1">🃏 ' + mesJk.length + '</button>' : "") +
      '<div class="nom">' + E(eq.nom || "") + '<br><b>' + (info ? E(info) : total + ' pts') + '</b>' + (serieTel >= 2 ? '<span class="serie-tel' + (serieTel >= 5 ? " feu" : "") + '">🔥 série de ' + serieTel + '</span>' : "") + '</div></div>' + etatsJk;
  }

  function vueAttente(titre, texte, negatif) {
    return entete() + '<div class="attente"><div class="gros' + (negatif ? " negatif" : "") + '">' + E(titre) + '</div><div class="centre">' + E(texte || "") + '</div></div>';
  }

  function vuePresentationTel(p) {
    var l = OLY.diaposEnCours(p, etat.pres, etat.config), i = Math.max(0, Math.min(l.length - 1, Number(p.diapo) || 0)), d = l[i] || {};
    var tete = p.type === "regles" ? "📖 Règles — " + ((OLY.JEUX[p.jeuP] || {}).nom || "") : "🎬 Présentation";
    var eq = etat.equipes[moi.eid] || {}, corps;
    if (d.type === "connexion") corps = '<div class="gros">✅ Connectés</div><div class="centre">Équipe ' + OLY.numEq(eq) + ' — gardez cette page ouverte jusqu\'à la fin.</div>';
    else if (d.type === "jokers") corps = '<div class="tp-titre">' + E(d.titre || "") + '</div><ul class="tp-liste">' + Object.keys(OLY.JOKERS).map(function (k) { return '<li>' + OLY.JOKERS[k].icone + ' <b>' + E(OLY.JOKERS[k].nom) + '</b> — ' + E(OLY.JOKERS[k].desc) + '</li>'; }).join("") + '</ul>';
    else corps = '<div class="tp-titre ' + (d.type === "eviter" ? "ko" : d.type === "faire" ? "ok" : "") + '">' + (d.type === "faire" ? "✅ " : d.type === "eviter" ? "⛔ " : "") + E(d.titre || "") + '</div>' +
      (d.sous ? '<div class="centre">' + E(d.sous) + '</div>' : "") +
      ((d.lignes || []).length && d.type !== "titre" && d.type !== "pret" ? '<ul class="tp-liste">' + d.lignes.map(function (x) { return '<li>' + E(x) + '</li>'; }).join("") + '</ul>' : "");
    return entete() + '<div class="tel-pres"><div class="tp-tete">' + E(tete) + ' <span class="note">' + (i + 1) + '/' + l.length + '</span></div>' + corps +
      '<div class="note centre" style="margin-top:14px">Regardez l\'écran de l\'arène et écoutez les explications.</div></div>';
  }

  var pontEnvoye = {};
  function vuePontTel(S) {
    var Q = (S.q || {})[moi.eid], st = S.equipes[moi.eid] || {}, l = OLY.JEUX.pont.limites(S);
    if (!Q || !Q.question) return vueAttente("Pont de verre", "Préparez-vous…");
    var h = entete(), d = Q.dernier, reste = l[st.dalle || 0] - (st.erreurs || 0);
    h += '<div class="pont-tel"><div class="pt-dalles">' + l.map(function (x, i) { return '<i class="' + (i < st.dalle ? "ok" : i === st.dalle ? "ici" : "") + '"></i>'; }).join("") + '</div>';
    if (d && d.res === "juste") h += '<div class="verdict juste">✔ Juste ! Dalle ' + (st.dalle) + ' franchie</div>';
    else if (d) h += '<div class="verdict faux">' + (d.res === "temps" ? "⏱️ Temps écoulé : compte comme une erreur" : "✘ Faux !") + '</div>';
    h += '<div class="pt-info">Dalle <b>' + ((st.dalle || 0) + 1) + ' / ' + l.length + '</b> · ' + (reste <= 1 ? '<span class="ko"><b>Attention : la prochaine erreur brise la dalle !</b></span>' : 'encore <b>' + (reste - 1) + '</b> erreur' + (reste - 1 > 1 ? "s" : "") + ' permise' + (reste - 1 > 1 ? "s" : "") + ' sur cette dalle') + '</div></div>';
    var q = Q.question, envoye = pontEnvoye[Q.lid];
    h += '<div class="tel-q-texte">' + E(q.texte || "") + '</div><div class="chrono-tel" id="tchrono"></div>';
    if (envoye) return h + '<div class="attente"><div class="centre">Réponse <b>' + E(envoye) + '</b> envoyée…</div></div>';
    return h + '<div class="tel-options">' + Object.keys(q.options || {}).map(function (L) {
      return '<button class="tel-option" data-l="' + L + '" data-pont="' + L + '"><span class="lettre">' + L + '</span><span>' + E(q.options[L]) + '</span></button>';
    }).join("") + '</div>';
  }
  function envoyerPont(L) {
    var S = etat.jeux.pont || {}, Q = (S.q || {})[moi.eid];
    if (!Q || pontEnvoye[Q.lid]) return;
    pontEnvoye[Q.lid] = L; rendre(true);
    OLY.vibrer && OLY.vibrer(30);
    db.set("pontRep/" + moi.eid + "/" + Q.lid, { choix: L, at: TS }).catch(function () { delete pontEnvoye[Q.lid]; rendre(true); });
  }

  /* ---------- Les Inséparables : chaque étudiant a SA question ; le binôme marque si tous ont juste ---------- */
  var insepEnvoye = {}, insepVibre = {};
  function verdictInsep(d, me) {
    var h = d.correct ? '<div class="ins-verdict uni"><div class="ins-coeur">💞</div><b>INSÉPARABLES !</b><span>+' + (d.points || 0) + ' pts' + ((d.serie || 0) > 1 ? ' · 🔥 série de ' + d.serie : "") + '</span></div>'
                      : '<div class="ins-verdict brise"><div class="ins-coeur">💔</div><b>Le binôme se brise…</b><span>0 point pour cette question</span></div>';
    var mb = d.membres || {}, ordre = Object.keys(mb).sort(function (a, b) { return (b === me) - (a === me); });
    return h + '<ul class="ins-detail">' + ordre.map(function (u) {
      var x = mb[u], vous = u === me, ic = x.correct ? "✅" : x.sansReponse ? "⏱️" : "❌";
      var txt = vous ? (x.correct ? "Vous avez répondu juste (" + E(x.choix) + ")" : x.sansReponse ? "Vous n'avez pas répondu à temps — bonne réponse : <b>" + E(x.bonne || "?") + "</b>" : "Votre réponse : " + E(x.choix) + " — bonne réponse : <b>" + E(x.bonne || "?") + "</b>")
        : E(x.n) + (x.correct ? " a répondu juste" : x.sansReponse ? " n'a pas répondu à temps" : " s'est trompé(e)");
      return '<li class="' + (x.correct ? "ok" : "ko") + (vous ? " vous" : "") + '"><span>' + ic + '</span><span>' + txt + '</span></li>';
    }).join("") + '</ul>';
  }
  function vueInsep(p, S) {
    var me = db.uid(), Q = (S.q || {})[me], M = S.manche || {}, eqM = ((M.eq || {})[moi.eid]) || [], st = (S.equipes || {})[moi.eid] || {};
    var autres = eqM.filter(function (m) { return m.u !== me; });
    var h = entete() + '<div class="ins-tel-tete"><span>💞 Question <b>' + (p.numero || 1) + (p.total ? ' / ' + p.total : "") + '</b></span><span><b>' + (st.points || 0) + '</b> pts' +
      ((st.serie || 0) > 1 ? ' · 🔥 série ' + st.serie : "") + '</span></div>';
    if (p.phase === "insep_q") {
      if (!Q || Q.lid !== p.lid) return h + '<div class="attente"><div class="gros">⏳</div><div class="centre">Pas de question pour vous cette fois : vous n\'étiez pas connecté(e) quand elle a commencé. Vous jouerez à la suivante !</div></div>';
      var rep = S.repondus || {}, env = insepEnvoye[p.lid] || (rep[me] === p.lid ? "✔" : null), restent = autres.filter(function (m) { return rep[m.u] !== p.lid; });
      var puce = function (nom, fait, vous) { return '<span class="ins-puce' + (fait ? " fait" : "") + (vous ? " vous" : "") + '"><b>' + E(nom) + '</b><small>' + (fait ? "✔ a répondu" : "⏳ réfléchit…") + '</small></span>'; };
      h += '<div class="ins-binome">' + [puce("Vous", !!env, true)].concat(autres.map(function (m) { return puce(m.n, rep[m.u] === p.lid); })).join('<span class="ins-lien">🔗</span>') + '</div>';
      if (!env) h += '<div class="ins-consigne">Votre question est <b>différente</b> de celle de ' + E(autres.map(function (m) { return m.n; }).join(" et ") || "votre binôme") + '. Pour marquer, il faut que <b>vous ayez juste tous les ' + (eqM.length > 2 ? eqM.length : "deux") + '</b>.</div>';
      var q = Q.question || {};
      h += '<div class="tel-q-texte">' + E(q.texte || "") + '</div><div class="chrono-tel" id="tchrono"></div>';
      if (env) return h + '<div class="attente"><div class="centre">Réponse <b>' + E(env) + '</b> envoyée.<br>' +
        (restent.length ? "En attente de " + E(restent.map(function (m) { return m.n; }).join(" et ")) + "…" : "Tout le binôme a répondu. Révélation à la fin du chrono…") + '</div></div>';
      if (OLY.restantMs(p) <= 0) return h + '<div class="attente"><div class="gros negatif">⏱️</div><div class="centre">Temps écoulé !</div></div>';
      return h + '<div class="tel-options">' + Object.keys(q.options || {}).map(function (L) {
        return '<button class="tel-option" data-l="' + L + '" data-insep="' + L + '"><span class="lettre">' + L + '</span><span>' + E(q.options[L]) + '</span></button>';
      }).join("") + '</div>';
    }
    /* révélation */
    var r = (((etat.resultats || {})[p.lid] || {}).equipes || {})[moi.eid];
    if (!r) return h + '<div class="attente"><div class="centre">Votre binôme ne jouait pas cette question. Regardez l\'écran !</div></div>';
    if (!insepVibre[p.lid]) { insepVibre[p.lid] = 1; if (OLY.vibrer) OLY.vibrer(r.correct ? [60, 60, 60] : 400); }
    return h + verdictInsep(r, me) + '<div class="note centre">Question suivante dans un instant…</div>';
  }
  function envoyerInsep(L) {
    var p = etat.partie || {}, S = etat.jeux.inseparables || {}, me = db.uid(), Q = (S.q || {})[me];
    if (!Q || Q.lid !== p.lid || p.phase !== "insep_q" || insepEnvoye[p.lid]) return;
    insepEnvoye[p.lid] = L; rendre(true);
    if (OLY.vibrer) OLY.vibrer(30);
    db.set("insepRep/" + p.lid + "/" + me, { choix: L, at: TS }).catch(function () { delete insepEnvoye[p.lid]; rendre(true); });
  }

  /* ---------- Carrousel « à son rythme » ---------- */
  var carrEnvoye = {};
  function vueCarrTel(S, p) {
    var Q = (S.q || {})[moi.eid], J = OLY.JEUX.carrousel, m = J.mancheNum(S), libres = J.capacite(S, m) - J.assis(S, m).length;
    var N = Number(OLY.cfgJeu("carrousel", S).justesRequises) || 1, jm = J.justesManche(S, moi.eid), plc = (((S.equipes || {})[moi.eid] || {}).places || {})[m];
    if (plc) return vueAttente("🚪 Salle " + ((Number(plc.salle) || 0) + 1), "Vous êtes à l'abri pour cette manche" + (plc.auto ? " (placement en fin de chrono)" : "") + ". Regardez l'écran !");
    if (!Q) return vueAttente("🎠 Le Carrousel", "Préparez-vous…");
    var pts = ""; for (var t = 0; t < N; t++) pts += '<i class="' + (t < jm ? "ok" : "") + '"></i>';
    var h = entete() + '<div class="pont-tel"><div class="pt-info">Manche ' + m + ' · <b>' + libres + '</b> place' + (libres > 1 ? "s" : "") + ' libre' + (libres > 1 ? "s" : "") + '</div>' +
      '<div class="cr-prog-tel">' + pts + '<span>' + jm + ' / ' + N + ' bonne' + (N > 1 ? "s" : "") + ' réponse' + (N > 1 ? "s" : "") + ' pour entrer dans une salle</span></div></div>';
    if (Q.attenteFin && !Q.question) return h + '<div class="attente"><div class="verdict faux">✘ Faux !</div><div class="centre">Pénalité : la question suivante arrive dans</div><div class="gros" id="tattente"></div></div>';
    var d = Q.dernier;
    if (d && d.res === "juste") h += '<div class="centre verdict-mini ok">✔ Juste ! Encore ' + Math.max(0, N - jm) + ' avant la salle</div>';
    else if (d && d.res === "temps") h += '<div class="centre note">⏱️ Temps écoulé : nouvelle question</div>';
    else if (d && d.res === "faux") h += '<div class="centre note">Nouvelle question : concentrez-vous !</div>';
    var q = Q.question || {};
    h += '<div class="tel-q-texte">' + E(q.texte || "") + '</div><div class="chrono-tel" id="tchrono"></div>';
    if (carrEnvoye[Q.lid]) return h + '<div class="attente"><div class="centre">Réponse <b>' + E(carrEnvoye[Q.lid]) + '</b> envoyée…</div></div>';
    return h + '<div class="tel-options">' + Object.keys(q.options || {}).map(function (L) {
      return '<button class="tel-option" data-l="' + L + '" data-carr="' + L + '"><span class="lettre">' + L + '</span><span>' + E(q.options[L]) + '</span></button>';
    }).join("") + '</div>';
  }
  function envoyerCarr(L) {
    var S = etat.jeux.carrousel || {}, Q = (S.q || {})[moi.eid];
    if (!Q || !Q.question || carrEnvoye[Q.lid]) return;
    carrEnvoye[Q.lid] = L; rendre(true);
    OLY.vibrer && OLY.vibrer(30);
    db.set("carrRep/" + moi.eid + "/" + Q.lid, { choix: L, at: TS }).catch(function () { delete carrEnvoye[Q.lid]; rendre(true); });
  }

  /* ---------- Les Indices ---------- */
  var indSaisie = { lid: null, texte: "" }, indConfirm = false, indEnvoye = {};
  function vueIndicesTel(S, p) {
    var C = S.courant || {}, st = S.equipes[moi.eid] || {}, J = OLY.JEUX.indices, adv = J.adversaire(S, moi.eid), n = Number(C.n) || 0, cle = C.lid + ":" + n;
    if (indSaisie.lid !== cle) { indSaisie = { lid: cle, texte: "" }; indConfirm = false; }
    var nb = Object.keys(C.indices || {}).length, h = entete();
    h += '<div class="ind-tel"><div class="ind-duel">' + (adv ? 'Duel contre <b>' + E(OLY.titreEq(etat.equipes[adv] || {})) + '</b> · ' + ((S.equipes[adv] || {}).points || 0) + ' pts' : "") + '</div>';
    h += '<div class="ind-titre">' + (p.prolong ? "⚖️ Mot décisif" : "Mot " + (p.numero || 1) + (p.total ? " / " + p.total : "")) + (C.module ? ' · ' + E(C.module) : "") + '</div><ol class="ind-liste">';
    var mesEssais = (C.essais || {})[moi.eid] || {};
    for (var i = 0; i < C.nbIndices; i++) h += i < nb ? '<li class="vu' + (i === n ? " courant" : "") + '"><span>' + E(C.indices[i]) + (mesEssais[i] ? '<small class="ind-rate">✘ « ' + E(mesEssais[i]) + ' »</small>' : "") + '</span><b>' + J.pointsIndice(S, i + 1) + ' pts</b></li>' : '<li class="cache-i">Indice ' + (i + 1) + ' — ' + J.pointsIndice(S, i + 1) + ' pts</li>';
    h += '</ol>' + (C.motif ? '<div class="centre motif-tel">' + OLY.motifMot(C) + '<div class="note">' + C.lettres + ' lettres</div></div>' : "");
    var dk = st.duel != null ? String(st.duel) : null, dres = (C.dres || {})[dk], trouve = (C.trouve || {})[moi.eid];
    if (trouve) return h + '<div class="attente"><div class="verdict juste">TROUVÉ !</div><div class="score-tel">+' + J.pointsIndice(S, trouve) + ' pts · à l\'indice ' + trouve + '</div><div class="centre">Attendez la fin du mot dans les autres duels…</div></div></div>';
    if (dres) return h + '<div class="attente"><div class="verdict faux">Votre adversaire a trouvé</div><div class="centre">0 point pour ce mot. Attendez le mot suivant…</div></div></div>';
    h += '<div class="note centre">Indice <b>' + (n + 1) + '</b> : <b>une tentative</b> · ' + J.pointsIndice(S, n + 1) + ' pts si c\'est juste · temps restant <b id="tchrono"></b></div>';
    var deja = indEnvoye[cle] || (((C.tentes || {})[moi.eid] || {})[n] ? "✓" : null);
    if (deja) return h + '<div class="attente"><div class="verdict">Tentative envoyée</div><div class="centre">' + (deja !== "✓" ? '« <b>' + E(deja) + '</b> » — ' : "") +
      'verdict quand votre adversaire aura tenté sa chance. Si vous avez faux tous les deux, un nouvel indice arrive.</div></div></div>';
    if (indConfirm) return h + '<div class="ind-confirm"><div class="centre">Une seule tentative pour cet indice ! Envoyer « <b>' + E(indSaisie.texte) + '</b> » ?</div>' +
      '<button class="btn-large btn-vert" id="ind-oui">Oui, j\'envoie</button><button class="btn-large" id="ind-non">Modifier</button></div></div>';
    return h + '<div class="ind-saisie"><input id="ind-saisie" type="text" maxlength="60" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Votre réponse…" value="' + E(indSaisie.texte) + '">' +
      '<button class="btn-large btn-vert" id="ind-valider"' + (indSaisie.texte.trim() ? "" : " disabled") + '>Valider</button></div></div>';
  }
  function vueIndicesRevTel(S) {
    var C = S.courant || {}, r = ((S.equipes[moi.eid] || {}).mots || {})[C.k] || {}, h = entete(), st = S.equipes[moi.eid] || {};
    h += '<div class="attente"><div class="centre">Le mot était</div><div class="gros" style="color:var(--or)">' + E(C.mot || "") + '</div>';
    if (r.sansReponse || !r.texte) h += '<div class="verdict faux">Pas de réponse</div>';
    else if (r.ok) h += '<div class="verdict juste">TROUVÉ</div><div class="score-tel">+' + r.pts + ' pts · après l\'indice ' + r.niveau + '</div>';
    else h += '<div class="verdict faux">RATÉ</div><div class="score-tel">« ' + E(r.texte) + ' » · 0 pt</div>';
    return h + '<div class="centre">Total : <b>' + (st.points || 0) + ' pts</b> · ' + (st.trouves || 0) + ' mot(s) trouvé(s)</div></div>';
  }
  function envoyerIndice() {
    var S = etat.jeux.indices || {}, C = S.courant || {}, t = indSaisie.texte.trim().slice(0, 60), n = Number(C.n) || 0, cle = C.lid + ":" + n;
    if (!t || indEnvoye[cle] || indSaisie.lid !== cle) return;
    indEnvoye[cle] = t; indConfirm = false; rendre(true);
    OLY.vibrer && OLY.vibrer([40, 30, 40]);
    db.set("indicesRep/" + C.lid + "/" + moi.eid + "/" + n, { texte: t, at: TS }).catch(function () { delete indEnvoye[cle]; rendre(true); });
  }

  function vueEliminationTel(p) {
    var st = OLY.etatElimination(p, db.now());
    if (st.eteintes[moi.eid]) return vueAttente("Pas qualifiés pour la phase 2", "Ce n'est pas fini : une compétition de repêchage entre les équipes éliminées aura lieu bientôt. Gardez ce téléphone à portée de main !", true);
    if (st.fini) return vueAttente("🎉 Qualifiés pour la phase 2 !", "Bravo ! Restez connectés : le tableau du tournoi arrive.");
    return vueAttente("Résultats de la phase 1", "Les dalles des équipes éliminées s'éteignent une à une… Regardez l'écran !");
  }
  function vueTournoiTel() {
    var T = (etat.config || {}).tournoi || {}, tours = OLY.toursTournoi(T), fin = OLY.finalistes(T), moiE = moi.eid, txt = "";
    if (fin.indexOf(moiE) >= 0) return vueAttente("🏆 Finaliste !", "Votre équipe joue la grande finale à 3.");
    for (var i = tours.length - 1; i >= 0 && !txt; i--) {
      tours[i].matchs.forEach(function (m) {
        if (txt || (m.a !== moiE && m.b !== moiE)) return;
        var adv = m.a === moiE ? m.b : m.a, ea = etat.equipes[adv] || {};
        if (m.v === moiE) txt = "Vous avez gagné votre face-à-face (" + OLY.nomTour(tours[i].matchs.length * 2) + ").";
        else if (m.v) txt = "Éliminés en " + OLY.nomTour(tours[i].matchs.length * 2).toLowerCase() + ". Le repêchage vous attend !";
        else txt = OLY.nomTour(tours[i].matchs.length * 2) + " : votre adversaire est « " + OLY.titreEq(ea) + " »" + (OLY.affEq(ea) ? " (" + OLY.affEq(ea) + ")" : "") + ".";
      });
    }
    return vueAttente("Tableau du tournoi", txt || "Regardez l'écran de l'arène.");
  }

  /* Mode Classe, questions individuelles : la question (et la correction) propres à ce téléphone */
  function partiePerso() {
    var p = etat.partie || {};
    if (!p.indiv || !moi) return p;
    var S = (etat.jeux || {})[p.jeu] || {}, mq = (S.qi || {})[moi.eid], r = (((etat.resultats || {})[p.lid] || {}).equipes || {})[moi.eid] || {};
    var o = Object.assign({}, p, { question: mq && mq.lid === p.lid ? mq.question : { texte: "Chargement de votre question…", options: {} } });
    if (p.phase === "revelation") { o.reponse = r.bonne || ""; o.explication = r.expl || null; }
    return o;
  }
  function vueQuestion() {
    var p = partiePerso(), q = p.question || {}, deja = etat.repondu[moi.eid];
    var monChoix = lireLocal("oly_choix_" + p.lid + "_" + moi.eid);
    var ouvert = p.phase === "question" && OLY.restantMs(p) > 0 && !deja;
    var ef = p.effets || {}, cache5050 = (p.cinquante || {})[moi.eid] || [];
    if (ef.gel && ef.gel[moi.eid] && !deja) return entete() + '<div class="attente gel"><div class="gros">❄️ GELÉS</div><div class="centre">Une équipe vous a lancé le joker Gel : vous ne pouvez pas répondre à cette question.</div></div>';
    if (ef.brouillard && ef.brouillard[moi.eid] && p.phase === "question" && db.now() < p.debut + 5000)
      return entete() + '<div class="attente brouillard"><div class="gros">🌫️</div><div class="centre">Brouillard ! La question apparaît dans quelques secondes…</div></div>';
    var h = entete() + blocSecu(p);
    h += '<div class="tel-chrono" id="tchrono"></div>';
    h += '<div class="q-meta" style="font-size:13px;margin:0"><span class="module">' + E(q.module || "") + '</span></div>';
    h += '<div class="tel-q-texte">' + E(q.texte || "") + '</div>';
    if (deja) {
      h += '<div class="attente" style="flex:0;margin-top:10px"><div class="gros" style="font-size:40px">Réponse ' + E(monChoix || "") + '</div>' +
        '<div class="centre">enregistrée — regardez l\'écran</div></div>';
      return h;
    }
    if (!ouvert) return h + '<div class="attente" style="flex:0"><div class="gros" style="color:var(--rose)">Temps écoulé</div></div>';
    h += '<div class="tel-options">' + Object.keys(q.options || {}).filter(function (L) { return cache5050.indexOf(L) < 0; }).map(function (L) {
      return '<button class="tel-option' + (selection === L ? " selection" : "") + '" data-l="' + L + '"' + (envoiEnCours ? " disabled" : "") + '>' +
        '<span class="lettre">' + L + '</span><span>' + E(q.options[L]) + '</span></button>';
    }).join("") + '</div>';
    h += '<button class="btn-large btn-vert valider" id="valider"' + (!selection || envoiEnCours ? " disabled" : "") + '>' +
      (envoiEnCours ? "Envoi…" : selection ? "Valider la réponse " + selection : "Choisissez une réponse") + '</button>';
    if (erreurEnvoi) h += '<p class="centre ko">' + E(erreurEnvoi) + '</p>';
    return h;
  }

  /* L'Escalier : sécuriser sa marche, une seule fois */
  var secuEnvoi = null, secuConfirm = false;
  function blocSecu(p) {
    if (p.jeu !== "escalier" || p.phase !== "question") return "";
    var st = ((etat.jeux.escalier || {}).equipes || {})[moi.eid];
    if (!st || st.statut !== "en_jeu") return "";
    if (st.secu != null) return '<div class="secu-tel fait">🔒 Marche ' + st.secu + ' sécurisée</div>';
    if (secuEnvoi === p.lid) return '<div class="secu-tel fait">🔒 Sécurisation envoyée…</div>';
    if (!st.marche) return '<div class="secu-tel note">🔒 Sécurisation possible dès la 1re marche (une seule fois)</div>';
    if (secuConfirm) return '<div class="secu-tel"><span>Sécuriser la marche <b>' + st.marche + '</b> ? Vous ne pourrez plus le faire ensuite.</span><button class="btn-large btn-vert" id="secu-oui">Oui, sécuriser</button><button class="btn-large" id="secu-non">Non</button></div>';
    return '<div class="secu-tel"><button class="btn-large btn-or" id="secu-btn">🔒 Sécuriser la marche ' + st.marche + ' (1 seule fois)</button></div>';
  }
  function envoyerSecu() {
    var p = etat.partie || {};
    if (p.jeu !== "escalier" || p.phase !== "question" || secuEnvoi) return;
    secuEnvoi = p.lid; secuConfirm = false; rendre(true);
    OLY.vibrer && OLY.vibrer([60, 40, 60]);
    db.set("escalierSecu/" + moi.eid, { lid: p.lid, at: TS }).catch(function () { secuEnvoi = null; rendre(true); });
  }

  function vueRevelation() {
    var p = partiePerso(), r = ((etat.resultats[p.lid] || {}).equipes || {})[moi.eid];
    var q = p.question || {};
    var h = entete() + '<div class="attente">';
    var u = (r && r.unite) || "pts", s = function (n) { return (n > 0 ? "+" : n < 0 ? "−" : "") + Math.abs(n) + " " + u; };
    if (!r) h += '<div class="verdict faux">Pas de réponse</div>';
    else if (r.rejouee) h += '<div class="verdict">Dalle rejouée</div><div class="score-tel">Personne n\'a trouvé : on rejoue cette dalle.</div>';
    else if (r.correct) h += '<div class="verdict juste">JUSTE</div><div class="score-tel">' +
      (p.jeu === "corde" ? (r.tire ? "Vous tirez la corde !" : "Votre adversaire a été plus rapide") : p.jeu === "pont" ? "Dalle franchie" :
       p.jeu === "carrousel" ? (r.salle ? "🚪 Vous entrez dans la salle " + r.salle + " : " + s(r.points) : "Trop tard : toutes les places sont prises") :
       p.jeu === "escalier" ? (r.sommet ? "🏆 Sommet atteint !" : "⬆️ Marche " + r.marche) :
       p.jeu === "battle" ? s(r.points) + (r.survivante ? " · 🏆 dernière équipe debout !" : "") : s(r.points)) +
      ' · ' + OLY.formatTemps(r.tempsMs) + (r.bonus ? ' · bonus vitesse +' + r.bonus : "") + (r.arrive ? " · ligne franchie !" : "") + '</div>';
    else h += '<div class="verdict faux">' + (r.sansReponse ? "Pas de réponse" : "FAUX") + '</div>' +
      (p.jeu === "biscuits" ? '<div class="score-tel">' + (r.casse ? "Votre biscuit se casse !" : "Votre biscuit se fissure…") + '</div>' :
       p.jeu === "pont" ? '<div class="score-tel">La vitre se brise…</div>' :
       p.jeu === "escalier" ? '<div class="score-tel">' + (r.chute ? "💥 Chute ! Retour à la marche " + r.marche : r.neutre ? "Joker Passe : vous restez sur votre marche" : "⬇️ Marche " + r.marche) + '</div>' :
       p.jeu === "battle" ? '<div class="score-tel">' + (r.elimine ? "⬛ Votre dalle s'éteint…" : r.sauve ? "😮 Toutes les équipes restantes se sont trompées : personne n'est éliminé !" : r.neutre ? "Joker Passe : pas de vie perdue" : "💔 Une vie en moins") + '</div>' :
       r.points ? '<div class="score-tel">' + s(r.points) + '</div>' : "");
    if (r && r.double) h += '<div class="centre jk-actif">✖️2 Joker Double appliqué !</div>';
    if (r && r.neutre) h += '<div class="centre jk-actif">⏭️ Joker Passe : aucune pénalité</div>';
    if (r && r.maudit) h += '<div class="centre ko">☠️ La malédiction double votre pénalité</div>';
    if (r && r.gele) h += '<div class="centre">❄️ Vous étiez gelés sur cette question</div>';
    h += '<div class="centre">Bonne réponse : <b>' + E(p.reponse) + ' — ' + E((q.options || {})[p.reponse] || "") + '</b></div>' +
      (p.indiv && p.explication ? '<div class="note centre" style="margin-top:8px">' + E(p.explication) + '</div>' : "") + '</div>';
    return h;
  }

  /* ------------------------------------------------ Jokers : tirage et plateau */
  function vueJokerTirage(p) {
    var j = p.action.joker, def = OLY.JOKERS[j.type] || {}, a = p.action, revele = db.now() - a.debut > 4200;
    if (j.eid !== moi.eid) return vueAttente("🃏 Joker", nomEq(j.eid) + " pioche un joker. Regardez l'écran !");
    var h = entete();
    if (!revele) return h + '<div class="attente"><div class="gros joker-roule">🃏</div><div class="centre">Vous avez gagné ce jeu : vous piochez un joker…</div></div>';
    h += '<div class="carte-joker ' + (def.famille || "") + '"><div class="cj-ico">' + def.icone + '</div><div class="cj-nom">' + E(def.nom) + '</div><div class="cj-desc">' + E(def.desc) + '</div></div>';
    if (def.mode === "immediat" && def.cible) {
      var choisi = etat.actions[moi.eid];
      if (choisi || a.applique) return h + (choisi ? '<p class="centre">Cible : <b>' + E(nomEq(choisi)) + '</b></p>' : "") + (a.resultat ? '<p class="centre ok"><b>' + E(a.resultat) + '</b></p>' : "");
      return h + '<p class="centre"><b>Choisissez l\'équipe à qui voler des points :</b></p><div class="cibles">' + Object.keys(etat.equipes).filter(function (e) { return e !== moi.eid; })
        .sort(function (x, y) { return (etat.equipes[x].num || 0) - (etat.equipes[y].num || 0); })
        .map(function (e) { return '<button class="cible-btn" data-action="' + e + '"><span>' + OLY.etiquetteEq(etat.equipes[e]) + '</span></button>'; }).join("") + '</div>';
    }
    var mj = OLY.modeJoker(j.type);
    return h + '<p class="centre"><b>' + E(mj.famille) + '</b><br>' + E(mj.quand) + '</p>' + (a.resultat ? '<p class="centre ok"><b>' + E(a.resultat) + '</b></p>' : "");
  }

  function jokerUtilisable(j) {
    var p = etat.partie || {}, def = OLY.JOKERS[j.type], S = p.jeu && etat.jeux[p.jeu];
    if (def.mode !== "demande") return { ok: false, pourquoi: def.mode === "auto" ? "Se déclenche automatiquement." : "" };
    if (!p.jeu || OLY.JEUX_JOKER_DEMANDE.indexOf(p.jeu) < 0 || p.jeu === OLY.jeuFinal(etat.config) || !S || S.etat !== "en_cours" || !S.equipes[moi.eid])
      return { ok: false, pourquoi: "Utilisable pendant un jeu où toutes les équipes répondent en même temps (pas en finale)." };
    if (j.type === "passe" || j.type === "double" || j.type === "cinquante") {
      if (p.phase !== "question" || etat.repondu[moi.eid]) return { ok: false, pourquoi: "À utiliser pendant une question, avant de répondre." };
      if (j.type !== "cinquante" && (p.mods || {})[j.type] && p.mods[j.type][moi.eid]) return { ok: false, pourquoi: "Déjà activé sur cette question." };
    }
    return { ok: true };
  }
  function vueTray() {
    var mes = OLY.jokersDe(etat.jokers, moi.eid), h = '<div class="tray"><div class="tray-haut"><b>🃏 Vos jokers</b><button class="tray-fermer" data-tray="0">✕</button></div>';
    if (!mes.length) h += '<p class="centre">Aucun joker disponible.</p>';
    mes.forEach(function (j) {
      var def = OLY.JOKERS[j.type], u = jokerUtilisable(j);
      h += '<div class="tray-jk ' + (def.famille || "") + '"><div class="tj-ico">' + def.icone + '</div><div class="tj-txt"><b>' + E(def.nom) + (j.usages > 1 ? " ×" + j.usages : "") + '</b><span>' + E(def.desc) + '</span>' +
        (u.ok ? (def.cible ? (trayCible === j.id ? '<div class="cibles petites">' + Object.keys((etat.jeux[etat.partie.jeu] || {}).equipes || {}).filter(function (e) { return e !== moi.eid; })
              .map(function (e) { return '<button class="cible-btn" data-utiliser="' + j.id + '" data-cible="' + e + '">' + OLY.etiquetteEq(etat.equipes[e] || {}) + '</button>'; }).join("") + '</div>'
              : '<button class="btn-large btn-rose petit" data-choisir="' + j.id + '">Choisir la cible</button>')
            : '<button class="btn-large btn-vert petit" data-utiliser="' + j.id + '">Utiliser maintenant</button>')
          : '<i>' + E(u.pourquoi || "") + '</i>') + '</div></div>';
    });
    if (trayMsg) h += '<p class="centre ok">' + E(trayMsg) + '</p>';
    return h + '</div>';
  }
  function utiliserJoker(jid, cible) {
    var j = etat.jokers[jid], p = etat.partie || {};
    if (!j) return;
    var k = "u" + (j.usages || 1) + "-" + OLY.idUnique().slice(-4);
    db.set("jokersUse/" + jid + "/" + k, { eid: moi.eid, lid: p.lid || null, cible: cible || null, at: TS })
      .then(function () { trayMsg = "Joker envoyé !"; trayCible = null; OLY.vibrer([60, 40, 60]); setTimeout(function () { trayOuvert = false; trayMsg = ""; rendre(true); }, 1200); rendre(true); })
      .catch(function () { trayMsg = "Joker refusé."; rendre(true); });
  }

  /* Après la connexion : saisie des prénoms et noms des étudiants de l'équipe (finale, palmarès) */
  var nomsEnCours = false, nomsErreur = "";
  function nomsAFaire() {
    if (!moi || OLY.CLASSE) return false;
    if (lireLocal("oly_noms_" + moi.eid + "_" + moi.code) && OLY.membres(etat.equipes[moi.eid] || {}).length) return false;
    var p = etat.partie || {};
    if (p.jeu && p.phase !== "fin" && p.phase !== "depart") return false;   /* jamais en plein jeu */
    return true;
  }
  var nomEquipeSaisi = null;
  function vueNoms() {
    var e = etat.equipes[moi.eid] || {}, mb = OLY.membres(e), n = Math.max(1, Number((etat.config || {}).joueurs) || 3), h = "";
    h += '<h1>' + E(OLY.numEq(e)) + '</h1>';
    h += '<label class="champ">Nom de votre équipe<input id="nom-equipe" maxlength="24" autocomplete="off" placeholder="ex. Les Auditeurs" value="' + E(nomEquipeSaisi != null ? nomEquipeSaisi : (e.nomPropose || e.nom || "")) + '"' + (e.nomFixe ? " disabled" : "") + '></label>' +
      (e.nomFixe ? '<p class="note centre">Nom fixé par l\'organisation.</p>' : ((etat.config || {}).nomsLibres === true ? "" : '<p class="note centre">Votre nom s\'affichera à l\'écran après vérification par l\'organisation.</p>'));
    h += '<p class="centre">Entrez le <b>prénom et le nom</b> des ' + n + ' étudiants de votre équipe.<br><span class="note">L\'ordre compte : l\'étudiant 1 joue la 1re manche de la finale, l\'étudiant 2 la 2e, etc.</span></p>';
    for (var i = 0; i < n; i++) h += '<label class="champ">Étudiant ' + (i + 1) + '<input class="nom-etudiant" data-i="' + i + '" maxlength="50" autocomplete="off" placeholder="Prénom Nom" value="' + E(mb[i] || "") + '"></label>';
    if (nomsErreur) h += '<p class="centre ko">' + E(nomsErreur) + '</p>';
    h += '<button class="btn-large btn-rose" id="noms-ok"' + (nomsEnCours ? " disabled" : "") + '>' + (nomsEnCours ? "Enregistrement…" : "Valider") + '</button>';
    return h;
  }
  function brancherNoms() {
    var b = document.getElementById("noms-ok"); if (!b) return;
    b.onclick = function () {
      var l = Array.prototype.map.call(document.querySelectorAll(".nom-etudiant"), function (x) { return x.value.replace(/\s+/g, " ").trim(); });
      var ne = (document.getElementById("nom-equipe") || {}).value; ne = String(ne || "").replace(/\s+/g, " ").trim().slice(0, 24); nomEquipeSaisi = ne;
      if (ne.length < 2) { nomsErreur = "Donnez un nom à votre équipe (2 caractères au moins)."; dernierHTML = ""; rendre(true); return; }
      if (l.some(function (x) { return x.length < 3; })) { nomsErreur = "Remplissez le prénom et le nom de chaque étudiant."; dernierHTML = ""; rendre(true); return; }
      nomsEnCours = true; nomsErreur = ""; dernierHTML = ""; rendre(true);
      var e0 = etat.equipes[moi.eid] || {}, maj = {}; maj["equipes/" + moi.eid + "/membres"] = l;
      /* le nom est proposé à l'organisation (sauf si les noms sont libres) ; un nom fixé par la console ne change plus */
      if (!e0.nomFixe && ne !== e0.nom) {
        if ((etat.config || {}).nomsLibres === true) maj["equipes/" + moi.eid + "/nom"] = ne;
        else maj["equipes/" + moi.eid + "/nomPropose"] = ne;
      }
      var ctl = db.mode === "demo" ? verifierLiaisonDemo(moi.eid) : Promise.resolve();
      ctl.then(function () { return db.update("", maj); })
        .then(function () { ecrireLocal("oly_noms_" + moi.eid + "_" + moi.code, 1); })
        .catch(function () { nomsErreur = "Enregistrement impossible. Réessayez."; })
        .then(function () { nomsEnCours = false; dernierHTML = ""; rendre(true); });
    };
  }
  function rendre(force) {
    if (!moi) return;
    var p = etat.partie || { phase: "lobby" }, html;
    if (!etat.equipes[moi.eid]) { deconnecter(OLY.CLASSE ? "" : "Les équipes ont été recréées. Reconnectez-vous avec votre nouveau code."); return; }
    var vsp = OLY.CLASSE && OLY.classeVueSpeciale ? OLY.classeVueSpeciale() : null;
    if (vsp) { if (force || vsp !== dernierHTML) { dernierHTML = vsp; app.innerHTML = vsp; if (OLY.classeBrancher) OLY.classeBrancher(app); } return; }
    if (nomsAFaire()) {
      var hn = vueNoms();
      if (force || hn !== dernierHTML) { var foc = document.activeElement && document.activeElement.classList.contains("nom-etudiant");
        if (!foc || force) { dernierHTML = hn; app.innerHTML = hn; brancherNoms(); } }
      return;
    }
    if (p.phase === "pause") p = Object.assign({}, p, { jeu: null });
    var S = p.jeu && etat.jeux[p.jeu], J = S && OLY.JEUX[p.jeu], stJ = J && J.statut(S, moi.eid, etat.equipes);
    if (J && !J.perso && S.equipes && !S.equipes[moi.eid]) stJ = { negatif: true, titre: "Hors jeu", texte: "Votre équipe ne participe pas à cette manche. Regardez l'arène." };
    if (J && p.jeu === "pont" && S.equipes && !S.equipes[moi.eid]) stJ = { negatif: true, titre: "Hors jeu", texte: "Le repêchage réunit les équipes éliminées. Regardez l'arène !" };
    if (p.phase === "presentation") html = vuePresentationTel(p);
    else if (J && p.phase === "action" && p.action && p.action.type === "joker") html = vueJokerTirage(p);
    else if (J && p.phase === "compte") html = vueAttente("Attention…", J.nom + " commence !");
    else if (J && p.jeu === "carrousel" && p.phase === "carrousel_tour") html = vueAttente("🎠 Manche " + (p.manche || 1) + " / " + (p.manches || 1), "Le carrousel tourne… " + (p.salles || "?") + " salles de " + (p.parSalle || "?") + " équipes. Dès que la question tombe : répondez juste et vite pour entrer dans une salle !");
    else if (J && p.jeu === "carrousel" && p.phase === "carrousel_bilan") {
      var plC = J.placeCourante(S, moi.eid);
      html = vueAttente("Fin de la manche " + (p.manche || 1), plC ? "Votre équipe était dans la salle " + (plC.salle + 1) + " : +" + J.pointsSalle(S, plC.salle) + " points. Total : " + Math.round(J.score(S.equipes[moi.eid] || {}, S)) + " pts." : "Votre équipe n'a pas trouvé de salle : 0 point sur cette manche.", !plC);
    }
    else if (J && stJ && (p.phase !== "revelation" || !((etat.resultats[p.lid] || {}).equipes || {})[moi.eid])) html = vueAttente(stJ.titre, stJ.texte, stJ.negatif);
    else if (J && p.phase === "depart") html = vueAttente(OLY.titreJeu(p.jeu) || J.nom, (OLY.titreJeu(p.jeu) ? J.nom + " — " : "") + "préparez-vous, regardez l'écran.");
    else if (J && p.phase === "fin") html = vueAttente("Fin du jeu", J.nom + " est terminé." + (J.aScore && OLY.bonusFin(p.jeu, S)[moi.eid] ? " Vous avez fini le jeu : bonus de fin +" + OLY.bonusFin(p.jeu, S)[moi.eid] + " !" : "") + " Regardez l'écran.");
    else if (J && p.jeu === "pont" && p.phase === "pont") html = vuePontTel(S);
    else if (J && p.jeu === "inseparables" && (p.phase === "insep_q" || p.phase === "insep_rev")) html = vueInsep(p, S);
    else if (J && p.jeu === "carrousel" && p.phase === "carrousel_rythme") html = vueCarrTel(S, p);
    else if (J && p.jeu === "indices" && !S.equipes[moi.eid]) html = vueAttente("Hors jeu", "Votre équipe ne joue pas ce tour. Regardez l'arène !", true);
    else if (J && p.jeu === "indices" && p.phase === "indices") html = vueIndicesTel(S, p);
    else if (J && p.jeu === "indices" && p.phase === "indices_rev") html = vueIndicesRevTel(S);
    else if (J && p.phase === "action") html = vueAction(p, S, J);
    else if (J && p.jeu === "sablier" && p.phase === "question") html = vueSablier(p, S);
    else if (J && p.jeu === "face" && p.phase === "question") html = vueFaceQ(p, S);
    else if (J && p.jeu === "face" && p.phase === "revelation") html = vueFaceRev(p, S);
    else if (J && p.jeu === "face" && p.phase === "face_intro") html = vueAttente(p.mortSubite ? "⚖️ Mort subite" : "Manche " + (p.manche || 1), p.mortSubite ? "La première bonne réponse gagne la finale. Préparez-vous à buzzer !" : "Passez le téléphone à l'étudiant n°" + (p.manche || 1) + " de votre équipe. Préparez-vous à buzzer !");
    else if (J && p.jeu === "face" && p.phase === "face_annonce") html = vueAttente("Question n°" + (p.numero || 1), "Regardez l'écran… préparez-vous à buzzer !");
    else if (J && p.jeu === "face" && p.phase === "face_manche") html = vueAttente(p.mortSubite ? "Égalité !" : "Fin de la manche " + (p.manche || 1), p.mortSubite ? "Mort subite en préparation. Regardez l'écran." : "Préparez l'étudiant n°" + ((p.manche || 1) + 1) + ".");
    else if (p.phase === "question" || p.phase === "cloture") html = vueQuestion();
    else if (p.phase === "revelation") html = vueRevelation();
    else if (p.phase === "classement") html = vueAttente("Classement", "Regardez l'écran de l'arène.");
    else if (p.phase === "elimination") html = vueEliminationTel(p);
    else if (p.phase === "tournoi") html = vueTournoiTel();
    else if (p.phase === "message") html = vueAttente(p.message || "Pause", p.sousMessage || "");
    else if (p.phase === "pause") html = entete() + '<div class="attente"><div class="gros" style="color:var(--or)">PAUSE</div><div class="centre">' + E(p.raison || "") + '</div><div class="gros" style="font-size:40px" id="tpause"></div><div class="centre">Gardez ce téléphone connecté.</div></div>';
    else html = vueAttente("Prêts ?", "Vous êtes connectés. La partie va commencer.");
    if (trayOuvert) html += vueTray();
    if (OLY.CLASSE && OLY.classeBandeau) html = OLY.classeBandeau() + html;
    if (html === dernierHTML && !force) return;
    var focusInd = document.activeElement && document.activeElement.id === "ind-saisie";
    /* Les Inséparables : tous les membres répondent, même les téléphones « spectateurs » */
    app.classList.toggle("spectateur", !!moi.spectateur && !(p.jeu === "inseparables" && (p.phase === "insep_q" || p.phase === "insep_rev")));
    dernierHTML = html; app.innerHTML = html; envoyerMiroir(); if (OLY.CLASSE && OLY.classeBrancher) OLY.classeBrancher(app);
    var si = document.getElementById("ind-saisie");
    if (si) {
      if (focusInd) { si.focus(); try { si.setSelectionRange(si.value.length, si.value.length); } catch (e) {} }
      si.oninput = function () { indSaisie.texte = si.value; var b = document.getElementById("ind-valider"); if (b) b.disabled = !si.value.trim(); };
      si.onkeydown = function (ev) { if (ev.key === "Enter" && si.value.trim()) { indSaisie.texte = si.value; indConfirm = true; rendre(true); } };
    }
    var bv = document.getElementById("ind-valider"); if (bv) bv.onclick = function () { if (si && si.value.trim()) { indSaisie.texte = si.value; indConfirm = true; rendre(true); } };
    var bo = document.getElementById("ind-oui"); if (bo) bo.onclick = envoyerIndice;
    var sb = document.getElementById("secu-btn"); if (sb) sb.onclick = function () { secuConfirm = true; rendre(true); };
    var so = document.getElementById("secu-oui"); if (so) so.onclick = envoyerSecu;
    var sn = document.getElementById("secu-non"); if (sn) sn.onclick = function () { secuConfirm = false; rendre(true); };
    var bn = document.getElementById("ind-non"); if (bn) bn.onclick = function () { indConfirm = false; rendre(true); setTimeout(function () { var x = document.getElementById("ind-saisie"); if (x) x.focus(); }, 30); };
    Array.prototype.forEach.call(app.querySelectorAll("[data-aide]"), function (b) {
      b.onclick = function () {
        if (!moi) return;
        if (aideEnCours) {
          if (confirm("Annuler votre demande d'assistance ?")) db.set("surveillance/" + moi.eid + "/aide", null);
          return;
        }
        if (confirm("Appeler un membre de l'organisation ? Quelqu'un viendra vous voir.")) db.set("surveillance/" + moi.eid + "/aide", db.TS).catch(function () { alert("La demande n'a pas pu être envoyée. Levez la main !"); });
      };
    });
    Array.prototype.forEach.call(app.querySelectorAll("[data-tray]"), function (b) {
      b.onclick = function () { trayOuvert = b.getAttribute("data-tray") === "1"; trayCible = null; trayMsg = ""; rendre(true); };
    });
    Array.prototype.forEach.call(app.querySelectorAll("[data-choisir]"), function (b) {
      b.onclick = function () { trayCible = b.getAttribute("data-choisir"); rendre(true); };
    });
    Array.prototype.forEach.call(app.querySelectorAll("[data-utiliser]"), function (b) {
      b.onclick = function () { utiliserJoker(b.getAttribute("data-utiliser"), b.getAttribute("data-cible")); };
    });
    Array.prototype.forEach.call(app.querySelectorAll(".tel-option"), function (b) {
      b.onclick = function () { if (b.getAttribute("data-insep")) return envoyerInsep(b.getAttribute("data-insep")); if (b.getAttribute("data-pont")) return envoyerPont(b.getAttribute("data-pont")); if (b.getAttribute("data-carr")) return envoyerCarr(b.getAttribute("data-carr")); selection = b.getAttribute("data-l"); rendre(true); };
    });
    var v = document.getElementById("valider"); if (v) v.onclick = envoyer;
    Array.prototype.forEach.call(app.querySelectorAll("[data-direct]"), function (b) {
      b.onclick = function () { selection = b.getAttribute("data-direct"); envoyer(); };
    });
    Array.prototype.forEach.call(app.querySelectorAll("[data-action]"), function (b) {
      b.onclick = function () { envoyerAction(b.getAttribute("data-action")); };
    });
    tic();
  }

  function tic() {
    var el = document.getElementById("tchrono"), p = etat.partie;
    if (!p) return;
    if (p.phase === "elimination" && moi) rendre();
    if (p.phase === "pont" && moi && el) {
      var Qp = ((etat.jeux.pont || {}).q || {})[moi.eid];
      if (Qp && typeof Qp.debut === "number") el.textContent = Math.max(0, Math.ceil((Qp.debut + Qp.dureeMs - db.now()) / 1000)) + " s";
    }
    if (p.phase === "carrousel_rythme" && moi) {
      var Qc = ((etat.jeux.carrousel || {}).q || {})[moi.eid], ta = document.getElementById("tattente");
      if (Qc && el && typeof Qc.debut === "number") { var rc = Math.max(0, Qc.debut + Qc.dureeMs - db.now()); el.textContent = Math.ceil(rc / 1000) + " s"; el.className = "tel-chrono" + (rc < 5000 ? " urgent" : ""); }
      if (Qc && ta && Qc.attenteFin) ta.textContent = Math.max(0, Math.ceil((Qc.attenteFin - db.now()) / 1000)) + " s";
    }
    if (p.phase === "indices" && el) {
      var Ci = (etat.jeux.indices || {}).courant || {}, li = OLY.dernierIndiceA(Ci);
      if (typeof li === "number") el.textContent = Math.max(0, Math.ceil((li + (Number(OLY.cfgJeu("indices", etat.jeux.indices).dureeIndice) || 60) * 1000 - db.now()) / 1000)) + " s";
    }
    var r = p.phase === "question" || p.phase === "insep_q" ? OLY.restantMs(p) : 0;
    if (p.phase === "insep_q" && el) {
      r = OLY.restantMs(p);
      if (r <= 0 && document.querySelector("[data-insep]") && reRendu !== "i" + p.lid) { reRendu = "i" + p.lid; setTimeout(function () { rendre(true); }, 0); }
    }
    if (p.phase === "action" && p.action && p.action.debut) r = Math.max(0, p.action.debut + p.action.dureeMs - db.now());
    var tp = document.getElementById("tpause");
    if (tp && p.phase === "pause" && p.debut) { var rp = p.debut + p.dureeMs - db.now(); tp.textContent = rp > 0 ? OLY.formatMinutes(rp) : "Reprise…"; }
    var bz = document.getElementById("buzzer");
    if (bz && p.action && p.action.debut) {
      var lu = p.action.debut + (p.action.lectureMs || 0) - db.now();
      bz.disabled = lu > 0 || actionEnCours; bz.textContent = lu > 0 ? "Lisez… " + Math.ceil(lu / 1000) : "BUZZ";
    }
    var ts = document.getElementById("tsab");
    if (ts && p.sablier && p.sablier.fin) { var rs = Math.max(0, p.sablier.fin - db.now()); ts.textContent = "⏳ " + OLY.formatMinutes(rs); ts.className = "tel-chrono" + (rs < 15000 ? " urgent" : ""); }
    if (p.phase === "question" && p.effets && p.effets.brouillard && p.effets.brouillard[moi && moi.eid] && document.querySelector(".brouillard") && db.now() >= p.debut + 5000 && reRendu !== "b" + p.lid) { reRendu = "b" + p.lid; setTimeout(function () { rendre(true); }, 0); }
    if (!el || p.phase === "pont" || p.phase === "indices" || p.phase === "carrousel_rythme") return;
    el.textContent = r > 0 ? Math.ceil(r / 1000) + " s" : "";
    el.className = "tel-chrono" + (r < 5000 ? " urgent" : "");
    if (r <= 0 && p.phase === "question" && p.jeu !== "face" && p.jeu !== "sablier" && !etat.repondu[moi && moi.eid] && document.querySelector(".tel-option") && reRendu !== "t" + p.lid) {
      reRendu = "t" + p.lid; setTimeout(function () { rendre(true); }, 0);
    }
  }
  var reRendu = "";
  setInterval(tic, 250);

  /* ------------------------------------------------- Surveillance (jury) */
  var CLE_SURV = "oly_surv_sortie", miroirMinuteur = null, miroirDernier = 0, miroirEnvoye = "";
  function envoyerMiroir() {
    if (!moi || moi.spectateur || miroirMinuteur) return;
    var attente = Math.max(0, 700 - (Date.now() - miroirDernier));
    miroirMinuteur = setTimeout(function () {
      miroirMinuteur = null; miroirDernier = Date.now();
      if (!moi) return;
      var h = app.innerHTML;
      if (h.length > 38000) h = h.slice(0, 38000);
      if (h === miroirEnvoye) return;
      miroirEnvoye = h;
      db.update("surveillance/" + moi.eid, { miroir: h, miroirAt: TS }).catch(function () {});
    }, attente);
  }
  function contexte() {
    var p = etat.partie || {};
    return { jeu: p.jeu || "", phase: p.phase || "", lid: p.lid || "", numero: p.numero || 0, q: p.phase === "question" || p.phase === "action" };
  }
  function sortir() {
    if (!moi || moi.spectateur || lireLocal(CLE_SURV)) return;
    var c = contexte(), s = { eid: moi.eid, debut: db.now(), ctx: c };
    ecrireLocal(CLE_SURV, s);
    db.update("surveillance/" + moi.eid, { etat: "dehors", depuis: TS, enQuestion: c.q, ctxJeu: c.jeu, ctxNumero: c.numero }).catch(function () {});
  }
  function revenir() {
    var s = lireLocal(CLE_SURV);
    if (!s) return;
    ecrireLocal(CLE_SURV, null);
    if (!moi || s.eid !== moi.eid) return;
    var d = Math.max(0, db.now() - s.debut), p = etat.partie || {};
    var q = !!s.ctx.q || (!!p.lid && p.lid !== s.ctx.lid && (p.phase === "question" || p.phase === "cloture" || p.phase === "revelation"));
    db.get("surveillance/" + moi.eid).then(function (v) {
      v = v || {};
      var maj = { etat: "dedans", depuis: TS, enQuestion: false };
      if (d >= 1000) {
        maj.sorties = (Number(v.sorties) || 0) + 1;
        maj.dehorsMs = (Number(v.dehorsMs) || 0) + d;
        if (q) maj.sortiesQ = (Number(v.sortiesQ) || 0) + 1;
        maj["log/" + OLY.idUnique()] = { debut: s.debut, duree: d, jeu: s.ctx.jeu || p.jeu || "", numero: s.ctx.numero || p.numero || 0, q: q };
      }
      return db.update("surveillance/" + moi.eid, maj);
    }).catch(function () {});
  }
  document.addEventListener("visibilitychange", function () { if (document.hidden) sortir(); else { revenir(); garderEcran(); } });
  window.addEventListener("pagehide", sortir);
  window.addEventListener("pageshow", function () { if (!document.hidden) revenir(); });

  /* Garder l'écran allumé (évite les fausses « sorties » dues à la mise en veille) */
  var verrouEcran = null;
  function garderEcran() {
    try {
      if (!moi || verrouEcran || !navigator.wakeLock || document.hidden) return;
      navigator.wakeLock.request("screen").then(function (v) { verrouEcran = v; v.addEventListener("release", function () { verrouEcran = null; }); }).catch(function () {});
    } catch (e) {}
  }
  document.addEventListener("click", garderEcran);

  /* Accès pour le Mode Classe (classe-telephone.js) */
  OLY.telephone = { connecte: connecte, deconnecter: function (m) { deconnecter(m); }, moi: function () { return moi; }, etat: etat,
    rendre: function (f) { if (moi) rendre(f); else vueConnexion(); } };

  /* ------------------------------------------------------------ Écoutes */
  db.ready().then(function () {
    var premier = true;
    db.on("config", function (v) {
      etat.config = v;
      document.getElementById("marque").innerHTML = OLY.htmlEntete(v);
      if (!moi) vueConnexion(); else rendre();
    });
    db.on("resultats", function (v) { etat.resultats = v || {}; rendre(); });
    db.on("jeux", function (v) { etat.jeux = v || {}; rendre(); });
    db.on("jokers", function (v) { etat.jokers = v || {}; rendre(); });
    db.on("presentations", function (v) { etat.pres = v || {}; rendre(); });
    db.on("equipes", function (v) {
      etat.equipes = v || {};
      if (premier) {
        premier = false;
        if (OLY.CLASSE) { if (OLY.classeDemarrer) OLY.classeDemarrer(); else vueConnexion(); return; }
        /* connexion par QR code : equipe.html?e=<équipe>&c=<code> */
        var prm = new URLSearchParams(location.search), qe = prm.get("e"), qc = prm.get("c");
        if (qe && qc) {
          try { history.replaceState(null, "", location.pathname); } catch (e) {}
          var dejaLa = lireLocal(CLE_LOCALE);
          if (dejaLa && dejaLa.eid === qe && etat.equipes[qe]) { connecte(qe, dejaLa.code); return; }
          if (etat.equipes[qe]) {
            app.innerHTML = '<div class="attente"><div class="gros">⏳</div><div class="centre">Connexion de l\'équipe ' + E(OLY.numEq(etat.equipes[qe])) + '…</div></div>';
            ecrireLocal("oly_derniere_equipe", qe);
            rejoindre(qe, qc).then(function () { connecte(qe, qc); }).catch(function () { vueConnexion("Ce QR code ne correspond plus à votre équipe : saisissez le code de votre carte."); });
            return;
          }
        }
        var sauve = lireLocal(CLE_LOCALE);
        if (sauve && etat.equipes[sauve.eid]) { connecte(sauve.eid, sauve.code); return; }
        vueConnexion();
        return;
      }
      if (!moi) { if (!document.getElementById("code") || !document.getElementById("choix-equipe")) vueConnexion(); }
      else rendre();
    });
    db.on("partie", function (v) {
      if (v && moi) {   /* vibrations (Android) aux moments importants */
        var k = (v.phase || "") + (v.lid || "") + (v.action ? v.action.cle : "");
        if (!vibresVues[k]) {
          vibresVues[k] = 1;
          if (v.repondant === moi.eid || (v.action && v.action.type === "joker" && v.action.joker && v.action.joker.eid === moi.eid) ||
              (v.sablier && v.sablier.eid === moi.eid && v.phase === "action") || (v.effets && v.effets.gel && v.effets.gel[moi.eid])) OLY.vibrer([120, 60, 120]);
        }
      }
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
