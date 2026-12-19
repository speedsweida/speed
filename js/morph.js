// Mise à jour d'un écran SANS toucher au champ en cours de saisie.
// Cause du bug « le curseur saute après la première lettre » : chaque actualisation (message reçu, « écrit… », position GPS) remplaçait
// tout l'écran par innerHTML, champ compris. Le champ neuf perdait le curseur, et sur Android le clavier perdait le mot en cours
// (composition arabe). Ici, l'élément actif et ses parents ne sont ni recréés, ni déplacés ; seul ce qui change autour est modifié.
const TXT = 'input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=button]),textarea,[contenteditable]';
// repère d'un champ : son identifiant, sinon ses attributs data-… (null : champ impossible à retrouver)
const keyOf = e => e.id ? '#' + CSS.escape(e.id) : (a => a.length ? e.tagName.toLowerCase() + a.map(x => `[${x.name}="${CSS.escape(x.value)}"]`).join('') : null)([...e.attributes].filter(x => x.name.startsWith('data-') && x.name !== 'data-typed'));
// champ de texte actif à l'intérieur de « el » (null sinon)
export const typingIn = el => { const a = document.activeElement; return a && el && el.contains(a) && a.matches(TXT) && keyOf(a) ? a : null; };

export function morph(el, html) {
  const act = typingIn(el), t = document.createElement(el.tagName); t.innerHTML = html;
  if (!act) { el.innerHTML = html; return; }
  const sel = keyOf(act), hasA = n => n.nodeType === 1 && (n.matches(sel) || !!n.querySelector(sel));
  // champ absent du nouvel écran (ou repère ambigu) : remplacement normal
  if (t.querySelectorAll(sel).length !== 1) { el.innerHTML = html; return; }
  // les autres champs déjà remplis mais pas encore enregistrés gardent leur valeur
  el.querySelectorAll('input,textarea').forEach(i => { if (i === act || i.type === 'file' || i.type === 'checkbox' || i.type === 'radio' || i.value === i.defaultValue) return; const k = keyOf(i), n = k && t.querySelectorAll(k); if (n && n.length === 1) n[0].value = i.value; });
  const same = (o, n) => o.nodeType === n.nodeType && o.nodeName === n.nodeName && (o.nodeType !== 1 || ((o.id || '') === (n.id || '') && hasA(o) === hasA(n)));
  const attrs = (o, n) => { for (const x of [...o.attributes]) if (!n.hasAttribute(x.name) && !(x.name === 'open' && o.nodeName === 'DETAILS')) o.removeAttribute(x.name); /* le volet ouvert où l'on écrit ne se referme pas : le champ perdrait le curseur */ for (const x of n.attributes) if (o.getAttribute(x.name) !== x.value) o.setAttribute(x.name, x.value); };
  const one = (o, n) => {
    if (o.nodeType !== 1) { if (o.nodeValue !== n.nodeValue) o.nodeValue = n.nodeValue; return; }
    if (o === act) { if (o.placeholder !== undefined && o.placeholder !== n.placeholder) o.placeholder = n.placeholder; return; } // jamais la valeur, ni le curseur, ni la hauteur
    if (!hasA(o)) { if (o.isEqualNode(n)) return; o.replaceWith(n); return; }
    attrs(o, n); kids(o, n);
  };
  const kids = (o, n) => {
    let c = o.firstChild;
    for (const k of [...n.childNodes]) {
      if (c && same(c, k)) { const nx = c.nextSibling; one(c, k); c = nx; continue; }
      // la branche qui contient le champ actif est plus loin : on retire ce qui la précède, sans jamais la déplacer
      if (hasA(k)) { while (c && !same(c, k)) { const nx = c.nextSibling; c.remove(); c = nx; } if (c) { const nx = c.nextSibling; one(c, k); c = nx; } continue; }
      if (c && !hasA(c)) { const nx = c.nextSibling; c.replaceWith(k); c = nx; continue; }
      o.insertBefore(k, c);
    }
    while (c) { const nx = c.nextSibling; c.remove(); c = nx; }
  };
  kids(el, t);
}
