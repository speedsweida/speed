// Messages électroniques de Speed (arabe, de droite à gauche), avec le logo intégré (pièce jointe « cid »).
import { LOGO_PNG_B64 } from './logo.js';
import { b64 } from './smtp.js';
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const subj = s => '=?UTF-8?B?' + b64(s) + '?=';
const wrap = s => s.replace(/.{1,76}/g, '$&\r\n').trim();
export const usd = c => '$' + (Math.round(+c || 0) / 100).toFixed(2);
// montant en ancienne livre syrienne (affichage choisi par le propriétaire) : rate = nouvelles livres pour 1 $
export const sypOld = (c, rate) => rate > 0 ? Math.round((+c || 0) / 100 * rate * 100).toLocaleString('en-US') + ' ل.س' : '';

export function frame(title, inner) {
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(title)}</title></head>
<body style="margin:0;background:#f4f1ea;font-family:Tahoma,Arial,sans-serif;color:#141414;direction:rtl">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f1ea;padding:24px 0"><tr><td align="center">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#ffffff;border-radius:14px;overflow:hidden">
<tr><td style="background:#0b0b0b;padding:22px 24px;text-align:right"><img src="cid:speedlogo" width="48" height="48" alt="Speed" style="vertical-align:middle;border-radius:10px"> <span style="color:#ffffff;font-size:22px;font-weight:bold;vertical-align:middle;margin-right:10px">Speed</span></td></tr>
<tr><td style="padding:26px 24px;font-size:15px;line-height:1.8;text-align:right">${inner}</td></tr>
<tr><td style="background:#f6f4ef;padding:16px 24px;font-size:12px;color:#666;text-align:right">Speed — السويداء · <a href="https://speedsweida.com" style="color:#0077a3">speedsweida.com</a><br>هذه رسالة آلية، لا تردّ عليها. فريق Speed لا يطلب منك هذا الرمز أبداً عبر الهاتف أو الرسائل.</td></tr>
</table></td></tr></table></body></html>`;
}

export function topupHtml({ name, amt, rate, code, ref, date }) {
  const syp = sypOld(amt, rate);
  return frame('رمز شحن رصيد Speed', `<p style="margin:0 0 12px">مرحباً ${esc(name || '')}،</p>
<p style="margin:0 0 16px">تمّ التحقق من دفعتك بنجاح. هذا رمز شحن رصيدك في Speed:</p>
<div style="background:#0b0b0b;color:#00c2ff;font-size:26px;font-weight:bold;letter-spacing:2px;text-align:center;padding:16px;border-radius:10px;direction:ltr;font-family:Consolas,monospace">${esc(code)}</div>
<p style="margin:16px 0 4px"><b>قيمة الرصيد:</b> <span style="direction:ltr;unicode-bidi:embed">${esc(usd(amt))}</span>${syp ? ` (≈ ${esc(syp)})` : ''}</p>
${ref ? `<p style="margin:0 0 4px"><b>مرجع الدفع:</b> <span style="direction:ltr;unicode-bidi:embed">${esc(ref)}</span></p>` : ''}
<p style="margin:0 0 16px;color:#666;font-size:13px">${esc(date || '')}</p>
<p style="margin:0 0 6px"><b>طريقة الاستخدام:</b></p>
<ol style="margin:0 0 16px;padding-right:20px"><li>افتح تطبيق <b>Speed Go</b>.</li><li>ادخل إلى <b>المحفظة</b> ثم اضغط «لديّ رمز».</li><li>اكتب الرمز أعلاه واضغط «استخدام».</li></ol>
<p style="margin:0;background:#fff7ed;border-right:4px solid #d97706;padding:10px 12px;border-radius:6px;font-size:13px">الرمز صالح لمرة واحدة فقط ومرتبط بحسابك. لا تشاركه مع أي شخص.</p>`);
}

export function adminHtml({ name, email, phone, amt, rate, ref, id }) {
  const syp = sypOld(amt, rate);
  return frame('طلب شحن رصيد جديد', `<p style="margin:0 0 12px"><b>طلب شحن رصيد جديد بانتظار التحقق</b></p>
<table role="presentation" cellpadding="6" style="font-size:14px">
<tr><td style="color:#666">الزبون</td><td><b>${esc(name || '—')}</b></td></tr>
<tr><td style="color:#666">البريد الإلكتروني</td><td style="direction:ltr">${esc(email || '—')}</td></tr>
<tr><td style="color:#666">الهاتف</td><td style="direction:ltr">${esc(phone || '—')}</td></tr>
<tr><td style="color:#666">المبلغ</td><td><b>${esc(usd(amt))}</b>${syp ? ` (≈ ${esc(syp)})` : ''}</td></tr>
<tr><td style="color:#666">مرجع الدفع</td><td style="direction:ltr"><b>${esc(ref || '—')}</b></td></tr>
<tr><td style="color:#666">رقم الطلب</td><td style="direction:ltr">${esc(id)}</td></tr></table>
<p style="margin:14px 0 0">تحقّق من وصول الدفعة إلى حساب شام كاش، ثم وافق على الطلب من لوحة Speed Admin › المالية. سيُرسل الرمز إلى الزبون تلقائياً.</p>`);
}

// message MIME complet : HTML + logo intégré
export function mime({ from, fromName = 'Speed', to, subject, html, msgId, att }) {
  const bnd = 'spd' + crypto.randomUUID().replace(/-/g, '');
  // pièce jointe (contrat signé) : { name (ASCII), type, b64 } ; sans pièce jointe, le message est exactement comme avant
  const mx = att ? 'spm' + crypto.randomUUID().replace(/-/g, '') : '', rel = `Content-Type: multipart/related; boundary="${bnd}"; type="text/html"`;
  return [
    `From: ${subj(fromName)} <${from}>`, `To: <${to}>`, `Subject: ${subj(subject)}`, `Date: ${new Date().toUTCString().replace('GMT', '+0000')}`,
    `Message-ID: <${msgId || crypto.randomUUID()}@speedsweida.com>`, 'MIME-Version: 1.0', 'Content-Language: ar', 'Auto-Submitted: auto-generated',
    ...(att ? [`Content-Type: multipart/mixed; boundary="${mx}"`, '', `--${mx}`, rel] : [rel]), '',
    `--${bnd}`, 'Content-Type: text/html; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', wrap(b64(html)), '',
    `--${bnd}`, 'Content-Type: image/png; name="speed.png"', 'Content-Transfer-Encoding: base64', 'Content-ID: <speedlogo>', 'Content-Disposition: inline; filename="speed.png"', '', wrap(LOGO_PNG_B64), '',
    `--${bnd}--`, '', ...(att ? [`--${mx}`, `Content-Type: ${att.type}; name="${att.name}"`, 'Content-Transfer-Encoding: base64', `Content-Disposition: attachment; filename="${att.name}"`, '', wrap(att.b64), '', `--${mx}--`, ''] : [])].join('\r\n');
}
