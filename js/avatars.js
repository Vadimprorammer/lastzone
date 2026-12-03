/* LAST ZONE — remote players: light visual puppets (no Player controller, no physics, no input).
   Each puppet is a few box meshes plus a nickname sprite; position is interpolated between network samples. */
'use strict';
(function(){
  var T = THREE, U = LZ;
  var AV = LZ.Avatars = { map: {} };
  var DELAY = 140; // ms of interpolation delay: smooth movement with 5–10 updates per second
  var geo = null;
  function buildGeo(){
    var G = LZ.geo;
    geo = {
      torso: G.merge([G.box(0.46, 0.62, 0.26, 0x4b5a3c, [0, 0.31, 0]), G.box(0.48, 0.1, 0.28, 0x3a392e, [0, 0.02, 0]), G.box(0.3, 0.28, 0.12, 0x5a4a32, [0, 0.36, 0.18])]),
      head: G.merge([G.box(0.24, 0.26, 0.24, 0xc69a7c, [0, 0.13, 0]), G.box(0.27, 0.1, 0.27, 0x3a3428, [0, 0.27, 0]), G.box(0.2, 0.04, 0.06, 0x2a2620, [0, 0.16, -0.12])]),
      arm: G.merge([G.box(0.13, 0.5, 0.13, 0x4b5a3c, [0, -0.25, 0]), G.box(0.11, 0.1, 0.11, 0xc69a7c, [0, -0.55, 0])]),
      leg: G.merge([G.box(0.17, 0.7, 0.17, 0x3c3a30, [0, -0.35, 0]), G.box(0.18, 0.1, 0.26, 0x2a2620, [0, -0.72, -0.04])]),
      held: G.box(0.05, 0.42, 0.05, 0x6a4626, [0, -0.62, -0.12]),
      flame: G.box(0.1, 0.14, 0.1, 0xffb040, [0, -0.38, -0.12])
    };
  }
  function nameSprite(name){
    var cv = document.createElement('canvas'); cv.width = 256; cv.height = 64;
    var c = cv.getContext('2d');
    c.fillStyle = 'rgba(10,11,8,0.62)'; c.fillRect(8, 12, 240, 40);
    c.strokeStyle = '#8a8458'; c.lineWidth = 3; c.strokeRect(8, 12, 240, 40);
    c.font = 'bold 26px "Courier New", Courier, monospace'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = '#e8dca8'; c.fillText(String(name).slice(0, 18), 128, 33);
    var tex = new T.CanvasTexture(cv); tex.minFilter = T.LinearFilter; tex.generateMipmaps = false;
    var sp = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false }));
    sp.scale.set(1.5, 0.375, 1); sp.renderOrder = 5;
    return sp;
  }
  function create(uid, name){
    if (!geo) buildGeo();
    var mat = LZ.Animals && LZ.Animals.mat ? LZ.Animals.mat : new T.MeshBasicMaterial({ vertexColors: true });
    var g = new T.Group();
    var body = new T.Group(); g.add(body);
    var torso = new T.Mesh(geo.torso, mat); torso.position.y = 0.86; body.add(torso);
    var head = new T.Mesh(geo.head, mat); head.position.y = 1.5; body.add(head);
    var la = new T.Group(); la.position.set(-0.3, 1.44, 0); la.add(new T.Mesh(geo.arm, mat)); body.add(la);
    var ra = new T.Group(); ra.position.set(0.3, 1.44, 0); ra.add(new T.Mesh(geo.arm, mat)); body.add(ra);
    var held = new T.Mesh(geo.held, mat); held.visible = false; ra.add(held);
    var flame = new T.Mesh(geo.flame, mat); flame.visible = false; ra.add(flame);
    var ll = new T.Group(); ll.position.set(-0.11, 0.78, 0); ll.add(new T.Mesh(geo.leg, mat)); body.add(ll);
    var rl = new T.Group(); rl.position.set(0.11, 0.78, 0); rl.add(new T.Mesh(geo.leg, mat)); body.add(rl);
    var label = nameSprite(name); label.position.y = 2.1; g.add(label);
    var sh = null;
    if (LZ.models && LZ.models.blob && LZ.world.mats.shadow){ sh = new T.Mesh(LZ.models.blob, LZ.world.mats.shadow); sh.scale.set(0.8, 1, 0.8); sh.renderOrder = 1; LZ.world.scene.add(sh); }
    LZ.world.scene.add(g);
    var a = { uid: uid, name: name, g: g, body: body, head: head, la: la, ra: ra, ll: ll, rl: rl, held: held, flame: flame, label: label, sh: sh,
      buf: [], x: 0, y: 0, z: 0, yaw: 0, pitch: 0, f: 0, h: '', ph: 0, spd: 0, lastT: 0, swingT: -1, init: false,
      proxy: { uid: uid, remote: true, pos: { x: 0, y: 0, z: 0 }, crouch: false, running: false, dead: false, afk: false,
        damage: function(v, why){ LZ.Net.send({ t: 'dm', to: uid, v: Math.round(v * 10) / 10, why: why || '' }); } } };
    AV.map[uid] = a;
    return a;
  }
  AV.sample = function(uid, name, p){
    if (typeof p.x !== 'number' || typeof p.z !== 'number' || !isFinite(p.x) || !isFinite(p.z)) return;
    var a = AV.map[uid] || create(uid, name || '???');
    var s = { t: Date.now(), x: p.x, y: +p.y || 0, z: p.z, yaw: +p.yw || 0, pitch: +p.pt || 0, f: p.f | 0, h: String(p.h || '').slice(0, 24) };
    if (s.f & 64 && !(a.f & 64)) a.swingT = 0; // attack swing
    a.buf.push(s); if (a.buf.length > 20) a.buf.shift();
    if (!a.init){ a.init = true; a.x = s.x; a.y = s.y; a.z = s.z; a.yaw = s.yaw; }
    a.lastT = s.t;
  };
  AV.remove = function(uid){
    var a = AV.map[uid]; if (!a) return;
    LZ.world.scene.remove(a.g); if (a.sh) LZ.world.scene.remove(a.sh);
    if (a.label){ if (a.label.material.map) a.label.material.map.dispose(); a.label.material.dispose(); }
    delete AV.map[uid];
  };
  AV.clear = function(){ Object.keys(AV.map).forEach(AV.remove); };
  AV.proxies = function(){ var out = []; for (var u in AV.map){ var a = AV.map[u]; if (a.init && Date.now() - a.lastT < 15000) out.push(a.proxy); } return out; };
  AV.positions = function(){ var out = []; for (var u in AV.map){ var a = AV.map[u]; if (a.init) out.push([a.x, a.z]); } return out; };
  AV.update = function(dt){
    var t = Date.now() - DELAY, cam = LZ.cam, view = (LZ.game.q && LZ.game.q.view) || 125;
    for (var u in AV.map){
      var a = AV.map[u], b = a.buf; if (!b.length) continue;
      // drop samples older than the interpolation window
      while (b.length > 2 && b[1].t <= t) b.shift();
      var s0 = b[0], s1 = b[1] || b[0], k = s1.t > s0.t ? U.clamp((t - s0.t) / (s1.t - s0.t), 0, 1) : 1;
      var tx = s0.x + (s1.x - s0.x) * k, ty = s0.y + (s1.y - s0.y) * k, tz = s0.z + (s1.z - s0.z) * k;
      var jump = Math.hypot(tx - a.x, tz - a.z) > 25;
      var ox = a.x, oz = a.z;
      if (jump){ a.x = tx; a.y = ty; a.z = tz; } else { var m = Math.min(1, dt * 14); a.x += (tx - a.x) * m; a.y += (ty - a.y) * m; a.z += (tz - a.z) * m; }
      a.yaw += U.angDiff(a.yaw, s1.yaw) * Math.min(1, dt * 12); a.pitch = s1.pitch; a.f = s1.f; a.h = s1.h;
      var sp = dt > 0 ? Math.hypot(a.x - ox, a.z - oz) / dt : 0; if (jump) sp = 0;
      a.spd += (Math.min(8, sp) - a.spd) * Math.min(1, dt * 8);
      var crouch = !!(a.f & 4), run = !!(a.f & 2), air = !!(a.f & 8), swim = !!(a.f & 16), dead = !!(a.f & 32), afk = !!(a.f & 128);
      var pr = a.proxy; pr.pos.x = a.x; pr.pos.y = a.y; pr.pos.z = a.z; pr.crouch = crouch; pr.running = run; pr.dead = dead; pr.afk = afk;
      // animation (walk cycle from the real ground speed)
      a.ph += dt * a.spd * 2.4;
      var sw = Math.min(0.9, a.spd * 0.16) * Math.sin(a.ph);
      a.ll.rotation.x = air ? -0.5 : sw; a.rl.rotation.x = air ? 0.3 : -sw;
      a.la.rotation.x = -sw * 0.8; a.ra.rotation.x = sw * 0.8;
      if (a.swingT >= 0){ a.swingT += dt; var st = a.swingT / 0.45; if (st >= 1) a.swingT = -1; else a.ra.rotation.x = -2.2 * Math.sin(st * Math.PI); }
      a.body.position.y = crouch ? -0.35 : (swim ? -1.1 : 0);
      a.body.rotation.x = crouch ? 0.25 : (swim ? 1.1 : 0);
      a.head.rotation.x = U.clamp(-a.pitch * 0.6, -0.6, 0.6);
      a.held.visible = !!a.h && a.h !== 'torch'; a.flame.visible = a.h === 'torch';
      a.g.position.set(a.x, a.y, a.z);
      a.g.rotation.set(dead ? Math.PI / 2 : 0, a.yaw, 0);
      if (dead) a.g.position.y = a.y + 0.25;
      var d = cam ? Math.hypot(a.x - cam.position.x, a.z - cam.position.z) : 0;
      a.g.visible = d < view;
      a.label.visible = d < 45 && !dead;
      if (a.sh){ a.sh.visible = a.g.visible && !swim && d < 40; a.sh.position.set(a.x, LZ.world.g.h(a.x, a.z) + 0.06, a.z); }
      // a player silent for a long time (closed laptop lid) fades out of the world until a new message arrives
      if (Date.now() - a.lastT > 20000) a.g.visible = false;
    }
  };
})();
