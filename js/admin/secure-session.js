// ================= ADMIN SECURE SESSION =================
function secureMsg(e) {
    const d = e.d || {}, c = e.code || e.message;
    if (c === 'not_configured') return `Secure sign-in is missing env vars: ${(d.missing || []).join(', ') || 'FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY_1..N'}. Add them, then redeploy.`;
    if (c === 'sign_failed') return `The Firebase private key couldn't be read (${d.detail || 'check the chunks'}). Re-split it with the one-liner.`;
    if (c === 'unauthorized') return 'The admin session was rejected. auth.js and firebase-token.js must share the same ADMIN_PASSWORD; log in again.';
    if (c === '404') return 'Add edge-functions/api/firebase-token.js and redeploy.';
    if (c === 'project_mismatch') return `Wrong service account: this site uses Firebase project "${d.expected}" but your FIREBASE_CLIENT_EMAIL belongs to "${d.got}". Generate a new private key in "${d.expected}" and update the FIREBASE_* env vars.`;
    if (c === 'firebase_app_unavailable' || c === 'app-compat/no-app') {
        const detail = window.__heroFirebaseInitError;
        return `This page did not initialize its Firebase web app, so secure steward sign-in could not start. Wait for the page to finish loading and retry.${detail ? ` Client setup error: ${detail}` : ' If it persists, reload once and check the browser console for “Firebase init failed”.'} Confirm the Firebase web config and compat SDK scripts load before the app scripts.`;
    }
    if (String(c).startsWith('auth/')) return `Firebase rejected the token (${c}). The service account must belong to project ${window.__heroFirebaseProjectId || (auth && auth.app && auth.app.options.projectId) || 'the configured Firebase project'}; regenerate its key and update the FIREBASE_* env vars.`;
    return `Secure sign-in failed (${c}). Open /api/firebase-token in a browser to check your setup.`;
}
let adminLockTimer = null, adminSignInPromise = null, adminRepairAttemptedFor = '';
let adminLocalSignInAt = 0, adminRepairAttempts = 0;
function onAdminUnlocked() {
    clearTimeout(adminLockTimer);
    adminRepairAttemptedFor = '';
    adminRepairAttempts = 0;
    adminLocalSignInAt = Date.now();
    const exp = Number(String(adminToken).split('.')[0]);
    if (exp) adminLockTimer = setTimeout(() => lockAdmin('Admin session expired. Please log in again.'), Math.max(0, exp - Date.now()));
    adminSecureSignIn();
}
async function adminSecureSignIn() {
    if (!adminToken) return;
    adminLocalSignInAt = Date.now();
    if (adminSignInPromise) return adminSignInPromise;
    adminSignInPromise = performAdminSecureSignIn();
    try { await adminSignInPromise; } finally { adminSignInPromise = null; }
}
async function performAdminSecureSignIn() {
    try {
        if (!window.__heroFirebaseAppReady || !auth || !auth.app) {
            const err = new Error('Firebase web app is unavailable'); err.code = 'firebase_app_unavailable'; throw err;
        }
        const projectId = window.__heroFirebaseProjectId || auth.app.options.projectId;
        const r = await fetch('/api/firebase-token', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: adminToken, projectId }) });
        const d = await r.json().catch(() => ({}));
        if (!r.ok || !d.customToken) { const err = new Error(d.error || r.status); err.d = d; throw err; }
        await auth.signInWithCustomToken(d.customToken);
        startInbox(); startAnalyticsAdmin();
        window.dispatchEvent(new Event('hero-admin-authenticated'));
    } catch (e) {
        adminLocalSignInAt = 0;
        adminRepairAttempts = 0;
        console.error('Secure sign-in failed:', e);
        const sub = document.getElementById('inbox-sub');
        if (sub) sub.innerText = 'Secure sign-in failed';
        showToast(secureMsg(e), 'error');
        if (sub) sub.innerText = 'Secure sign-in failed';
    }
}
// Firebase auth persistence is shared by tabs. If another tab signs out, restore
// this tab's still-valid admin session.
let adminRepairInFlight = false;
window.addEventListener('hero-auth-state', async e => {
    if (!adminToken || !e.detail || !e.detail.user || e.detail.isAdmin || adminRepairInFlight) return;
    if (Date.now() - adminLocalSignInAt < 5000 || adminRepairAttempts >= 1) return;
    const user = e.detail.user;
    const marker = user.uid + ':' + ((user.metadata && user.metadata.lastSignInTime) || '');
    if (marker === adminRepairAttemptedFor) return;
    adminRepairInFlight = true;
    adminRepairAttempts += 1;
    adminRepairAttemptedFor = marker;
    try {
        const token = await user.getIdTokenResult();
        if (token.claims.admin === true) return;
        await adminSecureSignIn();
    } catch (err) {
        console.warn('Could not restore this tab’s admin session:', err);
    } finally { adminRepairInFlight = false; }
});
async function lockAdmin(msg) {
    const wasAdmin = !!adminToken;
    adminToken = null;
    adminRepairAttemptedFor = '';
    adminRepairAttempts = 0;
    adminLocalSignInAt = 0;
    window.__HERO_SESSION__ = null;
    sessionStorage.removeItem('mq_server_session');
    sessionStorage.removeItem('mq_adminUnlocking');
    clearTimeout(adminLockTimer);
    stopInbox(); stopAnalyticsAdmin();
    const panel = document.getElementById('admin-panel'), lock = document.getElementById('admin-lock');
    if (panel) panel.classList.add('hidden');
    if (lock) lock.classList.remove('hidden');
    if (wasAdmin) {
        fetch('/api/logout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ target: 'admin' }) }).catch(() => {});
        try { await auth.signOut(); } catch (e) { /* ignore */ }
    }
    window.dispatchEvent(new Event('hero-admin-locked'));
    if (msg) showToast(msg, wasAdmin ? 'info' : 'error');
}
