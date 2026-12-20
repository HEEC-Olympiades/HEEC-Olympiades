/* =========================================================================
   MODE CLASSE — salle d'attente de l'arène (étudiants et groupes en direct)
   ========================================================================= */
(function () {
  "use strict";
  if (!OLY.CLASSE) return;
  var db = OLY.db, E = OLY.echap, C = { seance: null, presences: {}, groupes: {} };
  db.ready().then(function () {
    db.on("seance", function (v) { C.seance = v; });
    db.on("presences", function (v) { C.presences = v || {}; });
    db.on("groupes", function (v) { C.groupes = v || {}; });
  });
  function enLigne(p) { return p && p.vu && db.now() - p.vu < 15000; }
  function prenom(mat) { var e = ((C.seance || {}).liste || {})[mat]; return e ? (e.prenom || e.nom || mat) : mat; }
  function nomC(mat) { var e = ((C.seance || {}).liste || {})[mat]; return e ? ((e.prenom || "") + " " + (e.nom || "")).trim() : mat; }
  OLY.classeLobby = function (url, tuile, equipes) {
    var S = C.seance;
    var qr = '<div class="lobby-qr"><div id="qr"></div><div class="url">' + E(url) + '</div></div>';
    if (!S || !S.ouverte) return '<div class="lobby"><div><h2>Mode Classe</h2><div class="consigne">Aucune séance ouverte pour l\'instant.</div></div>' + qr + '</div>';
    var pres = C.presences, uids = Object.keys(pres).filter(function (u) { return pres[u] && (S.liste || {})[pres[u].mat]; });
    var nCo = uids.filter(function (u) { return enLigne(pres[u]); }).length, total = Object.keys(S.liste || {}).length, corps;
    if (S.verrou) {
      var eqs = OLY.listeEquipes(equipes);
      corps = '<div class="grille-joueurs">' + eqs.map(function (e) { return tuile(e); }).join("") + '</div>';
    } else if (S.mode === "groupes") {
      var gids = Object.keys(C.groupes || {}).filter(function (g) { return uids.some(function (u) { return pres[u].groupe === g; }); });
      var sans = uids.filter(function (u) { return !(pres[u].groupe && C.groupes[pres[u].groupe]); });
      corps = '<div class="cl-arene-groupes">' + gids.map(function (g) {
        var mb = uids.filter(function (u) { return pres[u].groupe === g; });
        return '<div class="cl-ag"><b>' + E(C.groupes[g].nom) + '</b><span>' + mb.map(function (u) { return E(prenom(pres[u].mat)); }).join(" · ") + '</span><i>' + mb.length + ' / ' + (S.tailleMax || 3) + '</i></div>';
      }).join("") + '</div>' + (sans.length ? '<div class="cl-arene-sans">Sans groupe : ' + sans.map(function (u) { return E(prenom(pres[u].mat)); }).join(", ") + '</div>' : "");
    } else {
      corps = '<div class="cl-arene-noms">' + uids.sort(function (a, b) { return nomC(pres[a].mat).localeCompare(nomC(pres[b].mat), "fr"); })
        .map(function (u) { return '<span class="' + (enLigne(pres[u]) ? "on" : "") + '">' + E(nomC(pres[u].mat)) + '</span>'; }).join("") + '</div>';
    }
    return '<div class="lobby"><div><h2>' + E(S.nom || "Séance") + '</h2>' +
      '<div class="consigne">' + (S.verrou ? (S.mode === "groupes" ? "Groupes validés. " : "Joueurs validés. ") + "Le jeu va commencer !" :
        'Scannez le QR code, puis <b>choisissez votre nom</b>' + (S.mode === "groupes" ? ' et <b>créez ou rejoignez un groupe</b> (' + (S.tailleMax || 3) + ' max.)' : "") + '.') +
      ' <b>' + nCo + ' / ' + total + '</b> étudiants connectés.</div>' + corps + '</div>' + qr + '</div>';
  };
})();
