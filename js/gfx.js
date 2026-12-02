/* LAST ZONE - graphics: PS1 shader, procedural textures, low-poly model builders */
'use strict';
(function(){
  var T = THREE;
  // ---------- shared uniforms ----------
  LZ.U = {
    uSunDir: { value: new T.Vector3(0.3, 1, 0.2).normalize() },
    uSunCol: { value: new T.Color(0.9, 0.85, 0.7) },
    uAmb: { value: new T.Color(0.45, 0.47, 0.52) },     // sky (upper hemisphere) ambient
    uGndAmb: { value: new T.Color(0.25, 0.23, 0.2) },   // ground bounce ambient
    uFogCol: { value: new T.Color(0.6, 0.65, 0.7) },
    uFogNear: { value: 20 },
    uFogFar: { value: 140 },
    uSnap: { value: 0 },            // 0 = off, otherwise grid factor relative to the real pixel grid
    uSnapRes: { value: new T.Vector2(320, 240) },
    uAffine: { value: 0 },
    uSat: { value: 0.86 },
    uDither: { value: 1 },
    uFirePos: { value: new T.Vector3(0, -999, 0) },
    uFireCol: { value: new T.Color(0, 0, 0) },
    uFireR: { value: 14 },
    uFire2Pos: { value: new T.Vector3(0, -999, 0) },  // Alpha 3.0: second nearest light (placed torches / fires)
    uFire2Col: { value: new T.Color(0, 0, 0) },
    uFire2R: { value: 12 },
    uTime: { value: 0 }
  };
  var VS = [
    'uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec3 uAmb; uniform vec3 uGndAmb; uniform float uSnap; uniform vec2 uSnapRes;',
    'uniform vec3 uFirePos; uniform vec3 uFireCol; uniform float uFireR; uniform vec3 uFire2Pos; uniform vec3 uFire2Col; uniform float uFire2R; uniform vec2 uUvOff; uniform float uEmis; uniform float uWave; uniform float uTime; uniform float uSway; uniform float uAO;',
    'varying vec3 vCol; varying vec2 vUv; varying vec3 vAff; varying float vDist;',
    'void main(){',
    '  vec4 lp = vec4(position, 1.0); vec3 nrm = normal;',
    '  #ifdef USE_INSTANCING',
    '    lp = instanceMatrix * lp; nrm = mat3(instanceMatrix) * nrm;',
    '  #endif',
    '  vec4 wp = modelMatrix * lp;',
    '  if (uWave > 0.0) { wp.y += (sin(wp.x * 0.21 + uTime * 1.1) + cos(wp.z * 0.17 + uTime * 0.9)) * 0.15 * uWave; }',
    '  if (uSway > 0.0) { float hgt = max(position.y - 1.5, 0.0); wp.x += sin(uTime * 1.3 + wp.z * 0.2) * hgt * 0.018 * uSway; wp.z += cos(uTime * 1.1 + wp.x * 0.2) * hgt * 0.014 * uSway; }',
    '  vec3 n = normalize(mat3(modelMatrix) * nrm);',
    '  vec3 c = vec3(1.0);',
    '  #ifdef USE_COLOR',
    '    c = color.rgb;',
    '  #endif',
    '  #ifdef USE_INSTANCING_COLOR',
    '    c *= instanceColor;',
    '  #endif',
    '  c *= mix(1.0, clamp(0.55 + position.y * 0.12, 0.55, 1.0), uAO);',
    '  float dif = max(dot(n, uSunDir), 0.0);',
    '  vec3 light = mix(uGndAmb, uAmb, n.y * 0.5 + 0.5) + uSunCol * dif;',
    '  vec3 fd = uFirePos - wp.xyz; float fl = max(0.0, 1.0 - length(fd) / uFireR);',
    '  light += uFireCol * fl * fl * (0.55 + 0.45 * max(dot(n, normalize(fd + vec3(0.0001))), 0.0));',
    '  vec3 fd2 = uFire2Pos - wp.xyz; float fl2 = max(0.0, 1.0 - length(fd2) / uFire2R);',
    '  light += uFire2Col * fl2 * fl2 * (0.55 + 0.45 * max(dot(n, normalize(fd2 + vec3(0.0001))), 0.0));',
    '  vCol = c * mix(light, vec3(1.0), uEmis);',
    '  vec4 mv = viewMatrix * wp;',
    '  vDist = length(mv.xyz);',
    '  vec4 cp = projectionMatrix * mv;',
    '  if (uSnap > 0.0 && cp.w > 1.0) { vec2 s = uSnapRes * uSnap; cp.xy = floor(cp.xy / cp.w * s + 0.5) / s * cp.w; }',
    '  vUv = uv + uUvOff;',
    '  vAff = vec3(vUv * cp.w, cp.w);',
    '  gl_Position = cp;',
    '}'].join('\n');
  var FS = [
    'uniform sampler2D map; uniform vec3 uFogCol; uniform float uFogNear; uniform float uFogFar;',
    'uniform float uAffine; uniform float uAffK; uniform float uOpacity; uniform float uSat; uniform float uDither;',
    'varying vec3 vCol; varying vec2 vUv; varying vec3 vAff; varying float vDist;',
    'void main(){',
    '  float ak = uAffine * uAffK;',
    '  vec2 uv = ak > 0.0 ? mix(vUv, vAff.xy / vAff.z, ak * smoothstep(3.0, 9.0, vAff.z)) : vUv;',
    '  vec4 t = texture2D(map, uv);',
    '  if (t.a < 0.5) discard;',
    '  vec3 col = vCol * t.rgb;',
    '  float l = dot(col, vec3(0.299, 0.587, 0.114));',
    '  col = mix(vec3(l), col, uSat);',
    '  float f = smoothstep(uFogNear, uFogFar, vDist); f = f * f * (3.0 - 2.0 * f);',
    '  col = mix(col, uFogCol, f);',
    '  vec2 fc = floor(mod(gl_FragCoord.xy, 2.0));',
    '  float d = mod(fc.x * 2.0 + fc.y * 3.0, 4.0) * 0.25 - 0.375;',
    '  col += d * uDither / 31.0;',
    '  col = floor(col * 31.0 + 0.5) / 31.0;',
    '  gl_FragColor = vec4(col, uOpacity);',
    '}'].join('\n');

  LZ.makeMat = function(o){
    o = o || {};
    var u = {};
    for (var k in LZ.U) u[k] = LZ.U[k];
    u.map = { value: o.map || LZ.tex.white };
    u.uUvOff = { value: new T.Vector2(0, 0) };
    u.uEmis = { value: o.emis || 0 };
    u.uWave = { value: o.wave || 0 };
    u.uSway = { value: o.sway || 0 };
    u.uAffK = { value: o.affine === undefined ? 1 : o.affine };
    u.uAO = { value: o.ao || 0 };
    u.uOpacity = { value: o.opacity === undefined ? 1 : o.opacity };
    var m = new T.ShaderMaterial({
      uniforms: u, vertexShader: VS, fragmentShader: FS, vertexColors: true,
      transparent: !!o.transparent, side: o.side || T.FrontSide, depthWrite: o.depthWrite === undefined ? true : o.depthWrite
    });
    if (o.polyOffset){ m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; }
    return m;
  };

  // ---------- procedural textures ----------
  function makeTex(size, draw, seed){
    var c = document.createElement('canvas'); c.width = c.height = size;
    var ctx = c.getContext('2d'); var rnd = LZ.rng(seed || 1);
    draw(ctx, size, rnd);
    var t = new T.CanvasTexture(c);
    t.magFilter = T.NearestFilter; t.minFilter = T.NearestFilter; t.generateMipmaps = false;
    t.wrapS = t.wrapT = T.RepeatWrapping;
    return t;
  }
  function noisePix(ctx, s, rnd, lo, hi, tint){
    var img = ctx.createImageData(s, s);
    for (var i = 0; i < s * s; i++){
      var v = lo + rnd() * (hi - lo);
      img.data[i * 4] = Math.min(255, v * (tint ? tint[0] : 1)); img.data[i * 4 + 1] = Math.min(255, v * (tint ? tint[1] : 1)); img.data[i * 4 + 2] = Math.min(255, v * (tint ? tint[2] : 1)); img.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }
  LZ.initTextures = function(){
    var tex = LZ.tex = {};
    tex.white = makeTex(4, function(ctx){ ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 4, 4); });
    tex.grain = makeTex(32, function(ctx, s, r){ noisePix(ctx, s, r, 218, 250); }, 2);
    tex.terrain = makeTex(64, function(ctx, s, r){
      noisePix(ctx, s, r, 212, 246);
      for (var i = 0; i < 40; i++){ ctx.fillStyle = 'rgba(0,0,0,' + (0.03 + r() * 0.05) + ')'; ctx.fillRect(Math.floor(r() * s), Math.floor(r() * s), 2 + Math.floor(r() * 4), 1 + Math.floor(r() * 3)); }
      for (i = 0; i < 30; i++){ ctx.fillStyle = 'rgba(255,255,255,' + (0.04 + r() * 0.05) + ')'; ctx.fillRect(Math.floor(r() * s), Math.floor(r() * s), 1 + Math.floor(r() * 2), 1); }
    }, 3);
    tex.plank = makeTex(32, function(ctx, s, r){
      noisePix(ctx, s, r, 200, 245);
      for (var y = 0; y < s; y += 8){ ctx.fillStyle = 'rgba(40,20,0,0.55)'; ctx.fillRect(0, y, s, 1); var x = Math.floor(r() * s); ctx.fillRect(x, y, 1, 8); }
      for (var i = 0; i < 12; i++){ ctx.fillStyle = 'rgba(60,30,0,0.2)'; ctx.fillRect(Math.floor(r() * s), Math.floor(r() * s), 4 + Math.floor(r() * 6), 1); }
    }, 4);
    tex.metal = makeTex(32, function(ctx, s, r){
      noisePix(ctx, s, r, 185, 235);
      for (var i = 0; i < 26; i++){ ctx.fillStyle = 'rgba(' + (120 + r() * 60 | 0) + ',' + (50 + r() * 30 | 0) + ',20,' + (0.3 + r() * 0.4) + ')'; ctx.fillRect(Math.floor(r() * s), Math.floor(r() * s), 1 + Math.floor(r() * 5), 1 + Math.floor(r() * 4)); }
    }, 5);
    tex.rock = makeTex(32, function(ctx, s, r){
      noisePix(ctx, s, r, 196, 246);
      for (var i = 0; i < 14; i++){ ctx.fillStyle = 'rgba(0,0,0,0.16)'; ctx.fillRect(Math.floor(r() * s), Math.floor(r() * s), 1 + Math.floor(r() * 6), 1); }
    }, 6);
    tex.leaf = makeTex(32, function(ctx, s, r){
      noisePix(ctx, s, r, 190, 248);
      for (var i = 0; i < 40; i++){ ctx.fillStyle = 'rgba(0,0,0,0.14)'; ctx.fillRect(Math.floor(r() * s), Math.floor(r() * s), 2, 1); }
    }, 7);
    tex.water = makeTex(32, function(ctx, s, r){
      noisePix(ctx, s, r, 214, 238);
      for (var i = 0; i < 18; i++){ ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fillRect(Math.floor(r() * s), Math.floor(r() * s), 3 + Math.floor(r() * 5), 1); }
    }, 8);
    tex.road = makeTex(32, function(ctx, s, r){
      noisePix(ctx, s, r, 170, 225);
      for (var i = 0; i < 10; i++){ ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.beginPath(); var x = r() * s, y = r() * s; ctx.moveTo(x, y); ctx.lineTo(x + (r() - 0.5) * 12, y + (r() - 0.5) * 12); ctx.stroke(); }
    }, 9);
    tex.grass = makeTex(16, function(ctx, s, r){
      ctx.clearRect(0, 0, s, s);
      for (var i = 0; i < 7; i++){ var x = 1 + Math.floor(r() * 14), hh = 6 + Math.floor(r() * 10); ctx.fillStyle = 'rgb(' + (200 + r() * 55 | 0) + ',255,' + (200 + r() * 55 | 0) + ')'; ctx.fillRect(x, s - hh, 1, hh); }
    }, 10);
  };

  // ---------- geometry helpers ----------
  var _m = new T.Matrix4(), _q = new T.Quaternion(), _e = new T.Euler(), _p = new T.Vector3(), _s = new T.Vector3();
  var G = LZ.geo = {};
  G.colorize = function(g, col, jitter, rnd){
    if (g.index) g = g.toNonIndexed();
    var n = g.attributes.position.count, arr = new Float32Array(n * 3), c = new T.Color(col);
    for (var i = 0; i < n; i += 3){
      var j = jitter ? 1 + ((rnd ? rnd() : Math.random()) - 0.5) * jitter : 1;
      for (var k = 0; k < 3 && i + k < n; k++){ arr[(i + k) * 3] = c.r * j; arr[(i + k) * 3 + 1] = c.g * j; arr[(i + k) * 3 + 2] = c.b * j; }
    }
    g.setAttribute('color', new T.BufferAttribute(arr, 3));
    return g;
  };
  // part(geometry, color, [x,y,z], [rx,ry,rz], [sx,sy,sz], jitter)
  G.part = function(g, col, pos, rot, scl, jitter){
    g = G.colorize(g, col, jitter === undefined ? 0.12 : jitter);
    _e.set(rot ? rot[0] : 0, rot ? rot[1] : 0, rot ? rot[2] : 0); _q.setFromEuler(_e);
    _p.set(pos ? pos[0] : 0, pos ? pos[1] : 0, pos ? pos[2] : 0); _s.set(scl ? scl[0] : 1, scl ? scl[1] : 1, scl ? scl[2] : 1);
    _m.compose(_p, _q, _s); g.applyMatrix4(_m);
    g.computeVertexNormals();
    return g;
  };
  G.box = function(w, h, d, col, pos, rot, jitter){ return G.part(new T.BoxGeometry(w, h, d), col, pos, rot, null, jitter); };
  G.merge = function(list, uvScale){
    var total = 0, i;
    for (i = 0; i < list.length; i++) total += list[i].attributes.position.count;
    var pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), uv = new Float32Array(total * 2), col = new Float32Array(total * 3), o = 0;
    for (i = 0; i < list.length; i++){
      var g = list[i], n = g.attributes.position.count;
      pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3);
      if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2);
      col.set(g.attributes.color.array, o * 3);
      o += n;
    }
    var out = new T.BufferGeometry();
    out.setAttribute('position', new T.BufferAttribute(pos, 3));
    out.setAttribute('normal', new T.BufferAttribute(nor, 3));
    out.setAttribute('uv', new T.BufferAttribute(uv, 2));
    out.setAttribute('color', new T.BufferAttribute(col, 3));
    if (uvScale) G.planarUV(out, uvScale);
    out.computeBoundingSphere();
    return out;
  };
  // box-projected UVs so textures tile per meter
  G.planarUV = function(g, sc){
    var p = g.attributes.position.array, n = g.attributes.normal.array, uv = g.attributes.uv.array;
    for (var i = 0, c = g.attributes.position.count; i < c; i++){
      var ax = Math.abs(n[i * 3]), ay = Math.abs(n[i * 3 + 1]), az = Math.abs(n[i * 3 + 2]);
      if (ay >= ax && ay >= az){ uv[i * 2] = p[i * 3] * sc; uv[i * 2 + 1] = p[i * 3 + 2] * sc; }
      else if (ax >= az){ uv[i * 2] = p[i * 3 + 2] * sc; uv[i * 2 + 1] = p[i * 3 + 1] * sc; }
      else { uv[i * 2] = p[i * 3] * sc; uv[i * 2 + 1] = p[i * 3 + 1] * sc; }
    }
    g.attributes.uv.needsUpdate = true;
  };

  // ---------- models ----------
  var M = LZ.models = {};
  LZ.buildModels = function(){
    var r = LZ.rng(99), cyl = function(rt, rb, h, s){ return new T.CylinderGeometry(rt, rb, h, s || 6, 1); };
    var cone = function(rad, h, s){ return new T.ConeGeometry(rad, h, s || 7, 1); };
    var ico = function(rad){ return new T.IcosahedronGeometry(rad, 0); };
    var dode = function(rad){ return new T.DodecahedronGeometry(rad, 0); };
    var P = G.part;
    M.pineHi = G.merge([P(cyl(0.18, 0.3, 2.4), 0x5a3d26, [0, 1.2, 0]), P(cone(2.3, 3.4), 0x34522f, [0, 3.0, 0]), P(cone(1.8, 3.0), 0x3a5a34, [0, 4.6, 0]), P(cone(1.15, 2.4), 0x41633a, [0, 6.1, 0])]);
    M.pineLo = G.merge([P(cyl(0.2, 0.3, 2.2, 4), 0x5a3d26, [0, 1.1, 0]), P(cone(2.2, 6.0, 5), 0x37563a, [0, 4.6, 0])]);
    M.oakHi = G.merge([P(cyl(0.22, 0.35, 3.2), 0x6b4a30, [0, 1.6, 0]), P(cyl(0.08, 0.12, 1.6, 4), 0x6b4a30, [0.6, 3.0, 0], [0, 0, -0.8]), P(ico(2.3), 0x55723a, [0, 4.4, 0], null, [1, 0.85, 1]), P(ico(1.6), 0x5f7c40, [1.2, 3.8, 0.6]), P(ico(1.5), 0x4c6a35, [-1.1, 4.0, -0.5])]);
    M.oakLo = G.merge([P(cyl(0.25, 0.35, 3.2, 4), 0x6b4a30, [0, 1.6, 0]), P(ico(2.6), 0x55723a, [0, 4.3, 0], null, [1, 0.85, 1])]);
    M.dead = G.merge([P(cyl(0.12, 0.25, 4.5, 5), 0x6e6052, [0, 2.25, 0]), P(cyl(0.05, 0.09, 1.8, 4), 0x6e6052, [0.5, 3.0, 0], [0, 0, -0.9]), P(cyl(0.05, 0.08, 1.4, 4), 0x6e6052, [-0.4, 3.6, 0.2], [0.3, 0, 0.9])]);
    M.bush = G.merge([P(ico(0.9), 0x47633a, [0, 0.55, 0], null, [1, 0.75, 1]), P(ico(0.6), 0x506c3c, [0.5, 0.45, 0.3])]);
    var berries = [];
    for (var i = 0; i < 9; i++){ var a = i * 0.7; berries.push(G.box(0.14, 0.14, 0.14, 0xa0283a, [Math.cos(a) * 0.75, 0.4 + (i % 3) * 0.22, Math.sin(a) * 0.75], null, 0.2)); }
    M.berries = G.merge(berries);
    M.rock = G.merge([P(dode(0.32), 0x8a8780, [0, 0.12, 0], null, [1, 0.6, 1])]);
    M.boulder = G.merge([P(dode(1.2), 0x7d7a72, [0, 0.5, 0], [0.3, 0.5, 0], [1.1, 0.8, 1]), P(dode(0.7), 0x6f6c66, [0.9, 0.25, 0.4])]);
    M.mushroom = G.merge([P(cyl(0.05, 0.07, 0.25, 5), 0xe8dcc0, [0, 0.12, 0]), P(new T.ConeGeometry(0.2, 0.15, 7), 0x8a5a3a, [0, 0.3, 0]), P(cyl(0.04, 0.05, 0.18, 5), 0xe8dcc0, [0.18, 0.09, 0.1]), P(new T.ConeGeometry(0.14, 0.1, 6), 0x8a4a28, [0.18, 0.21, 0.1])]);
    var blades = [];
    for (i = 0; i < 6; i++){ blades.push(P(new T.ConeGeometry(0.06, 0.9 + (i % 3) * 0.25, 3), i % 2 ? 0x9a9f62 : 0x88955a, [Math.cos(i) * 0.15, 0.45, Math.sin(i) * 0.15], [Math.cos(i * 2) * 0.3, 0, Math.sin(i * 2) * 0.3])); }
    M.fiber = G.merge(blades);
    M.sticks = G.merge([P(cyl(0.04, 0.05, 1.2, 4), 0x6b4a2c, [0, 0.05, 0], [0, 0.3, Math.PI / 2]), P(cyl(0.04, 0.05, 1.0, 4), 0x5d3f24, [0.1, 0.09, 0.1], [0, -0.5, Math.PI / 2]), P(cyl(0.03, 0.04, 0.9, 4), 0x6b4a2c, [-0.1, 0.12, -0.05], [0, 1.2, Math.PI / 2])]);
    M.scrap = G.merge([G.box(0.6, 0.15, 0.4, 0x7a6a5a, [0, 0.07, 0], [0, 0.3, 0.1]), G.box(0.3, 0.3, 0.3, 0x8a5a3a, [0.3, 0.15, 0.2], [0.2, 0.6, 0]), P(cyl(0.12, 0.12, 0.5, 6), 0x6a6a6a, [-0.3, 0.12, 0.1], [0, 0, Math.PI / 2])], 1.5);
    M.grass = (function(){
      var g1 = new T.PlaneGeometry(0.9, 0.6); g1.translate(0, 0.3, 0);
      var g2 = g1.clone(); g2.rotateY(Math.PI / 2);
      return G.merge([G.colorize(g1, 0x6f8f3a, 0.2), G.colorize(g2, 0x7a9a40, 0.2)]);
    })();
    M.crate = G.merge([G.box(1.0, 0.7, 0.7, 0x5e6a3a, [0, 0.35, 0]), G.box(1.05, 0.08, 0.75, 0x4a5530, [0, 0.7, 0])], 1);
    M.stash = G.merge([G.box(0.8, 0.5, 0.6, 0x6a4a2a, [0, 0.25, 0]), P(ico(0.5), 0x47633a, [0.4, 0.3, 0.2], null, [1, 0.6, 1])], 1);
    M.stump = G.merge([P(cyl(0.3, 0.38, 0.45, 7), 0x5a4330, [0, 0.2, 0]), P(cyl(0.29, 0.29, 0.04, 7), 0xb89a70, [0, 0.44, 0], null, null, 0.03)]);
    // Alpha 3.0 resources and props
    M.flint = G.merge([P(dode(0.26), 0x4a4e58, [0, 0.1, 0], [0.4, 0.2, 0], [1.2, 0.6, 0.9]), P(dode(0.16), 0x5e6470, [0.22, 0.08, 0.1], null, [1, 0.7, 1]), G.box(0.08, 0.05, 0.12, 0xd8dce0, [-0.05, 0.2, 0.05], [0.3, 0.5, 0])]);
    var herb = [];
    for (i = 0; i < 7; i++){ var ha = i * 0.9; herb.push(P(new T.ConeGeometry(0.05, 0.45 + (i % 3) * 0.12, 3), 0x4f8a3c, [Math.cos(ha) * 0.12, 0.22, Math.sin(ha) * 0.12], [Math.cos(ha) * 0.3, 0, Math.sin(ha) * 0.3])); }
    for (i = 0; i < 4; i++){ var hb = i * 1.6; herb.push(G.box(0.07, 0.07, 0.07, 0xd8d060, [Math.cos(hb) * 0.14, 0.48 + (i % 2) * 0.1, Math.sin(hb) * 0.14], null, 0.1)); }
    M.herb = G.merge(herb);
    M.backpack = G.merge([G.box(0.55, 0.65, 0.32, 0x4a5a3a, [0, 0.33, 0]), G.box(0.5, 0.2, 0.36, 0x3e4c30, [0, 0.6, 0.02]), G.box(0.4, 0.25, 0.1, 0x3a4a2c, [0, 0.26, 0.2]), G.box(0.06, 0.5, 0.04, 0x2a2a20, [-0.15, 0.35, -0.18]), G.box(0.06, 0.5, 0.04, 0x2a2a20, [0.15, 0.35, -0.18])], 1);
    M.brokenCrate = G.merge([G.box(1.0, 0.35, 0.7, 0x6a5a3a, [0, 0.18, 0]), G.box(0.9, 0.06, 0.25, 0x7a6a44, [0.2, 0.4, 0.5], [0.5, 0.3, 0.2]), G.box(0.8, 0.06, 0.2, 0x7a6a44, [-0.6, 0.05, -0.3], [0, 0.8, 0])], 1);
    M.note = G.merge([G.box(0.22, 0.01, 0.3, 0xe8e0c8, [0, 0.02, 0], [0, 0.3, 0], 0.02), P(dode(0.12), 0x7a7870, [0.1, 0.08, -0.1])]);
    M.oddItem = G.merge([P(new T.OctahedronGeometry(0.22, 0), 0x6ac0c8, [0, 0.3, 0]), P(cyl(0.18, 0.24, 0.1, 6), 0x5a5a5a, [0, 0.05, 0])]);
    M.traces = G.merge([P(cyl(0.5, 0.55, 0.06, 7), 0x2a2420, [0, 0.03, 0]), P(cyl(0.05, 0.05, 0.8, 4), 0x3a2a1a, [0.1, 0.08, 0], [0, 0.4, Math.PI / 2]), P(cyl(0.05, 0.05, 0.7, 4), 0x3a2a1a, [-0.1, 0.1, 0.1], [0, -0.7, Math.PI / 2]), G.box(0.22, 0.01, 0.3, 0xe8e0c8, [0.8, 0.02, 0.3], [0, 0.4, 0], 0.02)]);
    var fp = new T.PlaneGeometry(0.16, 0.24); fp.rotateX(-Math.PI / 2); M.footprint = G.merge([G.colorize(fp, 0x2a2218, 0.05)]);
    M.cot = G.merge([G.box(0.8, 0.1, 1.9, 0x4a5a34, [0, 0.42, 0]), G.box(0.06, 0.4, 0.06, 0x3a3a30, [-0.36, 0.2, -0.88]), G.box(0.06, 0.4, 0.06, 0x3a3a30, [0.36, 0.2, -0.88]), G.box(0.06, 0.4, 0.06, 0x3a3a30, [-0.36, 0.2, 0.88]), G.box(0.06, 0.4, 0.06, 0x3a3a30, [0.36, 0.2, 0.88]), G.box(0.5, 0.1, 0.3, 0x6a7050, [0, 0.52, -0.7])], 1);
    M.carcass = G.merge([G.box(0.9, 0.35, 0.4, 0x6a4a3a, [0, 0.18, 0]), G.box(0.3, 0.25, 0.25, 0x5a3a2a, [0.55, 0.15, 0])]);
    for (var mk in M) if (M[mk]) M[mk]._shared = true;
  };

  // ---------- big static builders ----------
  // returns merged geometry for a wrecked car centered at origin, facing +x
  LZ.buildCar = function(colIdx){
    var cols = [0x6a2a22, 0x2a4a6a, 0x5a5a40, 0x707070, 0x3a5a3a];
    var c = cols[Math.floor(colIdx * cols.length) % cols.length], P = G.part;
    var parts = [
      G.box(4.2, 0.8, 1.8, c, [0, 0.75, 0]), G.box(2.2, 0.7, 1.7, c, [-0.3, 1.5, 0]),
      G.box(2.0, 0.55, 1.75, 0x1a1e22, [-0.3, 1.5, 0], null, 0.05),
      G.box(4.3, 0.2, 1.9, 0x3a3a36, [0, 0.35, 0])
    ];
    var wh = [[1.4, 0.9], [1.4, -0.9], [-1.4, 0.9], [-1.4, -0.9]];
    for (var i = 0; i < 4; i++){ if (i === 2 && colIdx > 0.5) continue; parts.push(P(new T.CylinderGeometry(0.38, 0.38, 0.25, 7), 0x181818, [wh[i][0], 0.35, wh[i][1]], [Math.PI / 2, 0, 0])); }
    return G.merge(parts, 0.8);
  };
  LZ.buildHouse = function(rnd){
    var P = G.part, parts = [], W = 7, D = 6, H = 2.8, t = 0.2, wc = 0x8a6a48, rc = 0x5a3a2a;
    parts.push(G.box(W, 0.2, D, 0x6a5038, [0, 0.1, 0]));
    parts.push(G.box(W, H, t, wc, [0, H / 2, -D / 2]));
    parts.push(G.box(t, H, D, wc, [-W / 2, H / 2, 0]));
    parts.push(G.box(t, H, D, wc, [W / 2, H / 2, 0]));
    // front wall with door gap (door at x in [-0.6, 0.6])
    parts.push(G.box(W / 2 - 0.6, H, t, wc, [-(W / 4 + 0.3), H / 2, D / 2]));
    parts.push(G.box(W / 2 - 0.6, H, t, wc, [(W / 4 + 0.3), H / 2, D / 2]));
    parts.push(G.box(1.2, 0.6, t, wc, [0, H - 0.3, D / 2]));
    // gable roof
    var rl = Math.sqrt((D / 2 + 0.4) * (D / 2 + 0.4) + 1.6 * 1.6);
    var ang = Math.atan2(1.6, D / 2 + 0.4);
    parts.push(G.box(W + 0.6, 0.15, rl, rc, [0, H + 0.8, -(D / 4 + 0.2)], [ang, 0, 0]));
    parts.push(G.box(W + 0.6, 0.15, rl, rc, [0, H + 0.8, (D / 4 + 0.2)], [-ang, 0, 0]));
    var tri = new T.BufferGeometry(); // gable triangles
    var v = new Float32Array([-W / 2, H, -D / 2, -W / 2, H, D / 2, -W / 2, H + 1.6, 0, W / 2, H, D / 2, W / 2, H, -D / 2, W / 2, H + 1.6, 0]);
    tri.setAttribute('position', new T.BufferAttribute(v, 3)); tri.setAttribute('uv', new T.BufferAttribute(new Float32Array(12), 2));
    parts.push(P(tri, wc, null, null, null, 0.05));
    var tri2 = tri.clone(); // inner faces
    var v2 = new Float32Array([-W / 2, H, D / 2, -W / 2, H, -D / 2, -W / 2, H + 1.6, 0, W / 2, H, -D / 2, W / 2, H, D / 2, W / 2, H + 1.6, 0]);
    tri2.setAttribute('position', new T.BufferAttribute(v2, 3)); parts.push(P(tri2, wc, null, null, null, 0.05));
    // furniture
    parts.push(G.box(1.9, 0.45, 0.9, 0x6a5a4a, [-W / 2 + 1.2, 0.42, -D / 2 + 0.7]));
    parts.push(G.box(1.0, 0.8, 0.6, 0x5a4030, [W / 2 - 0.8, 0.5, -D / 2 + 0.6]));
    parts.push(G.box(0.9, 0.05, 0.9, 0x5a4030, [0.8, 0.8, -0.6])); parts.push(G.box(0.08, 0.7, 0.08, 0x5a4030, [0.8, 0.4, -0.6]));
    var g = G.merge(parts, 0.7);
    var cols = [ // OBB colliders in local space: [cx, cz, hx, hz]
      [0, -D / 2, W / 2, 0.15], [-W / 2, 0, 0.15, D / 2], [W / 2, 0, 0.15, D / 2],
      [-(W / 4 + 0.3), D / 2, (W / 2 - 0.6) / 2, 0.15], [(W / 4 + 0.3), D / 2, (W / 2 - 0.6) / 2, 0.15]];
    return { geo: g, cols: cols, W: W, D: D };
  };
  LZ.buildTower = function(){
    var parts = [], P = G.part, lc = 0x5a4a38;
    [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]].forEach(function(p){ parts.push(G.box(0.25, 6, 0.25, lc, [p[0], 3, p[1]])); });
    parts.push(G.box(3.4, 0.2, 3.4, 0x6a5a44, [0, 6, 0]));
    parts.push(G.box(3.4, 1.0, 0.1, 0x6a5a44, [0, 6.6, -1.7])); parts.push(G.box(3.4, 1.0, 0.1, 0x6a5a44, [0, 6.6, 1.7])); parts.push(G.box(0.1, 1.0, 3.4, 0x6a5a44, [-1.7, 6.6, 0]));
    parts.push(P(new T.ConeGeometry(2.6, 1.4, 4), 0x3a4a30, [0, 8.6, 0], [0, Math.PI / 4, 0]));
    for (var i = 0; i < 4; i++) parts.push(G.box(3.0, 0.08, 0.08, lc, [0, 1.5 + i * 1.3, 1.3], [0, 0, (i % 2 ? 0.6 : -0.6)]));
    return G.merge(parts, 0.8);
  };
  // Alpha 3.0: walk-in military tent. Open front (+z), closed back, vertical side walls + pitched roof.
  // Interior is real geometry seen through the opening; inner faces are double-built (no invisible walls).
  LZ.TENT = { hw: 2.0, hl: 2.5, wallH: 1.6, ridge: 3.0 };
  LZ.buildMilTent = function(){
    var parts = [], P = G.part, C = 0x4a5a34, Ci = 0x3a4628, t = LZ.TENT, hw = t.hw, hl = t.hl;
    function quad(a, b, c, d, col){ // two triangles, both faces (outer + inner)
      var g = new T.BufferGeometry();
      var v = [a, b, c, a, c, d, a, c, b, a, d, c], arr = [];
      v.forEach(function(p){ arr.push(p[0], p[1], p[2]); });
      g.setAttribute('position', new T.BufferAttribute(new Float32Array(arr), 3));
      g.setAttribute('uv', new T.BufferAttribute(new Float32Array(arr.length / 3 * 2), 2));
      var pg = P(g, col, null, null, null, 0.06);
      // inner side darker
      var cl = pg.attributes.color.array; for (var i = 18; i < cl.length; i++) cl[i] *= 0.72;
      return pg;
    }
    var W0 = t.wallH, R = t.ridge;
    parts.push(quad([-hw, 0, -hl], [-hw, 0, hl], [-hw, W0, hl], [-hw, W0, -hl], C));       // left wall
    parts.push(quad([hw, 0, hl], [hw, 0, -hl], [hw, W0, -hl], [hw, W0, hl], C));            // right wall
    parts.push(quad([-hw, W0, -hl], [-hw, W0, hl], [0, R, hl], [0, R, -hl], C));            // roof left
    parts.push(quad([0, R, -hl], [0, R, hl], [hw, W0, hl], [hw, W0, -hl], C));              // roof right
    parts.push(quad([hw, 0, -hl], [-hw, 0, -hl], [-hw, W0, -hl], [hw, W0, -hl], Ci));       // back wall
    var gb = new T.BufferGeometry(), gv = new Float32Array([-hw, W0, -hl, hw, W0, -hl, 0, R, -hl, -hw, W0, -hl, 0, R, -hl, hw, W0, -hl]);
    gb.setAttribute('position', new T.BufferAttribute(gv, 3)); gb.setAttribute('uv', new T.BufferAttribute(new Float32Array(12), 2)); parts.push(P(gb, Ci, null, null, null, 0.05));
    // front gable above the entrance (opening 2.6 m wide, 2.1 m high stays free)
    var gf = new T.BufferGeometry(), fv = new Float32Array([-hw, W0, hl, 0, R, hl, hw, W0, hl, -hw, W0, hl, hw, W0, hl, 0, R, hl]);
    gf.setAttribute('position', new T.BufferAttribute(fv, 3)); gf.setAttribute('uv', new T.BufferAttribute(new Float32Array(12), 2)); parts.push(P(gf, C, [0, 0.35, 0], null, [1, 0.75, 1], 0.05));
    parts.push(quad([-hw, 0, hl], [-1.3, 0, hl], [-1.3, W0, hl], [-hw, W0, hl], C));
    parts.push(quad([1.3, 0, hl], [hw, 0, hl], [hw, W0, hl], [1.3, W0, hl], C));
    // rolled door flaps, ridge pole, poles, groundsheet
    parts.push(P(new T.CylinderGeometry(0.12, 0.12, 2.0, 6), 0x3e4a2c, [-1.42, 1.0, hl + 0.08]));
    parts.push(P(new T.CylinderGeometry(0.12, 0.12, 2.0, 6), 0x3e4a2c, [1.42, 1.0, hl + 0.08]));
    parts.push(P(new T.CylinderGeometry(0.04, 0.04, 2 * hl + 0.2, 5), 0x5a4a30, [0, R - 0.05, 0], [Math.PI / 2, 0, 0]));
    parts.push(G.box(0.08, R, 0.08, 0x5a4a30, [0, R / 2, hl - 0.1])); parts.push(G.box(0.08, R, 0.08, 0x5a4a30, [0, R / 2, -hl + 0.1]));
    parts.push(G.box(2 * hw - 0.1, 0.03, 2 * hl - 0.1, 0x3a3a2a, [0, 0.02, 0], null, 0.04));
    parts.push(G.box(0.8, 0.06, 0.06, 0x2a2a20, [-hw - 0.4, 0.05, hl + 0.3], [0, 0.5, 0])); parts.push(G.box(0.8, 0.06, 0.06, 0x2a2a20, [hw + 0.4, 0.05, hl + 0.3], [0, -0.5, 0]));
    return G.merge(parts, 0.6);
  };
  // collider boxes of the tent in local space [cx, cz, hx, hz]; front stays open
  LZ.tentColliders = function(){ var t = LZ.TENT; return [[-t.hw, 0, 0.08, t.hl], [t.hw, 0, 0.08, t.hl], [0, -t.hl, t.hw, 0.08], [-1.65, t.hl, 0.35, 0.1], [1.65, t.hl, 0.35, 0.1]]; };
  LZ.buildCaveTunnel = function(len){
    var parts = [], P = G.part, R = 3.6;
    var g = new T.CylinderGeometry(R, R, len + 2, 9, 4, true, Math.PI / 2, Math.PI);
    parts.push(P(g, 0x5d5a54, [0, 0, len / 2 - 1], [Math.PI / 2, 0, 0], [1, 1, 1], 0.25));
    var gi = new T.CylinderGeometry(R - 0.05, R - 0.05, len + 2, 9, 4, true, Math.PI / 2, Math.PI);
    gi = G.part(gi, 0x2a2826, [0, 0, len / 2 - 1], [Math.PI / 2, 0, 0], [1, 1, 1], 0.3);
    var idx = gi.attributes.position.array; // flip inner faces
    for (var i = 0; i < idx.length; i += 9){ for (var k = 0; k < 3; k++){ var tmp = idx[i + 3 + k]; idx[i + 3 + k] = idx[i + 6 + k]; idx[i + 6 + k] = tmp; } }
    gi.computeVertexNormals(); parts.push(gi);
    parts.push(P(new T.DodecahedronGeometry(R, 0), 0x4d4a46, [0, 0, len + 0.5], null, [1, 1, 0.5]));
    for (i = 0; i < 6; i++) parts.push(P(new T.DodecahedronGeometry(1.4 + (i % 3) * 0.5, 0), 0x6a665e, [(i % 2 ? 1 : -1) * (R + 0.2), 0.5 + (i % 3), i * len / 6], [i, i * 2, 0]));
    return G.merge(parts, 0.5);
  };
})();
