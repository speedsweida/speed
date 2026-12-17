// Portefeuille Speed : cartes prépayées en dollars (créées par l'admin après paiement Sham Cash),
// solde du client, paiement d'une commande, solde des chauffeurs / restaurants, retraits.
// Montants en CENTIMES de dollar (entiers) : aucun arrondi flottant, et les règles Firebase vérifient chaque opération.
import { TOPUP_URL } from './config.js?v=__V__';
const TX = {
  fr: {
    wT: 'Solde Speed', wTop: 'Recharger', wCode: 'Code de la carte (ex. SPD-AB12-CD34-EF56)', wUse: 'Ajouter au solde', wHow: "Achetez une carte Speed en dollars par Sham Cash auprès de Speed, puis tapez le code reçu ici.",
    wAsk: 'Acheter une carte (WhatsApp)', wOk: a => `✓ ${a} ajoutés à votre solde`, wBad: 'Code inconnu. Vérifiez les caractères.', wUsed: 'Cette carte a déjà été utilisée.', wWait: 'Trop d’essais. Réessayez dans quelques minutes.',
    wErr: 'Opération refusée, réessayez.', wPay: a => `💳 Payer ${a} avec mon solde`, wPaid: '✓ Payé avec le solde Speed', wLow: a => `Solde insuffisant (${a}) : paiement en espèces, ou rechargez.`,
    wProPaid: '💳 Payé par le solde Speed : n’encaissez rien', wProWal: '💳 Le client paie avec son solde Speed (paiement automatique) : n’encaissez rien', wProCash: a => `💵 À encaisser en espèces : ${a}`, wRestoPaid: '💳 Payé par le solde Speed : ne rien encaisser du livreur',
    wProS: 'L’argent des commandes payées avec le solde Speed arrive ici quand la commande est terminée.', wWd: 'Retirer vers Sham Cash', wWdAmt: 'Montant ($)', wWdTo: 'Votre numéro / compte Sham Cash', wWdGo: 'Demander le retrait',
    wWdBad: 'Montant invalide ou supérieur au solde.', wWdNo: 'Indiquez votre compte Sham Cash.', wWdSent: 'Demande envoyée : Speed vous verse l’argent par Sham Cash.', wHist: 'Mes retraits',
    wSt: { pending: '⏳ en attente', done: '✓ versé', rejected: '✗ refusé (remboursé)' },
    bBuy: '🛒 Charger du crédit', bCode: '🎟️ J’ai un code', bPick: 'Combien voulez-vous ajouter ?', bOther: 'Autre montant ($)', bStep1: a => `1. Envoyez ${a} par Sham Cash à :`, bNoAcc: 'Le compte Sham Cash de Speed sera affiché ici bientôt. Contactez le support.',
    bStep2: '2. Tapez la référence (n° de transaction) affichée par Sham Cash :', bRef: 'Référence Sham Cash', bSend: '✓ J’ai payé', bNoAmt: 'Choisissez un montant (0,50 $ minimum).', bNoRef: 'Tapez la référence du paiement Sham Cash.',
    bSent: 'Merci ! Speed vérifie votre paiement et crédite votre solde.', bMine: 'Mes achats', bSt: { pending: '⏳ en vérification', done: '✓ ajouté au solde', rejected: '✗ refusé', coded: '✉️ validé : code envoyé par e-mail' }, bMail: e => `Après vérification, votre code de recharge sera envoyé à ${e}.`, bNoMail: 'Astuce : créez un compte avec e-mail pour recevoir votre code de recharge par e-mail.', bCopy: 'Copier'
  },
  ar: {
    wT: 'رصيد Speed', wTop: 'شحن', wCode: 'رمز البطاقة (مثلاً SPD-AB12-CD34-EF56)', wUse: 'إضافة إلى الرصيد', wHow: 'اشترِ بطاقة Speed بالدولار عبر شام كاش من Speed، ثم اكتب الرمز هنا.',
    wAsk: 'شراء بطاقة (واتساب)', wOk: a => `✓ تمت إضافة ${a} إلى رصيدك`, wBad: 'رمز غير معروف. تحقق من الأحرف.', wUsed: 'هذه البطاقة مستخدمة مسبقاً.', wWait: 'محاولات كثيرة. حاول بعد دقائق.',
    wErr: 'تم رفض العملية، حاول مجدداً.', wPay: a => `💳 ادفع ${a} من رصيدي`, wPaid: '✓ مدفوع من رصيد Speed', wLow: a => `الرصيد غير كافٍ (${a}): الدفع نقداً أو اشحن رصيدك.`,
    wProPaid: '💳 مدفوع من رصيد Speed: لا تستلم أي مبلغ', wProWal: '💳 الزبون يدفع من رصيد Speed (دفع تلقائي): لا تستلم أي مبلغ', wProCash: a => `💵 يُستلم نقداً: ${a}`, wRestoPaid: '💳 مدفوع من رصيد Speed: لا تستلم شيئاً من السائق',
    wProS: 'أموال الطلبات المدفوعة من رصيد Speed تصل هنا عند انتهاء الطلب.', wWd: 'سحب إلى شام كاش', wWdAmt: 'المبلغ ($)', wWdTo: 'رقمك / حسابك في شام كاش', wWdGo: 'طلب السحب',
    wWdBad: 'مبلغ غير صالح أو أكبر من الرصيد.', wWdNo: 'أدخل حساب شام كاش.', wWdSent: 'تم إرسال الطلب: ستحوّل لك Speed المبلغ عبر شام كاش.', wHist: 'عمليات السحب',
    wSt: { pending: '⏳ بالانتظار', done: '✓ تم التحويل', rejected: '✗ مرفوض (أعيد المبلغ)' },
    bBuy: '🛒 شحن رصيد', bCode: '🎟️ لدي رمز', bPick: 'كم تريد أن تضيف؟', bOther: 'مبلغ آخر ($)', bStep1: a => `1. أرسل ${a} عبر شام كاش إلى:`, bNoAcc: 'سيظهر حساب شام كاش الخاص بـ Speed هنا قريباً. تواصل مع الدعم.',
    bStep2: '2. اكتب رقم العملية الظاهر في شام كاش:', bRef: 'رقم عملية شام كاش', bSend: '✓ لقد دفعت', bNoAmt: 'اختر مبلغاً (0.50 $ على الأقل).', bNoRef: 'اكتب رقم عملية الدفع في شام كاش.',
    bSent: 'شكراً! تتحقق Speed من دفعتك وتضيفها إلى رصيدك.', bMine: 'مشترياتي', bSt: { pending: '⏳ قيد التحقق', done: '✓ أضيف إلى الرصيد', rejected: '✗ مرفوض', coded: '✉️ تمّ التحقق: أُرسل الرمز إلى بريدك' }, bMail: e => `بعد التحقق، سيُرسل رمز الشحن إلى ${e}.`, bNoMail: 'نصيحة: أنشئ حساباً ببريد إلكتروني لتستلم رمز الشحن عبر البريد.', bCopy: 'نسخ'
  },
  en: {
    wT: 'Speed balance', wTop: 'Top up', wCode: 'Card code (e.g. SPD-AB12-CD34-EF56)', wUse: 'Add to balance', wHow: 'Buy a Speed card in dollars via Sham Cash from Speed, then type the code here.',
    wAsk: 'Buy a card (WhatsApp)', wOk: a => `✓ ${a} added to your balance`, wBad: 'Unknown code. Check the characters.', wUsed: 'This card has already been used.', wWait: 'Too many tries. Try again in a few minutes.',
    wErr: 'Operation refused, try again.', wPay: a => `💳 Pay ${a} from my balance`, wPaid: '✓ Paid with Speed balance', wLow: a => `Balance too low (${a}): pay cash, or top up.`,
    wProPaid: '💳 Paid with Speed balance: collect nothing', wProWal: '💳 The client pays with Speed balance (automatic): collect nothing', wProCash: a => `💵 Collect in cash: ${a}`, wRestoPaid: '💳 Paid with Speed balance: collect nothing from the driver',
    wProS: 'Money from orders paid with Speed balance arrives here when the order is completed.', wWd: 'Withdraw to Sham Cash', wWdAmt: 'Amount ($)', wWdTo: 'Your Sham Cash number / account', wWdGo: 'Request withdrawal',
    wWdBad: 'Invalid amount or above balance.', wWdNo: 'Enter your Sham Cash account.', wWdSent: 'Request sent: Speed will pay you via Sham Cash.', wHist: 'My withdrawals',
    wSt: { pending: '⏳ pending', done: '✓ paid', rejected: '✗ refused (refunded)' },
    bBuy: '🛒 Top up credit', bCode: '🎟️ I have a code', bPick: 'How much do you want to add?', bOther: 'Other amount ($)', bStep1: a => `1. Send ${a} via Sham Cash to:`, bNoAcc: 'Speed\u2019s Sham Cash account will be shown here soon. Contact support.',
    bStep2: '2. Type the reference (transaction no.) shown by Sham Cash:', bRef: 'Sham Cash reference', bSend: '✓ I have paid', bNoAmt: 'Choose an amount (min $0.50).', bNoRef: 'Type the Sham Cash payment reference.',
    bSent: 'Thanks! Speed checks your payment and credits your balance.', bMine: 'My purchases', bSt: { pending: '⏳ being checked', done: '✓ added to balance', rejected: '✗ refused', coded: '✉️ approved: code sent by e-mail' }, bMail: e => `Once checked, your top-up code will be sent to ${e}.`, bNoMail: 'Tip: create an account with an e-mail to receive your top-up code by e-mail.', bCopy: 'Copy'
  }
};
export const ALPH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const normCode = s => { let c = String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); if (c.length === 15 && c.startsWith('SPD')) c = c.slice(3); return c; };
export const hashCode = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('speed:' + normCode(s))))].map(b => b.toString(16).padStart(2, '0')).join('');
export const newCode = () => { const r = crypto.getRandomValues(new Uint32Array(12)), c = [...r].map(x => ALPH[x % ALPH.length]).join(''); return `SPD-${c.slice(0, 4)}-${c.slice(4, 8)}-${c.slice(8)}`; };
export const cents = usd => Math.round((+usd || 0) * 100);

export function initWallet(ctx) {
  const { $, esc } = ctx;
  const w = (k, ...x) => { const v = (TX[ctx.lang()] || TX.fr)[k] ?? TX.fr[k]; return typeof v === 'function' ? v(...x) : v; };
  const money = c => ctx.eur2((+c || 0) / 100);
  let W = { bal: 0 }, txs = [], wds = [], buys = [], pick = 0, panel = '', flash = '', uid = null, busy = false, fails = [];
  const st = () => ctx.store();
  const bal = () => +W.bal || 0;
  async function curBal() { const d = await st().get('wallets', uid).catch(() => null); return d ? +d.bal || 0 : 0; }

  function start(id) {
    uid = id;
    st().watchDoc('wallets', uid, d => { W = d || { bal: 0 }; ctx.rerender(); });
    st().watch('buyreq', [['uid', '==', uid]], d => { buys = d.sort((a, b) => b.at - a.at); ctx.rerender(); });
    st().watch('wd', [['uid', '==', uid]], d => { wds = d.sort((a, b) => b.at - a.at); ctx.rerender(); });
    st().watch('tx', [['to', 'array-contains', uid]], d => { txs = d; claimAll(); });
  }
  // part revenant au chauffeur / restaurant : créditée automatiquement quand la commande est terminée
  async function claimAll() {
    if (busy) return;
    const todo = txs.filter(x => x.sh && x.sh[uid] > 0 && !(x.cl && x.cl[uid]));
    if (!todo.length) return;
    busy = true;
    try {
      for (const x of todo) {
        const o = await st().get('orders', x.oid).catch(() => null);
        if (!o || o.status !== 3) continue;
        const b = await curBal();
        await st().batch([['tx', x.id, { cl: { ...(x.cl || {}), [uid]: true } }], ['wallets', uid, { bal: b + x.sh[uid], op: 'claim', ref: x.id, at: Date.now() }]]).catch(e => console.warn('claim', e));
      }
    } finally { busy = false; }
  }
  setInterval(() => { if (uid) claimAll(); }, 30000);

  // ---- client ----
  async function redeem(code, out) {
    fails = fails.filter(t => Date.now() - t < 5 * 60e3);
    if (fails.length >= 6) { out(w('wWait'), 1); return; }
    const c = normCode(code); if (c.length !== 12) { fails.push(Date.now()); out(w('wBad'), 1); return; }
    const h = await hashCode(c), v = await st().get('vouchers', h).catch(() => null);
    if (!v) { fails.push(Date.now()); out(w('wBad'), 1); return; }
    if (v.used) { out(w('wUsed'), 1); return; }
    try {
      const b = await curBal(), now = Date.now();
      await st().batch([['vouchers', h, { used: true, usedBy: uid, usedAt: now }], ['wallets', uid, { bal: b + v.amt, op: 'redeem', ref: h, at: now }]]);
      out(w('wOk', money(v.amt)), 0);
    } catch (e) { console.warn(e); out(w('wErr'), 1); }
  }
  // Répartition : repas -> le restaurant reçoit le prix des plats moins sa commission, le livreur la livraison moins la commission ; autre -> le prestataire reçoit le total moins la commission
  function split(o) {
    const amt = cents(o.total), c = ctx.commOf(o), rc = ctx.rcommOf(o), real = o.rid && !ctx.isSample(o.rid), sh = {};
    const sub = real && o.sub != null ? Math.min(amt, cents(o.sub)) : 0, rs = Math.round(sub * (100 - rc) / 100);
    const tip = Math.min(amt - sub, cents(Math.max(0, +o.tip || 0))), base = amt - sub - tip, dfee = Math.round(base * c / 100), fee = dfee + (sub - rs);
    if (sub) sh[o.rid] = rs;
    // commande groupée : le livreur reçoit un complément, le reste revient à Speed
    const f = o.stack ? Math.min(1, Math.max(0, (+o.stackPct || 50) / 100)) : 1, dsh = Math.round((base - dfee) * f);
    sh[o.pid] = (sh[o.pid] || 0) + dsh + tip;
    return { amt, sh, fee: fee + (base - dfee - dsh), c };
  }
  async function pay(o, btn) {
    const { amt, sh, fee, c } = split(o);
    if (!(amt > 0) || !o.pid) return;
    btn.disabled = true;
    try {
      const b = await curBal(); if (b < amt) throw new Error('low');
      const now = Date.now();
      await st().batch([
        ['tx', o.id, { cid: uid, oid: o.id, amt, sh, to: Object.keys(sh), fee, c, cl: {}, at: now }],
        ['wallets', uid, { bal: b - amt, op: 'pay', ref: o.id, at: now }],
        ['orders', o.id, { paid: 'wallet' }]]);
    } catch (e) { console.warn(e); btn.disabled = false; btn.textContent = w('wErr'); }
  }
  const PRE = [5, 10, 20, 50, 100];
  const card = () => {
    const S = ctx.SUP() || {}, wa = String(S.wa || '').replace(/[^\d]/g, '').replace(/^00/, '');
    const buy = panel === 'buy' ? `<div class="wpanel"><b>${esc(w('bPick'))}</b><div class="wchips">${PRE.map(v => `<button data-w="pick" data-v="${v}" class="${pick === v * 100 ? 'on' : ''}">$${v}</button>`).join('')}</div>
        <input id="wother" type="number" min="0.5" step="0.5" inputmode="decimal" placeholder="${esc(w('bOther'))}" value="${pick && !PRE.includes(pick / 100) ? pick / 100 : ''}">
        ${pick ? (S.sc || S.qr ? `<p><b>${esc(w('bStep1', money(pick)))}</b></p>${S.qr ? `<img class="scqr" src="${esc(S.qr)}" alt="QR Sham Cash">` : ''}${S.sc ? `<div class="scacc"><b>${esc(S.sc)}</b>${S.scn ? `<span>${esc(S.scn)}</span>` : ''}<button data-w="copy">${esc(w('bCopy'))}</button></div>` : ''}
          <p><b>${esc(w('bStep2'))}</b></p><input id="wref" maxlength="60" autocomplete="off" placeholder="${esc(w('bRef'))}"><p class="note">${esc(st().curEmail && st().curEmail() ? w('bMail', st().curEmail()) : w('bNoMail'))}</p><button class="pri" data-w="buy">${esc(w('bSend'))}</button>` : `<p class="note">${esc(w('bNoAcc'))}</p>`) : ''}
        <p class="note" id="wbmsg" aria-live="polite"></p></div>` : '';
    const code = panel === 'code' ? `<div class="wpanel"><p class="note">${esc(w('wHow'))}</p><div class="row"><input id="wcode" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="${esc(w('wCode'))}"><button class="pri" data-w="redeem">${esc(w('wUse'))}</button></div><p class="note" id="wmsg" aria-live="polite"></p></div>` : '';
    const mine = buys.length ? `<div class="note wmine"><b>${esc(w('bMine'))}</b><br>${buys.slice(0, 5).map(x => `${esc(money(x.amt))} · ${esc(w('bSt')[x.status] || x.status)}`).join('<br>')}</div>` : '';
    return `<div class="wcard"><div class="wtop"><span>💳 ${esc(w('wT'))}</span><b>${esc(money(bal()))}</b></div>
      <div class="wbtns"><button class="wbuy ${panel === 'buy' ? 'on' : ''}" data-w="panel" data-p="buy">${esc(w('bBuy'))}</button><button class="${panel === 'code' ? 'on' : ''}" data-w="panel" data-p="code">${esc(w('bCode'))}</button></div>
      ${flash && !panel ? `<p class="wflash">${esc(flash)}</p>` : ''}${buy}${code}${mine}${wa && panel ? `<a class="btn" href="https://wa.me/${esc(wa)}" target="_blank" rel="noopener">💬 ${esc(w('wAsk'))}</a>` : ''}</div>`;
  };
  async function buy(btn) {
    const ref = ($('#wref').value || '').trim().slice(0, 60), m = () => $('#wbmsg');
    if (!(pick >= 50)) { m().textContent = w('bNoAmt'); return; }
    if (!ref) { m().textContent = w('bNoRef'); $('#wref').focus(); return; }
    btn.disabled = true;
    try {
      const id = 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      const em = st().curEmail ? st().curEmail() : '';
      await st().put('buyreq', id, { uid, amt: pick, ref, name: ctx.clientName(), phone: ctx.clientPhone(), status: 'pending', at: Date.now(), ...(em ? { em } : {}) });
      pick = 0; panel = ''; flash = w('bSent'); ctx.rerender();
      // prévient l'équipe Speed (e-mail + notification) : le service vérifie que la demande est bien la vôtre
      if (st().mode === 'firebase' && TOPUP_URL) st().token().then(tk => tk && fetch(TOPUP_URL + '/topup/notify', { method: 'POST', headers: { Authorization: 'Bearer ' + tk, 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) })).catch(() => {});
    } catch (e) { console.warn(e); m().textContent = w('wErr'); btn.disabled = false; }
  }
  // ligne de paiement dans la carte d'une commande du client
  const orderLine = o => {
    if (o.paid === 'wallet') return `<div class="wpaid">${esc(w('wPaid'))}</div>`;
    if (!o.pid || !o.total || ![1, 2].includes(o.status)) return '';
    const a = cents(o.total);
    return bal() >= a ? `<button class="pri wpay" data-w="pay" data-id="${esc(o.id)}">${esc(w('wPay', money(a)))}</button>` : `<div class="note">${esc(w('wLow', money(bal())))}</div>`;
  };
  const proLine = o => o.paid === 'wallet' ? `<div class="wpaid">${esc(w('wProPaid'))}</div>` : o.pay === 'wallet' ? `<div class="note"><b>${esc(w('wProWal'))}</b></div>` : o.total ? `<div class="note"><b>${esc(w('wProCash', ctx.eur2(o.total)))}</b></div>` : '';
  const restoLine = o => o.paid === 'wallet' ? `<div class="wpaid">${esc(w('wRestoPaid'))}</div>` : '';

  // ---- chauffeur / restaurant : solde et retraits ----
  const proCard = () => `<div class="wcard"><div class="wtop"><span>💳 ${esc(w('wT'))}</span><b>${esc(money(bal()))}</b></div><p class="note">${esc(w('wProS'))}</p>
    <details class="wtopup"><summary>${esc(w('wWd'))}</summary><div class="row"><input id="wdamt" type="number" min="1" step="0.01" inputmode="decimal" placeholder="${esc(w('wWdAmt'))}"><input id="wdto" placeholder="${esc(w('wWdTo'))}" maxlength="60"></div>
    <button class="pri" data-w="wd">${esc(w('wWdGo'))}</button><p class="note" id="wdmsg" aria-live="polite"></p></details>
    ${wds.length ? `<div class="note"><b>${esc(w('wHist'))}</b><br>${wds.slice(0, 8).map(x => `${new Date(x.at).toLocaleDateString()} · ${esc(money(x.amt))} · ${esc(w('wSt')[x.status] || x.status)}`).join('<br>')}</div>` : ''}</div>`;
  async function withdraw(btn) {
    const a = cents($('#wdamt').value), to = $('#wdto').value.trim().slice(0, 60), m = { set textContent(v) { $('#wdmsg').textContent = v; } };
    if (!(a > 0) || a > bal()) { m.textContent = w('wWdBad'); return; }
    if (!to) { m.textContent = w('wWdNo'); $('#wdto').focus(); return; }
    btn.disabled = true;
    try {
      const b = await curBal(); if (a > b) throw new Error('low');
      const id = 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), now = Date.now();
      await st().batch([['wd', id, { uid, amt: a, to, name: ctx.myName(), role: ctx.view(), status: 'pending', at: now }], ['wallets', uid, { bal: b - a, op: 'wd', ref: id, at: now }]]);
      m.textContent = w('wWdSent'); $('#wdamt').value = ''; $('#wdto').value = to;
    } catch (e) { console.warn(e); m.textContent = w('wErr'); }
    finally { btn.disabled = false; }
  }

  document.addEventListener('change', e => { if (e.target.id === 'wother') { pick = cents(e.target.value); ctx.rerender(); } });
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-w]'); if (!b) return;
    if (b.dataset.w === 'panel') { flash = ''; panel = panel === b.dataset.p ? '' : b.dataset.p; ctx.rerender(); return; }
    if (b.dataset.w === 'pick') { pick = +b.dataset.v * 100; ctx.rerender(); return; }
    if (b.dataset.w === 'copy') { try { navigator.clipboard.writeText((ctx.SUP() || {}).sc || ''); b.textContent = '✓'; } catch (x) {} return; }
    if (b.dataset.w === 'buy') { buy(b); return; }
    if (b.dataset.w === 'redeem') { b.disabled = true; redeem($('#wcode').value, (txt, bad) => { const m = $('#wmsg'), i = $('#wcode'); m.textContent = txt; m.className = 'note' + (bad ? ' err' : ''); if (!bad) i.value = ''; b.disabled = false; }); }
    if (b.dataset.w === 'pay') { const o = ctx.orders().find(x => x.id === b.dataset.id); if (o) pay(o, b); }
    if (b.dataset.w === 'wd') withdraw(b);
  });
  // clé de redessin : solde, état du panneau, montant choisi, achats
  const key = p => p + bal() + panel + pick + buys.map(x => x.status).join('') + (ctx.SUP() || {}).sc + ((ctx.SUP() || {}).qr || '').length + flash;
  // paiement automatique d'une commande « payée par solde » dès qu'un chauffeur l'accepte
  const payNow = o => pay(o, { disabled: false, textContent: '' });
  return { key, refresh: () => ctx.rerender(), wds: () => wds, start, card, orderLine, proLine, restoLine, proCard, bal, split, payNow };
}
