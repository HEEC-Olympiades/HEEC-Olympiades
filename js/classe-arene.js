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
    } else {
      /* une dalle par étudiant de la liste : grise en attente, verte dès qu'il est connecté */
      var parMat = {}; uids.forEach(function (u) { parMat[pres[u].mat] = u; });
      var info = S.mode === "groupes" && OLY.clGroupes ? OLY.clGroupes(C.groupes, pres, S.tailleMax) : null;
      var mats = Object.keys(S.liste || {}).sort(function (a, b) {
        var A = S.liste[a] || {}, B = S.liste[b] || {}; return ((A.nom || "") + (A.prenom || "")).localeCompare((B.nom || "") + (B.prenom || ""), "fr"); });
      var taille = mats.length > 48 ? " t3" : mats.length > 30 ? " t2" : mats.length > 18 ? " t1" : "";
      corps = '<div class="cl-dalles' + taille + '">' + mats.map(function (m) {
        var u = parMat[m], p = u && pres[u], on = enLigne(p), e = S.liste[m] || {};
        var g = p && p.groupe && C.groupes[p.groupe] ? C.groupes[p.groupe].nom + (info && info.g[p.groupe] && info.g[p.groupe].fige ? " 🔒" : "") : "";
        return '<div class="cl-dalle' + (on ? " on" : (p ? " parti" : "")) + '"><b>' + E(e.prenom || e.nom || m) + '</b><span>' + E(e.nom || "") + '</span>' +
          (S.mode === "groupes" ? '<i>' + (g ? "👥 " + E(g) : (on ? "sans groupe" : "")) + '</i>' : "") + '</div>';
      }).join("") + '</div>';
      var nSans = info ? uids.filter(function (u) { return enLigne(pres[u]) && !(pres[u].groupe && info.g[pres[u].groupe]); }).length : 0;
      if (info) corps = '<div class="cl-gpanneau">' + (info.ordre.length && nSans ? '<span class="cl-gchip encours">⏳ ' + nSans + ' sans groupe</span>' : "") + (info.ordre.length ? info.ordre.map(function (k) {
          var x = info.g[k];
          return '<span class="cl-gchip' + (x.fige ? " fige" : x.membres.length ? " encours" : "") + '"><b>' + E(x.nom) + '</b> ' + x.membres.length + '/' + info.taille + (x.fige ? " 🔒" : "") + '</span>';
        }).join("") : '<span class="cl-gchip">Les groupes apparaissent dès que les étudiants se connectent…</span>') + '</div>' + corps;
    }
    return '<div class="lobby"><div><h2>' + E(S.nom || "Séance") + '</h2>' +
      '<div class="consigne">' + (S.verrou ? (S.mode === "groupes" ? "Groupes validés. " : "Joueurs validés. ") + "Le jeu va commencer !" :
        'Scannez le QR code, puis <b>choisissez votre nom</b>' + (S.mode === "groupes" ? ' et <b>rejoignez un groupe</b> (groupes de ' + (S.tailleMax || 2) + ')' : "") + '.') +
      ' <b>' + nCo + ' / ' + total + '</b> étudiants connectés.</div>' + corps + '</div>' + qr + '</div>';
  };
})();
