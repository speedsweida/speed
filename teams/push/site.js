// Version officielle : les fichiers du site, plus /api/push (seule adresse qui passe ici, voir _routes.json)
export default { async fetch(req, env) { return new URL(req.url).pathname === '/api/push' ? teamsPush(req, env) : env.ASSETS.fetch(req); } };
