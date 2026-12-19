// Contrats électroniques, côté partenaire (Speed Store, Driver, Fleet) : documents, suivi du dossier, lecture et signature du contrat.
// Cet écran ne décide de rien : chaque étape est vérifiée et enregistrée par le serveur (js/ctrcore.js, règles Firestore).
import { ctrCall } from './ctrapi.js?v=__V__';
import { savePdf, css } from './ctrdoc.js?v=__V__';
import { COL, DOCS, needDocs, docPath, strokesPath, normName, SIGW, SIGH, PEND, ACKS } from './ctrcore.js?v=__V__';
import { docName } from './ctrnames.js?v=__V__';
import { requiredPhotos, compressImg } from './account.js?v=__V__';

const TX = {
  ar: { t: 'تفعيل الحساب', mine: 'عقودي', steps: ['الوثائق', 'المراجعة', 'العقد', 'التفعيل'], b_docs: 'أكمل رفع وثائقك', b_docsS: 'الوثائق مطلوبة لتفعيل حسابك', b_more: 'مطلوب استكمال الوثائق', b_moreS: 'اضغط لمعرفة المطلوب', b_review: 'وثائقك قيد المراجعة', b_reviewS: 'سنخبرك فور انتهاء المراجعة', b_docsok: 'تمت الموافقة على وثائقك', b_docsokS: 'سيصلك العقد قريباً لتوقيعه', b_sent: 'عقدك جاهز للتوقيع', b_sentS: 'اقرأ العقد ووقّعه ليُفعَّل حسابك', b_new: 'عقد جديد بانتظار توقيعك', b_newS: 'حسابك يبقى فعّالاً', b_rej: 'لم تتم الموافقة على طلبك', b_rejS: 'اضغط لمعرفة السبب',
    b_redo: 'مطلوب تحديث وثيقة', b_redoS: 'حسابك يبقى فعّالاً', b_ended: 'انتهى عقدك مع Speed', b_endedS: 'حسابك متوقف. يلزم توقيع عقد جديد لتفعيله', ends: 'ينتهي في', endOn: d => `سينتهي هذا العقد في ${d}.`, endT: 'طلب إنهاء العقد', endI: 'ستراجع الإدارة طلبك وتحدد تاريخ الإنهاء. يبقى حسابك فعّالاً حتى ذلك التاريخ.', endGo: 'إرسال الطلب', endSent: 'أُرسل طلب إنهاء العقد إلى الإدارة.', mail: 'تصلك أيضاً نسخة PDF على بريدك الإلكتروني إن كان مسجّلاً. ',
    docsI: 'صوّر كل وثيقة كاملة وواضحة. لا يراها إلا فريق Speed المختص.', shoot: 'تصوير', pick: 'اختيار صورة', again: 'تغيير', sent: 'أُرسلت', accepted: 'مقبولة', missing: 'مطلوبة', submit: 'إرسال الوثائق للمراجعة', note: 'ملاحظة الإدارة', close: 'إغلاق', pdf: 'تحميل PDF', no: 'رقم العقد', ver: 'الإصدار', comm: 'العمولة', until: 'صالح للتوقيع حتى', expd: 'انتهت مهلة توقيع هذا العقد. تواصل مع Speed لإرسال عقد جديد.', declT: 'رفضت العقد السابق. ستتواصل معك الإدارة أو ترسل عقداً جديداً.',
    a_read: 'قرأت العقد كاملاً.', a_terms: 'أوافق على جميع شروط العقد.', a_comm: c => `أوافق على عمولة Speed البالغة ${c} %.`, a_esign: 'أوافق على التوقيع الإلكتروني وأؤكد أن البيانات صحيحة وأنني صاحب هذا الحساب.', name: 'الاسم الكامل للموقّع', nameH: n => `اكتبه كما هو مسجّل: ${n}`, sig: 'التوقيع', sigH: 'وقّع بإصبعك داخل الإطار', clear: 'مسح التوقيع', sign: 'أوقّع العقد', decl: 'لا أوافق على العقد', declW: 'السبب', declGo: 'إرسال الرفض', done: 'تم توقيع العقد وتفعيل حسابك 🎉', doneS: 'نسختك الموقّعة محفوظة هنا ويمكنك تحميلها في أي وقت.', doneA: 'تم توقيع العقد الجديد ✅', signedAt: 'وُقّع في', wait: 'لحظة…', st: { signed: 'موقّع', sent: 'بانتظار التوقيع', viewed: 'بانتظار التوقيع', declined: 'مرفوض', cancelled: 'ملغى' },
    e: { net: 'لا يوجد اتصال، حاول مرة أخرى.', docs_missing: 'توجد وثائق ناقصة.', docs_same: 'أعد تصوير الوثائق المرفوضة أولاً.', acks_missing: 'ضع إشارة على جميع الموافقات.', name_mismatch: 'الاسم لا يطابق الاسم المسجّل في ملفك.', sig_empty: 'ارسم توقيعك داخل الإطار.', expired: 'انتهت مهلة توقيع هذا العقد.', changed: 'تغيّر العقد. أعد فتحه.', bad_state: 'تغيّرت حالة ملفك. أعد فتح هذه الصفحة.', note_required: 'اكتب السبب.', off: 'الخدمة غير متاحة حالياً.', img: 'الصورة غير صالحة، جرّب صورة أخرى.', x: 'تعذّر إتمام العملية، حاول مرة أخرى.' } },
  en: { t: 'Account activation', mine: 'My contracts', steps: ['Documents', 'Review', 'Contract', 'Activation'], b_docs: 'Finish sending your documents', b_docsS: 'They are needed to activate your account', b_more: 'More documents needed', b_moreS: 'Tap to see what is missing', b_review: 'Your documents are being checked', b_reviewS: 'We will let you know as soon as it is done', b_docsok: 'Your documents are approved', b_docsokS: 'Your contract will follow shortly', b_sent: 'Your contract is ready to sign', b_sentS: 'Read and sign it to activate your account', b_new: 'A new contract is waiting for you', b_newS: 'Your account stays active', b_rej: 'Your request was not approved', b_rejS: 'Tap to see why',
    b_redo: 'A document needs updating', b_redoS: 'Your account stays active', b_ended: 'Your Speed contract has ended', b_endedS: 'Your account is stopped. A new signed contract is needed to reactivate it', ends: 'Ends on', endOn: d => `This contract will end on ${d}.`, endT: 'Ask to end the contract', endI: 'Speed will review your request and set the end date. Your account stays active until then.', endGo: 'Send request', endSent: 'Your request to end the contract has been sent.', mail: 'A PDF copy is also sent to your e-mail, if you registered one. ',
    docsI: 'Photograph each document whole and sharp. Only the Speed team in charge can see them.', shoot: 'Take photo', pick: 'Choose photo', again: 'Change', sent: 'Sent', accepted: 'Accepted', missing: 'Required', submit: 'Send documents for review', note: 'Note from Speed', close: 'Close', pdf: 'Download PDF', no: 'Contract no.', ver: 'Version', comm: 'Commission', until: 'Sign before', expd: 'The time to sign this contract is over. Ask Speed for a new one.', declT: 'You declined the previous contract. Speed will contact you or send a new one.',
    a_read: 'I have read the whole contract.', a_terms: 'I accept all the terms of the contract.', a_comm: c => `I accept the Speed commission of ${c} %.`, a_esign: 'I agree to sign electronically, confirm the details are correct and that this account is mine.', name: 'Full name of the signatory', nameH: n => `Type it as registered: ${n}`, sig: 'Signature', sigH: 'Sign with your finger inside the frame', clear: 'Clear signature', sign: 'Sign the contract', decl: 'I do not accept this contract', declW: 'Reason', declGo: 'Send refusal', done: 'Contract signed, your account is active 🎉', doneS: 'Your signed copy is kept here: download it at any time.', doneA: 'New contract signed ✅', signedAt: 'Signed on', wait: 'One moment…', st: { signed: 'Signed', sent: 'Waiting for signature', viewed: 'Waiting for signature', declined: 'Declined', cancelled: 'Cancelled' },
    e: { net: 'No connection, try again.', docs_missing: 'Some documents are missing.', docs_same: 'Take the refused documents again first.', acks_missing: 'Tick all the boxes.', name_mismatch: 'The name differs from the one on your file.', sig_empty: 'Draw your signature inside the frame.', expired: 'The time to sign this contract is over.', changed: 'The contract changed. Open it again.', bad_state: 'Your file changed. Open this page again.', note_required: 'Write the reason.', off: 'Service unavailable for now.', img: 'Unreadable photo, try another.', x: 'This did not go through, try again.' } },
  fr: { t: 'Activation du compte', mine: 'Mes contrats', steps: ['Documents', 'Vérification', 'Contrat', 'Activation'], b_docs: 'Terminez l’envoi de vos documents', b_docsS: 'Ils sont nécessaires pour activer votre compte', b_more: 'Documents à compléter', b_moreS: 'Touchez pour voir ce qui manque', b_review: 'Vos documents sont en vérification', b_reviewS: 'Nous vous prévenons dès que c’est fait', b_docsok: 'Vos documents sont acceptés', b_docsokS: 'Votre contrat arrive bientôt', b_sent: 'Votre contrat est prêt à signer', b_sentS: 'Lisez-le et signez-le pour activer votre compte', b_new: 'Un nouveau contrat attend votre signature', b_newS: 'Votre compte reste actif', b_rej: 'Votre demande n’a pas été acceptée', b_rejS: 'Touchez pour voir le motif',
    b_redo: 'Un document est à renouveler', b_redoS: 'Votre compte reste actif', b_ended: 'Votre contrat Speed est terminé', b_endedS: 'Votre compte est arrêté. Il faut signer un nouveau contrat pour le réactiver', ends: 'Se termine le', endOn: d => `Ce contrat prendra fin le ${d}.`, endT: 'Demander la fin du contrat', endI: 'Speed examinera votre demande et fixera la date de fin. Votre compte reste actif d’ici là.', endGo: 'Envoyer la demande', endSent: 'Votre demande de fin de contrat est envoyée.', mail: 'Une copie PDF est aussi envoyée à votre e-mail, s’il est enregistré. ',
    docsI: 'Photographiez chaque document en entier et net. Seule l’équipe Speed concernée peut les voir.', shoot: 'Photographier', pick: 'Choisir une photo', again: 'Changer', sent: 'Envoyé', accepted: 'Accepté', missing: 'Obligatoire', submit: 'Envoyer les documents', note: 'Remarque de Speed', close: 'Fermer', pdf: 'Télécharger le PDF', no: 'Contrat n°', ver: 'Version', comm: 'Commission', until: 'À signer avant le', expd: 'Le délai pour signer ce contrat est dépassé. Demandez-en un nouveau à Speed.', declT: 'Vous avez refusé le contrat précédent. Speed vous contactera ou vous en enverra un nouveau.',
    a_read: 'J’ai lu le contrat en entier.', a_terms: 'J’accepte toutes les conditions du contrat.', a_comm: c => `J’accepte la commission Speed de ${c} %.`, a_esign: 'J’accepte de signer électroniquement ; je confirme que les informations sont exactes et que ce compte est le mien.', name: 'Nom complet du signataire', nameH: n => `Tel qu’il est enregistré : ${n}`, sig: 'Signature', sigH: 'Signez avec le doigt dans le cadre', clear: 'Effacer la signature', sign: 'Signer le contrat', decl: 'Je n’accepte pas ce contrat', declW: 'Motif', declGo: 'Envoyer le refus', done: 'Contrat signé, votre compte est activé 🎉', doneS: 'Votre exemplaire signé est gardé ici : téléchargez-le quand vous voulez.', doneA: 'Nouveau contrat signé ✅', signedAt: 'Signé le', wait: 'Un instant…', st: { signed: 'Signé', sent: 'À signer', viewed: 'À signer', declined: 'Refusé', cancelled: 'Annulé' },
    e: { net: 'Pas de connexion, réessayez.', docs_missing: 'Il manque des documents.', docs_same: 'Reprenez d’abord les documents refusés.', acks_missing: 'Cochez toutes les cases.', name_mismatch: 'Le nom ne correspond pas à celui de votre dossier.', sig_empty: 'Dessinez votre signature dans le cadre.', expired: 'Le délai pour signer ce contrat est dépassé.', changed: 'Le contrat a changé. Rouvrez-le.', bad_state: 'Votre dossier a changé. Rouvrez cette page.', note_required: 'Écrivez le motif.', off: 'Service indisponible pour le moment.', img: 'Photo illisible, essayez-en une autre.', x: 'L’opération n’a pas abouti, réessayez.' } } };

export function initContracts(ctx) {
  const esc = ctx.esc, L = () => TX[ctx.lang()] || TX.ar, st = () => ctx.store(), T = (k, ...a) => { const v = L()[k]; return typeof v === 'function' ? v(...a) : v; }, EM = c => L().e[c] || L().e.x;
  const LOC = () => ({ fr: 'fr-FR', ar: 'ar-SY-u-nu-latn', en: 'en-GB' }[ctx.lang()]), dt = ts => new Date(ts).toLocaleDateString(LOC(), { day: 'numeric', month: 'long', year: 'numeric' });
  let uid = null, kind = null, D, O, C = null, SIGS = {}, stops = [], up = {}, open = false, tried = false, shown = '', cur = null, strokes = [], done = '', busy = false, hidden = '', msg = '';
  css();
  // ---------- données : sa fiche, son dossier ; le contrat n'est lu que s'il y en a un ----------
  function sync() {
    const u = st() && st().uid, k = ctx.kind(); if (!u || !k) { bar(); return; } if (u === uid && k === kind) { bar(); return; }
    stops.forEach(f => f()); uid = u; kind = k; D = O = undefined; C = null; tried = false;
    stops = [st().watchDoc(COL[k], u, d => { D = d; tick(); }, () => {}), st().watchDoc('onb', u, d => { const was = O; O = d; if (d && (!was || was.cid !== d.cid || was.cur !== d.cur)) loadC(); tick(); }, () => {})];
  }
  const concerned = () => !!D && !(kind === 'pro' && D.kind === 'spro' && !(D.skills || []).some(s => s === 'taxi' || s === 'food'));
  async function loadC() { try { C = (await st().query('contracts', [['uid', '==', uid]], 50)).sort((a, b) => b.sentAt - a.sentAt); } catch (e) { console.warn('contrats', e); C = C || []; } ctx.changed(); tick(); }
  const pendC = () => (C || []).find(c => O && c.id === O.cid && PEND.includes(c.st)) || null, isPend = () => (D && (D.status || 'pending')) === 'pending';
  function stage() {
    if (!concerned() || O === undefined) return ''; const s = D.status || 'pending';
    if (s === 'approved') return pendC() ? 'new' : O && O.rst === 'open' ? 'redo' : ''; if (s === 'suspended') return O && O.re ? (O.st === 'sent' && pendC() ? 'sent' : 'ended') : ''; if (s === 'rejected') return O && O.st === 'rejected' ? 'rej' : ''; if (s !== 'pending') return '';
    if (!O) return 'docs'; return { more: 'more', review: 'review', docsok: 'docsok', sent: pendC() ? 'sent' : 'docsok' }[O.st] || '';
  }
  async function tick() {
    const s = stage();
    // chauffeur : ses photos ont été prises à l'inscription, le dossier part tout seul
    if (s === 'docs' && kind === 'pro' && !tried) { tried = true; const r = await ctrCall(st(), 'submit'); if (r.ok) return; }
    if (s === 'docs' && kind === 'pro' && !tried) return;
    // ouverture automatique une fois : documents à envoyer ou contrat à signer
    const k = s + ((O && O.cid) || ''); if (['docs', 'more', 'sent', 'redo'].includes(s) && shown !== k && ctx.visible() && !open) { shown = k; await openOv(); } else if (open && !busy && !done) draw();
    bar();
  }
  function bar() {
    let b = document.getElementById('ctrbar'); const s = uid && ctx.visible() && !open ? stage() : '';
    if (!s || hidden === s + ((O && O.cid) || '')) { if (b) b.hidden = true; return; }
    if (!b) { b = document.createElement('div'); b.id = 'ctrbar'; b.className = 'ctrbar'; document.body.appendChild(b); }
    const h = `<button type="button" data-ctr="open"><b>${esc(T('b_' + s))}</b><small>${esc(T('b_' + s + 'S'))}</small></button>${['review', 'docsok', 'new', 'redo', 'ended'].includes(s) ? `<button type="button" class="ctrx" data-ctr="hide" aria-label="${esc(T('close'))}">×</button>` : ''}`;
    b.hidden = false; b.dir = ctx.lang() === 'ar' ? 'rtl' : 'ltr'; if (b.dataset.h !== h) { b.innerHTML = h; b.dataset.h = h; }
  }
  // ---------- documents ----------
  const redoOn = () => stage() === 'redo', bad0 = k => redoOn() || ((O && O.docs && O.docs[k]) || {}).s === 'no';
  const list = () => redoOn() ? O.redo : [...new Set([...needDocs(kind, D, ctx.conf().need, requiredPhotos), ...Object.keys((O && O.docs) || {}).filter(k => O.docs[k].s === 'no')])];
  async function have() { for (const k of list()) if (up[k] === undefined) { const d = await st().get(...(p => [p.slice(0, p.lastIndexOf('/')), p.slice(p.lastIndexOf('/') + 1)])(docPath(kind, uid, k))).catch(() => null); up[k] = d ? d.img : ''; } }
  const okImg = i => /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(i || '');
  const fresh = {};
  function docsHtml() {
    const L2 = list(), rows = L2.map(k => { const d = (O && O.docs && O.docs[k]) || {}, bad = bad0(k) && !fresh[k], has = okImg(up[k]) && !bad;
      return `<div class="ctrdoc" data-doc="${k}">${okImg(up[k]) ? `<img alt="" src="${esc(up[k])}">` : ''}<div><b>${esc(docName(ctx.lang(), kind, k))}</b><div class="${bad ? 'ctrno' : has ? 'ctrok' : 'note'}">${esc(bad ? (d.n || T('missing')) : d.s === 'ok' && !fresh[k] && !redoOn() ? T('accepted') : has ? T('sent') : T('missing'))}</div></div>
        ${d.s === 'ok' && !redoOn() ? '' : kind === 'pro' ? `<button type="button" class="${has ? '' : 'pri'}" data-ctr="shoot" data-k="${k}">${esc(has ? T('again') : T('shoot'))}</button>` : `<label class="btn ${has ? '' : 'gold'}"><input type="file" accept="image/*" data-ctrf="${k}" hidden><span>${esc(has ? T('again') : T('pick'))}</span></label>`}</div>`; }).join('');
    const nt = redoOn() ? O.rnote : O && O.note; return `${nt ? `<div class="banner no"><b>${esc(T('note'))}</b><br>${esc(nt)}</div>` : ''}<p class="note">${esc(T('docsI'))}</p>${rows}<p class="err" role="alert">${esc(msg)}</p><button class="pri" data-ctr="submit">${esc(T('submit'))}</button>`;
  }
  async function saveDoc(k, img) { if (!okImg(img)) { msg = EM('img'); draw(); return; } busy = true; msg = ''; try { const p = docPath(kind, uid, k), i = p.lastIndexOf('/'); await st().put(p.slice(0, i), p.slice(i + 1), { img, at: Date.now() }); up[k] = img; fresh[k] = true; } catch (e) { console.warn(e); msg = EM('x'); } busy = false; draw(); }
  // ---------- contrat ----------
  const meta = c => `<p class="note">${esc(T('no'))} <span dir="ltr">${esc(c.no)}</span> · ${esc(T('ver'))} ${esc(c.rev)} · ${esc(T('comm'))} ${esc(c.comm)} %</p>`;
  function signHtml(c) {
    const old = Date.now() > c.exp;
    return `${meta(c)}<div class="ctrtx" dir="rtl" tabindex="0"><b>${esc(c.title)}</b>\n\n${esc(c.body)}</div><div class="ctrbtns"><button type="button" data-ctr="pdf" data-id="${esc(c.id)}">${esc(T('pdf'))}</button></div>`
      + (old ? `<div class="banner no">${esc(T('expd'))}</div>` : `<p class="note">${esc(T('until'))} ${esc(dt(c.exp))}</p>
      <div class="card">${ACKS.map(k => `<label class="chk"><input type="checkbox" data-ack="${k}"><span>${esc(T('a_' + k, c.comm))}</span></label>`).join('')}</div>
      <label><span>${esc(T('name'))}</span><input id="ctrname" maxlength="120" autocomplete="name"><span class="note">${esc(T('nameH', c.party.rep))}</span></label>
      <div><b>${esc(T('sig'))}</b><p class="note">${esc(T('sigH'))}</p><canvas class="ctrpad" id="ctrpad" width="${SIGW * 2}" height="${SIGH * 2}" aria-label="${esc(T('sig'))}"></canvas><button type="button" class="linkb" data-ctr="clear">${esc(T('clear'))}</button></div>
      <p class="err" id="ctrerr" role="alert"></p><button class="pri" data-ctr="sign">${esc(T('sign'))}</button>
      <details><summary>${esc(T('decl'))}</summary><label><span>${esc(T('declW'))}</span><textarea id="ctrwhy" rows="3" maxlength="400"></textarea></label><button type="button" data-ctr="decline">${esc(T('declGo'))}</button></details>`);
  }
  const histHtml = () => { const H = (C || []).filter(c => c.st === 'signed'); return H.length ? `<div class="card"><b>${esc(T('mine'))}</b>${H.map(c => `<div class="ctrdoc"><div><b dir="ltr">${esc(c.no)}</b><div class="note">${esc(c.title)} · ${esc(T('ver'))} ${esc(c.rev)}<br>${esc(T('signedAt'))} ${esc(dt(c.signedAt))}${c.endsAt ? ` · ${esc(T('ends'))} ${esc(dt(c.endsAt))}` : ''}</div></div><button type="button" data-ctr="pdf" data-id="${esc(c.id)}">PDF</button></div>`).join('')}</div>${endHtml()}` : ''; };
  // fin de contrat : date annoncée, demande envoyée, ou demande possible
  const endHtml = () => !O || O.st !== 'active' || !O.cur ? '' : O.tEnd ? `<div class="banner no">${esc(T('endOn', dt(O.tEnd)))}${O.tWhy ? '<br>' + esc(O.tWhy) : ''}</div>` : O.endReq ? `<div class="banner">${esc(T('endSent'))}</div>`
    : `<details><summary>${esc(T('endT'))}</summary><p class="note">${esc(T('endI'))}</p><label><span>${esc(T('declW'))}</span><textarea id="ctrwhy" rows="3" maxlength="400"></textarea></label><p class="err" id="ctrerr" role="alert"></p><button type="button" data-ctr="endreq">${esc(T('endGo'))}</button></details>`;
  function draw() {
    let o = document.getElementById('ctrov'); if (!open) { if (o) o.remove(); document.body.classList.remove('ctropen'); bar(); return; }
    const s = stage(), c = pendC(), key = [s, c && c.id, ctx.lang(), done, O && O.upd].join('|');
    if (!o) { o = document.createElement('div'); o.id = 'ctrov'; o.className = 'ctrov'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); document.body.appendChild(o); }
    // pendant la lecture et la signature, l'écran n'est jamais redessiné (rien de saisi n'est perdu)
    if ((s === 'sent' || s === 'new') && !done && o.dataset.k === key) return;
    { const a = document.activeElement; if (a && o.dataset.k === key && o.contains(a) && a.matches('textarea,input:not([type=checkbox]):not([type=file])')) return; } // motif en cours de saisie : même état, rien à redessiner
    const n = done || s === '' ? 4 : { docs: 0, more: 0, review: 1, docsok: 2, sent: 2, new: 4, rej: 1, redo: 4, ended: 4 }[s];
    const body = done ? `<div class="pend"><div class="pendico">✅</div><h2>${esc(T(done === 'on' ? 'done' : 'doneA'))}</h2><p class="note">${esc(T('mail') + T('doneS'))}</p></div>${histHtml()}` : s === 'docs' || s === 'more' || s === 'redo' ? docsHtml() : c ? signHtml(c)
      : s === 'rej' ? `<div class="banner no"><b>${esc(T('b_rej'))}</b><br>${esc(O.note || '')}</div>` : s ? `<div class="pend"><div class="pendico">⏳</div><h2>${esc(T('b_' + s))}</h2><p class="note">${esc(O && O.dec && s === 'docsok' ? T('declT') : T('b_' + s + 'S'))}</p>${s === 'ended' && O.tWhy ? `<p>${esc(O.tWhy)}</p>` : ''}</div>${histHtml()}` : histHtml();
    o.dir = ctx.lang() === 'ar' ? 'rtl' : 'ltr'; o.dataset.k = key;
    o.innerHTML = `<div class="ctrin"><div class="ctrhd"><h2>${esc(T(s === '' && !done ? 'mine' : c || s === 'redo' || s === 'ended' ? 'b_' + s : 't'))}</h2><button type="button" data-ctr="close">${esc(T('close'))}</button></div>${isPend() || done === 'on' ? `<ol class="ctrst">${L().steps.map((x, i) => `<li class="${i < n ? 'ok' : i === n ? 'cur' : ''}">${esc(x)}</li>`).join('')}</ol>` : ''}${body}</div>`;
    if (o.querySelector('#ctrpad')) pad(o.querySelector('#ctrpad')); if (c && !done) { if (cur !== c.id) { cur = c.id; ctrCall(st(), 'view', { cid: c.id }); } }
    bar();
  }
  // signature : traits en coordonnées 600 × 200, vérifiés par le serveur
  function pad(cv) {
    strokes = []; const g = cv.getContext('2d'); g.scale(2, 2); g.lineWidth = 3; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#0b1f4b'; let on = null;
    const pt = e => { const r = cv.getBoundingClientRect(); return [Math.max(0, Math.min(SIGW, Math.round((e.clientX - r.left) * SIGW / r.width))), Math.max(0, Math.min(SIGH, Math.round((e.clientY - r.top) * SIGH / r.height)))]; };
    cv.addEventListener('pointerdown', e => { e.preventDefault(); if (strokes.length >= 60) return; on = [pt(e)]; strokes.push(on); try { cv.setPointerCapture(e.pointerId); } catch (x) {} });
    cv.addEventListener('pointermove', e => { if (!on) return; const p = pt(e), q = on[on.length - 1]; if (p[0] === q[0] && p[1] === q[1] || strokes.reduce((a, s) => a + s.length, 0) >= 3900) return; on.push(p); g.beginPath(); g.moveTo(...q); g.lineTo(...p); g.stroke(); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(k => cv.addEventListener(k, () => { on = null; }));
  }
  async function openOv(h) { open = true; done = ''; msg = ''; await css(); if (['docs', 'more', 'redo'].includes(stage())) { if (redoOn()) O.redo.forEach(k => { if (!fresh[k]) delete up[k]; }); await have(); } if (C === null || h) await loadC(); document.body.classList.add('ctropen'); draw(); const o = document.getElementById('ctrov'); if (o) o.scrollTop = 0; }
  async function pdf(id, b) { const c = (C || []).find(x => x.id === id); if (!c) return; const t0 = b.textContent; b.disabled = true; b.textContent = T('wait');
    try { if (c.st === 'signed' && !SIGS[id]) SIGS[id] = await st().get('ctrsig', id); await savePdf(c, c.st === 'signed' ? SIGS[id] : null, ctx.native()); } catch (e) { console.warn(e); alert(EM('x')); } b.disabled = false; b.textContent = t0; }
  document.addEventListener('change', async e => { const f = e.target.closest('#ctrov [data-ctrf]'); if (!f || !f.files[0]) return; try { await saveDoc(f.dataset.ctrf, await compressImg(f.files[0])); } catch (x) { msg = EM('img'); draw(); } });
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-ctr]'); if (!b || b.disabled) return; const a = b.dataset.ctr, err = m => { const x = document.getElementById('ctrerr'); if (x) { x.textContent = m; x.scrollIntoView({ block: 'center' }); } };
    if (a === 'open') return openOv(); if (a === 'close') { open = false; done = ''; return draw(); } if (a === 'hide') { hidden = stage() + ((O && O.cid) || ''); return bar(); }
    if (a === 'pdf') return pdf(b.dataset.id, b);
    if (a === 'shoot') { const k = b.dataset.k, i = await ctx.photo(k, docName(ctx.lang(), kind, k)); if (i) await saveDoc(k, i); return; }
    if (a === 'clear') { const cv = document.getElementById('ctrpad'); strokes = []; const n = cv.cloneNode(); cv.replaceWith(n); pad(n); return; }
    if (a === 'submit') { b.disabled = true; b.textContent = T('wait'); const r = await ctrCall(st(), redoOn() ? 'redosend' : 'submit'); if (r.ok) { Object.keys(fresh).forEach(k => delete fresh[k]); msg = ''; } else msg = EM(r.err) + (r.miss ? ' ' + r.miss.map(k => docName(ctx.lang(), kind, k)).join(' · ') : ''); draw(); return; }
    if (a === 'endreq') { const why = document.getElementById('ctrwhy').value.trim(); if (why.length < 3) return err(EM('note_required')); b.disabled = true; const r = await ctrCall(st(), 'endreq', { why }); if (!r.ok) { b.disabled = false; err(EM(r.err)); } return; }
    const c = pendC(); if (!c) return;
    if (a === 'sign') {
      const acks = Object.fromEntries([...document.querySelectorAll('#ctrov [data-ack]')].map(x => [x.dataset.ack, x.checked])), name = document.getElementById('ctrname').value.trim();
      if (!ACKS.every(k => acks[k])) return err(EM('acks_missing')); if (normName(name) !== normName(c.party.rep)) return err(EM('name_mismatch')); if (!strokesPath(strokes)) return err(EM('sig_empty'));
      err(''); b.disabled = true; b.textContent = T('wait'); busy = true; const r = await ctrCall(st(), 'sign', { cid: c.id, hash: c.hash, name, strokes, acks }); busy = false;
      if (!r.ok) { b.disabled = false; b.textContent = T('sign'); return err(EM(r.err)); }
      ctrCall(st(), 'copy', { cid: c.id });   // copie PDF par e-mail : demande à part ; si elle échoue, le serveur réessaie tout seul
      done = c.activate ? 'on' : 'new'; await loadC(); draw(); const o = document.getElementById('ctrov'); if (o) o.scrollTop = 0; ctx.rerender(); return;
    }
    if (a === 'decline') { const why = document.getElementById('ctrwhy').value.trim(); if (why.length < 3) return err(EM('note_required')); b.disabled = true; const r = await ctrCall(st(), 'decline', { cid: c.id, why }); if (!r.ok) { b.disabled = false; return err(EM(r.err)); } await loadC(); draw(); }
  });
  return { sync, has: () => (C || []).some(c => c.st === 'signed'), label: () => T('mine'), DOCS };
}
