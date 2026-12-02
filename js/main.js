/* LAST ZONE - game core: boot, loop, day/night, interaction, combat, saving, settings.
   Alpha 3.0: seed-based worlds, doors & bars, building, torches, weather & events, real-time regeneration, save v3 with migration. */
'use strict';
(function(){
  var T = THREE, U = LZ, $ = function(id){ return document.getElementById(id); };
  var SAVE_KEY = 'lastzone_save_v3', OLD_SAVE_KEY = 'lastzone_save_v1', SET_KEY = 'lastzone_settings_v1', LEGACY_SEED = 1337;
  function newSeed(){ var s = (Math.floor(Math.random() * 2147483646) ^ (Date.now() & 0x7fffffff)) >>> 0; return (s % 2147483646) + 1; }
  var QUALITY = {
    verylow: { name: 'Очень низкое', view: 85, lod: 22, small: 22, grass: false, animals: 1, scale: 0.5, cap: 30 },
    low:     { name: 'Низкое', view: 125, lod: 40, small: 36, grass: true, animals: 2, scale: 0.6, cap: 60 },
    medium:  { name: 'Среднее', view: 185, lod: 65, small: 55, grass: true, animals: 2, scale: 0.8, cap: 60 }
  };
  var DEFAULTS = { quality: 'low', scale: 0.6, sens: 1, invert: false, ps1: 1, vol: 0.8, fps: false, touch: 'auto', bob: true, smooth: true, bright: 1, cap: 60, dayLen: 24, fov: 85, dev: false, portraitOk: false };
  var game = LZ.game = { state: 'boot', T: 8, playT: 0, seed: LEGACY_SEED, legacy: true, worldUsed: false, sel: 0, dirty: false, removed: {}, rstate: {}, looted: {}, salvaged: {}, discovered: {}, spawn: { x: 0, z: 0, bed: false }, stats: { crafted: 0, kills: 0 } };
  var renderer, scene, cam, vmScene, vmCam, frustum = new T.Frustum(), projM = new T.Matrix4();
  var settings;

  function loadSettings(){
    try { settings = JSON.parse(localStorage.getItem(SET_KEY)) || {}; } catch (e){ settings = {}; }
    for (var k in DEFAULTS) if (settings[k] === undefined) settings[k] = DEFAULTS[k];
    if (!QUALITY[settings.quality]) settings.quality = 'low';
    if (settings.ps1 === true) settings.ps1 = 1; if (settings.ps1 === false) settings.ps1 = 0; settings.ps1 = +settings.ps1 || 0;
    game.settings = settings;
  }
  function saveSettings(){ try { localStorage.setItem(SET_KEY, JSON.stringify(settings)); } catch (e){} }
  game.applySettings = function(){
    var q = game.q = QUALITY[settings.quality];
    renderer.setPixelRatio(settings.scale);
    resize();
    LZ.U.uSnap.value = [0, 0.5, 0.25][settings.ps1] || 0; LZ.U.uAffine.value = [0, 0.3, 0.8][settings.ps1] || 0; LZ.U.uDither.value = settings.ps1 ? 1 : 0.5;
    cam.far = q.view + 15; cam.updateProjectionMatrix();
    LZ.audio.setVolume(settings.vol);
    var touch = settings.touch === 'on' || (settings.touch === 'auto' && LZ.input.isTouchDevice());
    LZ.input.setTouch(touch);
    $('fps').style.display = settings.fps ? 'block' : 'none';
    if (LZ.Hotbar && LZ.Hotbar.cells.length) LZ.Hotbar.setDiag(settings.dev || /[?&]dev=1/.test(location.search));
    updateRotateGate();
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
    document.body.classList.toggle('portraitok', !!(settings && settings.portraitOk));
    var show = !(settings && settings.portraitOk) && document.body.classList.contains('touch') && document.body.classList.contains('portrait') && document.body.classList.contains('playing');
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
    cam = LZ.cam = new T.PerspectiveCamera(70, 1, 0.1, 200);
    vmScene = new T.Scene(); vmCam = new T.PerspectiveCamera(60, 1, 0.01, 10);
    window.addEventListener('resize', resize); window.addEventListener('orientationchange', function(){ setTimeout(resize, 250); setTimeout(resize, 800); });
    if (window.visualViewport) window.visualViewport.addEventListener('resize', resize);
    LZ.input.init(canvas);
    game.applySettings();
    var steps = [
      ['Текстуры...', function(){ LZ.initTextures(); LZ.buildModels(); LZ.Build.buildModels(); LZ.Animals.buildModels(); }],
      ['Генерация острова...', function(){ var sv = readSave(); game.seed = sv ? sv.seed : newSeed(); game.legacy = sv ? !!sv.legacy : false; game.gen = new LZ.WorldGen(game.seed, { legacy: game.legacy }); }],
      ['Построение мира...', function(){ LZ.world.build(game.gen, scene); LZ.Events.reset(); }],
      ['Интерфейс...', function(){ initFx(); LZ.ui.init(); LZ.ui.drawMapBase(); buildViewModels(); LZ.Animals.initBirds(); initMenus(); }]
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
    game.player = LZ.player = new LZ.Player(); game.inv = new LZ.Inv(30);
    var sp = game.gen.spawn; game.player.spawnAt(sp.x, sp.z, 0);
    LZ.ui.show('loading', false);
    showMenu();
    requestAnimationFrame(loop);
  }

  // ---------- world (re)generation: a new island for a new game, the saved island for «Продолжить» ----------
  // Frees every mesh/collider of the old island first (no leaks between worlds), then builds the new one behind the loading screen.
  function rebuildWorld(seed, legacy, done){
    LZ.ui.closeAll(true); LZ.Build.cancel();
    LZ.ui.show('menu', false); LZ.ui.show('loading', true);
    var steps = [
      ['Очистка мира...', function(){ LZ.Build.load([]); LZ.Animals.clear(); LZ.Events.reset(); falling.length = 0; shaking.length = 0; LZ.world.dispose(); }],
      ['Генерация острова...', function(){ game.seed = seed; game.legacy = !!legacy; game.gen = new LZ.WorldGen(seed, { legacy: !!legacy }); }],
      ['Построение мира...', function(){ LZ.world.build(game.gen, scene); }],
      ['Карта и животные...', function(){ LZ.ui.drawMapBase(); LZ.Animals.initBirds(); game.worldUsed = false; }]
    ];
    var i = 0;
    (function next(){
      if (i >= steps.length){ $('loadBar').style.width = '100%'; LZ.ui.show('loading', false); done(); return; }
      $('loadText').textContent = steps[i][0]; $('loadBar').style.width = (i / steps.length * 100) + '%';
      setTimeout(function(){ try { steps[i][1](); } catch (e){ $('loadText').textContent = 'Ошибка: ' + e.message; console.error(e); return; } i++; next(); }, 30);
    })();
  }
  // ---------- menus ----------
  function hasSave(){ try { return !!(localStorage.getItem(SAVE_KEY) || localStorage.getItem(OLD_SAVE_KEY)); } catch (e){ return false; } }
  function showMenu(){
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
    $('btnNew').onclick = function(){ LZ.audio.init(); if (hasSave() && !confirm('Начать новую игру? Будет создан новый остров, текущее сохранение будет перезаписано.')) return; newGame(); };
    $('btnContinue').onclick = function(){ LZ.audio.init(); var d = readSave(); if (!d) return;
      // the same island is reused only when nothing in it was touched since boot; otherwise it is rebuilt from the seed
      if (d.seed === game.seed && !!d.legacy === !!game.legacy && !game.worldUsed) startGame(d); else rebuildWorld(d.seed, d.legacy, function(){ startGame(d); }); };
    $('btnSettings').onclick = function(){ LZ.audio.init(); openSettings('menu'); };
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
    var I = LZ.ITEMS, h = '<table><tr><th>Предмет</th><th>Материалы</th><th>Где</th><th>Зачем</th></tr>';
    LZ.RECIPES.forEach(function(r){
      var mats = Object.keys(r.req).map(function(k){ return '<span title="' + (LZ.SOURCES[k] || '') + '"><img class="gi" src="' + LZ.icon(k) + '">' + r.req[k] + ' ' + I[k].n + '</span>'; }).join(', ');
      h += '<tr><td><img class="gi" src="' + LZ.icon(r.out) + '"><b>' + I[r.out].n + (r.n > 1 ? ' ×' + r.n : '') + '</b></td><td>' + mats + '</td><td>' + (r.st === 'workbench' ? '🔨 у верстака' : r.st === 'workshop' ? '🛠 у рабочего стола' : r.st === 'fire' ? '🔥 у костра' : 'где угодно') + (r.tool ? ' · ⚒ ' + LZ.ui.toolName(r.tool) : '') + '</td><td>' + I[r.out].d + '</td></tr>';
    });
    h += '</table><h3>Где брать материалы</h3><table>';
    ['wood', 'stick', 'stone', 'leaves', 'fiber', 'scrap', 'berries', 'mushroom', 'meat_raw', 'water_raw', 'resin', 'flint', 'herb', 'cloth', 'nails', 'plank'].forEach(function(k){ if (!I[k] || !LZ.SOURCES[k]) return; h += '<tr><td><img class="gi" src="' + LZ.icon(k) + '">' + I[k].n + '</td><td>' + LZ.SOURCES[k] + '</td></tr>'; });
    $('guideCraft').innerHTML = h + '</table>';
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
    bind('setPs1', 'ps1', function(e){ return +e.value; });
    bind('setFov', 'fov', function(e){ return +e.value; });
    bind('setDay', 'dayLen', function(e){ return +e.value; });
    bind('setFps', 'fps', function(e){ return e.checked; });
    bind('setBob', 'bob', function(e){ return e.checked; });
    bind('setSmooth', 'smooth', function(e){ return e.checked; });
    bind('setDev', 'dev', function(e){ return e.checked; });
    var rg = $('rgPortrait'); if (rg) rg.onclick = function(){ settings.portraitOk = true; saveSettings(); updateRotateGate(); };
    $('setBack').onclick = function(){ LZ.ui.show('settingsPanel', false); if (settingsFrom === 'menu') LZ.ui.show('menu', true); else LZ.ui.show('pausePanel', true); };
    $('setReset').onclick = function(){ for (var k in DEFAULTS) settings[k] = DEFAULTS[k]; syncSettingsUI(); game.applySettings(); saveSettings(); };
  }
  function syncSettingsUI(skipInputs){
    if (!skipInputs){
      $('setQuality').value = settings.quality; $('setScale').value = settings.scale; $('setSens').value = settings.sens; $('setVol').value = settings.vol; $('setBright').value = settings.bright;
      $('setCap').value = settings.cap; $('setTouch').value = settings.touch;
      $('setInvert').checked = settings.invert; $('setPs1').value = settings.ps1; $('setFov').value = settings.fov; $('setDay').value = settings.dayLen; $('setFps').checked = settings.fps; $('setBob').checked = settings.bob; $('setSmooth').checked = settings.smooth; if ($('setDev')) $('setDev').checked = !!settings.dev;
    }
    $('vScale').textContent = Math.round(settings.scale * 100) + '%'; $('vSens').textContent = settings.sens.toFixed(1); $('vVol').textContent = Math.round(settings.vol * 100) + '%';
    $('vFov').textContent = settings.fov + '°';
    $('vBright').textContent = settings.bright.toFixed(1); $('vCap').textContent = settings.cap >= 120 ? 'без ограничения' : settings.cap + ' FPS';
  }

  // ---------- game start / save ----------
  function resetWorldState(){
    // the island itself is always fresh here (built from its seed); only the run state is reset
    game.removed = {}; game.rstate = {}; game.looted = {}; game.salvaged = {}; game.discovered = {};
    LZ.Build.load([]); LZ.Animals.clear(); LZ.Animals.initBirds(); LZ.Events.reset();
  }
  function newGame(){
    // every new game gets a new island (seed-based generation); loading a save returns to the saved island
    rebuildWorld(newSeed(), false, function(){
      resetWorldState();
      var g = game.gen, p = game.player;
      game.T = 8; game.playT = 0; game.sel = 0; game.inv = new LZ.Inv(30); game.stats = { crafted: 0, kills: 0 };
      p.stats = { hp: 100, food: 85, water: 80, energy: 100, stam: 100, temp: 36.6 }; p.dead = false; p.crouch = false; LZ.input.crouch = false;
      game.spawn = { x: g.spawn.x, z: g.spawn.z, bed: false };
      p.spawnAt(g.spawn.x, g.spawn.z, 0);
      game.inv.add('berries', 3);
      startGame(null);
      var pn = (g.pois || []).length;
      LZ.ui.notify(null, 'Вы очнулись на берегу неизвестного острова... (мир №' + game.seed + ')', 'info');
      setTimeout(function(){ LZ.ui.notify(null, 'Соберите ветки, камни и волокно и создайте каменный топор (' + (LZ.input.touch ? '🎒' : 'TAB') + ' → Крафт)', 'info'); }, 2500);
      if (pn) setTimeout(function(){ LZ.ui.notify(null, 'На этом острове ' + pn + ' необычных мест. Ищите записки и следы - они подскажут, где искать', 'info'); }, 6000);
      save(false);
    });
  }
  function startGame(data){
    if (data){ resetWorldState(); applySave(data); }
    game.worldUsed = true;
    LZ.ui.show('menu', false); LZ.ui.show('hud', true); LZ.ui.show('deathPanel', false);
    game.state = 'play'; document.body.classList.add('playing');
    tryLockLandscape(); updateRotateGate();
    LZ.ui.refreshInv(); LZ.ui.hud(0, true);
    LZ.input.lock();
    if (LZ.input.touch) tryFullscreen();
    if (data && data._migrated){ LZ.ui.notify(null, 'Сохранение Alpha 2.x перенесено в формат Alpha 3.0. Ваш остров сохранён без изменений', 'info'); save(false); }
  }
  function tryFullscreen(){ var d = document.documentElement, f = d.requestFullscreen || d.webkitRequestFullscreen; if (f && !document.fullscreenElement){ try { var p = f.call(d); if (p && p.catch) p.catch(function(){}); } catch (e){} } }
  // v3 save first; an Alpha 1.x/2.x save (v1) is migrated on the fly and never deleted (it stays as a backup)
  function readSave(){
    try { var d = JSON.parse(localStorage.getItem(SAVE_KEY)); if (d && d.v === 3 && d.seed) return d; } catch (e){}
    try {
      var o = JSON.parse(localStorage.getItem(OLD_SAVE_KEY));
      if (o && o.v === 1){ o._migrated = true; o.legacy = true; o.seed = LEGACY_SEED; return o; }
    } catch (e2){}
    return null;
  }
  function save(notify){
    if (game.state !== 'play' && game.state !== 'pause') return;
    var p = game.player;
    var d = { v: 3, game: 'LAST ZONE Alpha 3.0', seed: game.seed, legacy: game.legacy, T: game.T, playT: Math.round(game.playT), sel: game.sel,
      p: { x: +p.pos.x.toFixed(2), y: +p.pos.y.toFixed(2), z: +p.pos.z.toFixed(2), yaw: p.yaw, pitch: p.pitch, crouch: p.crouch },
      stats: p.stats, inv: game.inv.slots, structs: LZ.Build.serialize(), removed: game.removed, rstate: game.rstate, looted: game.looted, salvaged: game.salvaged,
      discovered: game.discovered, spawn: game.spawn, gs: game.stats, doors: LZ.Doors.saveWorld(), ev: LZ.Events.save(), time: Date.now() };
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(d)); if (notify) LZ.ui.notify(null, 'Игра сохранена', 'info'); }
    catch (e){ LZ.ui.notify(null, 'Не удалось сохранить: ' + e.message, 'warn'); }
    game.dirty = false; game.saveT = 0;
  }
  game.save = save;
  function applySave(d){
    var g = game.gen, p = game.player;
    game.T = d.T || 8; game.playT = d.playT || 0; game.sel = d.sel || 0; game.inv = new LZ.Inv(30); game.inv.load(d.inv);
    p.stats = d.stats || p.stats; p.dead = false;
    // regeneration timers: v3 stores real play seconds, v1 stored game hours (converted once)
    var rem = d.v === 3 ? (d.removed || {}) : LZ.Regen.migrate(d.removed, game.T, game.playT, g);
    game.removed = {};
    Object.keys(rem).forEach(function(id){ var r = g.res[id]; if (r && !r.gone){ game.removed[id] = rem[id]; LZ.world.setResAlive(r, false); } });
    game.rstate = d.rstate || {};
    game.looted = d.looted || {}; Object.keys(game.looted).forEach(function(id){ var c = g.crates[id]; if (c) LZ.world.setCrateLooted(c); });
    game.salvaged = d.salvaged || {}; game.discovered = d.discovered || {}; game.spawn = d.spawn || { x: g.spawn.x, z: g.spawn.z, bed: false };
    game.stats = d.gs || { crafted: 0, kills: 0 };
    LZ.Build.load(d.structs);
    LZ.Doors.loadWorld(d.doors || {});
    LZ.Events.load(d.ev || null);
    var py = d.p.y;
    p.spawnAt(d.p.x, d.p.z, d.p.yaw); if (py !== undefined && py > p.pos.y - 0.2) p.pos.y = py + 0.05;
    p.pitch = p.tpitch = d.p.pitch || 0; p.crouch = !!d.p.crouch; LZ.input.crouch = p.crouch;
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
    w('food', s.food < 20, 'Вы голодны - съешьте что-нибудь (ягоды, грибы, мясо)');
    w('food0', s.food <= 0, 'Истощение от голода - здоровье падает!');
    w('water', s.water < 20, 'Вас мучает жажда - найдите пресную воду');
    w('water0', s.water <= 0, 'Обезвоживание - здоровье падает!');
    w('cold', s.temp < 35.6, 'Вам холодно - разожгите костёр или укройтесь');
    w('hot', s.temp > 38.2, 'Вы перегреваетесь');
    w('energy', s.energy < 15, 'Вы очень устали - поспите в палатке, кровати или укрытии');
    w('wet', env.wet > 0.6, 'Вы промокли насквозь. Обсохните у огня или под крышей');
  }
  var _tl = {};
  function touchLabels(){
    var it = game.inv.slots[game.sel], def = it ? LZ.ITEMS[it.id] : null, a = '⚔';
    if (LZ.Build.placing) a = '✔'; else if (def && def.use && (def.use.read || def.use.map)) a = '📜'; else if (def && def.use) a = '🍴'; else if (def && def.build) a = '⬇'; else if (def && def.tool && def.tool.kind === 'axe') a = '⚒';
    if (_tl.a !== a){ _tl.a = a; document.getElementById('tAtk').textContent = a; }
    var on = !!target; if (_tl.u !== on){ _tl.u = on; document.getElementById('tUse').classList.toggle('dim', !on); }
  }
  game.die = function(why){
    var p = game.player; if (p.dead) return; p.dead = true;
    game.state = 'dead'; LZ.input.unlock(); LZ.ui.closeAll(true); LZ.Build.cancel();
    $('deathWhy').textContent = 'Причина: ' + (why || 'неизвестно') + ' · Прожито дней: ' + game.day();
    LZ.ui.show('deathPanel', true);
  };
  function respawn(){
    var p = game.player, s = game.spawn;
    // lose half of each resource stack
    game.inv.slots.forEach(function(it, i){ if (it && LZ.ITEMS[it.id].cat === 'res'){ it.n = Math.floor(it.n / 2); if (it.n <= 0) game.inv.slots[i] = null; } });
    p.stats = { hp: 60, food: 50, water: 50, energy: 70, stam: 100, temp: 36.6 }; p.dead = false;
    p.spawnAt(s.x + 1.5, s.z + 1.5, p.yaw);
    LZ.Animals.list.forEach(function(a){ if (a.type === 'wolf') a.state = 'wander'; if (a.type === 'mutant') a.state = 'leave'; });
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
  var SKY = { dayTop: C(0x56789e), dayHor: C(0xb3c0c6), nightTop: C(0x05070d), nightHor: C(0x111821), duskHor: C(0xc28660), duskTop: C(0x3a4464) };
  var _c1 = new T.Color(), _c2 = new T.Color(), _sun = new T.Vector3(), _fr = [0, 0], env = { ambient: 15, fire: 0, shelter: 0, torch: false, wet: 0, wind: 0, rain: 0 };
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
    // soft ambient: brighter nights keep objects readable without breaking PS1 mood
    var amb = U2.uAmb.value; amb.setRGB(0.14, 0.16, 0.22).lerp(_c1.setRGB(0.46, 0.48, 0.52), dayF).lerp(_c1.setRGB(0.48, 0.38, 0.32), dusk * 0.4).multiplyScalar(br);
    U2.uGndAmb.value.setRGB(0.07, 0.07, 0.08).lerp(_c1.setRGB(0.28, 0.26, 0.22), dayF).multiplyScalar(br);
    if (e > -0.05){ U2.uSunDir.value.copy(_sun); U2.uSunCol.value.setRGB(0.88, 0.80, 0.64).multiplyScalar(dayF).lerp(_c1.setRGB(0.72, 0.42, 0.22), dusk * 0.55); }
    else { U2.uSunDir.value.copy(_sun).multiplyScalar(-1); U2.uSunCol.value.setRGB(0.12, 0.14, 0.20).multiplyScalar(br); }
    var fogC = U2.uFogCol.value; fogC.copy(_c2);
    var view = game.q.view, near = view * 0.22, far = view;
    if (!game.night) far = view; else far = view * 0.75;
    // weather: darker sky, denser fog, lightning flashes
    var fr = _fr; fr[0] = near; fr[1] = far; LZ.Events.sky(U2, fr); near = fr[0]; far = fr[1];
    if (p.inCave){ amb.multiplyScalar(0.35); U2.uGndAmb.value.multiplyScalar(0.35); U2.uSunCol.value.multiplyScalar(0.1); fogC.setRGB(0.02, 0.02, 0.02); near = 2; far = 28; }
    if (p.swim && p.pos.y + p.eye < game.gen.water(p.pos.x, p.pos.z).level){ fogC.setRGB(0.1, 0.25, 0.3); near = 0; far = 14; }
    U2.uFogNear.value = near; U2.uFogFar.value = far;
    renderer.setClearColor(fogC);
    // sun & moon sprites
    var W = LZ.world, cp = cam.position;
    W.sun.position.copy(cp).addScaledVector(_sun, 80); W.sun.lookAt(cp); W.sun.visible = e > -0.1;
    W.sunGlow.position.copy(cp).addScaledVector(_sun, 82); W.sunGlow.lookAt(cp); W.sunGlow.visible = W.sun.visible; W.sunGlow.material.opacity = 0.12 + dusk * 0.2;
    W.moon.position.copy(cp).addScaledVector(_sun, -80); W.moon.lookAt(cp); W.moon.visible = e < 0.1;
    W.stars.material.opacity = Math.max(0, 1 - dayF * 2.5) * (p.inCave ? 0 : 1);
    W.sky.visible = !p.inCave;
    // ambient temperature for survival
    env.ambient = U.lerp(6, 21, dayF) - Math.max(0, p.pos.y - 25) * 0.13;
    if (p.inCave) env.ambient = 13; if (p.inHouse) env.ambient += 6;
  }

  // ---------- fire light ----------
  function updateLights(time){
    // two point lights in the shader: the held torch (if any) and the nearest lit fire/torch,
    // or the two nearest placed lights. Never more: cheap on GeForce 9400M-class GPUs and phones.
    var p = game.player, U2 = LZ.U, it = game.inv.slots[game.sel];
    var torch = it && it.id === 'torch' && it.d > 0;
    var fl = 0.85 + Math.sin(time * 13) * 0.08 + Math.sin(time * 29) * 0.05;
    var k = (1 - game.dayF * 0.75), px = p.pos.x, pz = p.pos.z;
    var lights = LZ.Build.lights(), a = null, b = null, da = 1e9, db = 1e9;
    for (var i = 0; i < lights.length; i++){
      var s = lights[i], d = Math.hypot(s.x - px, s.z - pz); if (d > 45) continue;
      if (d < da){ b = a; db = da; a = s; da = d; } else if (d < db){ b = s; db = d; }
    }
    function setL(pos, col, rad, s, mul){
      if (!s){ col.setRGB(0, 0, 0); return; }
      var camp = s.type === 'campfire', f = LZ.Build.flameOffset ? LZ.Build.flameOffset(s) : [s.x, s.y + 0.9, s.z];
      pos.set(f[0], camp ? s.y + 0.9 : f[1] + 0.15, f[2]); col.setRGB(1.0, camp ? 0.55 : 0.6, camp ? 0.2 : 0.25).multiplyScalar((camp ? 1.3 : 1.0) * mul * k); rad.value = camp ? 18 : 11;
    }
    var fl2 = 0.85 + Math.sin(time * 11 + 2) * 0.08 + Math.sin(time * 23) * 0.05;
    if (torch){
      U2.uFirePos.value.set(cam.position.x, cam.position.y + 0.2, cam.position.z); U2.uFireCol.value.setRGB(1.0, 0.6, 0.25).multiplyScalar(1.1 * fl * k); U2.uFireR.value = 13;
      setL(U2.uFire2Pos.value, U2.uFire2Col.value, U2.uFire2R, a, fl2);
    } else {
      setL(U2.uFirePos.value, U2.uFireCol.value, U2.uFireR, a, fl);
      setL(U2.uFire2Pos.value, U2.uFire2Col.value, U2.uFire2R, b, fl2);
    }
    var fire = LZ.Build.nearest(px, pz, 'campfire', 45, true);
    env.torch = torch; env.fireD = 99; env.fire = 0; env.firePan = 0;
    if (fire){
      var d2 = Math.hypot(fire.x - px, fire.z - pz); env.fireD = d2;
      if (d2 < 6) env.fire = 20 * (1 - d2 / 6);
      var ang = Math.atan2(fire.x - px, -(fire.z - pz)), rel = U.angDiff(-p.yaw, ang); env.firePan = Math.sin(rel);
    }
    if (a && a.type !== 'campfire' && da < 1.6) env.fire = Math.max(env.fire, 4);
    var sh = null; LZ.Build.list.forEach(function(s){ var D = LZ.Build.DEFS[s.type]; if (D.warm && Math.hypot(s.x - px, s.z - pz) < 2.8) sh = D; });
    env.shelter = sh ? sh.warm : 0;
  }

  // ---------- stations ----------
  game.stations = function(){
    var p = game.player.pos;
    return { workbench: !!LZ.Build.nearest(p.x, p.z, 'workbench,workshop', 4.5), workshop: !!LZ.Build.nearest(p.x, p.z, 'workshop', 4.5), fire: !!LZ.Build.nearest(p.x, p.z, 'campfire', 4.5, true) };
  };

  // ---------- targeting ----------
  var _dir = new T.Vector3(), near = [];
  var RES_INFO = {
    pine: { y: 1.5, n: 'Сосна' }, oak: { y: 1.5, n: 'Дуб' }, deadtree: { y: 1.5, n: 'Сухое дерево' }, bush: { y: 0.5, n: 'Куст' }, berry: { y: 0.6, n: 'Ягодный куст' },
    rock: { y: 0.15, n: 'Камень' }, boulder: { y: 0.8, n: 'Валун' }, mushroom: { y: 0.2, n: 'Гриб' }, fiber: { y: 0.4, n: 'Волокнистая трава' }, sticks: { y: 0.1, n: 'Ветки' }, scrap: { y: 0.15, n: 'Металлолом' },
    flint: { y: 0.12, n: 'Кремень' }, herb: { y: 0.3, n: 'Целебная трава' }
  };
  var CRATE_N = { stash: 'Тайник', backpack: 'Рюкзак', military: 'Военный ящик', tent: 'Ящик в палатке', forester: 'Сундук лесника', tools: 'Ящик с инструментами', hunter: 'Ящик охотника', survivor: 'Вещи выживших', warehouse: 'Складской ящик', sawmill: 'Ящик лесопилки', research: 'Ящик учёных', village: 'Сундук', cave_rare: 'Старый сундук', cave: 'Ящик', station: 'Контейнер станции', house: 'Ящик' };
  // torch placement spot is computed at most ~7 times per second
  var _ts = null, _tsT = 0;
  function torchSpot(){ var now = performance.now(); if (now - _tsT > 140){ _tsT = now; _ts = LZ.Build.heldTorchSpot(cam); } return _ts; }
  function heldId(){ var it = game.inv.slots[game.sel]; return it ? it.id : null; }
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
      var r = near[i], info = RES_INFO[r.type]; if (!r.alive || r.fallT !== undefined || !info) continue;
      var tall = r.type === 'pine' || r.type === 'oak' || r.type === 'deadtree';
      if (tall) consider('res', r, r.x, 0, r.z, 2.7, info.n, r.y + 0.1, r.y + 4.5 * r.s);
      else if (r.type === 'boulder') consider('res', r, r.x, 0, r.z, 2.4 + r.s, info.n, r.y, r.y + 1.3 * r.s);
      else consider('res', r, r.x, r.y + Math.min(info.y * r.s, eye.y - r.y), r.z, 2.6, info.n);
    }
    var g = game.gen;
    g.crates.forEach(function(c){ if (!c.looted && Math.abs(c.x - p.pos.x) < 4 && Math.abs(c.z - p.pos.z) < 4) consider('crate', c, c.x, c.y + (c.kind === 'backpack' ? 0.25 : 0.5), c.z, 2.4, CRATE_N[c.kind] || 'Ящик'); });
    g.cars.forEach(function(c){ if (!game.salvaged[c.id] && Math.abs(c.x - p.pos.x) < 6 && Math.abs(c.z - p.pos.z) < 6) consider('car', c, c.x, 0, c.z, 3.6, 'Разбитый автомобиль', c.y + 0.3, c.y + 1.6); });
    LZ.Build.list.forEach(function(s){
      if (Math.abs(s.x - p.pos.x) > 5 || Math.abs(s.z - p.pos.z) > 5 || Math.abs(s.y - p.pos.y) > 3.4) return;
      var D = LZ.Build.DEFS[s.type];
      if (D.piece === 'wall' || D.palisade){
        // walls: aim at the closest point of the wall segment, so the whole surface is clickable
        var c = Math.cos(s.rot), sn = Math.sin(s.rot), t = U.clamp((eye.x - s.x) * c - (eye.z - s.z) * sn, -1.3, 1.3);
        consider('struct', s, s.x + t * c, 0, s.z - t * sn, 3.0, D.n, s.y + 0.3, s.y + 2.6);
      } else if (D.piece === 'floor' || D.piece === 'ceiling') return; // floors/ceilings: through the build menu only
      else consider('struct', s, s.x, s.y + (D.onWall ? 0.4 : 0.5), s.z, 3.2, D.n);
    });
    // doors: closed door panels (bar actions, install bar, pass through)
    LZ.Doors.list.forEach(function(d){
      if (Math.abs(d.cx - p.pos.x) > 4 || Math.abs(d.cz - p.pos.z) > 4 || Math.abs(d.ang) > 0.35 || Math.abs(d.y - p.pos.y) > 2) return;
      consider('door', d, d.cx, 0, d.cz, 2.6, 'Дверь', d.y + 0.2, d.y + d.h - 0.2);
    });
    // random finds
    LZ.Events.list().forEach(function(f){ if (!f.taken && Math.abs(f.x - p.pos.x) < 4 && Math.abs(f.z - p.pos.z) < 4) consider('find', f, f.x, f.y + 0.2, f.z, 2.6, LZ.Events.FIND[f.kind].n); });
    LZ.Animals.list.forEach(function(a){ if (a.dead && Math.abs(a.x - p.pos.x) < 4 && Math.abs(a.z - p.pos.z) < 4) consider('carcass', a, a.x, a.y + 0.3, a.z, 2.6, 'Туша: ' + a.def.name); });
    if (!best){
      // water: march along view ray
      for (var t = 0.5; t < 4.5; t += 0.25){
        var x = eye.x + _dir.x * t, y = eye.y + _dir.y * t, z = eye.z + _dir.z * t, w = g.water(x, z);
        if (w.level > -900 && y <= w.level + 0.05 && w.level > g.h(x, z)){ best = { kind: 'water', fresh: w.fresh, label: w.fresh ? 'Пресная вода' : 'Морская вода' }; break; }
        if (y < g.h(x, z)) break;
      }
      if (!best && p.swim) best = { kind: 'water', fresh: g.water(p.pos.x, p.pos.z).fresh, label: 'Вода' };
    }
    // holding a torch and looking at free ground or a wall: offer to put it there
    if (!best){ var held = game.inv.slots[game.sel]; if (held && held.id === 'torch'){ var sp = torchSpot(); if (sp && sp.kind) best = { kind: 'torchspot', spot: sp, label: sp.kind === 'torch_wall' ? 'Стена' : 'Земля' }; } }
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
        if (r.type === 'pine' || r.type === 'oak' || r.type === 'deadtree'){
          var s = game.rstate[r.id], max = RES[r.type].hp, hp = s ? s.hp : max, tw = s ? s.tw : RES[r.type].tw;
          return tg.label + ' ' + bar(hp, max) + '<br>' + (axe ? A + ' Рубить' : '<span class="muted">рубить можно только топором</span>') + (tw > 0 ? ' · ' + E + ' Обломать ветки (' + tw + ')' : '');
        }
        if (r.type === 'boulder'){
          var sb = game.rstate[r.id], ch = sb ? sb.ch : RES.boulder.ch;
          if (ch <= 0) return tg.label + '<br><span class="muted">истощён</span>';
          return tg.label + ' ' + bar(ch, RES.boulder.ch) + '<br>' + (axe || (tl && tl.t.kind === 'pick') ? A + ' Отбить камень' : '<span class="muted">нужна кирка или топор, чтобы отбить камень</span>');
        }
        if (r.type === 'berry') return tg.label + '<br>' + E + ' Собрать ягоды';
        return tg.label + '<br>' + E + ' Собрать';
      case 'crate': return tg.label + '<br>' + E + ' Обыскать';
      case 'find': return tg.label + '<br>' + E + ' ' + LZ.Events.FIND[tg.ref.kind].act;
      case 'torchspot': return (tg.spot.kind === 'torch_wall' ? 'Повесить факел на стену' : 'Поставить факел на землю') + '<br>' + E + ' Установить факел';
      case 'door':
        var d = tg.ref, D = LZ.Doors, side = D.sideOf(d, game.player.pos.x, game.player.pos.z), stick = heldId() === 'stick';
        var hd = 'Дверь' + (d.bar ? (d.bar === 2 ? ' · <b>заперта на засов</b>' : ' · засов открыт') : ' · не заперта');
        if (d.bar){
          if (side === d.side) return hd + '<br>' + E + (d.bar === 2 ? ' Открыть засов' : ' Закрыть засов') + (stick ? '<br><span class="muted">засов уже установлен</span>' : '');
          return hd + '<br>' + (d.bar === 2 ? '<span class="muted">заперто с другой стороны</span>' : E + ' Пройти');
        }
        if (stick) return hd + '<br>' + E + ' Установить засов из палки';
        return hd + '<br>' + E + ' Пройти' + '<br><span class="muted">нужен засов? возьмите палку в руки</span>';
      case 'car': return tg.label + '<br>' + E + ' Разобрать на металл';
      case 'struct': var SD = LZ.Build.DEFS[tg.ref.type]; return tg.label + '<br>' + E + (SD.inv ? ' Открыть' : (SD.piece === 'wall' || SD.palisade) ? ' Действия со стеной' : ' Взаимодействовать');
      case 'carcass': return tg.label + '<br>' + E + ' Разделать';
      case 'water': return tg.label + '<br>' + E + (game.inv.count('flask') && tg.fresh ? ' Набрать во флягу' : ' Пить');
    }
    return '';
  }

  // ---------- loot tables per container kind (Alpha 2 kinds unchanged, Alpha 3.0 kinds added) ----------
  var LOOT = {
    military: [['canned', 1, 2], ['bandage', 1, 2], ['scrap', 2, 4], ['water_c', 1, 2], ['medkit', 0, 1]],
    house: [['canned', 1, 1], ['water_c', 1, 1], ['flask', 0, 1], ['torch', 1, 1], ['stick', 2, 4]],
    cave: [['scrap', 3, 5], ['medkit', 1, 1], ['canned', 1, 2], ['axe_metal', 0, 1]],
    stash: [['canned', 1, 1], ['bandage', 1, 1], ['water_c', 1, 1], ['scrap', 1, 2]],
    tent: [['canned', 0, 1], ['bandage', 1, 1], ['cloth', 1, 2], ['rope', 0, 1], ['water_c', 0, 1]],
    backpack: [['canned', 0, 1], ['bandage', 1, 2], ['cloth', 0, 1], ['torch', 0, 1], ['water_c', 0, 1]],
    forester: [['axe_stone', 0, 1], ['rope', 1, 2], ['plank', 2, 4], ['resin', 1, 2], ['jerky', 1, 2]],
    tools: [['hammer', 0, 1], ['nails', 3, 6], ['pick_stone', 0, 1], ['rope', 1, 1], ['scrap', 1, 2]],
    hunter: [['jerky', 1, 3], ['spear', 0, 1], ['rope', 1, 1], ['cloth', 0, 1], ['herb', 0, 2]],
    survivor: [['canned', 0, 1], ['note', 1, 1], ['bandage', 0, 2], ['cloth', 1, 1], ['nails', 0, 3]],
    warehouse: [['nails', 4, 8], ['plank', 3, 6], ['rope', 1, 2], ['scrap', 2, 4], ['canned', 0, 2]],
    sawmill: [['plank', 4, 8], ['nails', 2, 5], ['resin', 1, 2], ['hammer', 0, 1]],
    research: [['medkit', 1, 1], ['herbal', 0, 1], ['old_map', 0, 1], ['scrap', 2, 3], ['water_c', 1, 2]],
    village: [['canned', 0, 1], ['cloth', 1, 2], ['flask', 0, 1], ['nails', 1, 3], ['stick', 1, 3]],
    cave_rare: [['flint', 2, 3], ['pick_metal', 0, 1], ['medkit', 0, 1], ['scrap', 3, 5], ['old_map', 0, 1]],
    station: [['medkit', 0, 1], ['canned', 1, 2], ['water_c', 1, 2], ['scrap', 2, 4], ['nails', 1, 3]]
  };
  // ---------- resources: finite stock per object ----------
  var gathering = null, target = null;
  function rnd(a, b){ return a + Math.floor(Math.random() * (b - a + 1)); }
  game.give = function(id, n){ give(id, n); };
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
    boulder: { ch: 5, regrow: 96, n: 'Валун' }, rock: { regrow: 48 }, bush: { regrow: 36 }, berry: { regrow: 30 }, mushroom: { regrow: 36 }, fiber: { regrow: 30 }, sticks: { regrow: 30 }, scrap: { regrow: 168 }, flint: { regrow: 240 }, herb: { regrow: 120 }
  };
  LZ.RES = RES;
  function rs(r){
    var s = game.rstate[r.id];
    if (!s){ var d = RES[r.type] || {}; s = game.rstate[r.id] = { hp: d.hp || 0, tw: d.tw || 0, ch: d.ch || 0 }; }
    return s;
  }
  // the gathered object remembers its spot; it comes back after a real-time timer (see js/regen.js)
  function removeRes(r){ game.removed[r.id] = game.playT + LZ.Regen.dur(r.type); LZ.world.setResAlive(r, false); }
  // a building placed over small resources clears them without loot
  game.removeResQuiet = function(r){ if (r && r.alive && !r.gone){ removeRes(r); game.dirty = true; } };
  function startGather(tg){
    var dur = 0.7;
    if (tg.kind === 'car') dur = 2.2; else if (tg.kind === 'crate') dur = 1.1; else if (tg.kind === 'carcass') dur = 1.8; else if (tg.kind === 'water') dur = 0.9;
    else if (tg.kind === 'res' && (tg.ref.type === 'berry' || tg.ref.type === 'fiber' || tg.ref.type === 'bush')) dur = 0.9;
    gathering = { tg: tg, t: 0, dur: dur, fx: 0 };
  }
  // small object reaction during gathering (bush shakes, crate rattles)
  function gatherFx(dt){
    var tg = gathering.tg; gathering.fx -= dt;
    if (gathering.fx > 0) return; gathering.fx = 0.22;
    if (tg.kind === 'res'){
      var r = tg.ref, col = { bush: 0x55703f, berry: 0x55703f, fiber: 0x9a9f62, sticks: 0x6b4a2c, rock: 0x8a8780, mushroom: 0xe8dcc0, scrap: 0x7a6a5a, pine: 0x3a5a34, oak: 0x55723a, deadtree: 0x6e6052 }[r.type] || 0x888888;
      var hy = (r.type === 'pine' || r.type === 'oak') ? 2.2 : 0.4;
      game.burst(r.x, r.y + hy, r.z, col, 3, 1.2, 1.5, hy > 1 ? 3 : 9);
      if (r.type === 'pine' || r.type === 'oak' || r.type === 'deadtree' || r.type === 'bush' || r.type === 'berry') shakeRes(r, 0.06);
      LZ.audio.sfx(r.type === 'rock' ? 'stone' : (r.type === 'scrap' ? 'metal' : 'rustle'), r.x, r.y + hy, r.z);
    } else if (tg.kind === 'car' || tg.kind === 'crate'){ LZ.audio.sfx('metal', tg.ref.x, tg.ref.y + 0.8, tg.ref.z); game.burst(tg.ref.x, tg.ref.y + 0.8, tg.ref.z, 0x8a6a4a, 2, 1.5, 2); }
    else if (tg.kind === 'carcass'){ game.burst(tg.ref.x, tg.ref.y + 0.3, tg.ref.z, 0x8a2020, 2, 1, 1.5); }
  }
  function finishGather(tg){
    var p = game.player;
    if (tg.kind === 'res'){
      var r = tg.ref;
      switch (r.type){
        case 'berry': give('berries', rnd(3, 5)); LZ.audio.sfx('pickup', r.x, r.y + 0.5, r.z); removeRes(r); break;
        case 'bush': give('leaves', rnd(2, 4)); give('stick', rnd(1, 2)); LZ.audio.sfx('pickup', r.x, r.y + 0.5, r.z); removeRes(r); break;
        case 'mushroom': give('mushroom', rnd(1, 2)); LZ.audio.sfx('pickup', r.x, r.y, r.z); removeRes(r); break;
        case 'fiber': give('fiber', rnd(2, 3)); LZ.audio.sfx('pickup', r.x, r.y, r.z); removeRes(r); break;
        case 'sticks': give('stick', rnd(2, 4)); LZ.audio.sfx('pickup', r.x, r.y, r.z); removeRes(r); break;
        case 'rock': give('stone', rnd(2, 3)); LZ.audio.sfx('stone', r.x, r.y, r.z); removeRes(r); break;
        case 'scrap': give('scrap', rnd(1, 3)); LZ.audio.sfx('metal', r.x, r.y, r.z); removeRes(r); break;
        case 'flint': give('flint', 1); if (Math.random() < 0.4) give('stone', 1); LZ.audio.sfx('stone', r.x, r.y, r.z); removeRes(r); break;
        case 'herb': give('herb', rnd(1, 2)); LZ.audio.sfx('pickup', r.x, r.y, r.z); removeRes(r); break;
        case 'pine': case 'oak': case 'deadtree':
          var s = rs(r);
          if (s.tw > 0){ s.tw--; give('stick', 1); if (r.type !== 'deadtree') give('leaves', 1); LZ.audio.sfx('pickup', r.x, r.y + 2, r.z); game.dirty = true; }
          else LZ.ui.notify(null, 'Нижние ветки уже обломаны. Чтобы получить древесину, рубите топором', 'warn');
          break;
        case 'boulder': LZ.ui.notify(null, 'Валун можно разбить только киркой или топором (удар)', 'warn'); break;
        default: removeRes(r); break;
      }
    } else if (tg.kind === 'crate'){
      var c = tg.ref, loot = LOOT[c.kind] || LOOT.house;
      var any = false;
      loot.forEach(function(l){ var n = rnd(l[1], l[2]); if (n > 0 && LZ.ITEMS[l[0]]){ give(l[0], n); any = true; } });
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
      else { p.stats.water = Math.max(0, p.stats.water - 5); LZ.audio.sfx('splash'); LZ.ui.notify(null, 'Солёная вода! Жажда только усилилась', 'warn'); }
    }
  }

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
      case 'hotbar': LZ.Hotbar.select(arg, 'key'); break;
      case 'wheel': LZ.Hotbar.select((game.sel + arg + 6) % 6, 'wheel'); break;
      case 'use': if (game.inv.slots[game.sel]) game.consume(game.sel); break;
      case 'interact':
        if (LZ.ui.open){ if (LZ.ui.open !== 'inv') LZ.ui.closeAll(); return; }
        if (gathering || !target) return;
        if (target.kind === 'struct'){
          var SD = LZ.Build.DEFS[target.ref.type];
          if (SD.inv && !SD.sleep) LZ.ui.openStorage(target.ref); else LZ.ui.openStruct(target.ref);
          return;
        }
        if (target.kind === 'door'){ doorInteract(target.ref); return; }
        if (target.kind === 'torchspot'){ if (LZ.Build.placeHeldTorch(cam, game.sel)){ _tsT = 0; vm.consumeT = 0; } return; }
        if (target.kind === 'find'){ LZ.Events.take(target.ref, give); LZ.ui.refreshInv(); return; }
        startGather(target);
        break;
      case 'attack': attack(); break;
    }
  };
  // ---------- doors: bar from a held stick, bar toggle, pass through ----------
  function doorInteract(d){
    var D = LZ.Doors, p = game.player, side = D.sideOf(d, p.pos.x, p.pos.z), held = game.inv.slots[game.sel];
    var stick = held && held.id === 'stick';
    if (!d.bar && stick){
      // the stick in the hands becomes the bar of this door: one stick = one bar, one bar per door
      if (!D.isClosed(d)){ LZ.ui.notify(null, 'Сначала дайте двери закрыться', 'warn'); return; }
      held.n--; if (held.n <= 0) game.inv.slots[game.sel] = null;
      D.installBar(d, side); LZ.ui.notify('stick', 'Палка превратилась в засов. Засов открыт - нажмите взаимодействие ещё раз, чтобы запереть', 'info');
      LZ.ui.refreshInv(); game.dirty = true; return;
    }
    if (d.bar){
      if (side !== d.side){
        if (d.bar === 2){ LZ.audio.sfx('knock', d.cx, d.y + 1, d.cz); LZ.ui.notify(null, 'Дверь заперта на засов с другой стороны', 'warn'); return; }
        passDoor(d, side); return;
      }
      if (stick) LZ.ui.notify(null, 'На этой двери уже есть засов', 'info');
      var r = D.toggleBar(d);
      if (r === 'open'){ LZ.ui.notify(null, 'Дверь ещё открыта - засов не задвинуть', 'warn'); return; }
      LZ.ui.notify(null, r === 'locked' ? 'Засов задвинут: дверь заперта. Никто не откроет её снаружи' : 'Засов отодвинут: дверь снова открывается', 'info');
      game.dirty = true; return;
    }
    passDoor(d, side);
  }
  // short transition through a doorway (the door swings open, the screen dims, the player is on the other side)
  function passDoor(d, side){
    var p = game.player;
    if (!LZ.Doors.request(d, p.pos.x, p.pos.z)) return;
    var tx = d.cx - d.nx * side * 1.05, tz = d.cz - d.nz * side * 1.05;
    var ty = LZ.world.groundAt(tx, tz, d.y + 0.6);
    var blocked = LZ.Col.overlapBox(tx, tz, 0.3, 0.3, 0, ty + 0.2, ty + 1.7, function(c){ return c.door === d; }, 0.01);
    if (blocked){ LZ.ui.notify(null, 'Проход загорожен', 'warn'); return; }
    LZ.ui.fade('', function(){ p.pos.set(tx, ty + 0.02, tz); p.vel.set(0, 0, 0); p.tyaw = Math.atan2(d.nx * side, d.nz * side); if (game.state === 'play' && !LZ.input.touch) LZ.input.lock(); });
  }
  game.consume = function(i){
    var it = game.inv.slots[i]; if (!it) return;
    var def = LZ.ITEMS[it.id], p = game.player, st = p.stats;
    if (def.build){ LZ.ui.closeAll(true); LZ.Build.start(i); return; }
    if (!def.use) return;
    var u = def.use;
    if (u.read || u.map){
      // notes and old maps reveal unknown places on the map
      var n = u.map ? 4 : 1, found = [];
      for (var k = 0; k < n; k++){ var c = LZ.Events.revealPlace(); if (c) found.push(c.name); }
      LZ.ui.notify(it.id, found.length ? (u.map ? 'Старая карта: на вашей карте отмечены места - ' : 'В записке описано место: ') + found.join(', ') : 'Ничего нового: все места уже известны', 'info');
      LZ.audio.sfx('loot');
      it.n--; if (it.n <= 0) game.inv.slots[i] = null; game.dirty = true; LZ.ui.refreshInv(); return;
    }
    if (u.hunger) st.food = Math.min(100, st.food + u.hunger);
    if (u.thirst) st.water = Math.min(100, st.water + u.thirst);
    if (u.hp) st.hp = Math.min(100, st.hp + u.hp);
    LZ.audio.sfx(def.cat === 'med' ? 'craft' : (u.thirst > (u.hunger || 0) ? 'drink' : 'eat'));
    LZ.ui.notify(it.id, (def.cat === 'med' ? 'Применено: ' : 'Съедено: ') + def.n);
    it.n--; if (it.n <= 0) game.inv.slots[i] = null;
    if (u.risk && Math.random() < u.risk[0]){ p.damage(-u.risk[1], 'Отравление'); st.food = Math.max(0, st.food - 5); LZ.ui.notify(null, u.risk[2], 'warn'); }
    vm.consumeT = 0; game.dirty = true; LZ.ui.refreshInv();
  };
  var SWING = { axe: 0.58, spear: 0.5, torch: 0.45, fist: 0.4, pick: 0.62, hammer: 0.5 };
  function attack(){
    if (LZ.ui.open || atkCD > 0 || gathering || vm.switchT < 1) return;
    var p = game.player;
    if (LZ.Build.placing){ LZ.Build.place(); atkCD = 0.3; return; }
    var it = game.inv.slots[game.sel], def = it ? LZ.ITEMS[it.id] : null;
    if (def && (def.use || def.build)){ game.consume(game.sel); atkCD = 0.75; return; }
    var tl = def && def.tool ? def.tool : null, kind = tl ? tl.kind : 'fist';
    if (kind === 'flask'){ kind = 'fist'; tl = null; }
    if (kind === 'hammer'){ kind = 'fist'; }
    if (p.stats.stam < 4){ atkCD = 0.6; LZ.ui.notify(null, 'Вы слишком устали для удара', 'warn'); return; }
    p.stats.stam -= kind === 'axe' || kind === 'pick' ? 5 : 4;
    var dur = SWING[kind] || 0.45;
    atkCD = dur + 0.04; vm.startSwing(kind, dur);
    LZ.audio.sfx('swing');
    pendingHit = { t: dur * 0.46, kind: kind, tl: tl, it: it };
  }
  game.wearTool = function(kind, n){ var t = game.inv.findTool(kind); if (t) wear(t, n); };
  function wear(it, n){
    if (!it || it.d === undefined) return;
    it.d -= n;
    if (it.d <= 0){ var i = game.inv.slots.indexOf(it); if (i >= 0) game.inv.slots[i] = null; LZ.ui.notify(it.id, LZ.ITEMS[it.id].n + ' сломался!', 'warn'); LZ.audio.sfx('break'); }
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
      if (r.type === 'pine' || r.type === 'oak' || r.type === 'deadtree'){
        if (kind !== 'axe'){ LZ.audio.sfx('thud', r.x, r.y + 1, r.z); shakeRes(r, 0.015); LZ.ui.notify(null, 'Без топора дерево не срубить. Создайте каменный топор (Крафт)', 'warn'); return; }
        var s = rs(r); s.hp = Math.max(0, s.hp - tl.chop); game.dirty = true;
        LZ.audio.sfx('chop', r.x, r.y + 1.2, r.z); wear(it, 1); game.shake = 0.018;
        shakeRes(r, 0.05 + 0.02 * tl.chop);
        game.burst(hx, hy, hz, 0xc8a070, 6, 3, 2.5); game.burst(r.x, r.y + 3.5 * r.s, r.z, r.type === 'oak' ? 0x55723a : 0x3a5a34, r.type === 'deadtree' ? 0 : 4, 2, 0.5, 2);
        if (s.hp <= 0) fellTree(r);
        return;
      }
      if (r.type === 'boulder'){
        var sb = rs(r);
        if (kind !== 'axe' && kind !== 'pick'){ LZ.audio.sfx('thud', r.x, r.y + 0.5, r.z); LZ.ui.notify(null, 'Нужна кирка или топор, чтобы отбить камень', 'warn'); return; }
        LZ.audio.sfx('stone', r.x, r.y + 0.5, r.z); game.shake = 0.015;
        game.burst(hx, hy, hz, 0x9a978e, 6, 3, 2.5); game.burst(hx, hy, hz, 0xffe0a0, 2, 4, 2);
        if (sb.ch > 0){ wear(it, kind === 'pick' ? 1 : 2); sb.ch--; give('stone', kind === 'pick' ? (tl.mine || 2) : 1); if (kind === 'pick' && Math.random() < (tl.mine >= 3 ? 0.3 : 0.18)) give('flint', 1); if (sb.ch === 0){ sb.t = game.T + RES.boulder.regrow; LZ.ui.notify(null, 'Валун истощён. Камень здесь появится нескоро', 'info'); } game.dirty = true; }
        else LZ.ui.notify(null, 'С этого валуна больше нечего отбить', 'warn');
        return;
      }
    }
  }
  var falling = [];
  function fellTree(r){
    var p = game.player;
    r.tilt = 0; r.fallT = 0.001; r.fallDir = Math.atan2(r.z - p.pos.z, r.x - p.pos.x) - Math.PI / 2; // falls away from the player
    if (r.col) LZ.Col.remove(r.col);
    falling.push(r); LZ.audio.sfx('treefall', r.x, r.y + 2, r.z);
    LZ.ui.notify(null, (RES[r.type] ? RES[r.type].n : 'Дерево') + ' падает!', 'info');
  }
  function updateFalling(dt){
    for (var i = falling.length - 1; i >= 0; i--){
      var r = falling[i]; r.fallV = (r.fallV || 0.15) + dt * 2.4; r.fallT += r.fallV * dt;
      if (r.fallT >= Math.PI / 2 - 0.05){
        // impact: dust + leaves, then the trunk is gone and a stump stays
        var tx = r.x + Math.cos(r.fallDir + Math.PI / 2) * 3 * r.s, tz = r.z + Math.sin(r.fallDir + Math.PI / 2) * 3 * r.s;
        game.burst(r.x, r.y + 0.5, r.z, 0x8a7a60, 10, 4, 1.5); game.burst(tx, r.y + 1, tz, r.type === 'oak' ? 0x55723a : 0x3a5a34, 12, 5, 2, 4);
        delete r.fallT; r.fallV = 0; falling.splice(i, 1); removeRes(r); delete game.rstate[r.id];
        if (r.type === 'deadtree'){ give('wood', rnd(1, 2)); give('stick', rnd(2, 3)); }
        else { give('wood', r.type === 'oak' ? rnd(5, 6) : rnd(3, 4)); give('stick', rnd(1, 2)); give('leaves', rnd(2, 3)); if (r.type === 'pine') give('resin', rnd(1, 2)); }
        LZ.audio.sfx('treeland', r.x, r.y, r.z); game.shake = 0.02;
      } else LZ.world.refreshRes(r);
    }
  }
  function respawnTick(){
    // natural resources: real-time regeneration with distance, view, limit and free-space checks (js/regen.js)
    LZ.Regen.tick(game, cam);
    for (var k in game.rstate){ var s = game.rstate[k]; if (s.t && game.T >= s.t) delete game.rstate[k]; }
  }

  game.structAction = function(s, a){
    var inv = game.inv, p = game.player, ui = LZ.ui;
    if (a === 'stick' || a === 'wood'){
      if (!inv.count(a)){ ui.notify(null, 'Нет: ' + LZ.ITEMS[a].n, 'warn'); return; }
      inv.remove(a, 1); var was = s.fuel > 0; s.fuel = Math.min(600, s.fuel + (a === 'stick' ? 60 : 150)); LZ.audio.sfx('ignite', s.x, s.y, s.z);
      if (!was) ui.notify('kit_campfire', 'Костёр разожжён');
      ui.refreshInv(); ui.renderStruct(); game.dirty = true; return;
    }
    if (a === 'cook'){ ui.openInv('craft', 'fire'); return; }
    if (a === 'open_door' || a === 'open_window'){
      var ns = LZ.Build.makeOpening(s, a === 'open_door' ? 'door' : 'window');
      if (!ns){ ui.notify(null, 'В этой стене уже есть проём', 'warn'); return; }
      LZ.audio.sfx('build', s.x, s.y + 1, s.z);
      ui.notify(null, a === 'open_door' ? 'Дверной проём готов. Вставьте в него деревянную дверь' : 'Оконный проём готов: смотреть можно, пролезть нельзя', 'info');
      ui.openStruct(ns); game.dirty = true; return;
    }
    if (a === 'insert_door'){
      if (s.doorEnt) return;
      if (!inv.count('kit_door')){ ui.notify(null, 'Нужна деревянная дверь (крафт у верстака: доски, гвозди, молоток)', 'warn'); return; }
      inv.remove('kit_door', 1); LZ.Build.attachDoor(s, null); LZ.audio.sfx('build', s.x, s.y + 1, s.z);
      ui.notify('kit_door', 'Дверь вставлена в проём. Засов: палка в руках + взаимодействие с дверью', 'info');
      ui.refreshInv(); ui.renderStruct(); game.dirty = true; return;
    }
    if (a === 'torch_fuel'){
      if (!inv.count('resin')){ ui.notify(null, 'Нужна смола (её дают срубленные сосны)', 'warn'); return; }
      inv.remove('resin', 1); var was2 = s.fuel > 0; s.fuel = Math.min(1800, (s.fuel || 0) + 600); LZ.audio.sfx('ignite', s.x, s.y + 1, s.z);
      if (!was2) ui.notify('torch', 'Факел снова горит'); ui.refreshInv(); ui.renderStruct(); game.dirty = true; return;
    }
    if (a === 'torch_take'){
      var tr = LZ.Build.takeTorch(s);
      if (tr === 'full'){ ui.notify(null, 'Инвентарь полон', 'warn'); return; }
      ui.notify('torch', tr === 'burnt' ? 'Факел догорел и рассыпался' : 'Факел снят'); ui.closeAll(); ui.refreshInv(); game.dirty = true; return;
    }
    if (a === 'bench'){ ui.openInv('craft'); return; }
    if (a === 'open'){ ui.openStorage(s); return; }
    if (a === 'sleep' || a === 'rest'){
      if (a === 'sleep' && p.stats.energy > 85 && !game.night){ ui.notify(null, 'Вы не устали. Спать можно ночью или при низкой энергии.', 'warn'); return; }
      var wolves = LZ.Animals.list.some(function(w){ return (w.type === 'wolf' || w.type === 'mutant') && !w.dead && (w.state === 'chase' || w.state === 'stalk'); });
      if (wolves){ ui.notify(null, 'Невозможно спать - рядом враги!', 'warn'); return; }
      var hour = game.T % 24, add = 2;
      if (a === 'sleep') add = hour >= 7 ? (24 - hour) + 7 : 7 - hour;
      var def = LZ.Build.DEFS[s.type];
      ui.closeAll(true); LZ.audio.sfx('sleep');
      ui.fade(a === 'sleep' ? 'Вы спите...' : 'Отдых...', function(){
        game.T += add; var st = p.stats;
        st.energy = Math.min(100, st.energy + (a === 'sleep' ? def.sleep : add * 8));
        st.food = Math.max(0, st.food - add * 1.6); st.water = Math.max(0, st.water - add * 2.2); st.stam = 100; st.temp = 36.6;
        if (st.food > 20 && st.water > 20) st.hp = Math.min(100, st.hp + add * 3);
        game.spawn = { x: s.x, z: s.z, bed: true }; ui.notify(null, 'Точка возрождения установлена', 'info');
        LZ.Build.list.forEach(function(f){ if (f.type === 'campfire') f.fuel = Math.max(0, f.fuel - add * 60); });
        respawnTick(); save(false); if (game.state === 'play') LZ.input.lock();
      });
      return;
    }
    if (a === 'take'){
      if (s.inv && s.inv.slots.some(function(x){ return x; })){ ui.notify(null, 'Сначала опустошите хранилище', 'warn'); return; }
      var SDef = LZ.Build.DEFS[s.type], kit = SDef.kit;
      if (SDef.light && s.fromHand){ var t2 = LZ.Build.takeTorch(s); if (t2 === 'full') ui.notify(null, 'Инвентарь полон', 'warn'); else { ui.closeAll(); ui.refreshInv(); game.dirty = true; } return; }
      if (s.doorEnt && LZ.Doors.isClosed(s.doorEnt) === false){ ui.notify(null, 'Сначала закройте дверь', 'warn'); return; }
      if (inv.add(kit, 1) > 0){ ui.notify(null, 'Инвентарь полон', 'warn'); return; }
      if (s.doorEnt) inv.add('kit_door', 1); // the door comes back too (a bar turns back into a stick)
      if (s.doorEnt && s.doorEnt.bar) inv.add('stick', 1);
      LZ.Build.remove(s); if (LZ.Build.refreshPosts) LZ.Build.refreshPosts(); ui.notify(kit, 'Разобрано: ' + LZ.ITEMS[kit].n); ui.closeAll(); ui.refreshInv(); game.dirty = true;
    }
  };

  // ---------- discovery ----------
  function discoverTick(){
    var g = game.gen, p = game.player.pos, D = game.discovered;
    function chk(key, x, z, r, name){ if (!D[key] && Math.hypot(x - p.x, z - p.z) < r){ D[key] = 1; LZ.ui.notify(null, 'Обнаружено: ' + name, 'info'); game.dirty = true; } }
    chk('camp', g.camp.x, g.camp.z, 45, g.camp.kind === 'station' ? 'заброшенная исследовательская станция' : 'заброшенный военный лагерь');
    (g.pois || []).forEach(function(pi){ chk('poi' + pi.id, pi.x, pi.z, (pi.r || 12) + 14, g.poiName(pi.kind)); });
    g.houses.forEach(function(h, i){ chk('house' + i, h.x, h.z, 25, 'заброшенный дом'); });
    g.caves.forEach(function(c, i){ chk('cave' + i, c.x, c.z, 20, 'пещера'); });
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
    aEnv.rain = env.rain || 0; aEnv.roofed = !!p.inHouse; aEnv.windBoost = (env.wind || 0) > 0.5 || LZ.Events.windK() > 0.5;
    aEnv.night = game.night; aEnv.cave = p.inCave; aEnv.time = time; aEnv.yaw = p.yaw; aEnv.fireD = env.fireD; aEnv.firePan = env.firePan;
    LZ.audio.update(dt, cam, aEnv);
  }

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
      game.T += dt * (24 / (settings.dayLen * 60)); game.playT += dt;
      LZ.Doors.update(dt, p);
      LZ.Events.apply(dt, env, p);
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
      updateLights(time);
      updateSky(dt);
      updateViewModel(dt, time); survivalWarnings();
      if (LZ.input.touch) touchLabels();
      audioEnv(dt, time);
      LZ.ui.hud(dt);
      if (LZ.ui.open === 'struct' && LZ.ui.structRef && LZ.ui.structRef.type === 'campfire' && Math.random() < 0.05) LZ.ui.renderStruct();
      if (LZ.ui.open === 'map' && Math.random() < 0.1) LZ.ui.drawMap();
      respT -= dt; if (respT <= 0){ respT = 5; respawnTick(); discoverTick(); LZ.Events.tick(5, p); }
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
