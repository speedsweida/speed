// UN SEUL texte pour l'état d'une commande, dans toutes les applis (Go, Driver, Fleet, Admin, Support) : mêmes mots au même moment.
// Repas : les cinq étapes du restaurant à la porte ; taxi : les mots d'une course. null : autre service (chaque appli garde ses mots).
const X = { fr: { x: 'Annulée', food: ['Reçue', 'Préparation', 'Prête', 'En route', 'Livrée'], taxi: ['Recherche d’un chauffeur', 'Chauffeur en route', 'En course', 'Terminée'] },
  ar: { x: 'ملغى', food: ['استُلم', 'تحضير', 'جاهز', 'في الطريق', 'تم التوصيل'], taxi: ['جارٍ البحث عن سائق', 'السائق في الطريق', 'في الرحلة', 'انتهت الرحلة'] },
  en: { x: 'Cancelled', food: ['Received', 'Preparing', 'Ready', 'On the way', 'Delivered'], taxi: ['Looking for a driver', 'Driver on the way', 'On the trip', 'Completed'] } };
export const foodN = o => { const r = o.rstatus; return o.status === 3 ? 5 : o.status === 2 || r === 'picked' ? 4 : r === 'ready' ? 3 : r === 'accepted' ? 2 : 1; };
export function stateText(o, lang, cancelled) { const L = X[lang] || X.ar; if (o.status === -1) return cancelled || L.x; if (o.service === 'food' && o.rid) return L.food[foodN(o) - 1]; if (o.service === 'taxi') return L.taxi[o.status] || ''; return null; }
