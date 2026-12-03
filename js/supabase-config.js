/* LAST ZONE — настройки подключения к Supabase (только для режима МУЛЬТИПЛЕЕР).
 *
 * Заполните два поля ниже (см. SUPABASE_SETUP.md, шаги 7–9):
 *   SUPABASE_URL              — Project URL, например https://abcdefghijklmno.supabase.co
 *   SUPABASE_PUBLISHABLE_KEY  — Publishable key (начинается с sb_publishable_...)
 *                               или, в старых проектах, публичный "anon public" ключ.
 *
 * Эти значения ПУБЛИЧНЫЕ: они предназначены для браузера, данные защищены политиками RLS.
 * НИКОГДА не вставляйте сюда service_role key, Secret key (sb_secret_...), пароль базы данных
 * или любые другие секреты. Игре они не нужны.
 *
 * Одиночная игра работает и без заполнения этого файла.
 */
'use strict';
window.LZ_SUPABASE_CONFIG = {
  SUPABASE_URL: 'https://bbpdakojxowcterysknu.supabase.co/rest/v1/',
  SUPABASE_PUBLISHABLE_KEY: atob('c2JfcHVibGlzaGFibGVfTWNwSFcySzNIRjk1Z3lhUUl6UXdDZ195aW82MW5GMg=='),

  // Зафиксированная версия браузерного клиента Supabase JS v2 (загружается только при входе в мультиплеер).
  // Второй адрес — запасной, если первый CDN недоступен.
  CLIENT_URLS: [
    'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js',
    'https://unpkg.com/@supabase/supabase-js@2.45.4/dist/umd/supabase.js'
  ]
};
