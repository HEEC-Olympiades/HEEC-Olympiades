/* =========================================================================
   Couche de données commune
   - Mode FIREBASE : base temps réel partagée (téléphones des équipes)
   - Mode DÉMO     : tout est stocké dans le navigateur ; les onglets d'un
                     même ordinateur se synchronisent entre eux
   Les deux modes exposent exactement la même interface : OLY.db
   ========================================================================= */
(function () {
  "use strict";
  window.OLY = window.OLY || {};

  var cfg = window.OLY_FIREBASE_CONFIG || {};
  /* Mode Classe : toutes les données sont rangées sous une « racine » (ex. classe/…)
     et le stockage local du navigateur est préfixé, pour ne jamais toucher aux Olympiades. */
  var RACINE = String(window.OLY_RACINE || "").replace(/^\/+|\/+$/g, "");
  var NS = RACINE ? RACINE + ":" : "";
  OLY.RACINE = RACINE; OLY.CLASSE = RACINE === "classe"; OLY.BASE = window.OLY_BASE || "";
  if (NS) {
    [window.Storage && Storage.prototype].forEach(function (P) {
      if (!P || P.__olyNS) return;
      var g = P.getItem, st = P.setItem, rm = P.removeItem;
      var k = function (x) { x = String(x); return x.indexOf(NS) === 0 ? x : NS + x; };
      P.getItem = function (x) { return g.call(this, k(x)); };
      P.setItem = function (x, v) { return st.call(this, k(x), v); };
      P.removeItem = function (x) { return rm.call(this, k(x)); };
      P.__olyNS = true;
    });
  }
  /* clé d'un évènement « storage » d'un autre onglet, sans le préfixe ; null si elle appartient à l'autre espace */
  function cleEvt(key) {
    if (!key) return null;
    if (NS) return key.indexOf(NS) === 0 ? key.slice(NS.length) : null;
    return key.indexOf(":") >= 0 ? null : key;
  }
  function prefixe(path) { var p = decoupe(path).join("/"); return RACINE ? (p ? RACINE + "/" + p : RACINE) : p; }
  var modeFirebase = !!(cfg.apiKey && cfg.apiKey !== "A_REMPLIR" && cfg.databaseURL);
  var TS = { ".sv": "timestamp" };   // marqueur « heure du serveur »

  function decoupe(path) { return String(path || "").split("/").filter(function (s) { return s.length; }); }
  function idUnique() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  /* ------------------------------------------------------------------ DÉMO */
  function creerDemo() {
    var CLE = "oly_demo_etat";
    var ecouteurs = [];

    function charger() { try { return JSON.parse(localStorage.getItem(CLE)) || {}; } catch (e) { return {}; } }
    /* lecture partagée tant que le stockage n'a pas changé (une grosse banque de questions
       n'est plus relue en entier pour chaque écouteur) ; chaque écouteur reçoit sa propre copie */
    var cRaw = null, cObj = {};
    function chargerCache() {
      var raw = localStorage.getItem(CLE);
      if (raw !== cRaw) { cRaw = raw; try { cObj = JSON.parse(raw) || {}; } catch (e) { cObj = {}; } }
      return cObj;
    }
    function lire(obj, path) {
      var p = decoupe(path), cur = obj;
      for (var i = 0; i < p.length; i++) { if (cur == null || typeof cur !== "object") return null; cur = cur[p[i]]; }
      return cur === undefined ? null : cur;
    }
    function resoudreTS(v) {
      if (v && typeof v === "object") {
        if (v[".sv"] === "timestamp") return Date.now();
        var o = Array.isArray(v) ? [] : {};
        Object.keys(v).forEach(function (k) { o[k] = resoudreTS(v[k]); });
        return o;
      }
      return v;
    }
    function ecrire(obj, path, val) {
      var p = decoupe(path);
      if (!p.length) return (val == null ? {} : val);
      var cur = obj;
      for (var i = 0; i < p.length - 1; i++) {
        if (cur[p[i]] == null || typeof cur[p[i]] !== "object") cur[p[i]] = {};
        cur = cur[p[i]];
      }
      if (val === null || val === undefined) delete cur[p[p.length - 1]];
      else cur[p[p.length - 1]] = val;
      return obj;
    }
    function sauver(etat) { localStorage.setItem(CLE, JSON.stringify(etat)); notifier(); }
    function notifier() {
      /* l'état est relu pour chaque écouteur : une écriture faite par un écouteur
         (écriture imbriquée) ne doit pas être suivie d'une valeur périmée */
      ecouteurs.slice().forEach(function (l) {
        var v = lire(chargerCache(), l.path), s = JSON.stringify(v);
        if (s !== l.dernier) { l.dernier = s; try { l.cb(s === undefined ? null : JSON.parse(s)); } catch (e) { console.error(e); } }
      });
    }
    window.addEventListener("storage", function (e) { if (cleEvt(e.key) === CLE) notifier(); });

    /* En démo, chaque onglet joue le rôle d'un appareil distinct */
    var uidDemo = null;
    try { uidDemo = sessionStorage.getItem("oly_uid"); } catch (e) {}
    if (!uidDemo) { uidDemo = "demo-" + idUnique(); try { sessionStorage.setItem("oly_uid", uidDemo); } catch (e) {} }

    /* Plusieurs onglets écrivent dans le même stockage : pour éviter que deux
       écritures simultanées s'écrasent, l'onglet de la CONSOLE joue le rôle de
       « serveur » et applique toutes les écritures une par une. */
    var serveur = !!window.OLY_SERVEUR_DEMO, attentes = {};
    function appliquer(op, path, val) {
      var etat = charger();
      if (op === "set") etat = ecrire(etat, path, resoudreTS(val));
      else if (op === "remove") etat = ecrire(etat, path, null);
      else if (op === "update") {
        var base = decoupe(path).join("/");
        Object.keys(val).forEach(function (k) { etat = ecrire(etat, (base ? base + "/" : "") + k, resoudreTS(val[k])); });
      } else if (op === "setIfAbsent") {
        if (lire(etat, path) !== null) return false;
        etat = ecrire(etat, path, resoudreTS(val));
      }
      sauver(etat);
      return true;
    }
    function executer(op, path, val) {
      if (serveur) return Promise.resolve(appliquer(op, path, val));
      var id = idUnique();
      return new Promise(function (ok) {
        attentes[id] = ok;
        try { localStorage.setItem("oly_req_" + id, JSON.stringify({ op: op, path: path, val: val === undefined ? null : val })); }
        catch (e) { delete attentes[id]; ok(appliquer(op, path, val)); return; }
        setTimeout(function () {      /* console fermée : on écrit directement */
          if (!attentes[id]) return;
          delete attentes[id];
          try { localStorage.removeItem("oly_req_" + id); } catch (e) {}
          ok(appliquer(op, path, val));
        }, 2500);
      });
    }
    window.addEventListener("storage", function (e) {
      var cle = cleEvt(e.key);
      if (!cle || !e.newValue) return;
      if (serveur && cle.indexOf("oly_req_") === 0) {
        var id = cle.slice(8), r = JSON.parse(e.newValue), res = appliquer(r.op, r.path, r.val);
        localStorage.removeItem(cle);
        localStorage.setItem("oly_rep_" + id, JSON.stringify({ res: res }));
      } else if (cle.indexOf("oly_rep_") === 0) {
        var idr = cle.slice(8);
        if (attentes[idr]) { var f = attentes[idr]; delete attentes[idr]; f(JSON.parse(e.newValue).res); setTimeout(function () { localStorage.removeItem(cle); }, 0); }
      }
    });

    return {
      mode: "demo",
      TS: TS,
      uid: function () { return uidDemo; },
      ready: function () { return Promise.resolve(); },
      now: function () { return Date.now(); },
      on: function (path, cb) {
        var l = { path: path, cb: cb, dernier: undefined };
        ecouteurs.push(l);
        setTimeout(function () { var v = lire(charger(), path); l.dernier = JSON.stringify(v); cb(v); }, 0);
        return function () { ecouteurs = ecouteurs.filter(function (x) { return x !== l; }); };
      },
      get: function (path) { return Promise.resolve(lire(charger(), path)); },
      set: function (path, val) { return executer("set", path, val); },
      update: function (path, obj) { return executer("update", path, obj); },
      remove: function (path) { return executer("remove", path, null); },
      setIfAbsent: function (path, val) { return executer("setIfAbsent", path, val); },
      effacerTout: function () { localStorage.removeItem(CLE); notifier(); return Promise.resolve(); }
    };
  }

  /* -------------------------------------------------------------- FIREBASE */
  function creerFirebase() {
    var VERSION = "10.12.2";
    var base = null, decalage = 0, pret = null, uid = null;

    function script(url) {
      return new Promise(function (ok, ko) {
        var s = document.createElement("script");
        s.src = url; s.onload = ok;
        s.onerror = function () { ko(new Error("Impossible de charger " + url)); };
        document.head.appendChild(s);
      });
    }
    function ref(path) { return base.ref(prefixe(path) || "/"); }

    return {
      mode: "firebase",
      TS: TS,
      uid: function () { return uid; },
      ready: function () {
        if (!pret) {
          var cdn = "https://www.gstatic.com/firebasejs/" + VERSION + "/";
          pret = script(cdn + "firebase-app-compat.js")
            .then(function () { return Promise.all([script(cdn + "firebase-database-compat.js"), script(cdn + "firebase-auth-compat.js")]); })
            .then(function () {
              firebase.initializeApp(cfg);
              base = firebase.database();
              base.ref(".info/serverTimeOffset").on("value", function (s) { decalage = s.val() || 0; });
              /* Connexion anonyme : chaque navigateur reçoit un identifiant stable */
              return new Promise(function (ok, ko) {
                var fini = false;
                firebase.auth().onAuthStateChanged(function (u) {
                  if (u && !fini) { fini = true; uid = u.uid; ok(); }
                });
                firebase.auth().signInAnonymously().catch(function (e) {
                  if (!fini) { fini = true; ko(new Error("Connexion anonyme refusée — activez « Anonyme » dans Firebase Authentication (" + e.code + ")")); }
                });
              });
            });
        }
        return pret;
      },
      now: function () { return Date.now() + decalage; },
      on: function (path, cb) {
        var r = ref(path), h = function (s) { cb(s.val()); };
        r.on("value", h);
        return function () { r.off("value", h); };
      },
      get: function (path) { return ref(path).once("value").then(function (s) { return s.val(); }); },
      set: function (path, val) { return ref(path).set(val); },
      update: function (path, obj) { return ref(path).update(obj); },
      remove: function (path) { return ref(path).remove(); },
      setIfAbsent: function (path, val) {
        return ref(path).transaction(function (actuel) { return actuel === null ? val : undefined; })
          .then(function (r) { return r.committed; })
          .catch(function () { return false; });
      },
      effacerTout: function () { return ref("/").remove(); }
    };
  }

  OLY.db = modeFirebase ? creerFirebase() : creerDemo();
  OLY.idUnique = idUnique;

  /* Identifiant propre à ce téléphone / navigateur */
  OLY.idAppareil = (function () {
    var k = "oly_appareil", v = null;
    try { v = localStorage.getItem(k); } catch (e) {}
    if (!v) { v = "app-" + idUnique(); try { localStorage.setItem(k, v); } catch (e) {} }
    return v;
  })();

  /* Bandeau discret en mode démo */
  document.addEventListener("DOMContentLoaded", function () {
    if (OLY.db.mode === "demo") {
      var b = document.createElement("div");
      b.className = "bandeau-demo";
      b.textContent = "MODE DÉMO — tout se passe dans ce navigateur (Firebase non configuré)";
      document.body.appendChild(b);
    }
  });
})();
