// Тема оформления: «светлая», «тёмная» или «как в системе».
// Подключается обычным скриптом в <head>, чтобы тема применилась до первой отрисовки (без мигания).
(function () {
  var KEY = 'mektep-theme';
  var media = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  function pref() {
    try { var v = localStorage.getItem(KEY); return v === 'light' || v === 'dark' ? v : 'system'; } catch (e) { return 'system'; }
  }
  function resolved() {
    var p = pref();
    return p === 'system' ? (media && media.matches ? 'dark' : 'light') : p;
  }
  function apply() {
    document.documentElement.setAttribute('data-theme', resolved());
    window.dispatchEvent(new CustomEvent('themechange'));
  }
  function set(mode) {
    try { if (mode === 'system') localStorage.removeItem(KEY); else localStorage.setItem(KEY, mode); } catch (e) { /* приватный режим */ }
    apply();
  }
  if (media && media.addEventListener) media.addEventListener('change', function () { if (pref() === 'system') apply(); });
  window.addEventListener('storage', function (e) { if (e.key === KEY) apply(); });
  window.mektepTheme = { pref: pref, resolved: resolved, set: set };
  apply();
}());
