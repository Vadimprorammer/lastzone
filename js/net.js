/* LAST ZONE — Multiplayer network layer (Supabase Auth + PostgreSQL RPC + Realtime Broadcast/Presence).
   Loaded for every session but completely idle until the player opens МУЛЬТИПЛЕЕР.
   The Supabase browser client (pinned v2) is loaded on demand, so single player never depends on the network.

   Architecture (first version, host-authoritative):
   - one private Realtime channel per world: "world:<uuid>", allowed only to members (RLS on realtime.messages);
   - Presence lists who is online; the HOST is the world owner when online, otherwise the member online the longest;
   - every client keeps a full mirror of the shared world; changes of the shared world are REQUESTS sent to the host,
     the host validates them against its state, applies them and broadcasts EVENTS (unique ids, applied once);
   - the host runs animal AI, regrowth, weather and the shared clock, and writes world_state to PostgreSQL
     through an RPC with a revision check; every player writes only their own player_state the same way;
   - positions are never written to the database: they travel as Broadcast messages 5–10 times a second. */
'use strict';
(function(){
  var CFG = window.LZ_SUPABASE_CONFIG || {};
  var N = LZ.Net = {
    sb: null, session: null, user: null, profile: null, ready: false,
    status: 'off',          // off | connecting | online | lost | reconnecting
    world: null, role: null, worldId: null,
    host: null, isHost: false, online: {}, sessionId: rid(10),
    worldRev: 0, playerRev: 0, inWorld: false
  };
  function rid(n){
    var a = 'abcdefghijklmnopqrstuvwxyz0123456789', s = '', buf = null;
    try { if (window.crypto && window.crypto.getRandomValues){ buf = new Uint8Array(n); window.crypto.getRandomValues(buf); } } catch (e){}
    for (var i = 0; i < n; i++) s += a.charAt((buf ? buf[i] : Math.floor(Math.random() * 256)) % 36);
    return s;
  }
  N.rid = rid;
  function now(){ return Date.now(); }
  function esc(s){ return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  N.esc = esc;
  function log(){ try { if (window.console && console.info) console.info.apply(console, ['[LZ net]'].concat([].slice.call(arguments))); } catch (e){} }

  // ---------------------------------------------------------------- availability
  N.availability = function(){
    if (location.protocol === 'file:') return { ok: false, why: 'file' };
    if (!CFG.SUPABASE_URL || !CFG.SUPABASE_PUBLISHABLE_KEY) return { ok: false, why: 'config' };
    if (!/^https:\/\/[^\s/]+/.test(CFG.SUPABASE_URL) && !/^http:\/\/(localhost|127\.0\.0\.1)/.test(CFG.SUPABASE_URL)) return { ok: false, why: 'config' };
    if (/service_role|sb_secret_/.test(CFG.SUPABASE_PUBLISHABLE_KEY)) return { ok: false, why: 'secret' };
    if (typeof Promise === 'undefined' || typeof fetch === 'undefined' || typeof WebSocket === 'undefined') return { ok: false, why: 'browser' };
    return { ok: true };
  };

  // ---------------------------------------------------------------- friendly errors (never show raw PostgreSQL errors)
  var ERR = {
    LZ_AUTH: 'Сессия истекла. Войдите снова.', LZ_NO_ACCESS: 'Нет доступа к этому миру.', LZ_NOT_FOUND: 'Мир не найден (возможно, он удалён).',
    LZ_NOT_OWNER: 'Это может сделать только владелец мира.', LZ_BAD_NAME: 'Название мира: от 1 до 40 символов.', LZ_BAD_INPUT: 'Неверные данные запроса.',
    LZ_TOO_MANY_WORLDS: 'Можно создать не больше 20 миров. Удалите ненужный мир.', LZ_NO_PROFILE: 'Профиль игрока не найден. Выйдите и войдите снова.',
    LZ_CODE_FAILED: 'Не удалось создать код приглашения. Попробуйте ещё раз.', LZ_TOO_LARGE: 'Сохранение слишком большое.', LZ_BAD_STATE: 'Повреждённые данные сохранения.',
    LZ_OWNER_CANNOT_LEAVE: 'Владелец не может покинуть свой мир — его можно только удалить.', LZ_USERNAME_TAKEN: 'Этот никнейм уже занят.'
  };
  N.friendly = function(e){
    if (!e) return 'Неизвестная ошибка.';
    var m = String(e.message || e.error_description || e.msg || e);
    for (var k in ERR) if (m.indexOf(k) >= 0) return ERR[k];
    if (/Failed to fetch|NetworkError|Network request failed|Load failed|fetch|ERR_INTERNET|timeout/i.test(m) || (navigator.onLine === false)) return 'Нет соединения с сервером. Проверьте интернет.';
    if (/Invalid login credentials/i.test(m)) return 'Неверная почта или пароль.';
    if (/Email not confirmed/i.test(m)) return 'Почта не подтверждена. Откройте письмо от Supabase и перейдите по ссылке, затем войдите.';
    if (/already registered|already been registered|User already exists/i.test(m)) return 'Этот email уже зарегистрирован. Войдите или восстановите пароль.';
    if (/Password should be at least|password.*(short|characters)/i.test(m)) return 'Пароль слишком короткий (минимум 6 символов).';
    if (/weak password|Password is known|pwned/i.test(m)) return 'Слишком простой пароль. Придумайте другой.';
    if (/rate limit|too many requests|429/i.test(m)) return 'Слишком много попыток. Подождите минуту и попробуйте снова.';
    if (/invalid.*email|Unable to validate email|email address.*invalid/i.test(m)) return 'Неверный адрес электронной почты.';
    if (/Signups not allowed|signup.*disabled/i.test(m)) return 'Регистрация отключена в настройках Supabase (Authentication → Sign In / Providers).';
    if (/JWT|token|refresh/i.test(m)) return 'Сессия истекла. Войдите снова.';
    if (/permission denied|row-level security|42501/i.test(m)) return 'Нет прав на это действие. Проверьте, что schema.sql выполнен полностью.';
    if (/function .* does not exist|Could not find the function|PGRST202/i.test(m)) return 'База данных не настроена: выполните supabase/schema.sql в SQL Editor.';
    if (/relation .* does not exist|42P01/i.test(m)) return 'База данных не настроена: выполните supabase/schema.sql в SQL Editor.';
    log('unmapped error', m);
    return 'Ошибка сервера. Попробуйте ещё раз.';
  };

  // ---------------------------------------------------------------- client loading (pinned Supabase JS v2)
  var loading = null;
  function loadScript(url){
    return new Promise(function(res, rej){
      var s = document.createElement('script'); s.src = url; s.async = true; s.crossOrigin = 'anonymous';
      var t = setTimeout(function(){ s.onload = s.onerror = null; rej(new Error('timeout')); }, 15000);
      s.onload = function(){ clearTimeout(t); res(); };
      s.onerror = function(){ clearTimeout(t); if (s.parentNode) s.parentNode.removeChild(s); rej(new Error('Failed to fetch client')); };
      document.head.appendChild(s);
    });
  }
  N.init = function(){
    if (N.ready) return Promise.resolve(true);
    if (loading) return loading;
    var av = N.availability(); if (!av.ok) return Promise.reject(new Error('unavailable:' + av.why));
    var urls = (CFG.CLIENT_URLS || []).slice();
    loading = new Promise(function(res, rej){
      (function next(){
        if (window.supabase && window.supabase.createClient) return res();
        var u = urls.shift(); if (!u) return rej(new Error('Failed to fetch client'));
        loadScript(u).then(function(){ if (window.supabase && window.supabase.createClient) res(); else next(); }, next);
      })();
    }).then(function(){
      N.sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_PUBLISHABLE_KEY, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'lastzone_auth_v1' },
        realtime: { params: { eventsPerSecond: 30 } }
      });
      N.sb.auth.onAuthStateChange(function(ev, session){
        N.session = session || null; N.user = session ? session.user : null;
        if (session && N.sb.realtime && N.sb.realtime.setAuth){ try { N.sb.realtime.setAuth(session.access_token); } catch (e){} }
        if (ev === 'SIGNED_OUT'){ N.profile = null; if (N.inWorld && LZ.game.mp) N.kickedOut('Вы вышли из аккаунта.'); }
        if (LZ.mpui && LZ.mpui.onAuth) LZ.mpui.onAuth(ev);
      });
      N.ready = true; loading = null; return true;
    }, function(e){ loading = null; throw e; });
    return loading;
  };
  function rpc(name, args){
    return N.sb.rpc(name, args || {}).then(function(r){ if (r.error) throw r.error; return r.data; });
  }
  N.rpc = rpc;

  // ---------------------------------------------------------------- auth
  N.restore = function(){
    return N.init().then(function(){ return N.sb.auth.getSession(); }).then(function(r){
      N.session = r.data && r.data.session || null; N.user = N.session ? N.session.user : null;
      if (!N.user) return null;
      return N.loadProfile().then(function(){ return N.user; });
    });
  };
  N.loadProfile = function(){
    var meta = (N.user && N.user.user_metadata) || {};
    return rpc('lz_ensure_profile', { p_username: meta.username || '' }).then(function(p){ N.profile = p; return p; });
  };
  N.validNick = function(n){ return /^[A-Za-z0-9_\u0410-\u044F\u0401\u0451\u0406\u0456\u0407\u0457\u0404\u0454\u0490\u0491-]{3,20}$/.test(n || ''); };
  N.signUp = function(email, pass, nick){
    nick = (nick || '').trim();
    if (!N.validNick(nick)) return Promise.reject(new Error('Никнейм: 3–20 символов (буквы, цифры, _ и -).'));
    return N.init().then(function(){ return rpc('lz_username_available', { p_name: nick }); }).then(function(ok){
      if (!ok) throw new Error('LZ_USERNAME_TAKEN');
      var redirect = location.origin + location.pathname;
      return N.sb.auth.signUp({ email: email, password: pass, options: { data: { username: nick }, emailRedirectTo: redirect } });
    }).then(function(r){
      if (r.error) throw r.error;
      // with "Confirm email" enabled Supabase returns no session (and, for an existing address, a user without identities)
      if (r.data && r.data.user && r.data.user.identities && r.data.user.identities.length === 0) throw new Error('User already registered');
      if (!r.data.session) return { confirm: true };
      N.session = r.data.session; N.user = r.data.user;
      return N.loadProfile().then(function(){ return { confirm: false }; });
    });
  };
  N.signIn = function(email, pass){
    return N.init().then(function(){ return N.sb.auth.signInWithPassword({ email: email, password: pass }); }).then(function(r){
      if (r.error) throw r.error;
      N.session = r.data.session; N.user = r.data.user;
      return N.loadProfile();
    });
  };
  N.signOut = function(){
    if (!N.sb) return Promise.resolve();
    return N.sb.auth.signOut().then(function(){ N.session = null; N.user = null; N.profile = null; }, function(){ N.session = null; N.user = null; N.profile = null; });
  };
  N.resetPassword = function(email){
    return N.init().then(function(){ return N.sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname }); }).then(function(r){ if (r.error) throw r.error; });
  };
  N.uid = function(){ return N.user ? N.user.id : null; };
  N.nick = function(){ return N.profile ? N.profile.username : '???'; };

  // ---------------------------------------------------------------- worlds API (all through RPC with checks in the database)
  N.listWorlds = function(){ return rpc('lz_list_my_worlds'); };
  N.members = function(worldId){ return rpc('lz_list_world_members', { p_world_id: worldId }); };
  N.joinByCode = function(code){ return rpc('lz_join_world_by_code', { p_code: code }); };
  N.deleteWorld = function(worldId){ return rpc('lz_delete_world', { p_world_id: worldId }).then(function(r){ clearBackup(worldId); return r; }); };
  N.leaveWorld = function(worldId){ return rpc('lz_leave_world', { p_world_id: worldId }).then(function(r){ clearBackup(worldId); return r; }); };
  N.regenInvite = function(worldId){ return rpc('lz_regenerate_invite', { p_world_id: worldId }); };
  N.kick = function(worldId, userId){ return rpc('lz_kick_member', { p_world_id: worldId, p_user_id: userId }); };
  N.newSeed = function(){
    var v = 0;
    try { var a = new Uint32Array(1); window.crypto.getRandomValues(a); v = a[0] % 999999999; } catch (e){ v = Math.floor(Math.random() * 999999999); }
    return v + 1;
  };
  N.createWorld = function(name){
    return rpc('lz_create_world', { p_name: name, p_seed: N.newSeed(), p_world_version: LZ.WORLD_VERSION, p_save_version: N.SAVE_VERSION });
  };
  N.SAVE_VERSION = 1;

  // ---------------------------------------------------------------- pure helpers: merging two versions of the shared world
  function own(o, k){ return Object.prototype.hasOwnProperty.call(o, k); }
  function union(a, b){ var o = {}, k; a = a || {}; b = b || {}; for (k in a) if (own(a, k)) o[k] = a[k]; for (k in b) if (own(b, k)) o[k] = b[k]; return o; }
  function mergeMax(a, b){ var o = union(a, b), k; a = a || {}; b = b || {}; for (k in o) if (own(a, k) && own(b, k)) o[k] = Math.max(+a[k] || 0, +b[k] || 0); return o; }
  function mergeRstate(a, b){
    var o = {}, k; a = a || {}; b = b || {};
    for (k in a) if (own(a, k)) o[k] = a[k];
    for (k in b) if (own(b, k)){
      if (!o[k]) { o[k] = b[k]; continue; }
      var x = o[k], y = b[k], m = {};
      ['hp', 'tw', 'ch'].forEach(function(f){ if (x[f] !== undefined || y[f] !== undefined) m[f] = Math.min(x[f] === undefined ? 1e9 : x[f], y[f] === undefined ? 1e9 : y[f]); });
      if (x.t || y.t) m.t = Math.max(x.t || 0, y.t || 0);
      o[k] = m;
    }
    return o;
  }
  function trimTomb(o, max){
    var ks = Object.keys(o || {}); if (ks.length <= max) return o || {};
    ks.sort(function(p, q){ return (+o[q] || 0) - (+o[p] || 0); });
    var r = {}; for (var i = 0; i < max; i++) r[ks[i]] = o[ks[i]]; return r;
  }
  function structKey(s){ return s.id || ('n:' + s.type + ':' + s.x + ':' + s.z); }
  function mergeById(a, b, del, keyf){
    var map = {}, order = [];
    (a || []).forEach(function(s){ var k = keyf(s); if (!map[k]) order.push(k); map[k] = s; });
    (b || []).forEach(function(s){ var k = keyf(s); if (!map[k]) order.push(k); map[k] = s; }); // local version wins
    return order.filter(function(k){ return !(del && del[k]); }).map(function(k){ return map[k]; });
  }
  N.mergeWorld = function(S, L){
    S = S || {}; L = L || {};
    var M = union(S, L);
    var tS = +S.T || 0, tL = +L.T || 0; M.T = Math.max(tS, tL) || 8;
    M.removed = mergeMax(S.removed, L.removed);
    M.rstate = mergeRstate(S.rstate, L.rstate);
    M.looted = union(S.looted, L.looted);
    M.salvaged = union(S.salvaged, L.salvaged);
    M.discovered = union(S.discovered, L.discovered);
    M.del = trimTomb(union(S.del, L.del), 400);
    M.structs = mergeById(S.structs, L.structs, M.del, structKey);
    var eS = S.ex || {}, eL = L.ex || {}, taken = trimTomb(union(eS.taken, eL.taken), 300);
    M.ex = { t: eL.t || eS.t || 200, taken: taken, finds: mergeById(eS.finds, eL.finds, taken, function(f){ return f.id || ('f:' + f.k + ':' + f.x + ':' + f.z); }).slice(-12) };
    // structures removed on one side and changed on the other stay removed (tombstones win)
    return M;
  };
  N._test = { union: union, mergeMax: mergeMax, mergeRstate: mergeRstate, trimTomb: trimTomb };

  // ---------------------------------------------------------------- local backup of unsaved cloud data (never touches lastzone_save_v1)
  var BK = 'lastzone_mp_pending_v1:';
  function bkKey(w){ return BK + w + ':' + (N.uid() || 'anon'); }
  function readBackup(w){ try { return JSON.parse(localStorage.getItem(bkKey(w))) || null; } catch (e){ return null; } }
  function writeBackup(kind, state, base){
    if (!N.worldId) return;
    var b = readBackup(N.worldId) || {};
    b[kind] = { s: state, rev: base, t: now() };
    try { localStorage.setItem(bkKey(N.worldId), JSON.stringify(b)); }
    catch (e){ if (kind === 'world'){ delete b.world; try { localStorage.setItem(bkKey(N.worldId), JSON.stringify(b)); } catch (e2){} } }
  }
  function clearBackupKind(kind, t0){
    if (!N.worldId) return;
    var b = readBackup(N.worldId); if (!b || !b[kind]) return;
    if (b[kind].t <= t0){ delete b[kind]; try { if (b.player || b.world) localStorage.setItem(bkKey(N.worldId), JSON.stringify(b)); else localStorage.removeItem(bkKey(N.worldId)); } catch (e){} }
  }
  function clearBackup(w){ try { localStorage.removeItem(bkKey(w)); } catch (e){} }

  // ---------------------------------------------------------------- cloud saves with revisions
  var S = { player: null, world: null };
  function resetSaves(){ S.player = { inflight: false, pending: false, retryAt: 0, backoff: 0, blocked: false, conflicts: 0 }; S.world = { inflight: false, pending: false, retryAt: 0, backoff: 0, blocked: false, conflicts: 0 }; }
  resetSaves();
  N.lastSaveOk = 0;
  function saveUi(state, msg){ if (LZ.mpui && LZ.mpui.setSave) LZ.mpui.setSave(state, msg); }
  N.savePlayer = function(){ S.player.pending = true; pump('player'); };
  N.saveWorld = function(){ if (N.isHost){ S.world.pending = true; pump('world'); } };
  N.saveAll = function(manual){ N.savePlayer(); N.saveWorld(); if (manual) N.manualSave = true; };
  function isAuthErr(e){ var m = String(e && (e.message || e) || ''); return /JWT|token|LZ_AUTH|401/i.test(m); }
  function pump(kind){
    var st = S[kind];
    if (!N.inWorld || st.inflight || !st.pending || st.blocked) return;
    if (kind === 'world' && !N.isHost){ st.pending = false; return; }
    if (st.retryAt && now() < st.retryAt) return;
    var state = kind === 'player' ? LZ.game.mpPlayerState() : LZ.game.mpWorldState();
    if (!state) { st.pending = false; return; }
    send1(kind, state, kind === 'player' ? N.playerRev : N.worldRev, N.worldId, false);
  }
  function send1(kind, state, base, worldId, final){
    var st = S[kind], t0 = now();
    if (kind === 'player') writeBackup('player', state, base);
    st.pending = false; st.inflight = true; saveUi('saving');
    return rpc(kind === 'player' ? 'lz_save_player_state' : 'lz_save_world_state', { p_world_id: worldId, p_state: state, p_expected_revision: base }).then(function(r){
      st.inflight = false;
      if (worldId !== N.worldId && !final) return;
      if (r && r.ok){
        if (kind === 'player') N.playerRev = r.revision; else N.worldRev = r.revision;
        st.backoff = 0; st.retryAt = 0; st.conflicts = 0; N.lastSaveOk = now();
        clearBackupKind(kind, t0);
        saveUi('ok', N.manualSave ? 'manual' : ''); N.manualSave = false;
        if (kind === 'world' && N.afterWorldSave){ var f = N.afterWorldSave; N.afterWorldSave = null; f(); }
        if (!final) pump(kind);
        return;
      }
      if (r && r.conflict && !final) return conflict(kind, r, state);
      if (r && r.conflict && final) writeBackup(kind, state, base);
    }, function(e){
      st.inflight = false;
      writeBackup(kind, state, base);
      if (final) return;
      var m = String(e && e.message || e);
      if (/LZ_NO_ACCESS|LZ_NOT_FOUND/.test(m)){ N.kickedOut('Мир удалён или вы больше не участник этого мира.'); return; }
      st.pending = true;
      st.backoff = Math.min(60, st.backoff ? st.backoff * 2 : 4); st.retryAt = now() + st.backoff * 1000;
      saveUi('fail', N.friendly(e));
      if (isAuthErr(e) && N.sb) N.sb.auth.refreshSession().then(function(){}, function(){});
    });
  }
  function conflict(kind, r, state){
    var st = S[kind];
    st.conflicts++;
    if (st.conflicts > 6){ st.blocked = true; writeBackup(kind, state, kind === 'player' ? N.playerRev : N.worldRev); saveUi('fail', 'Конфликт сохранений. Данные сохранены локально.'); return; }
    if (kind === 'player'){
      var srv = r.player_state || {};
      if (srv.sid && srv.sid !== N.sessionId && (+srv.time || 0) > N.playerLoadedAt){
        // the same account is playing this world in another tab or on another device: never overwrite newer progress
        st.blocked = true; writeBackup('player', state, N.playerRev);
        saveUi('fail', 'Персонаж сохранён с другого устройства');
        LZ.ui.notify(null, 'Этот персонаж играет в другой вкладке или на другом устройстве. Сохранение персонажа здесь остановлено, локальная копия сохранена.', 'warn');
        return;
      }
      N.playerRev = r.revision; st.pending = true; st.retryAt = 0; pump('player');
      return;
    }
    // world: somebody saved a newer revision (host change, reconnect) — merge both versions, apply, save again
    var merged = N.mergeWorld(r.world_state || {}, state);
    N.worldRev = r.revision;
    try { LZ.game.mpReconcile(merged); } catch (e){ log('reconcile failed', e); }
    N.afterWorldSave = function(){ send({ t: 'rs', to: '*', rev: N.worldRev }); };
    st.pending = true; st.retryAt = 0; pump('world');
  }
  // final save when leaving the world: states are captured NOW, so later local changes (another game) can never leak in
  function finalFlush(){
    if (!N.worldId) return Promise.resolve();
    var w = N.worldId, jobs = [];
    var ps = LZ.game.mpPlayerState();
    if (ps && !S.player.blocked) jobs.push(chain('player', ps, w));
    if (N.isHost && !S.world.blocked){ var ws = LZ.game.mpWorldState(); if (ws) jobs.push(chain('world', ws, w)); }
    return Promise.all(jobs);
  }
  function chain(kind, state, w){
    var base = function(){ return kind === 'player' ? N.playerRev : N.worldRev; };
    writeBackup(kind, state, base());
    return new Promise(function(res){
      var tries = 0;
      (function go(){
        if (S[kind].inflight && tries++ < 40) return setTimeout(go, 100);
        send1(kind, state, base(), w, true).then(res, res);
      })();
    });
  }
  // best-effort save while the tab is being closed (keepalive request; the periodic saves are the real guarantee)
  N.beacon = function(){
    if (!N.inWorld || !N.session) return;
    var post = function(fn, body){
      try {
        var s = JSON.stringify(body); if (s.length > 60000) return false;
        fetch(CFG.SUPABASE_URL.replace(/\/$/, '') + '/rest/v1/rpc/' + fn, { method: 'POST', keepalive: true,
          headers: { 'Content-Type': 'application/json', apikey: CFG.SUPABASE_PUBLISHABLE_KEY, Authorization: 'Bearer ' + N.session.access_token }, body: s });
        return true;
      } catch (e){ return false; }
    };
    var ps = LZ.game.mpPlayerState();
    if (ps && !S.player.blocked && !S.player.inflight){ writeBackup('player', ps, N.playerRev); post('lz_save_player_state', { p_world_id: N.worldId, p_state: ps, p_expected_revision: N.playerRev }); }
    if (N.isHost && !S.world.blocked && !S.world.inflight){ var ws = LZ.game.mpWorldState(); if (ws){ writeBackup('world', ws, N.worldRev); post('lz_save_world_state', { p_world_id: N.worldId, p_state: ws, p_expected_revision: N.worldRev }); } }
  };

  // ---------------------------------------------------------------- entering / leaving a world
  N.entering = false;
  N.enterWorld = function(worldId){
    if (N.entering) return Promise.reject(new Error('busy'));
    if (N.inWorld) N.leave();
    N.entering = true;
    return rpc('lz_get_world', { p_world_id: worldId }).then(function(d){
      N.entering = false;
      if (!d || !d.world) throw new Error('LZ_NOT_FOUND');
      var w = d.world;
      N.world = w; N.worldId = w.id; N.role = d.role; N.ownerName = d.owner_name || '';
      N.worldRev = +w.revision || 0; N.playerRev = d.save ? +d.save.revision || 0 : 0;
      var ws = w.world_state || {}, ps = d.save ? d.save.player_state : null, restored = false;
      var bk = readBackup(w.id);
      if (bk && bk.player && bk.player.s && +bk.player.rev === N.playerRev && (!ps || (+bk.player.s.time || 0) > (+ps.time || 0))){ ps = bk.player.s; restored = true; }
      if (bk && bk.world && bk.world.s){ ws = N.mergeWorld(ws, bk.world.s); restored = true; N.worldDirty = true; }
      resetSaves(); seen = {}; seenQ = []; pending = {}; N.online = {}; N.host = null; N.isHost = false; N.offlineHost = false;
      N.everConnected = false; N.joinAt = now(); N.playerLoadedAt = now(); N.discSent = {}; N.pT = 0; N.wT = 0; N.hbT = 0; N.anT = 0; N.posT = 0; N.doorT = 0; N.discT = 0;
      N.lastPos = null; N.chest = null; N.reconnectN = 0;
      N.inWorld = true;
      LZ.game.mpEnter(w, ws, ps, d.role);
      if (restored){ LZ.ui.notify(null, 'Восстановлены несохранённые данные прошлой сессии — они будут отправлены в облако', 'info'); N.savePlayer(); }
      if (LZ.mpui) LZ.mpui.enteredWorld(w, d);
      N.connect();
      // nobody answers (Realtime unavailable): after a short wait the player hosts the world alone
      clearTimeout(N.soloTimer);
      N.soloTimer = setTimeout(function(){ if (N.inWorld && !N.host && N.status !== 'online'){ N.offlineHost = true; updateHost(); } }, 9000);
      return w;
    }, function(e){ N.entering = false; throw e; });
  };
  N.leave = function(){
    if (!N.inWorld) return Promise.resolve();
    var p = finalFlush();
    try { send({ t: 'bye' }); } catch (e){}
    N.inWorld = false;
    clearTimeout(N.reconnectTimer); clearTimeout(N.soloTimer);
    teardownChannel();
    if (LZ.Avatars) LZ.Avatars.clear();
    if (LZ.Animals){ LZ.Animals.netMirror = false; LZ.Animals.extraTargets = null; }
    N.isHost = false; N.host = null; N.online = {}; pending = {};
    setStatus('off');
    var wid = N.worldId;
    return p.then(function(){ if (N.worldId === wid && !N.inWorld){ N.worldId = null; N.world = null; } });
  };
  N.kickedOut = function(msg){
    if (!N.inWorld) return;
    S.player.blocked = true; S.world.blocked = true;
    N.leave();
    if (LZ.game.mpForceMenu) LZ.game.mpForceMenu();
    if (LZ.mpui) LZ.mpui.alert(msg);
  };

  // ---------------------------------------------------------------- Realtime channel
  function setStatus(s){ N.status = s; if (LZ.mpui && LZ.mpui.setNet) LZ.mpui.setNet(s); }
  function teardownChannel(){
    var ch = N.ch; N.ch = null;
    if (ch && N.sb){ try { ch.untrack(); } catch (e){} try { N.sb.removeChannel(ch); } catch (e2){} }
  }
  function freshSession(){
    return N.sb.auth.getSession().then(function(r){
      var s = r.data && r.data.session;
      if (!s) throw new Error('LZ_AUTH');
      N.session = s; N.user = s.user;
      // refresh a token that expires within a minute before joining the private channel
      if (s.expires_at && s.expires_at * 1000 - now() < 60000) return N.sb.auth.refreshSession().then(function(r2){ if (r2.data && r2.data.session){ N.session = r2.data.session; } return N.session; });
      return s;
    });
  }
  N.connect = function(){
    if (!N.inWorld || N.connecting) return;
    teardownChannel();
    N.connecting = true;
    setStatus(N.everConnected ? 'reconnecting' : 'connecting');
    freshSession().then(function(s){
      N.connecting = false;
      if (!N.inWorld) return;
      try { N.sb.realtime.setAuth(s.access_token); } catch (e){}
      var ch = N.sb.channel('world:' + N.worldId, { config: { private: true, broadcast: { self: false, ack: false }, presence: { key: N.uid() + ':' + N.sessionId } } });
      N.ch = ch;
      ch.on('broadcast', { event: 'g' }, function(m){ if (N.ch !== ch) return; try { onMsg(m && m.payload || {}); } catch (e){ log('msg error', e); } });
      ch.on('presence', { event: 'sync' }, function(){ if (N.ch !== ch) return; onPresence(); });
      ch.subscribe(function(st, err){
        if (N.ch !== ch) return;
        if (st === 'SUBSCRIBED') onConnected(ch);
        else if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT' || st === 'CLOSED') onLost(st, err);
      });
    }, function(e){
      N.connecting = false;
      if (isAuthErr(e)){ N.kickedOut('Сессия истекла. Войдите снова.'); return; }
      onLost('session', e);
    });
  };
  function onConnected(ch){
    var again = N.everConnected;
    N.everConnected = true; N.reconnectN = 0; N.offlineHost = false; clearTimeout(N.reconnectTimer);
    setStatus('online');
    ch.track({ u: N.uid(), n: N.nick(), at: N.joinAt, s: N.sessionId }).then(function(){}, function(){});
    N.needHello = true;
    if (again){ LZ.ui.notify(null, 'Соединение восстановлено', 'info'); N.needResync = true; }
    pump('player'); pump('world');
  }
  function onLost(st, err){
    if (!N.inWorld) return;
    log('channel', st, err && err.message);
    var wasHost = N.isHost;
    teardownChannel();
    setStatus('lost');
    // a host that is alone keeps playing offline; its saves are retried and merged after reconnecting
    var others = Object.keys(N.online).filter(function(u){ return u !== N.uid(); }).length;
    N.offlineHost = wasHost && others === 0;
    N.online = {}; updateHost();
    if (LZ.Avatars) LZ.Avatars.clear();
    scheduleReconnect();
  }
  function scheduleReconnect(){
    clearTimeout(N.reconnectTimer);
    if (!N.inWorld) return;
    var delays = [2, 4, 8, 15, 30, 30, 60], d = delays[Math.min(N.reconnectN, delays.length - 1)];
    N.reconnectN++;
    N.reconnectTimer = setTimeout(function(){ if (N.inWorld && N.status !== 'online'){ if (navigator.onLine === false){ scheduleReconnect(); return; } N.connect(); } }, d * 1000);
  }
  N.reconnectNow = function(){ if (N.inWorld && N.status !== 'online' && !N.connecting){ clearTimeout(N.reconnectTimer); N.reconnectN = 0; N.connect(); } };
  window.addEventListener('online', function(){ N.reconnectNow(); if (N.inWorld){ S.player.retryAt = 0; S.world.retryAt = 0; pump('player'); pump('world'); } });
  window.addEventListener('offline', function(){ if (N.inWorld) setStatus('lost'); });
  // a minimised game (phone home button, hidden tab) stops rendering: it leaves the presence list so another player
  // becomes host and the world keeps living; when the game is visible again the player rejoins the list
  document.addEventListener('visibilitychange', function(){
    if (!N.inWorld) return;
    if (document.hidden){
      N.savePlayer(); N.saveWorld();
      if (N.ch && N.status === 'online' && N.othersOnline() > 0){ N.awayUntracked = true; try { N.ch.untrack().then(function(){}, function(){}); } catch (e){} }
    } else {
      if (N.awayUntracked && N.ch && N.status === 'online'){ N.awayUntracked = false; N.needHello = true; N.ch.track({ u: N.uid(), n: N.nick(), at: N.joinAt, s: N.sessionId }).then(function(){}, function(){}); }
      N.reconnectNow();
    }
  });

  // ---------------------------------------------------------------- presence and host election
  function onPresence(){
    if (!N.ch) return;
    var st = N.ch.presenceState() || {}, on = {}, me = N.uid();
    Object.keys(st).forEach(function(k){
      (st[k] || []).forEach(function(m){
        if (!m || !m.u) return;
        var cur = on[m.u];
        if (!cur || (+m.at || 0) < cur.at) on[m.u] = { uid: m.u, name: String(m.n || '???').slice(0, 20), at: +m.at || 0 };
      });
    });
    var prev = N.online;
    Object.keys(on).forEach(function(u){ if (u !== me && !prev[u] && N.presenceReady) LZ.ui.notify(null, esc(on[u].name) + ' вошёл в мир', 'info'); });
    Object.keys(prev).forEach(function(u){ if (u !== me && !on[u]){ if (N.presenceReady) LZ.ui.notify(null, esc(prev[u].name) + ' покинул мир', 'info'); if (LZ.Avatars) LZ.Avatars.remove(u); if (LZ.game.mpPlayerLeft) LZ.game.mpPlayerLeft(u); } });
    N.online = on; N.presenceReady = true;
    updateHost();
    if (LZ.mpui) LZ.mpui.players(N.playerList());
    if (N.needHello && N.host){
      N.needHello = false;
      if (N.host !== me) send({ t: 'hello', to: N.host });
      else if (N.needResync){ N.needResync = false; resync(false); }
    }
  }
  N.playerList = function(){
    var out = [], me = N.uid();
    Object.keys(N.online).forEach(function(u){ out.push({ uid: u, name: N.online[u].name, me: u === me, host: u === N.host }); });
    if (!N.online[me] && N.inWorld) out.unshift({ uid: me, name: N.nick(), me: true, host: N.host === me });
    return out;
  };
  N.isOnline = function(uid){ return !!N.online[uid]; };
  N.othersOnline = function(){ var me = N.uid(); return Object.keys(N.online).filter(function(u){ return u !== me; }).length; };
  N.nameOf = function(uid){ return N.online[uid] ? N.online[uid].name : '???'; };
  function updateHost(){
    var me = N.uid(), h = null, list = Object.keys(N.online).map(function(u){ return N.online[u]; });
    if (N.status === 'online' && list.length){
      if (N.online[N.world.owner_id]) h = N.world.owner_id;
      else { list.sort(function(a, b){ return a.at - b.at || (a.uid < b.uid ? -1 : 1); }); h = list[0].uid; }
    } else if (N.offlineHost) h = me;
    var was = N.isHost;
    N.host = h; N.isHost = h === me;
    LZ.game.mpHost = N.isHost;
    if (LZ.Animals){ LZ.Animals.netMirror = !N.isHost; if (!N.isHost) LZ.Animals.extraTargets = null; }
    if (was !== N.isHost){
      log('host', N.isHost ? 'me' : h);
      if (N.isHost){
        if (N.status === 'online' && N.othersOnline()) LZ.ui.notify(null, 'Вы теперь хост мира: ваш браузер ведёт животных, время и общий мир', 'info');
        if (N.worldDirty) N.saveWorld();
      } else if (was){
        // hand-over: save what this client knows, then everybody re-reads the world
        S.world.pending = true; N.isHost = true; N.afterWorldSave = function(){ send({ t: 'rs', to: '*', rev: N.worldRev }); }; pump('world'); N.isHost = false;
      }
    }
    if (LZ.mpui) LZ.mpui.players(N.playerList());
  }
  function resync(authoritative){
    if (!N.inWorld) return;
    var wid = N.worldId;
    rpc('lz_get_world', { p_world_id: wid }).then(function(d){
      if (!N.inWorld || N.worldId !== wid || !d || !d.world) return;
      var ws = d.world.world_state || {};
      if (authoritative && !N.isHost){ LZ.game.mpReconcile(ws); }
      else { LZ.game.mpReconcile(N.mergeWorld(ws, LZ.game.mpWorldState())); if (N.isHost) N.worldDirty = true; }
      N.worldRev = Math.max(N.worldRev, +d.world.revision || 0);
      if (N.isHost) N.worldRev = +d.world.revision || 0;
    }, function(e){ log('resync failed', e); });
  }
  N.resync = resync;

  // ---------------------------------------------------------------- messages
  var seen = {}, seenQ = [], pending = {};
  function send(p){
    if (!N.ch || N.status !== 'online') return false;
    p.from = N.uid();
    try { var r = N.ch.send({ type: 'broadcast', event: 'g', payload: p }); if (r && r.then) r.then(function(){}, function(){}); } catch (e){ return false; }
    return true;
  }
  N.send = send;
  function markSeen(id){ seen[id] = 1; seenQ.push(id); if (seenQ.length > 3000){ delete seen[seenQ.shift()]; } }
  function onMsg(p){
    var me = N.uid();
    if (!p || !p.t || p.from === me) return;
    switch (p.t){
      case 'p': if (LZ.Avatars) LZ.Avatars.sample(p.from, N.nameOf(p.from), p); break;
      case 'rq': if (N.isHost && p.to === me) hostHandle(p.op, p.a, p.from, p.rid); break;
      case 'ev': applyEvent(p); break;
      case 'no': if (p.to === me && pending[p.rid]){ var q = pending[p.rid]; delete pending[p.rid]; q.cb(false, p.why); } break;
      case 'hb': if (p.from === N.host && !N.isHost) LZ.game.mpHeartbeat(p); break;
      case 'an': if (p.from === N.host && !N.isHost && LZ.Animals.netApply) LZ.Animals.netApply(p.l || []); break;
      case 'dm': if (p.to === me) LZ.game.mpDamage(+p.v || 0, p.why); break;
      case 'dr': LZ.game.mpDoor(p.sid, +p.a || 0); break;
      case 'hello': if (N.isHost && p.to === me){ N.afterWorldSave = function(){ send({ t: 'rs', to: p.from, rev: N.worldRev }); }; N.saveWorld(); } break;
      case 'rs': if (p.to === me || p.to === '*') resync(p.from === N.host); break;
      case 'bye': if (LZ.Avatars) LZ.Avatars.remove(p.from); break;
    }
  }
  function hostHandle(op, a, by, rqid){
    var r;
    try { r = LZ.game.mpHostCheck(op, a || {}, by); } catch (e){ log('host check error', op, e); r = { ok: false, why: 'error' }; }
    if (!r || !r.ok){ if (rqid) send({ t: 'no', rid: rqid, to: by, why: (r && r.why) || 'invalid' }); return r || { ok: false, why: 'invalid' }; }
    var ev = { t: 'ev', eid: rid(12), op: op, a: r.ev || {}, by: by, rid: rqid || null, from: N.uid() };
    applyEvent(ev);
    send(ev);
    return { ok: true, ev: r.ev };
  }
  // events created by the host itself (regrowth, removals after a timeout ...)
  N.hostEvent = function(op, a){
    if (!N.isHost || !N.inWorld) return;
    var ev = { t: 'ev', eid: rid(12), op: op, a: a || {}, by: N.uid(), from: N.uid() };
    applyEvent(ev); send(ev);
  };
  var IMPORTANT = { struct_add: 1, struct_rm: 1, struct_replace: 1, door_insert: 1, chest_close: 1, latch_install: 1, crate: 1, car: 1 };
  function applyEvent(ev){
    if (!ev.eid || seen[ev.eid]) return; // duplicate delivery is ignored
    markSeen(ev.eid);
    var mine = ev.by === N.uid();
    try { LZ.game.mpApply(ev.op, ev.a || {}, ev.by, mine); } catch (e){ log('apply error', ev.op, e); }
    N.worldDirty = true; if (IMPORTANT[ev.op]) N.worldImportant = true;
    if (ev.rid && mine && pending[ev.rid]){ var q = pending[ev.rid]; delete pending[ev.rid]; q.cb(true, null, ev.a); }
  }
  // a change of the shared world: validated and applied by the host, then seen by everybody
  N.request = function(op, a, cb){
    cb = cb || function(){};
    if (!N.inWorld) { cb(false, 'offline'); return; }
    if (N.isHost){ var r = hostHandle(op, a, N.uid(), null); cb(!!r.ok, r.why, r.ev); return; }
    if (N.status !== 'online' || !N.host){ cb(false, 'nohost'); return; }
    var id = rid(10); pending[id] = { cb: cb, t: now() + 7000 };
    if (!send({ t: 'rq', rid: id, op: op, a: a, to: N.host })){ delete pending[id]; cb(false, 'nohost'); }
  };

  // ---------------------------------------------------------------- per frame (never blocks: only timers and small messages)
  N.frame = function(dt){
    if (!N.inWorld) return;
    var game = LZ.game, t = now(), online = N.status === 'online', others = online && N.othersOnline() > 0;
    // request timeouts
    for (var k in pending){ if (pending[k].t < t){ var q = pending[k]; delete pending[k]; q.cb(false, 'timeout'); } }
    // own position: 5–10 messages per second, only while somebody else is in the world
    N.posT -= dt;
    if (others && N.posT <= 0){
      var weak = (game.settings && game.settings.quality === 'verylow') || (LZ.input && LZ.input.touch);
      N.posT = weak ? 0.2 : 0.12;
      var pk = game.mpPose();
      var lp = N.lastPos, changed = !lp || Math.abs(pk.x - lp.x) > 0.02 || Math.abs(pk.y - lp.y) > 0.02 || Math.abs(pk.z - lp.z) > 0.02 || Math.abs(pk.yw - lp.yw) > 0.015 || Math.abs(pk.pt - lp.pt) > 0.03 || pk.f !== lp.f || pk.h !== lp.h;
      if (changed || t - (N.lastPosT || 0) > 1000){ pk.t = 'p'; send(pk); N.lastPos = pk; N.lastPosT = t; }
    }
    // doors pushed by this player
    N.doorT -= dt;
    if (others && N.doorT <= 0){ N.doorT = 0.12; LZ.Build.list.forEach(function(s){ if (s.type === 'door' && s.pushT > 0 && Math.abs((s.ang || 0) - (s.sentAng || 0)) > 0.03){ s.sentAng = s.ang || 0; send({ t: 'dr', sid: s.id, a: +(s.ang || 0).toFixed(3) }); } }); }
    // discoveries are shared (the map of the island is common)
    N.discT -= dt;
    if (N.discT <= 0){ N.discT = 3; var ks = Object.keys(game.discovered || {}).filter(function(x){ return !N.discSent[x]; }).slice(0, 60);
      if (ks.length){ ks.forEach(function(x){ N.discSent[x] = 1; }); N.request('disc', { k: ks }, function(ok){ if (!ok) ks.forEach(function(x){ delete N.discSent[x]; }); }); } }
    // shared chest edits (throttled)
    if (N.chest && t >= N.chest.at){ var c = N.chest; N.chest = null; game.mpFlushChest(c.s); }
    // host duties
    if (N.isHost){
      N.hbT -= dt;
      if (others && N.hbT <= 0){ N.hbT = 2; var hb = game.mpHeartbeatData(); hb.t = 'hb'; send(hb); }
      N.anT -= dt;
      if (others && N.anT <= 0){ N.anT = 0.25; send({ t: 'an', l: LZ.Animals.netSnapshot() }); }
      if (LZ.Animals && LZ.Avatars) LZ.Animals.extraTargets = LZ.Avatars.proxies();
      N.wT += dt;
      if ((N.worldDirty && N.wT >= (N.worldImportant ? 4 : 20)) || N.wT >= 60){ N.wT = 0; N.worldDirty = false; N.worldImportant = false; N.saveWorld(); }
    }
    // own character: every 20 s (position is not written more often)
    N.pT += dt;
    if (N.pT >= 20){ N.pT = 0; N.savePlayer(); }
    if (S.player.pending && !S.player.inflight && S.player.retryAt && t >= S.player.retryAt) pump('player');
    if (S.world.pending && !S.world.inflight && S.world.retryAt && t >= S.world.retryAt) pump('world');
    if (LZ.Avatars) LZ.Avatars.update(dt);
  };
  N.chestChanged = function(s){ N.chest = { s: s, at: now() + 300 }; };
  N.chestFlushNow = function(){ if (N.chest){ var c = N.chest; N.chest = null; LZ.game.mpFlushChest(c.s); } };
  N.isMe = function(uid){ return uid === N.uid(); };
})();
