// Jour / nuit / automatique : appliqué avant l'affichage (pas d'éclair blanc la nuit). Choix gardé sur l'appareil.
(function () {
  var m = matchMedia('(prefers-color-scheme:dark)'), g = function () { try { return localStorage.getItem('tm-theme') || 'auto'; } catch (e) { return 'auto'; } };
  window.tmTheme = function (v) { if (v) try { localStorage.setItem('tm-theme', v); } catch (e) {} var c = g(), d = c === 'dark' || (c === 'auto' && m.matches); document.documentElement.dataset.theme = d ? 'dark' : 'light'; var k = document.querySelector('meta[name=theme-color]'); if (k) k.content = d ? '#0d1730' : '#0a55d9'; return { v: c, dark: d }; };
  tmTheme(); m.addEventListener('change', function () { tmTheme(); });
})();
