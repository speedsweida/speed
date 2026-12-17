// Speed Fleet : les propriétaires de flotte gèrent leurs chauffeurs et véhicules (comme Uber Fleet).
import { baseLayers, carIcon } from './maps.js?v=__V__';
import { fleetSvc } from './fleetsvc.js?v=__V__';
// - inscription (compte « fleet »), validation par l'admin
// - code d'invitation : le chauffeur le tape dans Speed Driver pour rejoindre la flotte
// - tableau de bord : chauffeurs (en ligne, position, course en cours), gains, véhicules, relevés hebdomadaires PDF
const TX = {
  fr: {
    hdWk: 'Cette semaine', hdTrips: 'Total des courses', hdRev: 'Revenus', hdDaily: 'Courses par jour', hdBest: 'Meilleur chauffeur', hdDays: ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'], 
    kick: 'Speed Fleet · Propriétaires de flotte', h1: 'Gérez votre flotte avec Speed', lead: 'Vous avez plusieurs véhicules ? Inscrivez votre flotte, invitez vos chauffeurs et suivez leurs courses, leurs gains et leurs véhicules en direct.',
    p1: ['👥', 'Vos chauffeurs', 'Invitez-les avec votre code : ils rejoignent votre flotte depuis Speed Driver.'], p2: ['📍', 'En direct', 'Qui est en ligne, où, et quelle course est en cours.'], p3: ['🚗', 'Vos véhicules', 'Ajoutez vos véhicules et attribuez-les à vos chauffeurs.'], p4: ['📄', 'Relevés', 'Chaque semaine, les gains de chaque chauffeur et de toute la flotte, en PDF.'],
    regT: 'Inscrire ma flotte', fn: 'Prénom', ln: 'Nom', co: 'Nom de la flotte / entreprise', ph: 'Téléphone', nv: 'Nombre de véhicules', go: 'Envoyer ma demande', req: 'Remplissez tous les champs.', errAcc: 'ce compte est peut-être déjà utilisé sur une autre plateforme Speed : déconnectez-vous et créez un compte avec un autre e-mail ou numéro.',
    pendT: 'Demande envoyée', pendS: 'Speed vérifie votre flotte. Votre tableau de bord s’ouvre dès la validation.', rejT: 'Flotte non validée', rejS: 'Contactez le support Speed.',
    tabs: ['Aperçu', 'Chauffeurs', 'Carte', 'Véhicules', 'Relevés', 'Comptes', 'Rapports', 'Équipe'],
    kOn: 'En ligne', kDr: 'Chauffeurs', kTd: 'Courses aujourd’hui', kTdE: 'Gains aujourd’hui', kWk: 'Gains cette semaine',
    code: 'Code d’invitation', codeS: 'Donnez ce code à vos chauffeurs : dans Speed Driver › Profil › Flotte, ils le tapent pour rejoindre votre flotte.', codeNew: 'Créer un code', codeRe: 'Nouveau code', copy: 'Copier', copied: 'Copié', revT: (n, a) => `${n} avis clients · ${a} ★`,
    none: 'Aucun chauffeur pour le moment. Partagez votre code d’invitation.', on: 'en ligne', off: 'hors ligne', busy: 'en course', st: { pending: 'en attente de validation', approved: 'validé', suspended: 'suspendu', rejected: 'refusé' },
    veh: 'Véhicule', noVeh: '— aucun —', rm: 'Retirer de la flotte', rmQ: 'Retirer ce chauffeur de votre flotte ?', cur: 'Course en cours', today: 'aujourd’hui', week: 'semaine',
    vAdd: 'Ajouter le véhicule', vPlate: 'Plaque', vModel: 'Marque / modèle', vType: 'Type', vTypes: ['Voiture', 'Moto', 'Camionnette', 'Camion', 'Vélo'], vNone: 'Aucun véhicule.', vDel: 'Supprimer', vWho: 'Chauffeur',
    mapNone: 'Aucun chauffeur en ligne avec une position.', out: 'Se déconnecter', dl: 'Télécharger Speed Fleet', dlN: 'Android, Huawei compris · ou utilisez cette page directement'
  },
  ar: {
    hdWk: 'هذا الأسبوع', hdTrips: 'إجمالي الرحلات', hdRev: 'الإيرادات', hdDaily: 'الرحلات اليومية', hdBest: 'أفضل السائقين', hdDays: ['أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'], 
    kick: 'Speed Fleet · أصحاب الأساطيل', h1: 'أدر أسطولك مع Speed', lead: 'لديك عدة مركبات؟ سجّل أسطولك، ادعُ سائقيك وتابع رحلاتهم وأرباحهم ومركباتهم مباشرة.',
    p1: ['👥', 'سائقوك', 'ادعُهم برمزك: ينضمون إلى أسطولك من تطبيق Speed Driver.'], p2: ['📍', 'مباشرة', 'من المتصل، أين، وما الرحلة الجارية.'], p3: ['🚗', 'مركباتك', 'أضف مركباتك ووزّعها على سائقيك.'], p4: ['📄', 'كشوف', 'كل أسبوع أرباح كل سائق وكل الأسطول في PDF.'],
    regT: 'تسجيل أسطولي', fn: 'الاسم', ln: 'الكنية', co: 'اسم الأسطول / الشركة', ph: 'الهاتف', nv: 'عدد المركبات', go: 'إرسال الطلب', req: 'املأ كل الحقول.', errAcc: 'ربما هذا الحساب مستخدم في منصة Speed أخرى: سجّل الخروج وأنشئ حساباً ببريد أو رقم آخر.',
    pendT: 'تم إرسال الطلب', pendS: 'تتحقق Speed من أسطولك. تُفتح لوحة التحكم بعد الموافقة.', rejT: 'لم تتم الموافقة على الأسطول', rejS: 'تواصل مع دعم Speed.',
    tabs: ['نظرة عامة', 'السائقون', 'الخريطة', 'المركبات', 'الكشوف', 'الحسابات', 'التقارير', 'الفريق'],
    kOn: 'متصل', kDr: 'السائقون', kTd: 'رحلات اليوم', kTdE: 'أرباح اليوم', kWk: 'أرباح هذا الأسبوع',
    code: 'رمز الدعوة', codeS: 'أعطِ هذا الرمز لسائقيك: في Speed Driver › الملف › الأسطول يكتبونه للانضمام.', codeNew: 'إنشاء رمز', codeRe: 'رمز جديد', copy: 'نسخ', copied: 'تم النسخ', revT: (n, a) => `${n} تقييمات · ${a} ★`,
    none: 'لا يوجد سائقون بعد. شارك رمز الدعوة.', on: 'متصل', off: 'غير متصل', busy: 'في رحلة', st: { pending: 'بانتظار الموافقة', approved: 'موافق عليه', suspended: 'موقوف', rejected: 'مرفوض' },
    veh: 'المركبة', noVeh: '— لا شيء —', rm: 'إزالة من الأسطول', rmQ: 'إزالة هذا السائق من أسطولك؟', cur: 'رحلة جارية', today: 'اليوم', week: 'الأسبوع',
    vAdd: 'إضافة المركبة', vPlate: 'اللوحة', vModel: 'الماركة / الطراز', vType: 'النوع', vTypes: ['سيارة', 'دراجة نارية', 'فان', 'شاحنة', 'دراجة'], vNone: 'لا توجد مركبات.', vDel: 'حذف', vWho: 'السائق',
    mapNone: 'لا يوجد سائق متصل مع موقع.', out: 'تسجيل الخروج', dl: 'تحميل Speed Fleet', dlN: 'أندرويد، يعمل على هواوي · أو استخدم هذه الصفحة مباشرة'
  },
  en: {
    hdWk: 'This week', hdTrips: 'Total trips', hdRev: 'Revenue', hdDaily: 'Daily trips', hdBest: 'Top driver', hdDays: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], 
    kick: 'Speed Fleet · Fleet owners', h1: 'Manage your fleet with Speed', lead: 'Several vehicles? Register your fleet, invite your drivers and follow their trips, earnings and vehicles live.',
    p1: ['👥', 'Your drivers', 'Invite them with your code: they join your fleet from Speed Driver.'], p2: ['📍', 'Live', 'Who is online, where, and which trip is in progress.'], p3: ['🚗', 'Your vehicles', 'Add your vehicles and assign them to your drivers.'], p4: ['📄', 'Statements', 'Every week, earnings per driver and for the whole fleet, as PDF.'],
    regT: 'Register my fleet', fn: 'First name', ln: 'Last name', co: 'Fleet / company name', ph: 'Phone', nv: 'Number of vehicles', go: 'Send my request', req: 'Fill in all fields.', errAcc: 'this account may already be used on another Speed platform: sign out and create an account with another e-mail or number.',
    pendT: 'Request sent', pendS: 'Speed is checking your fleet. Your dashboard opens once approved.', rejT: 'Fleet not approved', rejS: 'Contact Speed support.',
    tabs: ['Overview', 'Drivers', 'Map', 'Vehicles', 'Statements', 'Accounts', 'Reports', 'Team'],
    kOn: 'Online', kDr: 'Drivers', kTd: 'Trips today', kTdE: 'Earnings today', kWk: 'Earnings this week',
    code: 'Invitation code', codeS: 'Give this code to your drivers: in Speed Driver › Profile › Fleet they type it to join your fleet.', codeNew: 'Create a code', codeRe: 'New code', copy: 'Copy', copied: 'Copied', revT: (n, a) => `${n} client reviews · ${a} ★`,
    none: 'No drivers yet. Share your invitation code.', on: 'online', off: 'offline', busy: 'on a trip', st: { pending: 'awaiting approval', approved: 'approved', suspended: 'suspended', rejected: 'refused' },
    veh: 'Vehicle', noVeh: '— none —', rm: 'Remove from fleet', rmQ: 'Remove this driver from your fleet?', cur: 'Trip in progress', today: 'today', week: 'week',
    vAdd: 'Add vehicle', vPlate: 'Plate', vModel: 'Make / model', vType: 'Type', vTypes: ['Car', 'Motorbike', 'Van', 'Truck', 'Bicycle'], vNone: 'No vehicles.', vDel: 'Delete', vWho: 'Driver',
    mapNone: 'No online driver with a position.', out: 'Sign out', dl: 'Download Speed Fleet', dlN: 'Android, Huawei included · or use this page directly'
  }
};
Object.assign(TX.fr, { cta: 'Inscrire ma flotte', how: 'Comment ça marche', steps: [['Inscrivez votre flotte', 'Créez votre compte et décrivez votre flotte en 2 minutes.'], ['Speed valide', 'Notre équipe vérifie votre demande, en général sous 24 h.'], ['Invitez vos chauffeurs', 'Partagez votre code : ils rejoignent la flotte depuis Speed Driver.']], feat: 'Tout pour gérer votre flotte',
  regS: 'Étape 2 sur 3 : les informations de votre flotte.', authS: 'Étape 1 sur 3 : créez votre compte ou connectez-vous.', pSteps: ['Demande envoyée', 'Vérification par Speed', 'Accès au tableau de bord'], sum: 'Votre demande', share: 'Partager sur WhatsApp', shareMsg: (n, c) => `Rejoignez ma flotte ${n} sur Speed : ouvrez Speed Driver › Profil › Flotte et tapez le code ${c}`,
  topT: 'Activité des chauffeurs aujourd’hui', noTrip: 'Aucune course terminée aujourd’hui.', trips: n => `${n} course${n > 1 ? 's' : ''}`, kVeh: 'Véhicules', vList: 'Vos véhicules', vNew: 'Nouveau véhicule', menu: 'Menu' });
Object.assign(TX.ar, { cta: 'سجّل أسطولك', how: 'كيف يعمل', steps: [['سجّل أسطولك', 'أنشئ حسابك وصِف أسطولك في دقيقتين.'], ['توثيق Speed', 'يتحقق فريقنا من طلبك، عادة خلال 24 ساعة.'], ['ادعُ سائقيك', 'شارك رمزك: ينضمون إلى الأسطول من Speed Driver.']], feat: 'كل ما تحتاجه لإدارة أسطولك',
  regS: 'الخطوة 2 من 3: معلومات أسطولك.', authS: 'الخطوة 1 من 3: أنشئ حسابك أو سجّل الدخول.', pSteps: ['تم إرسال الطلب', 'تحقق Speed', 'الدخول إلى لوحة التحكم'], sum: 'طلبك', share: 'مشاركة عبر واتساب', shareMsg: (n, c) => `انضم إلى أسطولي ${n} على Speed: افتح Speed Driver › الملف › الأسطول واكتب الرمز ${c}`,
  topT: 'نشاط السائقين اليوم', noTrip: 'لا توجد رحلات منجزة اليوم.', trips: n => `${n} رحلة`, kVeh: 'المركبات', vList: 'مركباتك', vNew: 'مركبة جديدة', menu: 'القائمة' });
Object.assign(TX.en, { cta: 'Register my fleet', how: 'How it works', steps: [['Register your fleet', 'Create your account and describe your fleet in 2 minutes.'], ['Speed approves', 'Our team checks your request, usually within 24 h.'], ['Invite your drivers', 'Share your code: they join the fleet from Speed Driver.']], feat: 'Everything to run your fleet',
  regS: 'Step 2 of 3: your fleet details.', authS: 'Step 1 of 3: create your account or sign in.', pSteps: ['Request sent', 'Checked by Speed', 'Dashboard access'], sum: 'Your request', share: 'Share on WhatsApp', shareMsg: (n, c) => `Join my fleet ${n} on Speed: open Speed Driver › Profile › Fleet and type the code ${c}`,
  topT: 'Driver activity today', noTrip: 'No completed trip today.', trips: n => `${n} trip${n > 1 ? 's' : ''}`, kVeh: 'Vehicles', vList: 'Your vehicles', vNew: 'New vehicle', menu: 'Menu' });
const PXT = {
  fr: { staffNo: 'Le code d’invitation des chauffeurs est géré par le propriétaire de la flotte.', jT: 'Employé d’une flotte ?', jS: 'Le propriétaire vous a donné un code à 8 caractères : tapez-le ici (au lieu d’inscrire une flotte).', jB: 'Rejoindre', jBad: 'Code inconnu, expiré ou déjà utilisé.',
    cT: 'Contrat', cTs: ['Commission (%)', 'Location du véhicule', 'Salaire'], cV: ['Part propriétaire (%)', 'Loyer par semaine', 'Salaire par mois'], cS: 'Début',
    per: ['Cette semaine', 'Ce mois', '30 jours', 'Tout'], cashL: 'Espèces encaissées', dueL: 'Commission Speed (espèces)', kTrips: 'Courses terminées', kCanc: 'Annulées',
    rT: 'Rapport de la flotte', pT: 'Performances des chauffeurs', pdf: 'Rapport PDF', xls: 'Rapport Excel', dueN: 'Commission Speed (espèces) : ce que les chauffeurs doivent reverser à Speed sur les courses payées en espèces (les courses payées avec le solde sont réglées automatiquement).',
    docN: 'Documents des chauffeurs : vérifiés par Speed et visibles seulement par le chauffeur et l’équipe Speed (le statut « validé » le confirme). Documents des véhicules : onglet Comptes.',
    cols: ['Chauffeur', 'Courses', 'Annulées', 'Note', 'Heures', 'Gains / h', 'km', 'Gains nets', 'Part propriétaire', 'Espèces', 'Dû à Speed', 'Statut'],
    lT: 'Journal d’activité', lS: 'Toutes les actions du propriétaire et des employés (non modifiable).', lNone: 'Aucune action enregistrée.', lMore: 'Plus ancien',
    ev: { 'drv-rm': 'Chauffeur retiré', 'veh-add': 'Véhicule ajouté', 'veh-del': 'Véhicule supprimé', 'veh-set': 'Véhicule attribué', hmax: 'Limite d’heures', share: 'Part par défaut', 'exp-add': 'Dépense ajoutée', 'exp-del': 'Dépense supprimée', contract: 'Contrat', inv: 'Invitation employé', 'inv-del': 'Invitation annulée', 'staff-rm': 'Employé retiré', 'staff-perm': 'Droits changés', code: 'Code chauffeurs' },
    tT: 'Employés de la flotte', tS: 'Invitez un employé : il crée son compte dans Speed Fleet et tape le code. Il ne voit que ce que vous cochez et ne peut jamais changer ses droits.', tName: 'Nom de l’employé', tInv: 'Créer le code d’invitation', tReq: 'Nom et au moins un droit.', tCode: c => `Code à donner : ${c} (valable 7 jours, une seule fois)`, tPend: 'Invitations en attente', tUntil: 'jusqu’au', tList: 'Employés', tNone: 'Aucun employé.', tRm: 'Retirer', sRmQ: 'Retirer cet employé ?',
    pm: { drivers: 'Chauffeurs', map: 'Carte', vehicles: 'Véhicules', accounts: 'Comptes et rapports' } },
  ar: { staffNo: 'رمز دعوة السائقين يديره صاحب الأسطول.', jT: 'موظف في أسطول؟', jS: 'أعطاك صاحب الأسطول رمزاً من 8 أحرف: اكتبه هنا (بدلاً من تسجيل أسطول).', jB: 'انضمام', jBad: 'رمز غير معروف أو منتهٍ أو مستخدم.',
    cT: 'العقد', cTs: ['عمولة (%)', 'تأجير المركبة', 'راتب'], cV: ['حصة المالك (%)', 'الإيجار أسبوعياً', 'الراتب شهرياً'], cS: 'البداية',
    per: ['هذا الأسبوع', 'هذا الشهر', '30 يوماً', 'الكل'], cashL: 'النقد المحصّل', dueL: 'عمولة Speed (نقداً)', kTrips: 'رحلات منجزة', kCanc: 'ملغاة',
    rT: 'تقرير الأسطول', pT: 'أداء السائقين', pdf: 'تقرير PDF', xls: 'تقرير Excel', dueN: 'عمولة Speed (نقداً): ما يجب على السائقين دفعه لـ Speed عن الرحلات المدفوعة نقداً (الرحلات المدفوعة من الرصيد تُسوّى تلقائياً).',
    docN: 'وثائق السائقين: تتحقق منها Speed ولا يراها إلا السائق وفريق Speed (حالة «موافق عليه» تؤكد ذلك). وثائق المركبات: تبويب الحسابات.',
    cols: ['السائق', 'الرحلات', 'ملغاة', 'التقييم', 'الساعات', 'الربح / ساعة', 'كم', 'صافي الأرباح', 'حصة المالك', 'نقداً', 'المستحق لـ Speed', 'الحالة'],
    lT: 'سجل النشاط', lS: 'كل إجراءات المالك والموظفين (غير قابل للتعديل).', lNone: 'لا توجد إجراءات مسجلة.', lMore: 'الأقدم',
    ev: { 'drv-rm': 'إزالة سائق', 'veh-add': 'إضافة مركبة', 'veh-del': 'حذف مركبة', 'veh-set': 'تخصيص مركبة', hmax: 'حد الساعات', share: 'الحصة الافتراضية', 'exp-add': 'إضافة مصروف', 'exp-del': 'حذف مصروف', contract: 'عقد', inv: 'دعوة موظف', 'inv-del': 'إلغاء دعوة', 'staff-rm': 'إزالة موظف', 'staff-perm': 'تغيير الصلاحيات', code: 'رمز السائقين' },
    tT: 'موظفو الأسطول', tS: 'ادعُ موظفاً: ينشئ حسابه في Speed Fleet ويكتب الرمز. لا يرى إلا ما تختاره ولا يستطيع تغيير صلاحياته أبداً.', tName: 'اسم الموظف', tInv: 'إنشاء رمز الدعوة', tReq: 'الاسم وصلاحية واحدة على الأقل.', tCode: c => `الرمز: ${c} (صالح 7 أيام، لمرة واحدة)`, tPend: 'دعوات معلّقة', tUntil: 'حتى', tList: 'الموظفون', tNone: 'لا يوجد موظفون.', tRm: 'إزالة', sRmQ: 'إزالة هذا الموظف؟',
    pm: { drivers: 'السائقون', map: 'الخريطة', vehicles: 'المركبات', accounts: 'الحسابات والتقارير' } },
  en: { staffNo: 'The drivers’ invitation code is managed by the fleet owner.', jT: 'Fleet employee?', jS: 'The owner gave you an 8-character code: type it here (instead of registering a fleet).', jB: 'Join', jBad: 'Unknown, expired or already used code.',
    cT: 'Contract', cTs: ['Commission (%)', 'Vehicle rental', 'Salary'], cV: ['Owner share (%)', 'Rent per week', 'Salary per month'], cS: 'Start',
    per: ['This week', 'This month', '30 days', 'All'], cashL: 'Cash collected', dueL: 'Speed commission (cash)', kTrips: 'Completed trips', kCanc: 'Cancelled',
    rT: 'Fleet report', pT: 'Driver performance', pdf: 'PDF report', xls: 'Excel report', dueN: 'Speed commission (cash): what drivers must pay Speed for trips paid in cash (trips paid with the balance are settled automatically).',
    docN: 'Driver documents: checked by Speed and visible only to the driver and the Speed team (the “approved” status confirms it). Vehicle documents: Accounts tab.',
    cols: ['Driver', 'Trips', 'Cancelled', 'Rating', 'Hours', 'Earnings / h', 'km', 'Net earnings', 'Owner share', 'Cash', 'Due to Speed', 'Status'],
    lT: 'Activity log', lS: 'Every action by the owner and employees (cannot be changed).', lNone: 'No action recorded.', lMore: 'Older',
    ev: { 'drv-rm': 'Driver removed', 'veh-add': 'Vehicle added', 'veh-del': 'Vehicle deleted', 'veh-set': 'Vehicle assigned', hmax: 'Hours limit', share: 'Default share', 'exp-add': 'Expense added', 'exp-del': 'Expense deleted', contract: 'Contract', inv: 'Employee invitation', 'inv-del': 'Invitation cancelled', 'staff-rm': 'Employee removed', 'staff-perm': 'Rights changed', code: 'Drivers code' },
    tT: 'Fleet employees', tS: 'Invite an employee: they create their account in Speed Fleet and type the code. They only see what you tick and can never change their own rights.', tName: 'Employee name', tInv: 'Create invitation code', tReq: 'A name and at least one right.', tCode: c => `Code to give: ${c} (valid 7 days, single use)`, tPend: 'Pending invitations', tUntil: 'until', tList: 'Employees', tNone: 'No employees.', tRm: 'Remove', sRmQ: 'Remove this employee?',
    pm: { drivers: 'Drivers', map: 'Map', vehicles: 'Vehicles', accounts: 'Accounts & reports' } }
};
const px = (k, ...x) => { const L = (typeof __fl === 'function' ? __fl() : 'fr'); const v = (PXT[L] || PXT.fr)[k] ?? PXT.fr[k]; return typeof v === 'function' ? v(...x) : v; };
let __fl = null;
// icônes au trait
const FI = { users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18.5 14.5c1.6.8 2.6 2.6 3 5.5"/>', pin: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  car: '<path d="M5 17h14M6 17l1.5-6h9L18 17"/><circle cx="8" cy="18.5" r="1.5"/><circle cx="16" cy="18.5" r="1.5"/><path d="M9 11l1-3h4l1 3"/>', doc: '<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4M10 12h5M10 16h5"/>', grid: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  map: '<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>', check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3M15 8l2 2"/>', out: '<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10"/>' };
const fi = (k, s) => `<svg class="fico" viewBox="0 0 24 24" width="${s || 22}" height="${s || 22}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${FI[k] || ''}</svg>`;
const CODEA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const fleetCode = () => [...crypto.getRandomValues(new Uint32Array(6))].map(x => CODEA[x % CODEA.length]).join('');

// copie fiable aussi dans l'appli Android (l'API presse-papiers n'y est pas toujours disponible)
function copyTxt(txt) {
  try { const ta = document.createElement('textarea'); ta.value = txt; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0'; document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, txt.length); const ok = document.execCommand('copy'); ta.remove(); if (ok) return true; } catch (e) {}
  try { navigator.clipboard.writeText(txt); return true; } catch (e) { return false; }
}
// Candidate Fleet-only reader. The operational collection remains closed by
// Firestore rules until a trusted atomic writer, backfill and cutover exist.
// Never fall back to raw orders for a non-accounting member.
const FLEET_ORDER_OP_KEYS = new Set(['id','fleet','pid','status','service','createdAt','doneAt','km','from','to']);
const FLEET_ORDER_ID = /^[A-Za-z0-9_-]{1,128}$/;
const FLEET_ORDER_SERVICES = new Set(['taxi','food','parcel','move','handy','clean','garden','plumb','elec','paint','ac','biz','mech','other']);
function validFleetOrderOp(o, fleet, placeOk) {
  if (!o || typeof o !== 'object' || Array.isArray(o) || o.fleet !== fleet ||
      typeof o.id !== 'string' || !FLEET_ORDER_ID.test(o.id) ||
      typeof o.pid !== 'string' || !FLEET_ORDER_ID.test(o.pid) ||
      ![-1,0,1,2,3].includes(o.status) || !FLEET_ORDER_SERVICES.has(o.service) ||
      Object.keys(o).some(k => !FLEET_ORDER_OP_KEYS.has(k))) return false;
  for (const k of ['createdAt','doneAt']) if (Object.hasOwn(o,k) && (!Number.isSafeInteger(o[k]) || o[k] < 0)) return false;
  if (Object.hasOwn(o,'km') && (typeof o.km !== 'number' || !Number.isFinite(o.km) || o.km < 0)) return false;
  if ([1,2].includes(o.status)) return typeof o.from === 'string' && placeOk(o.from) &&
    (!Object.hasOwn(o,'to') || (typeof o.to === 'string' && placeOk(o.to)));
  return !Object.hasOwn(o,'from') && !Object.hasOwn(o,'to');
}
export function createFleetOrderFeed(onChange, placeOk) {
  let scope = null, rows = null, stop = null;
  const reset = () => {
    const old = stop; scope = null; rows = null; stop = null;
    if (old) old();
  };
  // A boot-time UID may survive a Firebase Auth change in another tab.
  // Invalidate the entire feed, not just the callback, when live identity differs.
  const liveActor = store => typeof store.currentUid === 'function' ? store.currentUid() : store.uid;
  const current = s => {
    if (!s || scope !== s) return false;
    if (s.store.uid !== s.actor || liveActor(s.store) !== s.actor) { reset(); return false; }
    return true;
  };
  function sync(store, fleet, mode) {
    if (!store || !store.uid || liveActor(store) !== store.uid || !fleet || !['finance','ops'].includes(mode)) {
      if (!scope) return false;
      reset(); return true;
    }
    if (current(scope) && scope.store === store && scope.fleet === fleet && scope.mode === mode) return false;
    reset();
    const s = {store, actor:store.uid, fleet, mode}; scope = s;
    const unavailable = () => {
      if (!current(s)) return;
      rows = null; onChange(false);
    };
    try {
      const unsubscribe = store.watchVerifiedQuery(mode === 'finance' ? 'orders' : 'fleetorderops', [['fleet','==',fleet]], data => {
        if (!current(s)) return;
        if (!Array.isArray(data) || data.some(o => !o || o.fleet !== fleet) ||
            (mode === 'ops' && data.some(o => !validFleetOrderOp(o, fleet, placeOk)))) { unavailable(); return; }
        // Finance retains the prior known-origin filter and full source fields.
        // Completed operational projections intentionally omit route labels.
        rows = (mode === 'finance' ? data.filter(o => placeOk(o.from)) : data.slice())
          .sort((a,b) => (b.createdAt || 0) - (a.createdAt || 0));
        onChange(true);
      }, 1500, unavailable);
      if (current(s)) stop = unsubscribe; else if (unsubscribe) unsubscribe();
    } catch (e) { unavailable(); }
    return true;
  }
  const ready = mode => !!current(scope) && scope.mode === mode && rows !== null;
  return {sync, reset, ready, rows: mode => ready(mode) ? rows : []};
}

export function initFleet(ctx) {
  const { $, esc } = ctx; __fl = () => ctx.lang();
  const f = (k, ...x) => { const v = (TX[ctx.lang()] || TX.fr)[k] ?? TX.fr[k]; return typeof v === 'function' ? v(...x) : v; };
  let F = null, drivers = [], revs = [], tab = 0, map = null, marks = {}, uid = null, fposSync = () => {};
  let fleetVerified = false, profilesVerified = false, positionsVerified = false, reviewsVerified = false, fleetPermVerified = false, driverSvcVerified = false;
  function clearMapMarkers(resetView = false) {
    const hadMarkers = Object.keys(marks).length > 0;
    Object.values(marks).forEach(m => m.remove()); marks = {};
    if (resetView && hadMarkers && map) map.setView([32.709, 36.566], 10);
  }
  const st = () => ctx.store();
  // employé de la flotte : seulement les onglets de ses droits ; le propriétaire voit tout
  // LocalStorage is a navigation hint, never a proof of current Fleet membership.
  let scopeUser = null, authStop = null;
  const liveUid = () => typeof st()?.currentUid === 'function' ? st().currentUid() : st()?.uid;
  const scopeCurrent = () => !!uid && !!scopeUser && !!st() && st().uid === scopeUser && liveUid() === scopeUser;
  const own = () => scopeCurrent() && scopeUser === uid;
  const staffVerified = () => scopeCurrent() && !own() && !!verifiedStaff &&
    verifiedStaff.id === scopeUser && verifiedStaff.fleet === uid && Array.isArray(verifiedStaff.perms);
  const P = p => own() || (staffVerified() && verifiedStaff.perms.includes(p));
  const tabOk = i => i === 0 || (i === 1 && P('drivers')) || (i === 2 && P('map')) || (i === 3 && P('vehicles')) || ((i === 4 || i === 5) && P('accounts')) || (i === 6 && (P('accounts') || P('drivers'))) || (i === 7 && own());
  // Private accounting state is independent of the operational fleet document.
  const financialKeys = ['exp', 'share', 'shares', 'hmax', 'contracts'];
  let A = null, legacyFinance = false, verifiedStaff = null, finStop = null, finKey = '', finEpoch = 0, fleetStop = null, staffStop = null, fleetEpoch = 0;
  const financeAllowed = () => ctx.state() === 'ok' && scopeCurrent() && P('accounts');
  const orderMode = () => {
    if (!F || F.status !== 'approved' || ctx.state() !== 'ok' || !scopeCurrent()) return null;
    if (financeAllowed()) return 'finance';
    return staffVerified() ? 'ops' : null;
  };
  const clearOrderPane = () => { const pane = $('#fpane'); if (pane) pane.innerHTML = ''; };
  const orderFeed = createFleetOrderFeed(ok => { if (!ok) clearOrderPane(); ctx.rerender(); }, id => !!ctx.orderPlaceOk && ctx.orderPlaceOk(id));
  function syncOrders() { const mode = orderMode(); if (orderFeed.sync(mode ? st() : null, uid, mode)) clearOrderPane(); }
  const ordersReady = () => orderFeed.ready(orderMode());
  const financialReady = () => !!F && !legacyFinance && financeAllowed() && profilesVerified && A !== null && orderFeed.ready('finance');
  const financialReportReady = () => financialReady() && reviewsVerified;
  const operationalReportsAllowed = () => ctx.state() === 'ok' && !!F && F.status === 'approved' && staffVerified() && P('drivers') && profilesVerified && reviewsVerified && orderFeed.ready('ops');
  const clearPrivate = () => {
    stopLogs();
    if (A !== null) { A = null; const b = $('#fleetbody'); if (b) { b.dataset.k = ''; b.innerHTML = ''; } }
  };
  function stopFinance() {
    ++finEpoch;
    if (finStop) finStop();
    finStop = null; finKey = ''; clearPrivate();
  }
  function syncFinance() {
    if (!F || F.status !== 'approved' || legacyFinance || !financeAllowed()) { stopFinance(); return; }
    const key = st().uid + ':' + uid;
    if (finKey === key) return;
    stopFinance(); finKey = key;
    const generation = ++finEpoch;
    finStop = st().watchVerifiedDoc('fleetaccounts', uid, d => {
      if (generation !== finEpoch || !financeAllowed()) return;
      // A server-confirmed missing document is NOT an initialized empty account.
      // Never show default balances or recreate a missing destination from the UI.
      if (!d || d.id !== uid || Object.keys(d).some(k => k !== 'id' && !financialKeys.includes(k))) {
        clearPrivate(); ctx.rerender(); return;
      }
      A = Object.fromEntries(financialKeys.filter(k => Object.prototype.hasOwnProperty.call(d, k)).map(k => [k, d[k]]));
      ctx.rerender();
    }, () => {
      if (generation !== finEpoch) return;
      clearPrivate(); ctx.rerender();
    });
  }
  function saveFinance(patch) {
    if (!financialReady() || !Object.keys(patch).every(k => financialKeys.includes(k))) return Promise.reject(new Error('fleet accounting unavailable'));
    // updateDoc requires an existing document, even if it disappears after verification.
    return st().put('fleetaccounts', uid, patch, true);
  }
  const privateUnavailable = () => '<p class="note">' + esc(({fr:'Comptabilité indisponible ou en cours de vérification.', ar:'الحسابات غير متاحة أو قيد التحقق.', en:'Accounts unavailable or being verified.'})[ctx.lang()] || 'Accounts unavailable') + '</p>';
  const ordersUnavailable = () => '<p class="note">' + esc(({fr:'Commandes indisponibles ou en cours de vérification.', ar:'الطلبات غير متاحة أو قيد التحقق.', en:'Orders unavailable or being verified.'})[ctx.lang()] || 'Orders unavailable') + '</p>';
  const operationalUnavailable = () => '<p class="note">' + esc(({fr:'Données indisponibles ou en cours de vérification.', ar:'البيانات غير متاحة أو قيد التحقق.', en:'Data unavailable or being verified.'})[ctx.lang()] || 'Data unavailable') + '</p>';
  // Invalidate a focused pane before rerender; ordinary verified updates still preserve typing.
  const invalidateTabs = (...tabs) => { if (tabs.includes(tab)) clearOrderPane(); };
  let LOG = [], LOGX = [], LOGM = null, STAFF = [], INV = [];
  let teamStaffVerified = false, invitesVerified = false;
  const teamReady = () => own() && fleetVerified && !!F && F.status === 'approved' && ctx.state() === 'ok' && teamStaffVerified && invitesVerified;
  function clearTeamVerification() { invMsg = ''; invalidateTabs(7); ctx.rerender(); }
  let logStop = null, logEpoch = 0, logPageEpoch = 0, logReady = false;
  const logsAllowed = () => financialReady() && own() && st().uid === uid;
  function clearLogs() { ++logPageEpoch; LOG = []; LOGX = []; LOGM = null; logReady = false; }
  function stopLogs() { ++logEpoch; if (logStop) logStop(); logStop = null; clearLogs(); }
  function syncLogs() {
    if (!logsAllowed()) { stopLogs(); return; }
    if (tab !== 6 || logStop) return;
    const generation = logEpoch, scope = fleetEpoch;
    const current = () => generation === logEpoch && scope === fleetEpoch && logsAllowed();
    logStop = st().watchVerifiedQuery('fleetlog', [['fleet', '==', uid]], d => {
      if (!current()) return;
      LOG = (d || []).sort((a, b) => b.at - a.at); logReady = true;
      if (tab === 6) ctx.rerender();
    }, 100, () => {
      if (!current()) return;
      clearLogs();
      // Do not preserve a focused input's stale report DOM on loss of verification.
      const pane = $('#fpane'); if (tab === 6 && pane) pane.innerHTML = '';
      if (tab === 6) ctx.rerender();
    });
  }
  let scopeStops = [];
  const inFleetScope = (generation, cb) => (...args) => { if (generation === fleetEpoch && scopeCurrent()) cb(...args); };
  function scopedWatch(c, filters, cb, lim, onErr, withMetadata = false) {
    const generation = fleetEpoch;
    scopeStops.push(st().watch(c, filters, inFleetScope(generation, cb), lim, onErr && inFleetScope(generation, onErr), withMetadata));
  }
  function scopedDoc(c, id, cb, onErr) {
    const generation = fleetEpoch;
    scopeStops.push(st().watchDoc(c, id, inFleetScope(generation, cb), onErr && inFleetScope(generation, onErr)));
  }
  // Taxi / Repas : autorisation de Speed pour la flotte (FP), choix par chauffeur (FDS), filtre d'affichage (SF)
  let FP = null, FDS = {}, SF = 'all'; const FS = fleetSvc(ctx.lang, esc);
  document.addEventListener('change', async e => {
    const sv = e.target.closest('[data-fsv]'); if (!sv || !F || !P('drivers') || !fleetPermVerified || !driverSvcVerified || !profilesVerified) return; { const id = sv.dataset.fsv, svc = FS.modeList(sv.value);
      await st().put('fdsvc', id, { fleet: uid, svc, at: Date.now(), by: st().uid }).then(() => log('svc', ((drivers.find(d => d.id === id) || {}).name || '') + ' · ' + svc.join('+'))).catch(x => { console.warn(x); alert(x && x.code === 'permission-denied' ? 'permission-denied' : String(x)); }); return; }
  });
  // journal d'activité : identifiants décroissants dans le temps (les plus récents d'abord, sans index composite)
  const lid = () => String(9e14 - Date.now()).padStart(15, '0') + '_' + Math.random().toString(36).slice(2, 6);
  const log = (a, d) => st().put('fleetlog', lid(), { scope: ['hmax', 'share', 'exp-add', 'exp-del', 'contract'].includes(a) ? 'finance' : 'ops', fleet: uid, by: st().uid, bn: String((ctx.fstaff() || {}).name || (F && F.owner) || '').slice(0, 40), a, d: String(d || '').slice(0, 200), at: Date.now() }).catch(x => console.warn(x));
  function start(id, invalidated = false) {
    const generation = ++fleetEpoch; // invalidate callbacks before unsubscribing
    if (authStop) authStop(); authStop = null;
    orderFeed.reset();
    stopFinance();
    if (fleetStop) fleetStop(); if (staffStop) staffStop();
    scopeStops.forEach(stop => { if (stop) stop(); }); scopeStops = [];
    fposSync = () => {}; fleetVerified = false; profilesVerified = false; positionsVerified = false; reviewsVerified = false; fleetPermVerified = false; driverSvcVerified = false;
    fleetStop = null; staffStop = null; F = null; verifiedStaff = null; legacyFinance = false;
    drivers = []; revs = []; STAFF = []; INV = []; teamStaffVerified = false; invitesVerified = false; invMsg = ''; LOG = []; LOGX = []; LOGM = null; FP = null; FDS = {};
    if (map) { map.remove(); map = null; marks = {}; }
    const box = $('#fleetbody'); if (box) { box.dataset.k = ''; box.innerHTML = ''; }
    uid = id; scopeUser = invalidated ? null : st().uid;
    // Account switches in other tabs can change Firebase Auth without updating
    // the application's boot-time identity. Never resubscribe on that stale UID.
    if (!scopeCurrent()) { scopeUser = null; ctx.rerender(); return; }
    if (typeof st().watchAuthUid === 'function') authStop = st().watchAuthUid(current => {
      if (generation !== fleetEpoch || current === scopeUser) return;
      start(id, true); // clears financial and operational state, DOM, and all listeners
    });
    if (!own()) staffStop = st().watchVerifiedDoc('fstaff', scopeUser, d => {
      if (generation !== fleetEpoch || !scopeCurrent()) return;
      verifiedStaff = d; syncOrders(); syncFinance(); fposSync(); ctx.rerender();
    }, () => { if (generation !== fleetEpoch || !scopeCurrent()) return; verifiedStaff = null; syncOrders(); stopFinance(); fposSync(); ctx.rerender(); });
    // A verified missing document permits registration. Cache/error is not
    // proof that a fleet is absent, even for its owner.
    const fleetWatch = 'watchVerifiedDoc';
    fleetStop = st()[fleetWatch]('fleets', uid, d => {
      if (generation !== fleetEpoch || !scopeCurrent()) return;
      fleetVerified = true;
      legacyFinance = !!d && financialKeys.some(k => Object.prototype.hasOwnProperty.call(d, k));
      F = d ? Object.fromEntries(Object.entries(d).filter(([k]) => !financialKeys.includes(k))) : null;
      syncOrders(); syncFinance(); fposSync(); ctx.rerender();
    }, () => {
      if (generation !== fleetEpoch || !scopeCurrent()) return;
      fleetVerified = false; F = null; syncOrders(); stopFinance(); fposSync(); ctx.rerender();
    });
    if (own()) {
      scopeStops.push(st().watchVerifiedQuery('fstaff', [['fleet', '==', uid]], inFleetScope(generation, d => { teamStaffVerified = true; STAFF = d || []; ctx.rerender(); }), undefined, inFleetScope(generation, () => { const was = teamStaffVerified; teamStaffVerified = false; STAFF = []; if (was) clearTeamVerification(); else ctx.rerender(); })));
      scopeStops.push(st().watchVerifiedQuery('fsinv', [['fleet', '==', uid]], inFleetScope(generation, d => { invitesVerified = true; INV = (d || []).filter(x => !x.used && x.until > Date.now()); ctx.rerender(); }), undefined, inFleetScope(generation, () => { const was = invitesVerified; invitesVerified = false; INV = []; if (was) clearTeamVerification(); else ctx.rerender(); })));
    }
    let raw = [], POS = {}; const mix = () => { drivers = raw.map(d => { const q = POS[d.id]; return q && q.on !== false && q.lat != null ? { ...d, lat: q.lat, lon: q.lon, hd: q.hd, gpsAt: q.at } : d; }); ctx.rerender(); };
    // The map may use the legacy profile location only after a server-confirmed
    // profile snapshot. Non-map features retain their existing profile feed.
    scopedWatch('pros', [['fleet', '==', uid]], (d, verified) => {
      const was = profilesVerified;
      profilesVerified = verified === true; raw = profilesVerified ? (d || []) : [];
      if (!profilesVerified) { if (was) invalidateTabs(0, 1, 3, 4, 5, 6); clearMapMarkers(true); }
      mix();
    }, undefined, () => { const was = profilesVerified; profilesVerified = false; raw = []; if (was) invalidateTabs(0, 1, 3, 4, 5, 6); clearMapMarkers(true); mix(); }, true);
    // positions GPS précises : seulement quand la carte de la flotte est affichée (chaque position = 1 lecture tant qu'on écoute)
    { let ps = null, posEpoch = 0; fposSync = () => {
        const on = ctx.state() === 'ok' && scopeCurrent() && !!F && F.status === 'approved' && ctx.reg() && P('map') && tab === 2 && !document.hidden;
        if (on && !ps) {
          const seq = ++posEpoch; positionsVerified = false;
          const unavailable = inFleetScope(generation, () => {
            if (seq !== posEpoch) return;
            positionsVerified = false; POS = {}; clearMapMarkers(true); mix();
          });
          ps = st().watchVerifiedQuery('pos', [['fleet', '==', uid]], inFleetScope(generation, d => {
            if (seq !== posEpoch) return;
            positionsVerified = true; POS = Object.fromEntries((d || []).map(x => [x.id, x])); mix();
          }), undefined, unavailable);
        }
        if (!on && ps) { ++posEpoch; ps(); ps = null; positionsVerified = false; POS = {}; clearMapMarkers(true); mix(); }
      };
      const visibility = inFleetScope(generation, fposSync);
      document.addEventListener('visibilitychange', visibility);
      scopeStops.push(() => { ++posEpoch; if (ps) ps(); ps = null; positionsVerified = false; document.removeEventListener('visibilitychange', visibility); }); fposSync(); }
    scopeStops.push(st().watchVerifiedQuery('reviews', [['fleet', '==', uid]], inFleetScope(generation, d => { reviewsVerified = true; revs = (d || []).slice().sort((a, b) => b.at - a.at); ctx.rerender(); }), undefined, inFleetScope(generation, () => { if (reviewsVerified) invalidateTabs(1, 6); reviewsVerified = false; revs = []; ctx.rerender(); })));
    scopeStops.push(st().watchVerifiedDoc('fleetperm', uid, inFleetScope(generation, d => { fleetPermVerified = true; FP = d; ctx.rerender(); }), inFleetScope(generation, () => { if (fleetPermVerified) invalidateTabs(1); fleetPermVerified = false; FP = null; ctx.rerender(); })));
    scopeStops.push(st().watchVerifiedQuery('fdsvc', [['fleet', '==', uid]], inFleetScope(generation, d => { driverSvcVerified = true; FDS = Object.fromEntries((d || []).map(x => [x.id, x])); ctx.rerender(); }), undefined, inFleetScope(generation, () => { if (driverSvcVerified) invalidateTabs(1); driverSvcVerified = false; FDS = {}; ctx.rerender(); })));
  }
  const net = o => financialReady() ? ctx.net(o) : 0;
  const financeMoney = n => financialReady() ? ctx.money(n) : '—';
  const DAY = 864e5;
  const myOrders = () => orderFeed.rows(orderMode()).filter(o => o.fleet === uid && (SF === 'all' || o.service === SF));

  // ---------- pages ----------
  const pitch = () => `<section class="fhero"><span class="fkick"><img src="icons/fleet.svg" alt="" width="22" height="22"> ${esc(f('kick'))}</span><h1>${esc(f('h1'))}</h1><p class="flead">${esc(f('lead'))}</p>
    <div class="fcta"><a class="btn fpri" href="#freg" data-fl="goreg">${esc(f('cta'))}</a>${ctx.native ? '' : `<a class="btn fsec" href="apk/SpeedFleet.apk" download="SpeedFleet.apk" rel="noopener"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12M7 10l5 5 5-5M5 21h14"/></svg> ${esc(f('dl'))}</a>`}</div></section>
    <section class="fsect"><h2>${esc(f('how'))}</h2><ol class="fsteps">${f('steps').map(([a, b], i) => `<li><span class="fn">${i + 1}</span><div><b>${esc(a)}</b><p>${esc(b)}</p></div></li>`).join('')}</ol></section>
    <section class="fsect"><h2>${esc(f('feat'))}</h2><div class="ffeat">${[['p1', 'users'], ['p2', 'pin'], ['p3', 'car'], ['p4', 'doc']].map(([k, ic]) => { const [, a, b] = f(k); return `<div class="ffc"><span class="ffi">${fi(ic)}</span><b>${esc(a)}</b><p>${esc(b)}</p></div>`; }).join('')}</div></section>`;
  const stepper = n => `<ol class="fstep3">${[f('pSteps')[0], f('pSteps')[1], f('pSteps')[2]].map((x, i) => `<li class="${i < n ? 'done' : i === n ? 'cur' : ''}"><span>${i < n ? fi('check', 14) : i + 1}</span></li>`).join('')}</ol>`;
  const regForm = () => `<section class="fpanel fleetreg" id="freg"><h2>${esc(f('regT'))}</h2><p class="note">${esc(f('regS'))}</p>
    <div class="row"><label><span>${esc(f('fn'))}</span><input data-fr="fn" maxlength="40" autocomplete="given-name"></label><label><span>${esc(f('ln'))}</span><input data-fr="ln" maxlength="40" autocomplete="family-name"></label></div>
    <label><span>${esc(f('co'))}</span><input data-fr="co" maxlength="60" autocomplete="organization"></label>
    <div class="row"><label><span>${esc(f('ph'))}</span><input data-fr="ph" type="tel" maxlength="30" placeholder="09xx xxx xxx" autocomplete="tel"></label><label><span>${esc(f('nv'))}</span><input data-fr="nv" type="number" min="1" max="500" value="2" inputmode="numeric"></label></div>
    <button class="pri fbig" data-fl="reg">${esc(f('go'))}</button><p class="err" id="frerr" role="alert"></p></section>
    <section class="fpanel"><b>👤 ${esc(px('jT'))}</b><p class="note">${esc(px('jS'))}</p><div class="row"><input id="fsjc" maxlength="8" autocapitalize="characters" autocomplete="off" placeholder="ABCD2345"><button class="pri" data-fl="fjoin">${esc(px('jB'))}</button></div><p class="err" id="fsjerr" role="alert"></p></section>`;
  const pend = (t1, t2, rej) => `<section class="fpanel fpend"><div class="fpi ${rej ? 'no' : ''}">${fi(rej ? 'out' : 'clock', 30)}</div><h2>${esc(t1)}</h2><p class="note">${esc(t2)}</p>
    ${rej ? '' : `<ol class="ftl">${f('pSteps').map((x, i) => `<li class="${i === 0 ? 'done' : i === 1 ? 'cur' : ''}"><span>${i === 0 ? fi('check', 14) : i + 1}</span>${esc(x)}</li>`).join('')}</ol>`}
    ${F ? `<div class="fsum"><b>${esc(f('sum'))}</b><dl><dt>${esc(f('co'))}</dt><dd>${esc(F.name || '')}</dd><dt>${esc(f('fn'))}</dt><dd>${esc(F.owner || '')}</dd><dt>${esc(f('ph'))}</dt><dd>${esc(F.phone || '')}</dd><dt>${esc(f('nv'))}</dt><dd>${esc(F.nv || '')}</dd></dl></div>` : ''}
    <button class="fghost" data-acc-out>${fi('out', 18)} ${esc(f('out'))}</button></section>`;
  function kpis() {
    const now = Date.now(), d0 = new Date(); d0.setHours(0, 0, 0, 0);
    const ready = ordersReady(), done = myOrders().filter(o => o.status === 3);
    const td = done.filter(o => (o.doneAt || 0) >= +d0), wk = done.filter(o => (o.doneAt || 0) >= ctx.weekStart(now));
    const sum = l => l.reduce((a, o) => a + net(o), 0);
    const on = drivers.filter(d => d.online && now - (d.seen || 0) < 4 * 60e3).length;
    const tile = (l, v, cls) => `<div class="ftile ${cls || ''}"><span>${esc(l)}</span><strong>${esc(v)}</strong></div>`;
    const per = drivers.map(d => { const l = td.filter(o => o.pid === d.id); return { d, n: l.length, e: financialReady() ? sum(l) : 0 }; }).filter(x => x.n).sort((a, b) => financialReady() ? b.e - a.e : b.n - a.n);
    const msg = F.code ? f('shareMsg', F.name || '', F.code) : '';
    // haut de l'accueil (maquette Speed Fleet) : courses de la semaine, revenus, chauffeurs, véhicules, courses par jour, meilleur chauffeur
    const days = Array.from({ length: 7 }, (_, i) => { const a = +d0 - (6 - i) * DAY; return { a, n: done.filter(o => (o.doneAt || 0) >= a && (o.doneAt || 0) < a + DAY).length }; });
    const mx = Math.max(1, ...days.map(x => x.n)), W = 300, H = 60, pts = days.map((x, i) => `${(i * W / 6).toFixed(1)},${(H - 6 - x.n / mx * (H - 14)).toFixed(1)}`).join(' ');
    const best = drivers.map(d => ({ d, n: wk.filter(o => o.pid === d.id).length })).sort((a, b) => b.n - a.n)[0];
    const hd = `<section class="fhero"><div><span>${esc(f('hdTrips'))} <em class="fchip">${esc(f('hdWk'))}</em></span><strong>${ready ? wk.length : '—'}</strong></div><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts}"/></svg></section>
      <div class="ftri">${tile(f('hdRev'), financeMoney(sum(wk)))}${tile(f('kDr'), profilesVerified ? String(drivers.length) : '—')}${tile(f('kVeh'), String((F.vehicles || []).length))}</div>
      ${ready ? `<section class="fpanel"><b>${esc(f('hdDaily'))}</b><div class="fbars">${days.map(x => `<span><i style="height:${Math.max(4, Math.round(x.n / mx * 100))}%" title="${x.n}"></i><small>${esc(f('hdDays')[new Date(x.a).getDay()])}</small></span>`) .join('')}</div></section>` : ordersUnavailable()}
      ${best && best.n ? `<section class="fpanel fbest"><b>⭐ ${esc(f('hdBest'))}</b><div class="frow2"><span class="fav">${esc((best.d.name || '?').trim().charAt(0).toUpperCase())}</span><span class="fnm">${esc(best.d.name || '')}</span><b>${esc(f('trips', best.n))}</b></div></section>` : ''}`;
    return hd + `<div class="ftiles">${tile(f('kOn'), profilesVerified ? on + ' / ' + drivers.length : '—')}${tile(f('kTd'), ready ? td.length : '—')}${tile(f('kTdE'), financeMoney(sum(td)))}${tile(f('kWk'), financeMoney(sum(wk)), 'hi')}</div>
      <section class="fpanel fcodep"><div class="fph">${fi('key')}<div><b>${esc(f('code'))}</b><p class="note">${esc(f('codeS'))}</p></div></div>
      ${!own() ? `<p class="note">${esc(px('staffNo'))}</p>` : F.code ? `<div class="fcode">${esc(F.code)}</div><div class="fbtns"><button data-fl="copy">${esc(f('copy'))}</button><button data-fl="share">${esc(f('share'))}</button><button class="fghost" data-fl="code">${esc(f('codeRe'))}</button></div><p class="err" id="fcmsg"></p>` : `<button class="pri" data-fl="code">${esc(f('codeNew'))}</button>`}</section>
      <section class="fpanel"><b>${esc(f('topT'))}</b>${per.length ? `<div class="frows">${per.map(x => `<div class="frow2"><span class="fav">${esc((x.d.name || '?').trim().charAt(0).toUpperCase())}</span><span class="fnm">${esc(x.d.name || '')}</span><span class="note">${esc(f('trips', x.n))}</span><b>${esc(financeMoney(x.e))}</b></div>`).join('')}</div>` : ready ? `<p class="note">${esc(f('noTrip'))}</p>` : ordersUnavailable()}</section>`;
  }
  function driverList() {
    if (!profilesVerified) return operationalUnavailable();
    const servicesReady = fleetPermVerified && driverSvcVerified;
    if (!servicesReady && SF !== 'all') return operationalUnavailable();
    const all = drivers; let drivers_ = all.filter(d => FS.match(FS.st(d, uid, FP, FDS[d.id]), SF));
    if (!drivers_.length) return `<div class="fempty">${fi('users', 34)}<p>${esc(f('none'))}</p></div>`;
    const ready = ordersReady(), now = Date.now(), vs = F.vehicles || [], d0 = new Date(); d0.setHours(0, 0, 0, 0);
    return (servicesReady ? FS.adminNote(FP) : operationalUnavailable()) + (reviewsVerified ? '' : operationalUnavailable()) + (ready ? '' : ordersUnavailable()) + `<div class="fcards">${drivers_.map(d => {
      const live = d.online && now - (d.seen || 0) < 4 * 60e3, cur = myOrders().find(o => o.pid === d.id && [1, 2].includes(o.status));
      const done = myOrders().filter(o => o.pid === d.id && o.status === 3), td = done.filter(o => (o.doneAt || 0) >= +d0), wk = done.filter(o => (o.doneAt || 0) >= ctx.weekStart(now));
      const stt = cur ? 'busy' : live ? 'on' : 'off';
      return `<div class="fpanel fdrv"><div class="fdh"><span class="fav">${esc((d.name || '?').trim().charAt(0).toUpperCase())}<i class="sd ${stt}"></i></span><div class="fdn"><b>${esc(d.name || '')}</b><span class="note">${esc(f(stt))} · ${esc(f('st')[d.status] || d.status || '')}</span></div></div>
        <div class="fdst"><div><span class="note">${esc(f('today'))}</span><b>${esc(financeMoney(td.reduce((a, o) => a + net(o), 0)))}</b><span class="note">${esc(ready ? f('trips', td.length) : '—')}</span></div><div><span class="note">${esc(f('week'))}</span><b>${esc(financeMoney(wk.reduce((a, o) => a + net(o), 0)))}</b><span class="note">${esc(ready ? f('trips', wk.length) : '—')}</span></div></div>
        ${cur ? `<div class="fcur">${fi('pin', 16)} ${esc(f('cur'))} : ${esc(ctx.where(cur))}</div>` : ''}
        ${(() => { const l = revs.filter(r => r.pid === d.id); return l.length ? `<details class="revs"><summary>💬 ${esc(f('revT', l.length, (l.reduce((a, r) => a + (+r.stars || 0), 0) / l.length).toFixed(1)))}</summary>${l.slice(0, 10).map(r => `<div class="rv"><b>${'★'.repeat(r.stars)}${'☆'.repeat(5 - r.stars)}</b><p>${esc(r.txt || '')}</p></div>`).join('')}</details>` : ''; })()}
        ${perfLine(d)}
        <label><span>${esc(f('veh'))}</span><select data-fv="${esc(d.id)}" ${P('drivers') ? '' : 'disabled'}><option value="">${esc(f('noVeh'))}</option>${vs.map(v => `<option value="${esc(v.id)}" ${d.fleetVeh === v.id ? 'selected' : ''}>${esc(v.plate + ' · ' + v.model)}</option>`).join('')}</select></label>
        ${servicesReady ? FS.ctl(d, FS.st(d, uid, FP, FDS[d.id]), FP, FDS[d.id], P('drivers')) : ''}
        ${own() ? `<button class="fghost fdanger" data-fl="rm" data-id="${esc(d.id)}">${esc(f('rm'))}</button>` : ''}</div>`;
    }).join('')}</div>`;
  }
  function vehicles() {
    const vs = F.vehicles || [], who = id => (drivers.find(d => d.fleetVeh === id) || {}).name || '—';
    return `<section class="fpanel"><b>${esc(f('vNew'))}</b><div class="row"><label><span>${esc(f('vPlate'))}</span><input id="fvp" maxlength="20"></label><label><span>${esc(f('vModel'))}</span><input id="fvm" maxlength="40"></label></div>
      <div class="row"><label><span>${esc(f('vType'))}</span><select id="fvt">${f('vTypes').map((x, i) => `<option value="${i}">${esc(x)}</option>`).join('')}</select></label><button class="pri" data-fl="vadd">${esc(f('vAdd'))}</button></div></section>
      <section class="fpanel"><b>${esc(f('vList'))} (${vs.length})</b>${vs.length ? `<div class="frows">${vs.map(v => `<div class="frow2"><span class="fav sq">${fi('car', 18)}</span><span class="fnm"><b>${esc(v.plate)}</b> <span class="note">${esc(v.model)} · ${esc(f('vTypes')[v.type] || '')}</span></span><span class="note">${esc(who(v.id))}</span><button class="fghost" data-fl="vdel" data-id="${esc(v.id)}">${esc(f('vDel'))}</button></div>`).join('')}</div>` : `<p class="note">${esc(f('vNone'))}</p>`}</section>`;
  }
  // ---------- comptes : part du propriétaire, dépenses (carburant, entretien), bénéfice par chauffeur et par véhicule, export Excel ----------
  // ---- heures de travail (temps « en ligne » envoyé par Speed Driver, par jour) ----
  const dk = t0 => new Date(t0).toLocaleDateString('en-CA');
  const hrs = m => { m = Math.round(+m || 0); return Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0'); };
  function wkMin(d, from, to) { const W = d.wk || {}; let m = 0; for (let x = from; x < to; x += DAY) m += +W[dk(x)] || 0; return m; }
  function hoursPanel() {
    const now = Date.now(), t0 = new Date(); t0.setHours(0, 0, 0, 0); const today = t0.getTime(), wk0 = ctx.weekStart(now), hmax = +((A || {}).hmax || 0);
    const L = drivers.map(d => ({ d, td: wkMin(d, today, today + DAY), w: wkMin(d, wk0, wk0 + 7 * DAY), pw: wkMin(d, wk0 - 7 * DAY, wk0), avg: wkMin(d, today - 29 * DAY, today + DAY) / 30 }));
    return `<section class="fpanel"><b>⏱ ${esc(h('hT'))}</b><p class="note">${esc(h('hS'))}</p>
      <div class="frows"><div class="frow2 fhead"><span class="fnm"></span><span>${esc(h('hToday'))}</span><span>${esc(h('hWeek'))}</span><span>${esc(h('hPrev'))}</span></div>${L.map(x => `<div class="frow2"><span class="fnm"><b>${esc(x.d.name || '')}</b>${hmax && x.td > hmax * 60 ? ` <b class="err">⚠️ ${esc(h('hOver', hmax))}</b>` : ''}<span class="note"> · ${esc(h('hAvg', hrs(x.avg)))}</span></span><span>${hrs(x.td)}</span><span><b>${hrs(x.w)}</b></span><span>${hrs(x.pw)}</span></div>`).join('')}</div>
      <div class="row"><label><span>${esc(h('hMax'))}</span><input id="fhmax" type="number" min="0" max="24" step="1" value="${hmax || ''}" placeholder="0"></label><button class="pri" data-fac="hmax">${esc(g('save'))}</button></div>
      <button data-fac="hcsv">⬇️ ${esc(h('hCsv'))}</button></section>`;
  }
  function hoursCsv() {
    const t0 = new Date(); t0.setHours(0, 0, 0, 0); const days = Array.from({ length: 30 }, (_, i) => t0.getTime() - (29 - i) * DAY);
    const rows = [['chauffeur', ...days.map(dk), 'total_heures']].concat(drivers.map(d => { const v = days.map(x => +((d.wk || {})[dk(x)] || 0)); return [d.name || '', ...v.map(m => (m / 60).toFixed(2)), (v.reduce((a, b) => a + b, 0) / 60).toFixed(2)]; }));
    const csv = '\ufeff' + rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = `speed-fleet-heures-${dk(Date.now())}.csv`; document.body.appendChild(a); a.click(); a.remove();
  }
  const HX = { fr: { hT: 'Heures de travail', hS: 'Temps en ligne dans Speed Driver, par jour.', hToday: "Aujourd'hui", hWeek: 'Cette semaine', hPrev: 'Semaine passée', hAvg: a => `moyenne ${a}/jour`, hMax: 'Limite par jour (heures, 0 = sans limite)', hOver: n => `plus de ${n} h aujourd'hui`, hCsv: 'Exporter les heures (30 jours)' },
    ar: { hT: 'ساعات العمل', hS: 'وقت الاتصال في Speed Driver، لكل يوم.', hToday: 'اليوم', hWeek: 'هذا الأسبوع', hPrev: 'الأسبوع الماضي', hAvg: a => `المعدل ${a} يومياً`, hMax: 'الحد اليومي (ساعات، 0 = بلا حد)', hOver: n => `أكثر من ${n} ساعة اليوم`, hCsv: 'تصدير الساعات (30 يوماً)' },
    en: { hT: 'Working hours', hS: 'Time online in Speed Driver, per day.', hToday: 'Today', hWeek: 'This week', hPrev: 'Last week', hAvg: a => `average ${a}/day`, hMax: 'Daily limit (hours, 0 = none)', hOver: n => `over ${n} h today`, hCsv: 'Export hours (30 days)' } };
  const h = (k, ...x) => { const v = (HX[ctx.lang()] || HX.fr)[k]; return typeof v === 'function' ? v(...x) : v; };
  const FX = {
    fr: { aT: 'Comptes de la flotte', per: ['Cette semaine', 'Ce mois', '30 jours', 'Tout'], share: 'Part du propriétaire (%) sur les gains nets des chauffeurs', shareD: 'Part spécifique (%)', save: 'Enregistrer', saved: 'Enregistré', rev: 'Gains nets chauffeurs', own: 'Part propriétaire', exp: 'Dépenses', prof: 'Bénéfice propriétaire', byDrv: 'Par chauffeur', byVeh: 'Par véhicule', trips: 'courses', km: 'km', eNew: 'Ajouter une dépense', eKind: ['Carburant', 'Entretien', 'Autre'], eAmt: 'Montant', eVeh: 'Véhicule', eNote: 'Note', eAdd: 'Ajouter', eList: 'Dépenses de la période', csv: 'Exporter (Excel)', none: 'Aucune donnée pour cette période.', docs: 'Documents des véhicules', ins: 'Assurance jusqu’au', reg: 'Contrôle / carte grise jusqu’au', expd: 'expiré', soon: d => `dans ${d} j` },
    ar: { aT: 'حسابات الأسطول', per: ['هذا الأسبوع', 'هذا الشهر', '30 يوماً', 'الكل'], share: 'حصة المالك (%) من صافي أرباح السائقين', shareD: 'حصة خاصة (%)', save: 'حفظ', saved: 'تم الحفظ', rev: 'صافي أرباح السائقين', own: 'حصة المالك', exp: 'المصاريف', prof: 'ربح المالك', byDrv: 'حسب السائق', byVeh: 'حسب المركبة', trips: 'مهمة', km: 'كم', eNew: 'إضافة مصروف', eKind: ['وقود', 'صيانة', 'أخرى'], eAmt: 'المبلغ', eVeh: 'المركبة', eNote: 'ملاحظة', eAdd: 'إضافة', eList: 'مصاريف الفترة', csv: 'تصدير (Excel)', none: 'لا توجد بيانات لهذه الفترة.', docs: 'وثائق المركبات', ins: 'التأمين حتى', reg: 'الميكانيك حتى', expd: 'منتهية', soon: d => `خلال ${d} يوماً` },
    en: { aT: 'Fleet accounts', per: ['This week', 'This month', '30 days', 'All'], share: 'Owner share (%) of drivers’ net earnings', shareD: 'Specific share (%)', save: 'Save', saved: 'Saved', rev: 'Drivers’ net earnings', own: 'Owner share', exp: 'Expenses', prof: 'Owner profit', byDrv: 'By driver', byVeh: 'By vehicle', trips: 'jobs', km: 'km', eNew: 'Add an expense', eKind: ['Fuel', 'Maintenance', 'Other'], eAmt: 'Amount', eVeh: 'Vehicle', eNote: 'Note', eAdd: 'Add', eList: 'Expenses in the period', csv: 'Export (Excel)', none: 'No data for this period.', docs: 'Vehicle documents', ins: 'Insurance until', reg: 'Inspection / registration until', expd: 'expired', soon: d => `in ${d} d` }
  };
  const g = (k, ...x) => { const v = (FX[ctx.lang()] || FX.fr)[k]; return typeof v === 'function' ? v(...x) : v; };
  let aper = 0;
  const perFrom = () => { const now = Date.now(); return [ctx.weekStart(now), new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime(), now - 30 * DAY, 0][aper]; };
  const shareOf = id => { const sp = ((A || {}).shares || {})[id]; return sp != null && sp !== '' ? +sp : +((A || {}).share || 0); };
  function accData() {
    const from = perFrom(), done = myOrders().filter(o => o.status === 3 && (o.doneAt || 0) >= from), ex = ((A || {}).exp || []).filter(x => (x.at || 0) >= from);
    const drv = drivers.map(d => { const l = done.filter(o => o.pid === d.id), rev = l.reduce((a, o) => a + net(o), 0), own = ownOf(d.id, rev, from, l), km = l.reduce((a, o) => a + (+o.km || 0), 0); return { d, n: l.length, rev, own, km, veh: d.fleetVeh || '' }; });
    const veh = (F.vehicles || []).map(v => { const ds = drv.filter(x => x.veh === v.id), own = ds.reduce((a, x) => a + x.own, 0), e = ex.filter(x => x.vid === v.id).reduce((a, x) => a + (+x.amt || 0), 0); return { v, n: ds.reduce((a, x) => a + x.n, 0), km: ds.reduce((a, x) => a + x.km, 0), own, e, prof: own - e }; });
    const rev = drv.reduce((a, x) => a + x.rev, 0), own = drv.reduce((a, x) => a + x.own, 0), e = ex.reduce((a, x) => a + (+x.amt || 0), 0);
    return { drv, veh, ex, rev, own, e, prof: own - e };
  }
  function accounts() {
    const D = accData(), m = ctx.money, vs = F.vehicles || [], R = ctx.rate ? ctx.rate() : 1;
    const dd = v => { if (!v) return ''; const n = Math.ceil((new Date(v) - Date.now()) / DAY); return n < 0 ? ` <b class="err">${esc(g('expd'))}</b>` : n <= 30 ? ` <b class="warnl">${esc(g('soon', n))}</b>` : ''; };
    return `<section class="fpanel"><b>${esc(g('aT'))}</b><div class="fchips">${g('per').map((x, i) => `<button data-fac="per" data-v="${i}" class="${i === aper ? 'on' : ''}">${esc(x)}</button>`).join('')}</div>
      <div class="ftiles">${[[g('rev'), m(D.rev)], [g('own'), m(D.own)], [g('exp'), m(D.e)], [g('prof'), m(D.prof)]].map(([l, v], i) => `<div class="ftile ${i === 3 ? 'hi' : ''}"><span>${esc(l)}</span><strong>${esc(v)}</strong></div>`).join('')}</div>
      <div class="row"><label><span>${esc(g('share'))}</span><input id="fshare" type="number" min="0" max="100" step="1" value="${+((A || {}).share || 0)}"></label><button class="pri" data-fac="share">${esc(g('save'))}</button></div><p class="note" id="famsg"></p>
      <button data-fac="csv">⬇️ ${esc(g('csv'))}</button></section>
      <section class="fpanel"><b>${esc(g('byDrv'))}</b>${D.drv.length ? `<div class="frows">${D.drv.map(x => `<div class="frow2"><span class="fnm"><b>${esc(x.d.name || '')}</b> <span class="note">${x.n} ${esc(g('trips'))} · ${x.km.toFixed(0)} ${esc(g('km'))}</span></span><span>${esc(m(x.rev))} → <b>${esc(m(x.own))}</b></span>${ctrEd(x.d.id)}</div>`).join('')}</div>` : `<p class="note">${esc(g('none'))}</p>`}</section>
      ${hoursPanel()}
      <section class="fpanel"><b>${esc(g('byVeh'))}</b>${D.veh.length ? `<div class="frows">${D.veh.map(x => `<div class="frow2"><span class="fnm"><b>${esc(x.v.plate)}</b> <span class="note">${esc(x.v.model || '')} · ${x.n} ${esc(g('trips'))} · ${x.km.toFixed(0)} ${esc(g('km'))}</span></span><span>${esc(m(x.own))} − ${esc(m(x.e))} = <b>${esc(m(x.prof))}</b></span></div>`).join('')}</div>` : `<p class="note">${esc(g('none'))}</p>`}</section>
      <section class="fpanel"><b>${esc(g('eNew'))}</b><div class="row"><label><span>${esc(g('eVeh'))}</span><select id="fev"><option value="">—</option>${vs.map(v => `<option value="${esc(v.id)}">${esc(v.plate)}</option>`).join('')}</select></label><label><span>${esc(g('eKind')[0])} / …</span><select id="fek">${g('eKind').map((x, i) => `<option value="${i}">${esc(x)}</option>`).join('')}</select></label></div>
      <div class="row"><label><span>${esc(g('eAmt'))}</span><input id="fea" type="number" min="0" step="any" inputmode="decimal"></label><label><span>${esc(g('eNote'))}</span><input id="fen" maxlength="60"></label></div><button class="pri" data-fac="eadd">${esc(g('eAdd'))}</button>
      <b style="display:block;margin-top:10px">${esc(g('eList'))}</b>${D.ex.length ? `<div class="frows">${D.ex.slice().sort((a, b) => b.at - a.at).map(x => `<div class="frow2"><span class="fnm">${esc(g('eKind')[+x.k] || '')} · ${esc((vs.find(v => v.id === x.vid) || {}).plate || '—')} <span class="note">${esc(new Date(x.at).toLocaleDateString())}${x.n ? ' · ' + esc(x.n) : ''}</span></span><b>${esc(m(x.amt))}</b><button class="fghost" data-fac="edel" data-id="${esc(x.id)}">✕</button></div>`).join('')}</div>` : `<p class="note">${esc(g('none'))}</p>`}</section>
      <section class="fpanel"><b>${esc(g('docs'))}</b>${vs.length ? `<div class="frows">${vs.map(v => `<div class="frow2 fdoc"><span class="fnm"><b>${esc(v.plate)}</b></span><label><span class="note">${esc(g('ins'))}${dd(v.ins)}</span><input type="date" data-fvd="ins" data-id="${esc(v.id)}" value="${esc(v.ins || '')}"></label><label><span class="note">${esc(g('reg'))}${dd(v.reg)}</span><input type="date" data-fvd="reg" data-id="${esc(v.id)}" value="${esc(v.reg || '')}"></label></div>`).join('')}</div>` : `<p class="note">${esc(g('none'))}</p>`}</section>`;
  }
  function accCsv() {
    const D = accData(), r2 = n => (+n || 0).toFixed(2), rows = [['type', 'nom', 'courses', 'km', 'gains_nets_usd', 'part_proprietaire_usd', 'depenses_usd', 'benefice_usd']];
    D.drv.forEach(x => rows.push(['chauffeur', x.d.name || '', x.n, x.km.toFixed(1), r2(x.rev), r2(x.own), '', '']));
    D.veh.forEach(x => rows.push(['vehicule', x.v.plate, x.n, x.km.toFixed(1), '', r2(x.own), r2(x.e), r2(x.prof)]));
    D.ex.forEach(x => rows.push(['depense', ['carburant', 'entretien', 'autre'][+x.k] || '', '', '', '', '', r2(x.amt), new Date(x.at).toISOString().slice(0, 10) + ' ' + (x.n || '')]));
    rows.push(['total', '', '', '', r2(D.rev), r2(D.own), r2(D.e), r2(D.prof)]);
    const csv = '\ufeff' + rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = `speed-fleet-${new Date().toISOString().slice(0, 10)}.csv`; document.body.appendChild(a); a.click(); a.remove();
  }
  function drawMap() {
    const el = $('#fmap'); if (!el || !window.L) return;
    if (!map || map.getContainer() !== el) { map = L.map(el, { zoomControl: true }).setView([32.709, 36.566], 10); baseLayers(map); marks = {}; }
    const currentMap = map; setTimeout(() => { if (map === currentMap) currentMap.invalidateSize(); }, 50);
    const now = Date.now(), pts = [];
    const verified = profilesVerified && positionsVerified && ctx.state() === 'ok' && P('map');
    clearMapMarkers(!verified);
    (verified ? drivers : []).filter(d => d.online && now - (d.seen || 0) < 4 * 60e3 && d.lat != null).forEach(d => {
      marks[d.id] = L.marker([d.lat, d.lon], { icon: carIcon(d.veh, d.hd) }).addTo(map).bindTooltip(esc(d.name || ''), { permanent: true, direction: 'top' }); pts.push([d.lat, d.lon]);
    });
    if (pts.length) map.fitBounds(pts, { maxZoom: 14, padding: [30, 30] });
    $('#fmapn').textContent = !verified ? (({fr:'Positions indisponibles ou en cours de vérification.', ar:'المواقع غير متاحة أو قيد التحقق.', en:'Positions unavailable or being verified.'})[ctx.lang()] || 'Positions unavailable') : pts.length ? '' : f('mapNone');
  }
  function render() {
    const box = $('#fleetbody'); if (!box) return;
    const S = ctx.state(); // 'auth' | 'wrong' | 'ok'
    syncOrders(); syncFinance();
    let html, key;
    if (S === 'auth' || S === 'wrong') {
      fposSync();
      const am = (($('#reg-fleet') || {}).dataset || {}).amode || 'up'; key = S + ctx.lang() + am;
      if (box.dataset.k !== key) { box.innerHTML = (ctx.native ? '' : pitch()) + `<section class="fpanel fauth" id="freg">${S === 'auth' ? `<p class="note fstp">${esc(f('authS'))}</p>` : ''}<div class="reg" id="reg-fleet" data-amode="${am}">${S === 'auth' ? ctx.authHtml(am) : ctx.wrongHtml()}</div></section>`; box.dataset.k = key; }
      return;
    }
    if (uid && (!scopeCurrent() || !fleetVerified || (!own() && (!staffVerified() || !F)))) {
      fposSync();
      key = 'fleet-access-unverified-' + ctx.lang();
      if (box.dataset.k !== key) {
        const msg = ({fr:'Accès à la flotte indisponible ou en cours de vérification.', ar:'الوصول إلى الأسطول غير متاح أو قيد التحقق.', en:'Fleet access unavailable or being verified.'})[ctx.lang()];
        box.innerHTML = '<section class="fpanel"><p class="note">' + esc(msg || 'Fleet access unavailable') + '</p><button class="fghost fout" data-acc-out>' + esc(f('out')) + '</button></section>';
        box.dataset.k = key;
      }
      return;
    }
    if (!F || !ctx.reg()) { fposSync(); key = 'form' + ctx.lang() + (F ? F.status : ''); if (box.dataset.k !== key) { box.innerHTML = F ? pend(f('pendT'), f('pendS')) : regForm(); box.dataset.k = key; } return; }
    if (F.status !== 'approved') { fposSync(); key = 'st' + F.status + ctx.lang(); if (box.dataset.k !== key) { box.innerHTML = F.status === 'pending' ? pend(f('pendT'), f('pendS')) : pend(f('rejT'), f('rejS'), true); box.dataset.k = key; } return; }
    // tableau de bord (redessiné sauf la carte et les champs en cours de saisie)
    const dashKey = 'dash' + ctx.lang() + (own() ? '' : verifiedStaff.perms.join(','));
    if (box.dataset.k !== dashKey) {
      const TI = ['grid', 'users', 'map', 'car', 'doc', 'key', 'doc', 'users'];
      box.innerHTML = `<div class="fcon"><aside class="fside"><div class="fsn"><img src="icons/fleet.svg" alt="" width="30" height="30"><b>Speed <i>Fleet</i></b><span>${esc(F.name || '')}</span></div>
        <nav class="ftabs">${f('tabs').map((x, i) => tabOk(i) ? `<button data-ft="${i}" class="${i === tab ? 'on' : ''}">${fi(TI[i], 18)}<span>${esc(x)}</span></button>` : '').join('')}</nav>
        <button class="fghost fout" data-acc-out>${fi('out', 18)} <span>${esc(f('out'))}</span></button></aside>
        <main class="fmain"><header class="fdash"><div><span class="fpt">${esc(F.name || '')}${own() ? '' : ' · ' + esc(verifiedStaff.name || '')}</span><h1 id="fttl"></h1></div>${ctx.ctrBtn ? ctx.ctrBtn() : ''}<button class="fghost fout" data-acc-out title="${esc(f('out'))}">${fi('out', 18)}</button></header>
        <div id="fsvcf"></div><div id="fpane" class="fpane"></div><div id="fmapw" class="fpanel" hidden><div id="fmap"></div><p class="note" id="fmapn"></p></div></main></div>`;
      box.dataset.k = dashKey;
    }
    if (!tabOk(tab)) tab = 0; try { fposSync(); } catch (e) {}
    { const h = $('#fttl'); if (h) h.textContent = f('tabs')[tab] || ''; }
    { const sb = $('#fsvcf'); if (sb) sb.innerHTML = [0, 1, 4, 5, 6].includes(tab) ? FS.bar(SF) : ''; } // filtre Taxi / Repas / Tous
    box.querySelectorAll('[data-ft]').forEach(b => b.classList.toggle('on', +b.dataset.ft === tab));
    $('#fmapw').hidden = tab !== 2;
    const pane = $('#fpane'), typing = pane.contains(document.activeElement) && /INPUT|SELECT/.test(document.activeElement.tagName);
    if (tab === 2) { pane.innerHTML = ''; drawMap(); return; }
    syncLogs();
    if (typing) return;
    pane.innerHTML = ((tab === 4 || tab === 5) && !financialReady()) ? privateUnavailable() : tab === 0 ? kpis() : tab === 1 ? driverList() : tab === 3 ? vehicles() : tab === 5 ? accounts() : tab === 6 ? (financialReportReady() ? reports() : operationalReportsAllowed() && !financeAllowed() ? operationalReports() : financeAllowed() ? privateUnavailable() : ordersUnavailable()) : tab === 7 ? team() : ctx.stmHtml(drivers.map(d => ({ id: d.id, role: 'pro', name: d.name || '', phone: '' })), myOrders());
  }

  async function register(b) {
    const g = k => (document.querySelector(`[data-fr="${k}"]`) || {}).value?.trim() || '';
    const d = { fn: g('fn'), ln: g('ln'), co: g('co'), ph: g('ph'), nv: Math.max(1, Math.min(500, +g('nv') || 1)) };
    if (!d.fn || !d.co || !d.ph) { $('#frerr').textContent = f('req'); return; }
    b.disabled = true; $('#frerr').textContent = '';
    const me = st().uid || uid; if (me !== uid) start(me); // identifiant du compte actuel (après une inscription)
    let step = 1;
    try {
      await st().put('private', me, { role: 'fleet', fleet: d }, 'set');
      step = 2;
      await st().registerFleet(me, { name: d.co, owner: (d.fn + ' ' + d.ln).trim(), phone: d.ph, nv: d.nv, status: 'pending', vehicles: [], at: Date.now() });
    } catch (e) {
      console.warn(e); const c = (e && e.code) || '';
      $('#frerr').textContent = ctx.t('refused') + ` (${step}${c ? ' · ' + c : ''})` + (c === 'permission-denied' && step === 1 ? ' — ' + f('errAcc') : '');
      b.disabled = false;
    }
  }
  async function newCode() {
    const c = fleetCode();
    if (F.code) await st().del('fleetcodes', F.code).catch(() => {});
    await st().put('fleetcodes', c, { fleet: uid, name: F.name, at: Date.now() });
    await st().put('fleets', uid, { code: c }, true);
  }
  document.addEventListener('click', async e => {
    const t = e.target.closest('[data-ft]'); if (t) { tab = +t.dataset.ft; render(); return; }
    const b = e.target.closest('[data-fl]'); if (!b) return;
    const a = b.dataset.fl;
    if (a === 'sf') { SF = ['taxi', 'food'].includes(b.dataset.v) ? b.dataset.v : 'all'; render(); return; }
    if (a === 'goreg') { e.preventDefault(); const r = document.getElementById('freg'); if (r) r.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    if (a === 'reg') register(b);
    if (a === 'code') { if (!own()) return; b.disabled = true; const m = document.getElementById('fcmsg'); try { await newCode(); log('code', F.code ? 'renew' : 'new'); if (m) m.textContent = ''; } catch (x) { console.warn(x); if (m) m.textContent = ctx.t('refused') + (x && x.code ? ' (' + x.code + ')' : ''); } b.disabled = false; }
    if (a === 'copy') { b.textContent = copyTxt(F.code) ? '✓ ' + f('copied') : f('copy'); setTimeout(() => { b.textContent = f('copy'); }, 2000); }
    if (a === 'share') { const u = 'https://wa.me/?text=' + encodeURIComponent(f('shareMsg', F.name || '', F.code || '')); if (ctx.native) location.href = u; else window.open(u, '_blank', 'noopener'); }
    if (a === 'rm' && own() && confirm(f('rmQ'))) { const nmx = (drivers.find(d => d.id === b.dataset.id) || {}).name || ''; await st().put('pros', b.dataset.id, { fleet: '', fleetName: '', fleetCode: '', fleetVeh: '' }, true).then(() => log('drv-rm', nmx)).catch(x => console.warn(x)); }
    if (a === 'fjoin') { fjoin(b); return; }
    if (a === 'vadd') {
      const plate = $('#fvp').value.trim().slice(0, 20), model = $('#fvm').value.trim().slice(0, 40); if (!plate) { $('#fvp').focus(); return; }
      const v = { id: 'v' + Date.now().toString(36), plate, model, type: +$('#fvt').value };
      await st().put('fleets', uid, { vehicles: [...(F.vehicles || []), v] }, true).then(() => log('veh-add', plate + ' ' + model)).catch(x => console.warn(x)); if ($('#fvp')) $('#fvp').value = ''; if ($('#fvm')) $('#fvm').value = ''; document.activeElement.blur && document.activeElement.blur(); render();
    }
    if (a === 'vdel') { const pl = ((F.vehicles || []).find(v => v.id === b.dataset.id) || {}).plate || ''; await st().put('fleets', uid, { vehicles: (F.vehicles || []).filter(v => v.id !== b.dataset.id) }, true).then(() => log('veh-del', pl)).catch(x => console.warn(x)); }
  });
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-fac]'); if (!b || !F) return; const a = b.dataset.fac, R = ctx.rate ? ctx.rate() : 1;
    if (['hcsv','hmax','share','csv','eadd','edel'].includes(a) && !financialReady()) return;
    if (['rpdf','rcsv'].includes(a) && !financialReportReady() && (!operationalReportsAllowed() || financeAllowed())) return;
    if (a === 'per') { aper = +b.dataset.v; render(); }
    if (a === 'hcsv') { hoursCsv(); return; }
    if (a === 'hmax') { const v = Math.min(24, Math.max(0, Math.round(+$('#fhmax').value || 0))); await saveFinance({ hmax: v }).then(() => log('hmax', v)).catch(x => console.warn(x)); return; }
    if (a === 'share') { const v = Math.min(100, Math.max(0, Math.round(+$('#fshare').value || 0))); try { await saveFinance({ share: v }); await log('share', v + ' %'); const m = $('#famsg'); if (m && financialReady()) m.textContent = '✓ ' + g('saved'); } catch (x) { console.warn(x); const m = $('#famsg'); if (m) m.textContent = ctx.t('refused'); } }
    if (a === 'csv') accCsv();
    if (a === 'eadd') { const amt = (+$('#fea').value || 0) / R; if (!(amt > 0)) { $('#fea').focus(); return; }
      const x = { id: 'e' + Date.now().toString(36), vid: $('#fev').value, k: +$('#fek').value, amt: +amt.toFixed(4), n: $('#fen').value.trim().slice(0, 60), at: Date.now() };
      await saveFinance({ exp: [...((A || {}).exp || []), x].slice(-500) }).then(() => log('exp-add', (g('eKind')[x.k] || '') + ' ' + x.amt.toFixed(2) + ' $ ' + x.n)).catch(x => console.warn(x)); }
    if (a === 'edel') { const ex = ((A || {}).exp || []).find(x => x.id === b.dataset.id) || {}; await saveFinance({ exp: ((A || {}).exp || []).filter(x => x.id !== b.dataset.id) }).then(() => log('exp-del', (+ex.amt || 0).toFixed(2) + ' $ ' + (ex.n || ''))).catch(x => console.warn(x)); }
    if (a === 'rpdf') { reportPdf(); return; }
    if (a === 'rcsv') { reportCsv(); return; }
    if (a === 'lmore') {
      if (!logsAllowed() || !logReady) return;
      const generation = fleetEpoch, epoch = logPageEpoch, seq = logEpoch, last = (LOGX.length ? LOGX : LOG).slice(-1)[0];
      const current = () => generation === fleetEpoch && seq === logEpoch && epoch === logPageEpoch && logsAllowed() && logReady;
      try { const L = await st().pageIdVerified('fleetlog', [['fleet', '==', uid]], 50, last ? last.id : null); if (!current()) return; const prev = LOGX.length ? LOGX : LOG.slice(); LOGX = prev.concat(L.filter(x => !prev.some(y => y.id === x.id))); LOGM = L.length === 50; }
      catch (x) { if (!current()) return; LOGX = []; LOGM = null; console.warn(x); }
      if (current()) render(); return;
    }
    if (['inv', 'invdel', 'invcp', 'srm'].includes(a) && !teamReady()) return;
    if (a === 'inv') { invite(b); return; }
    if (a === 'invdel') { if (!INV.some(x => x.id === b.dataset.id && x.until > Date.now())) return; await st().del('fsinv', b.dataset.id).then(() => log('inv-del', b.dataset.id)).catch(x => console.warn(x)); return; }
    if (a === 'invcp') { if (!INV.some(x => x.id === b.dataset.id && x.until > Date.now())) return; b.textContent = copyTxt(b.dataset.id) ? '✓' : b.dataset.id; return; }
    if (a === 'srm' && STAFF.some(x => x.id === b.dataset.id) && confirm(px('sRmQ')) && teamReady()) { const sm = STAFF.find(x => x.id === b.dataset.id) || {}; await st().del('fstaff', b.dataset.id).then(() => log('staff-rm', sm.name || '')).catch(x => console.warn(x)); return; }
  });
  document.addEventListener('change', async e => {
    const ct = e.target.closest('[data-fct]'); if (ct && F) { if (!financialReady()) return; const id = ct.dataset.fct, row = ct.closest('.fctr'), q = k => (row.querySelector(`[data-fct="${id}"][data-k="${k}"]`) || {}).value || '';
      const c = { t: q('t') || 'com', v: Math.max(0, +q('v') || 0), s: q('s') || '' }; if (c.t !== 'com') c.v = +(c.v / (ctx.rate ? ctx.rate() : 1)).toFixed(4); else c.v = Math.min(100, Math.round(c.v));
      const C = { ...((A || {}).contracts || {}), [id]: c }; await saveFinance({ contracts: C }).then(() => log('contract', ((drivers.find(d => d.id === id) || {}).name || '') + ' · ' + c.t + ' ' + c.v + (c.s ? ' · ' + c.s : ''))).catch(x => console.warn(x)); return; }
    const sp = e.target.closest('[data-fsp]'); if (sp && teamReady()) { const sm = STAFF.find(x => x.id === sp.dataset.fsp); if (!sm) return; const L = [...sp.closest('.fstf').querySelectorAll('[data-fsp]')].filter(x => x.checked).map(x => x.dataset.p); if (!L.length) { sp.checked = true; return; }
      await st().put('fstaff', sm.id, { perms: L }, true).then(() => log('staff-perm', (sm.name || '') + ' : ' + L.join(', '))).catch(x => console.warn(x)); return; }
    const sh = e.target.closest('[data-fsh]'); if (sh && F) { if (!financialReady()) return; const v = sh.value === '' ? null : Math.min(100, Math.max(0, Math.round(+sh.value))); const S2 = { ...((A || {}).shares || {}) }; if (v == null) delete S2[sh.dataset.fsh]; else S2[sh.dataset.fsh] = v; await saveFinance({ shares: S2 }).catch(x => console.warn(x)); return; }
    const vd = e.target.closest('[data-fvd]'); if (vd && F) { await st().put('fleets', uid, { vehicles: (F.vehicles || []).map(v => v.id === vd.dataset.id ? { ...v, [vd.dataset.fvd]: vd.value } : v) }, true).catch(x => console.warn(x)); return; }
  });
  document.addEventListener('change', e => {
    const s = e.target.closest('[data-fv]'); if (!s || !F || !profilesVerified || !P('drivers')) return;
    st().put('pros', s.dataset.fv, { fleetVeh: s.value }, true).then(() => { s.blur(); log('veh-set', ((drivers.find(d => d.id === s.dataset.fv) || {}).name || '') + ' → ' + (((F.vehicles || []).find(v => v.id === s.value) || {}).plate || '—')); }).catch(x => console.warn(x));
  });
  // ---------- contrats : commission (%), location du véhicule (par semaine) ou salaire (par mois) ----------
  const CT = ['com', 'rent', 'sal'];
  function ownOf(id, rev, from, l) {
    const c = ((A || {}).contracts || {})[id];
    if (!c || !c.t || c.t === 'com') return rev * (c && c.v != null && c.v !== '' ? +c.v : shareOf(id)) / 100;
    const now = Date.now(), s0 = c.s ? new Date(c.s).getTime() : 0, base = from || s0 || (l.length ? Math.min(...l.map(o => o.doneAt || now)) : now), f0 = Math.max(base, s0 || 0);
    const days = Math.max(0, (now - f0) / DAY);
    return c.t === 'rent' ? (+c.v || 0) * days / 7 : rev - (+c.v || 0) * days / 30;
  }
  function ctrEd(id) {
    const c = ((A || {}).contracts || {})[id] || { t: 'com', v: ((A || {}).shares || {})[id] ?? '' }, R = ctx.rate ? ctx.rate() : 1, dis = P('accounts') ? '' : 'disabled';
    const v = c.t === 'com' ? (c.v ?? '') : c.v != null && c.v !== '' ? +(c.v * R).toFixed(2) : '';
    return `<div class="fctr"><label><span class="note">${esc(px('cT'))}</span><select data-fct="${esc(id)}" data-k="t" ${dis}>${CT.map((k, i) => `<option value="${k}" ${c.t === k ? 'selected' : ''}>${esc(px('cTs')[i])}</option>`).join('')}</select></label>
      <label><span class="note">${esc(px('cV')[Math.max(0, CT.indexOf(c.t || 'com'))])}</span><input type="number" min="0" step="any" data-fct="${esc(id)}" data-k="v" value="${esc(v)}" placeholder="${c.t === 'com' ? +((A || {}).share || 0) : ''}" ${dis}></label>
      <label><span class="note">${esc(px('cS'))}</span><input type="date" data-fct="${esc(id)}" data-k="s" value="${esc(c.s || '')}" ${dis}></label></div>`;
  }
  // ---------- performances (par période) ----------
  function perfData() {
    const now = Date.now(), from = perFrom(), O = myOrders(), stars = l => l.length ? l.reduce((a, r) => a + (+r.stars || 0), 0) / l.length : null;
    return drivers.map(d => {
      const mine = O.filter(o => o.pid === d.id), done = mine.filter(o => o.status === 3 && (o.doneAt || 0) >= from), canc = mine.filter(o => o.status === -1 && (o.createdAt || 0) >= from);
      const rev = done.reduce((a, o) => a + net(o), 0), cash = done.filter(o => o.paid !== 'wallet'), mins = wkMin(d, Math.max(from, now - 400 * DAY) - (Math.max(from, now - 400 * DAY) % DAY), now + DAY);
      const rv = revs.filter(r => r.pid === d.id && (r.at || 0) >= from);
      return { d, n: done.length, canc: canc.length, rev, own: ownOf(d.id, rev, from, done), km: done.reduce((a, o) => a + (+o.km || 0), 0), mins, perH: mins > 0 ? rev / (mins / 60) : 0,
        cashIn: cash.reduce((a, o) => a + (+o.total || 0), 0), due: cash.reduce((a, o) => a + (ctx.due ? ctx.due(o) : 0), 0), stars: stars(rv), nrev: rv.length, ctr: ((A || {}).contracts || {})[d.id] || null };
    });
  }
  function perfLine(d) {
    if (!ordersReady()) return '';
    const x = (financialReady() ? perfData() : operationalData()).find(y => y.d.id === d.id); if (!x) return '';
    return `<div class="fperf note">📊 ${esc(px('per')[aper] || '')} : ${x.n} ${esc(g('trips'))} · ${x.stars != null ? '★ ' + x.stars.toFixed(1) + ' · ' : ''}${esc(hrs(x.mins))} h${financialReady() ? ' · ' + esc(px('cashL')) + ' ' + esc(ctx.money(x.cashIn)) : ''}</div>`;
  }
  // Operational reports do not depend on private accounting fields or calculate earnings.
  function operationalData() {
    const now = Date.now(), from = perFrom(), O = myOrders();
    return drivers.map(d => {
      const mine = O.filter(o => o.pid === d.id);
      const done = mine.filter(o => o.status === 3 && (o.doneAt || 0) >= from);
      const rv = revs.filter(r => r.pid === d.id && (r.at || 0) >= from);
      return { d, n: done.length, canc: mine.filter(o => o.status === -1 && (o.createdAt || 0) >= from).length,
        stars: rv.length ? rv.reduce((a, r) => a + (+r.stars || 0), 0) / rv.length : null, nrev: rv.length,
        mins: wkMin(d, Math.max(from, now - 400 * DAY) - (Math.max(from, now - 400 * DAY) % DAY), now + DAY),
        km: done.reduce((a, o) => a + (+o.km || 0), 0) };
    });
  }
  const opColumns = () => [0,1,2,3,4,6,11].map(i => px('cols')[i]);
  const opRows = () => operationalData().map(x => [x.d.name || '', x.n, x.canc, x.stars == null ? '—' : '★ ' + x.stars.toFixed(1) + ' (' + x.nrev + ')', hrs(x.mins), x.km.toFixed(0), f('st')[x.d.status] || x.d.status || '']);
  function operationalReports() {
    const L = operationalData();
    return `<section class="fpanel"><b>📊 ${esc(px('rT'))}</b><div class="fchips">${g('per').map((x,i) => `<button data-fac="per" data-v="${i}" class="${i === aper ? 'on' : ''}">${esc(x)}</button>`).join('')}</div>
      <div class="ftiles">${[[px('kTrips'), L.reduce((a,x) => a+x.n,0)], [px('kCanc'), L.reduce((a,x) => a+x.canc,0)]].map(([l,v]) => `<div class="ftile"><span>${esc(l)}</span><strong>${v}</strong></div>`).join('')}</div>
      <div class="fbtns"><button class="pri" data-fac="rpdf">🖨️ ${esc(px('pdf'))}</button><button data-fac="rcsv">⬇️ ${esc(px('xls'))}</button></div></section>
      <section class="fpanel"><b>${esc(px('pT'))}</b><div class="ftw"><table class="ftab"><thead><tr>${opColumns().map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${opRows().map(r => `<tr>${r.map(c => `<td>${esc(String(c))}</td>`).join('')}</tr>`).join('')}</tbody></table></div></section>`;
  }
  const lbl = k => px('ev')[k] || k;
  function reports() {
    const L = perfData(), m = ctx.money, T0 = L.reduce((a, x) => ({ n: a.n + x.n, canc: a.canc + x.canc, rev: a.rev + x.rev, own: a.own + x.own, cashIn: a.cashIn + x.cashIn, due: a.due + x.due, mins: a.mins + x.mins }), { n: 0, canc: 0, rev: 0, own: 0, cashIn: 0, due: 0, mins: 0 });
    const logs = LOGX.length ? LOGX : LOG;
    return `<section class="fpanel"><b>📊 ${esc(px('rT'))}</b><div class="fchips">${g('per').map((x, i) => `<button data-fac="per" data-v="${i}" class="${i === aper ? 'on' : ''}">${esc(x)}</button>`).join('')}</div>
      <div class="ftiles">${[[px('kTrips'), String(T0.n)], [px('kCanc'), String(T0.canc)], [g('rev'), m(T0.rev)], [g('own'), m(T0.own)], [px('cashL'), m(T0.cashIn)], [px('dueL'), m(T0.due)]].map(([l, v]) => `<div class="ftile"><span>${esc(l)}</span><strong>${esc(v)}</strong></div>`).join('')}</div>
      <div class="fbtns"><button class="pri" data-fac="rpdf">🖨️ ${esc(px('pdf'))}</button><button data-fac="rcsv">⬇️ ${esc(px('xls'))}</button></div><p class="note">${esc(px('dueN'))}</p></section>
      <section class="fpanel"><b>${esc(px('pT'))}</b>${L.length ? `<div class="ftw"><table class="ftab"><thead><tr>${px('cols').map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${L.map(x => `<tr><td><b>${esc(x.d.name || '')}</b><br><span class="note">${esc(px('cTs')[Math.max(0, CT.indexOf((x.ctr && x.ctr.t) || 'com'))])}</span></td><td>${x.n}</td><td>${x.canc}</td><td>${x.stars != null ? '★ ' + x.stars.toFixed(1) + ' (' + x.nrev + ')' : '—'}</td><td>${esc(hrs(x.mins))}</td><td>${esc(m(x.perH))}</td><td>${x.km.toFixed(0)}</td><td>${esc(m(x.rev))}</td><td><b>${esc(m(x.own))}</b></td><td>${esc(m(x.cashIn))}</td><td>${esc(m(x.due))}</td><td>${esc(f('st')[x.d.status] || x.d.status || '')}</td></tr>`).join('')}</tbody></table></div>` : `<p class="note">${esc(f('none'))}</p>`}
      <p class="note">${esc(px('docN'))}</p></section>
      ${own() ? `<section class="fpanel"><b>🗒️ ${esc(px('lT'))}</b><p class="note">${esc(px('lS'))}</p>${!logReady ? privateUnavailable() : logs.length ? `<div class="alog">${logs.map(x => `<div class="alr"><span class="note">${esc(new Date(x.at).toLocaleString())} · ${esc(x.bn || '')}</span> <b>${esc(lbl(x.a))}</b> ${esc(x.d || '')}</div>`).join('')}</div>${LOGM !== false && logs.length >= 50 ? `<button data-fac="lmore">${esc(px('lMore'))}</button>` : ''}` : `<p class="note">${esc(px('lNone'))}</p>`}</section>` : ''}`;
  }
  function reportCsv() {
    if (!financialReportReady()) { if (operationalReportsAllowed() && !financeAllowed()) exportReportCsv([opColumns(), ...opRows()]); return; }
    const L = perfData(), r2 = n => (+n || 0).toFixed(2), D = accData();
    const rows = [['rapport', 'Speed Fleet', F.name || '', g('per')[aper], new Date().toISOString().slice(0, 10)], [], ['chauffeur', 'contrat', 'courses', 'annulees', 'note', 'avis', 'heures', 'gains_par_heure_usd', 'km', 'gains_nets_usd', 'part_proprietaire_usd', 'especes_encaissees_usd', 'commission_speed_due_usd', 'statut']];
    L.forEach(x => rows.push([x.d.name || '', (x.ctr && x.ctr.t) || 'com', x.n, x.canc, x.stars != null ? x.stars.toFixed(2) : '', x.nrev, (x.mins / 60).toFixed(2), r2(x.perH), x.km.toFixed(1), r2(x.rev), r2(x.own), r2(x.cashIn), r2(x.due), x.d.status || '']));
    rows.push([], ['vehicule', 'modele', 'courses', 'km', 'part_proprietaire_usd', 'depenses_usd', 'benefice_usd', 'assurance', 'carte_grise']);
    D.veh.forEach(x => rows.push([x.v.plate, x.v.model || '', x.n, x.km.toFixed(1), r2(x.own), r2(x.e), r2(x.prof), x.v.ins || '', x.v.reg || '']));
    rows.push([], ['depense', 'vehicule', 'montant_usd', 'date', 'note']); D.ex.forEach(x => rows.push([['carburant', 'entretien', 'autre'][+x.k] || '', ((F.vehicles || []).find(v => v.id === x.vid) || {}).plate || '', r2(x.amt), new Date(x.at).toISOString().slice(0, 10), x.n || '']));
    rows.push([], ['total', '', '', '', '', '', '', '', '', r2(D.rev), r2(D.own), '', '', ''], ['depenses', r2(D.e)], ['benefice_proprietaire', r2(D.prof)]);
    exportReportCsv(rows);
  }
  function exportReportCsv(rows) {
    const csv = '\ufeff' + rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = `speed-fleet-rapport-${new Date().toISOString().slice(0, 10)}.csv`; document.body.appendChild(a); a.click(); a.remove();
  }
  // rapport PDF : page imprimable (Imprimer › Enregistrer en PDF), en arabe de droite à gauche si besoin
  function reportPdf() {
    if (!financialReportReady()) {
      if (!operationalReportsAllowed() || financeAllowed()) return;
      const e2 = x => esc(String(x));
      printFleetReport(`<!doctype html><html lang="${ctx.lang()}" dir="${ctx.lang() === 'ar' ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><title>Speed Fleet</title><style>body{font-family:system-ui,Arial,sans-serif;margin:24px}table{width:100%;border-collapse:collapse;font-size:12px}th,td{border:1px solid #ccc;padding:6px;text-align:start}th{background:#f3f3f3}</style></head><body><h1>Speed Fleet · ${e2(F.name || '')}</h1><p>${e2(g('per')[aper])}</p><table><thead><tr>${opColumns().map(c => `<th>${e2(c)}</th>`).join('')}</tr></thead><tbody>${opRows().map(r => `<tr>${r.map(c => `<td>${e2(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></body></html>`);
      return;
    }
    const L = perfData(), D = accData(), m = ctx.money, rtl = ctx.lang() === 'ar', e2 = x => esc(String(x));
    const html = `<!doctype html><html lang="${ctx.lang()}" dir="${rtl ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><title>Speed Fleet</title><style>body{font-family:system-ui,Arial,sans-serif;margin:24px;color:#111}h1{font-size:20px;margin:0}h2{font-size:15px;margin:18px 0 6px}table{width:100%;border-collapse:collapse;font-size:11px}th,td{border:1px solid #ccc;padding:4px 6px;text-align:start}th{background:#f3f3f3}.k{display:flex;gap:10px;flex-wrap:wrap}.k div{border:1px solid #ddd;border-radius:8px;padding:6px 10px}.k b{display:block;font-size:14px}.n{color:#666;font-size:11px}</style></head><body>
      <h1>Speed Fleet · ${e2(F.name || '')}</h1><p class="n">${e2(px('rT'))} · ${e2(g('per')[aper])} · ${e2(new Date().toLocaleString())}</p>
      <div class="k">${[[g('rev'), m(D.rev)], [g('own'), m(D.own)], [g('exp'), m(D.e)], [g('prof'), m(D.prof)]].map(([a, b]) => `<div>${e2(a)}<b>${e2(b)}</b></div>`).join('')}</div>
      <h2>${e2(px('pT'))}</h2><table><thead><tr>${px('cols').map(c => `<th>${e2(c)}</th>`).join('')}</tr></thead><tbody>${L.map(x => `<tr><td>${e2(x.d.name || '')}</td><td>${x.n}</td><td>${x.canc}</td><td>${x.stars != null ? x.stars.toFixed(1) : '—'}</td><td>${e2(hrs(x.mins))}</td><td>${e2(m(x.perH))}</td><td>${x.km.toFixed(0)}</td><td>${e2(m(x.rev))}</td><td>${e2(m(x.own))}</td><td>${e2(m(x.cashIn))}</td><td>${e2(m(x.due))}</td><td>${e2(f('st')[x.d.status] || '')}</td></tr>`).join('')}</tbody></table>
      <h2>${e2(g('byVeh'))}</h2><table><thead><tr><th>${e2(f('vPlate'))}</th><th>${e2(f('vModel'))}</th><th>${e2(g('trips'))}</th><th>km</th><th>${e2(g('own'))}</th><th>${e2(g('exp'))}</th><th>${e2(g('prof'))}</th></tr></thead><tbody>${D.veh.map(x => `<tr><td>${e2(x.v.plate)}</td><td>${e2(x.v.model || '')}</td><td>${x.n}</td><td>${x.km.toFixed(0)}</td><td>${e2(m(x.own))}</td><td>${e2(m(x.e))}</td><td>${e2(m(x.prof))}</td></tr>`).join('')}</tbody></table>
      <p class="n">${e2(px('dueN'))}</p></body></html>`;
    printFleetReport(html);
  }
  function printFleetReport(html) {
    const fr = document.createElement('iframe'); fr.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0'; document.body.appendChild(fr);
    fr.contentDocument.open(); fr.contentDocument.write(html); fr.contentDocument.close();
    setTimeout(() => { try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (x) { console.warn(x); } setTimeout(() => fr.remove(), 60000); }, 300);
  }
  // ---------- équipe : employés de la flotte avec droits séparés (seul le propriétaire les donne) ----------
  const PERMS = ['drivers', 'map', 'vehicles', 'accounts']; let invMsg = '';
  function team() {
    if (!teamReady()) return operationalUnavailable();
    return `<section class="fpanel"><b>👤 ${esc(px('tT'))}</b><p class="note">${esc(px('tS'))}</p>
      <label><span>${esc(px('tName'))}</span><input id="fsin" maxlength="40"></label><div class="fperms">${PERMS.map(k => `<label class="chk"><input type="checkbox" data-fip="${k}" ${k === 'drivers' ? 'checked' : ''}> ${esc(px('pm')[k])}</label>`).join('')}</div>
      <button class="pri" data-fac="inv">${esc(px('tInv'))}</button><p class="err" id="fsimsg">${esc(invMsg)}</p>
      ${INV.length ? `<b>${esc(px('tPend'))}</b><div class="frows">${INV.map(x => `<div class="frow2"><span class="fnm"><b>${esc(x.name || '')}</b> <span class="note">${esc((x.perms || []).map(k => px('pm')[k]).join(', '))} · ${esc(px('tUntil'))} ${esc(new Date(x.until).toLocaleDateString())}</span></span><button data-fac="invcp" data-id="${esc(x.id)}">${esc(x.id)}</button><button class="fghost" data-fac="invdel" data-id="${esc(x.id)}">✕</button></div>`).join('')}</div>` : ''}</section>
      <section class="fpanel"><b>${esc(px('tList'))} (${STAFF.length})</b>${STAFF.length ? `<div class="frows">${STAFF.map(x => `<div class="frow2 fstf"><span class="fnm"><b>${esc(x.name || '')}</b></span><span class="fperms">${PERMS.map(k => `<label class="chk"><input type="checkbox" data-fsp="${esc(x.id)}" data-p="${k}" ${(x.perms || []).includes(k) ? 'checked' : ''}> ${esc(px('pm')[k])}</label>`).join('')}</span><button class="fghost fdanger" data-fac="srm" data-id="${esc(x.id)}">${esc(px('tRm'))}</button></div>`).join('')}</div>` : `<p class="note">${esc(px('tNone'))}</p>`}</section>`;
  }
  async function invite(b) {
    if (!teamReady()) return;
    const generation = fleetEpoch, current = () => generation === fleetEpoch && own();
    const name = ($('#fsin').value || '').trim().slice(0, 40), perms = [...document.querySelectorAll('[data-fip]')].filter(x => x.checked).map(x => x.dataset.fip), msg = $('#fsimsg');
    if (!name || !perms.length) { invMsg = msg.textContent = px('tReq'); return; }
    const code = [...crypto.getRandomValues(new Uint32Array(8))].map(x => CODEA[x % CODEA.length]).join('');
    b.disabled = true; msg.textContent = '';
    try { await st().put('fsinv', code, { fleet: uid, name, perms, used: false, until: Date.now() + 7 * DAY, at: Date.now() }); if (!current()) return; log('inv', name + ' · ' + perms.join(', ')); if (!teamReady()) return; invMsg = px('tCode', code); const m2 = $('#fsimsg'); if (m2) m2.textContent = invMsg; const input = $('#fsin'); if (input) input.value = ''; }
    catch (x) { console.warn(x); if (!current() || !teamReady()) return; invMsg = ctx.t('refused'); const m2 = $('#fsimsg'); if (m2) m2.textContent = invMsg; }
    b.disabled = false;
  }
  async function fjoin(b) {
    const code = String(($('#fsjc') || {}).value || '').toUpperCase().replace(/[^A-Z0-9]/g, ''), er = $('#fsjerr'); er.textContent = '';
    const inv = code.length === 8 ? await st().get('fsinv', code).catch(() => null) : null;
    if (!inv || inv.used || !(inv.until > Date.now())) { er.textContent = px('jBad'); return; }
    b.disabled = true; const me = st().uid, n = { fleet: inv.fleet, perms: inv.perms || [], name: inv.name || '' };
    const ok = await st().batch([['private', me, { role: 'fstaff', fstaff: { fleet: n.fleet, name: n.name, at: Date.now() } }], ['fstaff', me, { ...n, code, at: Date.now() }], ['fsinv', code, { used: true, usedBy: me, usedAt: Date.now() }]]).then(() => true).catch(x => { console.warn(x); return false; });
    b.disabled = false; if (!ok) { er.textContent = ctx.t('refused'); return; }
    ctx.setFstaff(n);
  }
  return { start, render, fleet: () => F };
}

// ---------- côté chauffeur (Speed Driver › Profil) : rejoindre ou quitter une flotte ----------
const DTX = {
  fr: { t: 'Flotte', s: 'Vous travaillez pour un propriétaire de flotte ? Tapez son code d’invitation.', ph: 'Code (6 caractères)', join: 'Rejoindre', in: n => `Vous faites partie de la flotte « ${n} ».`, leave: 'Quitter la flotte', bad: 'Code inconnu.' },
  ar: { t: 'الأسطول', s: 'تعمل لدى صاحب أسطول؟ اكتب رمز الدعوة.', ph: 'الرمز (6 أحرف)', join: 'انضمام', in: n => `أنت ضمن أسطول «${n}».`, leave: 'مغادرة الأسطول', bad: 'رمز غير معروف.' },
  en: { t: 'Fleet', s: 'Do you work for a fleet owner? Type their invitation code.', ph: 'Code (6 characters)', join: 'Join', in: n => `You are part of the “${n}” fleet.`, leave: 'Leave fleet', bad: 'Unknown code.' }
};
export function driverFleetHtml(lang, esc, me) {
  const d = DTX[lang] || DTX.fr;
  return `<div class="card"><b>🚖 ${esc(d.t)}</b>${me.fleet ? `<p class="note">${esc(d.in(me.fleetName || ''))}</p><button data-dfl="leave">${esc(d.leave)}</button>` : `<p class="note">${esc(d.s)}</p><div class="row"><input id="dflc" maxlength="6" autocapitalize="characters" placeholder="${esc(d.ph)}"><button class="pri" data-dfl="join">${esc(d.join)}</button></div><p class="err" id="dflerr"></p>`}</div>`;
}
export async function driverFleetAction(a, store, uid, me, lang) {
  if (a === 'leave') { await store.put('pros', uid, { fleet: '', fleetName: '', fleetCode: '', fleetVeh: '' }, true); return { fleet: '', fleetName: '' }; }
  const c = String(document.getElementById('dflc').value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const x = c.length === 6 ? await store.get('fleetcodes', c).catch(() => null) : null;
  if (!x) { document.getElementById('dflerr').textContent = (DTX[lang] || DTX.fr).bad; return null; }
  await store.put('pros', uid, { fleet: x.fleet, fleetName: x.name || '', fleetCode: c }, true);
  return { fleet: x.fleet, fleetName: x.name || '' };
}
