/* LAST ZONE - utilities: RNG, noise, math */
'use strict';
var LZ = window.LZ = window.LZ || {};
(function(){
  LZ.rng = function(seed){
    var a = seed >>> 0;
    return function(){
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  };
  function hash2(ix, iz, seed){
    var h = (Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed, 1442695041)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }
  LZ.hash2 = hash2;
  LZ.noise = function(x, z, seed){
    var ix = Math.floor(x), iz = Math.floor(z);
    var fx = x - ix, fz = z - iz;
    var ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
    var a = hash2(ix, iz, seed), b = hash2(ix + 1, iz, seed), c = hash2(ix, iz + 1, seed), d = hash2(ix + 1, iz + 1, seed);
    return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
  };
  LZ.fbm = function(x, z, oct, seed){
    var s = 0, amp = 0.5, f = 1, norm = 0;
    for (var i = 0; i < oct; i++){ s += amp * LZ.noise(x * f, z * f, seed + i * 17); norm += amp; amp *= 0.5; f *= 2.03; }
    return s / norm;
  };
  LZ.ridge = function(x, z, oct, seed){
    var s = 0, amp = 0.5, f = 1, norm = 0;
    for (var i = 0; i < oct; i++){ var n = 1 - Math.abs(LZ.noise(x * f, z * f, seed + i * 31) * 2 - 1); s += amp * n * n; norm += amp; amp *= 0.5; f *= 2.1; }
    return s / norm;
  };
  LZ.clamp = function(v, a, b){ return v < a ? a : (v > b ? b : v); };
  LZ.lerp = function(a, b, t){ return a + (b - a) * t; };
  LZ.smooth = function(a, b, v){ var t = LZ.clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  // distance from point to segment, returns {d, t}
  LZ.segDist = function(px, pz, ax, az, bx, bz, out){
    var dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
    var t = l2 > 0 ? ((px - ax) * dx + (pz - az) * dz) / l2 : 0;
    t = t < 0 ? 0 : (t > 1 ? 1 : t);
    var cx = ax + dx * t - px, cz = az + dz * t - pz;
    out.d = Math.sqrt(cx * cx + cz * cz); out.t = t; return out;
  };
  LZ.angDiff = function(a, b){ var d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
  LZ.fmtTime = function(h){ var hh = Math.floor(h) % 24, mm = Math.floor((h - Math.floor(h)) * 60); return (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm; };
})();
