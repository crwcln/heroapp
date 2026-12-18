// ================= SERVER AUTH =================
const heroSession = window.__HERO_SESSION__ || {};
let adminToken = heroSession.adminToken || null, lastAuthToken = adminToken, lastAuthErr = '', lastDevAuthErr = '';
let devUnlockedState = !!heroSession.dev;
window.__heroSendAnnouncementPush = async function (title, body) {
    if (!adminToken) throw new Error('Steward session expired. Sign in again to send this announcement alert.');
    const response = await fetch('/api/push-announcement', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: adminToken, title, body }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.ok) {
        const errors = {
            push_sender_not_configured: 'Push sender is not configured. Check the Firebase service-account environment settings.',
            firestore_permission_denied: 'The Firebase service account cannot read push subscriptions. Grant it the Cloud Datastore Viewer role on this Firebase project.',
            token_lookup_failed: 'Could not read notification subscriptions from Firestore.',
            fcm_permission_denied: 'Google denied FCM sending. Enable the Firebase Cloud Messaging API and grant the service account Firebase Cloud Messaging API Admin on this project.',
            push_send_failed: 'The push service could not send notifications.',
        };
        throw new Error(errors[result.error] || `Push delivery failed (HTTP ${response.status}).`);
    }
    return result;
};
const authFailMsg = (target = 'admin') => {
    const err = target === 'dev' ? lastDevAuthErr : lastAuthErr;
    if (err === 'not_configured') return target === 'dev' ? 'Early access is not configured. Set DEV_ACCESS in EdgeOne environment variables and redeploy.' : 'The login server has no admin password. Add ADMIN_PASSWORD in EdgeOne environment variables and redeploy.';
    if (err === '404') return 'The /api/auth endpoint is missing from this deployment. Deploy edge-functions/api/auth.js and try again.';
    if (err === 'timeout') return 'The login server did not respond within 15 seconds. Check the site connection and deployment, then try again.';
    if (err === 'network') return 'Could not reach /api/auth. Check the site connection and deployment.';
    if (err === 'too_many_attempts') return 'Too many attempts. Wait a moment before trying again.';
    return `${target === 'admin' ? 'Steward sign-in' : 'Early access check'} failed (${err || 'unknown error'}). Check the EdgeOne deployment.`;
};
async function confirmServerSession(target) {
    try {
        const response = await fetch('/api/session', { cache: 'no-store', credentials: 'same-origin' });
        if (!response.ok) return false;
        const data = await response.json().catch(() => ({}));
        return !!data[target];
    } catch (error) {
        console.warn('Could not confirm the server session:', error);
        return false;
    }
}
async function checkPassword(target, password) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
        const r = await fetch('/api/auth', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ target, password }),
            signal: controller.signal
        });
        if (r.status === 401) { if (target === 'admin') lastAuthErr = ''; else lastDevAuthErr = ''; return false; }
        if (!r.ok) { const er = await r.json().catch(() => ({})); const msg = er.error || String(r.status); if (target === 'admin') lastAuthErr = msg; else lastDevAuthErr = msg; return null; }
        const d = await r.json();
        if (target === 'admin') { lastAuthToken = d.token || null; lastAuthErr = ''; }
        else lastDevAuthErr = '';
        if (d.ok === true && target === 'admin' && lastAuthToken) {
            const restoredSession = { admin: true, dev: true, adminToken: lastAuthToken };
            window.__HERO_SESSION__ = restoredSession;
            try { sessionStorage.setItem('mq_server_session', JSON.stringify(restoredSession)); } catch (e) { /* storage unavailable */ }
        }
        return d.ok === true;
    } catch (err) {
        const reason = err.name === 'AbortError' ? 'timeout' : 'network';
        if (target === 'admin') lastAuthErr = reason; else lastDevAuthErr = reason;
        return null;
    } finally { clearTimeout(timeout); }
}
