/* LAST ZONE - input: keyboard + mouse (pointer lock) + touch (joystick, look area, buttons) */
'use strict';
(function(){
  var IN = LZ.input = { keys: {}, mx: 0, mz: 0, run: false, jump: false, crouch: false, lookX: 0, lookY: 0, attackHeld: false, touch: false, runToggle: false };
  var act = function(name, arg){ if (LZ.game && LZ.game.action) LZ.game.action(name, arg); };
  IN.isTouchDevice = function(){ return ('ontouchstart' in window) || (navigator.maxTouchPoints > 0 && window.matchMedia && window.matchMedia('(pointer: coarse)').matches); };
  IN.init = function(canvas){
    // ---- keyboard ----
    window.addEventListener('keydown', function(e){
      // text fields of the multiplayer screens (e-mail, password, world name, invite code) get their keys untouched
      if (e.target && e.target.tagName && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && e.target.type !== 'range' && e.target.type !== 'checkbox') return;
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
    look.addEventListener('pointerdown', function(e){
      if (IN.lookId !== null) return;
      // ignore if starting on a button, hotbar, or any interactive UI control
      if (e.target.closest && (e.target.closest('.tb') || e.target.closest('.slot') || e.target.closest('#hotbar') || e.target.closest('#tTop') || e.target.closest('#tRight') || e.target.closest('#joy'))) return;
      IN.lookId = e.pointerId; lp.x = e.clientX; lp.y = e.clientY;
      try { look.setPointerCapture(e.pointerId); } catch (err){}
      e.preventDefault();
    });
    window.addEventListener('pointermove', function(e){
      if (e.pointerId !== IN.lookId) return;
      IN.lookX += (e.clientX - lp.x) * 2.2; IN.lookY += (e.clientY - lp.y) * 2.2;
      lp.x = e.clientX; lp.y = e.clientY;
    });
    var lookEnd = function(e){ if (e.pointerId === IN.lookId) IN.lookId = null; };
    window.addEventListener('pointerup', lookEnd); window.addEventListener('pointercancel', lookEnd);
    // Holdable buttons: allow drag-to-look while holding (pointer capture + movement)
    IN.btnPointers = {}; // pointerId -> { el, lastX, lastY, moved }
    function btn(id, down, up, holdLook){
      var el = document.getElementById(id); if (!el) return;
      el.addEventListener('pointerdown', function(e){
        e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
        el.classList.add('pressed');
        down();
        if (holdLook){
          IN.btnPointers[e.pointerId] = { el: el, lastX: e.clientX, lastY: e.clientY, moved: false };
          try { el.setPointerCapture(e.pointerId); } catch (err){}
        }
      }, { capture: true });
      el.addEventListener('pointermove', function(e){
        var bp = IN.btnPointers[e.pointerId];
        if (!bp || bp.el !== el) return;
        var dx = e.clientX - bp.lastX, dy = e.clientY - bp.lastY;
        if (Math.abs(dx) > 2 || Math.abs(dy) > 2){
          bp.moved = true;
          IN.lookX += dx * 2.0; IN.lookY += dy * 2.0;
          bp.lastX = e.clientX; bp.lastY = e.clientY;
        }
      });
      var end = function(e){
        if (IN.btnPointers[e.pointerId] && IN.btnPointers[e.pointerId].el === el){
          delete IN.btnPointers[e.pointerId];
        }
        el.classList.remove('pressed');
        if (up) up();
      };
      el.addEventListener('pointerup', end);
      el.addEventListener('pointercancel', end);
      // do not use pointerleave so capture keeps working when finger slides off visual
    }
    btn('tJump', function(){ IN.touchJump = true; }, function(){ IN.touchJump = false; }, true);
    btn('tRun', function(){ IN.runToggle = !IN.runToggle; document.getElementById('tRun').classList.toggle('on', IN.runToggle); }, null, false);
    btn('tCrouch', function(){ IN.crouch = !IN.crouch; document.getElementById('tCrouch').classList.toggle('on', IN.crouch); }, null, false);
    btn('tUse', function(){ act('interact'); }, null, false);
    btn('tAtk', function(){ IN.attackHeld = true; act('attack'); }, function(){ IN.attackHeld = false; }, true);
    btn('tInv', function(){ act('inventory'); }, null, false);
    btn('tBuild', function(){ act('buildmenu'); }, null, false);
    btn('tMap', function(){ act('map'); }, null, false);
    btn('tPause', function(){ act('escape'); }, null, false);
    btn('tRot', function(){ act('rotate'); }, null, false);
    btn('tCancel', function(){ act('cancel'); }, null, false);

    // ========== HOTBAR ONLY (Alpha 3.0) — independent per-slot Pointer Events ==========
    // Does NOT touch movement, camera, attack, or other buttons.
    IN.hotbarDebug = false; // set true or ?hbdebug=1 to show debug HUD
    function setupHotbarTouch(){
      if (IN._hbReady) return;
      var hb = document.getElementById('hotbar');
      if (!hb) return;
      IN._hbReady = true;
      var slots = hb.querySelectorAll('.slot.hslot');
      function selectSlot(n, evType){
        n = +n;
        if (isNaN(n) || n < 0 || n > 5) return;
        act('hotbar', n);
        if (IN.hotbarDebug){
          var d = document.getElementById('hbDebug');
          if (d) d.textContent = 'slot=' + n + ' sel=' + (LZ.game ? LZ.game.sel : '?') + ' ev=' + evType;
        }
      }
      for (var i = 0; i < slots.length; i++){
        (function(slot){
          var idx = +slot.getAttribute('data-i');
          // Primary: pointerdown (works Safari iOS + Chrome Android)
          slot.addEventListener('pointerdown', function(e){
            // only primary button / touch / pen
            if (e.pointerType === 'mouse' && e.button !== 0) return;
            e.preventDefault();
            e.stopPropagation();
            try { e.stopImmediatePropagation(); } catch (err){}
            slot.classList.add('pressed');
            selectSlot(idx, e.pointerType || 'pointer');
          }, { passive: false, capture: true });
          slot.addEventListener('pointerup', function(e){
            slot.classList.remove('pressed');
          }, { passive: true });
          slot.addEventListener('pointercancel', function(){ slot.classList.remove('pressed'); }, { passive: true });
          // Fallback click for desktop / older WebKit
          slot.addEventListener('click', function(e){
            e.preventDefault();
            e.stopPropagation();
            selectSlot(idx, 'click');
          }, true);
        })(slots[i]);
      }
      // debug overlay
      if (IN.hotbarDebug || /[?&]hbdebug=1/.test(location.search)){
        IN.hotbarDebug = true;
        var d = document.createElement('div');
        d.id = 'hbDebug';
        d.style.cssText = 'position:fixed;left:8px;top:8px;z-index:999;background:rgba(0,0,0,.75);color:#0f0;font:12px monospace;padding:4px 8px;pointer-events:none';
        d.textContent = 'hb debug on';
        document.body.appendChild(d);
      }
    }
    // bind as soon as DOM is ready; slots are static in HTML now
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setupHotbarTouch);
    else setupHotbarTouch();
    setTimeout(setupHotbarTouch, 50);
    setTimeout(setupHotbarTouch, 400);
  };
  IN.setTouch = function(on){
    IN.touch = on; document.body.classList.toggle('touch', on);
  };
})();
