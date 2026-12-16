// Écriture pendant que l'écran se met à jour : l'écran est redessiné à chaque nouvelle commande, position ou message.
// Avant, le champ était recréé et le curseur renvoyé à la FIN du texte : en arabe, les lettres suivantes arrivaient au mauvais endroit.
// keepCaret(zone, redessiner) garde le champ, ce qui est écrit, la place du curseur et la sélection.
const key = e => e.id ? '#' + CSS.escape(e.id) : e.tagName.toLowerCase() + [...e.attributes].filter(a => a.name.startsWith('data-') || a.name === 'name').map(a => `[${a.name}="${CSS.escape(a.value)}"]`).join('');
export function keepCaret(root, draw) {
  const a = document.activeElement, on = a && root && root.contains(a) && (a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && !/^(checkbox|radio|file|button|submit|range|color|date|time)$/.test(a.type)));
  if (!on) return draw();
  const k = key(a), v = a.value, st = a.scrollTop; let s = null; try { if (a.selectionStart != null) s = [a.selectionStart, a.selectionEnd, a.selectionDirection || 'none']; } catch (e) {}
  const r = draw(); if (a.isConnected && document.activeElement === a) return r;
  if (k === a.tagName.toLowerCase()) return r; // champ sans identité : impossible de le retrouver avec certitude
  const x = root.querySelector(k); if (!x || x.disabled) return r;
  if (x.value !== v) x.value = v; x.focus({ preventScroll: true }); if (s) try { x.setSelectionRange(...s); } catch (e) {} if (st) x.scrollTop = st; return r;
}
