/* LAST ZONE - game core: boot, loop, day/night, interaction, combat, saving, settings
   Multiplayer (Alpha 3.2): the same game runs in a cloud world when game.mp is true; see the "multiplayer adapter" section. */
'use strict';
(function(){
  var T = THREE, U = LZ, $ = function(id){ return document.getElementById(id); };
  var SAVE_KEY = 'lastzone_save_v1', SET_KEY = 'lastzone_settings_v1', SEED = 1337, BOOT_SEED = 1337;
  // each preset also sets the detailed graphics options below (they can then be changed one by one)
  var QUALITY = {
    verylow: { name: 'Very Low', view: 85, lod: 22, small: 22, grass: false, animals: 1, scale: 0.5, cap: 30, light: 0, shadow: 0, veg: 0.4, fog: 0, filter: 0 },
    low:     { name: 'Low', view: 125, lod: 40, small: 36, grass: true, animals: 2, scale: 0.6, cap: 60, light: 1, shadow: 1, veg: 1, fog: 1, filter: 0 },
    medium:  { name: 'Medium', view: 185, lod: 65, small: 55, grass: true, animals: 2, scale: 0.8, cap: 60, light: 2, shadow: 2, veg: 1, fog: 2, filter: 0 }
  };
  var DEFAULTS = { quality: 'low', scale: 0.6, sens: 1, invert: false, ps1: 1, vol: 0.8, fps: false, touch: 'auto', bob: true, smooth: true, bright: 1, cap: 60, dayLen: 24, fov: 85,
    view: 125, light: 1, shadow: 1, veg: 1, fog: 1, filter: 0 };
  var LIGHTS_N = [1, 2, 4]; // point lights per lighting quality
  var game = LZ.game = { state: 'boot', T: 8, sel: 0, dirty: false, removed: {}, rstate: {}, looted: {}, salvaged: {}, discovered: {}, spawn: { x: 0, z: 0, bed: false }, stats: { crafted: 0, kills: 0 }, weather: 'clear', weatherT: 0, mp: false, mpHost: false };
  var renderer, scene, cam, vmScene, vmCam, frustum = new T.Frustum(), projM = new T.Matrix4();
  var settings;

  function loadSettings(){
    try { settings = JSON.parse(localStorage.getItem(SET_KEY)) || {}; } catch (e){ settings = {}; }
    for (var k in DEFAULTS) if (settings[k] === undefined) settings[k] = DEFAULTS[k];
    if (!QUALITY[settings.quality]) settings.quality = 'low';
    // settings saved by Alpha 3.0 have no detailed graphics options yet: take them from their preset
    var QP = QUALITY[settings.quality];
    ['light', 'shadow', 'veg', 'fog', 'filter', 'view'].forEach(function(k){ var raw = null; try { raw = JSON.parse(localStorage.getItem(SET_KEY) || '{}')[k]; } catch (e){} if (raw === undefined || raw === null) settings[k] = QP[k]; });
    if (settings.ps1 === true) settings.ps1 = 1; if (settings.ps1 === false) settings.ps1 = 0; settings.ps1 = +settings.ps1 || 0;
    game.settings = settings;
  }
  function saveSettings(){ try { localStorage.setItem(SET_KEY, JSON.stringify(settings)); } catch (e){} }
  game.applySettings = function(){
    var P0 = QUALITY[settings.quality], q = game.q = {};
    for (var qk in P0) q[qk] = P0[qk];
    q.view = U.clamp(+settings.view || P0.view, 70, 300); q.light = settings.light; q.shadow = settings.shadow; q.veg = +settings.veg; q.fog = settings.fog;
    q.lod = Math.max(P0.lod, Math.round(q.view * 0.3)); q.small = Math.max(P0.small, Math.round(q.view * 0.26));
    LZ.U.uFogMode.value = settings.fog;
    if (LZ.tex && game._filter !== settings.filter){ game._filter = settings.filter; LZ.setTexFilter(settings.filter); }
    renderer.setPixelRatio(settings.scale);
    resize();
    LZ.U.uSnap.value = [0, 0.5, 0.25][settings.ps1] || 0; LZ.U.uAffine.value = [0, 0.3, 0.8][settings.ps1] || 0; LZ.U.uDither.value = settings.ps1 ? 1 : 0.5;
    cam.far = q.view + 15; cam.updateProjectionMatrix();
    LZ.audio.setVolume(settings.vol);
    var touch = settings.touch === 'on' || (settings.touch === 'auto' && LZ.input.isTouchDevice());
    LZ.input.setTouch(touch);
    $('fps').style.display = settings.fps ? 'block' : 'none';
  };
  var lastW = 0, lastH = 0;
  function viewSize(){
    var vv = window.visualViewport, w = window.innerWidth || document.documentElement.clientWidth, h = window.innerHeight || document.documentElement.clientHeight;
    if (vv && vv.width > 0 && vv.scale === 1){ w = Math.round(vv.width); h = Math.round(vv.height); }
    return [Math.max(1, w), Math.max(1, h)];
  }
  // vertical FOV derived from a horizontal FOV target, so wide screens are not stretched at the edges
  function fovFor(aspect){
    var hf = (settings.fov || 85) * Math.PI / 180;
    var v = 2 * Math.atan(Math.tan(hf / 2) / aspect) * 180 / Math.PI;
    return U.clamp(v, 48, 74);
  }
  function resize(){
    var s = viewSize(), w = s[0], h = s[1];
    lastW = w; lastH = h;
    renderer.setPixelRatio(settings.scale);
    renderer.setSize(w, h, false);
    var c = renderer.domElement; c.style.width = w + 'px'; c.style.height = h + 'px';
    cam.aspect = w / h; cam.fov = fovFor(cam.aspect); cam.updateProjectionMatrix();
    vmCam.aspect = w / h; vmCam.fov = U.clamp(cam.fov, 50, 62); vmCam.updateProjectionMatrix();
    LZ.U.uSnapRes.value.set(c.width / 2, c.height / 2);
    document.body.classList.toggle('portrait', h > w);
    updateRotateGate();
  }
  game.checkResize = function(){ var s = viewSize(); if (s[0] !== lastW || s[1] !== lastH) resize(); };

  // ---- orientation: prefer landscape on phones ----
  var orientTried = false;
  function tryLockLandscape(){
    if (orientTried) return;
    if (!LZ.input || !LZ.input.isTouchDevice || !LZ.input.isTouchDevice()) return;
    var so = screen.orientation || screen.mozOrientation || screen.msOrientation;
    if (!so || typeof so.lock !== 'function') return;
    orientTried = true;
    try {
      var p = so.lock('landscape');
      if (p && p.then) p.then(function(){}, function(){ /* browser denied — silent */ });
    } catch (e){ /* silent */ }
  }
  function updateRotateGate(){
    var gate = $('rotateGate');
    if (!gate) return;
    var show = document.body.classList.contains('touch') && document.body.classList.contains('portrait') && document.body.classList.contains('playing');
    gate.setAttribute('aria-hidden', show ? 'false' : 'true');
  }
  // attempt lock after first user gesture (required by many browsers)
  ['pointerdown', 'touchstart', 'click'].forEach(function(ev){
    window.addEventListener(ev, function once(){
      tryLockLandscape();
      window.removeEventListener(ev, once, true);
    }, true);
  });

  // ---------- boot ----------
  function boot(){
    loadSettings();
    var canvas = $('cv');
    var attrs = { antialias: false, alpha: false, depth: true, stencil: false, powerPreference: 'default', preserveDrawingBuffer: false };
    var gl = canvas.getContext('webgl', attrs) || canvas.getContext('experimental-webgl', attrs);
    if (!gl){ $('loadText').textContent = 'WebGL недоступен в этом браузере.'; return; }
    renderer = LZ.renderer = new T.WebGLRenderer({ canvas: canvas, context: gl, antialias: false });
    renderer.autoClear = false;
    renderer.setClearColor(0x000000);
    scene = new T.Scene();
    cam = LZ.cam = new T.PerspectiveCamera(70, 1, 0.15, 200); // near plane 0.15 (was 0.1): better depth precision, the player never gets closer than 0.35 m to a wall
    vmScene = new T.Scene(); vmCam = new T.PerspectiveCamera(60, 1, 0.01, 10);
    window.addEventListener('resize', resize); window.addEventListener('orientationchange', function(){ setTimeout(resize, 250); setTimeout(resize, 800); });
    if (window.visualViewport) window.visualViewport.addEventListener('resize', resize);
    LZ.input.init(canvas);
    game.applySettings();
    var steps = [
      ['Текстуры...', function(){ LZ.initTextures(); LZ.buildModels(); LZ.Build.buildModels(); LZ.Animals.buildModels(); if (settings.filter) LZ.setTexFilter(settings.filter); game._filter = settings.filter; }],
      ['Генерация острова...', function(){ game.gen = new LZ.WorldGen(SEED); }],
      ['Построение мира...', function(){ LZ.world.build(game.gen, scene); }],
      ['Інтерфейс...', function(){ initFx(); LZ.ui.init(); LZ.ui.drawMapBase(); buildViewModels(); LZ.Animals.initBirds(); initMenus(); }]
    ];
    var i = 0;
    (function next(){
      if (i >= steps.length){ finishBoot(); return; }
      $('loadText').textContent = steps[i][0]; $('loadBar').style.width = (i / steps.length * 100) + '%';
      setTimeout(function(){ try { steps[i][1](); } catch (e){ $('loadText').textContent = 'Ошибка: ' + e.message; console.error(e); return; } i++; next(); }, 30);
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
    if (game.mp) mpExit();
    game.state = 'menu'; LZ.input.unlock();
    ['hud', 'pausePanel', 'deathPanel', 'settingsPanel', 'creditsPanel'].forEach(function(p){ LZ.ui.show(p, false); });
    LZ.ui.closeAll(true); LZ.Build.cancel();
    LZ.ui.show('menu', true); $('btnContinue').disabled = !hasSave();
    document.body.classList.remove('playing');
    updateRotateGate();
    // stop all world ambience when leaving the game world
    if (LZ.audio && LZ.audio.stopAmbience) LZ.audio.stopAmbience();
  }
  function initMenus(){
    $('btnNew').onclick = function(){ LZ.audio.init(); if (hasSave() && !confirm('Начать новую игру? Текущее сохранение будет перезаписано.')) return; newGame(); };
    $('btnContinue').onclick = function(){ LZ.audio.init(); var d = readSave(); if (d) startGame(d); };
    $('btnSettings').onclick = function(){ LZ.audio.init(); openSettings('menu'); };
    // multiplayer: separate mode with its own cloud saves (single player and lastzone_save_v1 are never touched)
    $('btnMulti').onclick = function(){ LZ.audio.init(); if (LZ.mpui) LZ.mpui.open(); };
    $('btnGuide').onclick = function(){ LZ.audio.init(); openGuide('menu'); };
    $('pGuide').onclick = function(){ openGuide('pause'); };
    $('guideClose').onclick = closeGuide;
    $('guideNav').addEventListener('click', function(e){ var b = e.target.closest('[data-g]'); if (b) guideTab(b.dataset.g); });
    buildGuideCraft();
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
  var guideFrom = 'menu';
  function openGuide(from){ guideFrom = from; LZ.ui.show('menu', false); LZ.ui.show('pausePanel', false); LZ.ui.show('guidePanel', true); guideTab('start'); }
  function closeGuide(){ LZ.ui.show('guidePanel', false); LZ.ui.show(guideFrom === 'menu' ? 'menu' : 'pausePanel', true); }
  function guideTab(g){
    document.querySelectorAll('#guideNav [data-g]').forEach(function(b){ b.classList.toggle('on', b.dataset.g === g); });
    document.querySelectorAll('.guide section').forEach(function(s){ s.style.display = s.dataset.g === g ? 'block' : 'none'; });
    document.querySelector('.guide').scrollTop = 0;
  }
  // crafting table generated from the real recipe list
  function buildGuideCraft(){
    var I = LZ.ITEMS, h = '<table><tr><th>Предмет</th><th>Материалы</th><th>Де</th><th>Зачем</th></tr>';
    LZ.RECIPES.forEach(function(r){
      var mats = Object.keys(r.req).map(function(k){ return '<span title="' + (LZ.SOURCES[k] || '') + '"><img class="gi" src="' + LZ.icon(k) + '">' + r.req[k] + ' ' + I[k].n + '</span>'; }).join(', ');
      h += '<tr><td><img class="gi" src="' + LZ.icon(r.out) + '"><b>' + I[r.out].n + '</b></td><td>' + mats + '</td><td>' + (r.st === 'workbench' ? '🔨 у верстака' : r.st === 'fire' ? '🔥 у костра' : 'будь-де') + '</td><td>' + I[r.out].d + '</td></tr>';
    });
    h += '</table><h3>Где брать материалы</h3><table>';
    ['wood', 'stick', 'stone', 'leaves', 'fiber', 'scrap', 'berries', 'mushroom', 'meat_raw', 'water_raw'].forEach(function(k){ h += '<tr><td><img class="gi" src="' + LZ.icon(k) + '">' + I[k].n + '</td><td>' + LZ.SOURCES[k] + '</td></tr>'; });
    $('guideCraft').innerHTML = h + '</table>';
  }
  var settingsFrom = 'menu';
  function openSettings(from){
    settingsFrom = from; LZ.ui.show('menu', false); LZ.ui.show('pausePanel', false); LZ.ui.show('settingsPanel', true); syncSettingsUI();
  }
  function buildSettingsUI(){
    var q = $('setQuality'); Object.keys(QUALITY).forEach(function(k){ var o = document.createElement('option'); o.value = k; o.textContent = QUALITY[k].name; q.appendChild(o); });
    q.onchange = function(){ settings.quality = q.value; var Q = QUALITY[q.value]; settings.scale = Q.scale; settings.cap = Q.cap;
      ['light', 'shadow', 'veg', 'fog', 'filter', 'view'].forEach(function(k){ settings[k] = Q[k]; });
      syncSettingsUI(); game.applySettings(); saveSettings(); };
    var bind = function(id, key, conv){ var e = $(id); e.oninput = e.onchange = function(){ settings[key] = conv(e); syncSettingsUI(true); game.applySettings(); saveSettings(); }; };
    bind('setScale', 'scale', function(e){ return +e.value; });
    bind('setSens', 'sens', function(e){ return +e.value; });
    bind('setVol', 'vol', function(e){ return +e.value; });
    bind('setBright', 'bright', function(e){ return +e.value; });
    bind('setCap', 'cap', function(e){ return +e.value; });
    bind('setTouch', 'touch', function(e){ return e.value; });
    bind('setInvert', 'invert', function(e){ return e.checked; });
    bind('setPs1', 'ps1', function(e){ return +e.value; });
    bind('setFov', 'fov', function(e){ return +e.value; });
    bind('setDay', 'dayLen', function(e){ return +e.value; });
    bind('setFps', 'fps', function(e){ return e.checked; });
    bind('setBob', 'bob', function(e){ return e.checked; });
    bind('setSmooth', 'smooth', function(e){ return e.checked; });
    bind('setView', 'view', function(e){ return +e.value; });
    bind('setLight', 'light', function(e){ return +e.value; });
    bind('setShadow', 'shadow', function(e){ return +e.value; });
    bind('setVeg', 'veg', function(e){ return +e.value; });
    bind('setFog', 'fog', function(e){ return +e.value; });
    bind('setFilter', 'filter', function(e){ return +e.value; });
    $('setBack').onclick = function(){ LZ.ui.show('settingsPanel', false); if (settingsFrom === 'menu') LZ.ui.show('menu', true); else LZ.ui.show('pausePanel', true); };
    $('setReset').onclick = function(){ for (var k in DEFAULTS) settings[k] = DEFAULTS[k]; syncSettingsUI(); game.applySettings(); saveSettings(); };
  }
  function syncSettingsUI(skipInputs){
    if (!skipInputs){
      $('setQuality').value = settings.quality; $('setScale').value = settings.scale; $('setSens').value = settings.sens; $('setVol').value = settings.vol; $('setBright').value = settings.bright;
      $('setCap').value = settings.cap; $('setTouch').value = settings.touch;
      $('setView').value = settings.view; $('setLight').value = settings.light; $('setShadow').value = settings.shadow; $('setVeg').value = settings.veg; $('setFog').value = settings.fog; $('setFilter').value = settings.filter;
      $('setInvert').checked = settings.invert; $('setPs1').value = settings.ps1; $('setFov').value = settings.fov; $('setDay').value = settings.dayLen; $('setFps').checked = settings.fps; $('setBob').checked = settings.bob; $('setSmooth').checked = settings.smooth;
    }
    $('vScale').textContent = Math.round(settings.scale * 100) + '%'; $('vSens').textContent = settings.sens.toFixed(1); $('vVol').textContent = Math.round(settings.vol * 100) + '%';
    $('vFov').textContent = settings.fov + '°';
    $('vView').textContent = Math.round(settings.view) + ' м'; $('vVeg').textContent = Math.round(settings.veg * 100) + '%';
    $('vBright').textContent = settings.bright.toFixed(1); $('vCap').textContent = settings.cap >= 120 ? 'без ограничения' : settings.cap + ' FPS';
  }

  // ---------- game start / save ----------
  function resetWorldState(){
    var g = game.gen;
    if (!g) return;
    Object.keys(game.removed).forEach(function(id){ var r = g.res[id]; if (r && !r.blocked){ r.hp = r.type === 'deadtree' ? 3 : 5; r.twigs = undefined; r.chips = undefined; delete r.fallT; LZ.world.setResAlive(r, true); } });
    game.removed = {}; game.rstate = {};
    (g.crates || []).forEach(function(c){ c.looted = false; if (c.mesh){ c.mesh.scale.set(1, 1, 1); c.mesh.updateMatrix(); } });
    game.looted = {}; game.salvaged = {}; game.discovered = {};
    if (LZ.Explore) LZ.Explore.reset();
    LZ.Build.load([]); if (LZ.Animals.clear) LZ.Animals.clear(); if (LZ.Animals.initBirds) LZ.Animals.initBirds();
  }
  function rebuildWorld(seed, ver){
    SEED = seed || (Math.floor(Math.random() * 1e9) + 1);
    var sc = scene;
    while (sc.children.length) sc.remove(sc.children[0]);
    if (LZ.Col){ LZ.Col.grid = {}; LZ.Col.list = []; }
    if (LZ.world){ LZ.world.tchunks = []; LZ.world.vchunks = []; LZ.world.statics = []; }
    game.gen = new LZ.WorldGen(SEED, ver || LZ.WORLD_VERSION);
    LZ.world.build(game.gen, scene);
    if (FX.pts) scene.add(FX.pts); // particles survive the scene rebuild
    // the map image is built from the world that was just generated (new seed or the saved seed)
    if (LZ.ui && LZ.ui.drawMapBase) LZ.ui.drawMapBase();
    if (LZ.Animals.clear) LZ.Animals.clear();
    if (LZ.Animals.initBirds) LZ.Animals.initBirds();
    return game.gen;
  }
  function newGame(){
    var g = rebuildWorld(); // новый seed → новый остров
    resetWorldState();
    var p = game.player;
    game.T = 8; game.sel = 0; game.inv = new LZ.Inv(30); game.stats = { crafted: 0, kills: 0 };
    p.stats = { hp: 100, food: 85, water: 80, energy: 100, stam: 100, temp: 36.6 }; p.dead = false; p.crouch = false; LZ.input.crouch = false;
    game.spawn = { x: g.spawn.x, z: g.spawn.z, bed: false };
    p.spawnAt(g.spawn.x, g.spawn.z, 0);
    game.inv.add('berries', 3);
    startGame(null);
    LZ.ui.notify(null, 'Вы проснулись на берегу неизвестного острова...', 'info');
    setTimeout(function(){ LZ.ui.notify(null, 'Соберите ветки, камень и волокно и создайте каменный топор (' + (LZ.input.touch ? '🎒' : 'TAB') + ' → Крафт)', 'info'); }, 2500);
    save(false);
  }
  function startGame(data){
    if (data){ resetWorldState(); applySave(data); }
    LZ.ui.show('menu', false); LZ.ui.show('hud', true); LZ.ui.show('deathPanel', false);
    game.state = 'play'; document.body.classList.add('playing');
    tryLockLandscape(); updateRotateGate();
    LZ.ui.refreshInv(); LZ.ui.hud(0, true);
    LZ.input.lock();
    if (LZ.input.touch) tryFullscreen();
  }
  function tryFullscreen(){ var d = document.documentElement, f = d.requestFullscreen || d.webkitRequestFullscreen; if (f && !document.fullscreenElement){ try { var p = f.call(d); if (p && p.catch) p.catch(function(){}); } catch (e){} } }
  function readSave(){ try { var d = JSON.parse(localStorage.getItem(SAVE_KEY)); return d && d.v === 1 || d.v === 2 ? d : null; } catch (e){ return null; } }
  function save(notify){
    if (game.state !== 'play' && game.state !== 'pause' && !(game.mp && game.state === 'dead')) return;
    // a multiplayer world is saved to the cloud only (shared world + personal state, with revisions)
    if (game.mp){ if (LZ.Net) LZ.Net.saveAll(!!notify); game.dirty = false; game.saveT = 0; return; }
    var p = game.player;
    var d = { v: 2, wv: game.gen.v, av: game.gen.avoid || [], seed: SEED, T: game.T, sel: game.sel, p: { x: +p.pos.x.toFixed(2), y: +p.pos.y.toFixed(2), z: +p.pos.z.toFixed(2), yaw: p.yaw, pitch: p.pitch, crouch: p.crouch },
      stats: p.stats, inv: game.inv.slots, structs: LZ.Build.serialize(), removed: game.removed, rstate: game.rstate, looted: game.looted, salvaged: game.salvaged, discovered: game.discovered, spawn: game.spawn, gs: game.stats, ex: LZ.Explore ? LZ.Explore.serialize() : undefined, time: Date.now() };
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(d)); if (notify) LZ.ui.notify(null, 'Игра сохранена', 'info'); }
    catch (e){ LZ.ui.notify(null, 'Не удалось сохранить: ' + e.message, 'warn'); }
    game.dirty = false; game.saveT = 0;
  }
  game.save = save;
  function applySave(d){
    // saves without "wv" were made on the Alpha 3.0 island: it is rebuilt exactly as it was, so every harvested tree,
    // looted crate and built structure stays where the player left it
    var wv = d.wv || 1;
    // places added in 3.1 keep clear of what the player built before the update (fixed once, then stored in the save)
    var av = d.av || (wv === 1 ? (d.structs || []).map(function(s){ return [Math.round(s.x * 10) / 10, Math.round(s.z * 10) / 10]; }) : []);
    LZ.genAvoid = av;
    if ((d.seed || BOOT_SEED) !== SEED || game.gen.v !== wv || JSON.stringify(game.gen.avoid || []) !== JSON.stringify(av)){ rebuildWorld(d.seed || BOOT_SEED, wv); } // saves without a seed were made on the default island
    LZ.genAvoid = null;
    var g = game.gen, p = game.player;
    game.T = d.T || 8; game.sel = d.sel || 0; game.inv = new LZ.Inv(30); game.inv.load(d.inv);
    p.stats = d.stats || p.stats; p.dead = false;
    game.removed = {};
    Object.keys(d.removed || {}).forEach(function(id){ var r = g.res[id]; if (r && !r.blocked){ game.removed[id] = d.removed[id]; LZ.world.setResAlive(r, false); } });
    game.rstate = d.rstate || {};
    game.looted = d.looted || {}; Object.keys(game.looted).forEach(function(id){ var c = g.crates[id]; if (c) LZ.world.setCrateLooted(c); });
    game.salvaged = d.salvaged || {}; game.discovered = d.discovered || {}; game.spawn = d.spawn || { x: g.spawn.x, z: g.spawn.z, bed: false };
    game.stats = d.gs || { crafted: 0, kills: 0 };
    LZ.Build.load(d.structs);
    if (LZ.Explore) LZ.Explore.load(d.ex);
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
  // one-shot warnings when a stat crosses a threshold
  var warned = {};
  function survivalWarnings(){
    var s = game.player.stats;
    function w(key, cond, txt){ if (cond && !warned[key]){ warned[key] = 1; LZ.ui.notify(null, txt, 'warn'); } else if (!cond) warned[key] = 0; }
    w('food', s.food < 20, 'Вы голодны — съешьте что-нибудь (ягоды, грибы, мясо)');
    w('food0', s.food <= 0, 'Истощение от голода — здоровье падает!');
    w('water', s.water < 20, 'Вас мучает жажда — найдите пресную воду');
    w('water0', s.water <= 0, 'Обезвоживание — здоровье падает!');
    w('cold', s.temp < 35.6, 'Вам холодно — разведите костёр или укройтесь');
    w('hot', s.temp > 38.2, 'Вы перегреваетесь');
    w('energy', s.energy < 15, 'Вы очень устали — поспите в палатке или укрытии');
  }
  var _tl = {};
  function touchLabels(){
    var it = game.inv.slots[game.sel], def = it ? LZ.ITEMS[it.id] : null, a = '⚔';
    if (LZ.Build.placing) a = '✔'; else if (def && def.use) a = '🍴'; else if (def && def.build) a = '⬇'; else if (def && def.tool && def.tool.kind === 'axe') a = '⚒';
    if (_tl.a !== a){ _tl.a = a; document.getElementById('tAtk').textContent = a; }
    var on = !!target; if (_tl.u !== on){ _tl.u = on; document.getElementById('tUse').classList.toggle('dim', !on); }
  }
  game.die = function(why){
    var p = game.player; if (p.dead) return; p.dead = true;
    game.state = 'dead'; LZ.input.unlock(); LZ.ui.closeAll(true); LZ.Build.cancel();
    $('deathWhy').textContent = 'Причина: ' + (why || 'неизвестно') + ' · Прожито дней: ' + game.day();
    LZ.ui.show('deathPanel', true);
    if (game.mp) save(false);
  };
  function respawn(){
    var p = game.player, s = game.spawn;
    // lose half of each resource stack
    game.inv.slots.forEach(function(it, i){ if (it && LZ.ITEMS[it.id].cat === 'res'){ it.n = Math.floor(it.n / 2); if (it.n <= 0) game.inv.slots[i] = null; } });
    p.stats = { hp: 60, food: 50, water: 50, energy: 70, stam: 100, temp: 36.6 }; p.dead = false;
    p.spawnAt(s.x + 1.5, s.z + 1.5, p.yaw);
    LZ.Animals.list.forEach(function(a){ if (a.type === 'wolf') a.state = 'wander'; });
    LZ.ui.show('deathPanel', false); game.state = 'play'; LZ.input.lock(); LZ.ui.refreshInv();
    LZ.ui.notify(null, 'Вы потеряли половину ресурсов', 'warn'); save(false);
  }

  // ---------- view model (held item) with procedural animation ----------
  var vm = { group: null, items: {}, cur: null, want: 'hand', swingT: -1, swingDur: 0.5, swingKind: 'fist', consumeT: -1, switchT: 1, lagX: 0, lagY: 0, vy: 0, vyv: 0, sprint: 0, pick: 0 };
  function buildViewModels(){
    var G = LZ.geo, P = G.part;
    vm.mat = new T.MeshBasicMaterial({ vertexColors: true, fog: false, map: LZ.tex.grain });
    vm.group = new T.Group(); vmScene.add(vm.group);
    var mk = function(geo){ var m = new T.Mesh(geo, vm.mat); m.visible = false; vm.group.add(m); return m; };
    // forearm: jacket sleeve + cuff + hand with thumb
    var arm = G.merge([G.box(0.085, 0.085, 0.34, 0x4b4a3c, [0, -0.03, 0.22]), G.box(0.09, 0.09, 0.05, 0x3a392e, [0, -0.03, 0.05]),
      G.box(0.075, 0.06, 0.09, 0xc69a7c, [0, -0.01, -0.01]), G.box(0.03, 0.03, 0.05, 0xc69a7c, [-0.045, 0.0, -0.02], [0, 0.4, 0])]);
    vm.arm = arm;
    vm.items.hand = mk(G.merge([arm, G.box(0.07, 0.05, 0.06, 0xc69a7c, [0, 0.0, -0.07])]));
    vm.items.axe_stone = mk(G.merge([arm, P(new T.CylinderGeometry(0.016, 0.02, 0.55, 6), 0x7a5634, [0, 0.17, -0.03]), G.box(0.045, 0.11, 0.15, 0x8c8a82, [0, 0.39, -0.1]), G.box(0.05, 0.04, 0.05, 0x8a7a50, [0, 0.36, -0.03])]));
    vm.items.axe_metal = mk(G.merge([arm, P(new T.CylinderGeometry(0.016, 0.02, 0.55, 6), 0x5a3e26, [0, 0.17, -0.03]), G.box(0.028, 0.14, 0.19, 0xaab2b8, [0, 0.39, -0.12]), G.box(0.04, 0.04, 0.05, 0x4a4a48, [0, 0.36, -0.03])]));
    vm.items.spear = mk(G.merge([arm, P(new T.CylinderGeometry(0.014, 0.017, 1.4, 6), 0x7a5634, [0, 0, -0.33], [Math.PI / 2, 0, 0]), P(new T.ConeGeometry(0.032, 0.14, 4), 0x8c8a82, [0, 0, -1.09], [-Math.PI / 2, 0, 0])]));
    vm.items.spear_metal = mk(G.merge([arm, P(new T.CylinderGeometry(0.014, 0.017, 1.4, 6), 0x5a3e26, [0, 0, -0.33], [Math.PI / 2, 0, 0]), P(new T.ConeGeometry(0.038, 0.2, 4), 0xbcc4ca, [0, 0, -1.12], [-Math.PI / 2, 0, 0])]));
    vm.items.torch = mk(G.merge([arm, P(new T.CylinderGeometry(0.02, 0.025, 0.45, 6), 0x6a4626, [0, 0.16, -0.03]), P(new T.ConeGeometry(0.05, 0.16, 6), 0xf09030, [0, 0.45, -0.03]), P(new T.ConeGeometry(0.028, 0.1, 6), 0xffe0a0, [0, 0.47, -0.03])], 1));
    vm.left = new T.Mesh(G.merge([G.box(0.085, 0.085, 0.34, 0x4b4a3c, [0, -0.03, 0.22]), G.box(0.075, 0.06, 0.09, 0xc69a7c, [0, -0.01, -0.01]), G.box(0.07, 0.05, 0.06, 0xc69a7c, [0, 0.0, -0.07])]), vm.mat);
    vm.left.visible = false; vmScene.add(vm.left);
    vm.group.scale.setScalar(0.72); vm.left.scale.setScalar(0.72);
  }
  function makeHeld(id){
    var G = LZ.geo, def = LZ.ITEMS[id], c = 0xb0a080;
    if (def && def.ic && def.ic[0]){ var o = def.ic[0]; c = o[o[0] === 'l' ? 5 : (o[0] === 'p' ? 2 : (o[0] === 'c' ? 4 : 5))]; }
    var shape = /water/.test(id) ? G.part(new T.CylinderGeometry(0.03, 0.035, 0.11, 6), c, [0, 0.05, -0.07]) : G.box(0.07, 0.06, 0.07, c, [0, 0.03, -0.08]);
    var m = new T.Mesh(G.merge([vm.arm, shape]), vm.mat); m.visible = false; vm.group.add(m); return m;
  }
  function ease(t){ return t * t * (3 - 2 * t); }
  function easeIn(t){ return t * t; }
  function easeOut(t){ return 1 - (1 - t) * (1 - t); }
  vm.startSwing = function(kind, dur){ vm.swingT = 0; vm.swingDur = dur; vm.swingKind = kind; };
  vm.onLook = function(dx, dy){ vm.lagX = U.clamp(vm.lagX + dx * 0.00035, -0.06, 0.06); vm.lagY = U.clamp(vm.lagY + dy * 0.00035, -0.05, 0.05); };
  function updateViewModel(dt, time){
    var it = game.inv.slots[game.sel], key = 'hand';
    if (it){ key = vm.items[it.id] ? it.id : 'it_' + it.id; if (!vm.items[key]) vm.items[key] = makeHeld(it.id); }
    if (key !== vm.want){ vm.want = key; vm.switchT = 0; }
    // item switch: lower old item, swap at the bottom, raise new one
    if (vm.switchT < 1){ vm.switchT = Math.min(1, vm.switchT + dt / 0.32); if (vm.switchT >= 0.5 && vm.cur !== vm.want){ for (var k in vm.items) vm.items[k].visible = k === vm.want; vm.cur = vm.want; } }
    else if (vm.cur !== vm.want){ for (var k2 in vm.items) vm.items[k2].visible = k2 === vm.want; vm.cur = vm.want; }
    var sw = 1 - Math.abs(vm.switchT * 2 - 1); // 0 -> 1 -> 0
    var p = game.player;
    var px = 0.28, py = -0.31, pz = -0.46, rx = 0, ry = 0.08, rz = 0;
    // idle breathing and walking bob
    py += Math.sin(time * 1.7) * 0.004;
    px += Math.sin(p.bob) * 0.014 * p.bobAmt; py += -Math.abs(Math.cos(p.bob)) * 0.014 * p.bobAmt;
    rz += Math.sin(p.bob) * 0.03 * p.bobAmt;
    // sprint pose
    vm.sprint += ((p.running ? 1 : 0) - vm.sprint) * Math.min(1, dt * 6);
    px -= vm.sprint * 0.04; py -= vm.sprint * 0.04; rz += vm.sprint * 0.35; rx -= vm.sprint * 0.2;
    // jump / landing spring
    var target = U.clamp(-p.vel.y * 0.006, -0.05, 0.05) - p.land * 0.35;
    vm.vyv += ((target - vm.vy) * 120 - vm.vyv * 14) * dt; vm.vy += vm.vyv * dt; py += vm.vy;
    // look lag
    vm.lagX *= Math.pow(0.0005, dt); vm.lagY *= Math.pow(0.0005, dt);
    px -= vm.lagX; py += vm.lagY; ry -= vm.lagX * 2;
    // swing
    if (vm.swingT >= 0){
      vm.swingT += dt; var t = vm.swingT / vm.swingDur;
      if (t >= 1) vm.swingT = -1;
      else if (vm.swingKind === 'spear'){
        if (t < 0.35){ var a1 = ease(t / 0.35); pz += 0.1 * a1; py += 0.02 * a1; rx += 0.08 * a1; }
        else if (t < 0.5){ var a2 = easeIn((t - 0.35) / 0.15); pz += 0.1 - 0.5 * a2; py += 0.02 - 0.03 * a2; rx += 0.08 - 0.1 * a2; }
        else { var a3 = easeOut((t - 0.5) / 0.5); pz += -0.4 * (1 - a3); py += -0.01 * (1 - a3); }
      } else {
        var big = vm.swingKind === 'axe' ? 1 : 0.7;
        if (t < 0.32){ var b1 = ease(t / 0.32); rx += 0.6 * b1 * big; py += 0.07 * b1; pz += 0.05 * b1; rz -= 0.2 * b1; px += 0.02 * b1; }
        else if (t < 0.48){ var b2 = easeIn((t - 0.32) / 0.16); rx += (0.6 - 1.95 * b2) * big; py += 0.07 - 0.2 * b2; pz += 0.05 - 0.16 * b2; rz += -0.2 + 0.45 * b2; px += 0.02 - 0.08 * b2; }
        else { var b3 = easeOut((t - 0.48) / 0.52), k3 = 1 - b3; rx += -1.35 * big * k3; py += -0.13 * k3; pz += -0.11 * k3; rz += 0.25 * k3; px += -0.06 * k3; }
      }
    }
    // gathering: reach out with both hands
    var gth = gathering ? Math.abs(Math.sin(gathering.t * 7)) : 0;
    vm.pick += ((gathering ? 1 : 0) - vm.pick) * Math.min(1, dt * 10);
    py -= vm.pick * (0.06 + gth * 0.05); pz -= vm.pick * (0.06 + gth * 0.06); rx -= vm.pick * (0.35 + gth * 0.4);
    // consuming: bring the item to the mouth
    if (vm.consumeT >= 0){ vm.consumeT += dt; var c = vm.consumeT / 0.7; if (c >= 1) vm.consumeT = -1; else { var e = Math.sin(c * Math.PI); px -= 0.2 * e; py += 0.13 * e; pz += 0.12 * e; rx += 0.6 * e; ry += 0.5 * e; } }
    py -= sw * 0.35 + (LZ.Build.placing ? 0.12 : 0);
    vm.group.position.set(px, py, pz); vm.group.rotation.set(rx, ry, rz);
    // left hand during gathering
    vm.left.visible = vm.pick > 0.05;
    if (vm.left.visible){ var lg = Math.abs(Math.sin(gathering ? gathering.t * 7 + 1.5 : 0)); vm.left.position.set(-0.24 + bxp(p), -0.3 - (1 - vm.pick) * 0.3 - lg * 0.05, -0.48 - lg * 0.06); vm.left.rotation.set(-0.4 - lg * 0.4, -0.15, -0.1); }
    var L = LZ.U, l = 0.3 + L.uAmb.value.r * 0.85 + L.uSunCol.value.r * 0.35 + L.uFireCol.value.r * 0.5;
    vm.mat.color.setRGB(Math.min(1.05, l), Math.min(1.05, l * 0.98), Math.min(1.05, l * 0.94));
  }
  function bxp(p){ return Math.sin(p.bob) * 0.01 * p.bobAmt; }

  // ---------- small particle system (chips, sparks, leaves) ----------
  var FX = { n: 96, i: 0 };
  function initFx(){
    var g = new T.BufferGeometry(); FX.pos = new Float32Array(FX.n * 3); FX.col = new Float32Array(FX.n * 3);
    for (var i = 0; i < FX.n; i++) FX.pos[i * 3 + 1] = -9999;
    g.setAttribute('position', new T.BufferAttribute(FX.pos, 3)); g.setAttribute('color', new T.BufferAttribute(FX.col, 3));
    FX.pts = new T.Points(g, new T.PointsMaterial({ size: 0.09, vertexColors: true, sizeAttenuation: true }));
    FX.pts.frustumCulled = false; scene.add(FX.pts);
    FX.p = []; for (i = 0; i < FX.n; i++) FX.p.push({ life: 0, vx: 0, vy: 0, vz: 0, g: 9 });
  }
  game.burst = function(x, y, z, hex, count, spread, up, grav){
    var c = new T.Color(hex);
    for (var k = 0; k < count; k++){
      var i = FX.i = (FX.i + 1) % FX.n, q = FX.p[i];
      q.life = 0.6 + Math.random() * 0.6; q.vx = (Math.random() - 0.5) * spread; q.vz = (Math.random() - 0.5) * spread; q.vy = up * (0.5 + Math.random()); q.g = grav === undefined ? 9 : grav;
      FX.pos[i * 3] = x; FX.pos[i * 3 + 1] = y; FX.pos[i * 3 + 2] = z;
      var j = 0.8 + Math.random() * 0.3; FX.col[i * 3] = c.r * j; FX.col[i * 3 + 1] = c.g * j; FX.col[i * 3 + 2] = c.b * j;
    }
    FX.pts.geometry.attributes.color.needsUpdate = true; FX.active = 2;
  };
  function updateFx(dt){
    if (!FX.active) return;
    var any = false;
    for (var i = 0; i < FX.n; i++){
      var q = FX.p[i]; if (q.life <= 0) continue;
      q.life -= dt; any = true;
      if (q.life <= 0){ FX.pos[i * 3 + 1] = -9999; continue; }
      q.vy -= q.g * dt; FX.pos[i * 3] += q.vx * dt; FX.pos[i * 3 + 1] += q.vy * dt; FX.pos[i * 3 + 2] += q.vz * dt;
      var gy = game.gen.h(FX.pos[i * 3], FX.pos[i * 3 + 2]); if (FX.pos[i * 3 + 1] < gy){ FX.pos[i * 3 + 1] = gy; q.vx *= 0.3; q.vz *= 0.3; q.vy = 0; }
    }
    FX.pts.geometry.attributes.position.needsUpdate = true;
    if (!any) FX.active = 0;
  }

  // ---------- day / night ----------
  var C = function(h){ return new T.Color(h); };
  var SKY = { dayTop: C(0x4f76a4), dayHor: C(0xb6c4ca), nightTop: C(0x03050c), nightHor: C(0x0e1622), duskHor: C(0xd08a58), duskTop: C(0x3a4068), dawnHor: C(0xc8a08a) };
  var _inside = 0;
  var _c1 = new T.Color(), _c2 = new T.Color(), _sun = new T.Vector3(), env = { ambient: 15, fire: 0, shelter: 0, torch: false };
  function updateSky(dt){
    var hour = game.T % 24, a = (hour - 6) / 24 * Math.PI * 2, e = Math.sin(a);
    _sun.set(Math.cos(a) * 0.9, e, 0.35).normalize();
    var dayF = U.smooth(-0.12, 0.25, e), dusk = Math.max(0, 1 - Math.abs(e) / 0.32) * (e > -0.25 ? 1 : 0);
    game.dayF = dayF; game.night = dayF < 0.35;
    // weather cycle: timed in real seconds (was per rendered frame, so weather and fog flipped every few seconds)
    game.weatherT = (game.weatherT || 0) + (dt || 0);
    if (!game._wNext) game._wNext = 180 + Math.random() * 240;
    if (game.weatherT > game._wNext && !(game.mp && !game.mpHost)){ // multiplayer: the host rolls the weather for everybody
      game.weatherT = 0; game._wNext = 180 + Math.random() * 300;
      var roll = Math.random();
      game.weather = roll < 0.55 ? 'clear' : (roll < 0.75 ? 'fog' : (roll < 0.9 ? 'rain' : 'storm'));
    }

    var su = LZ.world.skyU;
    _c1.copy(SKY.nightTop).lerp(SKY.dayTop, dayF).lerp(SKY.duskTop, dusk * 0.5); su.uTop.value.copy(_c1);
    var morning = hour < 12 ? 1 : 0;
    _c2.copy(SKY.nightHor).lerp(SKY.dayHor, dayF).lerp(morning ? SKY.dawnHor : SKY.duskHor, dusk * 0.65); su.uHor.value.copy(_c2);
    su.uSun.value.copy(_sun); su.uGlow.value.setRGB(1, 0.68, 0.38).multiplyScalar(0.4 + dusk * 1.2);
    var U2 = LZ.U, br = settings.bright, p = game.player;
    // Day: warm sun and a cool sky fill. Dusk/dawn: long orange light. Night: dim blue moonlight, deeper shadows
    // (the brightness setting still lifts everything, and campfires / torches matter more after dark).
    var amb = U2.uAmb.value; amb.setRGB(0.11, 0.13, 0.2).lerp(_c1.setRGB(0.47, 0.49, 0.54), dayF).lerp(_c1.setRGB(0.5, 0.38, 0.32), dusk * 0.45).multiplyScalar(br);
    U2.uGndAmb.value.setRGB(0.05, 0.05, 0.07).lerp(_c1.setRGB(0.29, 0.26, 0.21), dayF).multiplyScalar(br);
    if (e > -0.05){ U2.uSunDir.value.copy(_sun); U2.uSunCol.value.setRGB(0.92, 0.82, 0.64).multiplyScalar(dayF).lerp(_c1.setRGB(0.8, 0.42, 0.2), dusk * 0.6); }
    else { U2.uSunDir.value.copy(_sun).multiplyScalar(-1); U2.uSunCol.value.setRGB(0.13, 0.16, 0.26).multiplyScalar(br); }
    // indoors (houses, cabins, rooms under a built ceiling): the sky light is blocked, fire and torches light the room
    _inside += ((p.inHouse || p.underRoof ? 1 : 0) - _inside) * Math.min(1, (dt || 0) * 2);
    if (_inside > 0.01){ var ik = 1 - _inside * 0.42; amb.multiplyScalar(ik); U2.uSunCol.value.multiplyScalar(1 - _inside * 0.55); }
    if (U2.uShadow) U2.uShadow.value = (0.16 + 0.42 * dayF) * (p.inCave ? 0 : 1) * (game.weather === 'fog' || game.weather === 'storm' ? 0.6 : 1);
    var fogC = U2.uFogCol.value; fogC.copy(_c2);
    var view = game.q.view, near = view * 0.22, far = view * U.lerp(0.75, 1, U.smooth(0.2, 0.5, dayF)); // no jump at dusk/dawn
    if (p.inCave){ amb.multiplyScalar(0.35); U2.uGndAmb.value.multiplyScalar(0.35); U2.uSunCol.value.multiplyScalar(0.1); fogC.setRGB(0.02, 0.02, 0.02); near = 2; far = 28; }
    if (p.swim && p.pos.y + p.eye < game.gen.water(p.pos.x, p.pos.z).level){ fogC.setRGB(0.1, 0.25, 0.3); near = 0; far = 14; }
    // weather fog blends smoothly to its target (about 10 s), instead of switching in one frame
    var WF = { clear: [1, 1, 0, 0], fog: [0.55, 0.7, 0.35, 1], rain: [0.78, 1, 0, 0], storm: [0.5, 0.6, 0.4, 2] }[game.weather || 'clear'] || [1, 1, 0, 0];
    var wf = game._wfog || (game._wfog = { far: WF[0], near: WF[1], fogK: WF[2], stormK: WF[3] === 2 ? WF[2] : 0, fogColK: WF[3] === 1 ? WF[2] : 0 }), wk = Math.min(1, (dt || 0) / 10);
    wf.far += (WF[0] - wf.far) * wk; wf.near += (WF[1] - wf.near) * wk;
    wf.fogColK += ((WF[3] === 1 ? WF[2] : 0) - wf.fogColK) * wk; wf.stormK += ((WF[3] === 2 ? WF[2] : 0) - wf.stormK) * wk;
    if (!p.inCave && !(p.swim && p.pos.y + p.eye < game.gen.water(p.pos.x, p.pos.z).level)){
      far *= wf.far; near *= wf.near;
      if (wf.fogColK > 0.001) fogC.lerp(_c1.setRGB(0.55, 0.58, 0.6), wf.fogColK);
      if (wf.stormK > 0.001) fogC.lerp(_c1.setRGB(0.25, 0.28, 0.32), wf.stormK);
    }
    U2.uFogNear.value = near; U2.uFogFar.value = Math.max(far, near + 1);
    // ground mist (high fog quality): thick at dawn, light at night, pools in valleys, near lakes and the coast
    var mist = hour >= 4 && hour < 9 ? Math.sin((hour - 4) / 5 * Math.PI) * 0.6 : (game.night ? 0.22 : 0.05);
    if (game.weather === 'fog' || game.weather === 'rain') mist += 0.15;
    U2.uMist.value = settings.fog === 2 && !p.inCave ? mist : 0; U2.uMistY.value = 5;
    renderer.setClearColor(fogC);
    // sun & moon sprites
    var W = LZ.world, cp = cam.position;
    W.sun.position.copy(cp).addScaledVector(_sun, 80); W.sun.lookAt(cp); W.sun.visible = e > -0.1;
    W.sunGlow.position.copy(cp).addScaledVector(_sun, 82); W.sunGlow.lookAt(cp); W.sunGlow.visible = W.sun.visible; W.sunGlow.material.opacity = 0.12 + dusk * 0.2;
    W.moon.position.copy(cp).addScaledVector(_sun, -80); W.moon.lookAt(cp); W.moon.visible = e < 0.1;
    W.stars.material.opacity = Math.max(0, 1 - dayF * 2.5) * (p.inCave ? 0 : 1) * (0.85 + Math.sin(time * 2.3) * 0.08 + Math.sin(time * 5.1) * 0.05) * (game.weather === 'clear' ? 1 : 0.35);
    W.sky.visible = !p.inCave;
    // ambient temperature for survival
    env.ambient = U.lerp(6, 21, dayF) - Math.max(0, p.pos.y - 25) * 0.13;
    if (p.inCave) env.ambient = 13; if (p.inHouse) env.ambient += 6;
  }

  // ---------- fire light ----------
  var _lights = [];
  function updateLights(time){
    var p = game.player, U2 = LZ.U, it = game.inv.slots[game.sel];
    var torch = it && it.id === 'torch' && it.d > 0;
    var fire = LZ.Build.nearest(p.pos.x, p.pos.z, 'campfire', 45, true);
    var fl = 0.85 + Math.sin(time * 13) * 0.08 + Math.sin(time * 29) * 0.05;
    var k = (1 - game.dayF * 0.75);
    // light sources: the held torch, burning campfires and placed torches; the lighting quality sets how many are used at once
    _lights.length = 0;
    if (torch) _lights.push({ x: cam.position.x, y: cam.position.y + 0.2, z: cam.position.z, r: 13, c: [1.0, 0.6, 0.25], i: 1.1, d: 0, ph: 0 });
    LZ.Build.list.forEach(function(s, si){
      if (!(s.fuel > 0) || (s.type !== 'campfire' && s.type !== 'torch_ground' && s.type !== 'torch_wall')) return;
      var dd = Math.hypot(s.x - p.pos.x, s.z - p.pos.z); if (dd > 45) return;
      if (s.type === 'campfire') _lights.push({ x: s.x, y: s.y + 0.9, z: s.z, r: 18, c: [1.0, 0.55, 0.2], i: 1.3, d: dd, ph: si });
      else { var fy = s.flame ? s.flame.position.y : s.y + 1.4, fx = s.flame ? s.flame.position.x : s.x, fz = s.flame ? s.flame.position.z : s.z; _lights.push({ x: fx, y: fy, z: fz, r: 10, c: [1.0, 0.58, 0.24], i: 0.95, d: dd + 0.5, ph: si }); }
    });
    _lights.sort(function(a, b){ return a.d - b.d; });
    var nL = LIGHTS_N[settings.light] || 1;
    for (var li = 0; li < 4; li++){
      var L = _lights[li], P3 = U2.uLP.value[li], C3 = U2.uLC.value[li];
      if (L && li < nL){ var f2 = li === 0 ? fl : 0.85 + Math.sin(time * 11 + L.ph * 1.7) * 0.08 + Math.sin(time * 23 + L.ph) * 0.05; P3.set(L.x, L.y, L.z); C3.set(L.c[0], L.c[1], L.c[2]).multiplyScalar(L.i * f2 * k); U2.uLR.value[li] = L.r; }
      else { P3.set(0, -999, 0); C3.set(0, 0, 0); }
    }
    if (_lights[0]){ U2.uFirePos.value.set(_lights[0].x, _lights[0].y, _lights[0].z); U2.uFireCol.value.setRGB(U2.uLC.value[0].x, U2.uLC.value[0].y, U2.uLC.value[0].z); U2.uFireR.value = _lights[0].r; }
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
    pine: { y: 1.5, n: 'Сосна' }, oak: { y: 1.5, n: 'Дуб' }, deadtree: { y: 1.5, n: 'Сухое дерево' }, bush: { y: 0.5, n: 'Куст' }, berry: { y: 0.6, n: 'Ягодный куст' },
    rock: { y: 0.15, n: 'Камень' }, boulder: { y: 0.8, n: 'Валун' }, mushroom: { y: 0.2, n: 'Гриб' }, fiber: { y: 0.4, n: 'Волокнистая трава' }, sticks: { y: 0.1, n: 'Ветки' }, scrap: { y: 0.15, n: 'Металлолом' },
    birch: { y: 1.5, n: 'Берёза' }, spruce: { y: 1.5, n: 'Ель' }, driftwood: { y: 0.2, n: 'Плавник (выброшенное море дерево)' }
  };
  var CRATE_LABEL = { stash: 'Тайник', backpack: 'Брошенный рюкзак', campsite: 'Рюкзак туриста', creature: 'Разорванный рюкзак', note: 'Записка', cabin: 'Сундук', tourist: 'Сундук', hunter: 'Ящик охотника', research: 'Лабораторный кейс', warehouse: 'Складской ящик' };
  var TRACK_LABEL = { deer: 'Следы оленя', wolf: 'Волчьи следы', creature: 'Огромные трёхпалые следы' };
  function tool(){ var it = game.inv.slots[game.sel]; return it && LZ.ITEMS[it.id].tool ? { it: it, t: LZ.ITEMS[it.id].tool } : null; }
  function findTarget(){
    var p = game.player, eye = cam.position; cam.getWorldDirection(_dir);
    var best = null, bs = 0;
    var dh = Math.hypot(_dir.x, _dir.z) || 0.001;
    function consider(kind, ref, x, y, z, reach, label, y0, y1){
      var hd = Math.hypot(x - eye.x, z - eye.z); if (hd > reach) return;
      // tall objects (trunks, boulders, cars): aim at the height where the view ray passes
      if (y1 !== undefined) y = U.clamp(eye.y + _dir.y / dh * hd, y0, y1);
      var dx = x - eye.x, dy = y - eye.y, dz = z - eye.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      var dot = (dx * _dir.x + dy * _dir.y + dz * _dir.z) / (d || 1);
      var need = hd < 0.9 ? 0.25 : (hd < 1.4 ? 0.55 : 0.88);
      if (dot < need) return;
      var sc = dot - d * 0.02;
      if (sc > bs){ bs = sc; best = { kind: kind, ref: ref, label: label, d: d }; }
    }
    LZ.world.resNear(p.pos.x, p.pos.z, 4, near);
    for (var i = 0; i < near.length; i++){
      var r = near[i], info = RES_INFO[r.type]; if (!r.alive || r.fallT !== undefined) continue;
      var tall = LZ.isTree(r.type);
      if (tall) consider('res', r, r.x, 0, r.z, 2.7, info.n, r.y + 0.1, r.y + 4.5 * r.s * (r.sy || 1));
      else if (r.type === 'boulder') consider('res', r, r.x, 0, r.z, 2.4 + r.s, info.n, r.y, r.y + 1.3 * r.s * (r.sy || 1));
      else consider('res', r, r.x, r.y + Math.min(info.y * r.s, eye.y - r.y), r.z, 2.6, info.n);
    }
    var g = game.gen;
    g.crates.forEach(function(c){ if (!c.looted && Math.abs(c.x - p.pos.x) < 4 && Math.abs(c.z - p.pos.z) < 4) consider('crate', c, c.x, c.y + (c.kind === 'note' ? 0.05 : (c.kind === 'backpack' || c.kind === 'campsite' || c.kind === 'creature' ? 0.3 : 0.5)), c.z, 2.4, CRATE_LABEL[c.kind] || 'Ящик'); });
    (g.tracks || []).forEach(function(tr, ti){
      if (tr.cx === undefined || Math.abs(tr.cx - p.pos.x) > 40 || Math.abs(tr.cz - p.pos.z) > 40) return;
      for (var k = 0; k < tr.pts.length; k += 2){ var pt = tr.pts[k]; if (Math.abs(pt[0] - p.pos.x) < 3 && Math.abs(pt[1] - p.pos.z) < 3) consider('track', tr, pt[0], g.h(pt[0], pt[1]) + 0.05, pt[1], 3.0, TRACK_LABEL[tr.type]); }
    });
    if (LZ.Explore) LZ.Explore.targets(p.pos, consider);
    g.cars.forEach(function(c){ if (!game.salvaged[c.id] && Math.abs(c.x - p.pos.x) < 6 && Math.abs(c.z - p.pos.z) < 6) consider('car', c, c.x, 0, c.z, 3.6, 'Разбитый автомобиль', c.y + 0.3, c.y + 1.6); });
    LZ.Build.list.forEach(function(s){
      if (Math.abs(s.x - p.pos.x) > 5 || Math.abs(s.z - p.pos.z) > 5) return;
      if (s.type === 'wall' || s.type === 'window' || s.type === 'doorframe'){
        // walls are 3 m long: aim at the nearest point of the wall, not only at its centre
        var wc = Math.cos(s.rot), ws = Math.sin(s.rot), wt = U.clamp((eye.x - s.x) * wc - (eye.z - s.z) * ws, -1.4, 1.4);
        if (s.type === 'doorframe' && Math.abs(wt) < LZ.Build.DOOR_W / 2 + 0.15) wt = (wt < 0 ? -1 : 1) * (LZ.Build.DOOR_W / 2 + 0.15);
        consider('struct', s, s.x + wt * wc, 0, s.z - wt * ws, 3.2, LZ.Build.DEFS[s.type].n, s.y + 0.3, s.y + 2.5);
      } else if (s.type === 'door'){
        var dc = Math.cos(s.rot + (s.ang || 0)), dsn = Math.sin(s.rot + (s.ang || 0)), hg = LZ.Build.hinge(s), dm = LZ.Build.DOOR_W / 2;
        consider('struct', s, hg[0] + dm * dc, 0, hg[1] - dm * dsn, 3.2, LZ.Build.DEFS[s.type].n, s.y + 0.4, s.y + 2.0);
      } else consider('struct', s, s.x, s.y + (s.type === 'ceiling' && !s.legacy ? 0.02 : 0.5), s.z, 3.2, LZ.Build.DEFS[s.type].n);
    });
    LZ.Animals.list.forEach(function(a){ if (a.dead && Math.abs(a.x - p.pos.x) < 4 && Math.abs(a.z - p.pos.z) < 4) consider('carcass', a, a.x, a.y + 0.3, a.z, 2.6, 'Туша: ' + a.def.name); });
    if (!best){
      // water: march along view ray
      for (var t = 0.5; t < 4.5; t += 0.25){
        var x = eye.x + _dir.x * t, y = eye.y + _dir.y * t, z = eye.z + _dir.z * t, w = g.water(x, z);
        if (w.level > -900 && y <= w.level + 0.05 && w.level > g.h(x, z)){ best = { kind: 'water', fresh: w.fresh, label: w.fresh ? 'Прісна вода' : 'Морская вода' }; break; }
        if (y < g.h(x, z)) break;
      }
      if (!best && p.swim) best = { kind: 'water', fresh: g.water(p.pos.x, p.pos.z).fresh, label: 'Вода' };
    }
    return best;
  }
  function bar(v, max){ var s = '<span class="pbar">'; for (var i = 0; i < max; i++) s += i < v ? '▰' : '▱'; return s + '</span>'; }
  function promptFor(tg){
    if (!tg) return '';
    var E = LZ.input.touch ? '✋' : '[E]', A = LZ.input.touch ? '⚔' : '[ЛКМ]', tl = tool();
    var axe = tl && tl.t.kind === 'axe';
    switch (tg.kind){
      case 'res':
        var r = tg.ref;
        if (LZ.isTree(r.type)){
          var s = game.rstate[r.id], max = RES[r.type].hp, hp = s ? s.hp : max, tw = s ? s.tw : RES[r.type].tw;
          return tg.label + ' ' + bar(hp, max) + '<br>' + (axe ? A + ' Рубить' : '<span class="muted">рубить можно только топором</span>') + (tw > 0 ? ' · ' + E + ' Обломать ветки (' + tw + ')' : '');
        }
        if (r.type === 'boulder'){
          var sb = game.rstate[r.id], ch = sb ? sb.ch : RES.boulder.ch;
          if (ch <= 0) return tg.label + '<br><span class="muted">исчерпано</span>';
          return tg.label + ' ' + bar(ch, RES.boulder.ch) + '<br>' + (axe ? A + ' Отколоть камень' : '<span class="muted">нужен топор, чтобы отколоть камень</span>');
        }
        if (r.type === 'berry') return tg.label + '<br>' + E + ' Собрать ягоды';
        return tg.label + '<br>' + E + ' Собрать';
      case 'crate': return tg.label + '<br>' + E + (tg.ref.kind === 'note' ? ' Прочитать' : ' Обыскать');
      case 'track': return tg.label + '<br>' + E + ' Изучить следы';
      case 'find': return tg.label + '<br>' + E + ' ' + (tg.ref.verb || 'Обыскать');
      case 'car': return tg.label + '<br>' + E + ' Разобрать на металл';
      case 'struct': return tg.label + '<br>' + E + ' Взаимодействовать';
      case 'carcass': return tg.label + '<br>' + E + ' Освежевать';
      case 'water': return tg.label + '<br>' + E + (game.inv.count('flask') && tg.fresh ? ' Набрать во флягу' : ' Пить');
    }
    return '';
  }

  // ---------- resources: finite stock per object ----------
  var gathering = null, target = null;
  function rnd(a, b){ return a + Math.floor(Math.random() * (b - a + 1)); }
  function give(id, n){
    if (n <= 0) return;
    var left = game.inv.add(id, n);
    if (n - left > 0){ LZ.ui.notify(id, '+' + (n - left) + ' ' + LZ.ITEMS[id].n); LZ.ui.flyIcon(id); }
    if (left > 0) LZ.ui.notify(null, 'Инвентарь полон!', 'warn');
    LZ.ui.refreshInv(); game.dirty = true;
  }
  // hp: axe strikes to fell, tw: armfuls of twigs by hand, ch: stone chips (boulder), regrow: game hours
  var RES = {
    pine: { hp: 6, tw: 2, regrow: 120, n: 'Сосна' }, oak: { hp: 8, tw: 2, regrow: 120, n: 'Дуб' }, deadtree: { hp: 3, tw: 2, regrow: 120, n: 'Сухое дерево' },
    birch: { hp: 6, tw: 2, regrow: 120, n: 'Берёза' }, spruce: { hp: 7, tw: 2, regrow: 120, n: 'Ель' }, driftwood: { regrow: 72 },
    boulder: { ch: 5, regrow: 96, n: 'Валун' }, rock: { regrow: 48 }, bush: { regrow: 36 }, berry: { regrow: 30 }, mushroom: { regrow: 36 }, fiber: { regrow: 30 }, sticks: { regrow: 30 }, scrap: { regrow: 168 }
  };
  LZ.RES = RES;
  function rs(r){
    var s = game.rstate[r.id];
    if (!s){ var d = RES[r.type] || {}; s = game.rstate[r.id] = { hp: d.hp || 0, tw: d.tw || 0, ch: d.ch || 0 }; }
    return s;
  }
  function removeRes(r){ game.removed[r.id] = game.T + ((RES[r.type] && RES[r.type].regrow) || 48); LZ.world.setResAlive(r, false); }
  function startGather(tg){
    var dur = 0.7;
    if (tg.kind === 'car') dur = 2.2; else if (tg.kind === 'crate') dur = tg.ref.kind === 'note' ? 0.5 : 1.1; else if (tg.kind === 'track') dur = 1.2; else if (tg.kind === 'find') dur = 1.0; else if (tg.kind === 'carcass') dur = 1.8; else if (tg.kind === 'water') dur = 0.9;
    else if (tg.kind === 'res' && (tg.ref.type === 'berry' || tg.ref.type === 'fiber' || tg.ref.type === 'bush')) dur = 0.9;
    gathering = { tg: tg, t: 0, dur: dur, fx: 0 };
  }
  // small object reaction during gathering (bush shakes, crate rattles)
  function gatherFx(dt){
    var tg = gathering.tg; gathering.fx -= dt;
    if (gathering.fx > 0) return; gathering.fx = 0.22;
    if (tg.kind === 'res'){
      var r = tg.ref, col = { bush: 0x55703f, berry: 0x55703f, fiber: 0x9a9f62, sticks: 0x6b4a2c, rock: 0x8a8780, mushroom: 0xe8dcc0, scrap: 0x7a6a5a, pine: 0x3a5a34, oak: 0x55723a, deadtree: 0x6e6052, birch: 0x7c9c4a, spruce: 0x2f4b33, driftwood: 0xa8a08e }[r.type] || 0x888888;
      var hy = LZ.isTree(r.type) && r.type !== 'deadtree' ? 2.2 : 0.4;
      game.burst(r.x, r.y + hy, r.z, col, 3, 1.2, 1.5, hy > 1 ? 3 : 9);
      if (LZ.isTree(r.type) || r.type === 'bush' || r.type === 'berry') shakeRes(r, 0.06);
      // quiet handling noise while gathering; the full sound plays once when the item is taken
      if (gathering.n = (gathering.n || 0) + 1, gathering.n % 2 === 1) LZ.audio.sfx('rustle', r.x, r.y + hy, r.z, 0.6);
    } else if (tg.kind === 'car' || tg.kind === 'crate'){ if (tg.kind === 'car' && (gathering.n = (gathering.n || 0) + 1) % 3 === 1) LZ.audio.sfx('metal', tg.ref.x, tg.ref.y + 0.8, tg.ref.z); else if (tg.kind === 'crate' && tg.ref.kind !== 'note') LZ.audio.sfx('rustle', tg.ref.x, tg.ref.y + 0.5, tg.ref.z); game.burst(tg.ref.x, tg.ref.y + 0.8, tg.ref.z, 0x8a6a4a, 2, 1.5, 2); }
    else if (tg.kind === 'carcass'){ game.burst(tg.ref.x, tg.ref.y + 0.3, tg.ref.z, 0x8a2020, 2, 1, 1.5); }
  }
  function finishGather(tg, granted){
    var p = game.player;
    // multiplayer: things that can be taken only once are confirmed by the host first (both players never get the same loot)
    if (game.mp && !granted){
      var rq = mpGatherRequest(tg);
      if (rq){
        LZ.Net.request(rq[0], rq[1], function(ok, why){
          if (!ok){ mpDenied(why); return; }
          if (rq[2]) rq[2](); else finishGather(tg, true);
        });
        return;
      }
    }
    if (tg.kind === 'res'){
      var r = tg.ref;
      switch (r.type){
        case 'berry': give('berries', rnd(3, 5)); LZ.audio.sfx('plant', r.x, r.y + 0.5, r.z); removeRes(r); break;
        case 'bush': give('leaves', rnd(2, 4)); give('stick', rnd(1, 2)); LZ.audio.sfx('plant', r.x, r.y + 0.5, r.z); removeRes(r); break;
        case 'mushroom': give('mushroom', rnd(1, 2)); LZ.audio.sfx('plant', r.x, r.y, r.z); removeRes(r); break;
        case 'fiber': give('fiber', rnd(2, 3)); LZ.audio.sfx('plant', r.x, r.y, r.z); removeRes(r); break;
        case 'sticks': give('stick', rnd(2, 4)); LZ.audio.sfx('sticks', r.x, r.y, r.z); removeRes(r); break;
        case 'driftwood': give('stick', rnd(2, 3)); give('wood', 1); LZ.audio.sfx('sticks', r.x, r.y, r.z); removeRes(r); break;
        case 'rock': give('stone', rnd(2, 3)); LZ.audio.sfx('stone', r.x, r.y, r.z); removeRes(r); break;
        case 'scrap': give('scrap', rnd(1, 3)); LZ.audio.sfx('metal', r.x, r.y, r.z); removeRes(r); break;
        case 'pine': case 'oak': case 'deadtree': case 'birch': case 'spruce':
          var s = rs(r);
          if (s.tw > 0){ s.tw--; give('stick', 1); if (r.type !== 'deadtree') give('leaves', 1); LZ.audio.sfx('pickup', r.x, r.y + 2, r.z); game.dirty = true; }
          else LZ.ui.notify(null, 'Нижние ветки уже обломаны. Чтобы получить древесину, рубите топором', 'warn');
          break;
        case 'boulder': LZ.ui.notify(null, 'Валун можна розбити лише сокирою (удар)', 'warn'); break;
      }
    } else if (tg.kind === 'crate' && tg.ref.kind === 'note'){
      readNote(tg.ref); game.looted[tg.ref.id] = 1; LZ.world.setCrateLooted(tg.ref); game.dirty = true;
    } else if (tg.kind === 'track'){
      if (LZ.Explore) LZ.Explore.examineTrack(tg.ref);
    } else if (tg.kind === 'find'){
      if (LZ.Explore) LZ.Explore.takeFind(tg.ref, give, rnd);
    } else if (tg.kind === 'crate'){
      var c = tg.ref, loot = LOOT[c.kind] || LOOT.stash;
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
      else if (tg.fresh){ var st = p.stats; st.water = Math.min(100, st.water + 15); LZ.audio.sfx('drink'); LZ.ui.notify(null, 'Вы напились сырой воды (+15)'); if (Math.random() < 0.15){ p.damage(4, 'Отравление'); LZ.ui.notify(null, 'Вода была грязной...', 'warn'); } }
      else { p.stats.water = Math.max(0, p.stats.water - 5); LZ.audio.sfx('splash'); LZ.ui.notify(null, 'Солона вода! Спрага лише посилилась', 'warn'); }
    }
  }

  var LOOT = {
    military: [['canned', 1, 2], ['bandage', 1, 2], ['scrap', 2, 4], ['water_c', 1, 2], ['medkit', 0, 1]], house: [['canned', 1, 1], ['water_c', 1, 1], ['flask', 0, 1], ['torch', 1, 1], ['stick', 2, 4]],
    cave: [['scrap', 3, 5], ['medkit', 1, 1], ['canned', 1, 2], ['axe_metal', 0, 1]], stash: [['canned', 1, 1], ['bandage', 1, 1], ['water_c', 1, 1], ['scrap', 1, 2]],
    // Alpha 3.1 places
    backpack: [['berries', 0, 3], ['water_c', 0, 1], ['bandage', 0, 1], ['fiber', 1, 3], ['torch', 0, 1]],
    campsite: [['canned', 0, 1], ['water_c', 1, 1], ['torch', 0, 1], ['stick', 1, 3], ['flask', 0, 1]],
    hunter: [['meat_c', 1, 2], ['spear', 0, 1], ['fiber', 2, 3], ['bandage', 0, 1], ['torch', 1, 1]],
    cabin: [['canned', 1, 1], ['water_c', 0, 1], ['wood', 2, 3], ['torch', 0, 1], ['bandage', 0, 1]],
    warehouse: [['scrap', 2, 5], ['canned', 0, 2], ['flask', 0, 1], ['bandage', 0, 1]],
    research: [['medkit', 1, 1], ['bandage', 1, 2], ['water_c', 1, 2], ['scrap', 1, 3], ['canned', 0, 1]],
    tourist: [['canned', 1, 2], ['water_c', 1, 1], ['flask', 0, 1], ['torch', 0, 1], ['berries', 0, 2]],
    creature: [['medkit', 0, 1], ['canned', 1, 2], ['axe_metal', 0, 1], ['spear_metal', 0, 1], ['scrap', 1, 3]]
  };
  LZ.LOOT = LOOT;
  function readNote(c){
    var n = c.note || { text: 'Бумага размокла, слов не разобрать.' };
    if (n.key && !game.discovered[n.key]){ game.discovered[n.key] = 1; game.dirty = true; }
    LZ.ui.openNote('Записка', n.text + (n.key ? '<p class="muted">Место отмечено на карте (' + (LZ.input.touch ? '🗺' : 'M') + ').</p>' : ''));
    LZ.audio.sfx('pickup', c.x, c.y, c.z);
  }
  game.readNote = readNote;

  // ---------- actions ----------
  var atkCD = 0, pendingHit = null;
  game.action = function(name, arg){
    if (name === 'escape'){
      if (!$('guidePanel').classList.contains('hidden')){ closeGuide(); return; }
      if (game.state === 'play'){ if (LZ.Build.placing){ LZ.Build.cancel(); return; } if (LZ.ui.open){ LZ.ui.closeAll(); return; } pause(); }
      else if (game.state === 'pause') resume();
      return;
    }
    if (name === 'unlocked'){ if (game.state === 'play' && !LZ.ui.open && !LZ.input.touch) pause(); return; }
    if (game.state !== 'play') return;
    switch (name){
      case 'inventory': if (LZ.ui.open === 'inv') LZ.ui.closeAll(); else { LZ.Build.cancel(); LZ.ui.openInv('inv'); } break;
      case 'buildmenu': if (LZ.ui.open === 'inv' && LZ.ui.tab === 'build') LZ.ui.closeAll(); else { LZ.Build.cancel(); LZ.ui.openInv('build'); } break;
      case 'map': LZ.ui.toggleMap(); break;
      case 'rotate': LZ.Build.rotate(); break;
      case 'cancel': if (LZ.Build.placing) LZ.Build.cancel(); else if (LZ.ui.open) LZ.ui.closeAll(); break;
      case 'hotbar': game.sel = arg; LZ.Build.cancel(); LZ.ui.refreshInv(); break;
      case 'wheel': game.sel = (game.sel + arg + 6) % 6; LZ.Build.cancel(); LZ.ui.refreshInv(); break;
      case 'use': if (game.inv.slots[game.sel]) game.consume(game.sel); break;
      case 'interact':
        if (LZ.ui.open){ if (LZ.ui.open !== 'inv') LZ.ui.closeAll(); return; }
        if (gathering || !target) return;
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
    if (u.risk && Math.random() < u.risk[0]){ p.damage(-u.risk[1], 'Отравление'); st.food = Math.max(0, st.food - 5); LZ.ui.notify(null, u.risk[2], 'warn'); }
    vm.consumeT = 0; game.dirty = true; LZ.ui.refreshInv();
  };
  var SWING = { axe: 0.58, spear: 0.5, torch: 0.45, fist: 0.4 };
  function attack(){
    if (LZ.ui.open || atkCD > 0 || gathering || vm.switchT < 1) return;
    var p = game.player;
    if (LZ.Build.placing){ LZ.Build.place(); atkCD = 0.3; return; }
    var it = game.inv.slots[game.sel], def = it ? LZ.ITEMS[it.id] : null;
    if (def && (def.use || def.build)){ game.consume(game.sel); atkCD = 0.75; return; }
    var tl = def && def.tool ? def.tool : null, kind = tl ? tl.kind : 'fist';
    if (kind === 'flask'){ kind = 'fist'; tl = null; }
    if (p.stats.stam < 4){ atkCD = 0.6; LZ.ui.notify(null, 'Вы слишком устали для удара', 'warn'); return; }
    p.stats.stam -= kind === 'axe' ? 5 : 4;
    var dur = SWING[kind] || 0.45;
    atkCD = dur + 0.04; vm.startSwing(kind, dur);
    LZ.audio.sfx('swing');
    pendingHit = { t: dur * 0.46, kind: kind, tl: tl, it: it };
  }
  function wear(it, n){
    if (!it || it.d === undefined) return;
    it.d -= n;
    if (it.d <= 0){ var i = game.inv.slots.indexOf(it); if (i >= 0) game.inv.slots[i] = null; LZ.ui.notify(it.id, LZ.ITEMS[it.id].n + ' сломалась!', 'warn'); LZ.audio.sfx('break'); }
    LZ.ui.refreshInv(); game.dirty = true;
  }
  var shaking = [];
  function shakeRes(r, amp){
    var p = game.player; r.fallDir = Math.atan2(r.z - p.pos.z, r.x - p.pos.x) + Math.PI / 2; r.shakeA = amp; r.shakeT = 0;
    if (shaking.indexOf(r) < 0) shaking.push(r);
  }
  function updateShaking(dt){
    for (var i = shaking.length - 1; i >= 0; i--){
      var r = shaking[i]; if (r.fallT !== undefined || !r.alive){ r.tilt = 0; shaking.splice(i, 1); continue; }
      r.shakeT += dt; var d = Math.max(0, 1 - r.shakeT / 0.5);
      r.tilt = Math.sin(r.shakeT * 38) * r.shakeA * d;
      if (d <= 0){ r.tilt = 0; shaking.splice(i, 1); }
      if (r.type === 'bush' || r.type === 'berry'){ var e = r.chunk[r.type]; if (e){ LZ.world.setInst(e.hi, r, true); e.hi.instanceMatrix.needsUpdate = true; } if (r.alive) LZ.world.refreshRes(r); }
      else LZ.world.refreshRes(r);
    }
  }
  function resolveHit(kind, tl, it){
    var p = game.player; cam.getWorldDirection(_dir);
    var dl = Math.hypot(_dir.x, _dir.z) || 1, dx = _dir.x / dl, dz = _dir.z / dl;
    var reach = kind === 'spear' ? 3.4 : 2.3, dmg = tl ? tl.dmg : 5;
    if (LZ.Animals.hitFrom(p.pos.x, p.pos.z, dx, dz, reach, dmg)){ wear(it, 1); game.shake = 0.012; return; }
    var tg = findTarget();
    if (tg && tg.kind === 'res'){
      var r = tg.ref, hx = cam.position.x + _dir.x * Math.min(tg.d, 1.8), hy = cam.position.y + _dir.y * Math.min(tg.d, 1.8), hz = cam.position.z + _dir.z * Math.min(tg.d, 1.8);
      if (LZ.isTree(r.type)){
        if (kind !== 'axe'){ LZ.audio.sfx('thud', r.x, r.y + 1, r.z); shakeRes(r, 0.015); LZ.ui.notify(null, 'Без топора дерево не срубить. Создайте каменный топор (Крафт)', 'warn'); return; }
        if (game.mp){
          // the host counts the strikes of every player on the same tree; the one who fells it gets the wood
          LZ.Net.request('tree_hit', { id: r.id, chop: tl.chop }, function(ok, why){ if (!ok && why !== 'taken') mpDenied(why); });
        } else {
          var s = rs(r); s.hp = Math.max(0, s.hp - tl.chop); game.dirty = true;
        }
        LZ.audio.sfx('chop', r.x, r.y + 1.2, r.z); wear(it, 1); game.shake = 0.018;
        shakeRes(r, 0.05 + 0.02 * tl.chop);
        game.burst(hx, hy, hz, 0xc8a070, 6, 3, 2.5); game.burst(r.x, r.y + 3.5 * r.s, r.z, r.type === 'oak' ? 0x55723a : (r.type === 'birch' ? 0x7c9c4a : 0x3a5a34), r.type === 'deadtree' ? 0 : 4, 2, 0.5, 2);
        if (!game.mp && s.hp <= 0) fellTree(r);
        return;
      }
      if (r.type === 'boulder'){
        var sb = rs(r);
        if (kind !== 'axe'){ LZ.audio.sfx('thud', r.x, r.y + 0.5, r.z); LZ.ui.notify(null, 'Нужен топор, чтобы отколоть камень', 'warn'); return; }
        LZ.audio.sfx('stonehit', r.x, r.y + 0.5, r.z); game.shake = 0.015;
        game.burst(hx, hy, hz, 0x9a978e, 6, 3, 2.5); game.burst(hx, hy, hz, 0xffe0a0, 2, 4, 2);
        if (game.mp){
          LZ.Net.request('chip', { id: r.id }, function(ok, why, ev){
            if (!ok){ if (why === 'empty') LZ.ui.notify(null, 'С этого валуна больше ничего не отколоть', 'warn'); else mpDenied(why); return; }
            wear(it, 2); give('stone', 1);
            if (ev && ev.s && ev.s.ch === 0) LZ.ui.notify(null, 'Валун исчерпан. Камень здесь появится нескоро', 'info');
          });
        }
        else if (sb.ch > 0){ wear(it, 2); sb.ch--; give('stone', 1); if (sb.ch === 0){ sb.t = game.T + RES.boulder.regrow; LZ.ui.notify(null, 'Валун исчерпан. Камень здесь появится нескоро', 'info'); } game.dirty = true; }
        else LZ.ui.notify(null, 'С этого валуна больше ничего не отколоть', 'warn');
        return;
      }
    }
  }
  var falling = [];
  function fellTree(r, mine){
    var p = game.player;
    r.fellMine = mine !== false; // in multiplayer only the player who felled the tree takes the wood
    r.tilt = 0; r.fallT = 0.001; r.fallDir = Math.atan2(r.z - p.pos.z, r.x - p.pos.x) - Math.PI / 2; // falls away from the player
    if (r.col) LZ.Col.remove(r.col);
    falling.push(r); LZ.audio.sfx('treefall', r.x, r.y + 2, r.z);
    LZ.ui.notify(null, (RES[r.type] ? RES[r.type].n : 'Дерево') + ' падає!', 'info');
  }
  function updateFalling(dt){
    for (var i = falling.length - 1; i >= 0; i--){
      var r = falling[i]; r.fallV = (r.fallV || 0.15) + dt * 2.4; r.fallT += r.fallV * dt;
      if (r.fallT >= Math.PI / 2 - 0.05){
        // impact: dust + leaves, then the trunk is gone and a stump stays
        var tx = r.x + Math.cos(r.fallDir + Math.PI / 2) * 3 * r.s, tz = r.z + Math.sin(r.fallDir + Math.PI / 2) * 3 * r.s;
        game.burst(r.x, r.y + 0.5, r.z, 0x8a7a60, 10, 4, 1.5); game.burst(tx, r.y + 1, tz, r.type === 'oak' ? 0x55723a : (r.type === 'birch' ? 0x7c9c4a : 0x3a5a34), 12, 5, 2, 4);
        delete r.fallT; r.fallV = 0; falling.splice(i, 1); removeRes(r); delete game.rstate[r.id];
        if (r.fellMine === false){ /* felled by another player */ }
        else if (r.type === 'deadtree'){ give('wood', rnd(1, 2)); give('stick', rnd(2, 3)); }
        else { give('wood', r.type === 'oak' ? rnd(5, 6) : rnd(3, 4)); give('stick', rnd(1, 2)); give('leaves', rnd(2, 3)); }
        r.fellMine = undefined;
        LZ.audio.sfx('treeland', r.x, r.y, r.z); game.shake = 0.02;
      } else LZ.world.refreshRes(r);
    }
  }
  function respawnTick(){
    var g = game.gen, p = game.player;
    // multiplayer: only the host decides what grows back, everybody else receives a "regrow" event
    if (game.mp && !game.mpHost) return;
    var others = game.mp && LZ.Avatars ? LZ.Avatars.positions() : [], grown = [], cleared = [];
    for (var id in game.removed){
      if (game.T >= game.removed[id]){
        var r = g.res[id];
        if (!r || r.blocked){ delete game.removed[id]; continue; }
        if (Math.hypot(r.x - p.pos.x, r.z - p.pos.z) < 40) continue; // never regrow in front of the player
        if (others.some(function(o){ return Math.hypot(r.x - o[0], r.z - o[1]) < 40; })) continue; // nor in front of a friend
        var blocked = LZ.Build.list.some(function(s){ return Math.hypot(s.x - r.x, s.z - r.z) < 2.5; });
        if (blocked) continue;
        if (game.mp){ grown.push(id); continue; }
        delete game.removed[id]; delete game.rstate[id]; LZ.world.setResAlive(r, true);
      }
    }
    for (var k in game.rstate){ var s = game.rstate[k]; if (s.t && game.T >= s.t){ if (game.mp) cleared.push(k); else delete game.rstate[k]; } }
    if (game.mp && (grown.length || cleared.length)) LZ.Net.hostEvent('regrow', { ids: grown.slice(0, 200), rs: cleared.slice(0, 200) });
  }

  game.structAction = function(s, a){
    var inv = game.inv, p = game.player, ui = LZ.ui;
    if (game.mp && mpStructAction(s, a)) return;
    if (a === 'stick' || a === 'wood'){
      if (!inv.count(a)){ ui.notify(null, 'Нет: ' + LZ.ITEMS[a].n, 'warn'); return; }
      inv.remove(a, 1); var was = s.fuel > 0; s.fuel = Math.min(600, s.fuel + (a === 'stick' ? 60 : 150)); LZ.audio.sfx('ignite', s.x, s.y, s.z);
      if (!was) ui.notify('kit_campfire', 'Костёр розпалено');
      ui.refreshInv(); ui.renderStruct(); game.dirty = true; return;
    }
    if (a === 'cook'){ ui.openInv('craft', 'fire'); return; }
    if (a === 'bench'){ ui.openInv('craft'); return; }
    if (a === 'open'){ ui.openStorage(s); return; }
    if (a === 'sleep' || a === 'rest'){
      if (a === 'sleep' && p.stats.energy > 85 && !game.night){ ui.notify(null, 'Вы не устали. Спать можно ночью или при низкой энергии.', 'warn'); return; }
      var wolves = LZ.Animals.list.some(function(w){ return w.type === 'wolf' && !w.dead && w.state === 'chase'; });
      if (wolves){ ui.notify(null, 'Невозможно спать — рядом волки!', 'warn'); return; }
      var hour = game.T % 24, add = 2;
      if (a === 'sleep') add = hour >= 7 ? (24 - hour) + 7 : 7 - hour;
      var def = LZ.Build.DEFS[s.type];
      ui.closeAll(true); LZ.audio.sfx('sleep');
      // multiplayer: the shared clock is skipped only when nobody else is in the world
      var skipTime = !game.mp || (game.mpHost && LZ.Net.othersOnline() === 0);
      ui.fade(a === 'sleep' ? 'Вы спите...' : 'Отдых...', function(){
        if (skipTime) game.T += add; else ui.notify(null, 'В мире есть другие игроки — время суток не пропускается', 'info');
        var st = p.stats;
        st.energy = Math.min(100, st.energy + (a === 'sleep' ? def.sleep : add * 8));
        st.food = Math.max(0, st.food - add * 1.6); st.water = Math.max(0, st.water - add * 2.2); st.stam = 100; st.temp = 36.6;
        if (st.food > 20 && st.water > 20) st.hp = Math.min(100, st.hp + add * 3);
        game.spawn = { x: s.x, z: s.z, bed: true }; ui.notify(null, 'Точка возрождения установлена', 'info');
        if (skipTime) LZ.Build.list.forEach(function(f){ if (f.type === 'campfire') f.fuel = Math.max(0, f.fuel - add * 60); });
        respawnTick(); save(false); if (game.state === 'play') LZ.input.lock();
      });
      return;
    }
    if (a === 'take'){
      if (s.inv && s.inv.slots.some(function(x){ return x; })){ ui.notify(null, 'Сначала опустошите сундук', 'warn'); return; }
      var kit = LZ.Build.DEFS[s.type].kit;
      if (inv.add(kit, 1) > 0){ ui.notify(null, 'Инвентарь полон', 'warn'); return; }
      LZ.Build.remove(s); ui.notify(kit, 'Разобрано: ' + LZ.ITEMS[kit].n); ui.closeAll(); game.dirty = true;
    }
    if (a === 'toggle_latch'){
      if (!s.latch){ ui.notify(null, 'На двери нет засова', 'warn'); return; }
      if (!s.latched && !LZ.Build.doorClosed(s)){ ui.notify(null, 'Сначала дайте двери закрыться', 'warn'); return; }
      s.latched = !s.latched;
      LZ.audio.sfx('click', s.x, s.y, s.z);
      ui.notify(null, s.latched ? 'Засов закрыт' : 'Засов открыт', 'info');
      game.dirty = true; return;
    }
    if (a === 'make_doorway' || a === 'make_window'){
      // the built wall itself turns into a wall with an opening (same place, same direction)
      var nt = a === 'make_doorway' ? 'doorframe' : 'window', sx = s.x, sz = s.z, sr = s.rot;
      LZ.Build.remove(s); var ns = LZ.Build.create(nt, sx, sz, sr);
      LZ.audio.sfx('build', sx, ns.y, sz);
      ui.notify(null, a === 'make_doorway' ? 'Дверной проём готов. В него можно установить дверь' : 'Оконный проём готов', 'info');
      ui.openStruct(ns); game.dirty = true; return;
    }
    if (a === 'insert_door'){
      if (LZ.Build.doorIn(s)) return;
      if (!inv.count('kit_door')){ ui.notify(null, 'Нужна деревянная дверь (крафт у верстака)', 'warn'); return; }
      inv.remove('kit_door', 1); var nd = LZ.Build.create('door', s.x, s.z, s.rot);
      LZ.audio.sfx('build', nd.x, nd.y, nd.z); ui.notify('kit_door', 'Дверь установлена в проём');
      ui.refreshInv(); ui.renderStruct(); game.dirty = true; return;
    }
    if (a === 'install_latch'){
      if (s.latch){ ui.notify(null, 'Засов уже установлен', 'warn'); return; }
      if (!inv.count('stick')){ ui.notify(null, 'Нужна палка в инвентаре', 'warn'); return; }
      inv.remove('stick', 1);
      LZ.Build.installLatch(s, p.pos.x, p.pos.z); // the bar is mounted on the leaf, on the player's side
      LZ.audio.sfx('build', s.x, s.y, s.z);
      ui.notify('stick', 'Засов установлен из палки');
      ui.refreshInv(); game.dirty = true; return;
    }

  };

  // ---------- discovery ----------
  function discoverTick(){
    var g = game.gen, p = game.player.pos, D = game.discovered;
    function chk(key, x, z, r, name){ if (!D[key] && Math.hypot(x - p.x, z - p.z) < r){ D[key] = 1; LZ.ui.notify(null, 'Обнаружено: ' + name, 'info'); game.dirty = true; } }
    chk('camp', g.camp.x, g.camp.z, 45, 'заброшенный военный лагерь');
    g.houses.forEach(function(h, i){ chk('house' + i, h.x, h.z, 25, 'заброшенный дом'); });
    g.caves.forEach(function(c, i){ chk('cave' + i, c.x, c.z, 20, 'пещера'); });
    g.lakes.forEach(function(l, i){ chk('lake' + i, l.x, l.z, l.r + 15, 'озеро'); });
    (g.pois || []).forEach(function(q, i){ if (!q.hidden) chk('poi' + i, q.x, q.z, q.r + 14, q.n); });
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
        for (var r = 15; r <= 120; r += 35){ var x = p.pos.x + Math.cos(a) * r, z = p.pos.z + Math.sin(a) * r; if (g.h(x, z) < 0 || x * x + z * z > (g.LIMIT - 15) * (g.LIMIT - 15)){ if (r < best){ best = r; bang = a; } break; } }
      }
      if (g.h(p.pos.x, p.pos.z) < 1) best = Math.min(best, 5);
      aEnv.sea.d = best;
      var dirA = Math.atan2(Math.sin(bang), Math.cos(bang)), fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
      aEnv.sea.pan = Math.cos(dirA) * rx + Math.sin(dirA) * rz;
      LZ.world.resNear(p.pos.x, p.pos.z, 14, near); var trees = 0; near.forEach(function(r){ if (r.alive && LZ.isTree(r.type) && r.type !== 'deadtree') trees++; });
      aEnv.forest = Math.min(1, trees / 12);
      var rv = g.riverInfo(p.pos.x, p.pos.z, { d: 0, cl: 0, w: 0 }); aEnv.fresh = Math.max(0, rv.d - rv.w);
      aEnv.alt01 = Math.min(1, Math.max(0, (p.pos.y - 40) / 40));
    }
    aEnv.night = game.night; aEnv.cave = p.inCave; aEnv.inside = p.inHouse || p.underRoof; aEnv.weather = game.weather; aEnv.time = time; aEnv.yaw = p.yaw; aEnv.fireD = env.fireD; aEnv.firePan = env.firePan;
    LZ.audio.update(dt, cam, aEnv);
  }


  // ---------- multiplayer adapter ----------
  // The shared world (resources, crates, cars, structures, doors, chests, fires, finds, discoveries, time, weather) is changed
  // only through host-validated events; the personal state (position, stats, inventory, bed spawn) stays with each player.
  var DENY = { taken: 'Кто-то уже забрал это', empty: 'Здесь больше ничего нет', busy: 'Этим сейчас пользуется другой игрок', not_empty: 'Сначала опустошите сундук',
    door_open: 'Сначала дайте двери закрыться', gone: 'Этой постройки уже нет', nohost: 'Нет связи с хостом мира — действие не выполнено', timeout: 'Хост мира не ответил — действие не выполнено',
    offline: 'Нет соединения — действие не выполнено', miss: '', dup: '' };
  function mpDenied(why){ var m = DENY[why]; if (m === '') return; LZ.ui.notify(null, m || 'Действие отклонено', 'warn'); }
  function isNum(v){ return typeof v === 'number' && isFinite(v); }
  function findStruct(id){ if (!id) return null; for (var i = 0; i < LZ.Build.list.length; i++) if (LZ.Build.list[i].id === id) return LZ.Build.list[i]; return null; }
  function findAnimal(nid){ for (var i = 0; i < LZ.Animals.list.length; i++) if (LZ.Animals.list[i].nid === nid) return LZ.Animals.list[i]; return null; }
  function findCar(id){ var cs = game.gen.cars || []; for (var i = 0; i < cs.length; i++) if (cs[i].id === id) return cs[i]; return null; }
  function rsPeek(r){ var s = game.rstate[r.id], d = RES[r.type] || {}; return s ? { hp: s.hp, tw: s.tw, ch: s.ch, t: s.t } : { hp: d.hp || 0, tw: d.tw || 0, ch: d.ch || 0 }; }
  function goodId(v){ return typeof v === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(v); }
  function goodSlots(sl){
    if (!Array.isArray(sl) || sl.length > 20) return null;
    return sl.map(function(it){ return it && LZ.ITEMS[it.id] && isNum(it.n) && it.n > 0 && it.n <= 999 ? { id: it.id, n: Math.floor(it.n), d: isNum(it.d) ? it.d : undefined } : null; });
  }
  function mpGatherRequest(tg){
    var r = tg.ref;
    if (tg.kind === 'res'){
      if (LZ.isTree(r.type)){
        if (!(rsPeek(r).tw > 0)) return null; // the original message about broken branches
        return ['twig', { id: r.id }, function(){ give('stick', 1); if (r.type !== 'deadtree') give('leaves', 1); LZ.audio.sfx('pickup', r.x, r.y + 2, r.z); }];
      }
      if (r.type === 'boulder') return null;
      return ['res_take', { id: r.id }];
    }
    if (tg.kind === 'crate') return ['crate', { id: r.id }];
    if (tg.kind === 'car') return ['car', { id: r.id }];
    if (tg.kind === 'carcass') return r.nid ? ['carcass', { nid: r.nid }] : null;
    if (tg.kind === 'find') return r.id ? ['find_take', { fid: r.id }] : null;
    return null;
  }
  function mpStructAction(s, a){
    var inv = game.inv, p = game.player, ui = LZ.ui, N = LZ.Net;
    if (a === 'stick' || a === 'wood'){
      if (!inv.count(a)){ ui.notify(null, 'Нет: ' + LZ.ITEMS[a].n, 'warn'); return true; }
      var add = a === 'stick' ? 60 : 150, was = s.fuel > 0;
      N.request('fuel', { sid: s.id, add: add }, function(ok, why){
        if (!ok){ mpDenied(why); return; }
        inv.remove(a, 1); LZ.audio.sfx('ignite', s.x, s.y, s.z);
        if (!was) ui.notify('kit_campfire', 'Костёр розпалено');
        ui.refreshInv(); if (ui.open === 'struct' && ui.structRef === s) ui.renderStruct(); game.dirty = true;
      });
      return true;
    }
    if (a === 'take'){
      if (s.inv && s.inv.slots.some(function(x){ return x; })){ ui.notify(null, 'Сначала опустошите сундук', 'warn'); return true; }
      var kit = LZ.Build.DEFS[s.type].kit;
      if (inv.firstFree() < 0 && !inv.slots.some(function(x){ return x && x.id === kit && x.n < (LZ.ITEMS[kit].stack || 1); })){ ui.notify(null, 'Инвентарь полон', 'warn'); return true; }
      N.request('struct_rm', { sid: s.id }, function(ok, why){
        if (!ok){ mpDenied(why); return; }
        if (inv.add(kit, 1) > 0) ui.notify(null, 'Инвентарь полон', 'warn');
        ui.notify(kit, 'Разобрано: ' + LZ.ITEMS[kit].n); ui.closeAll(); ui.refreshInv(); game.dirty = true;
      });
      return true;
    }
    if (a === 'toggle_latch'){
      if (!s.latch){ ui.notify(null, 'На двери нет засова', 'warn'); return true; }
      if (!s.latched && !LZ.Build.doorClosed(s)){ ui.notify(null, 'Сначала дайте двери закрыться', 'warn'); return true; }
      N.request('latch', { sid: s.id, v: !s.latched }, function(ok, why, ev){
        if (!ok){ mpDenied(why); return; }
        ui.notify(null, ev && ev.v ? 'Засов закрыт' : 'Засов открыт', 'info'); if (ui.open === 'struct' && ui.structRef === s) ui.renderStruct();
      });
      return true;
    }
    if (a === 'make_doorway' || a === 'make_window'){
      var nt = a === 'make_doorway' ? 'doorframe' : 'window', nid = LZ.Build.newId();
      N.request('struct_replace', { sid: s.id, nt: nt, nid: nid }, function(ok, why){
        if (!ok){ mpDenied(why); return; }
        var ns = findStruct(nid); if (!ns) return;
        LZ.audio.sfx('build', ns.x, ns.y, ns.z);
        ui.notify(null, a === 'make_doorway' ? 'Дверной проём готов. В него можно установить дверь' : 'Оконный проём готов', 'info');
        ui.openStruct(ns); game.dirty = true;
      });
      return true;
    }
    if (a === 'insert_door'){
      if (LZ.Build.doorIn(s)) return true;
      if (!inv.count('kit_door')){ ui.notify(null, 'Нужна деревянная дверь (крафт у верстака)', 'warn'); return true; }
      var did = LZ.Build.newId();
      N.request('door_insert', { fid: s.id, nid: did }, function(ok, why){
        if (!ok){ mpDenied(why); return; }
        inv.remove('kit_door', 1); var nd = findStruct(did);
        if (nd) LZ.audio.sfx('build', nd.x, nd.y, nd.z); ui.notify('kit_door', 'Дверь установлена в проём');
        ui.refreshInv(); if (ui.open === 'struct') ui.renderStruct(); game.dirty = true;
      });
      return true;
    }
    if (a === 'install_latch'){
      if (s.latch){ ui.notify(null, 'Засов уже установлен', 'warn'); return true; }
      if (!inv.count('stick')){ ui.notify(null, 'Нужна палка в инвентаре', 'warn'); return true; }
      var c = Math.cos(s.rot), sn = Math.sin(s.rot), side = ((p.pos.x - s.x) * sn + (p.pos.z - s.z) * c) >= 0 ? 1 : -1;
      N.request('latch_install', { sid: s.id, side: side }, function(ok, why){
        if (!ok){ mpDenied(why); return; }
        inv.remove('stick', 1); LZ.audio.sfx('build', s.x, s.y, s.z); ui.notify('stick', 'Засов установлен из палки');
        ui.refreshInv(); if (ui.open === 'struct') ui.renderStruct(); game.dirty = true;
      });
      return true;
    }
    return false;
  }
  // structures placed by this player are announced to the host (they already exist here)
  game.mpStructPlaced = function(s){ if (!game.mp) return; LZ.Net.request('struct_add', { s: LZ.Build.serializeOne(s) }, function(ok, why){ if (!ok && why !== 'dup') mpDenied(why); }); };
  game.mpEnter = function(w, ws, ps, role){
    ws = ws || {};
    var wv = +w.world_version || LZ.WORLD_VERSION, av = Array.isArray(ws.av) ? ws.av : [], seed = +w.seed;
    LZ.genAvoid = av;
    if (seed !== SEED || !game.gen || game.gen.v !== wv || JSON.stringify(game.gen.avoid || []) !== JSON.stringify(av)) rebuildWorld(seed, wv);
    LZ.genAvoid = null;
    var g = game.gen, fresh = !ps || !ps.p || !isNum(ps.p.x);
    game.mp = true; game.mpHost = false;
    game.mpWorld = { id: w.id, name: w.name, role: role, owner: w.owner_id };
    game.mpDel = ws.del || {}; game.mpLocks = {}; game.mpTaken = (ws.ex && ws.ex.taken) || {};
    if (LZ.Animals) LZ.Animals.netMirror = true; // until the host is known
    var off = fresh ? (Math.random() - 0.5) * 3 : 0;
    var d = { v: 2, wv: wv, av: av, seed: seed, T: isNum(ws.T) ? ws.T : 8, structs: ws.structs || [], removed: ws.removed || {}, rstate: ws.rstate || {},
      looted: ws.looted || {}, salvaged: ws.salvaged || {}, discovered: ws.discovered || {}, ex: ws.ex,
      sel: fresh ? 0 : (ps.sel || 0), inv: fresh ? null : ps.inv,
      stats: fresh ? { hp: 100, food: 85, water: 80, energy: 100, stam: 100, temp: 36.6 } : ps.stats,
      p: fresh ? { x: g.spawn.x + off, z: g.spawn.z + off, yaw: 0, pitch: 0, crouch: false } : ps.p,
      spawn: fresh || !ps.spawn ? { x: g.spawn.x, z: g.spawn.z, bed: false } : ps.spawn, gs: fresh ? { crafted: 0, kills: 0 } : ps.gs };
    warned = {}; gathering = null; pendingHit = null;
    startGame(d);
    game.weather = ws.weather || 'clear'; game.weatherT = 0; saveT = 0;
    if (fresh){ game.inv.add('berries', 3); LZ.ui.refreshInv(); }
    LZ.ui.notify(null, (fresh ? 'Вы прибыли в мир «' : 'Мир «') + LZ.Net.esc(w.name) + '»' + (fresh ? '' : ' загружен'), 'info');
  };
  function mpExit(){
    if (!game.mp) return;
    if (LZ.Net) LZ.Net.leave();
    game.mp = false; game.mpHost = false; game.mpWorld = null; game.mpLocks = {};
    if (LZ.mpui) LZ.mpui.leftWorld();
  }
  game.mpExit = mpExit;
  game.mpForceMenu = function(){ game.mp = false; game.mpHost = false; game.mpWorld = null; if (LZ.mpui) LZ.mpui.leftWorld(); if (game.state !== 'menu') showMenu(); };
  game.mpPose = function(){
    var p = game.player, it = game.inv.slots[game.sel];
    var f = (p.running ? 2 : 0) | (p.crouch ? 4 : 0) | (!p.onGround && !p.swim ? 8 : 0) | (p.swim ? 16 : 0) | (p.dead ? 32 : 0) | (vm.swingT >= 0 ? 64 : 0) | (game.state !== 'play' ? 128 : 0);
    return { x: +p.pos.x.toFixed(2), y: +p.pos.y.toFixed(2), z: +p.pos.z.toFixed(2), yw: +p.yaw.toFixed(3), pt: +p.pitch.toFixed(2), f: f, h: it ? it.id : '' };
  };
  game.mpPlayerState = function(){
    if (!game.mp || !game.player || !game.gen) return null;
    var p = game.player, st = {};
    for (var k in p.stats) st[k] = isNum(p.stats[k]) ? +p.stats[k].toFixed(2) : p.stats[k];
    return { v: 1, sid: LZ.Net.sessionId, time: Date.now(), p: { x: +p.pos.x.toFixed(2), y: +p.pos.y.toFixed(2), z: +p.pos.z.toFixed(2), yaw: +p.yaw.toFixed(3), pitch: +p.pitch.toFixed(3), crouch: !!p.crouch },
      stats: st, inv: game.inv.slots, sel: game.sel, spawn: game.spawn, gs: game.stats, dead: !!p.dead };
  };
  game.mpWorldState = function(){
    if (!game.mp || !game.gen) return null;
    var ex = LZ.Explore ? LZ.Explore.serialize() : undefined;
    if (ex) ex.taken = game.mpTaken || {};
    return { v: 2, sv: 1, wv: game.gen.v, av: game.gen.avoid || [], seed: SEED, T: +game.T.toFixed(4), structs: LZ.Build.serialize(), removed: game.removed, rstate: game.rstate,
      looted: game.looted, salvaged: game.salvaged, discovered: game.discovered, ex: ex, weather: game.weather, del: game.mpDel || {},
      wspawn: { x: +game.gen.spawn.x.toFixed(2), z: +game.gen.spawn.z.toFixed(2) }, time: Date.now() };
  };
  // bring the local mirror in line with a world state (after a reconnect, a host change or a save conflict)
  game.mpReconcile = function(ws){
    if (!game.mp || !ws) return;
    var g = game.gen, k;
    var rem = ws.removed || {};
    Object.keys(game.removed).forEach(function(id){ if (!(id in rem)){ var r = g.res[id]; delete game.removed[id]; if (r && !r.blocked && r.fallT === undefined) LZ.world.setResAlive(r, true); } });
    Object.keys(rem).forEach(function(id){ var r = g.res[id]; if (!r || r.blocked) return; if (!(id in game.removed) && r.fallT === undefined) LZ.world.setResAlive(r, false); game.removed[id] = rem[id]; });
    game.rstate = ws.rstate || {};
    for (k in (ws.looted || {})) if (!game.looted[k]){ game.looted[k] = 1; var c = g.crates[k]; if (c) LZ.world.setCrateLooted(c); }
    for (k in (ws.salvaged || {})) game.salvaged[k] = 1;
    for (k in (ws.discovered || {})) game.discovered[k] = 1;
    for (k in (ws.del || {})) game.mpDel[k] = ws.del[k];
    var want = {}; (ws.structs || []).forEach(function(d){ if (d && d.id && LZ.Build.DEFS[d.type] && !game.mpDel[d.id]) want[d.id] = d; });
    LZ.Build.list.slice().forEach(function(s){
      var d = want[s.id];
      if (!d){ if (LZ.ui.structRef === s || LZ.ui.storage === s) LZ.ui.closeAll(); LZ.Build.remove(s); return; }
      if (d.fuel !== undefined && s.fuel !== undefined) s.fuel = d.fuel;
      if (s.type === 'door'){ if (d.latch && !s.latch){ s.latchSide = d.latchSide < 0 ? -1 : 1; s.latch = true; LZ.Build.buildLatch(s); } s.latched = !!d.latched; }
      if (s.inv && d.inv && !(LZ.ui.open === 'storage' && LZ.ui.storage === s)) s.inv.load(d.inv);
      delete want[s.id];
    });
    for (k in want) LZ.Build.create(want[k].type, want[k].x, want[k].z, want[k].rot, want[k]);
    if (ws.ex && ws.ex.taken) for (k in ws.ex.taken) game.mpTaken[k] = ws.ex.taken[k];
    if (LZ.Explore && LZ.Explore.reconcile) LZ.Explore.reconcile(ws.ex, game.mpTaken);
    if (isNum(ws.T) && Math.abs(ws.T - game.T) > 0.5) game.T = ws.T;
    if (ws.weather) game.weather = ws.weather;
    LZ.ui.refreshInv();
  };
  // host: validate a request against the host's own copy of the world; returns the event to broadcast
  game.mpHostCheck = function(op, a, by){
    var g = game.gen, r, s, an, c, x;
    function no(w){ return { ok: false, why: w }; }
    function ok(ev){ return { ok: true, ev: ev }; }
    switch (op){
      case 'res_take':
        r = g.res[a.id]; if (!r || !r.alive || r.blocked || r.fallT !== undefined || (String(a.id) in game.removed)) return no('taken');
        if (LZ.isTree(r.type) || r.type === 'boulder') return no('invalid');
        return ok({ id: r.id, until: game.T + ((RES[r.type] && RES[r.type].regrow) || 48) });
      case 'twig':
        r = g.res[a.id]; if (!r || !r.alive || !LZ.isTree(r.type) || r.fallT !== undefined) return no('taken');
        x = rsPeek(r); if (!(x.tw > 0)) return no('empty');
        return ok({ id: r.id, s: { hp: x.hp, tw: x.tw - 1, ch: x.ch } });
      case 'tree_hit':
        r = g.res[a.id]; if (!r || !r.alive || !LZ.isTree(r.type) || r.fallT !== undefined) return no('taken');
        x = rsPeek(r); var chop = U.clamp(Math.floor(+a.chop || 1), 1, 4), hp = Math.max(0, x.hp - chop);
        return ok({ id: r.id, s: { hp: hp, tw: x.tw, ch: x.ch }, fell: hp <= 0 });
      case 'chip':
        r = g.res[a.id]; if (!r || !r.alive || r.type !== 'boulder') return no('taken');
        x = rsPeek(r); if (!(x.ch > 0)) return no('empty');
        var ns = { hp: x.hp, tw: x.tw, ch: x.ch - 1 }; if (ns.ch === 0) ns.t = game.T + RES.boulder.regrow;
        return ok({ id: r.id, s: ns });
      case 'crate': c = g.crates[a.id]; if (!c || game.looted[a.id]) return no('taken'); return ok({ id: c.id });
      case 'car': c = findCar(a.id); if (!c || game.salvaged[a.id]) return no('taken'); return ok({ id: c.id });
      case 'carcass': an = findAnimal(a.nid); if (!an || !an.dead) return no('taken'); return ok({ nid: an.nid });
      case 'an_hit':
        an = findAnimal(a.nid); if (!an || an.dead) return no('miss');
        LZ.Animals.applyHit(an, U.clamp(+a.dmg || 0, 0, 80)); // host-side damage (wolves react to the hit as before)
        return ok({ nid: an.nid, hp: an.hp, dead: an.dead });
      case 'find_add':
        var f = a.f || {}; if (!goodId(f.id) || !LZ.Explore.validKind(f.k) || !isNum(f.x) || !isNum(f.z)) return no('invalid');
        if (LZ.Explore.byId(f.id) || game.mpTaken[f.id]) return no('dup');
        return ok({ f: { id: f.id, k: f.k, x: f.x, z: f.z, y: isNum(f.y) ? f.y : undefined, r: isNum(f.r) ? f.r : 0 } });
      case 'find_take': if (!LZ.Explore.byId(a.fid)) return no('taken'); return ok({ fid: a.fid });
      case 'struct_add':
        var d = a.s || {}; if (!goodId(d.id) || !LZ.Build.DEFS[d.type] || !isNum(d.x) || !isNum(d.z) || !isNum(d.rot) || Math.abs(d.x) > 3000 || Math.abs(d.z) > 3000) return no('invalid');
        if (game.mpDel[d.id] || (findStruct(d.id) && !LZ.Net.isMe(by))) return no('dup'); // the host's own new structure already exists locally
        var clean = { id: d.id, type: d.type, x: d.x, z: d.z, rot: d.rot };
        ['y', 'cy', 'cw', 'cd'].forEach(function(q){ if (isNum(d[q])) clean[q] = d[q]; });
        if (isNum(d.fuel)) clean.fuel = U.clamp(d.fuel, 0, 900);
        return ok({ s: clean }); // a new chest is always empty
      case 'struct_rm':
        s = findStruct(a.sid); if (!s) return no('gone');
        if (s.inv && s.inv.slots.some(function(q){ return q; })) return no('not_empty');
        if (game.mpLocks[s.id] && game.mpLocks[s.id] !== by && LZ.Net.isOnline(game.mpLocks[s.id])) return no('busy');
        return ok({ sid: s.id });
      case 'struct_replace':
        s = findStruct(a.sid); if (!s || s.type !== 'wall' || (a.nt !== 'doorframe' && a.nt !== 'window') || !goodId(a.nid) || findStruct(a.nid)) return no('gone');
        return ok({ sid: s.id, nt: a.nt, nid: a.nid, x: s.x, z: s.z, rot: s.rot });
      case 'door_insert':
        s = findStruct(a.fid); if (!s || s.type !== 'doorframe' || LZ.Build.doorIn(s) || !goodId(a.nid) || findStruct(a.nid)) return no('gone');
        return ok({ fid: s.id, nid: a.nid, x: s.x, z: s.z, rot: s.rot });
      case 'fuel':
        s = findStruct(a.sid); if (!s || s.type !== 'campfire' || (a.add !== 60 && a.add !== 150)) return no('gone');
        return ok({ sid: s.id, fuel: Math.min(600, (s.fuel || 0) + a.add) });
      case 'latch':
        s = findStruct(a.sid); if (!s || s.type !== 'door' || !s.latch) return no('gone');
        if (a.v && !LZ.Build.doorClosed(s)) return no('door_open');
        return ok({ sid: s.id, v: !!a.v });
      case 'latch_install':
        s = findStruct(a.sid); if (!s || s.type !== 'door' || s.latch) return no('gone');
        return ok({ sid: s.id, side: a.side < 0 ? -1 : 1 });
      case 'chest_open':
        s = findStruct(a.sid); if (!s || s.type !== 'storage') return no('gone');
        if (game.mpLocks[s.id] && game.mpLocks[s.id] !== by && LZ.Net.isOnline(game.mpLocks[s.id])) return no('busy');
        return ok({ sid: s.id });
      case 'chest_set':
        s = findStruct(a.sid); if (!s || s.type !== 'storage') return no('gone');
        if (game.mpLocks[s.id] && game.mpLocks[s.id] !== by) return no('busy');
        var sl = goodSlots(a.slots); if (!sl) return no('invalid');
        return ok({ sid: s.id, slots: sl });
      case 'chest_close': return ok({ sid: a.sid });
      case 'disc':
        if (!Array.isArray(a.k)) return no('invalid');
        return ok({ k: a.k.filter(function(q){ return typeof q === 'string' && q.length < 40; }).slice(0, 60) });
    }
    return no('invalid');
  };
  // everybody (host included): apply an event once
  game.mpApply = function(op, a, by, mine){
    var g = game.gen, r, s, an, c;
    switch (op){
      case 'res_take':
        r = g.res[a.id]; if (!r || r.blocked) return;
        game.removed[a.id] = a.until; if (r.fallT === undefined && r.alive) LZ.world.setResAlive(r, false);
        return;
      case 'twig': r = g.res[a.id]; if (!r) return; game.rstate[a.id] = a.s; if (!mine && r.alive) shakeRes(r, 0.05); return;
      case 'tree_hit':
        r = g.res[a.id]; if (!r) return;
        if (a.fell){ delete game.rstate[a.id]; if (r.alive && r.fallT === undefined) fellTree(r, mine); }
        else { game.rstate[a.id] = a.s; if (!mine && r.alive){ shakeRes(r, 0.07); LZ.audio.sfx('chop', r.x, r.y + 1.2, r.z); } }
        return;
      case 'chip': r = g.res[a.id]; if (!r) return; game.rstate[a.id] = a.s; if (!mine) LZ.audio.sfx('stonehit', r.x, r.y + 0.5, r.z); return;
      case 'crate': c = g.crates[a.id]; game.looted[a.id] = 1; if (c) LZ.world.setCrateLooted(c); return;
      case 'car': game.salvaged[a.id] = 1; return;
      case 'carcass': an = findAnimal(a.nid); if (an) LZ.Animals.remove(an); return;
      case 'an_hit': an = findAnimal(a.nid); if (!an) return; an.hp = a.hp; an.hit = 2; if (a.dead && !an.dead) LZ.Animals.killPose(an); if (mine && a.dead) LZ.ui.notify(null, an.def.name + ': добыча. Нажмите E, чтобы освежевать', 'info'); return;
      case 'find_add': if (LZ.Explore) LZ.Explore.addNet(a.f); return;
      case 'find_take': if (LZ.Explore) LZ.Explore.removeNet(a.fid); game.mpTaken[a.fid] = Math.round(game.T); return;
      case 'struct_add':
        if (a.s && !findStruct(a.s.id) && !game.mpDel[a.s.id] && LZ.Build.DEFS[a.s.type]){ var ns = LZ.Build.create(a.s.type, a.s.x, a.s.z, a.s.rot, a.s); if (!mine) LZ.audio.sfx('build', ns.x, ns.y, ns.z); }
        return;
      case 'struct_rm':
        s = findStruct(a.sid); game.mpDel[a.sid] = Math.round(game.T); delete game.mpLocks[a.sid];
        if (s){ if (LZ.ui.structRef === s || LZ.ui.storage === s) LZ.ui.closeAll(); LZ.Build.remove(s); }
        return;
      case 'struct_replace':
        s = findStruct(a.sid); game.mpDel[a.sid] = Math.round(game.T);
        if (s){ if (LZ.ui.structRef === s) LZ.ui.closeAll(); LZ.Build.remove(s); }
        if (!findStruct(a.nid)){ var rs2 = LZ.Build.create(a.nt, a.x, a.z, a.rot, { id: a.nid }); if (!mine) LZ.audio.sfx('build', rs2.x, rs2.y, rs2.z); }
        return;
      case 'door_insert':
        if (!findStruct(a.nid)){ var nd = LZ.Build.create('door', a.x, a.z, a.rot, { id: a.nid }); if (!mine) LZ.audio.sfx('build', nd.x, nd.y, nd.z); }
        if (LZ.ui.open === 'struct' && LZ.ui.structRef && LZ.ui.structRef.id === a.fid) LZ.ui.renderStruct();
        return;
      case 'fuel': s = findStruct(a.sid); if (!s) return; s.fuel = a.fuel; if (!mine) LZ.audio.sfx('ignite', s.x, s.y, s.z); if (LZ.ui.open === 'struct' && LZ.ui.structRef === s) LZ.ui.renderStruct(); return;
      case 'latch': s = findStruct(a.sid); if (!s) return; s.latched = !!a.v; LZ.audio.sfx('click', s.x, s.y, s.z); if (LZ.ui.open === 'struct' && LZ.ui.structRef === s) LZ.ui.renderStruct(); return;
      case 'latch_install':
        s = findStruct(a.sid); if (!s || s.latch) return;
        s.latchSide = a.side < 0 ? -1 : 1; s.latch = true; s.latched = false; s.latchT = 0; LZ.Build.buildLatch(s);
        if (LZ.ui.open === 'struct' && LZ.ui.structRef === s) LZ.ui.renderStruct();
        return;
      case 'chest_open': game.mpLocks[a.sid] = by; return;
      case 'chest_set':
        s = findStruct(a.sid); if (!s || !s.inv || mine) return;
        s.inv.load(a.slots); if (LZ.ui.open === 'storage' && LZ.ui.storage === s) LZ.ui.refreshInv();
        return;
      case 'chest_close': if (game.mpLocks[a.sid] === by) delete game.mpLocks[a.sid]; return;
      case 'disc': (a.k || []).forEach(function(q){ game.discovered[q] = 1; if (LZ.Net.discSent) LZ.Net.discSent[q] = 1; }); return;
      case 'regrow':
        (a.ids || []).forEach(function(id){ var rr = g.res[id]; delete game.removed[id]; delete game.rstate[id]; if (rr && !rr.blocked) LZ.world.setResAlive(rr, true); });
        (a.rs || []).forEach(function(id){ delete game.rstate[id]; });
        return;
    }
  };
  game.mpHeartbeatData = function(){
    var f = []; LZ.Build.list.forEach(function(s){ if (s.fuel !== undefined && s.id && f.length < 80) f.push([s.id, Math.round(s.fuel)]); });
    return { T: +game.T.toFixed(4), w: game.weather, f: f };
  };
  game.mpHeartbeat = function(p){
    if (isNum(p.T)){ var d = p.T - game.T; if (Math.abs(d) > 1) game.T = p.T; else game.T += d * 0.3; }
    if (p.w === 'clear' || p.w === 'fog' || p.w === 'rain' || p.w === 'storm') game.weather = p.w;
    (p.f || []).forEach(function(x){ var s = findStruct(x[0]); if (s && s.fuel !== undefined && isNum(x[1]) && Math.abs(s.fuel - x[1]) > 4) s.fuel = x[1]; });
  };
  game.mpDamage = function(v, why){
    var p = game.player; if (!game.mp || p.dead || game.state === 'menu' || !(v > 0)) return;
    p.damage(Math.min(v, 40), typeof why === 'string' ? why.slice(0, 30) : 'Волк');
  };
  game.mpDoor = function(sid, ang){ var s = findStruct(sid); if (!s || s.type !== 'door' || s.latched) return; s.netAng = U.clamp(ang, -1.75, 1.75); s.netT = 0.8; };
  game.mpPlayerLeft = function(uid){ for (var k in game.mpLocks) if (game.mpLocks[k] === uid) delete game.mpLocks[k]; };
  // shared chests: one player at a time (lock held by the host), contents broadcast while it is open
  game.mpOpenStorage = function(s){
    LZ.Net.request('chest_open', { sid: s.id }, function(ok, why){
      if (!ok){ mpDenied(why === 'busy' ? 'busy' : why); return; }
      if (game.state === 'play') LZ.ui.openStorage(s, true);
    });
  };
  game.mpChestChanged = function(s){ if (game.mp) LZ.Net.chestChanged(s); };
  game.mpFlushChest = function(s){
    if (!s || !s.inv) return;
    LZ.Net.request('chest_set', { sid: s.id, slots: s.inv.slots }, function(ok, why){ if (!ok) LZ.ui.notify(null, 'Сундук не синхронизирован: ' + (DENY[why] || 'нет связи'), 'warn'); });
  };
  game.mpCloseStorage = function(s){ if (!game.mp || !s) return; LZ.Net.chestFlushNow(); LZ.Net.request('chest_close', { sid: s.id }); };

  // ---------- main loop ----------
  var last = 0, acc = 0, fpsT = 0, fpsN = 0, time = 0, saveT = 0, respT = 0, menuAng = 0, menuY = 0;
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
      game.checkResize();
      menuAng += dt * 0.045; var g = game.gen, lk = g.lakes[0] || { x: 0, z: 0, level: 5 }, cx = lk.x, cz = lk.z;
      var mx = cx + Math.cos(menuAng) * 62, mz = cz + Math.sin(menuAng) * 62;
      var my = Math.max(g.h(mx, mz) + 7, lk.level + 11), ty = lk.level + 4;
      menuY = menuY ? menuY + (my - menuY) * Math.min(1, dt * 0.8) : my;
      cam.position.set(mx, menuY, mz); cam.lookAt(cx - Math.cos(menuAng) * 20, ty, cz - Math.sin(menuAng) * 20);
      game.T = 17.35 + Math.sin(time * 0.02) * 0.15;
      updateSky(dt); renderWorld(); return;
    }
    game.checkResize();
    if (game.state === 'play'){
      var p = game.player, IN = LZ.input;
      IN.poll();
      var sens = 0.0022 * settings.sens;
      if (!LZ.ui.open){
        p.tyaw -= IN.lookX * sens; p.tpitch -= IN.lookY * sens * (settings.invert ? -1 : 1);
        p.tpitch = U.clamp(p.tpitch, -1.5, 1.5);
      }
      if (!LZ.ui.open) vm.onLook(IN.lookX, IN.lookY);
      IN.lookX = IN.lookY = 0;
      var blocked = !!LZ.ui.open;
      var inp = { mx: blocked ? 0 : IN.mx, mz: blocked ? 0 : IN.mz, run: IN.run, jump: !blocked && IN.jump, crouch: IN.crouchNow };
      p.update(dt, inp, cam, settings);
      if (game.shake > 0){ cam.rotation.x += (Math.random() - 0.5) * game.shake; cam.rotation.y += (Math.random() - 0.5) * game.shake; game.shake = Math.max(0, game.shake - dt * 0.08); }
      game.T += dt * (24 / (settings.dayLen * 60));
      p.survive(dt, env);
      if (game.state !== 'play'){ renderWorld(); return; }
      // targeting & gathering
      target = LZ.ui.open ? null : findTarget();
      if (gathering){
        gathering.t += dt; LZ.ui.progress(gathering.t / gathering.dur); gatherFx(dt);
        var still = target && target.ref === gathering.tg.ref && target.kind === gathering.tg.kind;
        if (gathering.tg.kind === 'water') still = target && target.kind === 'water';
        if (!still){ gathering = null; LZ.ui.progress(null); }
        else if (gathering.t >= gathering.dur){ var tg = gathering.tg; gathering = null; LZ.ui.progress(null); finishGather(tg); }
      }
      LZ.ui.prompt(LZ.Build.placing ? '' : promptFor(target));
      if (pendingHit){ pendingHit.t -= dt; if (pendingHit.t <= 0){ var ph = pendingHit; pendingHit = null; resolveHit(ph.kind, ph.tl, ph.it); } }
      atkCD -= dt; if (IN.attackHeld && atkCD <= 0 && !LZ.Build.placing) attack();
      // torch burn
      var held = game.inv.slots[game.sel]; if (held && held.id === 'torch'){ held.d -= dt; if (held.d <= 0){ game.inv.slots[game.sel] = null; LZ.ui.notify('torch', 'Факел догорел', 'warn'); LZ.ui.refreshInv(); } }
      LZ.Build.update(cam); LZ.Build.tick(dt, time);
      updateFalling(dt); updateShaking(dt); updateFx(dt);
      LZ.Animals.update(dt, p, game.night, game.q);
      if (LZ.Explore) LZ.Explore.update(dt, p);
      updateLights(time);
      updateSky(dt);
      updateViewModel(dt, time); survivalWarnings();
      if (LZ.input.touch) touchLabels();
      audioEnv(dt, time);
      LZ.ui.hud(dt);
      if (LZ.ui.open === 'struct' && LZ.ui.structRef && LZ.ui.structRef.type === 'campfire' && Math.random() < 0.05) LZ.ui.renderStruct();
      if (LZ.ui.open === 'map' && Math.random() < 0.1) LZ.ui.drawMap();
      respT -= dt; if (respT <= 0){ respT = 5; respawnTick(); discoverTick(); }
      saveT += dt; if (saveT > 60){ saveT = 0; save(false); }
    } else {
      if (game.mp) mpBackground(dt);
      updateSky(0);
    }
    if (game.mp && LZ.Net) LZ.Net.frame(dt);
    renderWorld();
  }
  // multiplayer: while this player is in the pause menu or dead, the shared world keeps living (other players are in it)
  function mpBackground(dt){
    if (game.state !== 'pause' && game.state !== 'dead') return;
    game.T += dt * (24 / (settings.dayLen * 60));
    LZ.Build.tick(dt, time); updateFalling(dt); updateShaking(dt); updateFx(dt);
    LZ.Animals.update(dt, game.player, game.night, game.q);
    respT -= dt; if (respT <= 0){ respT = 5; respawnTick(); }
    updateLights(time);
  }
  function renderWorld(){
    cam.updateMatrixWorld();
    projM.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); frustum.setFromProjectionMatrix(projM);
    LZ.world.update(cam, frustum, game.q);
    renderer.clear();
    renderer.render(scene, cam);
    if (game.state === 'play' || game.state === 'pause'){ renderer.clearDepth(); renderer.render(vmScene, vmCam); }
  }
  document.addEventListener('visibilitychange', function(){ if (document.hidden && game.state === 'play'){ save(false); if (LZ.input.touch) pause(); } else if (document.hidden && game.mp) save(false); });
  window.addEventListener('beforeunload', function(){ if (game.mp){ if (LZ.Net) LZ.Net.beacon(); return; } if (game.state === 'play') save(false); });
  window.addEventListener('pagehide', function(){ if (game.mp && LZ.Net) LZ.Net.beacon(); });
  window.addEventListener('load', boot);
})();
