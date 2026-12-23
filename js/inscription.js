/* =========================================================================
   Formulaire d'inscription des équipes — Olympiades de la Finance
   Écrit dans :
     inscriptions/<id>       = { u, equipe, cleNom, ecole, ecolePrefixe, membres[3]{prenom, nom}, tel, cree, maj }
     inscriptionsNoms/<cle>  = { u, i, e, c }   (public : noms déjà pris + compteur par école)
   Réglages (console → 📝 Inscriptions) : config/inscriptions = { ouvert, fin, evenement, heureFin, lieu }
   ========================================================================= */
(function () {
  "use strict";
  var db = OLY.db, TS = db.TS;
  function $(id) { return document.getElementById(id); }
  function E(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function qa(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  var ECOLES_DEFAUT = "ENCG Marrakech | ENCG | 6\nFEG El Kelâa des Sraghna | FEGK | 6\nFEG Marrakech | FEGM | 6\nHEEC Marrakech | HEEC | 6";
  var DEFAUT = { evenement: "2026-12-29T09:00", heureFin: "13:00", lieu: "HEEC Marrakech" };
  var INDICES = [
    "Avancez… mais sachez vous arrêter à temps.",
    "Une seule erreur, et tout se brise.",
    "Il faudra parfois tout miser.",
    "Le dernier debout l'emporte.",
    "Ensemble, on tire plus fort.",
    "Chaque pas compte. Certains plus que d'autres."
  ];
  var MATIERES = ["Comptabilité", "Analyse financière", "Finance d'entreprise", "Fiscalité", "Mathématiques financières", "Marchés financiers"];
  var IDEES = ["Les Intouchables", "Les Indomptables", "Les Insaisissables", "Trio Infernal", "Les Trois Mousquetaires", "Les Derniers Debout", "Les Survivants", "Feu Vert", "Sang-Froid", "Zéro Faute", "Les Cerveaux en Feu", "Les Stratèges", "Les Têtes Chercheuses", "Les Électrons Libres", "Échec et Mat", "Plan B", "Code Rouge", "Mission Accomplie", "Les Outsiders", "Les Imbattables", "Les Increvables", "Les Audacieux", "Les Visionnaires", "Les Alchimistes", "Les Magiciens du Chiffre", "Les Ninjas du Bilan", "Les Rois du Calcul", "Les Génies du Chrono", "Les Fous du Chrono", "Les Lions de l'Atlas", "Les Faucons de Marrakech", "Les Gazelles Rapides", "Les Fennecs", "Les Aigles Royaux", "Les Phénix", "Les Titans", "Les Samouraïs", "Les Comètes", "Les Météores", "Les Ombres", "Les Fantômes du Classement", "Le Triangle d'Or", "Les As de Cœur", "Le Dernier Round", "Les Survivants du 29", "Les Joueurs de l'Ombre", "Les Conquérants", "Les Pionniers", "Les Sans Limites", "Team Sang-Froid", "Cash Flow Squad", "Effet de Levier", "Les Bilans Positifs", "Les Haussiers", "Les Dividendes", "Return on Brains"];
  var MOTS_A_VERIFIER = ["con", "conne", "connard", "connasse", "pute", "putain", "merde", "encul", "salop", "nique", "niqu", "batard", "bâtard", "bordel",
    "chienne", "pd", "fdp", "ntm", "tg", "zebi", "zeb", "zab", "9a7ba", "qahba", "kahba", "7mar", "hmar", "zamel", "zml", "tabon", "t9wad", "fuck", "shit", "bitch", "dick", "sex", "porn"];
  function sansAccents(t) { return String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, ""); }
  function nomSuspect(t) {
    var l = sansAccents(t).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
    return MOTS_A_VERIFIER.some(function (m) { return l.some(function (w) { return w === m || (m.length >= 5 && w.indexOf(m) === 0); }); });
  }
  function cleNom(t) { return sansAccents(t).toLowerCase().replace(/[^a-z0-9]/g, ""); }

  /* ------------------------------------------------------------ état */
  var cfgI = null, ecolesTxt = null, noms = {}, charge = { cfg: false, ec: false, noms: false }, demarre = false;
  var courant = null;               /* inscription en cours de modification : { id, data } */
  var brouillon = nouveauBrouillon();
  var etapeCourante = 1, ecranCourant = "e-chargement";
  var CLE_IDS = "oly_insc_ids";
  function mesIds() { try { return JSON.parse(localStorage.getItem(CLE_IDS)) || []; } catch (e) { return []; } }
  function memoriser(id) { var l = mesIds().filter(function (x) { return x !== id; }); l.push(id); try { localStorage.setItem(CLE_IDS, JSON.stringify(l)); } catch (e) {} }
  function nouveauBrouillon() { return { ecole: "", equipe: "", tel: "", j: [{ prenom: "", nom: "" }, { prenom: "", nom: "" }, { prenom: "", nom: "" }] }; }
  function genId() { return "i" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

  function C() { return Object.assign({}, DEFAUT, cfgI || {}); }
  function ecoles() {
    return String(ecolesTxt != null ? ecolesTxt : ECOLES_DEFAUT).split(/\n/).map(function (l) { return l.split("|").map(function (x) { return x.trim(); }); })
      .filter(function (c) { return c[0]; })
      .map(function (c) { return { nom: c[0], prefixe: (c[1] || c[0].replace(/[^A-Za-z]/g, "").slice(0, 4)).toUpperCase().replace(/\s+/g, ""), n: Math.max(0, Number(c[2]) || 0) }; });
  }
  function ecoleDe(p) { return ecoles().filter(function (e) { return e.prefixe === p; })[0] || null; }
  function dateEvt() {
    var m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(C().evenement || "");
    return m ? new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 9), +(m[5] || 0)) : null;
  }
  function ouvert() { var c = cfgI || {}; return c.ouvert === true && !(c.fin && db.now() > c.fin); }
  function hhmm(d) { return ("0" + d.getHours()).slice(-2) + "h" + ("0" + d.getMinutes()).slice(-2); }
  function dateLongue(d) { var s = d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" }); return s; }
  function dateCourte(d) { return ("0" + d.getDate()).slice(-2) + " · " + ("0" + (d.getMonth() + 1)).slice(-2) + " · " + d.getFullYear(); }
  function heureTxt(h) { var m = /^(\d{1,2}):(\d{2})$/.exec(h || ""); return m ? (+m[1]) + "\u00a0h" + (m[2] !== "00" ? "\u00a0" + m[2] : "") : ""; }

  /* ------------------------------------------------------------ compte à rebours */
  function compteTxt() {
    var d = dateEvt(); if (!d) return "";
    var r = d.getTime() - db.now();
    if (r <= 0) return r > -6 * 3600e3 ? "<b>Le jeu a commencé.</b>" : "";
    var j = Math.floor(r / 864e5), h = Math.floor(r % 864e5 / 36e5), m = Math.floor(r % 36e5 / 6e4), s = Math.floor(r % 6e4 / 1e3);
    var p = function (x) { return ("0" + x).slice(-2); };
    return "Le jeu commence dans<br><span class=\"nb\">" + (j ? "<b>" + j + "</b> j " : "") + "<b>" + p(h) + "</b> h <b>" + p(m) + "</b> min <b>" + p(s) + "</b> s</span>";
  }
  setInterval(function () { qa(".ci-compte").forEach(function (el) { el.innerHTML = compteTxt(); }); }, 1000);

  /* ------------------------------------------------------------ écrans */
  function montrer(id) {
    qa(".ecran").forEach(function (s) { s.classList.toggle("actif", s.id === id); });
    ecranCourant = id;
    window.scrollTo(0, 0);
    qa(".ci-compte").forEach(function (el) { el.innerHTML = compteTxt(); });
  }

  /* ---------- 0. invitation ---------- */
  var tapeEnCours = null;
  function seuil() {
    montrer("e-seuil");
    var d = dateEvt(), ec = ecoles(), nbEq = ec.reduce(function (a, e) { return a + e.n; }, 0);
    $("ci-quand").textContent = d ? dateCourte(d) + "  ·  " + hhmm(d) : "";
    $("ci-ou").textContent = C().lieu || "";
    $("ci-chiffres").textContent = ec.length + " écoles · " + (nbEq || "?") + " équipes · 1 seule au sommet";
    var carte = $("carte-inv"), txt = $("seuil-texte");
    carte.classList.remove("vue", "retournee"); $("b-entrer").classList.add("cache");
    taper(txt, ["Vous avez été repéré(e).", "Votre école vous lance un défi.", "Accepterez-vous de jouer ?"], function () { carte.classList.add("vue"); });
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
  $("b-entrer").onclick = function () { montrer("e-regles"); qa(".articles li").forEach(function (li) { li.style.animation = "none"; void li.offsetWidth; li.style.animation = ""; }); };

  /* ---------- 1. le jeu ---------- */
  function jeu() {
    montrer("e-jeu");
    var d = dateEvt(), ec = ecoles(), nbEq = ec.reduce(function (a, e) { return a + e.n; }, 0), c = C();
    var noms4 = ec.map(function (e) { return e.nom; });
    var listeEc = noms4.length > 1 ? noms4.slice(0, -1).join(", ") + " et " + noms4[noms4.length - 1] : noms4.join("");
    $("jeu-lead").innerHTML = (d ? "Le <b>" + E(dateLongue(d)) + "</b>" + (heureTxt(c.heureFin) ? ", de " + E(heureTxt(hhmm(d).replace("h", ":"))) + " à " + E(heureTxt(c.heureFin)) : "") + ", " : "") +
      (c.lieu ? "à <b>" + E(c.lieu) + "</b>, " : "") + "<b>" + ec.length + " écoles</b> s'affrontent&nbsp;: " + E(listeEc) + ".";
    $("jeu-jour").textContent = d ? "le " + d.getDate() + " " + d.toLocaleDateString("fr-FR", { month: "long" }) : "le jour J";
    $("chiffres").innerHTML = [[ec.length, "écoles"], [nbEq || 24, "équipes"], [3, "joueurs par équipe"], [1, "seule équipe au sommet", "r"]].map(function (x) {
      return '<div class="chiffre ' + (x[2] || "") + '"><b data-v="' + x[0] + '">0</b><small>' + x[1] + '</small></div>';
    }).join("") + '<div style="grid-column:1/-1" class="note-i centre" id="deja"></div>';
    majDeja();
    compter(qa("#chiffres b[data-v]"));
    $("enveloppes").innerHTML = INDICES.map(function (t, i) {
      var f = ["s-rond", "s-tri", "s-carre"][i % 3];
      return '<button class="env" data-i="' + i + '" aria-label="Épreuve ' + (i + 1) + '"><span class="ev-in"><span class="ev-f"><span class="' + f + '"></span><span class="num">ÉPREUVE ' + (i + 1) + '</span><span class="q">?</span></span>' +
        '<span class="ev-d">« ' + E(t) + ' »</span></span></button>';
    }).join("");
    qa("#enveloppes .env").forEach(function (b) { b.onclick = function () { b.classList.toggle("ouverte"); vibrer(15); }; });
    $("matieres").innerHTML = MATIERES.map(function (m, i) { return '<span class="matiere" style="animation-delay:' + (0.08 * i) + 's"><i>' + ["○", "△", "□"][i % 3] + '</i>' + E(m) + '</span>'; }).join("");
  }
  function majDeja() {
    var el = $("deja"); if (!el) return;
    var n = Object.keys(noms || {}).length;
    el.innerHTML = n ? "<b style='color:#fff'>" + n + "</b> équipe" + (n > 1 ? "s ont" : " a") + " déjà accepté l'invitation." : "Aucune équipe n'a encore accepté l'invitation. Serez-vous la première&nbsp;?";
  }
  function compter(els) {
    var t0 = performance.now();
    (function f(t) {
      var p = Math.min(1, (t - t0) / 1100), e = 1 - Math.pow(1 - p, 3);
      els.forEach(function (el) { el.textContent = Math.round(Number(el.getAttribute("data-v")) * e); });
      if (p < 1) requestAnimationFrame(f);
    })(t0);
  }
  $("b-ticket").onclick = function () { if (courant) confirmation(); else seuil(); };

  /* ---------- 2. règlement ---------- */
  var REFUS = ["Vraiment ?", "Il est un peu tard pour reculer…", "Vos coéquipiers comptent sur vous.", "Ce bouton ne mène nulle part. 😉"], nRefus = 0;
  $("b-refuser").onclick = function () {
    var b = this; b.classList.remove("secoue"); void b.offsetWidth; b.classList.add("secoue");
    $("refus-msg").textContent = REFUS[Math.min(nRefus++, REFUS.length - 1)];
    vibrer([40, 40, 40]);
  };
  $("b-accepter").onclick = function () { vibrer([30, 60, 30]); formulaire(1); };

  /* ---------- 3. formulaire ---------- */
  function formulaire(k) {
    if (!ouvert()) return courant ? confirmation() : ferme();
    montrer("e-form"); remplirChamps(); etape(k || 1);
  }
  function etape(k) {
    etapeCourante = k;
    qa(".etape").forEach(function (s) { s.classList.toggle("actif", s.id === "et-" + k); });
    qa("#etapes .et").forEach(function (s) { var n = +s.getAttribute("data-et"); s.classList.toggle("actif", n === k); s.classList.toggle("fait", n < k); });
    if (k === 1) { rendreEcoles(); majNom(); }
    if (k === 2) majJoueurs();
    if (k === 3) rendreRecap();
    window.scrollTo(0, 0);
  }
  qa("[data-retour]").forEach(function (b) { b.onclick = function () { etape(+b.getAttribute("data-retour")); }; });

  function remplirChamps() {
    $("f-equipe").value = brouillon.equipe; $("f-tel").value = brouillon.tel;
    qa("[data-j]").forEach(function (inp) { inp.value = brouillon.j[+inp.getAttribute("data-j")][inp.getAttribute("data-c")]; });
    $("f-ok").checked = false;
  }
  function inscritsEcole(p) {
    var mon = courant && courant.id;
    return Object.keys(noms || {}).map(function (k) { return noms[k]; }).filter(function (x) { return x && x.e === p && x.i !== mon; }).length;
  }
  function rendreEcoles() {
    $("ecoles").innerHTML = ecoles().map(function (e) {
      var n = inscritsEcole(e.prefixe);
      return '<button type="button" role="radio" class="ec' + (brouillon.ecole === e.prefixe ? " choisie" : "") + '" data-ec="' + E(e.prefixe) + '" aria-checked="' + (brouillon.ecole === e.prefixe) + '">' +
        '<b>' + E(e.nom) + '</b><small>' + (n ? n + " équipe" + (n > 1 ? "s" : "") + " déjà inscrite" + (n > 1 ? "s" : "") : "Aucune équipe inscrite") + '</small></button>';
    }).join("");
    qa("#ecoles .ec").forEach(function (b) {
      b.onclick = function () { brouillon.ecole = b.getAttribute("data-ec"); $("err-ecole").textContent = ""; rendreEcoles(); apercu("ap-1"); };
    });
  }

  /* nom de l'équipe */
  function propre(t) { return String(t || "").replace(/\s+/g, " ").trim(); }
  function etatNom() {
    var n = propre(brouillon.equipe), k = cleNom(n);
    if (!n) return { ok: false, msg: "" };
    if (!/^[\p{L}\p{N}][\p{L}\p{N} '’\-&!?.]*$/u.test(n)) return { ok: false, c: "ko", msg: "Lettres, chiffres, espaces et - ' & ! ? . uniquement (pas d'emoji)." };
    if (k.length < 2) return { ok: false, c: "ko", msg: "Un peu court…" };
    if (nomSuspect(n)) return { ok: false, c: "ko", msg: "Ce nom risque d'être refusé. Choisissez-en un autre." };
    var pris = noms[k];
    if (pris && (!courant || pris.i !== courant.id)) return { ok: false, c: "ko", msg: "✗ Ce nom est déjà pris par une autre équipe." };
    return { ok: true, c: "ok", msg: "✓ Disponible" };
  }
  function majNom() {
    var s = etatNom(), inp = $("f-equipe");
    $("nom-etat").className = s.c || ""; $("nom-etat").textContent = s.msg;
    $("nom-cpt").textContent = propre(brouillon.equipe).length + " / 30";
    inp.classList.toggle("valide", !!s.ok); inp.classList.toggle("invalide", !s.ok && !!s.c);
    apercu("ap-1");
  }
  $("f-equipe").oninput = function () { brouillon.equipe = this.value; majNom(); };
  function majuscule(t) { t = propre(t); return t.charAt(0).toLocaleUpperCase("fr") + t.slice(1); }
  $("f-equipe").onblur = function () { brouillon.equipe = majuscule(this.value); this.value = brouillon.equipe; majNom(); };
  $("b-inspi").onclick = function () {
    var b = this, libres = IDEES.filter(function (x) { return !noms[cleNom(x)] && x !== brouillon.equipe; });
    if (!libres.length) return;
    b.classList.remove("roule"); void b.offsetWidth; b.classList.add("roule");
    brouillon.equipe = libres[Math.floor(Math.random() * libres.length)]; $("f-equipe").value = brouillon.equipe; majNom(); vibrer(15);
  };
  $("b-et1").onclick = function () {
    var ok = true;
    if (!brouillon.ecole) { $("err-ecole").textContent = "Choisissez votre école."; ok = false; }
    brouillon.equipe = majuscule($("f-equipe").value); $("f-equipe").value = brouillon.equipe;
    var s = etatNom();
    if (!s.ok) { majNom(); if (!s.msg) { $("nom-etat").className = "ko"; $("nom-etat").textContent = "Donnez un nom à votre équipe."; } secouer($("f-equipe")); ok = false; }
    if (ok) etape(2);
  };

  /* joueurs */
  function fmtPrenom(t) {
    return propre(t).toLocaleLowerCase("fr").replace(/(^|[\s\-'’])(\p{L})/gu, function (m, a, b) { return a + b.toLocaleUpperCase("fr"); });
  }
  function fmtNom(t) { return propre(t).toLocaleUpperCase("fr"); }
  var RX_NOM = /^\p{L}[\p{L}\s\-'’]*$/u;
  function complet(j) { return fmtPrenom(j.prenom) + " " + fmtNom(j.nom); }
  function majJoueurs() {
    brouillon.j.forEach(function (j, i) {
      var p = propre(j.prenom), n = propre(j.nom), el = document.querySelector('[data-ap="' + i + '"]');
      el.innerHTML = p || n ? "Affiché : <b>" + E(fmtPrenom(p)) + " " + E(fmtNom(n)) + "</b>" : "";
    });
    apercu("ap-1");
  }
  qa("[data-j]").forEach(function (inp) {
    inp.oninput = function () { brouillon.j[+inp.getAttribute("data-j")][inp.getAttribute("data-c")] = inp.value; inp.classList.remove("invalide"); majJoueurs(); };
    inp.onblur = function () {
      var c = inp.getAttribute("data-c"), v = c === "prenom" ? fmtPrenom(inp.value) : fmtNom(inp.value);
      inp.value = v; brouillon.j[+inp.getAttribute("data-j")][c] = v; majJoueurs();
    };
  });
  $("f-tel").oninput = function () { brouillon.tel = this.value; this.classList.remove("invalide"); };
  $("b-et2").onclick = function () {
    var err = "", vus = {};
    qa("[data-j]").forEach(function (inp) {
      var v = propre(inp.value), bad = !v || !RX_NOM.test(v) || v.length > 40;
      inp.classList.toggle("invalide", bad);
      if (bad && !err) err = !v ? "Renseignez le prénom et le nom des trois joueurs." : "Les noms ne doivent contenir que des lettres, espaces, tirets ou apostrophes.";
    });
    if (!err) brouillon.j.forEach(function (j) { var k = cleNom(complet(j)); if (vus[k]) err = "Deux joueurs portent le même nom : vérifiez la saisie."; vus[k] = 1; });
    var tel = propre($("f-tel").value);
    if (!err && tel && !/^\+?[\d\s.\-]{8,20}$/.test(tel)) { err = "Le numéro de téléphone semble incorrect (ou laissez-le vide)."; $("f-tel").classList.add("invalide"); }
    $("err-j").textContent = err;
    if (err) { secouer($("b-et2")); return; }
    brouillon.j = brouillon.j.map(function (j) { return { prenom: fmtPrenom(j.prenom), nom: fmtNom(j.nom) }; });
    brouillon.tel = tel;
    etape(3);
  };

  /* aperçu « dalle » de l'écran géant */
  function apercu(id) {
    var el = $(id); if (!el) return;
    var n = propre(brouillon.equipe), e = ecoleDe(brouillon.ecole);
    var pr = brouillon.j.map(function (j) { return fmtPrenom(j.prenom).split(" ")[0]; }).filter(Boolean);
    el.innerHTML = '<div class="da-nom' + (n ? "" : " vide") + '">' + E(n || "Votre nom ici") + '</div>' +
      '<div class="da-code">' + E(e ? e.prefixe + "0··" : "CODE") + '</div>' +
      '<div class="da-prenoms">' + (pr.length ? E(pr.join(" · ")) : "Prénom · Prénom · Prénom") + '</div>';
  }
  function rendreRecap() {
    apercu("ap-3");
    var e = ecoleDe(brouillon.ecole);
    $("recap").innerHTML = [["Équipe", brouillon.equipe], ["École", e ? e.nom : brouillon.ecole],
      ["Chef d'équipe ★", complet(brouillon.j[0])], ["Joueur 2", complet(brouillon.j[1])], ["Joueur 3", complet(brouillon.j[2])]]
      .concat(brouillon.tel ? [["Téléphone", brouillon.tel]] : [])
      .map(function (r) { return "<div><span>" + E(r[0]) + "</span><b>" + E(r[1]) + "</b></div>"; }).join("");
    $("err-envoi").textContent = "";
  }
  $("b-envoyer").onclick = function () {
    var b = this;
    if (!$("f-ok").checked) { $("err-envoi").textContent = "Cochez la case pour confirmer que vous avez tout vérifié."; secouer($("f-ok").parentNode); return; }
    if (!ouvert()) { $("err-envoi").textContent = "Les inscriptions viennent d'être closes."; return; }
    var s = etatNom(); if (!s.ok) { etape(1); return; }
    b.disabled = true; b.textContent = "Envoi…";
    var id = courant ? courant.id : genId(), u = db.uid(), k = cleNom(brouillon.equipe), e = ecoleDe(brouillon.ecole) || { nom: brouillon.ecole, prefixe: brouillon.ecole };
    var ancien = courant && courant.data || {}, ancienneCle = ancien.cleNom;
    db.get("inscriptionsNoms/" + k).then(function (x) {
      if (x && x.i !== id) throw new Error("pris");
      var data = {
        u: u, equipe: propre(brouillon.equipe), cleNom: k, ecole: e.nom, ecolePrefixe: e.prefixe,
        membres: brouillon.j.map(function (j) { return { prenom: j.prenom, nom: j.nom }; }),
        tel: brouillon.tel || null, cree: ancien.cree || TS, maj: TS
      };
      if (ancien.eid) data.eid = ancien.eid;
      if (ancien.transfere) data.transfere = ancien.transfere;
      var maj = {};
      maj["inscriptions/" + id] = data;
      maj["inscriptionsNoms/" + k] = { u: u, i: id, e: e.prefixe, c: (x && x.c) || (ancienneCle && noms[ancienneCle] && noms[ancienneCle].c) || TS };
      if (ancienneCle && ancienneCle !== k) maj["inscriptionsNoms/" + ancienneCle] = null;
      return db.update("", maj).then(function () { return db.get("inscriptions/" + id); });
    }).then(function (d) {
      memoriser(id); courant = { id: id, data: d }; b.disabled = false; b.textContent = "Envoyer l'inscription";
      vibrer([40, 50, 80]); confirmation();
    }).catch(function (err) {
      b.disabled = false; b.textContent = "Envoyer l'inscription";
      if (err && err.message === "pris") { $("err-envoi").textContent = "Ce nom vient d'être pris par une autre équipe. Choisissez-en un autre."; return; }
      $("err-envoi").textContent = ouvert() ? "L'envoi n'a pas abouti (" + ((err && (err.code || err.message)) || "erreur") + "). Vérifiez votre connexion et réessayez." : "Les inscriptions sont closes.";
    });
  };

  /* ---------- 4. confirmation ---------- */
  function confirmation() {
    var d = (courant && courant.data) || {};
    var m = OLY_membres(d);
    $("ticket").innerHTML = '<div class="tampon">INSCRITE</div>' +
      '<div class="tk-haut"><div class="tk-sur">INVITATION ACCEPTÉE</div><div class="tk-nom">' + E(d.equipe) + '</div><div class="tk-ecole">' + E(d.ecole || "") + '</div></div>' +
      '<div class="tk-perf"></div><div class="tk-bas"><div class="tk-joueurs">' + m.map(function (j, i) {
        return '<div class="tk-j"><span class="j-num"' + (i ? "" : ' style="background:var(--ir);border-color:var(--ir);color:#fff"') + '>' + (i + 1) + '</span><span>' + E(j.prenom + " " + j.nom) + '</span>' + (i ? "" : '<span class="chefb">★ CHEF</span>') + '</div>';
      }).join("") + '</div><div class="tk-dossier">DOSSIER N° ' + E(String(courant.id).slice(-6).toUpperCase()) + '</div></div>';
    var dt = dateEvt(), c = C();
    $("rdv").innerHTML = (dt ? '<span class="gros">' + E(dateLongue(dt).replace(/^./, function (x) { return x.toUpperCase(); })) + " · " + E(hhmm(dt)) + "</span>" : "") +
      (c.lieu ? "à " + E(c.lieu) + ". " : "") + "Soyez à l'heure, et venez avec au moins un téléphone chargé par équipe." +
      '<div class="ci-compte">' + compteTxt() + '</div>' +
      '<span class="note-i" style="display:block;margin-top:10px">Faites une capture d\'écran de ce ticket. Puis découvrez ce qui vous attend…</span>';
    $("b-modifier").classList.toggle("cache", !ouvert());
    montrer("e-ok");
  }
  function OLY_membres(d) {
    var m = d.membres || [];
    return (Array.isArray(m) ? m : Object.keys(m).sort().map(function (k) { return m[k]; })).filter(Boolean);
  }
  $("b-modifier").onclick = function () {
    var d = courant.data;
    brouillon = { ecole: d.ecolePrefixe || "", equipe: d.equipe || "", tel: d.tel || "", j: OLY_membres(d).map(function (j) { return { prenom: j.prenom || "", nom: j.nom || "" }; }) };
    while (brouillon.j.length < 3) brouillon.j.push({ prenom: "", nom: "" });
    formulaire(1);
  };
  $("b-decouvrir").onclick = function () { jeu(); };

  /* ---------- fermé ---------- */
  function ferme() {
    var jamais = !cfgI || cfgI.ouvert == null;
    $("ferme-titre").textContent = jamais ? "Les inscriptions ne sont pas encore ouvertes." : "Les inscriptions sont closes.";
    $("ferme-txt").textContent = jamais ? "Gardez ce lien précieusement : il s'activera bientôt." : "Les équipes sont au complet. Que le jeu commence…";
    montrer("e-ferme");
  }

  /* ------------------------------------------------------------ utilitaires */
  function vibrer(p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) {} }
  function secouer(el) { if (!el) return; el.classList.remove("secoue"); void el.offsetWidth; el.classList.add("secoue"); vibrer([30, 30, 30]); }

  /* ------------------------------------------------------------ démarrage */
  function pret() { return charge.cfg && charge.ec && charge.noms; }
  function demarrer() {
    if (demarre || !pret()) return; demarre = true;
    var u = db.uid();
    Promise.all(mesIds().map(function (id) {
      return db.get("inscriptions/" + id).then(function (d) { return d && d.u === u ? { id: id, data: d } : null; }).catch(function () { return null; });
    })).then(function (l) {
      l = l.filter(Boolean);
      if (l.length) { courant = l[l.length - 1]; confirmation(); }
      else if (!ouvert()) ferme();
      else seuil();
    });
  }
  function surChangement() {
    if (!demarre) return demarrer();
    if (ecranCourant === "e-ferme" && ouvert()) seuil();
    else if (ecranCourant === "e-form" && etapeCourante === 1) { rendreEcoles(); majNom(); }
    else if (ecranCourant === "e-ok") $("b-modifier").classList.toggle("cache", !ouvert());
    majDeja();
  }
  db.ready().then(function () {
    db.on("config/inscriptions", function (v) { cfgI = v; charge.cfg = true; surChangement(); });
    db.on("config/ecoles", function (v) { ecolesTxt = v; charge.ec = true; surChangement(); });
    db.on("inscriptionsNoms", function (v) { noms = v || {}; charge.noms = true; surChangement(); });
  }).catch(function (e) {
    $("e-chargement").innerHTML = '<p class="centre" style="padding-top:30vh">Connexion impossible : ' + E(e.message || e) + '</p>';
  });
  window.OLY_INSC = { etat: function () { return { courant: courant, brouillon: brouillon, ecran: ecranCourant }; } };
})();
