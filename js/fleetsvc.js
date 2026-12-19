// Speed Fleet : services Taxi / Repas par chauffeur (niveau 2) et filtres Taxi · Repas · Tous (affichage seulement : aucun calcul financier ne change)
import { MOTO_VEH, motoT } from './moto.js?v=__V__';
import { svcState, MODES, modeOf, WS } from './svcperm.js?v=__V__';
const TX = {
  fr: { all: 'Tous', taxi: 'Taxi', moto: 'Moto Taxi', food: 'Repas', ctl: 'Services du chauffeur', both: 'Taxi et repas', taxiO: 'Taxi uniquement', foodO: 'Repas uniquement', admin: 'Autorisé par Speed pour votre flotte', no: 'non autorisé par Speed',
    now: 'En ce moment', off: 'aucun service actif', saved: 'Enregistré', none: 'Aucun service autorisé par Speed pour votre flotte : contactez Speed.' },
  ar: { all: 'الكل', taxi: 'تكسي', moto: 'موتو تاكسي', food: 'طعام', ctl: 'خدمات السائق', both: 'تكسي وطعام', taxiO: 'تكسي فقط', foodO: 'توصيل طعام فقط', admin: 'مسموح من Speed لأسطولك', no: 'غير مسموح من Speed',
    now: 'حالياً', off: 'ولا خدمة مفعّلة', saved: 'انحفظ', none: 'Speed ما سمحت بأي خدمة لأسطولك: تواصل مع Speed.' },
  en: { all: 'All', taxi: 'Taxi', moto: 'Moto Taxi', food: 'Meals', ctl: 'Driver services', both: 'Taxi and meals', taxiO: 'Taxi only', foodO: 'Meals only', admin: 'Allowed by Speed for your fleet', no: 'not allowed by Speed',
    now: 'Now', off: 'no service on', saved: 'Saved', none: 'Speed has not allowed any service for your fleet: contact Speed.' }
};
const I = { taxi: '🚕', moto: '🏍️', food: '🍔' };
export function fleetSvc(lang, esc) {
  const x = k => (TX[lang()] || TX.fr)[k] || TX.fr[k];
  const allowed = FP => Array.isArray(FP && FP.svc) ? FP.svc.filter(s => WS.includes(s)) : WS.slice();
  return {
    // barre de filtre (Tous / Taxi / Moto Taxi si la flotte a une moto ou une course moto / Repas)
    bar: (SF, moto) => `<div class="fsvcbar" role="group" aria-label="${esc(x('ctl'))}">${['all', 'taxi', ...(moto ? ['moto'] : []), 'food'].map(k => `<button type="button" data-fl="sf" data-v="${k}" class="${SF === k ? 'on' : ''}" aria-pressed="${SF === k}">${k === 'all' ? '' : I[k] + ' '}${esc(x(k))}</button>`).join('')}</div>`,
    // état d'un chauffeur pour la flotte
    // Moto Taxi : même autorisation que le taxi, pour un chauffeur à moto
    st: (d, fid, FP, FD) => { const s = svcState({ skills: d.skills, fleet: fid, pref: d.pref }, FP, FD); s.moto = { ok: s.taxi.ok && d.veh != null && +d.veh === MOTO_VEH }; return s; },
    // le chauffeur entre-t-il dans le filtre ? (services autorisés, même s'il les a désactivés lui-même)
    match: (st, SF) => SF === 'all' || (st[SF] && st[SF].ok),
    // choix des services d'un chauffeur (3 possibilités, limitées par Speed Admin et ses qualifications)
    ctl: (d, st, FP, FD, can) => { const A = allowed(FP), cur = FD && FD.fleet && Array.isArray(FD.svc) ? modeOf(FD.svc) : 'both';
      const opt = (k, l) => { const need = MODES[k], ok = need.every(s => A.includes(s)); return `<option value="${k}" ${cur === k ? 'selected' : ''} ${ok ? '' : 'disabled'}>${esc(x(l))}${ok ? '' : ' · ' + esc(x('no'))}</option>`; };
      const now = WS.filter(s => st[s].on).map(s => s === 'taxi' && st.moto && st.moto.ok ? I.moto + ' ' + motoT(lang(), 'ws').split(' — ')[0] : I[s] + ' ' + x(s)).join(' · ') || x('off');
      return `<label class="fsvcl"><span>${esc(x('ctl'))}</span><select data-fsv="${esc(d.id)}" ${can ? '' : 'disabled'}>${opt('both', 'both')}${opt('taxi', 'taxiO')}${opt('food', 'foodO')}</select></label><p class="note fsvcn">${esc(x('now'))} : ${esc(now)}</p>`; },
    // rappel de ce que Speed autorise pour la flotte
    adminNote: FP => { const A = allowed(FP); return A.length ? `<p class="note fsvca">✅ ${esc(x('admin'))} : ${A.map(s => I[s] + ' ' + esc(x(s))).join(' · ')}</p>` : `<p class="banner no">${esc(x('none'))}</p>`; },
    modeList: k => MODES[k] || MODES.both,
    saved: () => x('saved')
  };
}
