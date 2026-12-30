/* =========================================================================
   Questionnaire de satisfaction (anonyme, une réponse par étudiant)
   Écrit dans :  satisfaction/<id> = { r: { q1..q17 : 1 à 5 }, s: suggestion (facultative), at }
   Aucun nom, aucun code d'équipe, aucun identifiant de connexion n'est enregistré.
   Réglages (console → ⭐ Satisfaction) : config/satisfaction = { ouvert, lienPhotos }
   ========================================================================= */
(function () {
  "use strict";
  var db = OLY.db, TS = db.TS, Q = window.OLY_SATISF;
  function $(id) { return document.getElementById(id); }
  function E(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function qa(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  var CLE_FAIT = "oly_satisf_fait", CLE_BROUILLON = "oly_satisf_brouillon";
  var cfg = null, demarre = false, ecranCourant = "e-chargement", voletCourant = 0, envoiEnCours = false;
  var rep = lireBrouillon();
  Object.keys(rep.r || {}).forEach(function (k) { if (!(rep.r[k] >= 1 && rep.r[k] <= (window.OLY_SATISF.points || 5))) delete rep.r[k]; });
  function lireBrouillon() { try { return JSON.parse(localStorage.getItem(CLE_BROUILLON)) || { r: {}, s: "" }; } catch (e) { return { r: {}, s: "" }; } }
  function sauverBrouillon() { try { localStorage.setItem(CLE_BROUILLON, JSON.stringify(rep)); } catch (e) {} }
  function dejaFait() { try { return !!localStorage.getItem(CLE_FAIT); } catch (e) { return false; } }
  function ouvert() { return !!(cfg && cfg.ouvert === true); }
  function genId() { return "s" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); }
  var NB_Q = Q.volets.reduce(function (a, v) { return a + v.questions.length; }, 0), NP = Q.points || 5;
  var demoMinuteur = null;
  function echelleHTML(q, val) {
    var b = "";
    for (var x = 1; x <= NP; x++) {
      var nom = x === 1 ? Q.bornes[0] : x === NP ? Q.bornes[1] : x + " sur " + NP;
      b += '<button type="button" class="lk-b' + (val === x ? " choisi" : "") + '"' + (q ? ' data-q="' + q.id + '"' : "") + ' data-v="' + x + '" role="radio" aria-checked="' + (val === x) + '" aria-label="' + x + " : " + E(nom) + '">' + x + "</button>";
    }
    return '<div class="lk-ech" role="radiogroup"' + (q ? ' aria-label="' + E(q.txt) + '"' : "") + ">" + b + "</div>" +
      '<div class="lk-bornes"><span>' + E(Q.bornes[0]) + "</span><span>" + E(Q.bornes[1]) + "</span></div>";
  }
  function pontHTML(ici, fini) {
    var h = '<span class="rive"></span>';
    for (var i = 0; i < Q.volets.length; i++) h += '<span class="vitre' + (fini || i < ici ? " franchie" : i === ici ? " ici" : "") + '"></span>';
    return h + '<span class="rive arrivee"></span>';
  }
  /* ---------- illustrations du décor (traits fins, en arrière-plan) ---------- */
  var DESSINS = {
    poupee: '<circle cx="50" cy="22" r="12"/><path d="M50 34 L30 86 H70 Z"/><path d="M38 50 L24 64 M62 50 L76 64"/><path d="M42 86 V96 M58 86 V96"/>',
    bocal: '<path d="M34 14 H66 V24 H34 Z"/><path d="M30 24 H70 Q76 24 76 32 V84 Q76 92 68 92 H32 Q24 92 24 84 V32 Q24 24 30 24 Z"/><circle cx="38" cy="80" r="6"/><circle cx="52" cy="82" r="6"/><circle cx="64" cy="79" r="6"/><circle cx="45" cy="68" r="6"/><circle cx="59" cy="67" r="6"/>',
    escalier: '<path d="M8 92 H28 V74 H46 V56 H64 V38 H82 V20 H94"/><path d="M8 92 H94"/>',
    corde: '<path d="M4 54 C16 40 28 68 40 54 S64 40 76 54 S92 64 98 52"/><path d="M4 60 C16 46 28 74 40 60 S64 46 76 60 S92 70 98 58"/><circle cx="50" cy="56" r="5"/>',
    feu: '<rect x="36" y="8" width="28" height="64" rx="8"/><circle cx="50" cy="24" r="7"/><circle cx="50" cy="40" r="7"/><circle cx="50" cy="56" r="7"/><path d="M50 72 V96 M38 96 H62"/>',
    buzzer: '<path d="M24 66 A26 26 0 0 1 76 66 Z"/><rect x="16" y="66" width="68" height="14" rx="4"/><path d="M50 24 V14 M30 30 L24 22 M70 30 L76 22"/>',
    loupe: '<circle cx="42" cy="42" r="24"/><path d="M60 60 L88 88"/><path d="M30 38 A13 13 0 0 1 40 28"/>',
    pont: '<rect x="10" y="30" width="18" height="18" rx="3"/><rect x="34" y="30" width="18" height="18" rx="3"/><rect x="58" y="30" width="18" height="18" rx="3"/><rect x="10" y="54" width="18" height="18" rx="3"/><rect x="34" y="54" width="18" height="18" rx="3"/><rect x="58" y="54" width="18" height="18" rx="3"/><path d="M82 39 H94 M82 63 H94"/>'
  };
  function svg(nom) { return '<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">' + DESSINS[nom] + "</svg>"; }
  /* quelques figures qui flottent doucement dans le fond, loin du texte */
  var FOND = [["poupee", "3%", "46%", 74, 0], ["bocal", "80%", "8%", 64, -6], ["escalier", "78%", "62%", 70, -12], ["pont", "6%", "70%", 66, -3], ["buzzer", "44%", "88%", 54, -9]];
  $("deco").innerHTML = FOND.map(function (f) {
    return '<i style="left:' + f[1] + ";top:" + f[2] + ";width:" + f[3] + "px;height:" + f[3] + "px;animation-delay:" + f[4] + 's">' + svg(f[0]) + "</i>";
  }).join("");
  /* une grande figure discrète par volet, en bas à droite */
  var PAR_VOLET = ["feu", "loupe", "bocal", "poupee", "corde", "escalier"];
  function decoVolet(n) {
    var el = $("deco-volet");
    if (n == null) { el.classList.remove("vue"); return; }
    el.classList.remove("vue"); void el.offsetWidth;
    el.innerHTML = svg(PAR_VOLET[n % PAR_VOLET.length]); el.classList.add("vue");
  }

  /* ------------------------------------------------------------ écrans */
  function montrer(id) {
    if (id !== "e-consigne" && demoMinuteur) { clearInterval(demoMinuteur); demoMinuteur = null; }
    if (id !== "e-volet") decoVolet(null);
    qa(".ecran").forEach(function (s) { s.classList.toggle("actif", s.id === id); });
    ecranCourant = id; window.scrollTo(0, 0);
  }
  function majPhotos() {
    var l = cfg && cfg.lienPhotos ? String(cfg.lienPhotos).trim() : "";
    ["b-photos", "b-photos2"].forEach(function (id) {
      var a = $(id); if (!a) return;
      if (/^https?:\/\//i.test(l)) { a.href = l; a.classList.remove("cache"); } else { a.removeAttribute("href"); a.classList.add("cache"); }
    });
  }

  /* ---------- 0. seuil ---------- */
  var tapeEnCours = null;
  function seuil() {
    montrer("e-seuil");
    var carte = $("carte-inv");
    carte.classList.remove("vue", "retournee"); $("b-entrer").classList.add("cache");
    taper($("seuil-texte"), ["La partie est terminée.", "Votre avis compte pour la suite.", "Acceptez-vous de nous le donner ?"], function () { carte.classList.add("vue"); });
  }
  function taper(el, lignes, fin) {
    if (tapeEnCours) clearTimeout(tapeEnCours.t);
    var etat = { t: null, fini: false }, i = 0, k = 0, html = "";
    tapeEnCours = etat;
    function rendre(c) { el.innerHTML = html + (c ? '<span class="curseur"></span>' : ""); }
    function finir() {
      if (etat.fini) return; etat.fini = true; clearTimeout(etat.t);
      html = lignes.map(E).join("<br>"); rendre(true); fin && fin();
    }
    etat.finir = finir;
    function pas() {
      if (etat.fini) return;
      if (i >= lignes.length) return finir();
      if (k < lignes[i].length) { html += E(lignes[i][k++]); rendre(true); etat.t = setTimeout(pas, 34 + Math.random() * 40); }
      else { i++; k = 0; if (i < lignes.length) html += "<br>"; rendre(true); etat.t = setTimeout(pas, 650); }
    }
    el.innerHTML = ""; etat.t = setTimeout(pas, 500);
    el.onclick = finir;
  }
  function retourner() {
    var c = $("carte-inv");
    if (!c.classList.contains("vue")) { if (tapeEnCours) tapeEnCours.finir(); return; }
    c.classList.toggle("retournee");
    if (c.classList.contains("retournee")) { vibrer(25); setTimeout(function () { $("b-entrer").classList.remove("cache"); }, 700); }
  }
  $("carte-inv").onclick = retourner;
  $("carte-inv").onkeydown = function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); retourner(); } };
  $("b-entrer").onclick = function () { consigne(); };

  /* ---------- 1. consigne ---------- */
  function consigne() {
    $("legende").innerHTML = echelleHTML(null, null);
    montrer("e-consigne");
    var k = 0, tuiles = qa(".lk-b", $("legende"));
    demoMinuteur = setInterval(function () {
      tuiles.forEach(function (t, i) { t.classList.toggle("allume", i === k % (NP + 2)); });
      k++;
    }, 700);
  }
  $("b-commencer").onclick = function () { volet(0); };

  /* ---------- 2. volets ---------- */
  function volet(n) {
    voletCourant = n;
    var v = Q.volets[n], fait = 0;
    for (var i = 0; i < n; i++) fait += Q.volets[i].questions.length;
    $("pont").innerHTML = pontHTML(n, false);
    $("prog-txt").textContent = "Dalle " + (n + 1) + " / " + Q.volets.length;
    $("v-kicker").innerHTML = '<span class="' + v.forme + '"></span>&nbsp; Volet ' + (n + 1);
    $("v-titre").textContent = v.titre;

    $("err-volet").textContent = "";
    $("v-questions").innerHTML = v.questions.map(function (q, k) {
      var val = rep.r[q.id];
      if (!(val >= 1 && val <= NP)) val = null;
      return '<div class="lk-q' + (val ? " repondu" : "") + '" id="lk-' + q.id + '"><p class="lk-txt">' + E(q.txt) + "</p>" + echelleHTML(q, val) + "</div>";
    }).join("");
    qa(".lk-b", $("v-questions")).forEach(function (b) { b.onclick = function () { choisir(b.getAttribute("data-q"), +b.getAttribute("data-v")); }; });
    $("b-prec").textContent = n === 0 ? "Consigne" : "Retour";
    montrer("e-volet");
    decoVolet(n);
  }
  function choisir(q, v) {
    rep.r[q] = v; sauverBrouillon(); vibrer(12);
    var bloc = $("lk-" + q);
    qa(".lk-b", bloc).forEach(function (b) { var on = +b.getAttribute("data-v") === v; b.classList.toggle("choisi", on); b.setAttribute("aria-checked", on); });
    bloc.classList.add("repondu"); bloc.classList.remove("manque");
    var reste = Q.volets[voletCourant].questions.filter(function (x) { return !(rep.r[x.id] >= 1); }).length;
    if (!reste) $("err-volet").textContent = "";
    else if ($("err-volet").textContent) $("err-volet").textContent = reste === 1 ? "Il reste une affirmation sans réponse." : "Il reste " + reste + " affirmations sans réponse.";
  }
  $("b-suiv").onclick = function () {
    var v = Q.volets[voletCourant];
    var manque = v.questions.filter(function (q) { return !(rep.r[q.id] >= 1 && rep.r[q.id] <= NP); });
    if (manque.length) {
      manque.forEach(function (q) { var b = $("lk-" + q.id); b.classList.add("manque"); secouer(b); });
      $("err-volet").textContent = manque.length === 1 ? "Il reste une affirmation sans réponse." : "Il reste " + manque.length + " affirmations sans réponse.";
      var p = $("lk-" + manque[0].id); if (p && p.scrollIntoView) p.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    if (voletCourant < Q.volets.length - 1) volet(voletCourant + 1); else suggestions();
  };
  $("b-prec").onclick = function () { if (voletCourant > 0) volet(voletCourant - 1); else consigne(); };

  /* ---------- 3. suggestions ---------- */
  function suggestions() {
    $("pont2").innerHTML = pontHTML(0, true);
    $("f-sugg").value = rep.s || ""; majCpt(); $("err-envoi").textContent = "";
    montrer("e-sugg");
  }
  function majCpt() { $("sugg-cpt").textContent = $("f-sugg").value.length + " / 1000"; }
  $("f-sugg").oninput = function () { rep.s = $("f-sugg").value; sauverBrouillon(); majCpt(); };
  $("b-prec2").onclick = function () { volet(Q.volets.length - 1); };
  $("b-envoyer").onclick = function () {
    if (envoiEnCours) return;
    if (!ouvert()) { $("err-envoi").textContent = "Le questionnaire vient d'être fermé par les organisateurs. Votre réponse n'a pas pu être enregistrée."; return; }
    var r = {}, manque = 0;
    Q.volets.forEach(function (v) { v.questions.forEach(function (q) { var x = rep.r[q.id]; if (x >= 1 && x <= NP) r[q.id] = x; else manque++; }); });
    if (manque) { volet(0); return; }
    var data = { r: r, at: TS }, s = String($("f-sugg").value || "").trim().slice(0, 1000);
    if (s) data.s = s;
    envoiEnCours = true; $("b-envoyer").disabled = true; $("b-envoyer").textContent = "Envoi…";
    db.set("satisfaction/" + genId(), data).then(function () {
      try { localStorage.setItem(CLE_FAIT, String(Date.now())); localStorage.removeItem(CLE_BROUILLON); } catch (e) {}
      merci();
    }).catch(function (e) {
      $("err-envoi").textContent = "L'envoi a échoué. Vérifiez votre connexion puis réessayez. (" + (e && e.message ? e.message : e) + ")";
    }).then(function () { envoiEnCours = false; $("b-envoyer").disabled = false; $("b-envoyer").textContent = "Envoyer mon avis"; });
  };

  /* ---------- 4. merci ---------- */
  function merci() { majPhotos(); montrer("e-merci"); vibrer([20, 40, 20]); }

  /* ---------- fermé ---------- */
  function ferme() {
    var jamais = !cfg || cfg.ouvert == null;
    $("ferme-titre").textContent = jamais ? "Le questionnaire n'est pas encore ouvert." : "Le questionnaire est clos.";
    $("ferme-txt").textContent = jamais ? "Gardez ce lien : il s'activera bientôt." : "Merci à toutes et à tous pour votre participation. Rendez-vous à la prochaine édition, avec un nouveau thème et de nouveaux contenus.";
    majPhotos(); montrer("e-ferme");
  }

  /* ------------------------------------------------------------ utilitaires */
  function vibrer(p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) {} }
  function secouer(el) { if (!el) return; el.classList.remove("secoue"); void el.offsetWidth; el.classList.add("secoue"); }

  /* ------------------------------------------------------------ démarrage */
  function surConfig() {
    majPhotos();
    if (!demarre) {
      demarre = true;
      if (dejaFait()) merci(); else if (ouvert()) seuil(); else ferme();
      return;
    }
    if (ecranCourant === "e-ferme" && ouvert() && !dejaFait()) seuil();
    else if (!ouvert() && ["e-seuil", "e-consigne", "e-volet"].indexOf(ecranCourant) >= 0) ferme();
  }
  db.ready().then(function () {
    db.on("config/satisfaction", function (v) { cfg = v; surConfig(); });
  }).catch(function (e) {
    $("e-chargement").innerHTML = '<p class="centre" style="padding-top:30vh">Connexion impossible : ' + E(e.message || e) + '</p>';
  });
  window.OLY_SATISF_ETAT = function () { return { rep: rep, ecran: ecranCourant, volet: voletCourant }; };
})();
