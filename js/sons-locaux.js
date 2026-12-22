/* =========================================================================
   SONS IMPORTÉS DEPUIS LA CONSOLE (sans passer par GitHub)
   Les fichiers sont gardés dans le navigateur de cet ordinateur (IndexedDB) :
   la console et l'arène doivent donc être ouvertes sur le MÊME ordinateur,
   dans le même navigateur (ce qui est le cas avec un projecteur branché au PC).
   ========================================================================= */
(function () {
  "use strict";
  var OLY = window.OLY = window.OLY || {};
  var BASE = "oly_sons", STORE = "sons", CLE_MAJ = "oly_sons_maj";
  var urls = {}, metas = {}, ecouteurs = [], pret = null;

  function ouvrir() {
    return new Promise(function (ok, ko) {
      if (!window.indexedDB) return ko(new Error("Ce navigateur ne permet pas de garder des sons."));
      var rq = indexedDB.open(BASE, 1);
      rq.onupgradeneeded = function () { rq.result.createObjectStore(STORE); };
      rq.onsuccess = function () { ok(rq.result); };
      rq.onerror = function () { ko(rq.error); };
    });
  }
  function tx(mode, fn) {
    return ouvrir().then(function (bd) {
      return new Promise(function (ok, ko) {
        var t = bd.transaction(STORE, mode), st = t.objectStore(STORE), r = fn(st);
        t.oncomplete = function () { ok(r && r.result); bd.close(); };
        t.onerror = function () { ko(t.error); bd.close(); };
      });
    });
  }
  function charger() {
    pret = tx("readonly", function (st) { return st.getAll ? st.getAll() : null; }).then(function (l) {
      Object.keys(urls).forEach(function (k) { try { URL.revokeObjectURL(urls[k]); } catch (e) {} });
      urls = {}; metas = {};
      (l || []).forEach(function (x) { if (x && x.nom && x.blob) { urls[x.nom] = URL.createObjectURL(x.blob); metas[x.nom] = { fichier: x.fichier, taille: x.taille, date: x.date }; } });
      ecouteurs.forEach(function (f) { try { f(); } catch (e) {} });
    }).catch(function () {});
    return pret;
  }
  function signaler() { try { localStorage.setItem(CLE_MAJ, String(Date.now())); } catch (e) {} return charger(); }

  OLY.sonsLocaux = {
    url: function (nom) { return urls[nom] || null; },
    meta: function (nom) { return metas[nom] || null; },
    pret: function () { return pret || charger(); },
    surChangement: function (f) { ecouteurs.push(f); },
    enregistrer: function (nom, fichier) {
      if (!fichier) return Promise.reject(new Error("Aucun fichier."));
      if (!/^audio\//.test(fichier.type || "") && !/\.(mp3|m4a|aac|wav|ogg|oga|webm|flac)$/i.test(fichier.name || "")) return Promise.reject(new Error("Ce fichier n'est pas un son (mp3, m4a, wav, ogg…)."));
      if (fichier.size > 40 * 1024 * 1024) return Promise.reject(new Error("Fichier trop lourd (40 Mo au maximum)."));
      var obj = { nom: nom, blob: fichier, fichier: fichier.name || nom, taille: fichier.size, date: Date.now() };
      return tx("readwrite", function (st) { return st.put(obj, nom); }).then(signaler);
    },
    supprimer: function (nom) { return tx("readwrite", function (st) { return st.delete(nom); }).then(signaler); }
  };
  /* un autre onglet (la console) a modifié les sons : on recharge */
  window.addEventListener("storage", function (e) { if (e.key && e.key.slice(-CLE_MAJ.length) === CLE_MAJ) charger(); });
  charger();
})();
