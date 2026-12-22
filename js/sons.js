/* =========================================================================
   SONS — tout est synthétisé dans le navigateur (aucun fichier, libre de droits)
   Musique d'ambiance : générée, ou fichier son/ambiance.mp3 si vous l'ajoutez.
   Boucles de jeu (1,2,3 Soleil / Carrousel) : fichiers son/soleil.mp3 et
   son/carrousel.mp3 si vous les ajoutez, sinon mélodies originales générées.
   ========================================================================= */
(function () {
  "use strict";
  var OLY = window.OLY;
  var ctx = null, maitre = null, busEffets = null, busMusique = null, actif = false;
  var reglages = { musique: true, source: "generee", volMusique: 0.35, volEffets: 0.8, silence: false, boucles: true, volBoucle: 0.6 };
  var musique = null, audioFichier = null, attenuee = false;
  var busBoucle = null, boucle = null, boucleVoulue = null, fichiersAbsents = {};

  function init() {
    if (ctx) return true;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    maitre = ctx.createGain(); maitre.connect(ctx.destination);
    busEffets = ctx.createGain(); busEffets.connect(maitre);
    busMusique = ctx.createGain(); busMusique.connect(maitre);
    busBoucle = ctx.createGain(); busBoucle.connect(maitre);
    appliquerVolumes();
    return true;
  }
  function appliquerVolumes() {
    if (!ctx) return;
    var t = ctx.currentTime;
    maitre.gain.setTargetAtTime(reglages.silence ? 0 : 1, t, 0.05);
    busEffets.gain.setTargetAtTime(reglages.volEffets, t, 0.05);
    var vm = reglages.musique && !boucle ? reglages.volMusique * (attenuee ? 0.3 : 1) : 0;
    busMusique.gain.setTargetAtTime(vm, t, 0.4);
    if (audioFichier) audioFichier.volume = reglages.silence || !reglages.musique || boucle ? 0 : Math.min(1, reglages.volMusique * (attenuee ? 0.3 : 1));
    var vb = reglages.boucles === false ? 0 : Number(reglages.volBoucle == null ? 0.6 : reglages.volBoucle);
    busBoucle.gain.setTargetAtTime(vb, t, 0.15);
    if (boucle && boucle.audio) boucle.audio.volume = reglages.silence ? 0 : Math.min(1, vb);
  }

  /* ---------- briques ---------- */
  function osc(type, f, debut, duree, vol, fFin, bus) {
    var o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + (debut || 0);
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (fFin) o.frequency.exponentialRampToValueAtTime(fFin, t + duree);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
    o.connect(g); g.connect(bus || busEffets); o.start(t); o.stop(t + duree + 0.05);
  }
  function bruit(debut, duree, vol, filtre, fFiltre, fFin) {
    var n = Math.floor(ctx.sampleRate * duree), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime + (debut || 0);
    s.buffer = b; f.type = filtre || "bandpass"; f.frequency.setValueAtTime(fFiltre || 1000, t);
    if (fFin) f.frequency.exponentialRampToValueAtTime(fFin, t + duree);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
    s.connect(f); f.connect(g); g.connect(busEffets); s.start(t);
  }

  var EFFETS = {
    buzz: function () { osc("sawtooth", 140, 0, 0.45, 0.35); osc("square", 147, 0, 0.45, 0.18); },
    tic: function () { osc("square", 1400, 0, 0.05, 0.25); },
    tac: function () { osc("square", 1000, 0, 0.05, 0.25); },
    gong: function () { osc("sine", 110, 0, 2.2, 0.5); osc("sine", 165, 0, 1.6, 0.25); osc("triangle", 220, 0, 1.2, 0.12); },
    juste: function () { osc("triangle", 660, 0, 0.18, 0.3); osc("triangle", 880, 0.12, 0.3, 0.3); },
    faux: function () { osc("sawtooth", 220, 0, 0.25, 0.2, 140); osc("sawtooth", 180, 0.2, 0.35, 0.2, 110); },
    pas: function () { bruit(0, 0.08, 0.5, "lowpass", 300); bruit(0.18, 0.08, 0.4, "lowpass", 280); },
    craque: function () { for (var i = 0; i < 6; i++) bruit(i * 0.035, 0.05, 0.5, "bandpass", 1800 + Math.random() * 1500); },
    casse: function () { EFFETS.craque(); bruit(0.2, 0.5, 0.6, "lowpass", 900, 200); },
    verre: function () { bruit(0, 0.9, 0.7, "highpass", 3000, 8000); for (var i = 0; i < 8; i++) osc("sine", 2500 + Math.random() * 3500, Math.random() * 0.4, 0.3, 0.06); },
    whoosh: function () { bruit(0, 0.6, 0.35, "bandpass", 300, 2500); },
    corde: function () { bruit(0, 0.25, 0.35, "lowpass", 600); osc("sawtooth", 90, 0, 0.3, 0.15, 60); },
    epee: function () { bruit(0, 0.3, 0.3, "highpass", 2000, 6000); osc("triangle", 1200, 0.05, 0.4, 0.15, 900); },
    elimination: function () { osc("sawtooth", 300, 0, 0.9, 0.25, 60); bruit(0, 0.5, 0.3, "lowpass", 400); },
    victoire: function () { [659, 988, 1319].forEach(function (f, i) { osc("sine", f, i * 0.09, 0.7, 0.14); }); },
    joker: function () { for (var i = 0; i < 10; i++) osc("sine", 900 + i * 120, i * 0.05, 0.25, 0.12); },
    roue: function () { osc("square", 900, 0, 0.03, 0.12); },
    gel: function () { for (var i = 0; i < 5; i++) osc("sine", 2000 - i * 200, i * 0.06, 0.4, 0.1); bruit(0, 0.4, 0.2, "highpass", 5000); },
    depart: function () { osc("square", 880, 0, 0.12, 0.2); },
    go: function () { osc("square", 1320, 0, 0.5, 0.25); },
    porte: function () { bruit(0, 0.25, 0.6, "lowpass", 260, 90); osc("sine", 70, 0, 0.3, 0.3, 45); bruit(0.02, 0.06, 0.25, "bandpass", 2500); },
    /* dalle qui s'éteint : relais électrique + bourdonnement qui retombe */
    extinction: function () {
      bruit(0, 0.04, 0.9, "highpass", 1500);
      osc("square", 60, 0.01, 0.12, 0.25, 40);
      osc("sawtooth", 120, 0.02, 0.9, 0.18, 28);
      osc("sine", 240, 0.02, 0.6, 0.08, 50);
      bruit(0.05, 0.5, 0.25, "lowpass", 500, 80);
    },
    /* annonce / révélation forte */
    impact: function () { osc("sine", 60, 0, 1.2, 0.5, 30); bruit(0, 0.6, 0.45, "lowpass", 1200, 100); osc("sawtooth", 110, 0, 0.5, 0.12, 55); },
    feuArtifice: function () { osc("sine", 700 + Math.random() * 500, 0, 0.5, 0.05, 1600); bruit(0.45, 0.6, 0.3, "bandpass", 1500 + Math.random() * 2000, 400); },
    poupee: function () { bruit(0, 0.7, 0.25, "bandpass", 500, 180); osc("sine", 300, 0.55, 0.6, 0.2, 150); osc("square", 74, 0.6, 0.5, 0.08); }
  };

  /* ---------- musique générée : nappe sombre + pulsation + arpège ---------- */
  function demarrerMusiqueGeneree() {
    if (musique) return;
    if (reglages.source === "tambours" || reglages.source === "electro" || reglages.source === "horloge") return demarrerVariante(reglages.source);
    var noeuds = [], t0 = ctx.currentTime;
    var filtre = ctx.createBiquadFilter(); filtre.type = "lowpass"; filtre.frequency.value = 700; filtre.connect(busMusique);
    [55, 55.4, 82.4].forEach(function (f) {
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "sawtooth"; o.frequency.value = f; g.gain.value = 0.06;
      o.connect(g); g.connect(filtre); o.start(t0); noeuds.push(o);
    });
    var lfo = ctx.createOscillator(), lg = ctx.createGain();
    lfo.frequency.value = 0.07; lg.gain.value = 350; lfo.connect(lg); lg.connect(filtre.frequency); lfo.start(t0); noeuds.push(lfo);
    var echo = ctx.createDelay(); echo.delayTime.value = 0.45;
    var fb = ctx.createGain(); fb.gain.value = 0.35; echo.connect(fb); fb.connect(echo); echo.connect(busMusique);
    var gamme = [220, 261.6, 293.7, 329.6, 392, 440, 523.3], pas = 0;
    var minuteur = setInterval(function () {
      if (!ctx) return;
      var t = ctx.currentTime;
      if (pas % 4 === 0) {   /* pulsation grave */
        var k = ctx.createOscillator(), kg = ctx.createGain();
        k.frequency.setValueAtTime(90, t); k.frequency.exponentialRampToValueAtTime(40, t + 0.25);
        kg.gain.setValueAtTime(0.25, t); kg.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
        k.connect(kg); kg.connect(busMusique); k.start(t); k.stop(t + 0.35);
      }
      if (Math.random() < 0.55) {   /* arpège */
        var o = ctx.createOscillator(), g = ctx.createGain(), f = gamme[Math.floor(Math.random() * gamme.length)];
        o.type = "triangle"; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
        o.connect(g); g.connect(echo); g.connect(busMusique); o.start(t); o.stop(t + 0.7);
      }
      pas++;
    }, 300);
    musique = { arreter: function () { clearInterval(minuteur); noeuds.forEach(function (n) { try { n.stop(); } catch (e) {} }); } };
  }
  /* ---------- autres ambiances générées (compositions originales) ---------- */
  function kick(t, f0, vol, bus) {
    var k = ctx.createOscillator(), kg = ctx.createGain();
    k.frequency.setValueAtTime(f0 || 110, t); k.frequency.exponentialRampToValueAtTime(38, t + 0.3);
    kg.gain.setValueAtTime(vol || 0.3, t); kg.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
    k.connect(kg); kg.connect(bus || busMusique); k.start(t); k.stop(t + 0.45);
  }
  function souffle(t, duree, vol, f, bus) {
    var n = Math.floor(ctx.sampleRate * duree), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    var s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = b; fl.type = "bandpass"; fl.frequency.value = f || 2500; g.gain.value = vol;
    s.connect(fl); fl.connect(g); g.connect(bus || busMusique); s.start(t);
  }
  function tonMus(type, f, t, duree, vol, fFin, bus) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (fFin) o.frequency.exponentialRampToValueAtTime(fFin, t + duree);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
    o.connect(g); g.connect(bus || busMusique); o.start(t); o.stop(t + duree + 0.05);
  }
  function demarrerVariante(style, busV) {
    var bus = busV || busMusique;
    var K = function (t, f0, vol) { kick(t, f0, vol, bus); }, Sf = function (t, d, vol, f) { souffle(t, d, vol, f, bus); },
      T = function (type, f, t, d, vol, fFin) { tonMus(type, f, t, d, vol, fFin, bus); };
    var pas = 0, prochain = ctx.currentTime + 0.1, noeuds = [];
    var PAS = style === "tambours" ? 0.2 : style === "electro" ? 0.125 : 0.5;
    if (style !== "horloge") {   /* nappe grave commune */
      var fl = ctx.createBiquadFilter(); fl.type = "lowpass"; fl.frequency.value = style === "electro" ? 500 : 300; fl.connect(bus);
      (style === "electro" ? [49, 73.4] : [41.2, 61.7]).forEach(function (f) {
        var o = ctx.createOscillator(), g = ctx.createGain(); o.type = "sawtooth"; o.frequency.value = f; g.gain.value = 0.05; o.connect(g); g.connect(fl); o.start(); noeuds.push(o);
      });
    }
    var basseE = [37, 37, 40, 37, 44, 37, 42, 40];
    var minuteur = setInterval(function () {
      if (!ctx) return;
      while (prochain < ctx.currentTime + 0.3) {
        var t = prochain, i = pas;
        if (style === "tambours") {
          var motif = [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 0];
          if (motif[i % 16]) K(t, 95, 0.32);
          if (i % 8 === 4) Sf(t, 0.18, 0.25, 1800);
          if (i % 2 === 1 && Math.random() < 0.5) Sf(t, 0.05, 0.12, 5000);
          if (i % 32 === 0) T("sine", 82.4, t, 3, 0.12, 80);
        } else if (style === "electro") {
          if (i % 4 === 0) K(t, 120, 0.3);
          if (i % 4 === 2) Sf(t, 0.04, 0.12, 7000);
          if (i % 2 === 0) { var m = basseE[Math.floor(i / 8) % basseE.length] + (i % 8 === 6 ? 12 : 0); T("square", hz(m), t, 0.11, 0.06); }
          if (i % 16 === 8 && Math.random() < 0.7) T("sawtooth", hz(64 + [0, 3, 7, 10][Math.floor(Math.random() * 4)]), t, 0.5, 0.035);
        } else {   /* horloge : tic-tac + battement de cœur + tension */
          T("square", i % 2 ? 1000 : 1400, t, 0.03, 0.08);
          if (i % 4 === 0) { K(t, 70, 0.28); K(t + 0.18, 60, 0.2); }
          if (i % 16 === 0) T("sine", 110, t, 7, 0.06, 116);
        }
        pas++; prochain += PAS;
      }
    }, 60);
    var h = { arreter: function () { clearInterval(minuteur); noeuds.forEach(function (n) { try { n.stop(); } catch (e) {} }); } };
    if (bus === busMusique) musique = h;
    return h;
  }

  /* ---------- boucles de jeu : mélodies ORIGINALES (fallback si pas de fichier) ---------- */
  function hz(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function noteBoite(m, t, vol, duree) {   /* timbre « boîte à musique » */
    [[1, 1], [2.01, 0.35], [3.98, 0.12]].forEach(function (h) {
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "sine"; o.frequency.value = hz(m) * h[0];
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * h[1], t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
      o.connect(g); g.connect(busBoucle); o.start(t); o.stop(t + duree + 0.05);
    });
  }
  function noteXylo(m, t, vol) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = "triangle"; o.frequency.value = hz(m);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    o.connect(g); g.connect(busBoucle); o.start(t); o.stop(t + 0.4);
  }
  var PARTITIONS = {
    /* comptine pentatonique (do majeur), croches à 0,22 s */
    soleil: { pas: 0.22, voix: function (i, t) {
      var mel = [67, 64, 67, 69, 67, 64, 0, 0, 67, 64, 67, 69, 67, 64, 0, 0, 72, 69, 67, 64, 62, 64, 67, 0, 62, 62, 64, 67, 64, 60, 0, 0];
      var m = mel[i % mel.length]; if (m) noteXylo(m, t, 0.22);
      if (i % 4 === 0) noteXylo(48, t, 0.12);
      if (i % 2 === 1) { var o = ctx.createOscillator(), g = ctx.createGain(); o.type = "square"; o.frequency.value = 2400;
        g.gain.setValueAtTime(0.03, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.03); o.connect(g); g.connect(busBoucle); o.start(t); o.stop(t + 0.05); }
    } },
    /* valse de boîte à musique en la mineur, 3 temps par mesure à 0,34 s */
    carrousel: { pas: 0.34, voix: function (i, t) {
      var mel = [76, 81, 84, 83, 81, 76, 77, 81, 77, 76, 0, 71, 72, 76, 81, 79, 77, 76, 74, 76, 77, 76, 0, 0,
                 76, 81, 84, 86, 84, 83, 81, 77, 74, 76, 80, 83, 81, 79, 77, 76, 74, 71, 72, 71, 68, 69, 0, 0];
      var basses = [45, 45, 50, 52, 45, 53, 50, 52, 45, 50, 53, 52, 45, 52, 52, 45];
      var mineur = { 45: 1, 50: 1 }, mesure = Math.floor(i / 3) % basses.length, temps = i % 3, b = basses[mesure];
      var m = mel[i % mel.length]; if (m) noteBoite(m, t, 0.16, 1.4);
      if (temps === 0) noteBoite(b, t, 0.14, 1.0);
      else { noteBoite(b + 12 + (mineur[b] ? 3 : 4), t, 0.05, 0.5); noteBoite(b + 19, t, 0.05, 0.5); }
    } },
    /* fanfare de victoire (originale), ré majeur, 0,2 s par pas */
    victoire: { pas: 0.2, voix: function (i, t) {
      var mel = [62, 0, 66, 69, 74, 0, 74, 73, 71, 0, 73, 74, 76, 0, 0, 0, 74, 0, 71, 74, 78, 0, 76, 74, 73, 71, 73, 76, 74, 0, 0, 0];
      var acc = [[50, 57, 62], [55, 59, 62], [57, 61, 64], [50, 57, 62]], a = acc[Math.floor(i / 8) % 4], m = mel[i % mel.length];
      if (m) noteXylo(m, t, 0.2);
      if (i % 4 === 0) a.forEach(function (n) { noteBoite(n, t, 0.07, 0.9); });
      if (i % 2 === 0) { var o = ctx.createOscillator(), g = ctx.createGain(); o.type = "triangle"; o.frequency.value = hz(a[0] - 12);
        g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18); o.connect(g); g.connect(busBoucle); o.start(t); o.stop(t + 0.2); }
    } }
  };
  function boucleGeneree(nom) {
    var P = PARTITIONS[nom], i = 0, prochain = ctx.currentTime + 0.1;
    var minuteur = setInterval(function () {
      if (!ctx) return;
      while (prochain < ctx.currentTime + 0.25) { try { P.voix(i, prochain); } catch (e) {} i++; prochain += P.pas; }
    }, 60);
    return { nom: nom, arreter: function () { clearInterval(minuteur); } };
  }
  var STYLES_BOUCLE = { tambours: 1, electro: 1, horloge: 1 }, modeVoulu = "auto";
  function lancerAudio(nom, src, siErreur) {
    var a = new Audio(src); a.loop = true;
    boucle = { nom: nom, audio: a, arreter: function () { a.onerror = null; a.pause(); a.removeAttribute("src"); } };
    a.onerror = function () { if (boucle && boucle.audio === a) { boucle = null; appliquerVolumes(); if (siErreur) siErreur(); } };
    appliquerVolumes();
    a.play().catch(function () {});
  }
  function lancerBoucle(nom) {
    arreterBoucle();
    if (!actif || !ctx || reglages.boucles === false) return;
    var mode = modeVoulu || "auto", local = OLY.sonsLocaux && OLY.sonsLocaux.url(nom);
    if (mode === "fichier") mode = "auto";
    if (STYLES_BOUCLE[mode]) { boucle = demarrerVariante(mode, busBoucle); boucle.nom = nom; appliquerVolumes(); return; }
    if (mode === "melodie") { if (PARTITIONS[nom]) { boucle = boucleGeneree(nom); appliquerVolumes(); } return; }
    if (mode === "importe") { if (local) lancerAudio(nom, local, null); return; }
    if (mode === "auto" && local) { lancerAudio(nom, local, function () { if (boucleVoulue === nom) { modeVoulu = "dossier"; lancerBoucle(nom); } }); return; }
    /* dossier son/ (puis mélodie du jeu si elle existe) */
    if (!fichiersAbsents[nom]) {
      var a = new Audio(OLY.BASE + "son/" + nom + ".mp3"); a.loop = true;
      boucle = { nom: nom, audio: a, arreter: function () { a.onerror = null; a.pause(); a.removeAttribute("src"); } };
      a.onerror = function () { fichiersAbsents[nom] = 1; if (boucle && boucle.audio === a) { boucle = null; if (boucleVoulue === nom) lancerBoucle(nom); } };
      appliquerVolumes();
      a.play().catch(function () {});
    } else if (PARTITIONS[nom]) {
      boucle = boucleGeneree(nom); appliquerVolumes();
    }
    /* pas de fichier ni de mélodie intégrée : la musique d'ambiance continue */
  }
  function arreterBoucle() { if (boucle) { try { boucle.arreter(); } catch (e) {} boucle = null; appliquerVolumes(); } }

  var FICHIERS_MUSIQUE = { fichier: "son/ambiance.mp3", fichier2: "son/ambiance2.mp3", fichier3: "son/ambiance3.mp3" };
  function demarrerMusique() {
    if (!actif) return;
    if (musique) { musique.arreter(); musique = null; }
    var src = FICHIERS_MUSIQUE[reglages.source]; if (src) src = OLY.BASE + src;
    if (src) {
      if (audioFichier && audioFichier.getAttribute("data-src") !== src) { audioFichier.pause(); audioFichier = null; }
      if (!audioFichier) {
        audioFichier = new Audio(src); audioFichier.loop = true; audioFichier.setAttribute("data-src", src);
        audioFichier.onerror = function () { audioFichier = null; reglages.source = "generee"; demarrerMusique(); };
      }
      appliquerVolumes(); audioFichier.play().catch(function () {});
    } else {
      if (audioFichier) { audioFichier.pause(); }
      demarrerMusiqueGeneree();
    }
  }
  /* Chant de la poupée : fichier son/chant.mp3 s'il existe, sinon voix de synthèse coréenne */
  var chantAbsent = false;
  function chanter() {
    if (!actif || reglages.silence || reglages.chant === false) return;
    if (!chantAbsent) {
      var a = new Audio(OLY.BASE + "son/chant.mp3"); a.volume = Math.min(1, (reglages.volEffets != null ? reglages.volEffets : 0.8) + 0.1);
      a.onerror = function () { chantAbsent = true; chanter(); };
      a.play().catch(function () {});
      return;
    }
    try {
      if (!window.speechSynthesis) return;
      var u = new SpeechSynthesisUtterance("무궁화 꽃이 피었습니다"), voix = speechSynthesis.getVoices().filter(function (v) { return /^ko/i.test(v.lang); })[0];
      u.lang = "ko-KR"; if (voix) u.voice = voix; u.rate = 0.85; u.pitch = 1.35; u.volume = 1;
      speechSynthesis.cancel(); speechSynthesis.speak(u);
    } catch (e) {}
  }

  OLY.son = {
    activer: function () {
      if (!init()) return false;
      if (ctx.state === "suspended") ctx.resume();
      actif = true; demarrerMusique(); if (boucleVoulue) lancerBoucle(boucleVoulue); return true;
    },
    actif: function () { return actif; },
    jouer: function (nom) { if (actif && ctx && EFFETS[nom] && !reglages.silence) { try { EFFETS[nom](); } catch (e) {} } },
    /* Boucle de jeu : jouée tant qu'on ne l'arrête pas (la musique d'ambiance se tait pendant ce temps) */
    boucle: function (nom, mode) {
      var m = mode || "auto";
      if (nom && boucle && boucle.nom === nom && modeVoulu === m) return;
      boucleVoulue = nom || null; modeVoulu = m;
      if (!nom) { arreterBoucle(); return; }
      lancerBoucle(nom);
    },
    /* écoute d'essai depuis la console (10 s) */
    essai: function (nom, mode) {
      if (!init()) return;
      if (ctx.state === "suspended") ctx.resume();
      var avant = actif; actif = true; boucleVoulue = nom; modeVoulu = mode || "auto"; lancerBoucle(nom);
      clearTimeout(OLY.son._essai);
      OLY.son._essai = setTimeout(function () { boucleVoulue = null; arreterBoucle(); actif = avant; }, 10000);
    },
    arreterEssai: function () { clearTimeout(OLY.son._essai); boucleVoulue = null; arreterBoucle(); },
    stopBoucle: function () { boucleVoulue = null; arreterBoucle(); },
    chant: chanter,
    /* essai depuis la console : effet + chant */
    test: function () { if (!actif) return; EFFETS.gong(); setTimeout(function () { EFFETS.juste(); }, 900); setTimeout(function () { EFFETS.extinction(); }, 1700); setTimeout(chanter, 2600); },
    attenuer: function (oui) { if (attenuee !== !!oui) { attenuee = !!oui; appliquerVolumes(); } },
    regler: function (r) {
      var ancienne = reglages.source;
      reglages = Object.assign({}, reglages, r || {});
      if (actif) {
        if (ancienne !== reglages.source) demarrerMusique();
        if (reglages.boucles === false) arreterBoucle(); else if (boucleVoulue && !boucle) lancerBoucle(boucleVoulue);
        appliquerVolumes();
      }
    }
  };

  /* Vibrations (téléphones Android) */
  OLY.vibrer = function (motif) { try { if (navigator.vibrate) navigator.vibrate(motif || 200); } catch (e) {} };
})();
