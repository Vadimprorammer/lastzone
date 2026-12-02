/* LAST ZONE - procedural WebAudio: ambience, footsteps, spatial effects (no audio files). Alpha 3.0: rain, thunder, doors, bars, night sounds */
'use strict';
(function(){
  var AU = LZ.audio = { ctx: null, vol: 0.8, on: false };
  var C, master, noiseBuf;
  function now(){ return C.currentTime; }
  AU.init = function(){
    if (AU.ctx){ if (C.state === 'suspended') C.resume(); return; }
    var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    try { C = AU.ctx = new AC(); } catch (e){ return; }
    master = C.createGain(); master.gain.value = AU.vol; master.connect(C.destination);
    var len = C.sampleRate * 2; noiseBuf = C.createBuffer(1, len, C.sampleRate);
    var d = noiseBuf.getChannelData(0); for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    // ambience loops
    AU.wind = loopNoise('bandpass', 420, 0.6); AU.sea = loopNoise('lowpass', 480, 0.7, true); AU.leaves = loopNoise('highpass', 2600, 0.5);
    AU.stream = loopNoise('bandpass', 1300, 0.8, true); AU.fire = loopNoise('bandpass', 2200, 1.5, true);
    AU.rain = loopNoise('highpass', 1800, 0.4); AU.rainLow = loopNoise('lowpass', 700, 0.5);
    // crickets: amplitude-modulated high tone
    var o = C.createOscillator(); o.type = 'square'; o.frequency.value = 4300;
    var am = C.createGain(); am.gain.value = 0; var lfo = C.createOscillator(); lfo.frequency.value = 22; var lg = C.createGain(); lg.gain.value = 0.5;
    lfo.connect(lg); lg.connect(am.gain); var cg = C.createGain(); cg.gain.value = 0; o.connect(am); am.connect(cg); cg.connect(master); o.start(); lfo.start();
    AU.crick = cg;
    AU.on = true; AU.birdT = 2; AU.owlT = 20;
    if (C.state === 'suspended') C.resume();
  };
  function loopNoise(type, freq, q, panned){
    var src = C.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    var f = C.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    var g = C.createGain(); g.gain.value = 0; src.connect(f); f.connect(g);
    var out = g, pan = null;
    if (panned && C.createStereoPanner){ pan = C.createStereoPanner(); g.connect(pan); out = pan; }
    out.connect(master); src.start();
    return { g: g, f: f, pan: pan };
  }
  AU.setVolume = function(v){ AU.vol = v; if (master) master.gain.value = v; };
  AU.stopAmbience = function(){
    if (!AU.on) return;
    var nodes = [AU.wind, AU.sea, AU.leaves, AU.stream, AU.fire, AU.rain, AU.rainLow];
    nodes.forEach(function(n){ if (n && n.g) n.g.gain.setTargetAtTime(0, now(), 0.15); });
    if (AU.crick) AU.crick.gain.setTargetAtTime(0, now(), 0.2);
    AU.birdT = 99; AU.owlT = 99;
  };
  AU.resumeAmbience = function(){ /* gains are driven by update() when in play */ };
  function setG(node, v, t){ node.gain.setTargetAtTime(v, now(), t || 0.5); }
  // spatial node
  function spatial(x, y, z){
    if (x === undefined || !C.createPanner) return master;
    var p = C.createPanner(); p.panningModel = 'equalpower'; p.distanceModel = 'linear'; p.refDistance = 2; p.maxDistance = 70; p.rolloffFactor = 1;
    if (p.positionX){ p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z; } else p.setPosition(x, y, z);
    p.connect(master); setTimeout(function(){ try { p.disconnect(); } catch (e){} }, 4000); return p;
  }
  function burst(dest, type, freq, q, dur, vol, delay){
    var t = now() + (delay || 0), s = C.createBufferSource(); s.buffer = noiseBuf;
    var f = C.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q || 1;
    var g = C.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest); s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
  }
  function tone(dest, type, f0, f1, dur, vol, delay, vib){
    var t = now() + (delay || 0), o = C.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    var g = C.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(0.05, dur * 0.2)); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    if (vib){ var l = C.createOscillator(); l.frequency.value = vib[0]; var lg = C.createGain(); lg.gain.value = vib[1]; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + dur); }
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.05);
  }
  AU.step = function(surface, vol){
    if (!AU.on) return; vol = (vol || 0.6) * 0.5;
    if (surface === 'grass'){ burst(master, 'bandpass', 1600 + Math.random() * 600, 0.8, 0.12, vol * 0.7); }
    else if (surface === 'sand'){ burst(master, 'lowpass', 900, 0.5, 0.16, vol * 0.6); }
    else if (surface === 'stone'){ burst(master, 'highpass', 2800, 1, 0.05, vol * 0.6); tone(master, 'sine', 160, 80, 0.06, vol * 0.4); }
    else if (surface === 'wood'){ tone(master, 'triangle', 140, 70, 0.09, vol * 0.8); burst(master, 'lowpass', 600, 1, 0.06, vol * 0.4); }
    else if (surface === 'water'){ burst(master, 'bandpass', 900, 0.7, 0.3, vol * 0.8); burst(master, 'highpass', 3000, 0.5, 0.15, vol * 0.3, 0.05); }
  };
  AU.sfx = function(name, x, y, z){
    if (!AU.on) return;
    var d = spatial(x, y, z);
    switch (name){
      case 'chop': tone(d, 'triangle', 150 + Math.random() * 30, 70, 0.14, 0.45); burst(d, 'bandpass', 900 + Math.random() * 300, 2, 0.09, 0.55); burst(d, 'lowpass', 400, 1, 0.2, 0.3, 0.02); break;
      case 'thud': tone(d, 'sine', 120, 60, 0.12, 0.35); burst(d, 'lowpass', 500, 1, 0.08, 0.3); break;
      case 'break': burst(d, 'bandpass', 1800, 1, 0.25, 0.5); tone(d, 'square', 600, 120, 0.2, 0.12); break;
      case 'treeland': tone(d, 'sine', 70, 35, 0.6, 0.6); burst(d, 'lowpass', 250, 0.7, 0.9, 0.7); burst(d, 'highpass', 2500, 0.5, 0.5, 0.2, 0.05); break;
      case 'treefall': for (var cr = 0; cr < 4; cr++) burst(d, 'bandpass', 1500 - cr * 250, 3, 0.07, 0.45, cr * 0.09); burst(d, 'highpass', 1800, 0.5, 1.2, 0.25, 0.3); tone(d, 'sawtooth', 90, 45, 1.1, 0.1, 0.2); break;
      case 'pickup': tone(d, 'square', 500, 900, 0.08, 0.12); break;
      case 'rustle': burst(d, 'highpass', 2000, 0.6, 0.35, 0.35); break;
      case 'stone': burst(d, 'highpass', 2500, 2, 0.06, 0.45); tone(d, 'square', 900, 500, 0.05, 0.1, 0.03); break;
      case 'metal': tone(d, 'square', 1200, 700, 0.15, 0.12); tone(d, 'triangle', 1800, 1500, 0.3, 0.08, 0.02); break;
      case 'eat': for (var i = 0; i < 3; i++) burst(d, 'lowpass', 1200, 1, 0.08, 0.35, i * 0.14); break;
      case 'drink': for (i = 0; i < 3; i++) tone(d, 'sine', 320, 180, 0.12, 0.25, i * 0.2); break;
      case 'splash': burst(d, 'bandpass', 1000, 0.6, 0.4, 0.5); break;
      case 'hurt': tone(d, 'sawtooth', 220, 90, 0.25, 0.25); break;
      case 'swing': burst(d, 'bandpass', 1400, 2, 0.12, 0.25); break;
      case 'craft': tone(d, 'square', 400, 380, 0.05, 0.1); tone(d, 'square', 600, 580, 0.05, 0.1, 0.12); break;
      case 'build': tone(d, 'triangle', 120, 60, 0.2, 0.4); burst(d, 'lowpass', 500, 1, 0.2, 0.4, 0.05); break;
      case 'click': tone(master, 'square', 800, 800, 0.03, 0.06); break;
      case 'howl': tone(d, 'sine', 380, 560, 0.7, 0.35, 0, [5, 8]); tone(d, 'sine', 560, 330, 1.6, 0.35, 0.7, [5, 10]); break;
      case 'growl': tone(d, 'sawtooth', 85, 70, 0.8, 0.25, 0, [12, 6]); break;
      case 'bite': burst(d, 'bandpass', 1500, 1, 0.1, 0.6); tone(d, 'sawtooth', 160, 90, 0.2, 0.2); break;
      case 'deer': burst(d, 'bandpass', 900, 3, 0.15, 0.4); tone(d, 'sawtooth', 700, 300, 0.25, 0.12); break;
      case 'squeak': tone(d, 'sine', 1300, 1900, 0.15, 0.25); break;
      case 'animalhit': burst(d, 'lowpass', 800, 1, 0.12, 0.6); tone(d, 'sawtooth', 300, 120, 0.2, 0.2); break;
      case 'flap': for (i = 0; i < 5; i++) burst(d, 'bandpass', 600, 1, 0.07, 0.3, i * 0.08); break;
      case 'chirp': var b = 2500 + Math.random() * 1800; tone(d, 'sine', b, b * 1.3, 0.08, 0.12); tone(d, 'sine', b * 1.1, b * 0.9, 0.1, 0.1, 0.12); if (Math.random() < 0.5) tone(d, 'sine', b, b * 1.4, 0.07, 0.1, 0.26); break;
      case 'owl': tone(d, 'sine', 420, 380, 0.35, 0.2, 0, [3, 6]); tone(d, 'sine', 400, 360, 0.5, 0.18, 0.55, [3, 6]); break;
      case 'ignite': burst(d, 'bandpass', 2500, 0.8, 0.5, 0.4); break;
      case 'sleep': tone(master, 'sine', 300, 150, 1.5, 0.1); break;
      case 'loot': tone(d, 'triangle', 300, 300, 0.1, 0.15); tone(d, 'triangle', 450, 450, 0.15, 0.15, 0.1); break;
      case 'door_open': tone(d, 'sawtooth', 210, 300, 0.35, 0.05, 0, [7, 18]); burst(d, 'lowpass', 600, 1, 0.12, 0.2); break;
      case 'door_close': tone(d, 'triangle', 110, 60, 0.15, 0.4); burst(d, 'lowpass', 500, 1, 0.1, 0.45); break;
      case 'bar': burst(d, 'bandpass', 1200, 2, 0.18, 0.35); tone(d, 'triangle', 180, 120, 0.12, 0.3, 0.16); break;
      case 'bang': for (i = 0; i < 3; i++){ tone(d, 'sine', 95, 50, 0.18, 0.55, i * 0.32); burst(d, 'lowpass', 400, 1, 0.12, 0.5, i * 0.32); } break;
      case 'knock': for (i = 0; i < 3; i++) tone(d, 'triangle', 260, 180, 0.07, 0.3, i * 0.22); break;
      case 'scratch': for (i = 0; i < 4; i++) burst(d, 'bandpass', 2600 + Math.random() * 900, 3, 0.09, 0.25, i * 0.11); break;
      case 'whisper': burst(d, 'bandpass', 1500 + Math.random() * 800, 4, 0.9, 0.08); burst(d, 'bandpass', 2400, 5, 0.6, 0.06, 0.5); break;
      case 'branch': burst(d, 'bandpass', 1900, 2, 0.05, 0.5); burst(d, 'highpass', 2600, 1, 0.08, 0.25, 0.05); break;
      case 'thunder': burst(master, 'lowpass', 160, 0.6, 2.8, 0.9); burst(master, 'lowpass', 420, 0.7, 1.2, 0.5, 0.05); tone(master, 'sine', 55, 30, 2.2, 0.35); break;
    }
  };
  // per-frame listener + ambience mix
  var acc = 0;
  AU.update = function(dt, cam, env){
    if (!AU.on) return;
    var L = C.listener, p = cam.position;
    var fx = -Math.sin(env.yaw), fz = -Math.cos(env.yaw);
    if (L.positionX){ L.positionX.value = p.x; L.positionY.value = p.y; L.positionZ.value = p.z; L.forwardX.value = fx; L.forwardY.value = 0; L.forwardZ.value = fz; L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0; }
    else { L.setPosition(p.x, p.y, p.z); L.setOrientation(fx, 0, fz, 0, 1, 0); }
    acc += dt; if (acc < 0.25) return; var t = acc; acc = 0;
    var gust = 0.5 + 0.5 * Math.sin(env.time * 0.23) * Math.sin(env.time * 0.071 + 1);
    var alt = Math.min(1, Math.max(0, (p.y - 20) / 60));
    setG(AU.wind.g, (0.05 + 0.13 * gust + 0.2 * alt) * (env.cave ? 0.3 : 1), 0.8);
    AU.wind.f.frequency.setTargetAtTime(300 + gust * 400 + alt * 300, now(), 1);
    // sea: proximity + direction
    var sea = env.sea; var sv = Math.max(0, 1 - sea.d / 120) * (0.6 + 0.4 * Math.sin(env.time * 0.4));
    setG(AU.sea.g, sv * 0.5 * (env.cave ? 0.2 : 1), 0.4); if (AU.sea.pan) AU.sea.pan.pan.setTargetAtTime(sea.pan, now(), 0.5);
    setG(AU.leaves.g, env.forest * gust * 0.07 * (env.cave ? 0 : 1), 0.6);
    setG(AU.stream.g, Math.max(0, 1 - env.fresh / 40) * 0.18, 0.5);
    setG(AU.fire.g, Math.max(0, 1 - env.fireD / 12) * 0.25, 0.3);
    if (AU.fire.pan) AU.fire.pan.pan.setTargetAtTime(env.firePan || 0, now(), 0.3);
    if (Math.random() < 0.3 && env.fireD < 10) burst(master, 'highpass', 3000, 1, 0.03, 0.12 * (1 - env.fireD / 12));
    setG(AU.crick, env.night && !env.cave && !(env.rain > 0.2) ? 0.012 * (1 - env.alt01) : 0, 2);
    // weather: rain on leaves/ground (muffled under a roof), extra wind in storms
    var rn = env.rain || 0, roofK = env.roofed ? 0.45 : 1;
    if (AU.rain){ setG(AU.rain.g, env.cave ? 0 : rn * 0.16 * roofK, 1.2); setG(AU.rainLow.g, env.cave ? 0 : rn * 0.12 * (env.roofed ? 1.3 : 1), 1.2); }
    if (env.windBoost) setG(AU.wind.g, (0.15 + 0.25 * gust) * (env.cave ? 0.3 : 1) * (env.roofed ? 0.6 : 1), 0.8);
    AU.birdT -= t; AU.owlT -= t;
    if (AU.birdT <= 0){ AU.birdT = 1.5 + Math.random() * 5; if (!env.night && env.forest > 0.2 && !env.cave){ var a = Math.random() * 6.28, r = 8 + Math.random() * 25; AU.sfx('chirp', p.x + Math.cos(a) * r, p.y + 5, p.z + Math.sin(a) * r); } }
    if (AU.owlT <= 0){ AU.owlT = 25 + Math.random() * 40; if (env.night && env.forest > 0.2){ var a2 = Math.random() * 6.28; AU.sfx('owl', p.x + Math.cos(a2) * 30, p.y + 8, p.z + Math.sin(a2) * 30); } }
  };
})();
