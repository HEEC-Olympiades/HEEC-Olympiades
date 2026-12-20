/* =========================================================================
   MODE CLASSE — téléphone de l'étudiant
   1) l'étudiant choisit son nom dans la liste de la classe
   2) en mode groupes : il crée un groupe ou en rejoint un
   3) quand l'enseignante valide, le téléphone « répondant » de chaque groupe
      joue normalement ; les autres suivent le jeu sans pouvoir répondre
   4) la note sur 20 n'apparaît qu'à la fin, quand l'enseignante la publie
   ========================================================================= */
(function () {
  "use strict";
  if (!OLY.CLASSE) return;
  var db = OLY.db, E = OLY.echap, TS = db.TS;
  var app = document.getElementById("app");
  var C = { seance: null, presences: {}, groupes: {}, affect: null, note: null, filtre: "", msg: "", creer: false };
  var demarre = false, dernier = "", minuteur = null;

  function uid() { return db.uid(); }
  function moiP() { return C.presences[uid()] || null; }
  function liste() { return (C.seance && C.seance.liste) || {}; }
  function nomEtu(mat) { var e = liste()[mat]; return e ? ((e.prenom || "") + " " + (e.nom || "")).trim() : mat; }
  function membresGroupe(gid) {
    return Object.keys(C.presences).filter(function (u) { return C.presences[u].groupe === gid; })
      .map(function (u) { return { uid: u, mat: C.presences[u].mat, nom: nomEtu(C.presences[u].mat) }; });
  }
  function enLigne(p) { return p && p.vu && db.now() - p.vu < 15000; }
  function seanceOuverte() { return !!(C.seance && C.seance.id && C.seance.ouverte); }

  /* ------------------------------------------------------------- écrans */
  function vueChoixNom() {
    var f = C.filtre.trim().toLowerCase(), pris = {};
    Object.keys(C.presences).forEach(function (u) { if (u !== uid() && enLigne(C.presences[u])) pris[C.presences[u].mat] = true; });
    var l = Object.keys(liste()).map(function (m) { return { mat: m, nom: nomEtu(m), tri: ((liste()[m].nom || "") + " " + (liste()[m].prenom || "")).toLowerCase() }; })
      .filter(function (x) { return !f || x.tri.indexOf(f) >= 0 || x.nom.toLowerCase().indexOf(f) >= 0 || String(x.mat).toLowerCase().indexOf(f) >= 0; })
      .sort(function (a, b) { return a.tri.localeCompare(b.tri, "fr"); });
    return '<h1>' + E(C.seance.nom || "Séance") + '</h1>' +
      '<p class="centre">' + E(C.seance.classeNom || "") + ' — choisissez <b>votre</b> nom.</p>' +
      (C.msg ? '<p class="centre ko">' + E(C.msg) + '</p>' : "") +
      '<input id="cl-filtre" class="cl-filtre" placeholder="🔎 Tapez votre nom" value="' + E(C.filtre) + '" autocomplete="off">' +
      '<div class="cl-noms">' + (l.length ? l.map(function (x) {
        return '<button class="cl-nom" data-cl="nom" data-mat="' + E(x.mat) + '"' + (pris[x.mat] ? " disabled" : "") + '>' + E(x.nom) +
          (pris[x.mat] ? '<small>déjà connecté</small>' : "") + '</button>';
      }).join("") : '<p class="centre">Aucun nom ne correspond.</p>') + '</div>';
  }
  function entete(p) {
    return '<div class="cl-moi">👤 <b>' + E(nomEtu(p.mat)) + '</b><button class="cl-lien" data-cl="pasmoi">Ce n\'est pas moi</button></div>';
  }
  function vueGroupes(p) {
    var S = C.seance, max = Number(S.tailleMax) || 3, ids = Object.keys(C.groupes).filter(function (g) { return C.groupes[g] && (membresGroupe(g).length || g === uid()); });
    if (p.groupe && C.groupes[p.groupe]) {
      var mb = membresGroupe(p.groupe);
      return entete(p) + '<div class="cl-carte"><div class="cl-gtitre">👥 ' + E(C.groupes[p.groupe].nom) + '</div>' +
        '<ul class="cl-membres">' + mb.map(function (m) { return '<li>' + E(m.nom) + (m.uid === p.groupe ? ' <small>(a créé le groupe)</small>' : "") + '</li>'; }).join("") + '</ul>' +
        '<p class="centre note">' + mb.length + ' / ' + max + ' membres</p>' +
        (S.verrou ? '<p class="centre">Groupes validés. Le jeu va commencer…</p>' : '<button class="btn-large" data-cl="quitter" style="background:var(--fond-3);color:var(--texte)">Quitter ce groupe</button>') +
        '</div><p class="centre">En attente de l\'enseignante…</p>';
    }
    if (S.verrou) return entete(p) + '<div class="attente"><div class="gros">🔒</div><div class="centre">Les groupes sont déjà validés. Demandez à l\'enseignante de vous ajouter.</div></div>';
    var h = entete(p) + '<h1>Votre groupe</h1><p class="centre">Groupes de ' + max + ' étudiants au maximum.</p>' + (C.msg ? '<p class="centre ko">' + E(C.msg) + '</p>' : "");
    h += '<div class="cl-groupes">' + (ids.length ? ids.map(function (g) {
      var mb = membresGroupe(g), plein = mb.length >= max;
      return '<div class="cl-groupe"><div><b>' + E(C.groupes[g].nom) + '</b><small>' + (mb.map(function (m) { return E(m.nom); }).join(", ") || "vide") + '</small></div>' +
        '<button class="btn" data-cl="rejoindre" data-g="' + E(g) + '"' + (plein ? " disabled" : "") + '>' + (plein ? "Complet" : "Rejoindre") + '</button></div>';
    }).join("") : '<p class="centre note">Aucun groupe pour l\'instant : créez le vôtre !</p>') + '</div>';
    h += C.creer ? '<div class="cl-carte"><input id="cl-gnom" class="cl-filtre" maxlength="30" placeholder="Nom du groupe" value="' + E(C.gnom || "") + '"><button class="btn-large btn-rose" data-cl="creer-ok">Créer le groupe</button></div>'
      : '<button class="btn-large btn-rose" data-cl="creer">➕ Créer un groupe</button>';
    return h;
  }
  function vueAttenteIndiv(p) {
    return entete(p) + '<div class="attente"><div class="gros">✅</div><div class="centre">Vous jouez <b>en individuel</b>. Gardez ce téléphone ouvert : le jeu commence bientôt.</div></div>';
  }
  function vueNote() {
    var n = C.note, d = n.detail || [];
    return '<div class="cl-note"><div class="cl-note-titre">' + E(C.seance ? C.seance.nom : "Séance") + '</div>' +
      '<div class="cl-note-nom">' + E(n.nom || "") + '</div>' +
      '<div class="cl-note-val">' + String(n.note).replace(".", ",") + '<small> / 20</small></div>' +
      (d.length ? '<table class="cl-note-det"><tr><th>Jeu</th><th>Points</th><th>Coef.</th></tr>' + d.map(function (x) {
        return '<tr><td>' + E(x.jeu) + '</td><td>' + E(x.pts) + ' / ' + E(x.max) + '</td><td>' + E(x.coef) + '</td></tr>';
      }).join("") + '</table>' : "") + '</div>';
  }

  /* écran avant le jeu (aucune équipe affectée) */
  OLY.classeConnexion = function (message) {
    var h, p = moiP();
    if (message) C.msg = message;
    if (!seanceOuverte()) h = '<h1>Mode Classe</h1><div class="attente"><div class="gros">⏳</div><div class="centre">Aucune séance n\'est ouverte. Patientez…</div></div>';
    else if (!p || !liste()[p.mat]) h = vueChoixNom();
    else if (C.note && C.note.seance === C.seance.id) h = vueNote();
    else if (C.seance.mode === "groupes") h = vueGroupes(p);
    else h = vueAttenteIndiv(p);
    if (h === dernier) return;
    var focus = document.activeElement && document.activeElement.id, pos = focus && document.activeElement.selectionStart;
    dernier = h; app.innerHTML = h; brancher(app);
    if (focus) { var el = document.getElementById(focus); if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch (e) {} } }
  };
  function rafraichir() {
    var T = OLY.telephone, moi = T && T.moi();
    if (moi) { T.rendre(true); return; }
    OLY.classeConnexion("");
  }

  /* pendant le jeu : bandeau en haut + écran de note */
  OLY.classeBandeau = function (simple) {
    var p = moiP(), a = C.affect; if (!p || !a) return "";
    if (simple) { var g0 = p.groupe && C.groupes[p.groupe]; return '<div class="cl-bandeau">👤 ' + E(nomEtu(p.mat)) + (g0 ? ' · ' + E(g0.nom) : "") + '</div>'; }
    var g = p.groupe && C.groupes[p.groupe], h = '<div class="cl-bandeau">👤 ' + E(nomEtu(p.mat)) + (g ? ' · ' + E(g.nom) : "");
    if (a.role === "spectateur") {
      var rep = a.repondant ? nomEtu(a.repondant) : "un autre membre";
      h += '<div class="cl-spect">👀 C\'est <b>' + E(rep) + '</b> qui répond pour le groupe.' +
        (p.prendre && db.now() - p.prendre < 60000 ? ' <i>Demande envoyée…</i>' : ' <button class="cl-lien" data-cl="prendre">Je veux répondre</button>') + '</div>';
    } else if (C.seance && C.seance.mode === "groupes") h += ' <span class="cl-rep">✋ Vous répondez pour le groupe</span>';
    return h + '</div>';
  };
  OLY.classeVueSpeciale = function () {
    if (C.note && C.seance && C.note.seance === C.seance.id) return OLY.classeBandeau(true) + vueNote();
    return null;
  };
  OLY.classeBrancher = function (racine) { brancher(racine); };

  /* --------------------------------------------------------- actions */
  function presence(maj) { return db.update("presences/" + uid(), maj); }
  function brancher(racine) {
    var f = racine.querySelector("#cl-filtre");
    if (f) f.oninput = function () { C.filtre = f.value; C.msg = ""; dernier = ""; OLY.classeConnexion(""); };
    var gn = racine.querySelector("#cl-gnom");
    if (gn) gn.oninput = function () { C.gnom = gn.value; };
    Array.prototype.forEach.call(racine.querySelectorAll("[data-cl]"), function (b) {
      b.onclick = function () {
        var a = b.getAttribute("data-cl"); C.msg = "";
        if (a === "nom") {
          var mat = b.getAttribute("data-mat");
          if (!confirm("Vous êtes bien " + nomEtu(mat) + " ?")) return;
          presence({ mat: mat, vu: TS, groupe: null, prendre: null }).then(rafraichir);
        } else if (a === "pasmoi") {
          if (!confirm("Changer de nom ?")) return;
          db.set("presences/" + uid(), null).then(rafraichir);
        } else if (a === "rejoindre") {
          var g = b.getAttribute("data-g"), max = Number(C.seance.tailleMax) || 3;
          if (membresGroupe(g).length >= max) { C.msg = "Ce groupe est complet."; return rafraichir(); }
          presence({ groupe: g }).then(rafraichir);
        } else if (a === "quitter") presence({ groupe: null }).then(rafraichir);
        else if (a === "creer") { C.creer = true; dernier = ""; rafraichir(); setTimeout(function () { var x = document.getElementById("cl-gnom"); if (x) x.focus(); }, 30); }
        else if (a === "creer-ok") {
          var nom = (document.getElementById("cl-gnom") || {}).value || "";
          nom = nom.trim().slice(0, 30);
          if (!nom) { C.msg = "Donnez un nom à votre groupe."; return rafraichir(); }
          C.creer = false; C.gnom = "";
          db.set("groupes/" + uid(), { nom: nom }).then(function () { return presence({ groupe: uid() }); }).then(rafraichir);
        } else if (a === "prendre") presence({ prendre: TS }).then(rafraichir);
      };
    });
  }

  /* --------------------------------------------- affectation à une équipe */
  function appliquerAffect() {
    var T = OLY.telephone; if (!T) return;
    var a = C.affect, moi = T.moi();
    var valide = a && C.seance && a.seance === C.seance.id && T.etat.equipes && T.etat.equipes[a.eid];
    if (!valide) { if (moi) T.deconnecter(""); else rafraichir(); return; }
    var spect = a.role === "spectateur";
    if (!moi || moi.eid !== a.eid || !!moi.spectateur !== spect || moi.code !== a.code) T.connecte(a.eid, a.code || "", spect);
    else T.rendre(true);
  }

  OLY.classeDemarrer = function () {
    if (demarre) return; demarre = true;
    db.on("seance", function (v) { C.seance = v; appliquerAffect(); });
    db.on("presences", function (v) { C.presences = v || {}; if (!OLY.telephone.moi()) rafraichir(); else OLY.telephone.rendre(); });
    db.on("groupes", function (v) { C.groupes = v || {}; if (!OLY.telephone.moi()) rafraichir(); });
    db.on("affect/" + uid(), function (v) { C.affect = v; appliquerAffect(); });
    db.on("notesPub/" + uid(), function (v) { C.note = v; rafraichir(); });
    db.on("equipes", function () { setTimeout(appliquerAffect, 0); });
    if (minuteur) clearInterval(minuteur);
    minuteur = setInterval(function () { if (moiP() && seanceOuverte()) presence({ vu: TS }).catch(function () {}); }, 5000);
  };

  /* Téléphone spectateur : aucune écriture en dehors de sa présence */
  ["set", "update", "remove", "setIfAbsent"].forEach(function (m) {
    var f = db[m];
    db[m] = function (path) {
      var moi = OLY.telephone && OLY.telephone.moi(), p = String(path || "");
      if (moi && moi.spectateur && p.indexOf("presences/") !== 0) return Promise.resolve(false);
      return f.apply(db, arguments);
    };
  });
})();
