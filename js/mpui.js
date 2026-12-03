/* LAST ZONE — multiplayer screens: sign in / sign up, МОИ МИРЫ, create / join / delete worlds, network and save status. */
'use strict';
(function(){
  var $ = function(id){ return document.getElementById(id); };
  var N = LZ.Net, esc = N.esc;
  var UI = LZ.mpui = { busy: false, mode: 'login', worlds: [] };
  function show(id, on){ var e = $(id); if (e) e.classList.toggle('hidden', !on); }
  function views(v){ ['mpInfoView', 'mpAuthView', 'mpWorldsView'].forEach(function(id){ show(id, id === v); }); }
  function err(msg){ var e = $('mpError'); e.textContent = msg || ''; show('mpError', !!msg); if (msg) show('mpOk', false); }
  function okMsg(msg){ var e = $('mpOk'); e.textContent = msg || ''; show('mpOk', !!msg); if (msg) show('mpError', false); }
  function setBusy(on, text){
    UI.busy = !!on; $('mpBusyText').textContent = text || 'Загрузка...'; show('mpBusy', !!on);
    document.querySelectorAll('#mpPanel button, #mpPanel input, #mpDialog button, #mpDialog input').forEach(function(b){ if (b.id !== 'mpClose') b.disabled = !!on; });
  }
  function fmtDate(s){
    if (!s) return '—';
    var d = new Date(s); if (isNaN(d.getTime())) return '—';
    var p = function(n){ return (n < 10 ? '0' : '') + n; };
    return p(d.getDate()) + '.' + p(d.getMonth() + 1) + '.' + d.getFullYear() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  function copy(text, cb){
    var done = function(ok){ if (cb) cb(ok); };
    try { if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext){ navigator.clipboard.writeText(text).then(function(){ done(true); }, function(){ done(fallback()); }); return; } } catch (e){}
    done(fallback());
    function fallback(){ try { var t = document.createElement('textarea'); t.value = text; t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select(); var r = document.execCommand('copy'); document.body.removeChild(t); return r; } catch (e){ return false; } }
  }
  UI.copy = copy;

  // ------------------------------------------------------------------ open / close
  UI.open = function(){
    LZ.ui.show('menu', false); show('mpPanel', true); err(''); okMsg('');
    var av = N.availability();
    if (!av.ok){
      views('mpInfoView'); $('mpTitle').textContent = 'Мультиплеер';
      $('mpInfoText').innerHTML = av.why === 'file'
        ? '<p>Игра открыта как файл (<b>file://</b>). Одиночная игра работает, но мультиплеру нужен адрес <b>https://</b>.</p><p>Загрузите папку игры на GitHub Pages, Cloudflare Pages или Netlify (см. README.md) или запустите любой локальный веб-сервер.</p>'
        : av.why === 'secret' ? '<p>В <b>js/supabase-config.js</b> вставлен секретный ключ. Удалите его и вставьте <b>Publishable key</b> (sb_publishable_...). Секретные ключи нельзя хранить в браузерной игре.</p>'
        : av.why === 'browser' ? '<p>Этот браузер слишком старый для мультиплеера (нет fetch / WebSocket / Promise). Одиночная игра работает как прежде.</p>'
        : '<p>Мультиплеер ещё не настроен: откройте <b>js/supabase-config.js</b> и вставьте <b>SUPABASE_URL</b> и <b>SUPABASE_PUBLISHABLE_KEY</b>.</p><p>Пошаговая инструкция — в файле <b>SUPABASE_SETUP.md</b>.</p>';
      return;
    }
    views(null); setBusy(true, 'Подключение к серверу...');
    N.restore().then(function(user){
      setBusy(false);
      if (user) UI.showWorlds(); else UI.showAuth('login');
    }, function(e){
      setBusy(false); views('mpInfoView');
      $('mpInfoText').innerHTML = '<p>' + esc(N.friendly(e)) + '</p><p class="muted">Одиночная игра доступна как обычно.</p>';
    });
  };
  UI.close = function(){ if (UI.busy) return; show('mpPanel', false); show('mpDialog', false); if (LZ.game.state === 'menu') LZ.ui.show('menu', true); };
  $('mpClose').onclick = UI.close; $('mpInfoBack').onclick = UI.close; $('mpBack').onclick = UI.close; $('mpAuthBack').onclick = UI.close;

  // ------------------------------------------------------------------ sign in / sign up
  UI.showAuth = function(mode){
    UI.mode = mode || 'login'; views('mpAuthView'); $('mpTitle').textContent = UI.mode === 'login' ? 'Вход' : 'Регистрация';
    document.querySelectorAll('#mpAuthTabs [data-auth]').forEach(function(b){ b.classList.toggle('on', b.dataset.auth === UI.mode); });
    document.querySelectorAll('.mpRegOnly').forEach(function(e){ e.classList.toggle('hidden', UI.mode !== 'register'); });
    $('mpAuthSubmit').textContent = UI.mode === 'login' ? 'Войти' : 'Зарегистрироваться';
    $('mpPass').setAttribute('autocomplete', UI.mode === 'login' ? 'current-password' : 'new-password');
    show('mpForgot', UI.mode === 'login');
  };
  $('mpAuthTabs').addEventListener('click', function(e){ var b = e.target.closest('[data-auth]'); if (b && !UI.busy){ err(''); okMsg(''); UI.showAuth(b.dataset.auth); } });
  $('mpAuthForm').addEventListener('submit', function(e){
    e.preventDefault(); if (UI.busy) return;
    var email = $('mpEmail').value.trim(), pass = $('mpPass').value, nick = $('mpNick').value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return err('Введите корректный адрес электронной почты.');
    if (pass.length < 6) return err('Пароль: минимум 6 символов.');
    if (UI.mode === 'register' && !N.validNick(nick)) return err('Никнейм: 3–20 символов (русские или латинские буквы, цифры, _ и -).');
    err(''); okMsg('');
    if (UI.mode === 'login'){
      setBusy(true, 'Вход...');
      N.signIn(email, pass).then(function(){ setBusy(false); $('mpPass').value = ''; UI.showWorlds(); }, function(e2){ setBusy(false); err(N.friendly(e2)); });
    } else {
      setBusy(true, 'Регистрация...');
      N.signUp(email, pass, nick).then(function(r){
        setBusy(false); $('mpPass').value = '';
        if (r.confirm){ UI.showAuth('login'); okMsg('Аккаунт создан. Мы отправили письмо на ' + email + ' — откройте его и подтвердите адрес, затем войдите.'); }
        else UI.showWorlds();
      }, function(e2){ setBusy(false); err(N.friendly(e2)); });
    }
  });
  $('mpForgot').onclick = function(){
    if (UI.busy) return;
    var email = $('mpEmail').value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return err('Введите адрес почты, на который зарегистрирован аккаунт.');
    setBusy(true, 'Отправка письма...');
    N.resetPassword(email).then(function(){ setBusy(false); okMsg('Письмо для смены пароля отправлено на ' + email + '.'); }, function(e){ setBusy(false); err(N.friendly(e)); });
  };
  $('mpLogout').onclick = function(){
    if (UI.busy) return;
    dialog('Выйти из аккаунта?', '<p>Миры и прогресс сохранены в облаке. Войти снова можно в любой момент.</p>', [
      ['Выйти', function(close){ setBusy(true, 'Выход...'); N.signOut().then(function(){ setBusy(false); close(); UI.updateUserLine(); UI.showAuth('login'); }); }, 'danger'],
      ['Отмена', function(close){ close(); }]
    ]);
  };
  UI.onAuth = function(ev){ UI.updateUserLine(); };
  UI.updateUserLine = function(){ var e = $('mpUserLine'); if (e) e.textContent = N.user && N.profile ? '· ' + N.profile.username : ''; };

  // ------------------------------------------------------------------ МОИ МИРЫ
  UI.showWorlds = function(){
    views('mpWorldsView'); $('mpTitle').textContent = 'Мультиплеер';
    $('mpUserName').textContent = N.nick(); $('mpUserEmail').textContent = N.user && N.user.email ? '(' + N.user.email + ')' : '';
    UI.updateUserLine(); UI.refresh();
  };
  UI.refresh = function(){
    if (UI.busy) return;
    setBusy(true, 'Загрузка списка миров...'); err('');
    N.listWorlds().then(function(list){ setBusy(false); UI.worlds = Array.isArray(list) ? list : []; render(); }, function(e){ setBusy(false); err(N.friendly(e)); render(); });
  };
  $('mpRefresh').onclick = function(){ UI.refresh(); };
  function render(){
    var box = $('mpWorldList');
    if (!UI.worlds.length){ box.innerHTML = '<div class="mpEmpty">Миров пока нет.<br>Создайте свой мир или присоединитесь к другу по коду приглашения.</div>'; return; }
    box.innerHTML = UI.worlds.map(function(w, i){
      return '<div class="mpWorld">' +
        '<div class="mpwMain"><div class="mpwName">' + esc(w.name) + '</div>' +
        '<div class="mpwMeta">Сохранено: ' + esc(fmtDate(w.my_save_at && w.my_save_at > w.updated_at ? w.my_save_at : w.updated_at)) + ' · Владелец: ' + esc(w.owner_name) +
        ' · Игроков: ' + esc(w.member_count) + ' · <span class="' + (w.is_owner ? 'own' : 'inv') + '">' + (w.is_owner ? 'ваш мир' : 'вы приглашены') + '</span></div></div>' +
        '<div class="mpwBtns"><button type="button" data-go="' + i + '">Продолжить</button><button type="button" class="small" data-more="' + i + '" aria-label="Действия">⋯</button></div></div>';
    }).join('');
  }
  $('mpWorldList').addEventListener('click', function(e){
    if (UI.busy) return;
    var g = e.target.closest('[data-go]'), m = e.target.closest('[data-more]');
    if (g) UI.enter(UI.worlds[+g.dataset.go]);
    else if (m) actions(UI.worlds[+m.dataset.more]);
  });
  UI.enter = function(w){
    if (!w || UI.busy) return;
    setBusy(true, 'Загрузка мира «' + w.name + '»...');
    // let the overlay paint before the island is generated (it takes a moment on old laptops)
    setTimeout(function(){
      N.enterWorld(w.id).then(function(){ setBusy(false); show('mpPanel', false); show('mpDialog', false); }, function(e){ setBusy(false); err(N.friendly(e)); UI.refresh(); });
    }, 60);
  };

  // ------------------------------------------------------------------ dialogs
  function dialog(title, html, buttons, onOpen){
    $('mpDlgTitle').textContent = title; $('mpDlgBody').innerHTML = html; dlgErr('');
    var bb = $('mpDlgBtns'); bb.innerHTML = '';
    var close = function(){ show('mpDialog', false); };
    buttons.forEach(function(b){
      var el = document.createElement('button'); el.type = 'button'; el.textContent = b[0]; if (b[2]) el.className = b[2];
      el.onclick = function(){ if (UI.busy || el.disabled) return; b[1](close, el); };
      bb.appendChild(el);
    });
    show('mpDialog', true);
    if (onOpen) onOpen();
  }
  function dlgErr(msg){ var e = $('mpDlgError'); e.textContent = msg || ''; show('mpDlgError', !!msg); }
  UI.alert = function(msg){
    if (LZ.game.state === 'menu') { LZ.ui.show('menu', true); }
    dialog('LAST ZONE', '<p>' + esc(msg) + '</p>', [['OK', function(close){ close(); }]]);
  };
  $('mpCreate').onclick = function(){
    if (UI.busy) return;
    dialog('Создать мир', '<label class="fld"><span>Название мира</span><input id="mpNewName" type="text" maxlength="40" spellcheck="false" placeholder="Например: Остров двоих"></label><p class="muted">Для мира создаётся новый случайный остров. Вы станете владельцем и получите код приглашения для друга.</p>', [
      ['Создать', function(close, btn){
        var name = $('mpNewName').value.trim();
        if (!name || name.length > 40) return dlgErr('Название: от 1 до 40 символов.');
        btn.disabled = true; setBusy(true, 'Создание мира...');
        N.createWorld(name).then(function(w){
          setBusy(false); close();
          UI.enter({ id: w.id, name: w.name });
        }, function(e){ setBusy(false); btn.disabled = false; dlgErr(N.friendly(e)); });
      }],
      ['Отмена', function(close){ close(); }]
    ], function(){ var i = $('mpNewName'); if (i) i.focus(); });
  };
  $('mpJoin').onclick = function(){
    if (UI.busy) return;
    dialog('Присоединиться по коду', '<label class="fld"><span>Код приглашения</span><input id="mpCode" type="text" maxlength="12" spellcheck="false" autocapitalize="characters" placeholder="LZ-XXXXXX"></label><p class="muted">Код вам даёт владелец мира (в меню мира или в меню паузы).</p>', [
      ['Присоединиться', function(close, btn){
        var code = $('mpCode').value.trim().toUpperCase();
        if (!/^(LZ-)?[A-Z0-9]{6}$/.test(code.replace(/\s/g, ''))) return dlgErr('Неправильный код. Формат: LZ-XXXXXX (6 букв и цифр).');
        btn.disabled = true; setBusy(true, 'Проверка кода...');
        N.joinByCode(code).then(function(r){
          setBusy(false); btn.disabled = false;
          var st = r && r.status;
          if (st === 'joined' || st === 'already'){
            close();
            UI.refresh();
            dialog(st === 'joined' ? 'Вы в мире!' : 'Вы уже участник', '<p>Мир <b>' + esc(r.name) + '</b> ' + (st === 'joined' ? 'добавлен в ваш список.' : 'уже есть в вашем списке.') + '</p>', [
              ['Войти сейчас', function(c2){ c2(); UI.enter({ id: r.world_id, name: r.name }); }], ['Позже', function(c2){ c2(); }]]);
            return;
          }
          dlgErr({ bad_code: 'Неправильный код. Формат: LZ-XXXXXX.', not_found: 'Мир с таким кодом не найден. Проверьте код или попросите у владельца новый.',
            full: 'В этом мире уже максимальное число игроков (8).', rate_limited: 'Слишком много неверных попыток. Попробуйте через час.',
            no_profile: 'Профиль игрока не найден. Выйдите из аккаунта и войдите снова.' }[st] || 'Не удалось присоединиться.');
        }, function(e){ setBusy(false); btn.disabled = false; dlgErr(N.friendly(e)); });
      }],
      ['Отмена', function(close){ close(); }]
    ], function(){ var i = $('mpCode'); if (i) i.focus(); });
  };
  function actions(w){
    if (!w) return;
    var html = '<p><b>' + esc(w.name) + '</b><br><span class="muted">Владелец: ' + esc(w.owner_name) + ' · создан ' + esc(fmtDate(w.created_at)) + '</span></p>';
    if (w.is_owner) html += '<div class="mpCodeRow"><span>Код приглашения:</span><b id="mpCodeVal" class="mpCode">' + esc(w.invite_code || '—') + '</b></div>';
    html += '<h3>Участники</h3><div id="mpMembers" class="mpMembers muted">Загрузка...</div>';
    var btns = [];
    if (w.is_owner){
      btns.push(['Копировать код', function(close, b){ copy(w.invite_code, function(ok){ b.textContent = ok ? 'Скопировано ✓' : 'Скопируйте вручную'; }); }]);
      btns.push(['Новый код', function(close, b){
        setBusy(true, 'Новый код...');
        N.regenInvite(w.id).then(function(code){ setBusy(false); w.invite_code = code; var e = $('mpCodeVal'); if (e) e.textContent = code; }, function(e){ setBusy(false); dlgErr(N.friendly(e)); });
      }]);
      btns.push(['Удалить мир', function(close){ close(); confirmDelete(w); }, 'danger']);
    } else {
      btns.push(['Покинуть мир', function(close){ close(); confirmLeave(w); }, 'danger']);
    }
    btns.push(['Закрыть', function(close){ close(); }]);
    dialog('Мир', html, btns, function(){
      N.members(w.id).then(function(list){
        var box = $('mpMembers'); if (!box) return;
        box.classList.remove('muted');
        box.innerHTML = (list || []).map(function(m){
          return '<div class="mpMember"><span>' + esc(m.username) + (m.role === 'owner' ? ' <i class="muted">(владелец)</i>' : '') + '</span>' +
            (w.is_owner && m.role !== 'owner' ? '<button type="button" class="small danger" data-kick="' + esc(m.user_id) + '">Исключить</button>' : '') + '</div>';
        }).join('') || '—';
        box.querySelectorAll('[data-kick]').forEach(function(b){ b.onclick = function(){
          if (UI.busy) return;
          if (b.dataset.sure !== '1'){ b.dataset.sure = '1'; b.textContent = 'Точно?'; return; }
          setBusy(true, 'Исключение...');
          N.kick(w.id, b.dataset.kick).then(function(){ setBusy(false); b.parentNode.parentNode.removeChild(b.parentNode); UI.refreshQuiet(); }, function(e){ setBusy(false); dlgErr(N.friendly(e)); });
        }; });
      }, function(e){ var box = $('mpMembers'); if (box) box.textContent = N.friendly(e); });
    });
  }
  UI.refreshQuiet = function(){ N.listWorlds().then(function(l){ UI.worlds = l || []; render(); }, function(){}); };
  function confirmDelete(w){
    dialog('Удалить мир?', '<p>Мир <b>' + esc(w.name) + '</b> будет удалён навсегда вместе с постройками, сундуками и сохранениями всех участников. Это нельзя отменить.</p><label class="fld"><span>Для подтверждения введите название мира</span><input id="mpDelName" type="text" maxlength="40" spellcheck="false"></label>', [
      ['Удалить навсегда', function(close, b){
        if ($('mpDelName').value.trim() !== String(w.name).trim()) return dlgErr('Название не совпадает.');
        b.disabled = true; setBusy(true, 'Удаление мира...');
        N.deleteWorld(w.id).then(function(){ setBusy(false); close(); okMsg('Мир «' + w.name + '» удалён.'); UI.refresh(); }, function(e){ setBusy(false); b.disabled = false; dlgErr(N.friendly(e)); });
      }, 'danger'],
      ['Отмена', function(close){ close(); }]
    ]);
  }
  function confirmLeave(w){
    dialog('Покинуть мир?', '<p>Вы покинете мир <b>' + esc(w.name) + '</b>, ваш персонаж в нём будет удалён. Вернуться можно по коду приглашения (с новым персонажем).</p>', [
      ['Покинуть', function(close, b){
        b.disabled = true; setBusy(true, 'Выход из мира...');
        N.leaveWorld(w.id).then(function(){ setBusy(false); close(); UI.refresh(); }, function(e){ setBusy(false); b.disabled = false; dlgErr(N.friendly(e)); });
      }, 'danger'],
      ['Отмена', function(close){ close(); }]
    ]);
  }

  // ------------------------------------------------------------------ in-game status
  var NET_TXT = { online: 'Подключено', connecting: 'Подключение...', lost: 'Потеря соединения', reconnecting: 'Восстановление соединения...', off: '' };
  var prevNet = 'off';
  UI.setNet = function(s){
    var b = $('netStatus'); if (!b) return;
    b.className = 'netStatus ' + s; b.lastChild.textContent = NET_TXT[s] || '';
    if (s === 'lost' && prevNet === 'online' && N.inWorld) LZ.ui.notify(null, 'Потеря соединения. Игра продолжается, несохранённые данные хранятся локально и будут отправлены после восстановления связи.', 'warn');
    prevNet = s;
  };
  var lastOkT = 0;
  UI.setSave = function(state, msg){
    var e = $('netSave'); if (!e) return;
    if (state === 'saving'){ e.className = 'netSave saving'; e.textContent = 'Сохранение...'; return; }
    if (state === 'ok'){
      var d = new Date(); lastOkT = d.getTime();
      e.className = 'netSave ok'; e.textContent = 'Сохранено ' + (d.getHours() < 10 ? '0' : '') + d.getHours() + ':' + (d.getMinutes() < 10 ? '0' : '') + d.getMinutes();
      if (msg === 'manual') LZ.ui.notify(null, 'Мир сохранён в облаке', 'info');
      return;
    }
    e.className = 'netSave fail'; e.textContent = 'Не сохранено' + (msg ? ': ' + msg : '') + ' — повтор';
  };
  UI.players = function(list){
    var e = $('netPlayers'); if (!e) return;
    e.innerHTML = (list || []).map(function(p){ return '<div>' + (p.host ? '★ ' : '• ') + esc(p.name) + (p.me ? ' (вы)' : '') + '</div>'; }).join('');
    pauseInfo();
  };
  function pauseInfo(){
    var e = $('pMpInfo'); if (!e || !N.world) return;
    var w = N.world, list = N.playerList();
    e.innerHTML = '<div>Мир: <b>' + esc(w.name) + '</b></div>' +
      (w.invite_code ? '<div class="mpCodeRow"><span>Код:</span><b class="mpCode">' + esc(w.invite_code) + '</b><button type="button" class="small" id="pCopyCode">Копировать</button></div>' : '') +
      '<div class="muted">В мире: ' + list.map(function(p){ return esc(p.name) + (p.host ? ' ★' : ''); }).join(', ') + '</div>' +
      '<div class="muted">★ — хост (ведёт животных и общий мир)</div>';
    var c = $('pCopyCode'); if (c) c.onclick = function(){ copy(w.invite_code, function(ok){ c.textContent = ok ? 'Скопировано ✓' : 'Не удалось'; }); };
  }
  UI.enteredWorld = function(w){ show('netBox', true); show('pMpInfo', true); $('netSave').textContent = ''; pauseInfo(); UI.players(N.playerList()); };
  UI.leftWorld = function(){ show('netBox', false); show('pMpInfo', false); };

  // ------------------------------------------------------------------ restore the session quietly (shows the nickname in the menu)
  function preload(){
    if (!N.availability().ok) return;
    var hasSession = false; try { hasSession = !!localStorage.getItem('lastzone_auth_v1'); } catch (e){}
    var fromMail = /access_token=|type=signup|type=recovery|[?&]code=/.test(location.hash + location.search);
    if (!hasSession && !fromMail) return;
    setTimeout(function(){
      N.restore().then(function(u){
        UI.updateUserLine();
        var recovery = /type=recovery/.test(location.hash + location.search);
        if (fromMail && u){ try { history.replaceState(null, '', location.pathname); } catch (e){} if (!recovery) LZ.ui.notify(null, 'Почта подтверждена. Откройте «Мультиплеер».', 'info'); }
        if (recovery && u) newPassword();
      }, function(){});
    }, fromMail ? 300 : 2500);
  }
  function newPassword(){
    dialog('Новый пароль', '<label class="fld"><span>Новый пароль (минимум 6 символов)</span><input id="mpNewPass" type="password" autocomplete="new-password" maxlength="72"></label>', [
      ['Сохранить', function(close, b){
        var p = $('mpNewPass').value; if (p.length < 6) return dlgErr('Минимум 6 символов.');
        b.disabled = true; setBusy(true, 'Сохранение пароля...');
        N.sb.auth.updateUser({ password: p }).then(function(r){ setBusy(false); b.disabled = false; if (r.error) return dlgErr(N.friendly(r.error)); close(); UI.alert('Пароль изменён.'); }, function(e){ setBusy(false); b.disabled = false; dlgErr(N.friendly(e)); });
      }], ['Отмена', function(close){ close(); }]
    ]);
  }
  window.addEventListener('load', preload);
})();
