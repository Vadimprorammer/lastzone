/* LAST ZONE - input: keyboard + mouse (pointer lock) + touch (joystick, look area, buttons) */
'use strict';
(function(){
  var IN = LZ.input = { keys: {}, mx: 0, mz: 0, run: false, jump: false, crouch: false, lookX: 0, lookY: 0, attackHeld: false, touch: false, runToggle: false };
  var act = function(name, arg){ if (LZ.game && LZ.game.action) LZ.game.action(name, arg); };
  IN.isTouchDevice = function(){ return ('ontouchstart' in window) || (navigator.maxTouchPoints > 0 && window.matchMedia && window.matchMedia('(pointer: coarse)').matches); };
  IN.init = function(canvas){
    // ---- keyboard ----
    window.addEventListener('keydown', function(e){
      var k = e.code || e.key;
      if (k === 'Tab' || k === 'Space' || k === 'ArrowUp' || k === 'ArrowDown') e.preventDefault();
      if (e.repeat){ IN.keys[k] = true; return; }
      IN.keys[k] = true;
      if (LZ.game.state !== 'play') { if (k === 'Escape') act('escape'); return; }
      switch (k){
        case 'KeyE': act('interact'); break;
        case 'Tab': case 'KeyI': act('inventory'); break;
        case 'KeyB': act('buildmenu'); break;
        case 'KeyM': act('map'); break;
        case 'KeyR': act('rotate'); break;
        case 'KeyQ': act('cancel'); break;
        case 'KeyF': act('use'); break;
        case 'KeyC': IN.crouch = !IN.crouch; break;
        case 'Escape': act('escape'); break;
        case 'Space': IN.jumpQueued = true; break;
        default:
          var m = /^Digit([1-6])$/.exec(k); if (m) act('hotbar', +m[1] - 1);
      }
    });
    window.addEventListener('keyup', function(e){ IN.keys[e.code || e.key] = false; });
    window.addEventListener('blur', function(){ IN.keys = {}; IN.attackHeld = false; });
    // ---- mouse ----
    canvas.addEventListener('mousedown', function(e){
      if (LZ.game.state !== 'play' || IN.touch) return;
      if (!IN.locked() && !LZ.ui.anyPanel()){ IN.lock(); return; }
      if (!IN.locked()) return;
      if (e.button === 0){ IN.attackHeld = true; act('attack'); }
      if (e.button === 2) act('cancel');
    });
    window.addEventListener('mouseup', function(e){ if (e.button === 0) IN.attackHeld = false; });
    canvas.addEventListener('contextmenu', function(e){ e.preventDefault(); });
    document.addEventListener('mousemove', function(e){
      if (!IN.locked()) return;
      var mx = e.movementX || e.mozMovementX || 0, my = e.movementY || e.mozMovementY || 0;
      if (Math.abs(mx) > 300 || Math.abs(my) > 300) return; // browser glitch guard
      IN.lookX += mx; IN.lookY += my;
    });
    window.addEventListener('wheel', function(e){ if (LZ.game.state === 'play' && IN.locked()) act('wheel', e.deltaY > 0 ? 1 : -1); }, { passive: true });
    document.addEventListener('pointerlockchange', function(){ if (!IN.locked()) { IN.attackHeld = false; act('unlocked'); } });
    // ---- no zoom / scroll / selection ----
    ['gesturestart', 'gesturechange', 'gestureend'].forEach(function(ev){ document.addEventListener(ev, function(e){ e.preventDefault(); }, { passive: false }); });
    document.addEventListener('touchmove', function(e){ if (!e.target.closest || !e.target.closest('.scroll')) e.preventDefault(); }, { passive: false });
    document.addEventListener('dblclick', function(e){ e.preventDefault(); }, { passive: false });
    document.addEventListener('selectstart', function(e){ if (!e.target.closest || !e.target.closest('input')) e.preventDefault(); });
    var lastTouchEnd = 0;
    document.addEventListener('touchend', function(e){ var t = Date.now(); if (t - lastTouchEnd < 300 && !(e.target.closest && e.target.closest('button,.slot,.chip,input,select'))) e.preventDefault(); lastTouchEnd = t; }, { passive: false });
    IN.initTouch();
  };
  IN.locked = function(){ return document.pointerLockElement === LZ.renderer.domElement; };
  IN.lock = function(){ if (IN.touch) return; var c = LZ.renderer.domElement; try { var p = c.requestPointerLock && c.requestPointerLock(); if (p && p.catch) p.catch(function(){}); } catch (e){} };
  IN.unlock = function(){ if (document.exitPointerLock && IN.locked()) document.exitPointerLock(); };
  IN.poll = function(){
    var k = IN.keys, mx = 0, mz = 0;
    if (!IN.touch || IN.joyId === null){
      if (k.KeyW || k.ArrowUp) mz -= 1; if (k.KeyS || k.ArrowDown) mz += 1;
      if (k.KeyA || k.ArrowLeft) mx -= 1; if (k.KeyD || k.ArrowRight) mx += 1;
    }
    if (IN.touch && IN.joyId !== null){ mx = IN.joyX; mz = IN.joyY; }
    IN.mx = mx; IN.mz = mz;
    IN.run = !!(k.ShiftLeft || k.ShiftRight) || IN.runToggle;
    IN.jump = !!k.Space || IN.jumpQueued || IN.touchJump;
    IN.jumpQueued = false;
    var crouchKey = !!(k.ControlLeft || k.ControlRight);
    IN.crouchNow = IN.crouch || crouchKey;
  };
  // ---- touch ----
  IN.joyId = null; IN.joyX = 0; IN.joyY = 0; IN.lookId = null;
  IN.initTouch = function(){
    var joy = document.getElementById('joy'), knob = document.getElementById('joyKnob'), look = document.getElementById('lookZone');
    var jc = { x: 0, y: 0 }, jr = 50;
    function joyStart(e){
      if (IN.joyId !== null) return; IN.joyId = e.pointerId; var r = joy.getBoundingClientRect();
      jr = r.width * 0.38; jc.x = r.left + r.width / 2; jc.y = r.top + r.height / 2; joyMove(e); e.preventDefault();
    }
    function joyMove(e){
      if (e.pointerId !== IN.joyId) return;
      var dx = e.clientX - jc.x, dy = e.clientY - jc.y, l = Math.hypot(dx, dy);
      if (l > jr){ dx = dx / l * jr; dy = dy / l * jr; }
      knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
      IN.joyX = dx / jr; IN.joyY = dy / jr;
      if (Math.hypot(IN.joyX, IN.joyY) < 0.15){ IN.joyX = 0; IN.joyY = 0; }
      e.preventDefault();
    }
    function joyEnd(e){ if (e.pointerId !== IN.joyId) return; IN.joyId = null; IN.joyX = IN.joyY = 0; knob.style.transform = ''; }
    joy.addEventListener('pointerdown', joyStart); window.addEventListener('pointermove', joyMove, { passive: false });
    window.addEventListener('pointerup', joyEnd); window.addEventListener('pointercancel', joyEnd);
    var lp = { x: 0, y: 0 };
    look.addEventListener('pointerdown', function(e){ if (IN.lookId !== null) return; IN.lookId = e.pointerId; lp.x = e.clientX; lp.y = e.clientY; e.preventDefault(); });
    window.addEventListener('pointermove', function(e){ if (e.pointerId !== IN.lookId) return; IN.lookX += (e.clientX - lp.x) * 2.2; IN.lookY += (e.clientY - lp.y) * 2.2; lp.x = e.clientX; lp.y = e.clientY; });
    var lookEnd = function(e){ if (e.pointerId === IN.lookId) IN.lookId = null; };
    window.addEventListener('pointerup', lookEnd); window.addEventListener('pointercancel', lookEnd);
    function btn(id, down, up){
      var el = document.getElementById(id); if (!el) return;
      el.addEventListener('pointerdown', function(e){ e.preventDefault(); e.stopPropagation(); el.classList.add('pressed'); down(); });
      var u = function(e){ el.classList.remove('pressed'); if (up) up(); };
      el.addEventListener('pointerup', u); el.addEventListener('pointercancel', u); el.addEventListener('pointerleave', u);
    }
    btn('tJump', function(){ IN.touchJump = true; }, function(){ IN.touchJump = false; });
    btn('tRun', function(){ IN.runToggle = !IN.runToggle; document.getElementById('tRun').classList.toggle('on', IN.runToggle); });
    btn('tCrouch', function(){ IN.crouch = !IN.crouch; document.getElementById('tCrouch').classList.toggle('on', IN.crouch); });
    btn('tUse', function(){ act('interact'); });
    btn('tAtk', function(){ IN.attackHeld = true; act('attack'); }, function(){ IN.attackHeld = false; });
    btn('tInv', function(){ act('inventory'); });
    btn('tBuild', function(){ act('buildmenu'); });
    btn('tMap', function(){ act('map'); });
    btn('tPause', function(){ act('escape'); });
    btn('tRot', function(){ act('rotate'); });
    btn('tCancel', function(){ act('cancel'); });
  };
  IN.setTouch = function(on){
    IN.touch = on; document.body.classList.toggle('touch', on);
  };
})();
