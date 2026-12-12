// Speed Connect — appels audio dans les applis Speed (Go, Driver, Store, Pro, Fleet, Speed Support).
// WebRTC + Cloudflare TURN en RELAIS UNIQUEMENT (iceTransportPolicy « relay ») : les adresses IP des téléphones ne sont jamais
// échangées ; aucun numéro de téléphone n'est utilisé ; rien n'est enregistré.
// Le serveur (speed-security, /c/*) autorise l'appel (commande active, participants), donne des identifiants TURN temporaires
// valables la durée restante (coupure par Cloudflare à la limite), compte la durée et refuse les nouveaux appels à 95 % du quota.
// Ici : écran d'appel entrant (sonnerie, accepter / refuser), appel sortant, micro, haut-parleur, raccrocher, compte à rebours
// (avertissement à 105 s, coupure à 120 s sur les deux téléphones), appels manqués.
// Mode démo : un petit serveur local imite /c/* (pas de TURN) pour tester les écrans et la limite de durée.
const TX = {
  ar: { busyMe: 'مكالمة أخرى ما زالت جارية', call: 'اتصال', msg: 'مراسلة', calling: 'جارٍ الاتصال…', ringing: 'يرن…', incoming: 'مكالمة واردة', accept: 'رد', decline: 'رفض', hang: 'إنهاء', mute: 'كتم', unmute: 'إلغاء الكتم', spk: 'مكبّر الصوت', left: s => `متبقي ${s} ث`, warn: 'باقي 15 ثانية على انتهاء المكالمة', ended: 'انتهت المكالمة', declined: 'المكالمة مرفوضة', missed: 'ما في رد', missedIn: n => `مكالمة فائتة${n ? ' · ' + n : ''}`, cancelled: 'تم الإلغاء', failed: 'تعذّر الاتصال', busy: 'الطرف الآخر بمكالمة', off: 'المكالمات غير متاحة حالياً. استعمل المراسلة.', quota: 'المكالمات متوقفة مؤقتاً. استعمل المراسلة.', wait: 'استنى شوي قبل ما تتصل مرة تانية.', tooMany: 'عدد كبير من المكالمات. استعمل المراسلة.', done: 'انتهى الطلب: التواصل متوقف.', mic: 'لازم تسمح بالميكروفون للاتصال.', net: 'الإنترنت ضعيف… عم نحاول نوصل الصوت', limit: n => `مدة المكالمة القصوى ${n} ثانية`, again: 'اتصل مرة تانية', close: 'إغلاق', support: 'دعم Speed', noAgent: 'ما في موظف معيّن لمحادثتك بعد. اكتب رسالة.', with: { c: 'الزبون', p: 'السائق', r: 'المطعم', s: 'دعم Speed' } },
  fr: { busyMe: 'Un autre appel est encore en cours', call: 'Appeler', msg: 'Écrire', calling: 'Appel…', ringing: 'Ça sonne…', incoming: 'Appel entrant', accept: 'Répondre', decline: 'Refuser', hang: 'Raccrocher', mute: 'Micro coupé', unmute: 'Micro', spk: 'Haut-parleur', left: s => `${s} s restantes`, warn: 'Plus que 15 secondes d’appel', ended: 'Appel terminé', declined: 'Appel refusé', missed: 'Pas de réponse', missedIn: n => `Appel manqué${n ? ' · ' + n : ''}`, cancelled: 'Appel annulé', failed: 'Connexion impossible', busy: 'Votre correspondant est déjà en ligne', off: 'Les appels sont indisponibles pour le moment. Utilisez la messagerie.', quota: 'Les appels sont suspendus pour le moment. Utilisez la messagerie.', wait: 'Patientez un peu avant de rappeler.', tooMany: 'Trop d’appels. Utilisez la messagerie.', done: 'Commande terminée : la communication est fermée.', mic: 'Autorisez le micro pour appeler.', net: 'Connexion faible… nous essayons de garder le son', limit: n => `Durée maximale : ${n} s`, again: 'Rappeler', close: 'Fermer', support: 'Speed Support', noAgent: 'Aucun agent n’est encore attribué à votre conversation. Écrivez un message.', with: { c: 'Client', p: 'Chauffeur', r: 'Restaurant', s: 'Speed Support' } },
  en: { busyMe: 'Another call is still in progress', call: 'Call', msg: 'Message', calling: 'Calling…', ringing: 'Ringing…', incoming: 'Incoming call', accept: 'Answer', decline: 'Decline', hang: 'Hang up', mute: 'Muted', unmute: 'Mic', spk: 'Speaker', left: s => `${s} s left`, warn: '15 seconds left', ended: 'Call ended', declined: 'Call declined', missed: 'No answer', missedIn: n => `Missed call${n ? ' · ' + n : ''}`, cancelled: 'Call cancelled', failed: 'Could not connect', busy: 'The other person is on a call', off: 'Calls are unavailable right now. Use messaging.', quota: 'Calls are paused for now. Use messaging.', wait: 'Please wait a little before calling again.', tooMany: 'Too many calls. Use messaging.', done: 'Order finished: communication is closed.', mic: 'Allow the microphone to call.', net: 'Weak connection… trying to keep the audio', limit: n => `Maximum call length: ${n} s`, again: 'Call again', close: 'Close', support: 'Speed Support', noAgent: 'No agent is assigned to your conversation yet. Write a message.', with: { c: 'Client', p: 'Driver', r: 'Restaurant', s: 'Speed Support' } } };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ERR = { 'Speed Connect non configuré': 'off', 'appels désactivés': 'off', quota: 'quota', 'attendez un peu': 'wait', 'trop d’appels': 'tooMany', 'trop d’appels aujourd’hui': 'tooMany', 'occupé': 'busy', 'appel en cours': 'busy', 'commande terminée': 'done', 'aucun agent': 'noAgent' };
// audio adapté aux connexions faibles : Opus mono, 20 kbit/s au plus, correction d'erreurs (FEC), silence non transmis (DTX)
export function tuneOpus(sdp) {
  const m = /a=rtpmap:(\d+) opus\/48000/i.exec(sdp); if (!m) return sdp; const pt = m[1];
  const want = 'minptime=10;useinbandfec=1;usedtx=1;stereo=0;sprop-stereo=0;maxaveragebitrate=20000;maxplaybackrate=16000';
  return new RegExp(`a=fmtp:${pt} `).test(sdp) ? sdp.replace(new RegExp(`a=fmtp:${pt} [^\\r\\n]*`), `a=fmtp:${pt} ${want}`) : sdp.replace(m[0], `${m[0]}\r\na=fmtp:${pt} ${want}`);
}

export function initConnect(ctx) {
  // ctx : { store(), uid(), lang(), api(path, body) → Promise<json>, toast(msg), nativeAlert(title, body), name(peerUid) (facultatif), demo }
  const U = k => (TX[ctx.lang()] || TX.ar)[k], st = () => ctx.store();
  let C = null, stopIn = null, seenMiss = {}, firstIn = true;
  const isOpen = () => !!C;
  // ----- serveur (en démo : imitation locale, même logique de durée) -----
  const api = (p, b) => ctx.demo ? demoApi(p, b) : ctx.api(p, b);
  async function demoApi(p, b) {
    const s = st(), me = ctx.uid(), now = Date.now(), cfg = (await s.get('config', 'connect').catch(() => null)) || {}, max = Math.min(300, Math.max(5, +cfg.max || 120));
    if (p === '/c/start') { if (cfg.on === false) return { ok: false, err: 'appels désactivés' }; const id = 'v' + now.toString(36) + Math.random().toString(36).slice(2, 6);
      const o = b.oid ? await s.get('orders', b.oid) : null; if (b.oid && (!o || ![0, 1, 2].includes(o.status))) return { ok: false, err: 'commande terminée' };
      const to = b.sup ? ((await s.get('sup', b.sup)) || {})[me === ((await s.get('sup', b.sup)) || {}).uid ? 'asg' : 'uid'] : b.with === 'c' ? o.cid : b.with === 'p' ? o.pid : o.rid;
      if (!to) return { ok: false, err: 'aucun agent' };
      await s.put('vcall', id, { from: me, to, tos: [to], oid: b.oid || '', sup: b.sup || '', kind: b.with || 's', fr: b.sup ? (me === ((await s.get('sup', b.sup)) || {}).uid ? 'c' : 's') : (o.cid === me ? 'c' : o.pid === me ? 'p' : 'r'), label: o && o.no ? 'n° ' + o.no : '', st: 'ring', at: now, max }); return { ok: true, id, max }; }
    const c = await s.get('vcall', b.id); if (!c) return { ok: false, err: 'appel introuvable' };
    if (p === '/c/answer') { if (c.st !== 'ring') return { ok: false, err: 'appel terminé' }; await s.put('vcall', b.id, { st: 'live', startAt: now }, true); return { ok: true, startAt: now, max: c.max }; }
    if (p === '/c/ice') { const left = Math.floor((c.max * 1000 - (now - c.startAt)) / 1000); return left > 2 ? { ok: true, iceServers: [], left, startAt: c.startAt, max: c.max, demo: true } : { ok: false, err: 'durée dépassée' }; }
    if (p === '/c/end') { if (['ended', 'declined', 'missed', 'cancelled', 'failed'].includes(c.st)) return { ok: true, st: c.st };
      const stt = c.st === 'live' ? 'ended' : b.why === 'decline' ? 'declined' : b.why === 'timeout' ? 'missed' : b.why === 'fail' ? 'failed' : me === c.from ? 'cancelled' : 'declined';
      const dur = c.st === 'live' ? Math.round(Math.min(c.max * 1000, now - c.startAt) / 1000) : 0; await s.put('vcall', b.id, { st: stt, endAt: now, dur, by: me }, true); return { ok: true, st: stt, dur }; }
    return { ok: false, err: 'inconnu' };
  }
  // ----- appels entrants (et manqués) -----
  function watch() {
    if (stopIn || !st() || !ctx.uid()) return;
    stopIn = st().watch('vcall', [['tos', 'array-contains', ctx.uid()]], d => {
      const now = Date.now();
      (d || []).forEach(c => {
        if (c.st === 'ring' && now - c.at < 45000 && !C) incoming(c);
        if (C && C.id === c.id && c.st !== C.st) onState(c);
        if (c.st === 'missed' && !seenMiss[c.id]) { seenMiss[c.id] = 1; if (!firstIn && now - (c.endAt || c.at) < 5 * 60e3) { ctx.toast && ctx.toast('📞 ' + U('missedIn')(c.label)); if (ctx.nativeAlert) ctx.nativeAlert(U('missedIn')(''), c.label || 'Speed'); } }
      });
      firstIn = false;
    });
  }
  let stopOut = null;
  function follow(id) { if (stopOut) stopOut(); stopOut = st().watchDoc('vcall', id, c => { if (c && C && C.id === id && c.st !== C.st) onState({ id, ...c }); }); }
  // ----- sonnerie -----
  let ring = null;
  function ringOn(inc) { ringOff(); try { ring = new Audio(inc ? 'sounds/marimba.wav' : 'sounds/court.wav'); ring.loop = true; ring.volume = inc ? 1 : .4; ring.play().catch(() => {}); } catch (e) {} if (inc) try { navigator.vibrate && navigator.vibrate([400, 200, 400, 200, 400]); } catch (e) {} }
  function ringOff() { if (ring) { try { ring.pause(); } catch (e) {} ring = null; } try { navigator.vibrate && navigator.vibrate(0); } catch (e) {} }
  // ----- appel sortant : depuis une commande (with = 'c' client, 'p' chauffeur, 'r' restaurant) ou une conversation Speed Support -----
  function unlockAudio() { const au = document.createElement('audio'); au.autoplay = true; au.setAttribute('playsinline', ''); au.id = 'cxaudio'; document.body.appendChild(au); try { au.muted = false; const p = au.play(); if (p) p.catch(() => {}); } catch (e) {} return au; }
  // le micro est demandé tout de suite, pendant l'appui (autorisation au bon moment, et erreur claire si refusé)
  async function micNow() { try { return await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } }); } catch (e) { return null; } }
  // message visible même si l'appli n'a pas de bandeau de notification (jamais de bouton qui ne fait rien)
  function say(m) { let el = document.getElementById('cxtoast'); if (!el) { el = document.createElement('div'); el.id = 'cxtoast'; el.className = 'cxtoast'; el.setAttribute('role', 'status'); document.body.appendChild(el); } el.textContent = m; el.hidden = false; clearTimeout(say.t); say.t = setTimeout(() => { el.hidden = true; }, 4500); }
  async function call({ oid, with: w, sup, name }) {
    // un appel précédent resté ouvert (fin manquée, écran fermé) ne doit jamais bloquer les suivants
    if (C && (C.over || (!C.pc && C.st !== 'ring' && Date.now() - (C.t0 || 0) > 60000) || (C.st === 'ring' && Date.now() - (C.t0 || 0) > 50000))) { try { cleanup(); } catch (e) {} C = null; draw(); }
    if (C) { draw(); say(U('busyMe') || U('busy')); return; }
    C = { t0: Date.now(), id: null, out: true, st: 'start', name: name || (U('with') || {})[w || 's'] || '', w: w || 's' }; C.au = unlockAudio(); draw();
    C.micP = micNow(); const mic0 = await C.micP; if (!C) { if (mic0) mic0.getTracks().forEach(t => t.stop()); return; } if (!mic0) { say(U('mic')); end('mic', true); return; } C.mic = mic0;
    const r = await api('/c/start', { oid, with: w, sup }).catch(e => ({ ok: false, err: String(e.message || e) }));
    if (!r || !r.ok) { const k = ERR[(r && r.err) || ''] || 'failed'; end(k, true); return; }
    C.id = r.id; C.max = r.max; C.st = 'ring'; draw(); ringOn(false); follow(r.id);
    C.tRing = setTimeout(() => { if (C && C.id === r.id && C.st === 'ring') hangup('timeout'); }, 45000);
  }
  function incoming(c) {
    C = { t0: Date.now(), id: c.id, out: false, st: 'ring', name: c.label ? (U('with') || {})[revKind(c)] + ' · ' + c.label : (U('with') || {})[revKind(c)] || '', max: c.max, from: c.from }; draw(); ringOn(true); follow(c.id);
    if (document.hidden && ctx.nativeAlert) ctx.nativeAlert(U('incoming'), C.name);
    try { if (document.hidden && 'Notification' in window && Notification.permission === 'granted') new Notification('📞 ' + U('incoming'), { body: C.name, tag: 'call' + c.id, requireInteraction: true }); } catch (e) {}
  }
  // l'appelé voit qui appelle : le rôle de l'appelant dans la commande (jamais son numéro)
  const revKind = c => c.fr || 's';
  async function accept() {
    if (!C || C.out || C.st !== 'ring') return; ringOff(); C.st = 'conn'; C.au = unlockAudio(); draw();
    C.mic = await micNow(); if (!C) return; if (!C.mic) { say(U('mic')); const id = C.id; end('mic', true); api('/c/end', { id, why: 'mic' }).catch(() => {}); return; }
    const r = await api('/c/answer', { id: C.id }).catch(() => null); if (!r || !r.ok) { end(r && r.err === 'appel terminé' ? 'missed' : 'failed'); return; }
    await media(false);
  }
  async function decline() { if (!C) return; const id = C.id; ringOff(); end('declined', true); await api('/c/end', { id, why: 'decline' }).catch(() => {}); }
  async function hangup(why) { if (!C || C.over) return; const id = C.id, k = why === 'timeout' ? 'missed' : /^fail/.test(why || '') ? 'failed' : why === 'mic' ? 'mic' : C.pc || C.st === 'live' || C.st === 'conn' ? 'ended' : 'cancelled'; if (id) await api('/c/end', { id, why: why || '' }).catch(() => {}); end(k); }
  function onState(c) {
    if (!C) return; C.st = c.st === 'live' && C.st === 'conn' ? 'conn' : c.st;
    if (c.st === 'live' && C.out && !C.pc) { ringOff(); clearTimeout(C.tRing); C.st = 'conn'; draw(); media(true); }
    else if (['ended', 'declined', 'missed', 'cancelled', 'failed'].includes(c.st)) end(c.st);
    else draw();
  }
  // ----- WebRTC (relais TURN seulement) -----
  async function media(offerer) {
    const id = C.id, ice = await api('/c/ice', { id }).catch(() => null);
    if (!C || C.id !== id) return; if (!ice || !ice.ok) { hangup('fail-ice'); return; }
    const mic = C.mic || await micNow();
    if (!mic) { say(U('mic')); hangup('mic'); return; }
    if (!C || C.id !== id) { mic.getTracks().forEach(t => t.stop()); return; }
    const pc = new RTCPeerConnection({ iceServers: ice.iceServers || [], iceTransportPolicy: ice.demo ? 'all' : 'relay', bundlePolicy: 'max-bundle', rtcpMuxPolicy: 'require' });
    C.pc = pc; C.mic = mic; C.deadline = Date.now() + ice.left * 1000; C.max = ice.max;
    mic.getAudioTracks().forEach(t => { const s = pc.addTrack(t, mic); try { const p = s.getParameters(); p.encodings = [{ ...(p.encodings && p.encodings[0]), maxBitrate: 24000, priority: 'high', networkPriority: 'high' }]; s.setParameters(p).catch(() => {}); } catch (e) {} });
    const au = C.au || unlockAudio(); C.au = au;
    pc.ontrack = e => { au.srcObject = e.streams[0] || new MediaStream([e.track]); au.play().catch(() => {}); };
    pc.onicecandidate = e => { if (e.candidate) sig('cand', JSON.stringify(e.candidate)); };
    pc.onconnectionstatechange = () => { if (!C || C.pc !== pc) return; const s = pc.connectionState;
      if (s === 'connected') { C.st = 'live'; C.weak = false; clearTimeout(C.tConn); draw(); } else if (s === 'disconnected') { C.weak = true; draw(); } else if (s === 'failed') hangup('fail-rtc'); };
    // pas de son au bout de 25 s : échec clair (et enregistré pour Speed Admin) au lieu d'un appel muet
    C.tConn = setTimeout(() => { if (C && C.pc === pc && pc.connectionState !== 'connected') hangup('fail-rtc'); }, 25000);
    // signalisation traitée DANS L'ORDRE : les candidats qui arrivent avant l'offre / la réponse sont gardés puis ajoutés
    const seen = new Set(), wait = []; let q = Promise.resolve();
    const remote = () => !!pc.remoteDescription && !!pc.remoteDescription.type;
    const handle = async m => {
      if (m.t === 'offer' && !offerer && !remote()) { await pc.setRemoteDescription({ type: 'offer', sdp: m.d }); const a = await pc.createAnswer(); a.sdp = tuneOpus(a.sdp); await pc.setLocalDescription(a); sig('answer', a.sdp); }
      else if (m.t === 'answer' && offerer && !remote()) await pc.setRemoteDescription({ type: 'answer', sdp: m.d });
      else if (m.t === 'cand') { const c = JSON.parse(m.d); if (!remote()) { wait.push(c); return; } await pc.addIceCandidate(c).catch(e => console.warn('cand', e)); }
      if (remote() && wait.length) for (const c of wait.splice(0)) await pc.addIceCandidate(c).catch(e => console.warn('cand', e));
    };
    C.stopSig = st().watch('vcall/' + id + '/sig', [], d => {
      for (const m of (d || []).sort((a, b) => a.at - b.at || (a.t === 'cand') - (b.t === 'cand'))) {
        if (seen.has(m.id) || m.by === ctx.uid()) continue; seen.add(m.id);
        q = q.then(() => C && C.pc === pc ? handle(m) : null).catch(e => console.warn('connect', e));
      }
    });
    if (offerer) { const o = await pc.createOffer({ offerToReceiveAudio: true }); o.sdp = tuneOpus(o.sdp); await pc.setLocalDescription(o); sig('offer', o.sdp); }
    tick();
  }
  function sig(t, d) { if (!C || !C.id) return; st().put('vcall/' + C.id + '/sig', 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), { by: ctx.uid(), t, d: String(d).slice(0, 20000), at: Date.now() }).catch(e => { console.warn('sig', e); if (t !== 'cand' && C && !C.over) hangup('fail-sig'); }); }
  // ----- compte à rebours : avertissement à 15 s de la fin, coupure à la limite (le serveur coupe aussi le relais) -----
  function tick() {
    clearInterval(C.tk); C.tk = setInterval(() => {
      if (!C) return; const left = Math.max(0, Math.ceil((C.deadline - Date.now()) / 1000));
      if (left <= 15 && !C.warned) { C.warned = true; try { navigator.vibrate && navigator.vibrate(300); } catch (e) {} beep(); }
      if (left <= 0) { hangup('limit'); return; }
      const el = document.getElementById('cxleft'); if (el) { el.textContent = U('left')(left); el.classList.toggle('warn', left <= 15); } const w = document.getElementById('cxwarn'); if (w) w.hidden = left > 15;
      const bar = document.getElementById('cxbar'); if (bar) bar.style.width = Math.round(left / (C.max || 120) * 100) + '%';
    }, 250);
  }
  function beep() { try { const a = new (window.AudioContext || window.webkitAudioContext)(), o = a.createOscillator(), g = a.createGain(); o.frequency.value = 660; o.connect(g); g.connect(a.destination); g.gain.value = .06; o.start(); o.stop(a.currentTime + .25); } catch (e) {} }
  function cleanup() { if (!C) return; clearInterval(C.tk); clearTimeout(C.tRing); if (C.stopSig) C.stopSig(); if (stopOut) { stopOut(); stopOut = null; } if (C.pc) try { C.pc.close(); } catch (e) {} if (C.mic) C.mic.getTracks().forEach(t => t.stop()); if (C.au) C.au.remove(); ringOff(); }
  function end(k, quick) { if (!C || C.over) return; if (C.mic && !C.pc) C.mic.getTracks().forEach(t => t.stop()); if (C.au && !C.pc) C.au.remove(); cleanup(); const name = C.name; C = { st: 'over', msg: U(k) || U('ended'), name, over: true }; draw(); setTimeout(() => { if (C && C.over) { C = null; draw(); } }, quick ? 2600 : 1800); }
  // ----- écran d'appel -----
  function draw() {
    let el = document.getElementById('cxcall');
    if (!C) { if (el) el.remove(); document.documentElement.classList.remove('cxopen'); return; }
    if (!el) { el = document.createElement('div'); el.id = 'cxcall'; el.className = 'cxcall'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); document.body.appendChild(el); document.documentElement.classList.add('cxopen'); }
    el.dir = ctx.lang() === 'ar' ? 'rtl' : 'ltr';
    const live = C.st === 'live' || C.st === 'conn', inc = !C.out && C.st === 'ring';
    const status = C.over ? C.msg : inc ? U('incoming') : C.st === 'start' || C.st === 'ring' ? (C.st === 'ring' ? U('ringing') : U('calling')) : C.st === 'conn' ? U('calling') : '';
    el.innerHTML = `<div class="cxin"><div class="cxav" aria-hidden="true">📞</div><b class="cxname">${esc(C.name || 'Speed')}</b><span class="cxst" aria-live="polite">${esc(status)}</span>
      ${live ? `<div class="cxtime"><span id="cxleft">${esc(U('left')(Math.max(0, Math.ceil(((C.deadline || Date.now()) - Date.now()) / 1000))))}</span><div class="cxbarw"><i id="cxbar"></i></div><span id="cxwarn" class="cxwarn" hidden>⏱ ${esc(U('warn'))}</span></div>` : ''}
      ${C.weak ? `<span class="cxweak">📶 ${esc(U('net'))}</span>` : ''}
      ${!live && !C.over && C.max ? `<span class="note">${esc(U('limit')(C.max))}</span>` : ''}
      <div class="cxbtns">${C.over ? `<button type="button" data-cx="close" class="cxb">${esc(U('close'))}</button>` : inc ? `<button type="button" data-cx="decline" class="cxb red">✕<span>${esc(U('decline'))}</span></button><button type="button" data-cx="accept" class="cxb green">📞<span>${esc(U('accept'))}</span></button>`
        : `${live ? `<button type="button" data-cx="mute" class="cxb ${C.muted ? 'on' : ''}" aria-pressed="${!!C.muted}">${C.muted ? '🔇' : '🎙️'}<span>${esc(C.muted ? U('mute') : U('unmute'))}</span></button><button type="button" data-cx="spk" class="cxb ${C.spk ? 'on' : ''}" aria-pressed="${!!C.spk}">🔊<span>${esc(U('spk'))}</span></button>` : ''}<button type="button" data-cx="hang" class="cxb red">⏹<span>${esc(U('hang'))}</span></button>`}</div></div>`;
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('#cxcall [data-cx]'); if (!b) return; const k = b.dataset.cx;
    if (k === 'accept') accept(); else if (k === 'decline') decline(); else if (k === 'hang') hangup('');
    else if (k === 'close') { C = null; draw(); }
    else if (k === 'mute' && C && C.mic) { C.muted = !C.muted; C.mic.getAudioTracks().forEach(t => { t.enabled = !C.muted; }); draw(); }
    else if (k === 'spk' && C && C.au) { C.spk = !C.spk; C.au.volume = C.spk ? 1 : .7; if (ctx.speaker) ctx.speaker(C.spk); draw(); }
  });
  // l'appli se ferme / la page se recharge : l'appel en cours est terminé proprement (le serveur coupe de toute façon à la limite)
  window.addEventListener('pagehide', () => { if (C && C.id && !C.over) { try { ctx.beacon && ctx.beacon('/c/end', { id: C.id, why: 'close' }); } catch (e) {} } });
  return { watch, call, isOpen, state: () => C, U, say };
}
