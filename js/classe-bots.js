/* =========================================================================
   MODE CLASSE — étudiants virtuels (pour tester une séance sans la classe)
   - se connectent comme des étudiants (choix du nom dans la liste)
   - forment leurs groupes en mode groupes
   - quand leur téléphone est « répondant », leur équipe joue automatiquement
   À ouvrir dans le même navigateur que la console (page « 🤖 Équipes virtuelles »).
   ========================================================================= */
(function () {
  "use strict";
  if (!OLY.CLASSE) return;
  var db = OLY.db, E = OLY.echap, TS = db.TS;
  var $ = function (id) { return document.getElementById(id); };
  var C = { seance: null, presences: {}, groupes: {}, affect: {} };
  var CLE = "oly_cl_bots", RG = Object.assign({ auto: true, nb: 10 }, lire() || {});
  var API = OLY.botsAPI;
  if (API && !API.R.actives) { API.R.actives = {}; API.sauver(); }

  function lire() { try { return JSON.parse(localStorage.getItem(CLE)); } catch (e) { return null; } }
  function sauver() { try { localStorage.setItem(CLE, JSON.stringify(RG)); } catch (e) {} }
  /* Les Inséparables : chaque étudiant virtuel répond à SA question (environ 8 fois sur 10 juste) */
  var insepPlan = {};
  function insepBots() {
    var et = API && API.etat; if (!RG.auto || !et) return;
    var p = et.partie || {}, S = (et.jeux || {}).inseparables;
    if (p.jeu !== "inseparables" || p.phase !== "insep_q" || !S || !S.q) return;
    bots().forEach(function (u) {
      var Q = S.q[u]; if (!Q || Q.lid !== p.lid || insepPlan[p.lid + u]) return;
      insepPlan[p.lid + u] = 1;
      var q = et.questions[Q.qid] || {}, opts = Object.keys((Q.question || {}).options || {});
      setTimeout(function () {
        var pp = API.etat.partie || {};
        if (pp.lid !== p.lid || pp.phase !== "insep_q" || Math.random() < 0.04) return;
        var faux = opts.filter(function (L) { return L !== q.reponse; });
        var ch = (Math.random() < 0.8 && opts.indexOf(q.reponse) >= 0) || !faux.length ? q.reponse : faux[Math.floor(Math.random() * faux.length)];
        db.set("insepRep/" + p.lid + "/" + u, { choix: ch, at: TS }).catch(function () {});
      }, 1200 + Math.random() * Math.min(15000, Math.max(2000, (p.dureeMs || 20000) * 0.55)));
    });
  }
  function estBot(u) { return String(u).indexOf("bot-") === 0; }
  function bots() { return Object.keys(C.presences).filter(function (u) { return estBot(u) && C.presences[u]; }); }
  function liste() { return (C.seance && C.seance.liste) || {}; }
  function membres(g) { return Object.keys(C.presences).filter(function (u) { return C.presences[u] && C.presences[u].groupe === g; }); }

  /* ------------------------------------------------------------- interface */
  var carte = document.createElement("section");
  carte.className = "carte bt-reglages"; carte.id = "cl-bots";
  carte.innerHTML = '<h3 style="margin-top:0">🎓 Étudiants virtuels — Mode Classe</h3>' +
    '<div id="clb-etat" class="note"></div>' +
    '<div class="rangee"><label class="champ">Nombre d\'étudiants virtuels à connecter <input type="number" id="clb-nb" min="1" max="80" style="width:80px"></label>' +
    '<button class="btn btn-vert" id="clb-connecter">➕ Connecter</button><button class="btn btn-danger" id="clb-retirer">➖ Retirer tous les étudiants virtuels</button></div>' +
    '<label class="note"><input type="checkbox" id="clb-auto"> faire jouer automatiquement les équipes dont le téléphone répondant est virtuel</label>' +
    '<p class="note">Les étudiants virtuels prennent des noms de la liste qui ne sont pas encore connectés. En mode groupes, ils créent et rejoignent des groupes tout seuls. ' +
    'Vous pouvez mélanger : de vrais téléphones (ou des onglets « Étudiant ») et des étudiants virtuels. Réglez leur niveau avec les curseurs ci-dessous.</p>';
  var page = $("bots");
  if (page) page.insertBefore(carte, page.querySelector(".bt-reglages"));
  $("clb-nb").value = RG.nb; $("clb-auto").checked = !!RG.auto;
  $("clb-nb").onchange = function () { RG.nb = Math.max(1, Number(this.value) || 1); sauver(); };
  $("clb-auto").onchange = function () { RG.auto = this.checked; sauver(); synchroJeu(true); };

  $("clb-connecter").onclick = function () {
    var S = C.seance;
    if (!S || !S.ouverte) { alert("Ouvrez d'abord une séance dans la console (onglet 🎓 Classe)."); return; }
    var pris = {}; Object.keys(C.presences).forEach(function (u) { if (C.presences[u]) pris[C.presences[u].mat] = 1; });
    var libres = Object.keys(liste()).filter(function (m) { return !pris[m]; });
    if (!libres.length) { alert("Tous les étudiants de la liste sont déjà connectés."); return; }
    libres = libres.sort(function () { return Math.random() - 0.5; }).slice(0, Math.max(1, Number(RG.nb) || 1));
    var m = {};
    libres.forEach(function (mat) { m["presences/bot-" + mat] = { mat: mat, vu: TS }; });
    db.update("", m).catch(function (e) { alert("Connexion impossible : " + e.message); });
  };
  $("clb-retirer").onclick = function () {
    var l = bots(); if (!l.length) return;
    if (!confirm("Retirer les " + l.length + " étudiants virtuels de la séance ?")) return;
    var m = {};
    l.forEach(function (u) { m["presences/" + u] = null; m["affect/" + u] = null; if (C.groupes[u]) m["groupes/" + u] = null; });
    db.update("", m);
  };

  /* ------------------------------------------------- comportement des bots */
  function battement() {
    var l = bots(); if (!l.length || !C.seance || !C.seance.ouverte) return;
    var m = {}; l.forEach(function (u) { m["presences/" + u + "/vu"] = TS; });
    db.update("", m).catch(function () {});
  }
  /* en mode groupes, un étudiant virtuel sans groupe rejoint un groupe incomplet ou en crée un */
  function formerGroupes() {
    var S = C.seance;
    if (!S || !S.ouverte || S.verrou || S.mode !== "groupes" || !Object.keys(C.groupes || {}).length) return;
    var info = OLY.clGroupes(C.groupes, C.presences, S.tailleMax);
    /* arrivé en même temps qu'un autre dans un groupe complet : l'étudiant virtuel repart */
    var sortir = info.ordre.map(function (g) { return info.g[g].dernier; }).filter(function (u) { return u && estBot(u); });
    if (sortir.length) { db.update("presences/" + sortir[0], { groupe: null, ok: null, j: null }); return; }
    /* un étudiant virtuel dans un groupe valide (après un petit délai) */
    var aValider = bots().filter(function (u) { var p = C.presences[u]; return p.groupe && info.g[p.groupe] && !p.ok; });
    if (aValider.length && Math.random() < 0.5) { db.update("presences/" + aValider[Math.floor(Math.random() * aValider.length)], { ok: TS }); return; }
    /* un étudiant virtuel sans groupe (ou seul quand tout est complet) rejoint un groupe permis */
    var candidats = bots().filter(function (u) {
      var p = C.presences[u], cur = p.groupe && info.g[p.groupe] ? p.groupe : null;
      return !cur || OLY.clSeul(info, cur);
    });
    if (!candidats.length) return;
    var u = candidats[Math.floor(Math.random() * candidats.length)], p = C.presences[u], cur = p.groupe && info.g[p.groupe] ? p.groupe : null;
    var cibles = info.ordre.filter(function (g) { return OLY.clPeutRejoindre(info, cur, g); });
    if (!cibles.length) return;
    var libres = cibles.filter(function (g) { return !info.g[g].plein; });
    var g = (libres.length ? libres : cibles)[Math.floor(Math.random() * (libres.length ? libres : cibles).length)];
    db.update("presences/" + u, { groupe: g, ok: info.g[g].plein ? TS : null, j: TS }).catch(function () {});
  }
  /* les équipes dont le répondant est virtuel sont jouées par l'ordinateur */
  var signature = "";
  function equipesVirtuelles() {
    var S = C.seance, veut = {};
    if (S && S.ouverte && S.verrou)
      Object.keys(C.affect || {}).forEach(function (u) { var a = C.affect[u]; if (a && a.role === "repondant" && estBot(u) && a.seance === S.id) veut[a.eid] = true; });
    return veut;
  }
  function synchroJeu(force) {
    if (!API) return;
    var veut = equipesVirtuelles(), sig = Object.keys(veut).sort().join(",");
    if (sig === signature && !force) return;
    signature = sig;
    API.R.actives = veut; API.sauver();
    if (!sig) { if (API.R.marche) API.arreter(); API.rendre(); return; }
    if (RG.auto) setTimeout(function () { if (API.R.marche) API.arreter(); API.demarrer(); API.rendre(); }, 600);
    else API.rendre();
  }
  /* Bouton « Démarrer » de la page : adapté au Mode Classe */
  OLY.botsBouton = function (b) {
    var S = C.seance;
    if (!S || !S.ouverte) { b.textContent = "⏳ Ouvrez une séance dans la console"; b.className = "btn"; }
    else if (!S.verrou) { b.textContent = "⏳ Validez les joueurs dans la console (onglet 🎓 Classe) : le jeu démarrera tout seul"; b.className = "btn"; }
    else if (!Object.keys(equipesVirtuelles()).length) { b.textContent = "Aucune équipe n'est jouée par un étudiant virtuel"; b.className = "btn"; }
  };
  function clicDemarrer() {
    var S = C.seance;
    if (!S || !S.ouverte) { alert("Ouvrez d'abord une séance dans la console (onglet 🎓 Classe)."); return; }
    if (!S.verrou) { alert("Les étudiants virtuels sont connectés. Il reste à cliquer sur « ✅ Valider les joueurs » (ou « Valider les groupes ») dans la console, onglet 🎓 Classe : ils joueront alors automatiquement."); return; }
    if (API.R.marche) { API.arreter(); return; }
    var veut = equipesVirtuelles();
    if (!Object.keys(veut).length) { alert("Aucune équipe n'a un téléphone répondant virtuel."); return; }
    API.R.actives = veut; API.sauver(); API.demarrer();
  }
  function rendre() {
    var S = C.seance, l = bots();
    var nb = Object.keys(liste()).length, co = Object.keys(C.presences).filter(function (u) { return C.presences[u]; }).length;
    $("clb-etat").innerHTML = !S || !S.ouverte ? "Aucune séance ouverte." :
      '<b>' + E(S.nom) + '</b> · ' + E(S.classeNom || "") + ' · ' + (S.mode === "groupes" ? "groupes de " + S.tailleMax + " max." : "individuel") +
      ' · ' + co + ' / ' + nb + ' connectés, dont <b>' + l.length + '</b> virtuels · ' + (S.verrou ? "🔒 validé" : "🟢 connexions ouvertes") +
      (signature ? ' · 🤖 ' + signature.split(",").length + ' équipe(s) jouée(s) par l\'ordinateur' : "");
  }

  db.ready().then(function () {
    db.on("seance", function (v) { C.seance = v; rendre(); synchroJeu(); });
    db.on("presences", function (v) { C.presences = v || {}; rendre(); });
    db.on("groupes", function (v) { C.groupes = v || {}; });
    db.on("affect", function (v) { C.affect = v || {}; synchroJeu(); rendre(); });
    setInterval(battement, 5000);
    OLY.botsClic = clicDemarrer;   /* le bouton « Démarrer » de la page suit la logique de la classe */
    setInterval(function () { try { formerGroupes(); } catch (e) {} }, 1200);
    setInterval(function () { try { insepBots(); } catch (e) {} }, 700);
  });
})();
