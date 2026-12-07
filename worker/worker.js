// Notebook sign-in Worker: keeps a Google refresh token so the notebook stays signed in.
// Secrets: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, ALLOWED_EMAILS (comma list)
// KV binding: SESSIONS
const ORIGINS = ['https://www.gamalieltun.com', 'https://gamalieltun.github.io'];
const SCOPE = 'openid email https://www.googleapis.com/auth/drive.file';

const rand = (n = 32) => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, '0')).join('');
const cors = (origin) => ORIGINS.includes(origin)
  ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Vary': 'Origin' }
  : {};
const json = (data, status, origin) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...cors(origin) } });

function okReturn(u) {
  try { const x = new URL(u); return ORIGINS.includes(x.origin) ? x : null; } catch { return null; }
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const origin = req.headers.get('Origin') || '';
    const redirectUri = `${url.origin}/auth/callback`;

    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin) });

    // 1. Start sign-in
    if (url.pathname === '/auth/login') {
      const back = okReturn(url.searchParams.get('return') || '');
      if (!back) return new Response('Unknown return address', { status: 400 });
      const state = rand(16);
      await env.SESSIONS.put('state:' + state, back.toString(), { expirationTtl: 600 });
      const g = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      g.search = new URLSearchParams({
        client_id: env.GOOGLE_CLIENT_ID, redirect_uri: redirectUri, response_type: 'code', scope: SCOPE,
        access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true', state,
        ...(url.searchParams.get('hint') ? { login_hint: url.searchParams.get('hint') } : {}),
      });
      return Response.redirect(g.toString(), 302);
    }

    // 2. Google sends the user back here
    if (url.pathname === '/auth/callback') {
      const state = url.searchParams.get('state') || '';
      const back = await env.SESSIONS.get('state:' + state);
      if (!back) return new Response('This sign-in link has expired. Go back to the notebook and sign in again.', { status: 400 });
      await env.SESSIONS.delete('state:' + state);
      const to = new URL(back);
      if (url.searchParams.get('error')) { to.hash = 'nberr=' + encodeURIComponent(url.searchParams.get('error')); return Response.redirect(to.toString(), 302); }
      const r = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ code: url.searchParams.get('code') || '', client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, redirect_uri: redirectUri, grant_type: 'authorization_code' }),
      });
      const t = await r.json();
      if (!t.refresh_token || !t.id_token) { to.hash = 'nberr=token'; return Response.redirect(to.toString(), 302); }
      const claims = JSON.parse(atob(t.id_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
      const allowed = (env.ALLOWED_EMAILS || '').toLowerCase().split(',').map(s => s.trim()).filter(Boolean);
      if (!claims.email_verified || !allowed.includes(String(claims.email).toLowerCase())) {
        to.hash = 'nberr=not_allowed'; return Response.redirect(to.toString(), 302);
      }
      const sid = rand(32);
      await env.SESSIONS.put('s:' + sid, JSON.stringify({ rt: t.refresh_token, email: claims.email, at: Date.now() }), { expirationTtl: 60 * 60 * 24 * 180 });
      to.hash = 'nbs=' + sid;
      return Response.redirect(to.toString(), 302);
    }

    // 3. The notebook asks for a fresh 1-hour Google pass
    if (url.pathname === '/auth/token' && req.method === 'POST') {
      if (!ORIGINS.includes(origin)) return json({ error: 'origin' }, 403, origin);
      const sid = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
      const raw = sid && await env.SESSIONS.get('s:' + sid);
      if (!raw) return json({ error: 'signed_out' }, 401, origin);
      const s = JSON.parse(raw);
      const r = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, refresh_token: s.rt, grant_type: 'refresh_token' }),
      });
      const t = await r.json();
      if (!t.access_token) { if (t.error === 'invalid_grant') await env.SESSIONS.delete('s:' + sid); return json({ error: 'signed_out' }, 401, origin); }
      // keep the session alive for another 180 days of use
      await env.SESSIONS.put('s:' + sid, raw, { expirationTtl: 60 * 60 * 24 * 180 });
      return json({ access_token: t.access_token, expires_in: t.expires_in, email: s.email }, 200, origin);
    }

    // 4. Sign out on this device
    if (url.pathname === '/auth/logout' && req.method === 'POST') {
      const sid = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
      if (sid) await env.SESSIONS.delete('s:' + sid);
      return json({ ok: true }, 200, origin);
    }

    return new Response('Notebook sign-in service', { status: 200 });
  },
};
