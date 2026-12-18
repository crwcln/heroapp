// ================= ANALYTICS COLLECTION (anonymous: device class, page, mode) =================
const anBase = () => db.collection('artifacts').doc(appId).collection('public').doc('data');
const anOK = () => consent === 'all';
const anDay = () => new Date().toISOString().slice(0, 10);
let anBeatTimer = null, anVisibility = null, anSessionCounted = false;
// Runtime-only ID keeps duplicated tabs from overwriting each other's live presence.
const anTabId = (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36)).replace(/[^A-Za-z0-9]/g, '').slice(0, 20).padEnd(16, '0');
let anPresenceRef = null;
function devInfo() {
    const ua = navigator.userAgent, touch = navigator.maxTouchPoints > 1;
    const tablet = /iPad|Tablet/i.test(ua) || (/Macintosh/.test(ua) && touch) || (/Android/i.test(ua) && !/Mobile/i.test(ua));
    const mobile = document.documentElement.classList.contains('is-mobile') && !tablet;
    const os = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touch) ? 'ios' : /Android/.test(ua) ? 'android' : /Windows/.test(ua) ? 'windows' : /CrOS/.test(ua) ? 'chromeos' : /Mac/.test(ua) ? 'mac' : /Linux/.test(ua) ? 'linux' : 'other';
    const browser = /Edg\//.test(ua) ? 'edge' : /OPR\/|Opera/.test(ua) ? 'opera' : /SamsungBrowser/.test(ua) ? 'samsung' : /Firefox|FxiOS/.test(ua) ? 'firefox' : /Chrome|CriOS/.test(ua) ? 'chrome' : /Safari/.test(ua) ? 'safari' : 'other';
    return { device: tablet ? 'tablet' : mobile ? 'mobile' : 'desktop', os, browser };
}
function track(fields) {
    if (!db || !userId || !anOK()) return;
    const o = { day: anDay() };
    fields.forEach(f => { o[f] = firebase.firestore.FieldValue.increment(1); });
    anBase().collection('analytics').doc('d_' + anDay()).set(o, { merge: true }).catch(() => {});
}
function beat() {
    if (!db || !userId || !anOK() || document.hidden) return;
    const i = devInfo();
    anPresenceRef = anBase().collection('presence').doc(userId + '__' + anTabId);
    anPresenceRef.set({ userId, deviceId: window.__heroDeviceId || '', lastSeen: firebase.firestore.FieldValue.serverTimestamp(), device: i.device, os: i.os, browser: i.browser, view: fbCurView, mode: yearMode, theme: prefs.theme, vw: innerWidth, vh: innerHeight }).catch(() => {});
}
function startAnalytics() {
    if (!anOK() || anBeatTimer) return;
    if (!anSessionCounted) { anSessionCounted = true; const i = devInfo(); track(['sessions', 'd_' + i.device, 'o_' + i.os, 'b_' + i.browser]); }
    beat(); anBeatTimer = setInterval(beat, 60000);
    anVisibility = () => { if (!document.hidden) beat(); };
    document.addEventListener('visibilitychange', anVisibility);
}
function stopAnalytics() { clearInterval(anBeatTimer); anBeatTimer = null; if (anVisibility) document.removeEventListener('visibilitychange', anVisibility); anVisibility = null; if (anPresenceRef) { anPresenceRef.delete().catch(() => {}); anPresenceRef = null; } }
window.addEventListener('pagehide', () => { if (anPresenceRef) anPresenceRef.delete().catch(() => {}); });
window.addEventListener('hero-consent-change', e => { if (e.detail && e.detail.consent === 'all') startAnalytics(); else stopAnalytics(); });
const _sq = startQuiz;
startQuiz = function (m) { _sq(m); if (activeQuizData && activeQuizData.length) track(['started', 'm_' + yearMode]); };
const _eq = endQuizEarly;
endQuizEarly = function () { const full = activeQuizData && solvedCount === activeQuizData.length; _eq(); track([full ? 'completed' : 'quit']); };
