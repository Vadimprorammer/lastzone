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
    // up to 4 point lights (campfires, torches); how many are used is set by the lighting quality
    uLP: { value: [new T.Vector3(0, -999, 0), new T.Vector3(0, -999, 0), new T.Vector3(0, -999, 0), new T.Vector3(0, -999, 0)] },
    uLC: { value: [new T.Vector3(), new T.Vector3(), new T.Vector3(), new T.Vector3()] },
    uLR: { value: [14, 14, 14, 14] },
    uFogMode: { value: 1 },        // 0 = simple linear, 1 = smooth, 2 = smooth + low ground mist
    uMist: { value: 0 },
    uMistY: { value: 4 },
    uTime: { value: 0 }
  };
  var VS = [
    'uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec3 uAmb; uniform vec3 uGndAmb; uniform float uSnap; uniform vec2 uSnapRes;',
    'uniform vec3 uLP[4]; uniform vec3 uLC[4]; uniform float uLR[4]; uniform vec2 uUvOff; uniform float uEmis; uniform float uWave; uniform float uTime; uniform float uSway; uniform float uAO;',
    'varying vec3 vCol; varying vec2 vUv; varying vec3 vAff; varying float vDist; varying float vWY;',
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
    '  for (int i = 0; i < 4; i++) { vec3 fd = uLP[i] - wp.xyz; float fl = max(0.0, 1.0 - length(fd) / uLR[i]);',
    '    light += uLC[i] * fl * fl * (0.55 + 0.45 * max(dot(n, normalize(fd + vec3(0.0001))), 0.0)); }',
    '  vWY = wp.y;',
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
    'uniform float uFogMode; uniform float uMist; uniform float uMistY;',
    'varying vec3 vCol; varying vec2 vUv; varying vec3 vAff; varying float vDist; varying float vWY;',
    'void main(){',
    '  float ak = uAffine * uAffK;',
    '  vec2 uv = ak > 0.0 ? mix(vUv, vAff.xy / vAff.z, ak * smoothstep(3.0, 9.0, vAff.z)) : vUv;',
    '  vec4 t = texture2D(map, uv);',
    '  if (t.a < 0.5) discard;',
    '  vec3 col = vCol * t.rgb;',
    '  float l = dot(col, vec3(0.299, 0.587, 0.114));',
    '  col = mix(vec3(l), col, uSat);',
    '  float f = smoothstep(uFogNear, uFogFar, vDist);',
    '  if (uFogMode < 0.5) f = clamp((vDist - uFogNear) / max(uFogFar - uFogNear, 1.0), 0.0, 1.0); else f = f * f * (3.0 - 2.0 * f);',
    '  if (uFogMode > 1.5 && uMist > 0.0) { float mi = uMist * (1.0 - smoothstep(uMistY, uMistY + 10.0, vWY)) * smoothstep(6.0, 60.0, vDist); f = max(f, min(mi, 0.8)); }',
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

  // soft blob shadows (contact shadows under trees, rocks, animals): cheap transparent quads, no shadow maps
  LZ.makeShadowMat = function(){
    var u = { map: { value: LZ.tex.blob }, uShadow: LZ.U.uShadow || (LZ.U.uShadow = { value: 0.5 }), uFogNear: LZ.U.uFogNear, uFogFar: LZ.U.uFogFar };
    return new T.ShaderMaterial({
      uniforms: u, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
      vertexShader: 'varying vec2 vUv; varying float vDist; void main(){ vec4 lp = vec4(position, 1.0);\n#ifdef USE_INSTANCING\n lp = instanceMatrix * lp;\n#endif\n vec4 mv = viewMatrix * modelMatrix * lp; vDist = length(mv.xyz); vUv = uv; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform sampler2D map; uniform float uShadow; uniform float uFogNear; uniform float uFogFar; varying vec2 vUv; varying float vDist; void main(){ float a = texture2D(map, vUv).a * uShadow * (1.0 - smoothstep(uFogNear, uFogFar, vDist)); if (a < 0.01) discard; gl_FragColor = vec4(0.0, 0.0, 0.0, floor(a * 16.0 + 0.5) / 16.0); }'
    });
  };
  // texture filtering: 0 = nearest (PS1), 1 = bilinear, 2 = bilinear + mipmaps
  LZ.setTexFilter = function(mode){
    if (!LZ.tex) return;
    for (var k in LZ.tex){
      var t = LZ.tex[k]; if (!t || !t.isTexture || k === 'blob') continue;
      t.magFilter = mode ? T.LinearFilter : T.NearestFilter;
      t.minFilter = mode === 2 ? T.LinearMipmapLinearFilter : (mode ? T.LinearFilter : T.NearestFilter);
      t.generateMipmaps = mode === 2; t.needsUpdate = true;
    }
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
    // radial blob for soft shadows (alpha only)
    tex.blob = makeTex(32, function(ctx, s){
      var gr = ctx.createRadialGradient(s / 2, s / 2, 1, s / 2, s / 2, s / 2);
      gr.addColorStop(0, 'rgba(0,0,0,0.9)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.clearRect(0, 0, s, s); ctx.fillStyle = gr; ctx.fillRect(0, 0, s, s);
    }, 11);
    tex.blob.magFilter = T.LinearFilter; tex.blob.minFilter = T.LinearFilter;
    // footprints atlas: row 0 deer hooves, row 1 wolf paws, row 2 large unknown three-toed prints, row 3 boot prints
    tex.tracks = makeTex(64, function(ctx, s){
      ctx.clearRect(0, 0, s, s); ctx.fillStyle = '#fff';
      function ell(x, y, rx, ry){ ctx.beginPath(); ctx.ellipse ? ctx.ellipse(x, y, rx, ry, 0, 0, 6.29) : ctx.arc(x, y, rx, 0, 6.29); ctx.fill(); }
      for (var k = 0; k < 2; k++){ var bx = 8 + k * 32, by = 4; ell(bx + 4, by + 6, 2.2, 4); ell(bx + 9, by + 6, 2.2, 4); ell(bx + 18, by + 10, 2.2, 4); ell(bx + 23, by + 10, 2.2, 4); }
      for (k = 0; k < 2; k++){ var px = 10 + k * 32, py = 20; ell(px + 5, py + 7, 3.2, 2.6); ell(px + 1, py + 2, 1.2, 1.4); ell(px + 4, py + 0.5, 1.2, 1.4); ell(px + 7, py + 0.5, 1.2, 1.4); ell(px + 10, py + 2, 1.2, 1.4); }
      var qx = 10, qy = 34; ell(qx + 10, qy + 11, 5, 3.5); ctx.fillRect(qx + 9, qy + 1, 2, 9); ctx.save(); ctx.translate(qx + 10, qy + 10); ctx.rotate(-0.6); ctx.fillRect(-1, -10, 2, 9); ctx.rotate(1.2); ctx.fillRect(-1, -10, 2, 9); ctx.restore();
      qx = 40; ell(qx + 10, qy + 11, 5, 3.5); ctx.fillRect(qx + 9, qy + 1, 2, 9); ctx.save(); ctx.translate(qx + 10, qy + 10); ctx.rotate(-0.6); ctx.fillRect(-1, -10, 2, 9); ctx.rotate(1.2); ctx.fillRect(-1, -10, 2, 9); ctx.restore();
      for (k = 0; k < 2; k++){ var ux = 12 + k * 30, uy = 50; ell(ux + 3, uy + 4, 3, 4); ell(ux + 3, uy + 11, 2.4, 2.5); }
    }, 12);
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
    M.carcass = G.merge([G.box(0.9, 0.35, 0.4, 0x6a4a3a, [0, 0.18, 0]), G.box(0.3, 0.25, 0.25, 0x5a3a2a, [0.55, 0.15, 0])]);
    // ---- Alpha 3.1: more varied nature ----
    // birch: pale trunk with dark bands, light airy crown
    M.birchHi = G.merge([P(cyl(0.13, 0.2, 4.4, 6), 0xd9d4c6, [0, 2.2, 0], null, null, 0.06), P(cyl(0.145, 0.15, 0.09, 6), 0x2c2a26, [0, 1.1, 0]), P(cyl(0.14, 0.145, 0.07, 6), 0x2c2a26, [0, 2.05, 0]), P(cyl(0.135, 0.14, 0.08, 6), 0x2c2a26, [0, 3.0, 0]),
      P(cyl(0.04, 0.06, 1.3, 4), 0xcfcabb, [0.45, 3.6, 0.1], [0, 0, -0.7]), P(ico(1.35), 0x7c9c4a, [0, 4.9, 0], null, [1, 1.35, 1]), P(ico(1.0), 0x88a852, [0.75, 4.1, 0.35]), P(ico(0.9), 0x6f8f44, [-0.6, 4.3, -0.45])]);
    M.birchLo = G.merge([P(cyl(0.15, 0.2, 4.4, 4), 0xd9d4c6, [0, 2.2, 0]), P(ico(1.6), 0x7c9c4a, [0, 4.8, 0], null, [1, 1.3, 1])]);
    // spruce: tall, dark and narrow (old northern forest)
    M.spruceHi = G.merge([P(cyl(0.15, 0.27, 2.2), 0x4e3624, [0, 1.1, 0]), P(cone(1.75, 2.6), 0x2b4530, [0, 2.4, 0]), P(cone(1.45, 2.4), 0x2f4b33, [0, 3.7, 0]), P(cone(1.1, 2.2), 0x33513a, [0, 5.0, 0]), P(cone(0.72, 1.9), 0x37573d, [0, 6.2, 0]), P(cone(0.35, 1.2), 0x3a5b40, [0, 7.3, 0])]);
    M.spruceLo = G.merge([P(cyl(0.18, 0.27, 2.0, 4), 0x4e3624, [0, 1.0, 0]), P(cone(1.7, 7.0, 5), 0x2f4b34, [0, 4.6, 0])]);
    // ground cover (decoration, no interaction)
    var fr = [];
    for (i = 0; i < 6; i++){ var fa = i / 6 * 6.28; fr.push(P(new T.ConeGeometry(0.09, 0.85, 3), i % 2 ? 0x4c7a38 : 0x58863e, [Math.cos(fa) * 0.28, 0.22, Math.sin(fa) * 0.28], [Math.sin(fa) * 1.0, 0, -Math.cos(fa) * 1.0], [1, 1, 0.35])); }
    M.fern = G.merge(fr);
    var fl = [];
    for (i = 0; i < 5; i++){ var la = i * 1.3, lr = 0.12 + (i % 3) * 0.1, fc = [0xe8d24a, 0xf0f0e8, 0x9a6ac8, 0xe8d24a, 0xd85a4a][i];
      fl.push(P(cyl(0.012, 0.015, 0.32, 3), 0x5a7a3a, [Math.cos(la) * lr, 0.16, Math.sin(la) * lr])); fl.push(G.box(0.07, 0.05, 0.07, fc, [Math.cos(la) * lr, 0.34, Math.sin(la) * lr], null, 0.1)); }
    M.flowers = G.merge(fl);
    var rd = [];
    for (i = 0; i < 7; i++){ var ra = i * 0.9, rr2 = 0.08 + (i % 3) * 0.12, rh = 1.1 + (i % 4) * 0.22; rd.push(P(new T.ConeGeometry(0.03, rh, 3), i % 2 ? 0x8a9a58 : 0x7a8c4c, [Math.cos(ra) * rr2, rh / 2, Math.sin(ra) * rr2], [Math.cos(ra) * 0.08, 0, Math.sin(ra) * 0.08]));
      if (i % 3 === 0) rd.push(P(cyl(0.035, 0.035, 0.2, 5), 0x5a3a22, [Math.cos(ra) * rr2, rh * 0.82, Math.sin(ra) * rr2])); }
    M.reeds = G.merge(rd);
    M.driftwood = G.merge([P(cyl(0.13, 0.19, 2.3, 6), 0xa8a08e, [0, 0.13, 0], [0, 0, Math.PI / 2], null, 0.08), P(cyl(0.05, 0.08, 0.8, 4), 0x9a927e, [0.6, 0.25, 0.2], [0.9, 0, 0.6]), P(cyl(0.04, 0.06, 0.6, 4), 0x9a927e, [-0.7, 0.2, -0.15], [-0.8, 0, -0.4])]);
    M.rockflat = G.merge([P(dode(0.9), 0x77746c, [0, 0.15, 0], [0.2, 0.7, 0], [1.5, 0.35, 1.1]), P(dode(0.4), 0x85827a, [0.8, 0.12, 0.5], null, [1, 0.6, 1])]);
    // flat quads for shadows and footprints
    var sq = new T.PlaneGeometry(1, 1); sq.rotateX(-Math.PI / 2); M.blob = sq;
    M.track = [0, 1, 2, 3].map(function(row){
      var q = new T.PlaneGeometry(0.5, 0.5); q.rotateX(-Math.PI / 2);
      var uv = q.attributes.uv.array; for (var u = 1; u < uv.length; u += 2) uv[u] = (3 - row + uv[u]) / 4;
      for (u = 0; u < uv.length; u += 2) uv[u] = uv[u] * 0.5;
      return G.colorize(q, row === 2 ? 0x2a2620 : 0x3a3024, 0);
    });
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
    // roof slopes: the back panel (-Z) rises towards the ridge with -ang, the front panel (+Z) with +ang.
    // The panel is lifted by half its thickness so its underside rests on the wall tops and gable edges.
    var lift = 0.075 / Math.cos(ang);
    parts.push(G.box(W + 0.6, 0.15, rl, rc, [0, H + 0.8 + lift, -(D / 4 + 0.2)], [-ang, 0, 0]));
    parts.push(G.box(W + 0.6, 0.15, rl, rc, [0, H + 0.8 + lift, (D / 4 + 0.2)], [ang, 0, 0]));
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
    parts.push(G.box(3.4, 1.0, 0.1, 0x6a5a44, [0, 6.6, -1.7])); parts.push(G.box(3.4, 1.0, 0.1, 0x6a5a44, [0, 6.6, 1.7])); parts.push(G.box(0.1, 1.0, 3.3, 0x6a5a44, [-1.7, 6.6, 0])); // ends stop at the front/back rails (no coplanar overlap)
    parts.push(P(new T.ConeGeometry(2.6, 1.4, 4), 0x3a4a30, [0, 8.6, 0], [0, Math.PI / 4, 0]));
    for (var i = 0; i < 4; i++) parts.push(G.box(3.0, 0.08, 0.08, lc, [0, 1.5 + i * 1.3, 1.3], [0, 0, (i % 2 ? 0.6 : -0.6)]));
    return G.merge(parts, 0.8);
  };
  // Military tent: field ridge tent with an open front entrance (same world, no loading).
  // Footprint matches the colliders set in world.js: side walls at x = ±1.15, back wall at z = -1.85, entrance at z = +1.7.
  LZ.buildMilTent = function(){
    var parts = [], P = G.part, c = 0x4a5a34, dark = 0x3e4c2c, pole = 0x5a4a30;
    var HW = 1.15, Z0 = -1.85, Z1 = 1.7, LEN = Z1 - Z0, ZM = (Z0 + Z1) / 2, WH = 0.7, RH = 2.3;
    var run = HW, rise = RH - WH, sl = Math.sqrt(run * run + rise * rise), a = Math.atan2(rise, run);
    // two roof slopes from the low side walls up to the ridge (an A, not a V)
    parts.push(G.box(sl + 0.12, 0.05, LEN + 0.2, c, [-HW / 2, WH + rise / 2, ZM], [0, 0, a]));
    parts.push(G.box(sl + 0.12, 0.05, LEN + 0.2, c, [HW / 2, WH + rise / 2, ZM], [0, 0, -a]));
    // low side walls under the slopes
    parts.push(G.box(0.04, WH, LEN, dark, [-HW, WH / 2, ZM]));
    parts.push(G.box(0.04, WH, LEN, dark, [HW, WH / 2, ZM]));
    // closed back wall: rectangle + gable triangle, both faces
    var sh = new T.Shape(); sh.moveTo(-HW, 0); sh.lineTo(HW, 0); sh.lineTo(HW, WH); sh.lineTo(0, RH); sh.lineTo(-HW, WH); sh.lineTo(-HW, 0);
    parts.push(P(new T.ShapeGeometry(sh), dark, [0, 0, Z0 + 0.02], null, null, 0.05));
    parts.push(P(new T.ShapeGeometry(sh), dark, [0, 0, Z0 - 0.02], [0, Math.PI, 0], null, 0.05));
    // front: entrance flaps rolled up along both front roof edges
    parts.push(P(new T.CylinderGeometry(0.07, 0.07, sl, 6), dark, [-HW / 2, WH + rise / 2, Z1 + 0.05], [0, 0, a - Math.PI / 2]));
    parts.push(P(new T.CylinderGeometry(0.07, 0.07, sl, 6), dark, [HW / 2, WH + rise / 2, Z1 + 0.05], [0, 0, Math.PI / 2 - a]));
    // frame: ridge pole, front A-poles along the entrance edges, back centre pole
    parts.push(P(new T.CylinderGeometry(0.04, 0.04, LEN + 0.3, 5), pole, [0, RH - 0.03, ZM], [Math.PI / 2, 0, 0]));
    parts.push(P(new T.CylinderGeometry(0.035, 0.035, Math.sqrt(HW * HW + RH * RH), 5), pole, [-HW / 2, RH / 2, Z1 - 0.02], [0, 0, -Math.atan2(HW, RH)]));
    parts.push(P(new T.CylinderGeometry(0.035, 0.035, Math.sqrt(HW * HW + RH * RH), 5), pole, [HW / 2, RH / 2, Z1 - 0.02], [0, 0, Math.atan2(HW, RH)]));
    parts.push(P(new T.CylinderGeometry(0.04, 0.04, RH, 5), pole, [0, RH / 2, Z0 + 0.06]));
    // groundsheet inside
    parts.push(G.box(HW * 2 - 0.14, 0.03, LEN - 0.14, 0x3a3a2a, [0, 0.045, ZM])); // raised off the ground plane: no depth fight with the terrain
    // guy ropes from the eaves to stakes in the ground
    [Z0 + 0.4, ZM, Z1 - 0.4].forEach(function(z){
      [-1, 1].forEach(function(sd){
        var x0 = sd * HW, y0 = WH, x1 = sd * (HW + 0.9), dx = x1 - x0, ln = Math.sqrt(dx * dx + y0 * y0);
        parts.push(G.box(ln, 0.015, 0.015, 0xb0a888, [(x0 + x1) / 2, y0 / 2, z], [0, 0, Math.atan2(-y0, dx)], 0));
        parts.push(P(new T.CylinderGeometry(0.03, 0.02, 0.3, 4), 0x4a3a22, [x1, 0.1, z]));
      });
    });
    return G.merge(parts, 0.55);
  };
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
