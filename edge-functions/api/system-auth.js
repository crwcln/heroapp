import { json, safeEqual, issueToken, setCookie, clearCookie, clientIp, throttled, recordFailure, clearFailures } from '../lib/tokens.js';

export async function onRequestPost(context) {
    const secret = context.env.SYSTEM_STATUS_PASSWORD;
    if (!secret) return json({ ok: false, error: 'System status access is not configured.' }, 503);
    if (Number(context.request.headers.get('content-length') || 0) > 2048) return json({ ok: false, error: 'Invalid request.' }, 413);
    const key = `${clientIp(context)}:system`;
    const wait = throttled(key);
    if (wait) return json({ ok: false, error: `Too many attempts. Try again in ${wait} seconds.` }, 429, { 'Retry-After': String(wait) });
    let body;
    try { body = await context.request.json(); } catch { return json({ ok: false, error: 'Invalid request.' }, 400); }
    const password = typeof body?.password === 'string' ? body.password.slice(0, 200) : '';
    if (!(await safeEqual(password, secret))) {
        recordFailure(key);
        return json({ ok: false, error: 'Incorrect passphrase.' }, 401);
    }
    clearFailures(key);
    const token = await issueToken(secret, 'system');
    return json({ ok: true }, 200, { 'Set-Cookie': setCookie('hero_system', token) });
}

export async function onRequestDelete() {
    return json({ ok: true }, 200, { 'Set-Cookie': clearCookie('hero_system') });
}
