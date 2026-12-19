// Facturation hebdomadaire des restaurants (Speed Admin › Finance › Facturation hebdomadaire, et Speed Store › Finances).
// • Calcul : js/invcalc.js (le même code que le service planifié Cloudflare qui crée les factures chaque lundi).
// • Statuts : en attente de validation → validée (visible par le restaurant) → en attente de paiement → payée ; litige à tout moment avant « payée ».
// • AUCUN paiement n'est déclenché automatiquement : l'administrateur enregistre un règlement réellement effectué.
// • Chaque changement est inscrit dans « invlog » (jamais modifié ni effacé) ; une facture payée ne se modifie plus (règles Firebase).
// • PDF généré dans le navigateur (bibliothèques hébergées avec Speed) à partir de la facture figée : coordonnées, logo, taux
//   et montants enregistrés dans la facture, empreinte SHA-256 du document payé : identique à chaque téléchargement, sans stockage payant.
import { noW } from './num.js?v=__V__';
import { computeInvoice, promoAdj, verify, weekStart, nextSettle, invId, rateFn, prevOf, fingerprint, sellerOf, SELK, shareOf, cashDueOf, netOf, C, NEXT, DAY, TZ } from './invcalc.js?v=__V__';
const TX = {
  fr: { sec: 'Facturation hebdomadaire', inv: 'Facture', no: 'N° de facture', per: 'Période', from: (a, b) => `du ${a} au ${b}`, rst: 'Restaurant', seller: 'Émetteur', buyer: 'Client (restaurant)',
    st: { pending: 'En attente de validation', validated: 'Validée', due: 'En attente de paiement', paid: 'Payée', dispute: 'Litige' }, all: 'Toutes',
    n: 'Commandes terminées', sales: 'Chiffre d’affaires', comm: 'Commissions Speed', cash: 'Encaissé en espèces', elec: 'Encaissé électroniquement (solde Speed)', direct: 'Commandes envoyées par le restaurant (sans commission)',
    wal: 'Part du restaurant déjà sur son solde Speed', cashComm: 'Commission due sur les ventes en espèces', adj: 'Remboursements et ajustements', net: 'Montant net',
    toR: 'À verser au restaurant', toS: 'À payer à Speed par le restaurant', zero: 'Rien à régler', rate: r => `Commission : ${r} %`,
    lines: 'Détail des commandes', date: 'Date', ord: 'Commande', amt: 'Montant', mode: 'Paiement', mCash: 'Espèces', mWal: 'Solde Speed', dir: 'direct',
    gen: 'Créer les factures de la semaine dernière', genWk: wk => `Créer les factures de la semaine ${wk}`, genOk: (n, s) => `${n} facture(s) créée(s), ${s} déjà existante(s).`, genNone: 'Aucune commande terminée cette semaine.',
    auto: 'Les factures sont créées automatiquement chaque lundi à 00:15 (heure de Syrie) pour la semaine écoulée. Le bouton ci-dessous sert seulement de secours : il ne crée jamais une facture déjà existante.',
    open: 'Détails', close: 'Fermer', check: 'Vérification des calculs', checkOk: '✓ Les montants correspondent au recalcul sur les commandes', checkKo: 'Écart avec le recalcul :', checkNa: 'Commandes de cette semaine non chargées : vérification impossible ici.',
    recalc: 'Recalculer (avant validation)', validate: 'Valider la facture', unvalidate: 'Revenir en attente', toDue: 'Passer en attente de paiement', pay: 'Enregistrer le règlement', disp: 'Signaler un litige', undisp: 'Réexaminer (retour en attente)',
    payT: 'Règlement réellement effectué', payMode: 'Mode de règlement', payRef: 'Référence (reçu, n° de transaction…)', payDate: 'Date du règlement', payGo: 'Confirmer : le règlement a été effectué',
    pm: { cash: 'Espèces', sham: 'Sham Cash', bank: 'Virement bancaire', other: 'Autre' }, payDone: (d, m) => `Payée le ${d} · ${m}`,
    payAsk: n => `Confirmez-vous que le règlement de la facture ${n} a réellement été effectué ? Cette action est définitive.`, payLow: 'Le solde Speed du restaurant est inférieur à sa part électronique de la semaine : vérifiez les paiements non encore crédités avant de régler.',
    adjAdd: 'Ajouter un ajustement', adjAmt: 'Montant (+ en faveur du restaurant, − en faveur de Speed)', adjWhy: 'Motif (remboursement, correction…)', adjGo: 'Ajouter', adjBad: 'Montant et motif obligatoires.',
    why: 'Motif du litige :', hist: 'Historique des validations', act: { gen: 'Facture créée', recalc: 'Recalculée', adj: 'Ajustement', validated: 'Validée', pending: 'Remise en attente', due: 'En attente de paiement', paid: 'Règlement enregistré', dispute: 'Litige' },
    none: 'Aucune facture.', pdf: 'PDF', wait: 'Préparation…', fail: 'PDF impossible pour le moment. Réessayez.', paidMark: 'PAYÉE', doc: 'Facture hebdomadaire', settle: 'Règlement', at: 'le',
    foot: 'Montants calculés automatiquement par Speed à partir des commandes terminées de la période. Les commandes annulées ou refusées ne sont pas facturées.',
    fin: 'Finances', bal: 'Solde actuel (solde Speed)', balS: 'Argent des commandes payées avec le solde Speed, conservé par Speed jusqu’au règlement hebdomadaire.', cur: 'Semaine en cours', curS: 'Montants provisoires, arrêtés lundi.',
    nextS: 'Prochain règlement', nextT: d => `Facture émise le lundi ${d}, réglée après validation par Speed`, history: 'Mes factures', noInv: 'Vos factures hebdomadaires apparaîtront ici.',
    noWd: 'Les retraits se font désormais uniquement par le règlement hebdomadaire de Speed (plus de demande de retrait depuis Speed Store).', oldWd: 'Demandes de retrait précédentes',
    nInv: n => `Nouvelle facture ${n} disponible`, nPaid: n => `Facture ${n} réglée`, nDue: n => `Facture ${n} en attente de paiement`,
    cSpeed: 'Coordonnées de Speed sur les factures', cName: 'Nom', cAddr: 'Adresse', cPh: 'Téléphone', cMail: 'E-mail', cId: 'Identifiant fiscal / registre (facultatif)', cSave: 'Enregistrer', cSaved: '✓ Enregistré (utilisé pour les prochaines factures)',
    err: 'Opération refusée. Réessayez.', fWk: 'Semaine', owner: 'Responsable', phone: 'Téléphone', zone: 'Zone', total: 'Total', count: n => `${n} facture(s)` },
  ar: { sec: 'الفوترة الأسبوعية', inv: 'فاتورة', no: 'رقم الفاتورة', per: 'الفترة', from: (a, b) => `من ${a} إلى ${b}`, rst: 'المطعم', seller: 'المُصدِر', buyer: 'العميل (المطعم)',
    st: { pending: 'بانتظار التحقق', validated: 'مُعتمدة', due: 'بانتظار الدفع', paid: 'مدفوعة', dispute: 'نزاع' }, all: 'الكل',
    n: 'الطلبات المنجزة', sales: 'رقم المبيعات', comm: 'عمولات Speed', cash: 'المحصّل نقداً', elec: 'المحصّل إلكترونياً (رصيد Speed)', direct: 'طلبات أرسلها المطعم (بلا عمولة)',
    wal: 'حصة المطعم الموجودة في رصيده بـ Speed', cashComm: 'العمولة المستحقة على المبيعات النقدية', adj: 'المبالغ المستردة والتعديلات', net: 'المبلغ الصافي',
    toR: 'يُدفع للمطعم', toS: 'يدفعه المطعم لـ Speed', zero: 'لا شيء للتسوية', rate: r => `العمولة: ${r} %`,
    lines: 'تفاصيل الطلبات', date: 'التاريخ', ord: 'الطلب', amt: 'المبلغ', mode: 'الدفع', mCash: 'نقداً', mWal: 'رصيد Speed', dir: 'مباشر',
    gen: 'إنشاء فواتير الأسبوع الماضي', genWk: wk => `إنشاء فواتير أسبوع ${wk}`, genOk: (n, s) => `أُنشئت ${n} فاتورة، و${s} موجودة مسبقاً.`, genNone: 'لا توجد طلبات منجزة هذا الأسبوع.',
    auto: 'تُنشأ الفواتير تلقائياً كل يوم اثنين الساعة 00:15 (بتوقيت سوريا) عن الأسبوع الماضي. الزر أدناه احتياطي فقط ولا ينشئ فاتورة موجودة مسبقاً.',
    open: 'التفاصيل', close: 'إغلاق', check: 'التحقق من الحسابات', checkOk: '✓ المبالغ مطابقة لإعادة الحساب من الطلبات', checkKo: 'فرق مع إعادة الحساب:', checkNa: 'طلبات هذا الأسبوع غير محمّلة: لا يمكن التحقق هنا.',
    recalc: 'إعادة الحساب (قبل الاعتماد)', validate: 'اعتماد الفاتورة', unvalidate: 'إرجاع إلى الانتظار', toDue: 'تحويل إلى بانتظار الدفع', pay: 'تسجيل الدفع', disp: 'الإبلاغ عن نزاع', undisp: 'إعادة الفحص (إرجاع إلى الانتظار)',
    payT: 'دفعة تمت فعلاً', payMode: 'طريقة الدفع', payRef: 'المرجع (إيصال، رقم العملية…)', payDate: 'تاريخ الدفع', payGo: 'تأكيد: تمّ الدفع فعلاً',
    pm: { cash: 'نقداً', sham: 'شام كاش', bank: 'تحويل بنكي', other: 'أخرى' }, payDone: (d, m) => `دُفعت بتاريخ ${d} · ${m}`,
    payAsk: n => `هل تؤكد أن دفع الفاتورة ${n} تمّ فعلاً؟ هذا الإجراء نهائي.`, payLow: 'رصيد المطعم في Speed أقل من حصته الإلكترونية لهذا الأسبوع: تحقّق من المبالغ غير المضافة بعد قبل الدفع.',
    adjAdd: 'إضافة تعديل', adjAmt: 'المبلغ (+ لصالح المطعم، − لصالح Speed)', adjWhy: 'السبب (استرداد، تصحيح…)', adjGo: 'إضافة', adjBad: 'المبلغ والسبب إلزاميان.',
    why: 'سبب النزاع:', hist: 'سجل الاعتمادات', act: { gen: 'أُنشئت الفاتورة', recalc: 'أُعيد الحساب', adj: 'تعديل', validated: 'اعتُمدت', pending: 'أُرجعت للانتظار', due: 'بانتظار الدفع', paid: 'سُجّل الدفع', dispute: 'نزاع' },
    none: 'لا توجد فواتير.', pdf: 'PDF', wait: 'جارٍ التحضير…', fail: 'تعذّر إنشاء PDF حالياً. أعد المحاولة.', paidMark: 'مدفوعة', doc: 'فاتورة أسبوعية', settle: 'التسوية', at: 'بتاريخ',
    foot: 'مبالغ محسوبة تلقائياً من Speed اعتماداً على الطلبات المنجزة خلال الفترة. الطلبات الملغاة أو المرفوضة لا تُفوتر.',
    fin: 'المالية', bal: 'الرصيد الحالي (رصيد Speed)', balS: 'أموال الطلبات المدفوعة من رصيد Speed، تحفظها Speed حتى التسوية الأسبوعية.', cur: 'الأسبوع الحالي', curS: 'مبالغ مؤقتة، تُقفل يوم الاثنين.',
    nextS: 'التسوية القادمة', nextT: d => `تصدر الفاتورة يوم الاثنين ${d} وتُدفع بعد اعتمادها من Speed`, history: 'فواتيري', noInv: 'ستظهر فواتيرك الأسبوعية هنا.',
    noWd: 'أصبحت السحوبات تتم فقط عبر التسوية الأسبوعية من Speed (لا طلب سحب من Speed Store بعد الآن).', oldWd: 'طلبات السحب السابقة',
    nInv: n => `فاتورة جديدة ${n} متاحة`, nPaid: n => `تمّ دفع الفاتورة ${n}`, nDue: n => `الفاتورة ${n} بانتظار الدفع`,
    cSpeed: 'بيانات Speed على الفواتير', cName: 'الاسم', cAddr: 'العنوان', cPh: 'الهاتف', cMail: 'البريد الإلكتروني', cId: 'الرقم الضريبي / السجل (اختياري)', cSave: 'حفظ', cSaved: '✓ حُفظ (يُستعمل في الفواتير القادمة)',
    err: 'رُفضت العملية. أعد المحاولة.', fWk: 'الأسبوع', owner: 'المسؤول', phone: 'الهاتف', zone: 'المنطقة', total: 'المجموع', count: n => `${n} فاتورة` },
  en: { sec: 'Weekly invoicing', inv: 'Invoice', no: 'Invoice no.', per: 'Period', from: (a, b) => `${a} to ${b}`, rst: 'Restaurant', seller: 'Issuer', buyer: 'Customer (restaurant)',
    st: { pending: 'Awaiting validation', validated: 'Validated', due: 'Awaiting payment', paid: 'Paid', dispute: 'Dispute' }, all: 'All',
    n: 'Completed orders', sales: 'Sales', comm: 'Speed commissions', cash: 'Collected in cash', elec: 'Collected electronically (Speed balance)', direct: 'Orders sent by the restaurant (no commission)',
    wal: 'Restaurant share already on its Speed balance', cashComm: 'Commission due on cash sales', adj: 'Refunds and adjustments', net: 'Net amount',
    toR: 'To be paid to the restaurant', toS: 'To be paid to Speed by the restaurant', zero: 'Nothing to settle', rate: r => `Commission: ${r} %`,
    lines: 'Order details', date: 'Date', ord: 'Order', amt: 'Amount', mode: 'Payment', mCash: 'Cash', mWal: 'Speed balance', dir: 'direct',
    gen: 'Create last week’s invoices', genWk: wk => `Create invoices for week ${wk}`, genOk: (n, s) => `${n} invoice(s) created, ${s} already existed.`, genNone: 'No completed order that week.',
    auto: 'Invoices are created automatically every Monday at 00:15 (Syria time) for the past week. The button below is only a fallback: it never creates an invoice that already exists.',
    open: 'Details', close: 'Close', check: 'Calculation check', checkOk: '✓ Amounts match a fresh calculation from the orders', checkKo: 'Difference with a fresh calculation:', checkNa: 'This week’s orders are not loaded: cannot check here.',
    recalc: 'Recalculate (before validation)', validate: 'Validate invoice', unvalidate: 'Back to pending', toDue: 'Mark as awaiting payment', pay: 'Record payment', disp: 'Report a dispute', undisp: 'Re-examine (back to pending)',
    payT: 'Payment actually made', payMode: 'Payment method', payRef: 'Reference (receipt, transaction no.…)', payDate: 'Payment date', payGo: 'Confirm: the payment was made',
    pm: { cash: 'Cash', sham: 'Sham Cash', bank: 'Bank transfer', other: 'Other' }, payDone: (d, m) => `Paid on ${d} · ${m}`,
    payAsk: n => `Do you confirm the payment of invoice ${n} was actually made? This is final.`, payLow: 'The restaurant’s Speed balance is lower than its electronic share for the week: check credits not yet received before paying.',
    adjAdd: 'Add an adjustment', adjAmt: 'Amount (+ for the restaurant, − for Speed)', adjWhy: 'Reason (refund, correction…)', adjGo: 'Add', adjBad: 'Amount and reason are required.',
    why: 'Reason for the dispute:', hist: 'Validation history', act: { gen: 'Invoice created', recalc: 'Recalculated', adj: 'Adjustment', validated: 'Validated', pending: 'Back to pending', due: 'Awaiting payment', paid: 'Payment recorded', dispute: 'Dispute' },
    none: 'No invoices.', pdf: 'PDF', wait: 'Preparing…', fail: 'PDF not available right now. Try again.', paidMark: 'PAID', doc: 'Weekly invoice', settle: 'Settlement', at: 'on',
    foot: 'Amounts calculated automatically by Speed from the orders completed during the period. Cancelled or refused orders are not invoiced.',
    fin: 'Finances', bal: 'Current balance (Speed balance)', balS: 'Money from orders paid with the Speed balance, held by Speed until the weekly settlement.', cur: 'Current week', curS: 'Provisional amounts, closed on Monday.',
    nextS: 'Next settlement', nextT: d => `Invoice issued on Monday ${d}, paid after Speed’s validation`, history: 'My invoices', noInv: 'Your weekly invoices will appear here.',
    noWd: 'Withdrawals now happen only through Speed’s weekly settlement (no more withdrawal requests from Speed Store).', oldWd: 'Previous withdrawal requests',
    nInv: n => `New invoice ${n} available`, nPaid: n => `Invoice ${n} paid`, nDue: n => `Invoice ${n} awaiting payment`,
    cSpeed: 'Speed details on invoices', cName: 'Name', cAddr: 'Address', cPh: 'Phone', cMail: 'E-mail', cId: 'Tax / registry ID (optional)', cSave: 'Save', cSaved: '✓ Saved (used for the next invoices)',
    err: 'Operation refused. Try again.', fWk: 'Week', owner: 'Manager', phone: 'Phone', zone: 'Area', total: 'Total', count: n => `${n} invoice(s)` } };
Object.assign(TX.fr, { directNote: n => `Le chiffre d’affaires ne comprend pas ${n} commande(s) envoyée(s) directement par le restaurant (sans commission Speed), listée(s) dans le relevé détaillé :`, stDirect: n => `dont ${n} commande(s) directe(s) sans commission`, stBilled: 'Chiffre d’affaires de la facture (avec commission)', cashIn: 'Espèces déjà encaissées par le restaurant', calc: 'Règlement de la semaine', prevDue: 'Commissions en espèces antérieures restant dues', wdback: 'Anciennes demandes de retrait refusées (remboursées)',
  refunds: 'Remboursements à la charge du restaurant', adjs: 'Autres ajustements', payToR: 'Speed verse au restaurant', payToS: 'Le restaurant verse à Speed', approx: 'Soit environ', payRefL: 'Référence', stL: 'Statut',
  stmt: 'Relevé détaillé des commandes', stmtBtn: 'Relevé détaillé', invPdf: 'Facture PDF', stmtHint: 'Le détail de chaque commande figure dans le relevé détaillé (Speed Store).', pageOf: (a, b) => `Page ${a} / ${b}`, tidL: 'Identifiant fiscal', regL: 'Registre du commerce', prev: 'Solde antérieur (avant la facturation hebdomadaire)', fp: 'Empreinte du document', rateL: 'Taux', rates: r => `Commission : ${r.join(' % / ')} % (taux en vigueur au moment de chaque commande)`,
  nPaid: n => `Facture ${n} payée — PDF définitif disponible`, rp: 'Remboursements : qui les prend en charge ?', rpS: 'Choisissez qui supporte chaque remboursement selon la responsabilité : Speed, le restaurant (déduit de sa facture) ou le chauffeur (ajouté à la commission qu’il doit à Speed).',
  rpOrd: 'N° de commande', rpAmt: 'Montant remboursé', rpWho: 'Pris en charge par', rpWhy: 'Motif / responsabilité', rpGo: 'Enregistrer', rpB: { speed: 'Speed', resto: 'Le restaurant', driver: 'Le chauffeur' },
  rpBad: 'Commande introuvable, montant invalide (au plus le prix de la commande) ou motif manquant.', rpDup: 'Un remboursement est déjà enregistré pour cette commande.', rpNoDrv: 'Aucun chauffeur sur cette commande.',
  rpWait: n => `${n} remboursement(s) à la charge du restaurant à imputer avant validation`, rpImp: 'Imputer sur cette facture', rpDone: inv => `imputé sur ${inv}`, rpPend: 'en attente d’imputation', rpLine: (no, w) => `Remboursement commande n° ${no} (à la charge du restaurant) — ${w}`,
  hist2: 'Factures payées / anciennes', wkSel: 'Semaine', busy: 'Opération en cours…', retry: 'Connexion interrompue : rien n’a été enregistré. Vérifiez puis réessayez.', already: 'Cette facture a déjà été traitée sur un autre écran.',
  co: 'Coordonnées officielles de Speed', coS: 'Utilisées sur les nouvelles factures. Les factures déjà validées gardent les coordonnées et le logo de leur date.', coLegal: 'Raison sociale', coCity: 'Ville / pays', coWeb: 'Site internet', coReg: 'Registre du commerce (facultatif)',
  coLogo: 'Logo (PNG ou JPEG)', coLogoOk: '✓ Logo prêt : il sera utilisé sur les nouvelles factures', coBig: 'Image trop grande ou illisible.' });
Object.assign(TX.ar, { directNote: n => `رقم المبيعات لا يشمل ${n} طلب أرسلها المطعم مباشرة (بلا عمولة Speed)، وهي مذكورة في الكشف التفصيلي:`, stDirect: n => `منها ${n} طلب مباشر بلا عمولة`, stBilled: 'رقم مبيعات الفاتورة (مع العمولة)', cashIn: 'النقد الذي استلمه المطعم', calc: 'تسوية الأسبوع', prevDue: 'عمولات نقدية سابقة ما زالت مستحقة', wdback: 'طلبات سحب سابقة مرفوضة (مُعادة)',
  refunds: 'مبالغ مستردة على حساب المطعم', adjs: 'تعديلات أخرى', payToR: 'تدفع Speed للمطعم', payToS: 'يدفع المطعم لـ Speed', approx: 'أي ما يعادل تقريباً', payRefL: 'المرجع', stL: 'الحالة',
  stmt: 'كشف تفصيلي بالطلبات', stmtBtn: 'الكشف التفصيلي', invPdf: 'الفاتورة PDF', stmtHint: 'تفاصيل كل طلب موجودة في الكشف التفصيلي (Speed Store).', pageOf: (a, b) => `صفحة ${a} / ${b}`, tidL: 'الرقم الضريبي', regL: 'السجل التجاري', prev: 'الرصيد السابق (قبل الفوترة الأسبوعية)', fp: 'بصمة المستند', rateL: 'النسبة', rates: r => `العمولة: ${r.join(' % / ')} % (النسبة السارية وقت كل طلب)`,
  nPaid: n => `الفاتورة ${n} مدفوعة — ملف PDF النهائي متاح`, rp: 'المبالغ المستردة: من يتحمّلها؟', rpS: 'اختر من يتحمّل كل استرداد حسب المسؤولية: Speed، أو المطعم (يُخصم من فاتورته)، أو السائق (يُضاف إلى العمولة المستحقة عليه).',
  rpOrd: 'رقم الطلب', rpAmt: 'المبلغ المسترد', rpWho: 'على حساب', rpWhy: 'السبب / المسؤولية', rpGo: 'تسجيل', rpB: { speed: 'Speed', resto: 'المطعم', driver: 'السائق' },
  rpBad: 'الطلب غير موجود، أو المبلغ غير صالح (لا يتجاوز سعر الطلب)، أو السبب ناقص.', rpDup: 'يوجد استرداد مسجّل مسبقاً لهذا الطلب.', rpNoDrv: 'لا يوجد سائق على هذا الطلب.',
  rpWait: n => `${n} استرداد على حساب المطعم يجب إدراجه قبل الاعتماد`, rpImp: 'إدراج في هذه الفاتورة', rpDone: inv => `مُدرج في ${inv}`, rpPend: 'بانتظار الإدراج', rpLine: (no, w) => `استرداد الطلب رقم ${no} (على حساب المطعم) — ${w}`,
  hist2: 'الفواتير المدفوعة / السابقة', wkSel: 'الأسبوع', busy: 'جارٍ التنفيذ…', retry: 'انقطع الاتصال: لم يُسجَّل شيء. تحقّق ثم أعد المحاولة.', already: 'عولجت هذه الفاتورة من شاشة أخرى.',
  co: 'البيانات الرسمية لـ Speed', coS: 'تُستعمل في الفواتير الجديدة. الفواتير المعتمدة تحتفظ ببياناتها وشعارها في تاريخها.', coLegal: 'الاسم التجاري', coCity: 'المدينة / البلد', coWeb: 'الموقع الإلكتروني', coReg: 'السجل التجاري (اختياري)',
  coLogo: 'الشعار (PNG أو JPEG)', coLogoOk: '✓ الشعار جاهز وسيُستعمل في الفواتير الجديدة', coBig: 'الصورة كبيرة جداً أو غير مقروءة.' });
Object.assign(TX.en, { directNote: n => `Sales exclude ${n} order(s) sent directly by the restaurant (no Speed commission), listed in the detailed statement:`, stDirect: n => `including ${n} direct order(s) without commission`, stBilled: 'Invoice sales (with commission)', cashIn: 'Cash already collected by the restaurant', calc: 'Settlement of the week', prevDue: 'Earlier cash commissions still due', wdback: 'Earlier refused withdrawal requests (refunded)',
  refunds: 'Refunds borne by the restaurant', adjs: 'Other adjustments', payToR: 'Speed pays the restaurant', payToS: 'The restaurant pays Speed', approx: 'Approximately', payRefL: 'Reference', stL: 'Status',
  stmt: 'Detailed order statement', stmtBtn: 'Detailed statement', invPdf: 'Invoice PDF', stmtHint: 'Each order is listed in the detailed statement (Speed Store).', pageOf: (a, b) => `Page ${a} / ${b}`, tidL: 'Tax ID', regL: 'Trade register', prev: 'Previous balance (before weekly invoicing)', fp: 'Document fingerprint', rateL: 'Rate', rates: r => `Commission: ${r.join(' % / ')} % (rate in force when each order was placed)`,
  nPaid: n => `Invoice ${n} paid — final PDF available`, rp: 'Refunds: who bears them?', rpS: 'Choose who bears each refund according to responsibility: Speed, the restaurant (deducted from its invoice) or the driver (added to the commission owed to Speed).',
  rpOrd: 'Order no.', rpAmt: 'Refunded amount', rpWho: 'Borne by', rpWhy: 'Reason / responsibility', rpGo: 'Save', rpB: { speed: 'Speed', resto: 'The restaurant', driver: 'The driver' },
  rpBad: 'Order not found, invalid amount (at most the order price) or missing reason.', rpDup: 'A refund is already recorded for this order.', rpNoDrv: 'No driver on this order.',
  rpWait: n => `${n} refund(s) borne by the restaurant to apply before validation`, rpImp: 'Apply to this invoice', rpDone: inv => `applied to ${inv}`, rpPend: 'awaiting application', rpLine: (no, w) => `Refund order #${no} (borne by the restaurant) — ${w}`,
  hist2: 'Paid / older invoices', wkSel: 'Week', busy: 'In progress…', retry: 'Connection lost: nothing was recorded. Check and try again.', already: 'This invoice was already handled on another screen.',
  co: 'Speed official details', coS: 'Used on new invoices. Validated invoices keep the details and logo of their date.', coLegal: 'Company name', coCity: 'City / country', coWeb: 'Website', coReg: 'Trade register (optional)',
  coLogo: 'Logo (PNG or JPEG)', coLogoOk: '✓ Logo ready: used on new invoices', coBig: 'Image too large or unreadable.' });

const MODES = ['cash', 'sham', 'bank', 'other'];
const PDFLIB = ['js/vendor/pdf/html2canvas.min.js', 'js/vendor/pdf/jspdf.umd.min.js'], PDF_LOGO = 'icons/speed-logo-512.png';   // logo officiel de la plateforme (icons/icon.svg rendu en image, cyan et blanc)

export function initInvoices(ctx) {
  const esc = ctx.esc, L = () => TX[ctx.lang()] || TX.fr, s = (k, ...a) => { const v = L()[k] ?? TX.fr[k]; return typeof v === 'function' ? v(...a) : v; };
  const loc = () => ({ fr: 'fr-FR', ar: 'ar-SY', en: 'en-GB' }[ctx.lang()] || 'fr-FR');
  const dfmt = ts => new Date(ts + TZ).toLocaleDateString(loc(), { timeZone: 'UTC', day: '2-digit', month: '2-digit', year: 'numeric' });
  const m = c => ((+c || 0) < 0 ? '− ' : '') + ctx.money(Math.abs(+c || 0) / 100), span = inv => s('from', dfmt(inv.wk), dfmt(inv.wk + 6 * DAY));
  const netTxt = c => c > 0 ? s('toR') : c < 0 ? s('toS') : s('zero');
  const chip = st => `<span class="ivst ivs-${esc(st)}">${esc(L().st[st] || st)}</span>`;
  let F = {}, OPEN = [], HIST = [], LOGS = {}, COMMLOG = [], open = null, flt = 'all', msg = '', busy = '', stopW = null, stopH = null, stopL = null, stopC = null, payF = null, adjF = null, hwk = null, rpMsg = '', logoTmp = null;
  const INV = () => { const m0 = new Map(); [...HIST, ...OPEN].forEach(i => m0.set(i.id, i)); return [...m0.values()].sort((a, b) => b.wk - a.wk || (a.rname || '').localeCompare(b.rname || '')); };
  const LOGO = {};   // logos chargés (empreinte → image)

  // ---------- données (lectures limitées) ----------
  let STORE = [];
  function watchStore(rid) { if (stopW || !ctx.store()) return; stopW = ctx.store().watch('inv', [['rid', '==', rid], ['pub', '==', true]], d => { STORE = (d || []).sort((a, b) => b.wk - a.wk); ctx.rerender(); }); }
  // Speed Admin : seulement les factures ouvertes (en attente, validées, à payer, en litige) ; les anciennes par semaine, à la demande
  function watchAdmin() { if (stopW || !ctx.store()) return; const st = ctx.store();
    stopW = st.watch('inv', [['status', 'in', ['pending', 'validated', 'due', 'dispute']]], d => { OPEN = d || []; ctx.rerender(); });
    stopC = st.watch('commlog', [], d => { COMMLOG = d || []; }); }
  function watchHist(wk) { if (stopH) stopH(); hwk = wk; HIST = []; stopH = ctx.store().watch('inv', [['wk', '==', wk]], d => { HIST = d || []; ctx.rerender(); }); }
  function watchLog(id) { if (stopL) stopL(); stopL = id ? ctx.store().watch('invlog', [['inv', '==', id]], d => { LOGS[id] = (d || []).sort((a, b) => a.rev - b.rev); ctx.rerender(); }) : null; }

  // ---------- document (HTML → PDF) ----------
  async function logoSrc(h) { if (!h) return PDF_LOGO; if (LOGO[h]) return LOGO[h]; try { const d = await ctx.store().get('brand', h); if (d && d.d) return (LOGO[h] = d.d); } catch (e) {} return PDF_LOGO; }
  // ---------- documents PDF : facture (une page A4, quel que soit le nombre de commandes) et relevé détaillé séparé ----------
  // montants en livres syriennes ; seul le montant final est aussi donné en dollars, à titre indicatif.
  const SYP = c => ((+c || 0) < 0 ? '− ' : '') + ctx.syp(Math.abs(+c || 0) / 100), USD = c => ctx.usd(Math.abs(+c || 0) / 100);
  const LTR = v => `<span dir="ltr" class="ltr">${esc(v)}</span>`;
  function head(inv, logo, title) {
    const sel = sellerOf(inv.seller), b = inv.buyer || {}, info = v => v ? `<div dir="ltr" class="ltr">${esc(v)}</div>` : '';
    return `<header class="vx-h"><div class="vx-brand"><img src="${esc(logo || PDF_LOGO)}" alt="" width="58" height="58"><div><b>${esc(sel.name)}</b><span>${esc(sel.web || '')}</span></div></div>
      <div class="vx-t"><b>${esc(title)}</b><span>${esc(s('no'))} ${LTR(inv.no)}</span><span>${esc(span(inv))}</span></div></header>
      <section class="vx-p"><div><small>${esc(s('seller'))}</small><b>${esc(sel.legal || sel.name)}</b>${[sel.addr, sel.city].filter(Boolean).map(x => `<div>${esc(x)}</div>`).join('')}${info(sel.ph)}${info(sel.em)}
        ${sel.tid ? `<div>${esc(s('tidL'))} : ${LTR(sel.tid)}</div>` : ''}${sel.reg ? `<div>${esc(s('regL'))} : ${LTR(sel.reg)}</div>` : ''}</div>
        <div><small>${esc(s('rst'))}</small><b>${esc(b.name || inv.rname || '—')}</b>${[b.owner, b.zone].filter(Boolean).map(x => `<div>${esc(x)}</div>`).join('')}${info(b.ph)}</div></section>`;
  }
  function docHtml(inv, logo) {
    const lg = ctx.lang(), paid = inv.status === 'paid', net = inv.netC, nz = v => (+v || 0) !== 0;
    const refC = (inv.adj || []).filter(a => a.kind === 'refund').reduce((x, a) => x + a.amtC, 0), othC = (inv.adj || []).filter(a => a.kind !== 'refund').reduce((x, a) => x + a.amtC, 0);
    const row = (k, v, sign) => `<div class="vx-r"><span>${esc(k)}</span><b>${LTR((sign || '') + SYP(v))}</b></div>`;
    const who = net > 0 ? s('payToR') : net < 0 ? s('payToS') : s('zero');
    return `<div class="stdoc vx" dir="${lg === 'ar' ? 'rtl' : 'ltr'}" lang="${lg}">${head(inv, logo, s('doc'))}
      <section class="vx-k"><div><small>${esc(s('n'))}</small><b>${LTR(String(inv.n))}</b></div><div><small>${esc(s('sales'))}</small><b>${LTR(SYP(inv.salesC))}</b></div>
        <div><small>${esc(s('comm'))}</small><b>${LTR(SYP(inv.commC))}</b></div><div><small>${esc(s('cashIn'))}</small><b>${LTR(SYP(inv.cashC))}</b></div></section>
      ${inv.nDirect ? `<p class="vx-note">${esc(s('directNote', inv.nDirect))} ${LTR(SYP(inv.directC))}</p>` : ''}
      <section class="vx-c"><h4>${esc(s('calc'))}</h4>
        ${row(s('wal'), inv.walC, '+ ')}${row(s('cashComm'), inv.cashCommC, '− ')}
        ${nz(inv.prevC) ? row(s('prev'), inv.prevC, '+ ') : ''}${nz(inv.prevDueC) ? row(s('prevDue'), inv.prevDueC, '− ') : ''}${nz(inv.wdbackC) ? row(s('wdback'), inv.wdbackC, '+ ') : ''}
        ${nz(refC) ? row(s('refunds'), Math.abs(refC), refC < 0 ? '− ' : '+ ') : ''}${nz(othC) ? row(s('adjs'), Math.abs(othC), othC < 0 ? '− ' : '+ ') : ''}</section>
      <section class="vx-net ${net < 0 ? 'neg' : ''}"><small>${esc(who)}</small><b>${LTR(ctx.syp(Math.abs(net) / 100))}</b><span>${esc(s('approx'))} ${LTR(USD(net))}</span></section>
      ${paid ? `<section class="vx-paid"><span class="vx-stamp">${esc(s('paidMark'))}</span><div><b>${esc(s('payDone', dfmt(inv.payAt), L().pm[inv.payMode] || inv.payMode))}</b>${inv.payRef ? `<div>${esc(s('payRefL'))} : ${LTR(inv.payRef)}</div>` : ''}</div></section>`
        : `<section class="vx-due">${esc(s('stL'))} : <b>${esc(L().st[inv.status] || inv.status)}</b></section>`}
      <footer class="vx-f"><div>${esc(s('foot'))} ${esc(s('stmtHint'))}</div>${inv.fp ? `<div>${esc(s('fp'))} : <span dir="ltr" class="ltr vx-fp">${esc(inv.fp)}</span></div>` : ''}</footer></div>`;
  }
  // relevé détaillé : toutes les commandes de la facture, sur autant de pages que nécessaire (rendu page par page)
  const ROWS = 34;
  function stmtPages(inv, logo) {
    const lg = ctx.lang(), L0 = inv.lines || [], P = [], nP = Math.max(1, Math.ceil(L0.length / ROWS));
    for (let p = 0; p < nP; p++) {
      const part = L0.slice(p * ROWS, (p + 1) * ROWS);
      P.push(`<div class="stdoc vx vxs" dir="${lg === 'ar' ? 'rtl' : 'ltr'}" lang="${lg}">${p === 0 ? head(inv, logo, s('stmt')) : `<header class="vx-h vx-h2"><b>${esc(s('stmt'))} · ${LTR(inv.no)}</b><span>${esc(span(inv))}</span></header>`}
        <table><thead><tr><th>${esc(s('date'))}</th><th>${esc(s('ord'))}</th><th>${esc(s('amt'))}</th><th>${esc(s('rateL'))}</th><th>${esc(s('comm'))}</th><th>${esc(s('mode'))}</th></tr></thead>
        <tbody>${part.map(l => `<tr><td>${esc(dfmt(l.at))}</td><td>${LTR(l.no)}</td><td class="n">${LTR(SYP(l.subC))}</td><td class="n">${l.direct ? '—' : LTR((l.rate ?? inv.rate) + ' %')}</td><td class="n">${LTR(SYP(l.commC))}</td><td>${esc(l.pay === 'wallet' ? s('mWal') : s('mCash'))}${l.direct ? ' · ' + esc(s('dir')) : ''}</td></tr>`).join('')}</tbody>
        ${p === nP - 1 ? `<tfoot><tr><td colspan="2">${esc(s('total'))} · ${LTR(String(inv.n))}</td><td class="n">${LTR(SYP(inv.salesC + (inv.directC || 0)))}</td><td></td><td class="n">${LTR(SYP(inv.commC))}</td><td></td></tr>
          ${inv.directC ? `<tr class="vx-sub"><td colspan="2">${esc(s('stDirect', inv.nDirect))}</td><td class="n">${LTR('− ' + SYP(inv.directC))}</td><td colspan="3"></td></tr><tr class="vx-sub"><td colspan="2">${esc(s('stBilled'))}</td><td class="n">${LTR(SYP(inv.salesC))}</td><td colspan="3"></td></tr>` : ''}</tfoot>` : ''}</table>
        <footer class="vx-f"><div>${esc(s('pageOf', p + 1, nP))}</div></footer></div>`);
    }
    return P;
  }
  const load = src => new Promise((ok, ko) => { if (document.querySelector(`script[src="${src}"]`) && (src.includes('html2canvas') ? window.html2canvas : window.jspdf)) return ok(); const e = document.createElement('script'); e.src = src; e.onload = ok; e.onerror = ko; document.head.appendChild(e); });
  // pages HTML → PDF A4 : chaque page est rendue séparément et réduite si besoin pour tenir sur sa page
  async function pdf(inv, btn, opt = {}) {
    const old = btn ? btn.textContent : ''; if (btn) { btn.disabled = true; btn.textContent = s('wait'); }
    const logo = await logoSrc(inv.logo), pages = opt.stmt ? stmtPages(inv, logo) : [docHtml(inv, logo)];
    const name = opt.stmt ? `Speed-releve-${inv.no}.pdf` : `Speed-facture-${inv.no}${inv.status === 'paid' ? '-payee' : ''}.pdf`;
    const host = document.createElement('div'); host.className = 'sthost'; document.body.appendChild(host);
    try {
      host.innerHTML = pages.join(''); window.__lastInvPdf = { name, text: host.innerText, pages: pages.length }; window.__lastInvHtml = host.innerHTML;
      if (ctx.pdfStub) return;
      for (const src of PDFLIB) await load(src);
      await (document.fonts ? document.fonts.ready : Promise.resolve());
      await Promise.all([...host.querySelectorAll('img')].map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; })));
      const { jsPDF } = window.jspdf, doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true }), W = 210, H = 297;
      const els = [...host.children];
      for (let i = 0; i < els.length; i++) {
        const cv = await window.html2canvas(els[i], { scale: opt.stmt ? 1.6 : 2, backgroundColor: '#ffffff' });   // relevé : fichier plus léger
        let w = W, h = cv.height * W / cv.width; if (h > H) { w = W * H / h; h = H; }   // jamais plus d'une page par feuille
        if (i) doc.addPage(); doc.addImage(cv.toDataURL('image/jpeg', opt.stmt ? 0.72 : 0.92), 'JPEG', (W - w) / 2, 0, w, h);
      }
      doc.setProperties({ title: `${opt.stmt ? s('stmt') : s('doc')} ${inv.no}`, author: sellerOf(inv.seller).name, subject: inv.fp || '', creator: 'Speed' });
      if (ctx.native && ctx.native()) await ctx.native()({ name, data: doc.output('datauristring').split(',')[1] }); else doc.save(name);
      window.__lastInvPdf.real = doc.getNumberOfPages();
      return { name };
    } catch (e) { console.warn(e); alert(s('fail')); }
    finally { host.remove(); if (btn) { btn.disabled = false; btn.textContent = old; } }
  }

  // ---------- Speed Store : finances du restaurant ----------
  function storeHtml(rid) {
    watchStore(rid);
    const now = Date.now(), wk = weekStart(now), rate = ctx.rate(), cur = computeInvoice({ rid, wk, orders: ctx.orders(), rate, rateAt: ctx.rateOf, adj: promoAdj(rid, wk, ctx.orders()) });
    const k = (lbl, v, c = '') => `<div class="${c}"><span>${esc(lbl)}</span><b>${esc(v)}</b></div>`;
    const hist = STORE.map(i => `<div class="ivrow"><div><b>${esc(i.no)}</b> ${chip(i.status)}<div class="note">${esc(span(i))} · ${esc(s('n'))} ${i.n}</div><div class="ivamt ${i.netC >= 0 ? 'pos' : 'neg'}">${esc(netTxt(i.netC))} : <b>${esc(m(Math.abs(i.netC)))}</b>${i.status === 'paid' ? ` · ${esc(s('payDone', dfmt(i.payAt), L().pm[i.payMode] || i.payMode))}` : ''}</div></div>
      <div class="ivbtns"><button data-iv="pdf" data-id="${esc(i.id)}">⬇️ ${esc(s('invPdf'))}</button><button data-iv="stmt" data-id="${esc(i.id)}">📄 ${esc(s('stmtBtn'))}</button></div></div>`).join('');
    return `<div class="card ivstore"><div class="ivbal"><span>💳 ${esc(s('bal'))}</span><b>${esc(m(ctx.balC()))}</b><p class="note">${esc(s('balS'))}</p></div>
      <h3>${esc(s('cur'))} <span class="note">${esc(span({ wk }))}</span></h3><p class="note">${esc(s('curS'))}</p>
      <div class="ivk">${k(s('sales'), m(cur.salesC))}${k(s('comm') + ' (' + rate + ' %)', m(cur.commC))}${k(s('cash'), m(cur.cashC))}${k(s('elec'), m(cur.elecC))}
        ${k(s('net') + ' — ' + netTxt(cur.netC), m(Math.abs(cur.netC)), 'big ' + (cur.netC >= 0 ? 'pos' : 'neg'))}${k(s('nextS'), dfmt(nextSettle(now)))}</div>
      <p class="note">📅 ${esc(s('nextT', dfmt(nextSettle(now))))}</p>
      <h3>🧾 ${esc(s('history'))}</h3>${hist || `<p class="note">${esc(s('noInv'))}</p>`}
      <p class="note ivnowd">ℹ️ ${esc(s('noWd'))}</p></div>`;
  }
  // notifications du centre de Speed Store (aucune lecture en plus : factures déjà suivies)
  function events() {
    const E = []; STORE.forEach(i => {
      if (i.pubAt) E.push({ id: i.id + ':pub', at: i.pubAt, k: 'inv', txt: s('nInv', i.no) });
      if (i.dueAt && i.status !== 'paid') E.push({ id: i.id + ':due', at: i.dueAt, k: 'inv', txt: s('nDue', i.no) });
      if (i.status === 'paid' && i.payRec) E.push({ id: i.id + ':paid', at: i.payRec, k: 'invp', txt: s('nPaid', i.no) }); });
    return E;
  }

  // ---------- Speed Admin ----------
  function buyerOf(rid) { const r = ctx.restos().find(x => x.id === rid) || {}, p = ctx.priv(rid) || {}; const x = p.resto || {};
    return { name: r.name || x.rn || '', owner: [x.fn, x.ln].filter(Boolean).join(' ') || r.owner || '', zone: ctx.place(r.at) || '', ph: x.ph || r.phone || '' }; }
  const rateAt = rid => rateFn(rid, ctx.restos().find(x => x.id === rid) || {}, ctx.tarifs(), COMMLOG);
  function fresh(inv) { const r = ctx.restos().find(x => x.id === inv.rid) || {};
    return computeInvoice({ rid: inv.rid, wk: inv.wk, orders: ctx.orders(), rateAt: rateAt(inv.rid), adj: inv.adj || [], resto: r, prevC: inv.prevC || 0, prevDueC: inv.prevDueC || 0, wdbackC: inv.wdbackC || 0 }); }
  const loaded = wk => ctx.ordersFrom() <= wk;
  const billing = () => ctx.billing() || {};
  // remboursements à la charge du restaurant pas encore imputés
  const respWait = rid => (ctx.resp() || []).filter(x => x.bearer === 'resto' && x.who === rid && !x.inv);
  async function logged(inv, upd, act, extra = {}) {
    const { ops = [], ...ex } = extra, st = ctx.store(), rev = (inv.rev || 1) + 1, to = upd.status || inv.status, now = Date.now();
    const log = { inv: inv.id, no: inv.no, rid: inv.rid, rev, act, from: inv.status, to, by: ctx.uid(), byName: ctx.name(), at: now, netC: upd.netC ?? inv.netC, ...ex };
    await st.batch([['inv', inv.id, { ...upd, rev, upd: now }], ['invlog', inv.id + '_' + rev, log], ...ops]);
    if (['validated', 'due', 'paid'].includes(to) && to !== inv.status && ctx.push) ctx.push('inv', inv.id);
  }
  // 1re facture d'un restaurant (secours manuel ; même calcul que le service planifié, sur les commandes chargées : 90 jours) :
  // solde antérieur = solde − parts reçues pour la période + parts anciennes pas encore reçues ; commissions en espèces antérieures dues
  async function firstFor(rid, wk, rateAt) {
    const st = ctx.store(); if (st.get) { try { if (await st.get('invprev', rid)) return null; } catch (e) {} }
    const w0 = await st.get('wallets', rid).catch(() => null), bal = (w0 && +w0.bal) || 0;
    const mine = ctx.orders().filter(o => o.rid === rid); let claimed = 0, unclaimedOld = 0;
    for (const o of mine.filter(o => o.paid === 'wallet')) { const t = await st.get('tx', o.id).catch(() => null); if (!t || !t.sh || t.sh[rid] == null) continue;
      if (t.cl && t.cl[rid]) { if ((o.doneAt || 0) >= wk) claimed += +t.sh[rid]; } else if (o.status === 3 && (o.doneAt || 0) < wk) unclaimedOld += +t.sh[rid]; }
    const w1 = await st.get('wallets', rid).catch(() => null); if (((w1 && +w1.bal) || 0) !== bal) return firstFor(rid, wk, rateAt);   // part reçue pendant le calcul : on recommence
    const dueC = mine.filter(o => o.status === 3 && (o.doneAt || 0) < wk && o.paid !== 'wallet' && o.src !== 'store').reduce((a, o) => a + Math.round(C(o.sub) * rateAt(o) / 100), 0);
    const paidC = (ctx.cash() || []).filter(x => x.who === rid && !String(x.id).startsWith('inv_')).reduce((a, x) => a + C(x.amt), 0);
    return { prevC: prevOf(bal, claimed - unclaimedOld), prevDueC: Math.max(0, dueC - paidC), overC: Math.max(0, paidC - dueC) };
  }
  // création (secours manuel ; le service planifié fait la même chose) : jamais deux fois la même facture, anciens soldes une seule fois
  async function generate(wk) {
    const st = ctx.store(), seller = sellerOf(billing()), logo = billing().logo || ''; let made = 0, skip = 0;
    const withOrders = ctx.orders().filter(o => o.rid && !String(o.rid).startsWith('sample') && o.status === 3 && (o.doneAt || 0) >= wk && (o.doneAt || 0) < wk + 7 * DAY).map(o => o.rid);
    const withBal = (ctx.wals() || []).filter(w => (+w.bal || 0) > 0 && ctx.restos().some(r => r.id === w.id)).map(w => w.id);   // restaurants sans commande mais avec un ancien solde
    const rids = [...new Set([...withOrders, ...withBal])];
    for (const rid of rids) {
      const id = invId(wk, rid); if (INV().some(x => x.id === id)) { skip++; continue; }
      if (st.get) { try { if (await st.get('inv', id)) { skip++; continue; } } catch (e) {} }
      const r = ctx.restos().find(x => x.id === rid) || {}, ra = rateAt(rid), first = await firstFor(rid, wk, ra), wds = (ctx.wds() || []).filter(w => w.uid === rid && w.status === 'rejected' && w.inv === '');
      const now = Date.now(), adj = first && first.overC ? [{ amtC: first.overC, why: 'Trop-perçu antérieur (commissions en espèces)', kind: 'over', by: ctx.uid(), at: now }] : []; adj.push(...promoAdj(rid, wk, ctx.orders(), ctx.uid(), now));
      const c = computeInvoice({ rid, wk, orders: ctx.orders(), rateAt: ra, resto: r, prevC: first ? first.prevC : 0, prevDueC: first ? first.prevDueC : 0, wdbackC: first ? 0 : wds.reduce((a, w) => a + (+w.amt || 0), 0), adj });
      if (!c.n && !c.prevC && !c.prevDueC && !c.wdbackC && !c.adjC) continue;
      const inv = { ...c, id, seller, logo, buyer: buyerOf(rid), status: 'pending', pub: false, rev: 1, at: now, upd: now, gen: 'admin', wds: wds.map(w => w.id) };
      try { await st.batch([['inv', id, inv], ['invlog', id + '_1', { inv: id, no: c.no, rid, rev: 1, act: 'gen', from: '', to: 'pending', by: ctx.uid(), byName: ctx.name(), at: now, netC: c.netC }],
        ...(first ? [['invprev', rid, { inv: id, prevC: c.prevC, prevDueC: c.prevDueC, at: now }]] : []), ...wds.map(w => ['wd', w.id, { inv: id }])]); made++; }
      catch (e) { console.warn('inv', e); skip++; }
    }
    return { made, skip, any: rids.length };
  }
  function card(i) {
    const ro = !ctx.can('finance'), isO = open === i.id, f = isO && loaded(i.wk) ? fresh(i) : null, d = f ? verify(i, f) : null, nx = NEXT[i.status] || [];
    const bal = ctx.walC(i.rid), share = shareOf(i), lowBal = share > 0 && bal < share, wait = i.status === 'pending' ? respWait(i.rid) : [], B = busy === i.id;
    return `<div class="card ivcard ${isO ? 'on' : ''}"><div class="ivhead" data-iv="open" data-id="${esc(i.id)}"><div><b>${esc(i.rname || buyerOf(i.rid).name || i.rid)}</b> ${chip(i.status)}<div class="note">${esc(i.no)} · ${esc(span(i))} · ${esc(s('n'))} ${i.n}</div></div>
      <div class="ivamt ${i.netC >= 0 ? 'pos' : 'neg'}"><small>${esc(netTxt(i.netC))}</small><b>${esc(m(Math.abs(i.netC)))}</b></div></div>
      ${isO ? `<div class="ivbody">
        <div class="ivk">${[['sales', i.salesC], ['comm', i.commC], ['cash', i.cashC], ['elec', i.elecC], ['wal', i.walC], ...(i.prevC ? [['prev', i.prevC]] : []), ...(i.prevDueC ? [['prevDue', i.prevDueC]] : []), ...(i.wdbackC ? [['wdback', i.wdbackC]] : []), ['cashComm', i.cashCommC], ['adj', i.adjC]].map(([k, v]) => `<div><span>${esc(s(k))}</span><b>${esc(m(v))}</b></div>`).join('')}</div>
        <p class="note">${esc(s('rates', i.rates && i.rates.length ? i.rates : [i.rate]))}</p>
        <p class="note"><b>${esc(s('check'))} :</b> ${d == null ? esc(s('checkNa')) : d.length ? `<span class="err">${esc(s('checkKo'))} ${d.map(x => esc(x.k + ' ' + m(x.saved) + ' → ' + m(x.now))).join(' · ')}</span>` : esc(s('checkOk'))}</p>
        ${(i.adj || []).length ? `<div class="note">${(i.adj || []).map(a => `• ${esc(a.why)} : ${esc((a.amtC > 0 ? '+' : '−') + m(Math.abs(a.amtC)))} <small>(${esc(a.byName || '')})</small>`).join('<br>')}</div>` : ''}
        ${wait.length ? `<div class="ivwarn">⚠️ ${esc(s('rpWait', wait.length))}${ro ? '' : wait.map(x => `<div>${esc(s('rpLine', x.no || x.oid, x.why))} : <b>${esc(m(x.amtC))}</b> <button data-iv="imp" data-id="${esc(i.id)}" data-rp="${esc(x.id)}" ${B ? 'disabled' : ''}>${esc(s('rpImp'))}</button></div>`).join('')}</div>` : ''}
        ${i.status === 'paid' ? `<p class="ivpaidl">✓ ${esc(s('payDone', dfmt(i.payAt), L().pm[i.payMode] || i.payMode))}${i.payRef ? ' · ' + esc(i.payRef) : ''} · ${esc(i.payByName || '')}</p>${i.fp ? `<p class="note">${esc(s('fp'))} : <code>${esc(i.fp.slice(0, 16))}…</code></p>` : ''}` : ''}
        ${i.dispute && i.status === 'dispute' ? `<p class="err">⚠️ ${esc(i.dispute)}</p>` : ''}
        ${B ? `<p class="note">⏳ ${esc(s('busy'))}</p>` : ''}
        ${ro ? `<div class="acts"><button data-iv="pdf" data-id="${esc(i.id)}">⬇️ ${esc(s('pdf'))}</button></div>` : `<div class="acts">
          ${i.status === 'pending' && d && d.length ? `<button data-iv="recalc" data-id="${esc(i.id)}" ${B ? 'disabled' : ''}>${esc(s('recalc'))}</button>` : ''}
          ${nx.includes('validated') ? `<button class="pri" data-iv="validated" data-id="${esc(i.id)}" ${(d && d.length) || wait.length || B ? 'disabled' : ''}>✓ ${esc(s('validate'))}</button>` : ''}
          ${nx.includes('due') ? `<button class="pri" data-iv="due" data-id="${esc(i.id)}" ${B ? 'disabled' : ''}>${esc(s('toDue'))}</button>` : ''}
          ${nx.includes('paid') ? `<button class="pri" data-iv="payf" data-id="${esc(i.id)}" ${B ? 'disabled' : ''}>💵 ${esc(s('pay'))}</button>` : ''}
          ${nx.includes('pending') ? `<button data-iv="pending" data-id="${esc(i.id)}" ${B ? 'disabled' : ''}>${esc(i.status === 'dispute' ? s('undisp') : s('unvalidate'))}</button>` : ''}
          ${nx.includes('dispute') ? `<button class="txtb" data-iv="dispute" data-id="${esc(i.id)}" ${B ? 'disabled' : ''}>⚠️ ${esc(s('disp'))}</button>` : ''}
          ${i.status === 'pending' ? `<button data-iv="adjf" data-id="${esc(i.id)}">± ${esc(s('adjAdd'))}</button>` : ''}
          <button data-iv="pdf" data-id="${esc(i.id)}">⬇️ ${esc(s('pdf'))}</button><button data-iv="stmt" data-id="${esc(i.id)}">📄 ${esc(s('stmtBtn'))}</button></div>`}
        ${adjF === i.id ? `<div class="ivform"><label><span>${esc(s('adjAmt'))}</span><input type="number" step="any" data-ivf="adjAmt" value="${esc(F.adjAmt || '')}"></label><label><span>${esc(s('adjWhy'))}</span><input maxlength="120" data-ivf="adjWhy" value="${esc(F.adjWhy || '')}"></label><button class="pri" data-iv="adj" data-id="${esc(i.id)}">${esc(s('adjGo'))}</button></div>` : ''}
        ${payF === i.id ? `<div class="ivform"><b>${esc(s('payT'))}</b>${lowBal ? `<p class="err">${esc(s('payLow'))}</p>` : ''}
          <label><span>${esc(s('payMode'))}</span><select data-ivf="payMode">${MODES.map(k => `<option value="${k}" ${(F.payMode || 'cash') === k ? 'selected' : ''}>${esc(L().pm[k])}</option>`).join('')}</select></label>
          <label><span>${esc(s('payRef'))}</span><input maxlength="80" data-ivf="payRef" value="${esc(F.payRef || '')}"></label><label><span>${esc(s('payDate'))}</span><input type="date" data-ivf="payDate" value="${esc(F.payDate || new Date().toISOString().slice(0, 10))}"></label>
          <button class="pri" data-iv="paid" data-id="${esc(i.id)}" ${lowBal || B ? 'disabled' : ''}>${esc(s('payGo'))}</button></div>` : ''}
        <details class="ivlines"><summary>${esc(s('lines'))} (${(i.lines || []).length})</summary><table class="stack"><tbody>${(i.lines || []).map(l => `<tr><td>${esc(dfmt(l.at))}</td><td>${esc(l.no)}</td><td class="n">${esc(m(l.subC))}</td><td class="n">${l.direct ? '—' : esc((l.rate ?? i.rate) + ' %')}</td><td class="n">${esc(m(l.commC))}</td><td>${esc(l.pay === 'wallet' ? s('mWal') : s('mCash'))}${l.direct ? ' · ' + esc(s('dir')) : ''}</td></tr>`).join('')}</tbody></table></details>
        <details class="ivlog" open><summary>${esc(s('hist'))}</summary>${(LOGS[i.id] || []).map(x => `<div class="note">${esc(new Date(x.at).toLocaleString(loc()))} · <b>${esc(L().act[x.act] || x.act)}</b> · ${esc(x.byName || x.by || '')}${x.why ? ' · ' + esc(x.why) : ''}</div>`).join('') || '<div class="note">—</div>'}</details>
      </div>` : ''}</div>`;
  }
  function respHtml() {
    const ro = !ctx.can('finance'), R = (ctx.resp() || []).slice().sort((a, b) => b.at - a.at).slice(0, 30);
    return `<details class="card ivrp" ${rpMsg ? 'open' : ''}><summary>↩️ ${esc(s('rp'))}</summary><p class="note">${esc(s('rpS'))}</p>
      ${ro ? '' : `<div class="ivform"><label><span>${esc(s('rpOrd'))}</span><input data-ivf="rpNo" maxlength="12" value="${esc(F.rpNo || '')}"></label><label><span>${esc(s('rpAmt'))}</span><input type="number" step="any" data-ivf="rpAmt" value="${esc(F.rpAmt || '')}"></label>
        <label><span>${esc(s('rpWho'))}</span><select data-ivf="rpWho">${['speed', 'resto', 'driver'].map(k => `<option value="${k}" ${(F.rpWho || 'speed') === k ? 'selected' : ''}>${esc(L().rpB[k])}</option>`).join('')}</select></label>
        <label><span>${esc(s('rpWhy'))}</span><input data-ivf="rpWhy" maxlength="200" value="${esc(F.rpWhy || '')}"></label><button class="pri" data-iv="rp">${esc(s('rpGo'))}</button>${rpMsg ? `<p class="note" aria-live="polite">${esc(rpMsg)}</p>` : ''}</div>`}
      ${R.map(x => `<div class="note">${noW()} ${esc(x.no || x.oid)} · <b>${esc(m(x.amtC))}</b> · ${esc(L().rpB[x.bearer])} · ${esc(x.why)}${x.bearer === 'resto' ? ' · ' + esc(x.inv ? s('rpDone', (INV().find(v => v.id === x.inv) || {}).no || x.inv) : s('rpPend')) : ''}</div>`).join('')}</details>`;
  }
  function adminHtml() {
    watchAdmin();
    const ro = !ctx.can('finance'), w0 = weekStart(Date.now()), last = w0 - 7 * DAY, ALL = INV();
    const L0 = ALL.filter(i => (flt === 'all' ? i.status !== 'paid' || i.wk === hwk : flt === 'hist' ? i.wk === hwk : i.status === flt)), cnt = st => OPEN.filter(i => i.status === st).length;
    const weeks = Array.from({ length: 12 }, (_, k) => last - k * 7 * DAY);
    return `<section class="apanel ivadm"><p class="note">${esc(s('auto'))}</p>
      ${ro ? '' : `<div class="acts"><button class="pri" data-iv="gen" data-wk="${last}" ${busy === 'gen' ? 'disabled' : ''}>${esc(s('genWk', s('from', dfmt(last), dfmt(last + 6 * DAY))))}</button></div>`}
      ${msg ? `<p class="note" aria-live="polite">${esc(msg)}</p>` : ''}
      <div class="fchips">${['all', 'pending', 'validated', 'due', 'dispute'].map(k => `<button data-iv="flt" data-k="${k}" class="${flt === k ? 'on' : ''}">${esc(k === 'all' ? s('all') : L().st[k])}${k === 'all' ? '' : ' · ' + cnt(k)}</button>`).join('')}
        <label class="ivwk">${esc(s('hist2'))} <select data-iv="hwk"><option value="">—</option>${weeks.map(w => `<option value="${w}" ${hwk === w ? 'selected' : ''}>${esc(dfmt(w))}</option>`).join('')}</select></label></div>
      ${L0.length ? L0.map(card).join('') : `<div class="empty">${esc(s('none'))}</div>`}
      ${respHtml()}</section>`;
  }
  // ---------- Speed Admin › Coordonnées de Speed (sans toucher au code) ----------
  function companyHtml() {
    const ro = !(ctx.can('finance') || ctx.can('settings')), b = billing(), sel = sellerOf(b), lg = logoTmp ? logoTmp.d : b.logo ? LOGO[b.logo] : null;
    if (b.logo && !LOGO[b.logo]) logoSrc(b.logo).then(() => ctx.rerender());
    const f = (k, l) => `<label><span>${esc(s(l))}</span><input maxlength="120" data-ivc="${k}" value="${esc(F['c_' + k] ?? (b[k] != null ? b[k] : sel[k]) ?? '')}" ${ro ? 'disabled' : ''}></label>`;
    return `<section class="apanel ivco"><p class="note">${esc(s('coS'))}</p>
      <div class="ivcol"><img src="${esc(lg || 'icons/icon-192.png')}" alt="" width="72" height="72">${ro ? '' : `<label class="btn"><input type="file" accept="image/png,image/jpeg,image/webp" data-iv="logo" hidden>🖼️ ${esc(s('coLogo'))}</label>`}${logoTmp ? `<span class="note">${esc(s('coLogoOk'))}</span>` : ''}</div>
      ${f('name', 'cName')}${f('legal', 'coLegal')}${f('addr', 'cAddr')}${f('city', 'coCity')}${f('ph', 'cPh')}${f('em', 'cMail')}${f('web', 'coWeb')}${f('tid', 'cId')}${f('reg', 'coReg')}
      ${ro ? '' : `<button class="pri" data-iv="csave">${esc(s('cSave'))}</button>`}${msg && msg === s('cSaved') ? `<p class="note">${esc(msg)}</p>` : ''}</section>`;
  }
  async function readLogo(file) {
    const url = await new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = ko; r.readAsDataURL(file); });
    const img = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = url; });
    const k = Math.min(1, 256 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); const d = c.toDataURL('image/png'); if (d.length > 290000) throw new Error('big');
    const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(d)))].map(x => x.toString(16).padStart(2, '0')).join('').slice(0, 40);
    return { h, d };
  }

  const val = k => { const e = document.querySelector(`[data-ivf="${k}"]`); return String(e ? e.value : F[k] || '').trim(); };
  const keepF = e => { const i = e.target.closest && e.target.closest('[data-ivf]'); if (i) F[i.dataset.ivf] = i.value; const c = e.target.closest && e.target.closest('[data-ivc]'); if (c) F['c_' + c.dataset.ivc] = c.value; };
  document.addEventListener('input', keepF);
  document.addEventListener('change', async e => { keepF(e);
    const h = e.target.closest && e.target.closest('select[data-iv="hwk"]'); if (h) { if (h.value) { watchHist(+h.value); flt = 'hist'; } else { hwk = null; HIST = []; flt = 'all'; } return ctx.rerender(); }
    const lf = e.target.closest && e.target.closest('input[data-iv="logo"]'); if (lf && lf.files && lf.files[0]) { try { logoTmp = await readLogo(lf.files[0]); LOGO[logoTmp.h] = logoTmp.d; } catch (x) { alert(s('coBig')); } ctx.rerender(); } });
  // relit la facture après une coupure : l'opération a-t-elle été enregistrée ?
  async function reread(id) { try { return await ctx.store().get('inv', id); } catch (e) { return null; } }
  async function act(a, b) {
    const id = b.dataset.id, inv = INV().find(x => x.id === id) || STORE.find(x => x.id === id);
    if (a === 'pdf') { if (inv) pdf(inv, b); return; }
    if (a === 'stmt') { if (inv) pdf(inv, b, { stmt: true }); return; }
    if (a === 'open') { open = open === id ? null : id; payF = adjF = null; watchLog(open); return ctx.rerender(); }
    if (a === 'flt') { flt = b.dataset.k; return ctx.rerender(); }
    if (a === 'csave') {
      if (!(ctx.can('finance') || ctx.can('settings'))) return; const d = {}; SELK.forEach(k => { const i = document.querySelector(`[data-ivc="${k}"]`); if (i) d[k] = i.value.trim().slice(0, 120); });
      try { if (logoTmp) { await ctx.store().put('brand', logoTmp.h, { d: logoTmp.d, at: Date.now() }, 'set').catch(() => {}); d.logo = logoTmp.h; }
        await ctx.store().put('config', 'billing', { ...d, at: Date.now(), by: ctx.uid() }, 'set'); logoTmp = null; F = {}; msg = s('cSaved'); } catch (x) { alert(s('err')); }
      return ctx.rerender();
    }
    if (!ctx.can('finance')) return;
    if (a === 'rp') return refund();
    if (busy) return;
    try {
      if (a === 'gen') { busy = 'gen'; ctx.rerender(); const r = await generate(+b.dataset.wk); msg = r.any ? s('genOk', r.made, r.skip) : s('genNone'); busy = ''; return ctx.rerender(); }
      if (!inv) return;
      if (a === 'payf') { payF = payF === id ? null : id; adjF = null; F = {}; return ctx.rerender(); }
      if (a === 'adjf') { adjF = adjF === id ? null : id; payF = null; F = {}; return ctx.rerender(); }
      busy = id; ctx.rerender();
      if (a === 'recalc' && inv.status === 'pending') { const f = fresh(inv);
        await logged(inv, { n: f.n, salesC: f.salesC, commC: f.commC, directC: f.directC, nDirect: f.nDirect, cashC: f.cashC, elecC: f.elecC, walC: f.walC, cashCommC: f.cashCommC, adj: f.adj, adjC: f.adjC, netC: f.netC, lines: f.lines, rate: f.rate, rates: f.rates,
          seller: sellerOf(billing()), logo: billing().logo || '' }, 'recalc'); }
      else if (a === 'adj' && inv.status === 'pending') {
        const amtC = Math.round(+String(val('adjAmt')).replace(',', '.') * 100) || 0, why = val('adjWhy').slice(0, 120);
        if (!amtC || why.length < 3) { alert(s('adjBad')); busy = ''; return ctx.rerender(); }
        const adj = [...(inv.adj || []), { amtC, why, by: ctx.uid(), byName: ctx.name(), at: Date.now() }], adjC = adj.reduce((x, y) => x + y.amtC, 0);
        await logged(inv, { adj, adjC, netC: netOf({ ...inv, adjC }) }, 'adj', { why, amtC }); adjF = null; F = {}; }
      else if (a === 'imp' && inv.status === 'pending') {
        const x = respWait(inv.rid).find(r => r.id === b.dataset.rp); if (!x) { busy = ''; return ctx.rerender(); }
        const adj = [...(inv.adj || []), { amtC: -x.amtC, why: s('rpLine', x.no || x.oid, x.why), why0: x.why, no: x.no || x.oid, kind: 'refund', rp: x.id, oid: x.oid, by: ctx.uid(), byName: ctx.name(), at: Date.now() }], adjC = adj.reduce((p, y) => p + y.amtC, 0);
        await logged(inv, { adj, adjC, netC: netOf({ ...inv, adjC }) }, 'adj', { why: x.why, amtC: -x.amtC, ops: [['refresp', x.id, { inv: inv.id, invAt: Date.now() }]] }); }
      else if (['validated', 'due', 'pending'].includes(a) && (NEXT[inv.status] || []).includes(a)) {
        if (a === 'validated' && respWait(inv.rid).length) { busy = ''; return ctx.rerender(); }
        const now = Date.now(), up = { status: a, pub: !!inv.pub || a === 'validated' || a === 'due' };
        if (a === 'validated') { up.valAt = now; up.valBy = ctx.uid(); up.valByName = ctx.name(); if (!inv.pubAt) up.pubAt = now; }
        if (a === 'due') up.dueAt = now;
        await logged(inv, up, a); }
      else if (a === 'dispute' && (NEXT[inv.status] || []).includes('dispute')) { const w = (prompt(s('why')) || '').trim().slice(0, 200); if (w.length >= 3) await logged(inv, { status: 'dispute', dispute: w }, 'dispute', { why: w }); }
      else if (a === 'paid' && inv.status === 'due') {
        const mode = val('payMode') || 'cash', ref = val('payRef').slice(0, 80), dt = val('payDate'); if (!MODES.includes(mode) || !dt) { busy = ''; return ctx.rerender(); }
        if (!confirm(s('payAsk', inv.no))) { busy = ''; return ctx.rerender(); }
        const now = Date.now(), payAt = new Date(dt + 'T12:00:00Z').getTime() - TZ, ops = [], share = shareOf(inv), cdue = cashDueOf(inv);
        if (share > 0) { const bal = await ctx.walFresh(inv.rid); if (bal < share) { alert(s('payLow')); busy = ''; return ctx.rerender(); } ops.push(['wallets', inv.rid, { bal: bal - share, op: 'inv', ref: inv.id, at: now }]); }
        if (cdue > 0) ops.push(['cashset', 'inv_' + inv.id, { who: inv.rid, kind: 'r', name: inv.rname || '', amt: cdue / 100, exp: cdue / 100, gap: false, ref: inv.no, st: 'recorded', inv: inv.id, by: ctx.uid(), byName: ctx.name(), at: now }]);
        const pay = { status: 'paid', paidC: inv.netC, payAt, payRec: now, payMode: mode, payRef: ref, payBy: ctx.uid(), payByName: ctx.name() };
        pay.fp = await fingerprint({ ...inv, ...pay });
        await logged(inv, pay, 'paid', { mode, ref, fp: pay.fp, ops });
        payF = null; F = {};
      }
    } catch (e) {
      console.warn('inv', e);
      // coupure ou opération concurrente : on relit l'état réel avant de dire quoi que ce soit
      const now = await reread(id); alert(now && inv && now.rev !== inv.rev ? s('already') : s('retry'));
    }
    busy = ''; ctx.rerender();
  }
  async function refund() {
    const no = val('rpNo').replace(/^#|^n°\s*/i, ''), amtC = Math.round(+String(val('rpAmt')).replace(',', '.') * 100) || 0, who = val('rpWho') || 'speed', why = val('rpWhy').slice(0, 200);
    const o = ctx.orders().find(x => String(x.no) === no || x.id === no);
    if (!o || !(amtC > 0) || amtC > Math.round((+o.total || 0) * 100) + 1 || why.length < 3) { rpMsg = s('rpBad'); return ctx.rerender(); }
    if ((ctx.resp() || []).some(x => x.oid === o.id)) { rpMsg = s('rpDup'); return ctx.rerender(); }
    const w = who === 'resto' ? o.rid || '' : who === 'driver' ? o.pid || '' : '';
    if (who !== 'speed' && !w) { rpMsg = s('rpNoDrv'); return ctx.rerender(); }
    try { await ctx.store().put('refresp', 'rp_' + o.id, { oid: o.id, no: String(o.no || ''), amtC, bearer: who, who: w, why, inv: '', by: ctx.uid(), byName: ctx.name(), at: Date.now() }, 'set'); F = {}; rpMsg = '✓'; }
    catch (e) { rpMsg = s('err'); }
    ctx.rerender();
  }
  document.addEventListener('click', e => { const b = e.target.closest('[data-iv]'); if (!b || b.tagName === 'SELECT' || b.type === 'file') return; act(b.dataset.iv, b); });
  return { startAdmin: watchAdmin, t: s, storeHtml, adminHtml, companyHtml, events, list: () => OPEN, pdf, docHtml, generate,
    key: () => STORE.map(i => i.id + i.rev + i.status).join() + OPEN.length + flt + open + payF + adjF + msg + busy };
}
