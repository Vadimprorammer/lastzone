/* LAST ZONE - game core: boot, loop, day/night, interaction, combat, saving, settings */
'use strict';
(function(){
  var T = THREE, U = LZ, $ = function(id){ return document.getElementById(id); };
  var SAVE_KEY = 'lastzone_save_v1', SET_KEY = 'lastzone_settings_v1', SEED = 1337;
  var QUALITY = {
    verylow: { name: 'Very Low', view: 85, lod: 22, small: 22, grass: false, animals: 1, scale: 0.5, cap: 30 },
    low:     { name: 'Low', view: 125, lod: 40, small: 36, grass: true, animals: 2, scale: 0.6, cap: 60 },
    medium:  { name: 'Medium', view: 185, lod: 65, small: 55, grass: true, animals: 2, scale: 0.8, cap: 60 }
  };
  var DEFAULTS = { quality: 'low', scale: 0.6, sens: 1, invert: false, ps1: true, vol: 0.8, fps: false, touch: 'auto', bob: true, smooth: true, bright: 1, cap: 60, dayLen: 24 };
  var game = LZ.game = { state: 'boot', T: 8, sel: 0, dirty: false, removed: {}, looted: {}, salvaged: {}, discovered: {}, spawn: { x: 0, z: 0, bed: false }, stats: { crafted: 0, kills: 0 } };
  var renderer, scene, cam, vmScene, vmCam, frustum = new T.Frustum(), projM = new T.Matrix4();
  var settings;

  function loadSettings(){
    try { settings = JSON.parse(localStorage.getItem(SET_KEY)) || {}; } catch (e){ settings = {}; }
    for (var k in DEFAULTS) if (settings[k] === undefined) settings[k] = DEFAULTS[k];
    if (!QUALITY[settings.quality]) settings.quality = 'low';
    game.settings = settings;
  }
  function saveSettings(){ try { localStorage.setItem(SET_KEY, JSON.stringify(settings)); } catch (e){} }
  game.applySettings = function(){
    var q = game.q = QUALITY[settings.quality];
    renderer.setPixelRatio(settings.scale);
    resize();
    LZ.U.uSnap.value = settings.ps1 ? 160 : 0; LZ.U.uAffine.value = settings.ps1 ? 1 : 0;
    cam.far = q.view + 15; cam.updateProjectionMatrix();
    LZ.audio.setVolume(settings.vol);
    var touch = settings.touch === 'on' || (settings.touch === 'auto' && LZ.input.isTouchDevice());
    LZ.input.setTouch(touch);
    $('fps').style.display = settings.fps ? 'block' : 'none';
  };
  function resize(){
    var w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = w + 'px'; renderer.domElement.style.height = h + 'px';
    cam.aspect = w / h; cam.updateProjectionMatrix();
    vmCam.aspect = w / h; vmCam.updateProjectionMatrix();
    document.body.classList.toggle('portrait', h > w);
  }

  // ---------- boot ----------
  function boot(){
    loadSettings();
    var canvas = $('cv');
    var attrs = { antialias: false, alpha: false, depth: true, stencil: false, powerPreference: 'default', preserveDrawingBuffer: false };
    var gl = canvas.getContext('webgl', attrs) || canvas.getContext('experimental-webgl', attrs);
    if (!gl){ $('loadText').textContent = 'WebGL недоступний у цьому браузері.'; return; }
    renderer = LZ.renderer = new T.WebGLRenderer({ canvas: canvas, context: gl, antialias: false });
    renderer.autoClear = false;
    renderer.setClearColor(0x000000);
    scene = new T.Scene();
    cam = LZ.cam = new T.PerspectiveCamera(70, 1, 0.1, 200);
    vmScene = new T.Scene(); vmCam = new T.PerspectiveCamera(60, 1, 0.01, 10);
    window.addEventListener('resize', resize); window.addEventListener('orientationchange', function(){ setTimeout(resize, 250); });
    LZ.input.init(canvas);
    game.applySettings();
    var steps = [
      ['Текстури...', function(){ LZ.initTextures(); LZ.buildModels(); LZ.Build.buildModels(); LZ.Animals.buildModels(); }],
      ['Генерація острова...', function(){ game.gen = new LZ.WorldGen(SEED); }],
      ['Побудова світу...', function(){ LZ.world.build(game.gen, scene); }],
      ['Інтерфейс...', function(){ LZ.ui.init(); LZ.ui.drawMapBase(); buildViewModels(); LZ.Animals.initBirds(); initMenus(); }]
    ];
    var i = 0;
    (function next(){
      if (i >= steps.length){ finishBoot(); return; }
      $('loadText').textContent = steps[i][0]; $('loadBar').style.width = (i / steps.length * 100) + '%';
      setTimeout(function(){ try { steps[i][1](); } catch (e){ $('loadText').textContent = 'Помилка: ' + e.message; console.error(e); return; } i++; next(); }, 30);
    })();
  }
  function finishBoot(){
    $('loadBar').style.width = '100%';
    game.player = new LZ.Player(); game.inv = new LZ.Inv(30);
    var sp = game.gen.spawn; game.player.spawnAt(sp.x, sp.z, 0);
    LZ.ui.show('loading', false);
    showMenu();
    requestAnimationFrame(loop);
  }

  // ---------- menus ----------
  function hasSave(){ try { return !!localStorage.getItem(SAVE_KEY); } catch (e){ return false; } }
  function showMenu(){
    game.state = 'menu'; LZ.input.unlock();
    ['hud', 'pausePanel', 'deathPanel', 'settingsPanel', 'creditsPanel'].forEach(function(p){ LZ.ui.show(p, false); });
    LZ.ui.closeAll(true); LZ.Build.cancel();
    LZ.ui.show('menu', true); $('btnContinue').disabled = !hasSave();
    document.body.classList.remove('playing');
  }
  function initMenus(){
    $('btnNew').onclick = function(){ LZ.audio.init(); if (hasSave() && !confirm('Почати нову гру? Поточне збереження буде перезаписано.')) return; newGame(); };
    $('btnContinue').onclick = function(){ LZ.audio.init(); var d = readSave(); if (d) startGame(d); };
    $('btnSettings').onclick = function(){ LZ.audio.init(); openSettings('menu'); };
    $('btnCredits').onclick = function(){ LZ.ui.show('menu', false); LZ.ui.show('creditsPanel', true); };
    $('creditsBack').onclick = function(){ LZ.ui.show('creditsPanel', false); LZ.ui.show('menu', true); };
    $('pResume').onclick = function(){ resume(); };
    $('pSave').onclick = function(){ save(true); };
    $('pSettings').onclick = function(){ openSettings('pause'); };
    $('pMenu').onclick = function(){ save(false); showMenu(); };
    $('dRespawn').onclick = function(){ respawn(); };
    $('dMenu').onclick = function(){ showMenu(); };
    buildSettingsUI();
  }
  var settingsFrom = 'menu';
  function openSettings(from){
    settingsFrom = from; LZ.ui.show('menu', false); LZ.ui.show('pausePanel', false); LZ.ui.show('settingsPanel', true); syncSettingsUI();
  }
  function buildSettingsUI(){
    var q = $('setQuality'); Object.keys(QUALITY).forEach(function(k){ var o = document.createElement('option'); o.value = k; o.textContent = QUALITY[k].name; q.appendChild(o); });
    q.onchange = function(){ settings.quality = q.value; var Q = QUALITY[q.value]; settings.scale = Q.scale; settings.cap = Q.cap; syncSettingsUI(); game.applySettings(); saveSettings(); };
    var bind = function(id, key, conv){ var e = $(id); e.oninput = e.onchange = function(){ settings[key] = conv(e); syncSettingsUI(true); game.applySettings(); saveSettings(); }; };
    bind('setScale', 'scale', function(e){ return +e.value; });
    bind('setSens', 'sens', function(e){ return +e.value; });
    bind('setVol', 'vol', function(e){ return +e.value; });
    bind('setBright', 'bright', function(e){ return +e.value; });
    bind('setCap', 'cap', function(e){ return +e.value; });
    bind('setTouch', 'touch', function(e){ return e.value; });
    bind('setInvert', 'invert', function(e){ return e.checked; });
    bind('setPs1', 'ps1', function(e){ return e.checked; });
    bind('setFps', 'fps', function(e){ return e.checked; });
    bind('setBob', 'bob', function(e){ return e.checked; });
    bind('setSmooth', 'smooth', function(e){ return e.checked; });
    $('setBack').onclick = function(){ LZ.ui.show('settingsPanel', false); if (settingsFrom === 'menu') LZ.ui.show('menu', true); else LZ.ui.show('pausePanel', true); };
    $('setReset').onclick = function(){ for (var k in DEFAULTS) settings[k] = DEFAULTS[k]; syncSettingsUI(); game.applySettings(); saveSettings(); };
  }
  function syncSettingsUI(skipInputs){
    if (!skipInputs){
      $('setQuality').value = settings.quality; $('setScale').value = settings.scale; $('setSens').value = settings.sens; $('setVol').value = settings.vol; $('setBright').value = settings.bright;
      $('setCap').value = settings.cap; $('setTouch').value = settings.touch;
      $('setInvert').checked = settings.invert; $('setPs1').checked = settings.ps1; $('setFps').checked = settings.fps; $('setBob').checked = settings.bob; $('setSmooth').checked = settings.smooth;
    }
    $('vScale').textContent = Math.round(settings.scale * 100) + '%'; $('vSens').textContent = settings.sens.toFixed(1); $('vVol').textContent = Math.round(settings.vol * 100) + '%';
    $('vBright').textContent = settings.bright.toFixed(1); $('vCap').textContent = settings.cap >= 120 ? 'без обмеження' : settings.cap + ' FPS';
  }

  // ---------- game start / save ----------
  function resetWorldState(){
    var g = game.gen;
    Object.keys(game.removed).forEach(function(id){ var r = g.res[id]; if (r){ r.hp = r.type === 'deadtree' ? 3 : 5; r.twigs = undefined; r.chips = undefined; delete r.fallT; LZ.world.setResAlive(r, true); } });
    game.removed = {};
    g.crates.forEach(function(c){ c.looted = false; if (c.mesh){ c.mesh.scale.set(1, 1, 1); c.mesh.updateMatrix(); } });
    game.looted = {}; game.salvaged = {}; game.discovered = {};
    LZ.Build.load([]); LZ.Animals.clear(); LZ.Animals.initBirds();
  }
  function newGame(){
    resetWorldState();
    var g = game.gen, p = game.player;
    game.T = 8; game.sel = 0; game.inv = new LZ.Inv(30); game.stats = { crafted: 0, kills: 0 };
    p.stats = { hp: 100, food: 85, water: 80, energy: 100, stam: 100, temp: 36.6 }; p.dead = false; p.crouch = false; LZ.input.crouch = false;
    game.spawn = { x: g.spawn.x, z: g.spawn.z, bed: false };
    p.spawnAt(g.spawn.x, g.spawn.z, 0);
    game.inv.add('berries', 3);
    startGame(null);
    LZ.ui.notify(null, 'Ви прокинулися на березі невідомого острова...', 'info');
    setTimeout(function(){ LZ.ui.notify(null, 'Зберіть гілки, камінь та волокно і створіть кам’яну сокиру (' + (LZ.input.touch ? '🎒' : 'TAB') + ' → Крафт)', 'info'); }, 2500);
    save(false);
  }
  function startGame(data){
    if (data){ resetWorldState(); applySave(data); }
    LZ.ui.show('menu', false); LZ.ui.show('hud', true); LZ.ui.show('deathPanel', false);
    game.state = 'play'; document.body.classList.add('playing');
    LZ.ui.refreshInv(); LZ.ui.hud(0, true);
    LZ.input.lock();
    if (LZ.input.touch) tryFullscreen();
  }
  function tryFullscreen(){ var d = document.documentElement, f = d.requestFullscreen || d.webkitRequestFullscreen; if (f && !document.fullscreenElement){ try { var p = f.call(d); if (p && p.catch) p.catch(function(){}); } catch (e){} } }
  function readSave(){ try { var d = JSON.parse(localStorage.getItem(SAVE_KEY)); return d && d.v === 1 ? d : null; } catch (e){ return null; } }
  function save(notify){
    if (game.state !== 'play' && game.state !== 'pause') return;
    var p = game.player;
    var d = { v: 1, seed: SEED, T: game.T, sel: game.sel, p: { x: +p.pos.x.toFixed(2), y: +p.pos.y.toFixed(2), z: +p.pos.z.toFixed(2), yaw: p.yaw, pitch: p.pitch, crouch: p.crouch },
      stats: p.stats, inv: game.inv.slots, structs: LZ.Build.serialize(), removed: game.removed, looted: game.looted, salvaged: game.salvaged, discovered: game.discovered, spawn: game.spawn, gs: game.stats, time: Date.now() };
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(d)); if (notify) LZ.ui.notify(null, 'Гру збережено', 'info'); }
    catch (e){ LZ.ui.notify(null, 'Не вдалося зберегти: ' + e.message, 'warn'); }
    game.dirty = false; game.saveT = 0;
  }
  game.save = save;
  function applySave(d){
    var g = game.gen, p = game.player;
    game.T = d.T || 8; game.sel = d.sel || 0; game.inv = new LZ.Inv(30); game.inv.load(d.inv);
    p.stats = d.stats || p.stats; p.dead = false;
    game.removed = {};
    Object.keys(d.removed || {}).forEach(function(id){ var r = g.res[id]; if (r){ game.removed[id] = d.removed[id]; LZ.world.setResAlive(r, false); } });
    game.looted = d.looted || {}; Object.keys(game.looted).forEach(function(id){ var c = g.crates[id]; if (c) LZ.world.setCrateLooted(c); });
    game.salvaged = d.salvaged || {}; game.discovered = d.discovered || {}; game.spawn = d.spawn || { x: g.spawn.x, z: g.spawn.z, bed: false };
    game.stats = d.gs || { crafted: 0, kills: 0 };
    LZ.Build.load(d.structs);
    p.spawnAt(d.p.x, d.p.z, d.p.yaw); p.pitch = p.tpitch = d.p.pitch || 0; p.crouch = !!d.p.crouch; LZ.input.crouch = p.crouch;
    if (p.stats.hp <= 0) p.stats.hp = 30;
  }
  game.day = function(){ return Math.floor(game.T / 24) + 1; };

  // ---------- pause / death ----------
  function pause(){
    if (game.state !== 'play') return;
    game.state = 'pause'; LZ.input.unlock(); LZ.ui.closeAll(true); LZ.Build.cancel(); LZ.ui.show('pausePanel', true); save(false);
  }
  function resume(){ LZ.ui.show('pausePanel', false); LZ.ui.show('settingsPanel', false); game.state = 'play'; LZ.input.lock(); }
  game.die = function(why){
    var p = game.player; if (p.dead) return; p.dead = true;
    game.state = 'dead'; LZ.input.unlock(); LZ.ui.closeAll(true); LZ.Build.cancel();
    $('deathWhy').textContent = 'Причина: ' + (why || 'невідомо') + ' · Прожито днів: ' + game.day();
    LZ.ui.show('deathPanel', true);
  };
  function respawn(){
    var p = game.player, s = game.spawn;
    // lose half of each resource stack
    game.inv.slots.forEach(function(it, i){ if (it && LZ.ITEMS[it.id].cat === 'res'){ it.n = Math.floor(it.n / 2); if (it.n <= 0) game.inv.slots[i] = null; } });
    p.stats = { hp: 60, food: 50, water: 50, energy: 70, stam: 100, temp: 36.6 }; p.dead = false;
    p.spawnAt(s.x + 1.5, s.z + 1.5, p.yaw);
    LZ.Animals.list.forEach(function(a){ if (a.type === 'wolf') a.state = 'wander'; });
    LZ.ui.show('deathPanel', false); game.state = 'play'; LZ.input.lock(); LZ.ui.refreshInv();
    LZ.ui.notify(null, 'Ви втратили половину ресурсів', 'warn'); save(false);
  }

  // ---------- view model (held item) ----------
  var vm = { group: null, items: {}, swing: 0, gather: 0, cur: null };
  function buildViewModels(){
    var G = LZ.geo, P = G.part;
    vm.mat = new T.MeshBasicMaterial({ vertexColors: true, fog: false, map: LZ.tex.grain });
    vm.group = new T.Group(); vmScene.add(vm.group);
    var mk = function(geo){ var m = new T.Mesh(geo, vm.mat); m.visible = false; vm.group.add(m); return m; };
    var arm = G.box(0.09, 0.09, 0.42, 0xc89878, [0, -0.02, 0.18]);
    vm.items.hand = mk(G.merge([arm, G.box(0.11, 0.06, 0.12, 0xd8a888, [0, 0, -0.06])]));
    vm.items.axe_stone = mk(G.merge([arm, P(new T.CylinderGeometry(0.018, 0.022, 0.55, 5), 0x7a5030, [0, 0.18, -0.06]), G.box(0.05, 0.12, 0.16, 0x8a8a84, [0, 0.4, -0.12])]));
    vm.items.axe_metal = mk(G.merge([arm, P(new T.CylinderGeometry(0.018, 0.022, 0.55, 5), 0x5a3a20, [0, 0.18, -0.06]), G.box(0.03, 0.14, 0.2, 0xb8c0c8, [0, 0.4, -0.14])]));
    vm.items.spear = mk(G.merge([arm, P(new T.CylinderGeometry(0.015, 0.018, 1.4, 5), 0x7a5030, [0, 0, -0.35], [Math.PI / 2, 0, 0]), P(new T.ConeGeometry(0.035, 0.14, 4), 0x8a8a84, [0, 0, -1.1], [-Math.PI / 2, 0, 0])]));
    vm.items.spear_metal = mk(G.merge([arm, P(new T.CylinderGeometry(0.015, 0.018, 1.4, 5), 0x5a3a20, [0, 0, -0.35], [Math.PI / 2, 0, 0]), P(new T.ConeGeometry(0.04, 0.2, 4), 0xc8d0d8, [0, 0, -1.13], [-Math.PI / 2, 0, 0])]));
    vm.items.torch = mk(G.merge([arm, P(new T.CylinderGeometry(0.02, 0.025, 0.45, 5), 0x6a4020, [0, 0.16, -0.06]), P(new T.ConeGeometry(0.05, 0.16, 5), 0xff9020, [0, 0.45, -0.06]), P(new T.ConeGeometry(0.03, 0.1, 5), 0xffe080, [0, 0.47, -0.06])], 1));
    vm.arm = arm;
    vm.group.position.set(0.32, -0.3, -0.5); vm.group.scale.setScalar(0.75);
  }
  function makeHeld(id){
    // small held object tinted with the icon's main colour
    var G = LZ.geo, def = LZ.ITEMS[id], c = 0xb0a080;
    if (def && def.ic && def.ic[0]){ var o = def.ic[0]; c = o[o[0] === 'l' ? 5 : (o[0] === 'p' ? 2 : (o[0] === 'c' ? 4 : 5))]; }
    var shape = /water/.test(id) ? G.part(new T.CylinderGeometry(0.03, 0.035, 0.11, 6), c, [0, 0.06, -0.07]) : G.box(0.07, 0.06, 0.07, c, [0, 0.04, -0.07]);
    var m = new T.Mesh(G.merge([vm.arm, shape]), vm.mat); m.visible = false; vm.group.add(m); return m;
  }
  function updateViewModel(dt){
    var it = game.inv.slots[game.sel], key = 'hand';
    if (it){ key = vm.items[it.id] ? it.id : 'it_' + it.id; if (!vm.items[key]) vm.items[key] = makeHeld(it.id); }
    if (vm.cur !== key){ for (var k in vm.items) vm.items[k].visible = k === key; vm.cur = key; }
    var p = game.player, s = vm.swing > 0 ? Math.sin((1 - vm.swing) * Math.PI) : 0;
    vm.swing = Math.max(0, vm.swing - dt * 2.8);
    var gth = gathering ? Math.abs(Math.sin(gathering.t * 9)) : 0;
    var bx = Math.sin(p.bob) * 0.012 * p.bobAmt, by = Math.abs(Math.cos(p.bob)) * 0.012 * p.bobAmt;
    var isSpear = key.indexOf('spear') === 0;
    vm.group.position.set(0.3 + bx - s * 0.08, -0.3 + by - gth * 0.05 + (LZ.Build.placing ? -0.15 : 0), -0.5 - (isSpear ? s * 0.35 : s * 0.05) - gth * 0.08);
    vm.group.rotation.set(isSpear ? 0 : -s * 1.4 - gth * 0.5, 0.1, isSpear ? 0 : s * 0.3);
    var L = LZ.U, l = 0.25 + L.uAmb.value.r * 0.9 + L.uSunCol.value.r * 0.4 + L.uFireCol.value.r * 0.5;
    vm.mat.color.setRGB(Math.min(1.1, l), Math.min(1.1, l * 0.97), Math.min(1.1, l * 0.92));
  }

  // ---------- day / night ----------
  var C = function(h){ return new T.Color(h); };
  var SKY = { dayTop: C(0x3f6ea8), dayHor: C(0xa9bfcc), nightTop: C(0x03050b), nightHor: C(0x0b1220), duskHor: C(0xc8693a), duskTop: C(0x2c3558) };
  var _c1 = new T.Color(), _c2 = new T.Color(), _sun = new T.Vector3(), env = { ambient: 15, fire: 0, shelter: 0, torch: false };
  function updateSky(dt){
    var hour = game.T % 24, a = (hour - 6) / 24 * Math.PI * 2, e = Math.sin(a);
    _sun.set(Math.cos(a) * 0.9, e, 0.35).normalize();
    var dayF = U.smooth(-0.12, 0.25, e), dusk = Math.max(0, 1 - Math.abs(e) / 0.32) * (e > -0.25 ? 1 : 0);
    game.dayF = dayF; game.night = dayF < 0.35;
    var su = LZ.world.skyU;
    _c1.copy(SKY.nightTop).lerp(SKY.dayTop, dayF).lerp(SKY.duskTop, dusk * 0.5); su.uTop.value.copy(_c1);
    _c2.copy(SKY.nightHor).lerp(SKY.dayHor, dayF).lerp(SKY.duskHor, dusk * 0.6); su.uHor.value.copy(_c2);
    su.uSun.value.copy(_sun); su.uGlow.value.setRGB(1, 0.7, 0.4).multiplyScalar(0.4 + dusk);
    var U2 = LZ.U, br = settings.bright, p = game.player;
    var amb = U2.uAmb.value; amb.setRGB(0.11, 0.13, 0.21).lerp(_c1.setRGB(0.40, 0.42, 0.46), dayF).multiplyScalar(br);
    if (e > -0.05){ U2.uSunDir.value.copy(_sun); U2.uSunCol.value.setRGB(0.78, 0.72, 0.6).multiplyScalar(dayF).lerp(_c1.setRGB(0.6, 0.3, 0.1), dusk * 0.4); }
    else { U2.uSunDir.value.copy(_sun).multiplyScalar(-1); U2.uSunCol.value.setRGB(0.10, 0.12, 0.2).multiplyScalar(br); }
    var fogC = U2.uFogCol.value; fogC.copy(_c2);
    var view = game.q.view, near = view * 0.3, far = view;
    if (!game.night) far = view; else far = view * 0.75;
    if (p.inCave){ amb.multiplyScalar(0.35); U2.uSunCol.value.multiplyScalar(0.1); fogC.setRGB(0.02, 0.02, 0.02); near = 2; far = 28; }
    if (p.swim && p.pos.y + p.eye < game.gen.water(p.pos.x, p.pos.z).level){ fogC.setRGB(0.1, 0.25, 0.3); near = 0; far = 14; }
    U2.uFogNear.value = near; U2.uFogFar.value = far;
    renderer.setClearColor(fogC);
    // sun & moon sprites
    var W = LZ.world, cp = cam.position;
    W.sun.position.copy(cp).addScaledVector(_sun, 80); W.sun.lookAt(cp); W.sun.visible = e > -0.1;
    W.moon.position.copy(cp).addScaledVector(_sun, -80); W.moon.lookAt(cp); W.moon.visible = e < 0.1;
    W.stars.material.opacity = Math.max(0, 1 - dayF * 2.5) * (p.inCave ? 0 : 1);
    W.sky.visible = !p.inCave;
    // ambient temperature for survival
    env.ambient = U.lerp(6, 21, dayF) - Math.max(0, p.pos.y - 25) * 0.13;
    if (p.inCave) env.ambient = 13; if (p.inHouse) env.ambient += 6;
  }

  // ---------- fire light ----------
  function updateLights(time){
    var p = game.player, U2 = LZ.U, it = game.inv.slots[game.sel];
    var torch = it && it.id === 'torch' && it.d > 0;
    var fire = LZ.Build.nearest(p.pos.x, p.pos.z, 'campfire', 45, true);
    var fl = 0.85 + Math.sin(time * 13) * 0.08 + Math.sin(time * 29) * 0.05;
    var k = (1 - game.dayF * 0.75);
    if (torch){ U2.uFirePos.value.set(cam.position.x, cam.position.y + 0.2, cam.position.z); U2.uFireCol.value.setRGB(1.0, 0.6, 0.25).multiplyScalar(1.1 * fl * k); U2.uFireR.value = 13; }
    else if (fire){ U2.uFirePos.value.set(fire.x, fire.y + 0.9, fire.z); U2.uFireCol.value.setRGB(1.0, 0.55, 0.2).multiplyScalar(1.3 * fl * k); U2.uFireR.value = 18; }
    else U2.uFireCol.value.setRGB(0, 0, 0);
    env.torch = torch; env.fireD = 99; env.fire = 0; env.firePan = 0;
    if (fire){
      var d = Math.hypot(fire.x - p.pos.x, fire.z - p.pos.z); env.fireD = d;
      if (d < 6) env.fire = 20 * (1 - d / 6);
      var ang = Math.atan2(fire.x - p.pos.x, -(fire.z - p.pos.z)), rel = U.angDiff(-p.yaw, ang); env.firePan = Math.sin(rel);
    }
    var sh = null; LZ.Build.list.forEach(function(s){ var D = LZ.Build.DEFS[s.type]; if (D.warm && Math.hypot(s.x - p.pos.x, s.z - p.pos.z) < 2.8) sh = D; });
    env.shelter = sh ? sh.warm : 0;
  }

  // ---------- stations ----------
  game.stations = function(){
    var p = game.player.pos;
    return { workbench: !!LZ.Build.nearest(p.x, p.z, 'workbench', 4.5), fire: !!LZ.Build.nearest(p.x, p.z, 'campfire', 4.5, true) };
  };

  // ---------- targeting ----------
  var _dir = new T.Vector3(), near = [];
  var RES_INFO = {
    pine: { y: 1.5, n: 'Сосна' }, oak: { y: 1.5, n: 'Дуб' }, deadtree: { y: 1.5, n: 'Сухе дерево' }, bush: { y: 0.5, n: 'Кущ' }, berry: { y: 0.6, n: 'Ягідний кущ' },
    rock: { y: 0.15, n: 'Камінь' }, boulder: { y: 0.8, n: 'Валун' }, mushroom: { y: 0.2, n: 'Гриб' }, fiber: { y: 0.4, n: 'Волокниста трава' }, sticks: { y: 0.1, n: 'Гілки' }, scrap: { y: 0.15, n: 'Металобрухт' }
  };
  function tool(){ var it = game.inv.slots[game.sel]; return it && LZ.ITEMS[it.id].tool ? { it: it, t: LZ.ITEMS[it.id].tool } : null; }
  function findTarget(){
    var p = game.player, eye = cam.position; cam.getWorldDirection(_dir);
    var best = null, bs = 0;
    function consider(kind, ref, x, y, z, reach, label){
      var dx = x - eye.x, dy = y - eye.y, dz = z - eye.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      var hd = Math.hypot(dx, dz); if (hd > reach) return;
      var dot = (dx * _dir.x + dy * _dir.y + dz * _dir.z) / (d || 1);
      var need = hd < 0.9 ? 0.25 : (hd < 1.4 ? 0.55 : 0.88);
      if (dot < need) return;
      var sc = dot - d * 0.02;
      if (sc > bs){ bs = sc; best = { kind: kind, ref: ref, label: label, d: d }; }
    }
    LZ.world.resNear(p.pos.x, p.pos.z, 4, near);
    for (var i = 0; i < near.length; i++){
      var r = near[i], info = RES_INFO[r.type]; if (!r.alive || r.fallT !== undefined) continue;
      var tall = r.type === 'pine' || r.type === 'oak' || r.type === 'deadtree';
      consider('res', r, r.x, r.y + Math.min(info.y * r.s, eye.y - r.y), r.z, tall ? 2.6 : (r.type === 'boulder' ? 2.4 + r.s : 2.6), info.n);
    }
    var g = game.gen;
    g.crates.forEach(function(c){ if (!c.looted && Math.abs(c.x - p.pos.x) < 4 && Math.abs(c.z - p.pos.z) < 4) consider('crate', c, c.x, c.y + 0.5, c.z, 2.4, c.kind === 'stash' ? 'Схованка' : 'Ящик'); });
    g.cars.forEach(function(c){ if (!game.salvaged[c.id] && Math.abs(c.x - p.pos.x) < 6 && Math.abs(c.z - p.pos.z) < 6) consider('car', c, c.x, c.y + 1, c.z, 3.6, 'Розбитий автомобіль'); });
    LZ.Build.list.forEach(function(s){ if (Math.abs(s.x - p.pos.x) < 5 && Math.abs(s.z - p.pos.z) < 5) consider('struct', s, s.x, s.y + 0.5, s.z, 3.2, LZ.Build.DEFS[s.type].n); });
    LZ.Animals.list.forEach(function(a){ if (a.dead && Math.abs(a.x - p.pos.x) < 4 && Math.abs(a.z - p.pos.z) < 4) consider('carcass', a, a.x, a.y + 0.3, a.z, 2.6, 'Туша: ' + a.def.name); });
    if (!best){
      // water: march along view ray
      for (var t = 0.5; t < 4.5; t += 0.25){
        var x = eye.x + _dir.x * t, y = eye.y + _dir.y * t, z = eye.z + _dir.z * t, w = g.water(x, z);
        if (w.level > -900 && y <= w.level + 0.05 && w.level > g.h(x, z)){ best = { kind: 'water', fresh: w.fresh, label: w.fresh ? 'Прісна вода' : 'Морська вода' }; break; }
        if (y < g.h(x, z)) break;
      }
      if (!best && p.swim) best = { kind: 'water', fresh: g.water(p.pos.x, p.pos.z).fresh, label: 'Вода' };
    }
    return best;
  }
  function promptFor(tg){
    if (!tg) return '';
    var E = LZ.input.touch ? '✋' : '[E]', A = LZ.input.touch ? '⚔' : '[ЛКМ]', tl = tool();
    var axe = tl && tl.t.kind === 'axe';
    switch (tg.kind){
      case 'res':
        var r = tg.ref;
        if (r.type === 'pine' || r.type === 'oak' || r.type === 'deadtree') return tg.label + '<br>' + (axe ? A + ' Рубати' : '<span class="muted">потрібна сокира для рубки</span>') + ' · ' + E + ' Зібрати гілки';
        if (r.type === 'boulder') return tg.label + '<br>' + (axe ? A + ' Відбити камінь' : '<span class="muted">потрібна сокира, щоб відбити камінь</span>');
        if (r.type === 'berry') return tg.label + '<br>' + E + ' Зібрати ягоди';
        return tg.label + '<br>' + E + ' Зібрати';
      case 'crate': return tg.label + '<br>' + E + ' Обшукати';
      case 'car': return tg.label + '<br>' + E + ' Розібрати на метал';
      case 'struct': return tg.label + '<br>' + E + ' Взаємодіяти';
      case 'carcass': return tg.label + '<br>' + E + ' Оббілувати';
      case 'water': return tg.label + '<br>' + E + (game.inv.count('flask') && tg.fresh ? ' Набрати у флягу' : ' Пити');
    }
    return '';
  }

  // ---------- gathering ----------
  var gathering = null, target = null;
  function rnd(a, b){ return a + Math.floor(Math.random() * (b - a + 1)); }
  function give(id, n){
    var left = game.inv.add(id, n);
    if (n - left > 0) LZ.ui.notify(id, '+' + (n - left) + ' ' + LZ.ITEMS[id].n);
    if (left > 0) LZ.ui.notify(null, 'Інвентар повний!', 'warn');
    LZ.ui.refreshInv(); game.dirty = true;
  }
  var RESPAWN_H = { pine: 96, oak: 96, deadtree: 96, bush: 24, berry: 20, rock: 48, boulder: 0, mushroom: 30, fiber: 20, sticks: 20, scrap: 120 };
  function removeRes(r){ game.removed[r.id] = game.T + (RESPAWN_H[r.type] || 48); LZ.world.setResAlive(r, false); }
  function startGather(tg){
    var dur = 0.6;
    if (tg.kind === 'car') dur = 2.0; else if (tg.kind === 'crate') dur = 1.0; else if (tg.kind === 'carcass') dur = 1.6;
    else if (tg.kind === 'res' && (tg.ref.type === 'berry' || tg.ref.type === 'fiber')) dur = 0.8;
    gathering = { tg: tg, t: 0, dur: dur };
  }
  function finishGather(tg){
    var p = game.player, s;
    if (tg.kind === 'res'){
      var r = tg.ref;
      switch (r.type){
        case 'berry': give('berries', rnd(3, 5)); LZ.audio.sfx('rustle', r.x, r.y + 0.5, r.z); removeRes(r); break;
        case 'bush': give('leaves', rnd(2, 4)); give('stick', rnd(1, 2)); LZ.audio.sfx('rustle', r.x, r.y + 0.5, r.z); removeRes(r); break;
        case 'mushroom': give('mushroom', rnd(1, 2)); LZ.audio.sfx('pickup', r.x, r.y, r.z); removeRes(r); break;
        case 'fiber': give('fiber', rnd(2, 3)); LZ.audio.sfx('rustle', r.x, r.y, r.z); removeRes(r); break;
        case 'sticks': give('stick', rnd(2, 4)); LZ.audio.sfx('pickup', r.x, r.y, r.z); removeRes(r); break;
        case 'rock': give('stone', rnd(2, 3)); LZ.audio.sfx('stone', r.x, r.y, r.z); removeRes(r); break;
        case 'scrap': give('scrap', rnd(1, 3)); LZ.audio.sfx('metal', r.x, r.y, r.z); removeRes(r); break;
        case 'pine': case 'oak': case 'deadtree':
          if (r.twigs === undefined) r.twigs = r.type === 'deadtree' ? 2 : 3;
          if (r.twigs > 0){ r.twigs--; give('stick', 1); if (r.type !== 'deadtree') give('leaves', 1); LZ.audio.sfx('rustle', r.x, r.y + 2, r.z); }
          else LZ.ui.notify(null, 'Рукою більше нічого не зібрати - потрібна сокира', 'warn');
          break;
        case 'boulder': LZ.ui.notify(null, 'Потрібна сокира, щоб відбити камінь', 'warn'); break;
      }
    } else if (tg.kind === 'crate'){
      var c = tg.ref, loot = { military: [['canned', 1, 2], ['bandage', 1, 2], ['scrap', 2, 4], ['water_c', 1, 2], ['medkit', 0, 1]], house: [['canned', 1, 1], ['water_c', 1, 1], ['flask', 0, 1], ['torch', 1, 1], ['stick', 2, 4]], cave: [['scrap', 3, 5], ['medkit', 1, 1], ['canned', 1, 2], ['axe_metal', 0, 1]], stash: [['canned', 1, 1], ['bandage', 1, 1], ['water_c', 1, 1], ['scrap', 1, 2]] }[c.kind];
      var any = false;
      loot.forEach(function(l){ var n = rnd(l[1], l[2]); if (n > 0){ give(l[0], n); any = true; } });
      if (!any) give('scrap', 1);
      LZ.audio.sfx('loot', c.x, c.y, c.z); game.looted[c.id] = 1; LZ.world.setCrateLooted(c);
    } else if (tg.kind === 'car'){
      give('scrap', rnd(2, 4)); if (Math.random() < 0.35) give('canned', 1); if (Math.random() < 0.25) give('water_c', 1);
      LZ.audio.sfx('metal', tg.ref.x, tg.ref.y + 1, tg.ref.z); game.salvaged[tg.ref.id] = 1;
    } else if (tg.kind === 'carcass'){
      var a = tg.ref; give('meat_raw', a.def.meat); if (a.type !== 'rabbit') give('fiber', 1);
      LZ.audio.sfx('animalhit', a.x, a.y, a.z); LZ.Animals.remove(a); game.stats.kills++;
    } else if (tg.kind === 'water'){
      if (tg.fresh && game.inv.count('flask')){ give('water_raw', 1); LZ.audio.sfx('splash'); }
      else if (tg.fresh){ var st = p.stats; st.water = Math.min(100, st.water + 15); LZ.audio.sfx('drink'); LZ.ui.notify(null, 'Ви напилися сирої води (+15)'); if (Math.random() < 0.15){ p.damage(4, 'Отруєння'); LZ.ui.notify(null, 'Вода була брудною...', 'warn'); } }
      else { p.stats.water = Math.max(0, p.stats.water - 5); LZ.audio.sfx('splash'); LZ.ui.notify(null, 'Солона вода! Спрага лише посилилась', 'warn'); }
    }
  }

  // ---------- actions ----------
  var atkCD = 0, pendingHit = null;
  game.action = function(name, arg){
    if (name === 'escape'){
      if (game.state === 'play'){ if (LZ.Build.placing){ LZ.Build.cancel(); return; } if (LZ.ui.open){ LZ.ui.closeAll(); return; } pause(); }
      else if (game.state === 'pause') resume();
      return;
    }
    if (name === 'unlocked'){ if (game.state === 'play' && !LZ.ui.open && !LZ.input.touch) pause(); return; }
    if (game.state !== 'play') return;
    var p = game.player;
    switch (name){
      case 'inventory': if (LZ.ui.open === 'inv') LZ.ui.closeAll(); else { LZ.Build.cancel(); LZ.ui.openInv('inv'); } break;
      case 'buildmenu': if (LZ.ui.open === 'inv' && LZ.ui.tab === 'build') LZ.ui.closeAll(); else { LZ.Build.cancel(); LZ.ui.openInv('build'); } break;
      case 'map': LZ.ui.toggleMap(); break;
      case 'rotate': LZ.Build.rotate(); break;
      case 'cancel': if (LZ.Build.placing) LZ.Build.cancel(); else if (LZ.ui.open) LZ.ui.closeAll(); break;
      case 'hotbar': game.sel = arg; LZ.Build.cancel(); var it = game.inv.slots[arg]; if (it && LZ.ITEMS[it.id].build && LZ.input.touch) {} LZ.ui.refreshInv(); break;
      case 'wheel': game.sel = (game.sel + arg + 6) % 6; LZ.Build.cancel(); LZ.ui.refreshInv(); break;
      case 'use': if (game.inv.slots[game.sel]) game.consume(game.sel); break;
      case 'interact':
        if (LZ.ui.open){ if (LZ.ui.open !== 'inv') LZ.ui.closeAll(); return; }
        if (gathering) return;
        if (!target) return;
        if (target.kind === 'struct'){
          if (target.ref.type === 'storage') LZ.ui.openStorage(target.ref); else LZ.ui.openStruct(target.ref);
          return;
        }
        startGather(target);
        break;
      case 'attack': attack(); break;
    }
  };
  game.consume = function(i){
    var it = game.inv.slots[i]; if (!it) return;
    var def = LZ.ITEMS[it.id], p = game.player, st = p.stats;
    if (def.build){ LZ.ui.closeAll(true); LZ.Build.start(i); return; }
    if (!def.use) return;
    var u = def.use;
    if (u.hunger) st.food = Math.min(100, st.food + u.hunger);
    if (u.thirst) st.water = Math.min(100, st.water + u.thirst);
    if (u.hp) st.hp = Math.min(100, st.hp + u.hp);
    LZ.audio.sfx(def.cat === 'med' ? 'craft' : (u.thirst > (u.hunger || 0) ? 'drink' : 'eat'));
    LZ.ui.notify(it.id, (def.cat === 'med' ? 'Застосовано: ' : 'Спожито: ') + def.n);
    it.n--; if (it.n <= 0) game.inv.slots[i] = null;
    if (u.risk && Math.random() < u.risk[0]){ p.damage(-u.risk[1], 'Отруєння'); st.food = Math.max(0, st.food - 5); LZ.ui.notify(null, u.risk[2], 'warn'); }
    vm.swing = 0.5; game.dirty = true; LZ.ui.refreshInv();
  };
  function attack(){
    if (LZ.ui.open || atkCD > 0 || gathering) return;
    var p = game.player;
    if (LZ.Build.placing){ LZ.Build.place(); atkCD = 0.3; return; }
    var it = game.inv.slots[game.sel], def = it ? LZ.ITEMS[it.id] : null;
    if (def && (def.use || def.build)){ game.consume(game.sel); atkCD = 0.5; return; }
    var tl = def && def.tool ? def.tool : null, kind = tl ? tl.kind : 'fist';
    if (kind === 'flask'){ kind = 'fist'; tl = null; }
    atkCD = kind === 'axe' ? 0.65 : (kind === 'spear' ? 0.6 : 0.45);
    if (p.stats.stam < 3){ atkCD = 0.8; return; }
    p.stats.stam -= 3;
    vm.swing = 1; LZ.audio.sfx('swing');
    pendingHit = { t: 0.16, kind: kind, tl: tl, it: it };
  }
  function wear(it, n){
    if (!it || it.d === undefined) return;
    it.d -= n;
    if (it.d <= 0){ var i = game.inv.slots.indexOf(it); if (i >= 0) game.inv.slots[i] = null; LZ.ui.notify(it.id, LZ.ITEMS[it.id].n + ' зламалася!', 'warn'); }
    LZ.ui.refreshInv(); game.dirty = true;
  }
  function resolveHit(kind, tl, it){
    var p = game.player; cam.getWorldDirection(_dir);
    var dl = Math.hypot(_dir.x, _dir.z) || 1, dx = _dir.x / dl, dz = _dir.z / dl;
    var reach = kind === 'spear' ? 3.4 : 2.3, dmg = tl ? tl.dmg : 5;
    if (LZ.Animals.hitFrom(p.pos.x, p.pos.z, dx, dz, reach, dmg)){ wear(it, 1); return; }
    if (kind === 'axe' && target && target.kind === 'res'){
      var r = target.ref;
      if (r.type === 'pine' || r.type === 'oak' || r.type === 'deadtree'){
        if (r.hp === undefined) r.hp = 5;
        r.hp -= tl.chop; LZ.audio.sfx('chop', r.x, r.y + 1.2, r.z); wear(it, 1);
        r.shake = 0.25;
        if (r.hp <= 0) fellTree(r);
        return;
      }
      if (r.type === 'boulder'){
        if (r.chips === undefined) r.chips = 6;
        LZ.audio.sfx('stone', r.x, r.y + 0.5, r.z); wear(it, 2);
        if (r.chips > 0){ r.chips--; give('stone', 1); } else LZ.ui.notify(null, 'Цей валун вже розбитий', 'warn');
        return;
      }
    }
    if (target && target.kind === 'res' && kind === 'fist' && (target.ref.type === 'pine' || target.ref.type === 'oak')) LZ.ui.notify(null, 'Голими руками дерево не зрубати. Створіть сокиру.', 'warn');
  }
  var falling = [];
  function fellTree(r){
    var p = game.player;
    r.fallT = 0; r.fallDir = Math.atan2(r.z - p.pos.z, r.x - p.pos.x) + Math.PI / 2;
    if (r.col) { LZ.Col.remove(r.col); }
    falling.push(r); LZ.audio.sfx('treefall', r.x, r.y + 2, r.z);
  }
  function updateFalling(dt){
    for (var i = falling.length - 1; i >= 0; i--){
      var r = falling[i]; r.fallV = (r.fallV || 0.2) + dt * 2.2; r.fallT += r.fallV * dt;
      if (r.fallT >= Math.PI / 2 - 0.05){
        delete r.fallT; r.fallV = 0; falling.splice(i, 1); removeRes(r); r.hp = r.type === 'deadtree' ? 3 : 5; r.twigs = undefined;
        if (r.type === 'deadtree'){ give('wood', rnd(1, 2)); give('stick', rnd(2, 3)); }
        else { give('wood', r.type === 'oak' ? rnd(4, 6) : rnd(3, 5)); give('stick', rnd(1, 3)); give('leaves', rnd(2, 3)); }
        LZ.audio.sfx('build', r.x, r.y, r.z);
      } else LZ.world.refreshRes(r);
    }
  }
  function respawnTick(){
    var g = game.gen;
    for (var id in game.removed){
      if (game.T >= game.removed[id]){
        var r = g.res[id];
        var p = game.player;
        if (Math.hypot(r.x - p.pos.x, r.z - p.pos.z) < 6) continue; // don't pop in next to player
        delete game.removed[id]; r.hp = r.type === 'deadtree' ? 3 : 5; r.twigs = undefined; r.chips = undefined; LZ.world.setResAlive(r, true);
      }
    }
  }
  game.structAction = function(s, a){
    var inv = game.inv, p = game.player, ui = LZ.ui;
    if (a === 'stick' || a === 'wood'){
      if (!inv.count(a)){ ui.notify(null, 'Немає: ' + LZ.ITEMS[a].n, 'warn'); return; }
      inv.remove(a, 1); var was = s.fuel > 0; s.fuel = Math.min(600, s.fuel + (a === 'stick' ? 60 : 150)); LZ.audio.sfx('ignite', s.x, s.y, s.z);
      if (!was) ui.notify('kit_campfire', 'Вогнище розпалено');
      ui.refreshInv(); ui.renderStruct(); game.dirty = true; return;
    }
    if (a === 'cook'){ ui.openInv('craft', 'fire'); return; }
    if (a === 'bench'){ ui.openInv('craft'); return; }
    if (a === 'open'){ ui.openStorage(s); return; }
    if (a === 'sleep' || a === 'rest'){
      if (a === 'sleep' && p.stats.energy > 85 && !game.night){ ui.notify(null, 'Ви не втомилися. Спати можна вночі або при низькій енергії.', 'warn'); return; }
      var wolves = LZ.Animals.list.some(function(w){ return w.type === 'wolf' && !w.dead && w.state === 'chase'; });
      if (wolves){ ui.notify(null, 'Неможливо спати - поруч вовки!', 'warn'); return; }
      var hour = game.T % 24, add = 2;
      if (a === 'sleep') add = hour >= 7 ? (24 - hour) + 7 : 7 - hour;
      var def = LZ.Build.DEFS[s.type];
      ui.closeAll(true); LZ.audio.sfx('sleep');
      ui.fade(a === 'sleep' ? 'Ви спите...' : 'Відпочинок...', function(){
        game.T += add; var st = p.stats;
        st.energy = Math.min(100, st.energy + (a === 'sleep' ? def.sleep : add * 8));
        st.food = Math.max(0, st.food - add * 1.6); st.water = Math.max(0, st.water - add * 2.2); st.stam = 100; st.temp = 36.6;
        if (st.food > 20 && st.water > 20) st.hp = Math.min(100, st.hp + add * 3);
        game.spawn = { x: s.x, z: s.z, bed: true }; ui.notify(null, 'Точку відродження встановлено', 'info');
        LZ.Build.list.forEach(function(f){ if (f.type === 'campfire') f.fuel = Math.max(0, f.fuel - add * 60); });
        respawnTick(); save(false); if (game.state === 'play') LZ.input.lock();
      });
      return;
    }
    if (a === 'take'){
      if (s.inv && s.inv.slots.some(function(x){ return x; })){ ui.notify(null, 'Спочатку спорожніть скриню', 'warn'); return; }
      var kit = LZ.Build.DEFS[s.type].kit;
      if (inv.add(kit, 1) > 0){ ui.notify(null, 'Інвентар повний', 'warn'); return; }
      LZ.Build.remove(s); ui.notify(kit, 'Розібрано: ' + LZ.ITEMS[kit].n); ui.closeAll(); game.dirty = true;
    }
  };

  // ---------- discovery ----------
  function discoverTick(){
    var g = game.gen, p = game.player.pos, D = game.discovered;
    function chk(key, x, z, r, name){ if (!D[key] && Math.hypot(x - p.x, z - p.z) < r){ D[key] = 1; LZ.ui.notify(null, 'Виявлено: ' + name, 'info'); game.dirty = true; } }
    chk('camp', g.camp.x, g.camp.z, 45, 'покинутий військовий табір');
    g.houses.forEach(function(h, i){ chk('house' + i, h.x, h.z, 25, 'покинутий будинок'); });
    g.caves.forEach(function(c, i){ chk('cave' + i, c.x, c.z, 20, 'печера'); });
    g.lakes.forEach(function(l, i){ chk('lake' + i, l.x, l.z, l.r + 15, 'озеро'); });
  }

  // ---------- audio environment ----------
  var aEnv = { sea: { d: 999, pan: 0 }, forest: 0, fresh: 999, night: false, cave: false, alt01: 0, time: 0, yaw: 0, fireD: 99, firePan: 0 }, aT = 0;
  function audioEnv(dt, time){
    var p = game.player, g = game.gen; aT -= dt;
    if (aT <= 0){
      aT = 0.5;
      var best = 999, bang = 0;
      for (var k = 0; k < 8; k++){
        var a = k / 8 * Math.PI * 2;
        for (var r = 15; r <= 120; r += 35){ var x = p.pos.x + Math.cos(a) * r, z = p.pos.z + Math.sin(a) * r; if (g.h(x, z) < 0 || x * x + z * z > 560 * 560){ if (r < best){ best = r; bang = a; } break; } }
      }
      if (g.h(p.pos.x, p.pos.z) < 1) best = Math.min(best, 5);
      aEnv.sea.d = best;
      var dirA = Math.atan2(Math.sin(bang), Math.cos(bang)), fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
      aEnv.sea.pan = Math.cos(dirA) * rx + Math.sin(dirA) * rz;
      LZ.world.resNear(p.pos.x, p.pos.z, 14, near); var trees = 0; near.forEach(function(r){ if (r.alive && (r.type === 'pine' || r.type === 'oak')) trees++; });
      aEnv.forest = Math.min(1, trees / 12);
      var rv = g.riverInfo(p.pos.x, p.pos.z, { d: 0, cl: 0, w: 0 }); aEnv.fresh = Math.max(0, rv.d - rv.w);
      aEnv.alt01 = Math.min(1, Math.max(0, (p.pos.y - 40) / 40));
    }
    aEnv.night = game.night; aEnv.cave = p.inCave; aEnv.time = time; aEnv.yaw = p.yaw; aEnv.fireD = env.fireD; aEnv.firePan = env.firePan;
    LZ.audio.update(dt, cam, aEnv);
  }

  // ---------- main loop ----------
  var last = 0, acc = 0, fpsT = 0, fpsN = 0, time = 0, saveT = 0, respT = 0, menuAng = 0;
  function loop(ts){
    requestAnimationFrame(loop);
    var cap = settings.cap || 60;
    if (cap < 120 && last && ts - last < 1000 / cap - 2) return;
    var dt = last ? Math.min(0.1, (ts - last) / 1000) : 0.016; last = ts; time += dt;
    LZ.U.uTime.value = time;
    fpsN++; fpsT += dt; if (fpsT >= 0.5){ $('fps').textContent = Math.round(fpsN / fpsT) + ' FPS'; fpsN = 0; fpsT = 0; }
    LZ.world.mats.sea.uniforms.uUvOff.value.set(time * 0.01, time * 0.006);
    LZ.world.mats.water.uniforms.uUvOff.value.set(0, -time * 0.05);
    if (game.state === 'menu' || game.state === 'boot'){
      menuAng += dt * 0.03; var g = game.gen, cx = g.camp.x * 0.3, cz = g.camp.z * 0.3;
      var mx = cx + Math.cos(menuAng) * 160, mz = cz + Math.sin(menuAng) * 160;
      cam.position.set(mx, Math.max(g.h(mx, mz), 0) + 28, mz); cam.lookAt(cx, 18, cz);
      game.T = 17.6 + Math.sin(time * 0.02) * 0.3;
      updateSky(dt); renderWorld(); return;
    }
    if (game.state === 'play'){
      var p = game.player, IN = LZ.input;
      IN.poll();
      var sens = 0.0022 * settings.sens;
      if (!LZ.ui.open){
        p.tyaw -= IN.lookX * sens; p.tpitch -= IN.lookY * sens * (settings.invert ? -1 : 1);
        p.tpitch = U.clamp(p.tpitch, -1.5, 1.5);
      }
      IN.lookX = IN.lookY = 0;
      var blocked = !!LZ.ui.open;
      var inp = { mx: blocked ? 0 : IN.mx, mz: blocked ? 0 : IN.mz, run: IN.run, jump: !blocked && IN.jump, crouch: IN.crouchNow };
      p.update(dt, inp, cam, settings);
      game.T += dt * (24 / (settings.dayLen * 60));
      p.survive(dt, env);
      if (game.state !== 'play'){ renderWorld(); return; }
      // targeting & gathering
      target = LZ.ui.open ? null : findTarget();
      if (gathering){
        gathering.t += dt; LZ.ui.progress(gathering.t / gathering.dur);
        var still = target && target.ref === gathering.tg.ref && target.kind === gathering.tg.kind;
        if (gathering.tg.kind === 'water') still = target && target.kind === 'water';
        if (!still){ gathering = null; LZ.ui.progress(null); }
        else if (gathering.t >= gathering.dur){ var tg = gathering.tg; gathering = null; LZ.ui.progress(null); finishGather(tg); }
      }
      LZ.ui.prompt(LZ.Build.placing ? '' : promptFor(target));
      if (pendingHit){ pendingHit.t -= dt; if (pendingHit.t <= 0){ var ph = pendingHit; pendingHit = null; resolveHit(ph.kind, ph.tl, ph.it); } }
      atkCD -= dt; if (IN.attackHeld && atkCD <= 0 && !LZ.Build.placing) attack();
      // torch burn
      var held = game.inv.slots[game.sel]; if (held && held.id === 'torch'){ held.d -= dt; if (held.d <= 0){ game.inv.slots[game.sel] = null; LZ.ui.notify('torch', 'Факел догорів', 'warn'); LZ.ui.refreshInv(); } }
      LZ.Build.update(cam); LZ.Build.tick(dt, time);
      updateFalling(dt);
      LZ.Animals.update(dt, p, game.night, game.q);
      updateLights(time);
      updateSky(dt);
      updateViewModel(dt);
      audioEnv(dt, time);
      LZ.ui.hud(dt);
      if (LZ.ui.open === 'struct' && LZ.ui.structRef && LZ.ui.structRef.type === 'campfire' && Math.random() < 0.05) LZ.ui.renderStruct();
      if (LZ.ui.open === 'map' && Math.random() < 0.1) LZ.ui.drawMap();
      respT -= dt; if (respT <= 0){ respT = 5; respawnTick(); discoverTick(); }
      saveT += dt; if (saveT > 60){ saveT = 0; save(false); }
    } else {
      updateSky(0);
    }
    renderWorld();
  }
  function renderWorld(){
    cam.updateMatrixWorld();
    projM.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); frustum.setFromProjectionMatrix(projM);
    LZ.world.update(cam, frustum, game.q);
    renderer.clear();
    renderer.render(scene, cam);
    if (game.state === 'play' || game.state === 'pause'){ renderer.clearDepth(); renderer.render(vmScene, vmCam); }
  }
  document.addEventListener('visibilitychange', function(){ if (document.hidden && game.state === 'play'){ save(false); if (LZ.input.touch) pause(); } });
  window.addEventListener('beforeunload', function(){ if (game.state === 'play') save(false); });
  window.addEventListener('load', boot);
})();
