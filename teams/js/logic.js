// Règles métier pures de Speed Teams (aucun accès réseau ni écran) : testées par teams/tests/logic.test.mjs
export const KINDS = ['resto', 'shop', 'driver', 'taxi', 'moto', 'fleet', 'other'];
export const TYPES = ['visit', 'contact', 'call', 'meeting', 'nego', 'contract', 'problem', 'result'];
export const STATUS = ['new', 'contacted', 'meeting', 'visited', 'nego', 'interested', 'docs', 'sign', 'signed', 'activation', 'active', 'refused', 'recontact'];
export const EXPCAT = ['transport', 'fuel', 'ads', 'print', 'supplies', 'other'];
export const FCAT = ['contract', 'offer', 'id', 'licence', 'invoice', 'photo', 'report', 'form', 'price', 'procedure', 'adv', 'other'];
export const BASE = ['crm', 'docs', 'exp', 'chat'], MANAGE = ['crm_all', 'link', 'docs_all', 'docs_conf', 'library', 'reports', 'expenses', 'tasks', 'stats', 'team', 'announce', 'audit', 'settings'];
export const PERMS = [...BASE, ...MANAGE];
export const preset = role => role === 'director' ? PERMS.filter(p => p !== 'audit' && p !== 'settings') : [...BASE];
export const METRICS = ['contract', 'new', 'visit', 'call', 'meeting', 'nego', 'contact'];

// ---------- dates : toujours l'heure de Syrie (UTC+3 toute l'année) ----------
const TZ = 3 * 3600000, p2 = n => String(n).padStart(2, '0');
export const dayOf = ts => new Date(ts + TZ).toISOString().slice(0, 10);
export const dayStart = d => Date.parse(d + 'T00:00:00Z') - TZ;
export const addDays = (d, n) => dayOf(dayStart(d) + n * 86400000 + 3600000);
export const hm = ts => { const x = new Date(ts + TZ); return p2(x.getUTCHours()) + ':' + p2(x.getUTCMinutes()); };
export const hourOf = ts => new Date(ts + TZ).getUTCHours();
export const toInput = ts => new Date(ts + TZ).toISOString().slice(0, 16);
export const fromInput = s => s ? Date.parse(s + ':00Z') - TZ : 0;
export const weekStart = d => addDays(d, -((new Date(d + 'T12:00:00Z').getUTCDay() + 1) % 7)); // semaine syrienne : du samedi au vendredi
export const monthStart = d => d.slice(0, 8) + '01';
export const monthEnd = d => { const [y, m] = d.split('-').map(Number); return new Date(Date.UTC(y, m, 0, 12)).toISOString().slice(0, 10); };
export const addMonths = (d, n) => { const [y, m] = d.split('-').map(Number); return new Date(Date.UTC(y, m - 1 + n, 1, 12)).toISOString().slice(0, 10); };
export const daysBetween = (a, b) => { const L = []; for (let d = a; d <= b && L.length < 400; d = addDays(d, 1)) L.push(d); return L; };
export const period = (kind, d) => kind === 'd' ? [d, d] : kind === 'w' ? [weekStart(d), addDays(weekStart(d), 6)] : [monthStart(d), monthEnd(d)];
export const perKey = (kind, d) => kind === 'm' ? d.slice(0, 7) : kind === 'w' ? weekStart(d) : d;

// ---------- identifiants : les plus récents en premier (tri par identifiant, aucun index composite Firestore à créer) ----------
const MAX = 9999999999999;
export const rev = ts => String(MAX - ts).padStart(13, '0');
export const rnd = (n = 8) => { const a = crypto.getRandomValues(new Uint8Array(n)); return [...a].map(x => 'abcdefghijkmnpqrstuvwxyz23456789'[x % 32]).join(''); };
export const rid = (ts = Date.now()) => rev(ts) + '_' + rnd();
export const idRange = (from, to) => [rev(dayStart(addDays(to, 1)) - 1), rev(dayStart(from)) + '~'];

// ---------- textes ----------
const AD = { '٠': 0, '١': 1, '٢': 2, '٣': 3, '٤': 4, '٥': 5, '٦': 6, '٧': 7, '٨': 8, '٩': 9 };
export const digits = s => String(s || '').replace(/[٠-٩]/g, c => AD[c]);
/** Même numéro quelle que soit l'écriture : 0933…, +963 933…, 00963…, chiffres arabes */
export const phoneNorm = s => { let x = digits(s).replace(/[^\d+]/g, ''); if (!x) return ''; x = x.replace(/^\+/, '00'); if (x.startsWith('00963')) x = '0' + x.slice(5).replace(/^0+/, ''); else if (/^963\d{8,9}$/.test(x)) x = '0' + x.slice(3); else if (/^9\d{8}$/.test(x)) x = '0' + x; return x.replace(/\D/g, '').slice(0, 20); };
/** Texte simplifié pour chercher et comparer : sans voyelles, alef et ta marbouta unifiés, sans accents */
export const norm = s => digits(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\u064b-\u0655\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const STOP = new Set(['مطعم', 'محل', 'شركه', 'restaurant', 'resto', 'magasin', 'shop', 'store', 'the', 'le', 'la', 'al', 'ال']);
export const nameKey = (kind, name) => { const w = norm(name).split(' ').filter(x => x && !STOP.has(x)).map(x => x.replace(/^ال(?=.{3})/, '')); return w.length ? (['driver', 'taxi', 'moto'].includes(kind) ? 'd' : 'c') + '-' + w.join('-').slice(0, 80) : ''; };
/** Mots de recherche (avec débuts de mots) rangés dans le document : 1 seule requête Firestore par recherche */
export const words = (...txt) => { const S = new Set(); for (const w of norm(txt.filter(Boolean).join(' ')).split(' ')) { if (w.length < 2) continue; for (const x of [w, w.replace(/^ال(?=.{3})/, '')]) for (const n of [2, 3, 4, 5, 6, 8]) if (x.length >= n) S.add(x.slice(0, n)); S.add(w.slice(0, 20)); } return [...S].slice(0, 60); };
export const matches = (q, ...txt) => { const h = norm(txt.filter(Boolean).join(' ')); return norm(q).split(' ').every(w => h.includes(w)); };
export const qword = q => { const w = norm(q).split(' ').filter(x => x.length > 1).sort((a, b) => b.length - a.length)[0] || ''; return [2, 3, 4, 5, 6, 8].includes(w.length) ? w : w.length > 8 ? w.slice(0, 8) : w.slice(0, 6); };
/** Catégorie devinée d'après le nom du fichier et son type */
export const guessCat = (name, mime) => { const n = norm(name); const R = [['contract', /عقد|contrat|contract/], ['invoice', /فاتور|ايصال|facture|invoice|recu|receipt/], ['id', /هويه|جواز|identit|passport|passeport|\bid\b/], ['licence', /رخصه|سجل|ترخيص|licen[cs]e|permis|registre/], ['price', /اسعار|تعرفه|tarif|prix|price/], ['offer', /عرض|offre|offer|proposal/], ['report', /تقرير|rapport|report/], ['form', /استماره|نموذج|formulaire|form\b/], ['procedure', /اجراء|procedure|guide|دليل/], ['adv', /اعلان|بوستر|pub\b|affiche|flyer|poster|logo/]];
  for (const [c, r] of R) if (r.test(n)) return c; return /^image\//.test(mime || '') ? 'photo' : 'other'; };

// ---------- compteurs et résumés ----------
export const cnt = (c, type, kind) => Object.entries(c || {}).reduce((a, [k, v]) => { const i = k.lastIndexOf('_'); return k.slice(0, i) === type && (!kind || k.slice(i + 1) === kind) ? a + (+v || 0) : a; }, 0);
export const sumDays = L => { const r = { min: 0, exp: 0, c: {}, days: 0 }; for (const d of L) { r.min += +d.min || 0; r.exp += +d.exp || 0; if (d.min || Object.keys(d.c || {}).length) r.days++; for (const [k, v] of Object.entries(d.c || {})) r.c[k] = (r.c[k] || 0) + (+v || 0); } return r; };
export const segMin = (segs, now) => Math.round((segs || []).reduce((a, s) => a + Math.max(0, (s.e || now) - s.s), 0) / 60000);
export const openSeg = d => d && (d.segs || []).find(s => !s.e);
/** Résumé préparé tout seul à partir des activités : { num, lines, prob, res } */
export const autoSummary = (acts, day, tasksDone) => { const A = acts.filter(a => !a.void); return {
  min: day ? Math.min(1440, segMin(day.segs, Date.now())) : 0, exp: (day && day.exp) || 0, c: (day && day.c) || {}, tasks: tasksDone || 0,
  lines: A.filter(a => !['problem', 'status', 'new'].includes(a.type)).sort((a, b) => a.at - b.at).slice(0, 40).map(a => ({ t: hm(a.at), k: a.type, p: a.pname, n: [a.note, a.res].filter(Boolean).join(' — ').slice(0, 200) })),
  prob: A.filter(a => a.type === 'problem').map(a => [a.pname, a.note].filter(Boolean).join(' : ').slice(0, 300)).slice(0, 10) }; };
/** Avancement d'un objectif d'après les fiches de journée */
export const goalCount = (g, days) => days.filter(d => d.day >= g.from && d.day <= g.to && (g.who.includes('*') || g.who.includes(d.uid))).reduce((a, d) => a + cnt(d.c, g.metric, g.kind || ''), 0);
export const pct = (n, t) => t > 0 ? Math.min(100, Math.round(n / t * 100)) : 0;
export const conv = c => { const n = cnt(c, 'new'); return n ? Math.round(cnt(c, 'contract') / n * 100) : null; };
/** Tâche récurrente : échéance suivante (jamais dans le passé) */
export const nextDue = (due, rec, now) => { let d = due; const step = () => { if (rec === 'month') { const x = new Date(d + TZ), D = x.getUTCDate(); x.setUTCDate(1); x.setUTCMonth(x.getUTCMonth() + 1); x.setUTCDate(Math.min(D, new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 0)).getUTCDate())); d = x.getTime() - TZ; } else d += (rec === 'week' ? 7 : 1) * 86400000; }; do step(); while (d <= now); return d; };
export const taskPct = t => { const v = Object.values(t.st || {}); return v.length ? Math.round(v.reduce((a, b) => a + (+b || 0), 0) / v.length) : 0; };
/** Rapports journaliers manquants : journée travaillée (ou activité) sans rapport envoyé, jours passés + aujourd'hui après l'heure limite */
export const missing = (days, reports, today, hour, limit) => { const R = new Set(reports.filter(r => r.per === 'd').map(r => r.uid + r.key)); return days.filter(d => (d.min > 0 || (d.segs || []).length || Object.keys(d.c || {}).length) && (d.day < today || (d.day === today && hour >= limit)) && !R.has(d.uid + d.day)); };
export const csvSafe = s => /^[=+\-@\t\r]/.test(String(s)) ? "'" + s : String(s);
