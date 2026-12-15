// E-mail « copie du contrat signé » : texte intégral, conditions et preuve de signature (arabe, de droite à gauche)
import { frame, esc } from '../topup/mail.js';
const when = ts => new Date(ts).toLocaleString('ar-SY-u-nu-latn', { timeZone: 'Asia/Damascus', dateStyle: 'long', timeStyle: 'medium' });
const row = (k, v, ltr) => `<tr><td style="color:#666;padding:4px 0 4px 12px;vertical-align:top;white-space:nowrap">${esc(k)}</td><td style="padding:4px 0;${ltr ? 'direction:ltr;text-align:right;word-break:break-all' : ''}"><b>${esc(v)}</b></td></tr>`;
export const signedHtml = (c, s) => frame('نسخة العقد الموقّع', `<p style="margin:0 0 12px"><b>تم توقيع العقد إلكترونياً ✅</b></p>
<p style="margin:0 0 16px">هذه نسخة كاملة من العقد المبرم بين <b>${esc(c.co.name)}</b> و<b>${esc(c.party.name)}</b>. نسخة PDF مع التوقيع متاحة في التطبيق.</p>
<h2 style="font-size:18px;margin:0 0 8px">${esc(c.title)}</h2>
<div style="white-space:pre-wrap;border:1px solid #ddd;border-radius:8px;padding:14px;font-size:14px;line-height:1.9">${esc(c.body)}</div>
<h3 style="font-size:16px;margin:18px 0 6px">بيانات التوقيع</h3>
<table role="presentation" style="font-size:13px">${row('رقم العقد', c.no, 1)}${row('الإصدار', String(c.rev))}${row('الموقّع', s.name)}${row('معرّف الحساب', s.uid, 1)}${s.email ? row('البريد', s.email, 1) : ''}${row('تاريخ التوقيع', when(s.at) + ' (توقيت دمشق)')}${row('بصمة العقد SHA-256', s.hash, 1)}</table>`);
