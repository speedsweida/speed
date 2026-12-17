// ---------- Ingrédients des plats : le restaurant les ajoute, le client retire ceux qu'il ne veut pas ----------
// Plat : m.ing = [{ i: identifiant court, n: nom, c: 1 si essentiel (ne peut pas être retiré) }]. Retirer un ingrédient ne change
// jamais le prix. Panier : « rid:mid|s1|x0.2|rab1.cd2 » (r = ingrédients retirés, par identifiant : un changement du menu ne peut
// pas retirer le mauvais ingrédient). Commande : le texte complet reste dans « n » (anciennes versions, ticket, chauffeur) et
// « bn » / « no » / « ad » donnent le nom seul, ce qui est retiré et ce qui est ajouté (affichage en couleurs au restaurant).
const X = {
  ar: { without: 'بدون', ing: 'المكونات', ingS: 'اكبس عاللي ما بدك ياه', size: 'الحجم', sizeS: 'خيار واحد', ext: 'الإضافات', extS: 'اختار قد ما بدك', same: 'نفس السعر', free: 'مجاناً', add: 'أضف', close: 'إغلاق', plus: 'زيادة', minus: 'إنقاص', core: 'أساسي', can: 'بينشال', title: 'مكونات المنتج', what: 'شو فيه هالمنتج؟', whatS: 'شغّل الزر إذا الزبون بيقدر يشيل المكوّن', ph: 'اكتب مكوّن جديد', addB: 'إضافة', extT: 'الإضافات', extTS: 'بسعر أو مجاناً', extPh: 'اسم الإضافة', szT: 'الأحجام', szTS: 'الزبون بيختار واحد', szPh: 'مثلاً: كبير', price: 'السعر', save: 'حفظ', del: 'حذف', none: 'ما في مكونات بعد', btn: 'المكونات', sum: (a, b, c) => [a && `${a} مكونات`, b && `${b} إضافات`, c && `${c} أحجام`].filter(Boolean).join(' · '), changed: 'المطعم غيّر المكونات: راجع طلبك قبل التأكيد.', sug: ['بصل', 'ثوم', 'مخلل', 'بندورة', 'خس', 'بطاطا', 'نعنع', 'بقدونس', 'طحينة', 'جبنة', 'مايونيز', 'كتشب', 'فليفلة', 'زيتون', 'ملفوف'] },
  en: { without: 'No', ing: 'Ingredients', ingS: 'Tap what you don’t want', size: 'Size', sizeS: 'One choice', ext: 'Extras', extS: 'As many as you like', same: 'Same price', free: 'Free', add: 'Add', close: 'Close', plus: 'More', minus: 'Less', core: 'Essential', can: 'Removable', title: 'Dish ingredients', what: 'What is in this dish?', whatS: 'Turn the switch on if the customer may remove the ingredient', ph: 'Type a new ingredient', addB: 'Add', extT: 'Extras', extTS: 'Paid or free', extPh: 'Extra name', szT: 'Sizes', szTS: 'The customer picks one', szPh: 'e.g. Large', price: 'Extra price', save: 'Save', del: 'Delete', none: 'No ingredients yet', btn: 'Ingredients', sum: (a, b, c) => [a && `${a} ingredients`, b && `${b} extras`, c && `${c} sizes`].filter(Boolean).join(' · '), changed: 'The restaurant changed the ingredients: check your order before confirming.', sug: ['Onion', 'Garlic', 'Pickles', 'Tomato', 'Lettuce', 'Fries', 'Mint', 'Parsley', 'Tahini', 'Cheese', 'Mayonnaise', 'Ketchup', 'Pepper', 'Olives', 'Cabbage'] },
  fr: { without: 'Sans', ing: 'Ingrédients', ingS: 'Touchez ce que vous ne voulez pas', size: 'Taille', sizeS: 'Un seul choix', ext: 'Suppléments', extS: 'Autant que vous voulez', same: 'Même prix', free: 'Gratuit', add: 'Ajouter', close: 'Fermer', plus: 'Plus', minus: 'Moins', core: 'Essentiel', can: 'Retirable', title: 'Ingrédients du plat', what: 'Que contient ce plat ?', whatS: 'Activez le bouton si le client peut retirer l’ingrédient', ph: 'Nouvel ingrédient', addB: 'Ajouter', extT: 'Suppléments', extTS: 'Payants ou gratuits', extPh: 'Nom du supplément', szT: 'Tailles', szTS: 'Le client en choisit une', szPh: 'ex. Grand', price: 'Prix en plus', save: 'Enregistrer', del: 'Supprimer', none: 'Aucun ingrédient', btn: 'Ingrédients', sum: (a, b, c) => [a && `${a} ingrédients`, b && `${b} suppléments`, c && `${c} tailles`].filter(Boolean).join(' · '), changed: 'Le restaurant a changé les ingrédients : vérifiez votre commande avant de confirmer.', sug: ['Oignon', 'Ail', 'Cornichons', 'Tomate', 'Salade', 'Frites', 'Menthe', 'Persil', 'Tahini', 'Fromage', 'Mayonnaise', 'Ketchup', 'Poivron', 'Olives', 'Chou'] }
};
const I = { x: '<path d="M6 6l12 12M18 6L6 18"/>', ok: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', bin: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>' };
const ico = k => `<svg class="gi" viewBox="0 0 24 24" aria-hidden="true">${I[k]}</svg>`;
// liste propre : noms non vides, sans doublon, 20 au plus, identifiants gardés
export function cleanIng(a) {
  const seen = new Set(), ids = new Set();
  return (Array.isArray(a) ? a : []).map(g => ({ i: String((g && g.i) || ''), n: String((g && g.n) || '').trim().slice(0, 30), c: g && g.c ? 1 : 0 }))
    .filter(g => g.n && !seen.has(g.n) && seen.add(g.n)).slice(0, 20)
    .map(g => { while (!/^[a-z0-9]{1,8}$/.test(g.i) || ids.has(g.i)) g.i = Math.random().toString(36).slice(2, 6); ids.add(g.i); return g.c ? g : { i: g.i, n: g.n }; });
}
// ingrédients retirés d'après le code du panier
export const removed = (m, code) => { const ids = String(code || '').split('.'); return (m.ing || []).filter(g => !g.c && ids.includes(g.i)); };
// « Commander à nouveau » : retrouve par leur NOM les ingrédients retirés la dernière fois (le menu a pu changer depuis)
export function againCode(m, it) {
  const rest = String(it.opt || '').split('|').filter(c => c && c[0] !== 'r'), no = it.no || [], found = (m.ing || []).filter(g => !g.c && no.includes(g.n));
  return { code: [...rest, ...(found.length ? ['r' + found.map(g => g.i).join('.')] : [])].join('|'), lost: found.length < no.length };
}

export function initIngr(ctx) {
  const L = () => X[ctx.lang()] || X.ar, esc = ctx.esc;
  // ligne d'une commande (restaurant, cuisine) : nom, puis « sans … » en rouge et « + … » en vert
  const itemHtml = i => { if (!(i.no || []).length && !(i.ad || []).length) return esc(i.n || '');
    return `${esc(i.bn || i.n || '')}<span class="igt">${(i.no || []).map(n => `<em class="igno">${ico('x')}${esc(L().without)} ${esc(n)}</em>`).join('')}${(i.ad || []).map(n => `<em class="igad">${ico('plus')}${esc(n)}</em>`).join('')}</span>`; };

  // ----- Speed Go : fiche du plat (ingrédients, taille, suppléments, quantité) -----
  let P = null; // { r, m, q }
  const box = () => { let el = document.getElementById('optm'); if (!el) { el = document.createElement('div'); el.id = 'optm'; document.body.appendChild(el); } el.className = 'gxsheet igsheet'; return el; };
  const unit = () => { const el = box(), s = el.querySelector('[name=osz]:checked'); return (+P.m.p || 0) + (s ? +(P.m.sz[s.value] || {}).p || 0 : 0) + [...el.querySelectorAll('[name=ox]:checked')].reduce((a, x) => a + (+(P.m.x[x.value] || {}).p || 0), 0); };
  const pay = () => { const el = box(); el.querySelector('#optq').textContent = P.q; el.querySelector('#optp').textContent = ctx.eur(unit() * P.q); el.querySelector('[data-igq="-1"]').disabled = P.q <= 1; };
  const extraP = o => o.p ? '+' + ctx.eur(o.p) : L().free;
  function open(r, m) {
    const el = box(), T = L(); P = { r, m, q: 1 }; el.hidden = false; el.dataset.r = r.id; el.dataset.m = m.id; el.dir = ctx.lang() === 'ar' ? 'rtl' : 'ltr';
    const head = (a, b) => `<h4>${esc(a)}<small>${esc(b)}</small></h4>`;
    el.innerHTML = `<div class="igs optp" role="dialog" aria-modal="true" aria-label="${esc(m.n)}"><div class="igph" style="background:${ctx.grad(r.name)}">${ctx.hasImg(m) ? ctx.img(m) : `<i aria-hidden="true">${ctx.CUIS[r.cui] || '🍽️'}</i>`}<button type="button" class="gxb" data-a="optX" aria-label="${esc(T.close)}">${ico('x')}</button></div>
      <div class="igb"><div class="igt1"><h2>${esc(m.n)}</h2><b>${esc(ctx.eur(m.p))}</b></div>${(m.combo || []).length ? `<p class="gsm">🍱 ${esc(m.combo.join(' + '))}</p>` : ''}
      ${(m.ing || []).length ? head(T.ing, m.ing.some(g => !g.c) ? T.ingS : '') + `<div class="igc">${m.ing.map(g => g.c ? `<span class="igx core">${ico('lock')}<span>${esc(g.n)}</span></span>` : `<label class="igx"><input type="checkbox" name="oi" value="${esc(g.i)}" checked>${ico('ok')}${ico('x')}<span>${esc(g.n)}</span></label>`).join('')}</div>` : ''}
      ${(m.sz || []).length ? head(T.size, T.sizeS) + `<div class="igz">${m.sz.map((o, i) => `<label><input type="radio" name="osz" value="${i}" ${i === 0 ? 'checked' : ''}><b>${esc(o.n)}</b><small>${esc(o.p ? '+' + ctx.eur(o.p) : T.same)}</small></label>`).join('')}</div>` : ''}
      ${(m.x || []).length ? head(T.ext, T.extS) + `<div class="igl">${m.x.map((o, i) => `<label class="optl"><input type="checkbox" name="ox" value="${i}"><i>${ico('ok')}</i><span>${esc(o.n)}</span><b class="${o.p ? '' : 'fr'}">${esc(extraP(o))}</b></label>`).join('')}</div>` : ''}</div>
      <div class="igf"><div class="igq"><button type="button" data-igq="1" aria-label="${esc(T.plus)}">${ico('plus')}</button><b id="optq" aria-live="polite">1</b><button type="button" data-igq="-1" aria-label="${esc(T.minus)}">${ico('minus')}</button></div><button type="button" class="iga" data-a="optAdd"><span>${esc(T.add)}</span><b id="optp"></b></button></div></div>`;
    pay();
  }
  // choix du client → clé du panier et quantité
  function choice() {
    const el = box(), si = (el.querySelector('[name=osz]:checked') || {}).value, xs = [...el.querySelectorAll('[name=ox]:checked')].map(x => x.value), rm = [...el.querySelectorAll('[name=oi]')].filter(x => !x.checked).map(x => x.value);
    return { key: el.dataset.r + ':' + el.dataset.m + (si != null ? '|s' + si : '') + (xs.length ? '|x' + xs.join('.') : '') + (rm.length ? '|r' + rm.join('.') : ''), q: P ? P.q : 1 };
  }

  // ----- Speed Store : ingrédients, tailles et suppléments d'un plat -----
  let D = null; // brouillon { id, ing, x, sz } : rien n'est enregistré avant « Enregistrer »
  const ed = () => { let el = document.getElementById('ingm'); if (!el) { el = document.createElement('div'); el.id = 'ingm'; el.className = 'ingm'; ctx.storeEl().appendChild(el); } return el; };
  const loc = p => p ? +(p * ctx.R()).toFixed(2) : '';
  function draw() {
    const el = ed(), T = L(), m = ctx.menuItem(D.id); if (!m) { el.hidden = true; return; } const y = el.firstElementChild ? el.firstElementChild.scrollTop : 0;
    const rows = k => D[k].map((o, i) => `<div class="inr"><b>${esc(o.n)}</b><label class="inp"><input type="number" min="0" step="any" inputmode="decimal" data-inp="${k}" data-k="${i}" value="${loc(o.p)}" placeholder="${esc(T.free)}" aria-label="${esc(T.price)}"><small>${esc(ctx.sym())}</small></label><button type="button" class="inx" data-ind="${k}" data-k="${i}" aria-label="${esc(T.del)} ${esc(o.n)}">${ico('bin')}</button></div>`).join('');
    const adder = (k, ph) => `<div class="ina"><input id="in-${k}" maxlength="30" autocomplete="off" placeholder="${esc(ph)}">${k === 'ing' ? '' : `<input id="in-${k}p" type="number" min="0" step="any" inputmode="decimal" placeholder="${esc(T.price)}">`}<button type="button" data-inadd="${k}">${esc(T.addB)}</button></div>`;
    const sug = T.sug.filter(n => !D.ing.some(g => g.n === n)).slice(0, 8);
    el.hidden = false; el.innerHTML = `<div class="ins" role="dialog" aria-modal="true" aria-label="${esc(T.title)}"><header><h2>${esc(T.title)}</h2><button type="button" class="inx" data-inclose aria-label="${esc(T.close)}">${ico('x')}</button></header>
      <div class="inm">${ctx.hasImg(m) ? ctx.img(m) : ''}<span><b>${esc(m.n)}</b><em>${esc(ctx.eur(m.p))}</em></span></div>
      <h3>${esc(T.what)}</h3><p class="note">${esc(T.whatS)}</p>
      <div class="inl">${D.ing.length ? D.ing.map((g, i) => `<div class="inr"><b>${esc(g.n)}</b><button type="button" class="intg${g.c ? '' : ' on'}" role="switch" aria-checked="${!g.c}" data-int="${i}" aria-label="${esc(g.n)} : ${esc(T.can)}"><span>${esc(g.c ? T.core : T.can)}</span><i></i></button><button type="button" class="inx" data-ind="ing" data-k="${i}" aria-label="${esc(T.del)} ${esc(g.n)}">${ico('bin')}</button></div>`).join('') : `<p class="note">${esc(T.none)}</p>`}</div>
      ${adder('ing', T.ph)}<div class="insg">${sug.map(n => `<button type="button" data-insug="${esc(n)}">${ico('plus')}${esc(n)}</button>`).join('')}</div>
      <h3>${esc(T.extT)} <small>${esc(T.extTS)}</small></h3>${D.x.length ? `<div class="inl">${rows('x')}</div>` : ''}${adder('x', T.extPh)}
      <h3>${esc(T.szT)} <small>${esc(T.szTS)}</small></h3>${D.sz.length ? `<div class="inl">${rows('sz')}</div>` : ''}${adder('sz', T.szPh)}
      <footer><button type="button" class="pri" data-insave>${esc(T.save)}</button></footer></div>`;
    el.firstElementChild.scrollTop = y;
  }
  function edit(id) { const m = ctx.menuItem(id); if (!m) return; D = { id, ing: (m.ing || []).map(g => ({ ...g })), x: (m.x || []).map(o => ({ ...o })), sz: (m.sz || []).map(o => ({ ...o })) }; draw(); }
  const num = v => Math.max(0, (+String(v || '').replace(',', '.') || 0) / ctx.R());
  // ajoute ce qui est écrit dans un champ ; vrai si quelque chose a été ajouté
  function take(k, name) {
    const i = document.getElementById('in-' + k), names = String(name || (i && i.value) || '').split(/[,،\n]/).map(x => x.trim().slice(0, 30)).filter(Boolean); if (!names.length) return false;
    const pr = document.getElementById(`in-${k}p`), p = k === 'ing' ? 0 : num(pr && pr.value), max = k === 'ing' ? 20 : 12;
    names.forEach(n => { if (D[k].length < max && !D[k].some(o => o.n === n)) D[k].push(k === 'ing' ? { i: '', n } : { n, p }); });
    if (!name && i) i.value = ''; if (pr) pr.value = ''; return true;
  }
  function save() {
    ['ing', 'x', 'sz'].forEach(k => take(k)); // un mot écrit sans toucher « Ajouter » n'est pas perdu
    ctx.saveOpts(D.id, { ing: cleanIng(D.ing), x: D.x, sz: D.sz }); D = null; ed().hidden = true;
  }
  document.addEventListener('click', e => {
    const q = e.target.closest('[data-igq]'); if (q && P) { P.q = Math.min(30, Math.max(1, P.q + +q.dataset.igq)); pay(); return; }
    if (!D || !e.target.closest('#ingm')) return; const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if ('inclose' in d) { D = null; ed().hidden = true; return; }
    if ('insave' in d) { save(); return; }
    if (d.int != null) { const g = D.ing[+d.int]; if (g.c) delete g.c; else g.c = 1; draw(); return; }
    if (d.ind) { D[d.ind].splice(+d.k, 1); draw(); return; }
    if (d.insug) { take('ing', d.insug); draw(); return; }
    if (d.inadd) { if (take(d.inadd)) draw(); const i = document.getElementById('in-' + d.inadd); if (i) i.focus(); }
  });
  document.addEventListener('change', e => { if (P && e.target.closest('#optm')) { pay(); return; } const i = D && e.target.closest('#ingm [data-inp]'); if (i) { const o = D[i.dataset.inp][+i.dataset.k]; if (o) o.p = num(i.value); } });
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && D && /^in-(ing|x|sz)p?$/.test(e.target.id)) { e.preventDefault(); const k = e.target.id.slice(3).replace(/p$/, ''); if (take(k)) { draw(); const i = document.getElementById('in-' + k); if (i) i.focus(); } } });
  return { open, choice, edit, itemHtml, T: k => L()[k], sum: m => L().sum((m.ing || []).length, (m.x || []).length, (m.sz || []).length) };
}
