// Noms des documents demandés aux partenaires (applis et e-mails)
export const DOCN = {
  ar: { id: 'الهوية الشخصية', selfie: 'صورة شخصية', car_out: 'المركبة من الخارج', car_in: 'المركبة من الداخل', reg: 'أوراق المركبة', lic: 'رخصة القيادة', cert: 'وثيقة إضافية', shop: 'واجهة المحل', creg: 'السجل التجاري', vehs: 'أوراق مركبات الأسطول', other: 'وثيقة إضافية', lic_b: 'رخصة مزاولة النشاط' },
  en: { id: 'ID card', selfie: 'Selfie', car_out: 'Vehicle: outside', car_in: 'Vehicle: inside', reg: 'Vehicle registration', lic: 'Driving licence', cert: 'Additional document', shop: 'Shop front', creg: 'Commercial register', vehs: 'Fleet vehicle papers', other: 'Additional document', lic_b: 'Business licence' },
  fr: { id: 'Pièce d’identité', selfie: 'Selfie', car_out: 'Véhicule : extérieur', car_in: 'Véhicule : intérieur', reg: 'Carte grise', lic: 'Permis de conduire', cert: 'Document supplémentaire', shop: 'Devanture', creg: 'Registre du commerce', vehs: 'Papiers des véhicules', other: 'Document supplémentaire', lic_b: 'Licence d’exploitation' } };
export const docName = (lang, kind, k) => (DOCN[lang] || DOCN.ar)[k === 'lic' && kind !== 'pro' ? 'lic_b' : k] || k;
