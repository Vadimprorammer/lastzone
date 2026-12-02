/* LAST ZONE - audio: sound files from /sounds (see sounds/sound_config.js) with procedural WebAudio fallbacks,
   ambience (variable wind, sea, leaves, stream, fire, crickets), footsteps and spatial effects */
'use strict';
(function(){
  var AU = LZ.audio = { ctx: null, vol: 0.8, on: false, buffers: {}, failed: {} };
  var C, master, noiseBuf;
  // game sound name -> key in LZ_SOUND_FILES
  var FILE_OF = {
    chop: 'wood_chop', pickup: 'item_pickup', plant: 'plant_gather', sticks: 'sticks_collect', stone: 'stone_collect', stonehit: 'stone_hit',
    metal: 'metal_salvage', loot: 'crate_open', treefall: 'tree_fall', treeland: 'tree_land', howl: 'wolf_howl', growl: 'wolf_growl', deer: 'deer_sound',
    squeak: 'rabbit_squeak', chirp: 'bird_chirp', owl: 'owl_hoot', build: 'build_knock', door_open: 'door_open', door_close: 'door_close',
    creature: 'creature_call', snap: 'branch_snap', eat: 'eat', drink: 'drink', splash: 'splash', swing: 'swing', hurt: 'hurt', craft: 'craft',
    ignite: 'ignite', bite: 'bite', animalhit: 'animal_hit', flap: 'wings_flap', 'break': 'tool_break', click: 'ui_click', sleep: 'sleep'
  };
  // per-file loudness and random pitch spread
  var MIX = {
    wood_chop: [0.75, 0.08], item_pickup: [0.55, 0.1], plant_gather: [0.55, 0.12], sticks_collect: [0.6, 0.1], stone_collect: [0.6, 0.1], stone_hit: [0.7, 0.08],
    metal_salvage: [0.5, 0.08], crate_open: [0.6, 0.06], tree_fall: [0.8, 0.05], wolf_howl: [0.9, 0.06], wolf_growl: [0.75, 0.06], deer_sound: [0.6, 0.08],
    rabbit_squeak: [0.45, 0.1], bird_chirp: [0.35, 0.15], owl_hoot: [0.45, 0.04], build_knock: [0.6, 0.06], door_open: [0.6, 0.06], door_close: [0.7, 0.05],
    creature_call: [0.8, 0.05], branch_snap: [0.7, 0.1]
  };
  function now(){ return C.currentTime; }
  AU.init = function(){
    if (AU.ctx){ if (C.state === 'suspended') C.resume(); return; }
    var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    try { C = AU.ctx = new AC(); } catch (e){ return; }
    master = C.createGain(); master.gain.value = AU.vol; master.connect(C.destination);
    var len = C.sampleRate * 2; noiseBuf = C.createBuffer(1, len, C.sampleRate);
    var d = noiseBuf.getChannelData(0), b0 = 0;
    for (var i = 0; i < len; i++){ var w = Math.random() * 2 - 1; d[i] = w; }
    // procedural ambience loops (used when there is no wind file; sea, leaves, stream, fire always)
    AU.windP = loopNoise('lowpass', 380, 0.4); AU.whistle = loopNoise('bandpass', 700, 3);
    AU.sea = loopNoise('lowpass', 480, 0.7, true); AU.leaves = loopNoise('highpass', 2600, 0.5);
    AU.stream = loopNoise('bandpass', 1300, 0.8, true); AU.fire = loopNoise('bandpass', 2200, 1.5, true);
    var o = C.createOscillator(); o.type = 'sine'; o.frequency.value = 4300;
    var am = C.createGain(); am.gain.value = 0; var lfo = C.createOscillator(); lfo.frequency.value = 22; var lg = C.createGain(); lg.gain.value = 0.5;
    lfo.connect(lg); lg.connect(am.gain); var cg = C.createGain(); cg.gain.value = 0; o.connect(am); am.connect(cg); cg.connect(master); o.start(); lfo.start();
    AU.crick = cg;
    AU.on = true; AU.birdT = 2; AU.owlT = 20;
    AU.windS = { lvl: 0.25, target: 0.25, t: 4, phase: 'breeze' };
    if (C.state === 'suspended') C.resume();
    AU.loadFiles();
  };
  // ---------- sound files ----------
  AU.loadFiles = function(){
    var list = window.LZ_SOUND_FILES || {};
    Object.keys(list).forEach(function(key){
      var name = list[key]; if (!name) return;
      var x; try { x = new XMLHttpRequest(); x.open('GET', 'sounds/' + name, true); x.responseType = 'arraybuffer'; } catch (e){ AU.failed[key] = 1; return; }
      x.onload = function(){
        if (x.status && x.status !== 200 && x.status !== 0){ AU.failed[key] = 1; return; }
        if (!x.response || !x.response.byteLength){ AU.failed[key] = 1; return; }
        try {
          var p = C.decodeAudioData(x.response, function(buf){ AU.buffers[key] = buf; if (key === 'wind') startWindFile(); }, function(){ AU.failed[key] = 1; });
          if (p && p.catch) p.catch(function(){ AU.failed[key] = 1; });
        } catch (e){ AU.failed[key] = 1; }
      };
      x.onerror = function(){ AU.failed[key] = 1; };
      try { x.send(); } catch (e){ AU.failed[key] = 1; }
    });
  };
  function startWindFile(){
    if (AU.windF || !AU.buffers.wind) return;
    var s = C.createBufferSource(); s.buffer = AU.buffers.wind; s.loop = true;
    var f = C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900; f.Q.value = 0.3;
    var g = C.createGain(); g.gain.value = 0; s.connect(f); f.connect(g); g.connect(master);
    try { s.start(0, Math.random() * AU.buffers.wind.duration); } catch (e){ s.start(0); }
    AU.windF = { g: g, f: f };
    if (AU.windP) AU.windP.g.gain.setTargetAtTime(0, now(), 0.5);
  }
  function playBuf(key, dest, vol, rate){
    var buf = AU.buffers[key]; if (!buf) return false;
    var mx = MIX[key] || [0.6, 0.06];
    var s = C.createBufferSource(); s.buffer = buf;
    s.playbackRate.value = (rate || 1) * (1 + (Math.random() - 0.5) * 2 * mx[1]);
    var g = C.createGain(); g.gain.value = mx[0] * (vol === undefined ? 1 : vol);
    s.connect(g); g.connect(dest); s.start(now());
    return true;
  }
  AU.hasFile = function(key){ return !!AU.buffers[key]; };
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
    [AU.windP, AU.whistle, AU.windF, AU.sea, AU.leaves, AU.stream, AU.fire].forEach(function(n){ if (n && n.g) n.g.gain.setTargetAtTime(0, now(), 0.15); });
    if (AU.crick) AU.crick.gain.setTargetAtTime(0, now(), 0.2);
    AU.birdT = 99; AU.owlT = 99;
  };
  AU.resumeAmbience = function(){ /* gains are driven by update() when in play */ };
  function setG(node, v, t){ node.gain.setTargetAtTime(v, now(), t || 0.5); }
  function spatial(x, y, z){
    if (x === undefined || !C.createPanner) return master;
    var p = C.createPanner(); p.panningModel = 'equalpower'; p.distanceModel = 'linear'; p.refDistance = 2; p.maxDistance = 90; p.rolloffFactor = 1;
    if (p.positionX){ p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z; } else p.setPosition(x, y, z);
    p.connect(master); setTimeout(function(){ try { p.disconnect(); } catch (e){} }, 6000); return p;
  }
  function burst(dest, type, freq, q, dur, vol, delay){
    var t = now() + (delay || 0), s = C.createBufferSource(); s.buffer = noiseBuf;
    var f = C.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q || 1;
    var g = C.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest); s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
  }
  // soft rustle: noise with a slow attack (cloth, leaves) instead of a beep
  function rustle(dest, freq, dur, vol, delay){
    var t = now() + (delay || 0), s = C.createBufferSource(); s.buffer = noiseBuf;
    var f = C.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.7;
    var g = C.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + dur * 0.35); g.gain.linearRampToValueAtTime(0, t + dur);
    s.connect(f); f.connect(g); g.connect(dest); s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
  }
  function tone(dest, type, f0, f1, dur, vol, delay, vib){
    var t = now() + (delay || 0), o = C.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    var g = C.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(0.05, dur * 0.2)); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    if (vib){ var l = C.createOscillator(); l.frequency.value = vib[0]; var lg = C.createGain(); lg.gain.value = vib[1]; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + dur); }
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.05);
  }
  AU.step = function(surface, vol){
    if (!AU.on) return; vol = (vol || 0.6);
    if (playBuf('footsteps_' + surface, master, vol * 0.75)) return;
    vol *= 0.5;
    if (surface === 'grass'){ burst(master, 'bandpass', 1600 + Math.random() * 600, 0.8, 0.12, vol * 0.7); }
    else if (surface === 'dirt'){ burst(master, 'lowpass', 520 + Math.random() * 120, 0.7, 0.1, vol * 0.8); burst(master, 'bandpass', 1500, 1, 0.05, vol * 0.25); }
    else if (surface === 'sand'){ burst(master, 'lowpass', 900, 0.5, 0.16, vol * 0.6); }
    else if (surface === 'stone'){ burst(master, 'highpass', 2800, 1, 0.05, vol * 0.6); tone(master, 'sine', 160, 80, 0.06, vol * 0.4); }
    else if (surface === 'wood'){ tone(master, 'triangle', 140, 70, 0.09, vol * 0.8); burst(master, 'lowpass', 600, 1, 0.06, vol * 0.4); }
    else if (surface === 'water'){ burst(master, 'bandpass', 900, 0.7, 0.3, vol * 0.8); burst(master, 'highpass', 3000, 0.5, 0.15, vol * 0.3, 0.05); }
  };
  AU.sfx = function(name, x, y, z, vol){
    if (!AU.on) return;
    var d = spatial(x, y, z);
    if (FILE_OF[name] && playBuf(FILE_OF[name], d, vol)) return;
    switch (name){
      case 'chop': tone(d, 'triangle', 150 + Math.random() * 30, 70, 0.14, 0.45); burst(d, 'bandpass', 900 + Math.random() * 300, 2, 0.09, 0.55); burst(d, 'lowpass', 400, 1, 0.2, 0.3, 0.02); break;
      case 'thud': tone(d, 'sine', 120, 60, 0.12, 0.35); burst(d, 'lowpass', 500, 1, 0.08, 0.3); break;
      case 'break': burst(d, 'bandpass', 1800, 1, 0.25, 0.5); tone(d, 'triangle', 600, 120, 0.2, 0.12); break;
      case 'treeland': tone(d, 'sine', 70, 35, 0.6, 0.6); burst(d, 'lowpass', 250, 0.7, 0.9, 0.7); burst(d, 'highpass', 2500, 0.5, 0.5, 0.2, 0.05); break;
      case 'treefall': for (var cr = 0; cr < 4; cr++) burst(d, 'bandpass', 1500 - cr * 250, 3, 0.07, 0.45, cr * 0.09); burst(d, 'highpass', 1800, 0.5, 1.2, 0.25, 0.3); tone(d, 'sawtooth', 90, 45, 1.1, 0.1, 0.2); break;
      case 'pickup': rustle(d, 2200, 0.22, 0.32); burst(d, 'lowpass', 380, 0.8, 0.07, 0.35, 0.16); break;
      case 'plant': rustle(d, 3200, 0.35, 0.35); burst(d, 'highpass', 2500, 1, 0.03, 0.4, 0.26); break;
      case 'sticks': for (var si = 0; si < 3; si++){ tone(d, 'triangle', 700 + Math.random() * 400, 400, 0.05, 0.18, si * 0.11); burst(d, 'bandpass', 2500, 1.5, 0.03, 0.25, si * 0.11); } break;
      case 'rustle': burst(d, 'highpass', 2000, 0.6, 0.35, 0.35); break;
      case 'stone': burst(d, 'highpass', 2500, 2, 0.06, 0.45); tone(d, 'sine', 2200, 1900, 0.06, 0.12, 0.02); burst(d, 'highpass', 2800, 2, 0.05, 0.35, 0.22); break;
      case 'stonehit': burst(d, 'highpass', 2200, 1.5, 0.08, 0.6); tone(d, 'sine', 1450, 1300, 0.25, 0.12); for (var sg = 0; sg < 4; sg++) burst(d, 'bandpass', 2500, 1, 0.03, 0.15, 0.05 + sg * 0.06); break;
      case 'metal': tone(d, 'triangle', 1200, 700, 0.15, 0.12); tone(d, 'triangle', 1800, 1500, 0.3, 0.08, 0.02); break;
      case 'eat': for (var i = 0; i < 3; i++) burst(d, 'lowpass', 1200, 1, 0.08, 0.35, i * 0.14); break;
      case 'drink': for (i = 0; i < 3; i++) tone(d, 'sine', 320, 180, 0.12, 0.25, i * 0.2); break;
      case 'splash': burst(d, 'bandpass', 1000, 0.6, 0.4, 0.5); break;
      case 'hurt': tone(d, 'sawtooth', 220, 90, 0.25, 0.25); break;
      case 'swing': burst(d, 'bandpass', 1400, 2, 0.12, 0.25); break;
      case 'craft': rustle(d, 1800, 0.2, 0.25); tone(d, 'triangle', 300, 250, 0.06, 0.15, 0.15); break;
      case 'build': tone(d, 'triangle', 120, 60, 0.2, 0.4); burst(d, 'lowpass', 500, 1, 0.2, 0.4, 0.05); break;
      case 'door_open': tone(d, 'sawtooth', 380, 620, 0.7, 0.05, 0, [11, 40]); burst(d, 'bandpass', 2600, 6, 0.6, 0.12); break;
      case 'door_close': tone(d, 'sine', 110, 60, 0.18, 0.5); burst(d, 'lowpass', 600, 1, 0.12, 0.5); burst(d, 'highpass', 2500, 2, 0.03, 0.15, 0.08); break;
      case 'click': tone(master, 'triangle', 800, 760, 0.03, 0.06); break;
      case 'howl': tone(d, 'sine', 380, 560, 0.7, 0.35, 0, [5, 8]); tone(d, 'sine', 560, 330, 1.6, 0.35, 0.7, [5, 10]); break;
      case 'growl': tone(d, 'sawtooth', 85, 70, 0.8, 0.25, 0, [12, 6]); break;
      case 'bite': burst(d, 'bandpass', 1500, 1, 0.1, 0.6); tone(d, 'sawtooth', 160, 90, 0.2, 0.2); break;
      case 'deer': burst(d, 'bandpass', 900, 3, 0.15, 0.4); tone(d, 'sawtooth', 700, 300, 0.25, 0.12); break;
      case 'squeak': tone(d, 'sine', 1300, 1900, 0.15, 0.25); break;
      case 'animalhit': burst(d, 'lowpass', 800, 1, 0.12, 0.6); tone(d, 'sawtooth', 300, 120, 0.2, 0.2); break;
      case 'flap': for (i = 0; i < 5; i++) burst(d, 'bandpass', 600, 1, 0.07, 0.3, i * 0.08); break;
      case 'chirp': var b = 2500 + Math.random() * 1800; tone(d, 'sine', b, b * 1.3, 0.08, 0.12); tone(d, 'sine', b * 1.1, b * 0.9, 0.1, 0.1, 0.12); if (Math.random() < 0.5) tone(d, 'sine', b, b * 1.4, 0.07, 0.1, 0.26); break;
      case 'owl': tone(d, 'sine', 420, 380, 0.35, 0.2, 0, [3, 6]); tone(d, 'sine', 400, 360, 0.5, 0.18, 0.55, [3, 6]); break;
      case 'creature': tone(d, 'sawtooth', 150, 90, 2.4, 0.12, 0, [3, 4]); tone(d, 'sine', 220, 130, 2.2, 0.15, 0.1, [3, 5]); break;
      case 'snap': burst(d, 'highpass', 1500, 1, 0.05, 0.6); burst(d, 'bandpass', 2000, 1, 0.03, 0.2, 0.12); break;
      case 'ignite': burst(d, 'bandpass', 2500, 0.8, 0.5, 0.4); break;
      case 'sleep': tone(master, 'sine', 300, 150, 1.5, 0.1); break;
      case 'loot': rustle(d, 1500, 0.4, 0.35); tone(d, 'triangle', 200, 150, 0.12, 0.15, 0.3); break;
    }
  };
  // ---------- wind: calm pauses, steady breeze and gusts (never a constant hiss) ----------
  function windStep(t, env){
    var w = AU.windS; w.t -= t;
    if (w.t <= 0){
      var storm = env.weather === 'storm' ? 1 : (env.weather === 'rain' ? 0.5 : 0), r = Math.random();
      if (w.phase === 'gust'){ w.phase = r < 0.55 ? 'breeze' : 'calm'; }
      else if (w.phase === 'calm'){ w.phase = r < 0.75 ? 'breeze' : 'gust'; }
      else w.phase = r < 0.35 + storm * 0.3 ? 'gust' : (r < 0.8 ? 'breeze' : 'calm');
      if (w.phase === 'calm'){ w.target = 0.03 + Math.random() * 0.08; w.t = 6 + Math.random() * 16; }
      else if (w.phase === 'breeze'){ w.target = 0.22 + Math.random() * 0.25; w.t = 7 + Math.random() * 18; }
      else { w.target = 0.65 + Math.random() * 0.35; w.t = 2 + Math.random() * 5; }
      w.target = Math.min(1.2, w.target + storm * 0.25);
    }
    var k = w.phase === 'gust' ? 0.9 : 0.35;
    w.lvl += (w.target - w.lvl) * Math.min(1, t * k);
    return w.lvl;
  }
  var acc = 0;
  AU.update = function(dt, cam, env){
    if (!AU.on) return;
    var L = C.listener, p = cam.position;
    var fx = -Math.sin(env.yaw), fz = -Math.cos(env.yaw);
    if (L.positionX){ L.positionX.value = p.x; L.positionY.value = p.y; L.positionZ.value = p.z; L.forwardX.value = fx; L.forwardY.value = 0; L.forwardZ.value = fz; L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0; }
    else { L.setPosition(p.x, p.y, p.z); L.setOrientation(fx, 0, fz, 0, 1, 0); }
    acc += dt; if (acc < 0.25) return; var t = acc; acc = 0;
    var wl = windStep(t, env);
    var alt = Math.min(1, Math.max(0, (p.y - 20) / 60));
    var shelter = env.cave ? 0.25 : (env.inside ? 0.45 : 1);
    var wv = Math.min(1.3, wl + alt * 0.3) * shelter;
    if (AU.windF){
      setG(AU.windF.g, 0.03 + wv * 0.55, 1.2);
      AU.windF.f.frequency.setTargetAtTime(380 + wv * 1500, now(), 1.5);
    } else {
      setG(AU.windP.g, 0.015 + wv * 0.2, 1.2);
      AU.windP.f.frequency.setTargetAtTime(220 + wv * 480, now(), 1.5);
    }
    setG(AU.whistle.g, wl > 0.6 ? (wl - 0.6) * 0.05 * shelter : 0, 1);
    AU.whistle.f.frequency.setTargetAtTime(600 + wl * 500 + Math.random() * 80, now(), 1);
    var sea = env.sea; var sv = Math.max(0, 1 - sea.d / 120) * (0.6 + 0.4 * Math.sin(env.time * 0.4));
    setG(AU.sea.g, sv * 0.5 * (env.cave ? 0.2 : 1), 0.4); if (AU.sea.pan) AU.sea.pan.pan.setTargetAtTime(sea.pan, now(), 0.5);
    setG(AU.leaves.g, env.forest * (0.15 + wl) * 0.06 * (env.cave ? 0 : 1), 0.8);
    setG(AU.stream.g, Math.max(0, 1 - env.fresh / 40) * 0.18, 0.5);
    setG(AU.fire.g, Math.max(0, 1 - env.fireD / 12) * 0.25, 0.3);
    if (AU.fire.pan) AU.fire.pan.pan.setTargetAtTime(env.firePan || 0, now(), 0.3);
    if (Math.random() < 0.3 && env.fireD < 10) burst(master, 'highpass', 3000, 1, 0.03, 0.12 * (1 - env.fireD / 12));
    setG(AU.crick, env.night && !env.cave ? 0.01 * (1 - env.alt01) * (1 - Math.min(1, wl)) : 0, 2);
    AU.birdT -= t; AU.owlT -= t;
    if (AU.birdT <= 0){ AU.birdT = 2 + Math.random() * 7; if (!env.night && env.forest > 0.2 && !env.cave && wl < 0.8){ var a = Math.random() * 6.28, r = 8 + Math.random() * 25; AU.sfx('chirp', p.x + Math.cos(a) * r, p.y + 5, p.z + Math.sin(a) * r); } }
    if (AU.owlT <= 0){ AU.owlT = 30 + Math.random() * 50; if (env.night && env.forest > 0.2 && !env.cave){ var a2 = Math.random() * 6.28; AU.sfx('owl', p.x + Math.cos(a2) * 30, p.y + 8, p.z + Math.sin(a2) * 30); } }
  };
})();
