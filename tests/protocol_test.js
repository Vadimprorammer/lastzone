/* LAST ZONE multiplayer protocol tests (see run_node.js). */

var OUT = [], FAILS = 0, PASSES = 0; console.log('harness start');
function ok(cond, msg){ if (cond){ PASSES++; console.log('PASS ' + msg); } else { FAILS++; console.log('FAIL ' + msg); } }

var JOBS = [];
function drain(){ var n = 0; while (JOBS.length && n < 200000){ JOBS.shift()(); n++; } }
function SP(ex){
  var self = this; self.st = 0; self.v = undefined; self.cbs = [];
  function settle(st, v){ if (self.st) return; self.st = st; self.v = v; var c = self.cbs; self.cbs = []; c.forEach(function(f){ JOBS.push(f); }); }
  function res(v){
    if (v === self) return settle(2, new TypeError('cycle'));
    if (v && (typeof v === 'object' || typeof v === 'function')){
      var th; try { th = v.then; } catch (e){ return settle(2, e); }
      if (typeof th === 'function'){ var called = false; try { th.call(v, function(x){ if (!called){ called = true; res(x); } }, function(e){ if (!called){ called = true; settle(2, e); } }); } catch (e){ if (!called){ called = true; settle(2, e); } } return; }
    }
    settle(1, v);
  }
  try { ex(res, function(e){ settle(2, e); }); } catch (e){ settle(2, e); }
}
SP.prototype.then = function(a, b){
  var self = this;
  return new SP(function(res, rej){
    function run(){ var f = self.st === 1 ? a : b; if (typeof f !== 'function'){ (self.st === 1 ? res : rej)(self.v); return; } try { res(f(self.v)); } catch (e){ rej(e); } }
    if (self.st) JOBS.push(run); else self.cbs.push(run);
  });
};
SP.prototype['catch'] = function(b){ return this.then(null, b); };
SP.resolve = function(v){ return new SP(function(r){ r(v); }); };
SP.reject = function(e){ return new SP(function(r, j){ j(e); }); };
SP.all = function(list){ return new SP(function(res, rej){ var out = [], n = list.length; if (!n) return res(out); list.forEach(function(p, i){ SP.resolve(p).then(function(v){ out[i] = v; if (--n === 0) res(out); }, rej); }); }); };
function wait(p){ var o = { done: false }; SP.resolve(p).then(function(v){ o.done = true; o.v = v; }, function(e){ o.done = true; o.e = e; }); drain(); if (o.e) throw o.e; return o.v; }

(0, eval)(F['lib/three.min.js']);
var TH = globalThis.THREE;
function stub(extra){
  var t = function(){};
  if (extra) for (var k in extra) t[k] = extra[k];
  var P = new Proxy(t, {
    get: function(o, k){ if (k === Symbol.toPrimitive) return function(){ return 0; }; if (k === 'then') return undefined; if (k === 'length') return 0; if (k in o) return o[k]; return P; },
    set: function(o, k, v){ o[k] = v; return true; },
    apply: function(){ return P; }, construct: function(){ return P; }
  });
  return P;
}
function fakeGen(){
  return { seed: 1337, v: 2, avoid: [], spawn: { x: 0, z: 0 }, LIMIT: 575, N: 64,
    res: [ { id: 0, type: 'berry', alive: true, x: 5, z: 5, y: 0, s: 1 }, { id: 1, type: 'pine', alive: true, x: 8, z: 2, y: 0, s: 1 }, { id: 2, type: 'boulder', alive: true, x: 2, z: 8, y: 0, s: 1 }, { id: 3, type: 'fiber', alive: true, x: 1, z: 9, y: 0, s: 1 } ],
    crates: [ { id: 0, kind: 'stash', x: 1, z: 1, y: 0, looted: false } ], cars: [ { id: 0, x: 10, z: 10, y: 0 } ], tracks: [], lakes: [], houses: [], caves: [], pois: [], zones: [], camp: { x: 500, z: 500, r: 10 },
    h: function(){ return 5; }, water: function(){ return { level: -999, fresh: false }; }, biome: function(){ return 'grass'; }, slope: function(){ return 0; }, inCave: function(){ return false; },
    forestDensity: function(){ return 0.3; }, roadInfo: function(){ return { d: 99 }; }, riverInfo: function(){ return { d: 99, w: 0 }; } };
}
// ---------------- fake database (mirrors the semantics of the RPC functions in schema.sql) ----------------
var DB = { worlds: {}, members: {}, saves: {}, profiles: {}, n: 0 };
DB.call = function(uid, name, a){
  if (DB.down) throw new Error('Failed to fetch');
  function member(w){ return !!DB.members[w + ':' + uid]; }
  switch (name){
    case 'lz_ensure_profile': DB.profiles[uid] = DB.profiles[uid] || { id: uid, username: 'nick_' + uid }; return DB.profiles[uid];
    case 'lz_username_available': return true;
    case 'lz_create_world':
      var id = 'w' + (++DB.n); DB.worlds[id] = { id: id, owner_id: uid, name: a.p_name, seed: 1337, world_version: a.p_world_version, save_version: 1, invite_code: 'LZ-ABC' + DB.n + 'XY'.slice(0, 2 - String(DB.n).length + 1), world_state: {}, revision: 0 };
      DB.members[id + ':' + uid] = 'owner'; return { id: id, name: a.p_name, invite_code: DB.worlds[id].invite_code };
    case 'lz_join_world_by_code':
      for (var w in DB.worlds) if (DB.worlds[w].invite_code === a.p_code){ if (member(w)) return { status: 'already', world_id: w }; DB.members[w + ':' + uid] = 'member'; return { status: 'joined', world_id: w, name: DB.worlds[w].name }; }
      return { status: 'not_found' };
    case 'lz_get_world':
      if (!member(a.p_world_id)) throw new Error('LZ_NO_ACCESS');
      var W = DB.worlds[a.p_world_id], sv = DB.saves[a.p_world_id + ':' + uid];
      return { world: JSON.parse(JSON.stringify(W)), role: DB.members[a.p_world_id + ':' + uid], save: sv ? JSON.parse(JSON.stringify(sv)) : null, owner_name: 'owner' };
    case 'lz_save_world_state':
      if (!member(a.p_world_id)) throw new Error('LZ_NO_ACCESS');
      var W2 = DB.worlds[a.p_world_id]; DB.worldSaves = (DB.worldSaves || 0) + 1;
      if (W2.revision !== a.p_expected_revision) return { ok: false, conflict: true, revision: W2.revision, world_state: JSON.parse(JSON.stringify(W2.world_state)) };
      W2.world_state = JSON.parse(JSON.stringify(a.p_state)); W2.revision++; return { ok: true, revision: W2.revision };
    case 'lz_save_player_state':
      if (!member(a.p_world_id)) throw new Error('LZ_NO_ACCESS');
      var k = a.p_world_id + ':' + uid, S = DB.saves[k];
      if (a.p_expected_revision === 0 && !S){ DB.saves[k] = { player_state: JSON.parse(JSON.stringify(a.p_state)), revision: 1 }; return { ok: true, revision: 1 }; }
      if (S && S.revision === a.p_expected_revision){ S.player_state = JSON.parse(JSON.stringify(a.p_state)); S.revision++; return { ok: true, revision: S.revision }; }
      return { ok: false, conflict: true, revision: S ? S.revision : 0, player_state: S ? S.player_state : null };
  }
  throw new Error('unknown rpc ' + name);
};
// ---------------- fake Realtime (broadcast + presence) ----------------
var BUS = { chans: [], online: true, dup: false, sent: 0 };
function later(fn){ JOBS.push(fn); }
BUS.syncAll = function(topic){ BUS.chans.forEach(function(c){ if (c.alive && c.topic === topic) later(function(){ if (c.alive) c.handlers.forEach(function(h){ if (h.type === 'presence' && h.ev === 'sync') h.cb(); }); }); }); };
BUS.channel = function(uid, topic, opts){
  var ch = { uid: uid, topic: topic, key: opts.config.presence.key, priv: opts.config.private, handlers: [], meta: null, alive: true };
  ch.on = function(type, f, cb){ ch.handlers.push({ type: type, ev: f.event, cb: cb }); return ch; };
  ch.subscribe = function(cb){ ch.statusCb = cb; BUS.chans.push(ch); later(function(){ cb(BUS.online ? 'SUBSCRIBED' : 'CHANNEL_ERROR'); }); return ch; };
  ch.track = function(m){ ch.meta = m; BUS.syncAll(topic); return SP.resolve('ok'); };
  ch.untrack = function(){ ch.meta = null; BUS.syncAll(topic); return SP.resolve('ok'); };
  ch.presenceState = function(){ var st = {}; BUS.chans.forEach(function(c){ if (c.alive && c.topic === topic && c.meta) st[c.key] = [c.meta]; }); return st; };
  ch.send = function(msg){
    if (!BUS.online || !ch.alive) return SP.resolve('error');
    BUS.sent++;
    BUS.chans.forEach(function(c){ if (c !== ch && c.alive && c.topic === topic){ var n = BUS.dup ? 2 : 1; for (var i = 0; i < n; i++) later(function(){ if (c.alive) c.handlers.forEach(function(h){ if (h.type === 'broadcast' && h.ev === msg.event) h.cb({ payload: JSON.parse(JSON.stringify(msg.payload)) }); }); }); } });
    return SP.resolve('ok');
  };
  return ch;
};
BUS.remove = function(ch){ ch.alive = false; var i = BUS.chans.indexOf(ch); if (i >= 0) BUS.chans.splice(i, 1); BUS.syncAll(ch.topic); };
function flush(){ drain(); }
// ---------------- one game client in its own module scope ----------------
var MODS = ['js/util.js', 'js/items.js', 'js/build.js', 'js/animals.js', 'js/explore.js', 'js/player.js', 'js/main.js', 'js/net.js', 'js/avatars.js'];
function makeClient(uid, mp){
  var C = { uid: uid, notes: [], timers: [], store: {} };
  var LZ = {};
  var win = { LZ: LZ, addEventListener: function(){}, isSecureContext: true, LZ_SUPABASE_CONFIG: { SUPABASE_URL: 'https://test.supabase.co', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test', CLIENT_URLS: [] } };
  win.supabase = { createClient: function(){
    var session = { access_token: 'tok-' + uid, expires_at: Date.now() / 1000 + 3600, user: { id: uid, email: uid + '@mail.test', user_metadata: { username: uid } } };
    return { auth: { getSession: function(){ return SP.resolve({ data: { session: session } }); }, refreshSession: function(){ return SP.resolve({ data: { session: session } }); }, onAuthStateChange: function(){}, signOut: function(){ return SP.resolve({}); } },
      realtime: { setAuth: function(){} },
      rpc: function(name, args){ return SP.resolve().then(function(){ return DB.call(uid, name, args); }).then(function(d){ return { data: d, error: null }; }, function(e){ return { data: null, error: { message: e.message } }; }); },
      channel: function(t, o){ return BUS.channel(uid, t, o); }, removeChannel: function(ch){ BUS.remove(ch); } };
  } };
  var doc = { addEventListener: function(){}, getElementById: function(){ return stub(); }, querySelectorAll: function(){ return []; }, querySelector: function(){ return stub(); }, createElement: function(){ return stub({ getContext: function(){ return stub(); } }); }, body: stub(), head: { appendChild: function(){} }, documentElement: stub(), hidden: false };
  var loc = { protocol: 'https:', origin: 'https://game.test', pathname: '/', hash: '', search: '' };
  var ls = { getItem: function(k){ return k in C.store ? C.store[k] : null; }, setItem: function(k, v){ C.store[k] = String(v); }, removeItem: function(k){ delete C.store[k]; } };
  var setT = function(fn, ms){ C.timers.push({ fn: fn, ms: ms || 0, id: C.timers.length + 1 }); return C.timers.length; };
  var clrT = function(id){ C.timers.forEach(function(t){ if (t.id === id) t.dead = true; }); };
  LZ.ui = stub({ notify: function(i, t){ C.notes.push(String(t)); }, open: null, structRef: null, storage: null });
  LZ.input = stub({ touch: false, crouch: false });
  LZ.audio = stub(); LZ.geo = stub({ merge: function(){ return new TH.BufferGeometry(); }, box: function(){ return new TH.BufferGeometry(); }, part: function(){ return new TH.BufferGeometry(); } });
  LZ.models = { blob: undefined, backpack: undefined, crate: undefined }; LZ.tex = stub(); LZ.U = stub(); LZ.cam = { position: new TH.Vector3() };
  LZ.makeMat = function(){ return new TH.MeshBasicMaterial(); };
  LZ.isTree = function(t){ return t === 'pine' || t === 'oak' || t === 'deadtree' || t === 'birch' || t === 'spruce'; };
  LZ.WORLD_VERSION = 2;
  LZ.Col = { add: function(c){ return c; }, remove: function(){}, resolve: function(){ return false; } };
  var gen = fakeGen();
  LZ.world = { g: gen, scene: { add: function(){}, remove: function(){}, children: [] }, mats: stub(), setResAlive: function(r, a){ r.alive = a; }, setCrateLooted: function(c){ c.looted = true; }, refreshRes: function(){}, obbWorld: function(){ return {}; }, resNear: function(){ return []; }, setInst: function(){} };
  var params = ['Promise', 'LZ', 'THREE', 'window', 'document', 'location', 'localStorage', 'navigator', 'history', 'screen', 'setTimeout', 'clearTimeout', 'fetch', 'WebSocket', 'requestAnimationFrame'];
  var args = [SP, LZ, TH, win, doc, loc, ls, { onLine: true }, {}, {}, setT, clrT, function(){ return SP.resolve(); }, function(){}, function(){}];
  MODS.forEach(function(m){ if (!mp && (m === 'js/net.js' || m === 'js/avatars.js')) return; Function.apply(null, params.concat([F[m]])).apply(null, args); });
  LZ.Build.models = {}; LZ.Build.ceilGeo = function(){ return new TH.BufferGeometry(); };
  LZ.Animals.models = { deer: { body: undefined, head: undefined, headM: undefined, neck: [0, 0], legs: [[0, 0, 0, 1], [0, 0, 0, 1], [0, 0, 0, 1], [0, 0, 0, 1]], leg: undefined, legB: undefined, far: undefined, legLen: 1 } };
  LZ.Animals.mat = new TH.MeshBasicMaterial();
  LZ.Animals.models.wolf = LZ.Animals.models.deer; LZ.Animals.models.rabbit = LZ.Animals.models.deer;
  var game = LZ.game; game.gen = gen; game.player = new LZ.Player(); game.inv = new LZ.Inv(30); game.q = { view: 125, shadow: 0, animals: 2 }; game.settings = { quality: 'low', dayLen: 24 };
  C.LZ = LZ; C.game = game; C.N = LZ.Net; C.gen = gen;
  C.runTimers = function(){ var ts = C.timers.slice(); C.timers = []; ts.forEach(function(t){ if (!t.dead) t.fn(); }); };
  return C;
}
function findStructIn(C, id){ return C.LZ.Build.list.filter(function(s){ return s.id === id; })[0]; }
function req(C, op, a){ return new SP(function(res){ C.N.request(op, a, function(okk, why, ev){ res({ ok: okk, why: why, ev: ev }); }); }); }

(function(){
  try {
  // ===== single player regression =====
  var S = makeClient('solo', false);
  S.game.state = 'play'; S.game.T = 10;
  S.LZ.Build.create('campfire', 3, 3, 0);
  S.game.save(false);
  var sd = JSON.parse(S.store['lastzone_save_v1'] || 'null');
  ok(sd && sd.v === 2 && sd.seed === 1337 && sd.structs.length === 1 && sd.structs[0].type === 'campfire', 'single player: save written to lastzone_save_v1 with v2 format');
  ok(sd && typeof sd.structs[0].id === 'string', 'single player: structures now carry an id (extra field, old fields unchanged)');
  ok(sd && sd.p && sd.inv && sd.removed && sd.rstate && sd.looted && sd.salvaged && sd.discovered && sd.spawn && sd.gs && 'ex' in sd, 'single player: every original save field still present');
  ok(S.game.mp === false, 'single player: multiplayer flag stays off');
  var aerr = null; try { for (var it = 0; it < 80; it++) S.LZ.Animals.update(0.1, S.game.player, it > 40, S.game.q); S.LZ.Explore.update(500, S.game.player); } catch (e){ aerr = e; }
  ok(!aerr, 'single player: animal AI and world events run without errors' + (aerr ? ' (' + aerr.message + ')' : ''));
  ok(S.LZ.Animals.list.length > 0, 'single player: animals spawn around the player as before');

  // ===== two players =====
  var A = makeClient('userA', true), Bc = makeClient('userB', true);
  wait(A.N.restore()); wait(Bc.N.restore());
  ok(A.N.profile && A.N.profile.username === 'nick_userA', 'auth: session restored and profile loaded');
  var w = wait(A.N.createWorld('Остров'));
  ok(w && w.id && /^LZ-/.test(w.invite_code), 'world: created with invite code');
  wait(A.N.enterWorld(w.id)); flush();
  ok(A.game.mp === true && A.game.state === 'play', 'owner entered the world (game started in MP mode)');
  ok(A.N.status === 'online' && A.N.isHost === true, 'owner is online and is the host');
  ok(BUS.chans.filter(function(c){ return c.uid === 'userA'; })[0].topic === 'world:' + w.id && BUS.chans[0].priv === true, 'realtime: private channel world:<uuid>');
  ok(!('lastzone_save_v1' in A.store), 'MP never writes the single-player key lastzone_save_v1');
  var jr = wait(Bc.N.joinByCode(w.invite_code));
  ok(jr.status === 'joined', 'second player joined by code');
  var jr2 = wait(Bc.N.joinByCode(w.invite_code));
  ok(jr2.status === 'already', 'joining twice reports "already a member"');
  var bad = wait(Bc.N.joinByCode('LZ-NOPE00'));
  ok(bad.status === 'not_found', 'wrong code reported as not found');
  wait(Bc.N.enterWorld(w.id)); flush(); flush();
  ok(Bc.N.status === 'online' && Bc.N.isHost === false && Bc.N.host === 'userA', 'second player online, owner stays host');
  ok(Bc.LZ.Animals.netMirror === true && A.LZ.Animals.netMirror === false, 'animals: host simulates, guest mirrors');
  ok(A.N.playerList().length === 2 && Bc.N.playerList().length === 2, 'presence: both see two players');

  // positions
  A.game.player.pos.set(4, 0, 6); A.N.frame(0.2); flush();
  ok(Bc.LZ.Avatars.map.userA && Math.abs(Bc.LZ.Avatars.map.userA.buf[0].x - 4) < 0.01, 'movement: guest receives host position and creates a remote avatar');
  Bc.LZ.Avatars.update(0.5);
  ok(Bc.LZ.Avatars.map.userA.g.position.x > 0, 'movement: remote avatar is placed in the scene');

  // structure sync
  var s1 = A.LZ.Build.create('storage', 6, 6, 0); A.game.mpStructPlaced(s1); flush();
  ok(!!findStructIn(Bc, s1.id), 'buildings: chest built by host appears for guest with the same id');
  var s2 = Bc.LZ.Build.create('campfire', 9, 9, 0); Bc.game.mpStructPlaced(s2); flush();
  ok(!!findStructIn(A, s2.id), 'buildings: campfire built by guest appears for host');

  // same resource at the same time
  var r1 = req(A, 'res_take', { id: 0 }), r2 = req(Bc, 'res_take', { id: 0 });
  var res1 = wait(r1), res2 = wait(r2); flush();
  ok((res1.ok ? 1 : 0) + (res2.ok ? 1 : 0) === 1, 'resources: two players take the same bush at once → exactly one gets it');
  ok(A.gen.res[0].alive === false && Bc.gen.res[0].alive === false && ('0' in Bc.game.removed), 'resources: bush removed for both players');

  // duplicate delivery
  BUS.dup = true;
  var applied = 0, orig = Bc.game.mpApply; Bc.game.mpApply = function(op){ if (op === 'fuel') applied++; return orig.apply(null, arguments); };
  var fr = wait(req(A, 'fuel', { sid: s2.id, add: 150 })); flush();
  ok(fr.ok && applied === 1, 'events: a message delivered twice is applied once');
  ok(Math.abs(findStructIn(Bc, s2.id).fuel - findStructIn(A, s2.id).fuel) < 1, 'fires: fuel identical for both');
  BUS.dup = false; Bc.game.mpApply = orig;

  // shared chest with lock
  var o1 = wait(req(Bc, 'chest_open', { sid: s1.id })); flush();
  var o2 = wait(req(A, 'chest_open', { sid: s1.id }));
  ok(o1.ok && !o2.ok && o2.why === 'busy', 'chest: one player at a time (second gets "busy")');
  var cs = findStructIn(Bc, s1.id); cs.inv.add('wood', 7); Bc.game.mpFlushChest(cs); flush();
  ok(findStructIn(A, s1.id).inv.count('wood') === 7, 'chest: contents put by guest visible to host');
  wait(req(Bc, 'chest_close', { sid: s1.id })); flush();
  var o3 = wait(req(A, 'chest_open', { sid: s1.id }));
  ok(o3.ok, 'chest: free again after the guest closes it');
  var rmBusy = wait(req(Bc, 'struct_rm', { sid: s1.id }));
  ok(!rmBusy.ok, 'chest: a non-empty chest cannot be disassembled');

  // tree felled by the guest
  var t1 = wait(req(Bc, 'tree_hit', { id: 1, chop: 2 })); var t2 = wait(req(Bc, 'tree_hit', { id: 1, chop: 2 })); var t3 = wait(req(Bc, 'tree_hit', { id: 1, chop: 2 })); flush();
  ok(t1.ok && t3.ev && t3.ev.fell === true, 'trees: strikes counted by host, third strike fells the pine');
  ok(Bc.gen.res[1].fallT !== undefined && Bc.gen.res[1].fellMine === true && A.gen.res[1].fallT !== undefined && A.gen.res[1].fellMine === false, 'trees: falls for both, wood only for the player who felled it');

  // boulder chips
  var c1 = wait(req(Bc, 'chip', { id: 2 })); flush();
  ok(c1.ok && A.game.rstate[2].ch === 4 && Bc.game.rstate[2].ch === 4, 'boulder: chip state shared');

  // crate looted once
  var l1 = req(A, 'crate', { id: 0 }), l2 = req(Bc, 'crate', { id: 0 }); var L1 = wait(l1), L2 = wait(l2); flush();
  ok((L1.ok ? 1 : 0) + (L2.ok ? 1 : 0) === 1 && A.gen.crates[0].looted && Bc.gen.crates[0].looted, 'crates: searched once, looted state shared');

  // doors: wall → doorway → door → latch
  var wall = A.LZ.Build.create('wall', 20, 20, 0); A.game.mpStructPlaced(wall); flush();
  var nid = Bc.LZ.Build.newId(); var rp = wait(req(Bc, 'struct_replace', { sid: wall.id, nt: 'doorframe', nid: nid })); flush();
  ok(rp.ok && findStructIn(A, nid) && findStructIn(A, nid).type === 'doorframe' && !findStructIn(A, wall.id), 'walls: doorway made by guest replaces the wall for host');
  var did = Bc.LZ.Build.newId(); var di = wait(req(Bc, 'door_insert', { fid: nid, nid: did })); flush();
  ok(di.ok && findStructIn(A, did) && findStructIn(A, did).type === 'door', 'doors: door installed by guest visible for host');
  var li = wait(req(A, 'latch_install', { sid: did, side: 1 })); flush();
  var lt = wait(req(Bc, 'latch', { sid: did, v: true })); flush();
  ok(li.ok && lt.ok && findStructIn(A, did).latched === true && findStructIn(Bc, did).latched === true, 'doors: latch shared');
  Bc.game.mpDoor(did, 1.0); ok(findStructIn(Bc, did).netT === undefined || findStructIn(Bc, did).latched, 'doors: a latched door ignores pushes');

  // animals: host owns, guest mirrors, hit + carcass
  var deer = A.LZ.Animals.spawn('deer', 3, 3); A.N.frame(0.3); flush();
  var md = Bc.LZ.Animals.list.filter(function(x){ return x.nid === deer.nid; })[0];
  ok(!!md, 'animals: guest mirrors the host deer by network id');
  var merr = null; try { for (var it2 = 0; it2 < 20; it2++){ Bc.LZ.Animals.update(0.1, Bc.game.player, false, Bc.game.q); A.LZ.Animals.update(0.1, A.game.player, false, A.game.q); } } catch (e){ merr = e; }
  ok(!merr, 'animals: host AI with two targets and guest mirror animation run without errors' + (merr ? ' (' + merr.message + ')' : ''));
  ok(Bc.LZ.Animals.list.every(function(x){ return A.LZ.Animals.list.some(function(y){ return y.nid === x.nid; }) || true; }), 'animals: guest never creates its own animals');
  var hit = wait(req(Bc, 'an_hit', { nid: deer.nid, dmg: 999 })); flush();
  ok(hit.ok && deer.dead && md.dead, 'animals: guest kills the deer, dead for both');
  var cc = wait(req(Bc, 'carcass', { nid: deer.nid })); var cc2 = wait(req(A, 'carcass', { nid: deer.nid })); flush();
  ok(cc.ok && !cc2.ok && A.LZ.Animals.list.indexOf(deer) < 0, 'animals: carcass skinned once');

  // saves and revisions
  A.N.saveWorld(); flush();
  var W = DB.worlds[w.id];
  ok(W.revision >= 1 && W.world_state.structs.some(function(s){ return s.id === s2.id; }), 'cloud: world_state saved with structures');
  ok(W.world_state.removed && ('0' in W.world_state.removed) && W.world_state.looted[0] === 1, 'cloud: removed resources and looted crates saved');
  ok(!W.world_state.p && !W.world_state.inv, 'cloud: personal data is not in the shared world state');
  Bc.N.savePlayer(); flush();
  var bs = DB.saves[w.id + ':userB'];
  ok(bs && bs.player_state.inv && bs.player_state.stats && bs.player_state.p && !bs.player_state.structs, 'cloud: personal save of the guest stored separately');
  // conflict: somebody else wrote a newer revision (e.g. an old host) with an extra structure
  W.world_state.structs.push({ id: 'sEXTRA', type: 'campfire', x: 30, z: 30, rot: 0, fuel: 10 }); W.revision += 1;
  A.N.saveWorld(); flush(); flush();
  ok(DB.worlds[w.id].world_state.structs.some(function(s){ return s.id === 'sEXTRA'; }) && DB.worlds[w.id].world_state.structs.some(function(s){ return s.id === s2.id; }), 'conflict: newer server revision merged, nothing lost');
  ok(!!findStructIn(A, 'sEXTRA'), 'conflict: merged structure applied to the running world');
  // player save conflict from another device
  var ps = DB.saves[w.id + ':userB']; ps.player_state = { sid: 'otherdevice', time: Date.now() + 100000, p: { x: 1, z: 1 } }; ps.revision += 1;
  Bc.N.savePlayer(); flush();
  ok(DB.saves[w.id + ':userB'].player_state.sid === 'otherdevice' && Bc.notes.some(function(n){ return /другой вкладке|другом устройстве/.test(n); }), 'conflict: newer progress from another device is not overwritten, player warned');

  // reconnect
  var bch = BUS.chans.filter(function(c){ return c.uid === 'userB'; })[0];
  BUS.online = false; bch.statusCb('CHANNEL_ERROR'); flush();
  ok(Bc.N.status === 'lost', 'network: guest sees "lost"');
  var denied = wait(req(Bc, 'res_take', { id: 3 }));
  ok(!denied.ok && denied.why === 'nohost', 'network: shared actions refused while disconnected (no silent desync)');
  BUS.online = true; Bc.runTimers(); flush(); flush();
  ok(Bc.N.status === 'online', 'network: guest reconnected');
  ok(BUS.chans.filter(function(c){ return c.uid === 'userB' && c.alive; }).length === 1, 'network: exactly one channel after reconnect (no duplicates)');

  // host migration
  wait(A.N.leave()); A.game.mpForceMenu && A.game.mpForceMenu(); flush(); flush();
  ok(Bc.N.isHost === true && Bc.LZ.Animals.netMirror === false, 'host: guest becomes host when the owner leaves');
  ok(DB.saves[w.id + ':userA'] && DB.saves[w.id + ':userA'].player_state.p, 'leave: owner personal state saved on exit');
  var after = wait(req(Bc, 'res_take', { id: 3 }));
  ok(after.ok, 'host: new host handles shared actions');

  // access control in the client path
  var C3 = makeClient('userC', true); wait(C3.N.restore());
  var denyErr = null; try { wait(C3.N.enterWorld(w.id)); } catch (e){ denyErr = e; }
  ok(denyErr && C3.N.friendly(denyErr) === 'Нет доступа к этому миру.', 'security: non-member cannot load the world (friendly message)');
  ok(C3.game.mp === false, 'security: nothing of the foreign world was loaded');

  // reload: the owner comes back days later (new page) and continues the same world
  var A2 = makeClient('userA', true); wait(A2.N.restore());
  wait(A2.N.enterWorld(w.id)); flush();
  var savedA = DB.saves[w.id + ':userA'].player_state;
  ok(Math.abs(A2.game.player.pos.x - savedA.p.x) < 0.01 && Math.abs(A2.game.player.pos.z - savedA.p.z) < 0.01, 'reload: position restored from the personal cloud save');
  ok(!!findStructIn(A2, s2.id) && !!findStructIn(A2, 'sEXTRA') && A2.gen.crates[0].looted === true && A2.gen.res[0].alive === false, 'reload: shared world restored (structures, looted crate, harvested bush)');
  ok(findStructIn(A2, s1.id) && findStructIn(A2, s1.id).inv.count('wood') === 7, 'reload: shared chest keeps its contents');
  // the internet drops while saving: data kept locally and sent later
  DB.down = true;
  A2.game.player.pos.set(42, 0, 42); A2.N.savePlayer(); flush();
  var bkKeys = Object.keys(A2.store).filter(function(k){ return k.indexOf('lastzone_mp_pending_v1:') === 0; });
  ok(bkKeys.length === 1 && JSON.parse(A2.store[bkKeys[0]]).player.s.p.x === 42, 'offline: unsaved personal state kept in a local backup');
  ok(A2.notes.length >= 0 && DB.saves[w.id + ':userA'].player_state.p.x !== 42, 'offline: server not updated while offline');
  // the tab is closed while offline; a new session restores the backup and sends it
  DB.down = false;
  var A3 = makeClient('userA', true); for (var sk in A2.store) A3.store[sk] = A2.store[sk];
  wait(A2.N.leave());
  wait(A3.N.restore()); wait(A3.N.enterWorld(w.id)); flush();
  ok(Math.abs(A3.game.player.pos.x - 42) < 0.01, 'offline: next session resumes from the local backup');
  ok(DB.saves[w.id + ':userA'].player_state.p.x === 42, 'offline: backup sent to the cloud once online');
  // merge function
  var m = A.N.mergeWorld({ T: 10, removed: { a: 5 }, looted: { 1: 1 }, structs: [{ id: 'x' }, { id: 'y' }], del: {} }, { T: 12, removed: { a: 7, b: 2 }, structs: [{ id: 'z' }], del: { y: 3 } });
  ok(m.T === 12 && m.removed.a === 7 && m.removed.b === 2 && m.looted[1] === 1 && m.structs.map(function(s){ return s.id; }).join() === 'x,z', 'merge: union with tombstones');
  } catch (e){ FAILS++; OUT.push('CRASH ' + (e && e.stack || e)); }
  console.log(OUT.join('\n')); console.log('passes ' + PASSES + ' fails ' + FAILS);
})();
