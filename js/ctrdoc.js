// Contrat → PDF téléchargé dans l'appli : le même document que celui envoyé par e-mail (js/ctrpdf.js)
export const css = () => { if (document.getElementById('ctrcss')) return; const l = document.createElement('link'); l.id = 'ctrcss'; l.rel = 'stylesheet'; l.href = new URL('../css/contracts.css?v=__V__', import.meta.url).href; document.head.appendChild(l); return new Promise(r => { l.onload = l.onerror = r; }); };
/** c : contrat ; s : signature ou null ; native : enregistrement par l'appli Android (ou null) */
export async function savePdf(c, s, native) {
  const { contractPdf, pdfName, toB64 } = await import('./ctrpdf.js?v=__V__'), name = pdfName(c, s), b = contractPdf(c, s); window.__lastCtrPdf = { name, size: b.length };
  if (native) { await native({ name, data: toB64(b) }); return; }
  const u = URL.createObjectURL(new Blob([b], { type: 'application/pdf' })), a = document.createElement('a'); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000);
}
