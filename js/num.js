// Numéro de commande, dans le sens de la langue : « رقم 401 » en arabe (avant : « n° 401 » s'affichait « 401 °n »), « n° 401 » sinon.
export const noW = l => (l || (typeof document !== 'undefined' && document.documentElement.lang) || 'ar') === 'ar' ? 'رقم' : 'n°';
