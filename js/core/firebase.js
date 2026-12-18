// ================= FIREBASE SETUP =================
let db = null, auth = null;
window.__heroFirebaseAppReady = false;
window.__heroFirebaseInitError = '';
window.__heroFirebaseProjectId = '';
window.__heroCanAccessApp = false;
window.__heroAuthResolved = false;
let globalLocations = [];
let globalQuizTitle = "The Grand Tour";
let currentGlobalMessage = "";
const appId = typeof window.__app_id !== 'undefined' ? window.__app_id : 'map-quiz-pro-default';
let userId = null;
let activeDataUid = '';

async function applyFirebaseUser(user) {
    let allowed = false, isAdmin = false;
    if (user) {
        // getIdTokenResult() can fall back to a silent network refresh of the token when it's near
        // expiry. On a slow or flaky connection (mobile data) that refresh can take a long time or
        // hang outright, which used to leave Firebase stuck on "checking" indefinitely. A short race
        // against a timeout means a slow network degrades to "not admin yet" instead of hanging.
        try {
            const claimsPromise = user.getIdTokenResult();
            const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('timed out')), 4000));
            isAdmin = (await Promise.race([claimsPromise, timeout])).claims.admin === true;
        } catch (e) { console.warn('Could not read steward claims (continuing without admin claim):', e); }
        if (!isAdmin && user.uid === 'admin' && (adminToken || (window.__HERO_SESSION__ && window.__HERO_SESSION__.adminToken))) isAdmin = true;
        // Students use an invisible Firebase guest session. Only the steward
        // custom token can be non-anonymous; no student username or profile is needed.
        allowed = isAdmin || user.isAnonymous;
    }
    userId = allowed ? user.uid : null;
    if (userId && activeDataUid !== userId) {
        activeDataUid = userId;
        loadGlobalSettings(); loadLeaderboard();
        loadChangelog(); loadSiteMode(); loadVisits(); countVisit(); startAnalytics();
    } else if (!userId) {
        activeDataUid = '';
        if (typeof stopAnalytics === 'function') stopAnalytics();
    }
    window.__heroCanAccessApp = allowed;
    window.__heroAuthResolved = true;
    window.dispatchEvent(new CustomEvent('hero-auth-state', { detail: { user, authorized: allowed, isAdmin } }));
}
window.__heroApplyAuthUser = applyFirebaseUser;

async function initFirebase() {
    if (typeof window.__firebase_config !== 'undefined' && window.__firebase_config) {
        try {
            const firebaseConfig = JSON.parse(window.__firebase_config);
            const existingDefaultApp = firebase.apps && firebase.apps.find(app => app.name === '[DEFAULT]');
            const firebaseApp = existingDefaultApp || firebase.initializeApp(firebaseConfig);
            auth = firebase.auth(firebaseApp);
            db = firebase.firestore(firebaseApp);
            window.__heroFirebaseProjectId = firebaseApp.options.projectId || '';
            window.__heroFirebaseAppReady = !!(auth && db);
            if (!window.__heroFirebaseAppReady) throw new Error('Firebase Auth or Firestore did not initialize.');

            const beginAuth = () => {
                window.dispatchEvent(new Event('hero-firebase-ready'));
                auth.onAuthStateChanged(async user => {
                    if (!user) {
                        try { await auth.signInAnonymously(); }
                        catch (error) {
                            console.error('Could not start a guest session. Enable Firebase Anonymous sign-in:', error);
                            window.__heroCanAccessApp = false;
                            window.__heroAuthResolved = true;
                            window.dispatchEvent(new CustomEvent('hero-auth-state', { detail: { user: null, authorized: false, isAdmin: false } }));
                            hideCover(true);
                            showToast('Guest access is unavailable. A steward needs to enable Anonymous sign-in in Firebase.', 'error');
                        }
                        return;
                    }
                    if (!user.isAnonymous && user.uid !== 'admin') {
                        // Clear any old student credential session. The next auth event
                        // creates a guest session; no legacy sign-in screen is shown.
                        await auth.signOut().catch(error => console.error('Could not clear an old student session:', error));
                        return;
                    }
                    if (!user.isAnonymous && !adminToken && !(window.__HERO_SESSION__ && window.__HERO_SESSION__.adminToken)) {
                        // A previous build could persist the admin Firebase session past the
                        // password lock. Without a server-validated token it must not survive.
                        await auth.signOut().catch(() => {});
                        return;
                    }
                    await applyFirebaseUser(user);
                });
            };
            // Session-only persistence keeps the privileged Firebase identity from
            // outliving the server-validated password token after the tab is closed.
            auth.setPersistence(firebase.auth.Auth.Persistence.SESSION).then(beginAuth).catch(error => {
                console.warn('Session persistence unavailable; continuing without persistence:', error);
                beginAuth();
            });
        } catch (e) {
            console.error("Firebase init failed:", e);
            window.__heroFirebaseAppReady = false;
            window.__heroFirebaseInitError = String(e && (e.message || e.code) || e).slice(0, 240);
            enableLocalMode();
        }
    } else enableLocalMode();
}

function enableLocalMode() {
    globalLocations = []; renderAdminList();
    window.__heroAuthResolved = true;
    window.dispatchEvent(new CustomEvent('hero-auth-state', { detail: { user: null, authorized: false, isAdmin: false } }));
    hideCover();
}

document.addEventListener('DOMContentLoaded', () => {
    const moreNav = document.getElementById('nav-more');
    const nameInput = document.getElementById('submit-player-name');
    if (nameInput) nameInput.addEventListener('input', () => {
        const confirmation = document.getElementById('submit-name-confirmation');
        if (confirmation) confirmation.classList.add('hidden');
    });
    document.addEventListener('click', event => { if (moreNav && moreNav.open && !moreNav.contains(event.target)) moreNav.open = false; });
    document.addEventListener('keydown', event => { if (event.key === 'Escape' && moreNav) moreNav.open = false; });
    initFirebase();
    // If Firebase never returns an auth state, reveal the page with a useful error.
    setTimeout(() => {
        if (window.__heroAuthResolved) return;
        window.__heroAuthResolved = true;
        window.dispatchEvent(new CustomEvent('hero-auth-state', { detail: { user: null, authorized: false, isAdmin: false } }));
        hideCover(true);
    }, 10000);
    initVanillaParticles();
    renderUserCustomList();
});

function initVanillaParticles() {
    const canvas = document.getElementById('particles-bg');
    if (!canvas) return; // starfield retired in the 2026 redesign
    const ctx = canvas.getContext('2d');
    let particles = [];
    const resize = () => { canvas.width = window.innerWidth; canvas.height = window.innerHeight; };
    window.addEventListener('resize', resize);
    resize();

    for (let i = 0; i < 40; i++) particles.push({ x: Math.random() * canvas.width, y: Math.random() * canvas.height, vx: (Math.random() - 0.5) * 0.5, vy: (Math.random() - 0.5) * 0.5, size: Math.random() * 2 + 1 });

    function animateParticles() {
        if(canvas.style.display === 'none') { requestAnimationFrame(animateParticles); return; }
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        const isDark = document.documentElement.classList.contains('dark');
        ctx.fillStyle = isDark ? 'rgba(45, 212, 191, 0.45)' : 'rgba(13, 148, 136, 0.35)';
        
        particles.forEach(p => {
            p.x += p.vx; p.y += p.vy;
            if (p.x < 0 || p.x > canvas.width) p.vx *= -1;
            if (p.y < 0 || p.y > canvas.height) p.vy *= -1;
            ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
        });
        requestAnimationFrame(animateParticles);
    }
    animateParticles();
}
