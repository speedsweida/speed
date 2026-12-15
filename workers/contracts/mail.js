// E-mails des contrats (arabe, de droite à gauche) : copie signée (PDF joint) et alertes d'échéance pour l'équipe
import { frame, esc } from '../topup/mail.js';
import { DOCN } from '../../js/ctrnames.js';
const when = ts => new Date(ts).toLocaleString('ar-SY-u-nu-latn', { timeZone: 'Asia/Damascus', dateStyle: 'long', timeStyle: 'medium' });
const row = (k, v, ltr) => `<tr><td style="color:#666;padding:4px 0 4px 12px;vertical-align:top;white-space:nowrap">${esc(k)}</td><td style="padding:4px 0;${ltr ? 'direction:ltr;text-align:right;word-break:break-all' : ''}"><b>${esc(v)}</b></td></tr>`;
export const signedHtml = (c, s) => frame('نسخة العقد الموقّع', `<p style="margin:0 0 12px"><b>تم توقيع العقد إلكترونياً ✅</b></p>
<p style="margin:0 0 16px">تجدون في المرفق نسخة PDF كاملة من «${esc(c.title)}» المبرم بين <b>${esc(c.co.name)}</b> و<b>${esc(c.party.name)}</b>. احتفظوا بها. النسخة نفسها متاحة للتنزيل داخل التطبيق.</p>
<table role="presentation" style="font-size:13px">${row('رقم العقد', c.no, 1)}${row('الإصدار', String(c.rev))}${row('العمولة المتفق عليها', c.comm + ' %')}${row('الموقّع', s.name)}${row('تاريخ التوقيع', when(s.at) + ' (توقيت دمشق)')}${c.endsAt ? row('ينتهي في', when(c.endsAt)) : ''}${row('بصمة العقد SHA-256', s.hash, 1)}</table>`);
const what = x => x.k === 'contract' ? `العقد ${x.no}` : x.k === 'end' ? `إنهاء مبرمج للعقد ${x.no}` : `وثيقة: ${DOCN.ar[x.d === 'lic' && x.kind !== 'pro' ? 'lic_b' : x.d] || x.d}`;
export const alertHtml = L => frame('تنبيه العقود والوثائق', `<p style="margin:0 0 12px"><b>عقود ووثائق بحاجة إلى متابعة</b></p>
<table role="presentation" width="100%" style="font-size:14px;border-collapse:collapse">${L.slice(0, 100).map(x => `<tr><td style="border-top:1px solid #ddd;padding:7px 0"><b>${esc(x.name)}</b><br>${esc(what(x))}</td><td style="border-top:1px solid #ddd;padding:7px 0">${esc(x.date)}<br>${x.left < 0 ? 'انتهت الصلاحية' : x.left === 0 ? 'ينتهي اليوم' : `بعد ${x.left} يوماً`}</td></tr>`).join('')}</table>
<p style="margin:16px 0 0">للمتابعة: Speed Admin › العقود والوثائق › التنبيهات.</p>`);
