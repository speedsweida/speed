// Minuteur Speed (Cloudflare Worker, gratuit) : GitHub ne déclenche pas les tâches planifiées de ce dépôt récent,
// alors ce minuteur les lance lui-même, à heure fixe, via l'API GitHub (« workflow_dispatch »).
//  - toutes les 30 min : Surveillance Speed (contrôle du site)
//  - toutes les heures : Robot Speed (erreurs des téléphones → bugs → suivi des corrections ; aucune publication sans approbation)
//  - chaque nuit : sauvegarde chiffrée (1 h 47 UTC) et tests de tous les parcours de commande (2 h 37 UTC)
// Secret GH_DISPATCH : jeton GitHub limité au dépôt speedsweida/speed, permission « Actions : lecture et écriture » uniquement
// (il permet de lancer des workflows ; il ne peut ni modifier le code, ni lire les secrets).
const REPO = 'speedsweida/speed';
async function run(env, wf, inputs) {
  const r = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${wf}/dispatches`, {
    method: 'POST', body: JSON.stringify({ ref: 'main', ...(inputs ? { inputs } : {}) }),
    headers: { Authorization: `Bearer ${env.GH_DISPATCH}`, Accept: 'application/vnd.github+json', 'User-Agent': 'speed-minuteur', 'X-GitHub-Api-Version': '2022-11-28' } });
  console.log(wf, JSON.stringify(inputs || {}), r.status, r.status === 204 ? 'lancé' : await r.text());
  return r.status;
}
export function plan(d) {
  const h = d.getUTCHours(), m = d.getUTCMinutes(), L = [['monitor.yml', { mode: 'live', source: 'minuteur' }]];
  if (m < 30) L.push(['robot.yml', null]);
  if (h === 1 && m >= 30) L.push(['backup.yml', null]);
  if (d.getUTCDay() === 0 && h === 3 && m < 30) L.push(['backup.yml', { tout: '1' }]); // dimanche : toute la base et tous les documents, restaurée dans une base isolée
  if (h === 2 && m < 30) L.push(['teams-sauvegarde.yml', null]); // Speed Teams : base et clé séparées
  if (h === 2 && m >= 30) L.push(['monitor.yml', { mode: 'nuit', source: 'minuteur' }]);
  return L;
}
export default {
  async scheduled(event, env, ctx) {
    if (!env.GH_DISPATCH) { console.log('secret GH_DISPATCH absent : rien n’est lancé'); return; }
    for (const [wf, inp] of plan(new Date(event.scheduledTime))) ctx.waitUntil(run(env, wf, inp));
  },
  async fetch() { return new Response('Speed minuteur : actif.', { headers: { 'content-type': 'text/plain; charset=utf-8' } }); }
};
