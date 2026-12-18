// edge-functions/api/auth.js  ->  POST /api/auth
// Env vars (EdgeOne Pages project settings): ADMIN_PASSWORD, DEV_ACCESS (or legacy DEV_PASSWORD)

import { json, safeEqual, issueToken, setCookie, sessionMarker, clientIp, throttled, recordFailure, clearFailures } from '../lib/tokens.js';

export async function onRequestPost(context) {
  const length = Number(context.request.headers.get('content-length') || 0);
  if (length > 2048) return json({ ok: false, error: 'bad_request' }, 413);
  let body;
  try {
    body = await context.request.json();
  } catch {
    return json({ ok: false, error: 'bad_request' }, 400);
  }

  const { target, password } = body || {};
  const key = `${clientIp(context)}:${target}`;
  const wait = throttled(key);
  // Answer at once instead of holding the connection open, so failed logins can't tie up the server.
  if (wait) return json({ ok: false, error: 'too_many_attempts', retryAfter: wait }, 429, { 'Retry-After': String(wait) });
  if (typeof password !== 'string' || password.length > 200) {
    return json({ ok: false, error: 'bad_request' }, 400);
  }

  const secrets = {
    admin: context.env.ADMIN_PASSWORD,
    dev: context.env.DEV_ACCESS || context.env.DEV_PASSWORD,
  };
  if (!Object.prototype.hasOwnProperty.call(secrets, target)) {
    return json({ ok: false, error: 'bad_target' }, 400);
  }
  const expected = secrets[target];
  if (!expected) {
    return json({ ok: false, error: 'not_configured' }, 500);
  }

  if (await safeEqual(password, expected)) {
    clearFailures(key);
    const token = await issueToken(expected, target);
    const cookieName = target === 'admin' ? 'hero_admin' : 'hero_dev';
    const res = { ok: true };
    // The real token is only in the HttpOnly cookie; scripts get its expiry for session timing.
    if (target === 'admin') res.token = sessionMarker(token);
    return json(res, 200, { 'Set-Cookie': setCookie(cookieName, token) });
  }

  recordFailure(key);
  return json({ ok: false }, 401);
}
