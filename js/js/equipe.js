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
    dernierHTML = ""; miroirEnvoye = ""; rendre();
    if (!document.hidden) { if (lireLocal(CLE_SURV)) revenir(); else db.update("surveillance/" + eid, { etat: "dedans", depuis: TS }).catch(function () {}); garderEcran(); }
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
  function nomEq(eid) { var e = etat.equipes[eid] || {}; return OLY.num3(e.num || 0) + " " + (e.nom || ""); }
  function vueAction(p, S, J) {
    var a = p.action, deja = etat.actions[moi.eid], h = entete() + '<div class="tel-chrono" id="tchrono"></div>';
    if (a.type === "cible") {
      h += '<h1>Qui attaquez-vous ?</h1><p class="centre">Prochaine question : <b>' + E(a.module || "Finance") + '</b> · niveau ' + E(a.niveau) + '</p>';
      if (deja) return h + '<div class="attente"><div class="gros" style="font-size:40px">' + (deja === "aucune" ? "Pas d'attaque" : "⚔ " + E(nomEq(deja))) + '</div><div class="centre">Cible enregistrée — la question arrive</div></div>';
      return h + '<div class="cibles">' + Object.keys(S.equipes).filter(function (e) { return e !== moi.eid; })
        .sort(function (x, y) { return ((etat.equipes[x] || {}).num || 0) - ((etat.equipes[y] || {}).num || 0); })
        .map(function (e) { return '<button class="cible-btn" data-action="' + e + '"' + (actionEnCours ? " disabled" : "") + '><b>' + OLY.num3((etat.equipes[e] || {}).num || 0) + '</b><span>' + E((etat.equipes[e] || {}).nom || "") + '</span><i>' + ((S.equipes[e] || {}).points || 0) + ' pts</i></button>'; }).join("") +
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
    var cle = p.action.cle, eid = moi.eid, v = p.action.type === "mise" ? Number(valeur) : p.action.type === "buzz" ? TS : valeur;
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
  function vueFaceQ(p, S) {
    var q = p.question || {}, h = entete() + '<div class="tel-chrono" id="tchrono"></div><div class="tel-q-texte">' + E(q.texte || "") + '</div>';
    if (p.repondant !== moi.eid) return h + '<div class="attente" style="flex:0"><div class="gros" style="font-size:34px">' + E(nomEq(p.repondant)) + ' répond…</div>' +
      (p.chance === 1 ? '<div class="centre">Si elle se trompe, la main passe à vous !</div>' : "") + '</div>';
    if (etat.repondu[moi.eid]) return h + '<div class="attente" style="flex:0"><div class="gros" style="font-size:34px">Réponse envoyée</div></div>';
    return h + '<p class="centre"><b>' + (p.chance === 2 ? "La main passe : à vous !" : "Vous avez la main !") + '</b></p>' + boutonsOptions(q);
  }
  function vueFaceRev(p, S) {
    var q = p.question || {}, h = entete() + '<div class="attente">';
    if (p.gagnantQ === moi.eid) h += '<div class="verdict juste">Point pour vous !</div>';
    else if (p.gagnantQ) h += '<div class="verdict faux">Point pour l\'adversaire</div>';
    else h += '<div class="verdict">Personne ne marque</div>';
    return h + '<div class="centre">Bonne réponse : <b>' + E(p.reponse) + ' — ' + E((q.options || {})[p.reponse] || "") + '</b></div></div>';
  }

  /* ------------------------------------------------------------- Rendus */
  function entete() {
    var eq = etat.equipes[moi.eid] || {};
    var total = OLY.totaux(etat.equipes, etat.resultats, etat.jeux)[moi.eid] || 0;
    var p = etat.partie || {}, S = p.jeu && etat.jeux[p.jeu], info = "";
    if (S && S.equipes && S.equipes[moi.eid]) info = OLY.JEUX[p.jeu].entete(S, moi.eid, etat.equipes);
    var mesJk = OLY.jokersDe(etat.jokers, moi.eid), md = (p.mods || {});
    var etatsJk = (md.double && md.double[moi.eid] ? '<span class="jk-actif">✖️2 activé</span>' : "") + (md.passe && md.passe[moi.eid] ? '<span class="jk-actif">⏭️ passe activée</span>' : "");
    return '<div class="tel-entete"><div class="num">' + OLY.num3(eq.num || 0) + '</div>' +
      (mesJk.length ? '<button class="btn-jokers" data-tray="1">🃏 ' + mesJk.length + '</button>' : "") +
      '<div class="nom">' + E(eq.nom || "") + '<br><b>' + (info ? E(info) : total + ' pts') + '</b></div></div>' + etatsJk;
  }

  function vueAttente(titre, texte, negatif) {
    return entete() + '<div class="attente"><div class="gros' + (negatif ? " negatif" : "") + '">' + E(titre) + '</div><div class="centre">' + E(texte || "") + '</div></div>';
  }

  function vuePresentationTel(p) {
    var l = OLY.diaposEnCours(p, etat.pres, etat.config), i = Math.max(0, Math.min(l.length - 1, Number(p.diapo) || 0)), d = l[i] || {};
    var tete = p.type === "regles" ? "📖 Règles — " + ((OLY.JEUX[p.jeuP] || {}).nom || "") : "🎬 Présentation";
    var eq = etat.equipes[moi.eid] || {}, corps;
    if (d.type === "connexion") corps = '<div class="gros">✅ Connectés</div><div class="centre">Équipe ' + OLY.num3(eq.num || 0) + ' — gardez cette page ouverte jusqu\'à la fin.</div>';
    else if (d.type === "jokers") corps = '<div class="tp-titre">' + E(d.titre || "") + '</div><ul class="tp-liste">' + Object.keys(OLY.JOKERS).map(function (k) { return '<li>' + OLY.JOKERS[k].icone + ' <b>' + E(OLY.JOKERS[k].nom) + '</b> — ' + E(OLY.JOKERS[k].desc) + '</li>'; }).join("") + '</ul>';
    else corps = '<div class="tp-titre ' + (d.type === "eviter" ? "ko" : d.type === "faire" ? "ok" : "") + '">' + (d.type === "faire" ? "✅ " : d.type === "eviter" ? "⛔ " : "") + E(d.titre || "") + '</div>' +
      (d.sous ? '<div class="centre">' + E(d.sous) + '</div>' : "") +
      ((d.lignes || []).length && d.type !== "titre" && d.type !== "pret" ? '<ul class="tp-liste">' + d.lignes.map(function (x) { return '<li>' + E(x) + '</li>'; }).join("") + '</ul>' : "");
    return entete() + '<div class="tel-pres"><div class="tp-tete">' + E(tete) + ' <span class="note">' + (i + 1) + '/' + l.length + '</span></div>' + corps +
      '<div class="note centre" style="margin-top:14px">Regardez l\'écran de l\'arène et écoutez les explications.</div></div>';
  }

  function vueQuestion() {
    var p = etat.partie, q = p.question || {}, deja = etat.repondu[moi.eid];
    var monChoix = lireLocal("oly_choix_" + p.lid + "_" + moi.eid);
    var ouvert = p.phase === "question" && OLY.restantMs(p) > 0 && !deja;
    var ef = p.effets || {}, cache5050 = (p.cinquante || {})[moi.eid] || [];
    if (ef.gel && ef.gel[moi.eid] && !deja) return entete() + '<div class="attente gel"><div class="gros">❄️ GELÉS</div><div class="centre">Une équipe vous a lancé le joker Gel : vous ne pouvez pas répondre à cette question.</div></div>';
    if (ef.brouillard && ef.brouillard[moi.eid] && p.phase === "question" && db.now() < p.debut + 5000)
      return entete() + '<div class="attente brouillard"><div class="gros">🌫️</div><div class="centre">Brouillard ! La question apparaît dans quelques secondes…</div></div>';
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
    h += '<div class="tel-options">' + Object.keys(q.options || {}).filter(function (L) { return cache5050.indexOf(L) < 0; }).map(function (L) {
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
    if (r && r.double) h += '<div class="centre jk-actif">✖️2 Joker Double appliqué !</div>';
    if (r && r.neutre) h += '<div class="centre jk-actif">⏭️ Joker Passe : aucune pénalité</div>';
    if (r && r.maudit) h += '<div class="centre ko">☠️ La malédiction double votre pénalité</div>';
    if (r && r.gele) h += '<div class="centre">❄️ Vous étiez gelés sur cette question</div>';
    h += '<div class="centre">Bonne réponse : <b>' + E(p.reponse) + ' — ' + E((q.options || {})[p.reponse] || "") + '</b></div></div>';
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
      if (choisi) return h + '<p class="centre">Cible : <b>' + E(nomEq(choisi)) + '</b></p>';
      return h + '<p class="centre"><b>Choisissez l\'équipe à qui voler des points :</b></p><div class="cibles">' + Object.keys(etat.equipes).filter(function (e) { return e !== moi.eid; })
        .sort(function (x, y) { return (etat.equipes[x].num || 0) - (etat.equipes[y].num || 0); })
        .map(function (e) { return '<button class="cible-btn" data-action="' + e + '"><b>' + OLY.num3(etat.equipes[e].num || 0) + '</b><span>' + E(etat.equipes[e].nom || "") + '</span></button>'; }).join("") + '</div>';
    }
    return h + '<p class="centre">' + (def.mode === "immediat" ? "L'effet s'applique tout de suite." : def.mode === "auto" ? "Il se déclenchera automatiquement au bon moment." : "Utilisez-le quand vous voulez, avec le bouton 🃏 en haut de l'écran.") + '</p>';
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
              .map(function (e) { return '<button class="cible-btn" data-utiliser="' + j.id + '" data-cible="' + e + '"><b>' + OLY.num3((etat.equipes[e] || {}).num || 0) + '</b></button>'; }).join("") + '</div>'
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

  function rendre(force) {
    if (!moi) return;
    var p = etat.partie || { phase: "lobby" }, html;
    if (!etat.equipes[moi.eid]) { deconnecter("Les équipes ont été recréées. Reconnectez-vous avec votre nouveau code."); return; }
    if (p.phase === "pause") p = Object.assign({}, p, { jeu: null });
    var S = p.jeu && etat.jeux[p.jeu], J = S && OLY.JEUX[p.jeu], stJ = J && J.statut(S, moi.eid, etat.equipes);
    if (J && !J.perso && S.equipes && !S.equipes[moi.eid]) stJ = { negatif: true, titre: "Hors jeu", texte: "Votre équipe ne participe pas à cette manche. Regardez l'arène." };
    if (p.phase === "presentation") html = vuePresentationTel(p);
    else if (J && p.phase === "action" && p.action && p.action.type === "joker") html = vueJokerTirage(p);
    else if (J && p.phase === "compte") html = vueAttente("Attention…", J.nom + " commence !");
    else if (J && stJ && (p.phase !== "revelation" || !((etat.resultats[p.lid] || {}).equipes || {})[moi.eid])) html = vueAttente(stJ.titre, stJ.texte, stJ.negatif);
    else if (J && p.phase === "depart") html = vueAttente(J.num ? "Jeu " + J.num : J.nom, (J.num ? J.nom + " — " : "") + "préparez-vous, regardez l'écran.");
    else if (J && p.phase === "fin") html = vueAttente("Fin du jeu", J.nom + " est terminé." + (J.aScore && OLY.bonusFin(p.jeu, S)[moi.eid] ? " Vous avez fini le jeu : bonus de fin +" + OLY.bonusFin(p.jeu, S)[moi.eid] + " !" : "") + " Regardez l'écran.");
    else if (J && p.phase === "action") html = vueAction(p, S, J);
    else if (J && p.jeu === "sablier" && p.phase === "question") html = vueSablier(p, S);
    else if (J && p.jeu === "face" && p.phase === "question") html = vueFaceQ(p, S);
    else if (J && p.jeu === "face" && p.phase === "revelation") html = vueFaceRev(p, S);
    else if (J && p.jeu === "face" && p.phase === "face_intro") html = vueAttente("Duel !", "Préparez-vous à buzzer. Regardez l'écran.");
    else if (J && p.jeu === "face" && p.phase === "face_fin") html = vueAttente(p.vainqueur === moi.eid ? "Victoire !" : "Duel perdu", p.vainqueur === moi.eid ? "Vous remportez le duel." : "Bravo pour ce duel.", p.vainqueur !== moi.eid);
    else if (J && p.jeu === "face" && p.phase === "face_attente") html = vueAttente("Pause", "Prochain duel dans un instant.");
    else if (p.phase === "question" || p.phase === "cloture") html = vueQuestion();
    else if (p.phase === "revelation") html = vueRevelation();
    else if (p.phase === "classement") html = vueAttente("Classement", "Regardez l'écran de l'arène.");
    else if (p.phase === "message") html = vueAttente(p.message || "Pause", p.sousMessage || "");
    else if (p.phase === "pause") html = entete() + '<div class="attente"><div class="gros" style="color:var(--or)">PAUSE</div><div class="centre">' + E(p.raison || "") + '</div><div class="gros" style="font-size:40px" id="tpause"></div><div class="centre">Gardez ce téléphone connecté.</div></div>';
    else html = vueAttente("Prêts ?", "Vous êtes connectés. La partie va commencer.");
    if (trayOuvert) html += vueTray();
    if (html === dernierHTML && !force) return;
    dernierHTML = html; app.innerHTML = html; envoyerMiroir();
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
      b.onclick = function () { selection = b.getAttribute("data-l"); rendre(true); };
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
    var r = p.phase === "question" ? OLY.restantMs(p) : 0;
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
    if (!el) return;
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
    if (!moi || miroirMinuteur) return;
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
    if (!moi || lireLocal(CLE_SURV)) return;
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
