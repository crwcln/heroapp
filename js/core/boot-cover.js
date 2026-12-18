// ================= BOOT COVER =================
// The loading screen is a voyage: Rome → Carthage → Athens → Alexandria.
// Each leg is a real loading step (page scripts, places, sign-in), so the route is the progress bar.
// While a step is still running the ship creeps along its leg, so a slow network never looks frozen.
const heroBoot = (() => {
    const cover = document.getElementById('site-cover');
    const status = document.getElementById('ld-status');
    const legs = cover ? [...cover.querySelectorAll('.ld-leg')] : [];
    const reveals = cover ? [...cover.querySelectorAll('.ld-reveal')] : [];
    const stops = cover ? [...cover.querySelectorAll('.ld-stop')] : [];
    const ship = cover ? cover.querySelector('.ld-ship') : null;
    const steps = { start: [0, 'Unrolling The Histories'], scripts: [1, 'Charting the places'], places: [2, 'Checking your seal'], auth: [3, 'Ready'] };
    const lengths = legs.map(leg => { try { return leg.getTotalLength(); } catch (_) { return 0; } });
    const reduced = () => document.documentElement.dataset.motion === 'off' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // The coastline draws first; the ship sets sail once it has mostly appeared.
    const sailAt = performance.now() + (reduced() ? 0 : 650);
    let reached = 0, creep = 0, shown = 0, last = performance.now(), frame = 0, arrived = null, onArrive = null;

    function paint() {
        reveals.forEach((path, i) => path.style.strokeDashoffset = String(1 - Math.min(1, Math.max(0, shown - i))));
        stops.forEach((stop, i) => stop.classList.toggle('on', performance.now() >= sailAt && shown >= i - 0.02));
        if (!ship || !legs.length) return;
        const i = Math.min(legs.length - 1, Math.floor(shown));
        const t = Math.min(1, shown - i);
        if (lengths[i]) {
            const point = legs[i].getPointAtLength(lengths[i] * t);
            ship.setAttribute('cx', point.x.toFixed(1));
            ship.setAttribute('cy', point.y.toFixed(1));
        }
        ship.classList.toggle('on', performance.now() >= sailAt);
    }

    function tick(now) {
        const dt = Math.min(64, now - last);
        last = now;
        if (now >= sailAt) {
            // Creep toward most of the next leg while its step is still running.
            if (reached < 3) creep = Math.min(0.85, creep + dt / 9000 * (1 - creep));
            const goal = reached + (reached < 3 ? creep : 0);
            if (reduced()) shown = goal;
            else shown += Math.min((goal - shown) * Math.min(1, dt / 220), dt / 600);
            if (reached === 3 && shown > 2.995) {
                shown = 3;
                if (onArrive) { onArrive(); onArrive = null; }
            }
        }
        paint();
        if (cover && !cover.classList.contains('hidden')) frame = requestAnimationFrame(tick);
    }

    function reach(name) {
        const [value, text] = steps[name];
        if (value <= reached && name !== 'start') return;
        reached = Math.max(reached, value);
        creep = 0;
        if (status) status.textContent = text;
    }

    if (cover) frame = requestAnimationFrame(tick);
    return {
        reach,
        // Resolves when the ship reaches Alexandria, or after a short wait at most.
        arrive(maxWait) {
            reach('auth');
            if (!arrived) arrived = new Promise(resolve => {
                onArrive = resolve;
                setTimeout(resolve, maxWait);
            });
            return arrived;
        },
        stop() { cancelAnimationFrame(frame); }
    };
})();

function hideCover(force = false) {
    if (!force && window.__heroAuthResolved === false) return;
    const c = document.getElementById('site-cover');
    if (!c || c.classList.contains('fade') || c.dataset.leaving) return;
    c.dataset.leaving = '1';
    // Let the voyage land (the coastline takes about a second), but never hold the app hostage.
    const minShown = new Promise(resolve => setTimeout(resolve, Math.max(0, 1300 - performance.now())));
    Promise.all([heroBoot.arrive(force ? 600 : 1800), minShown]).then(() => setTimeout(() => {
        c.classList.add('fade');
        setTimeout(() => { c.classList.add('hidden'); heroBoot.stop(); }, 260);
    }, 180));
}
window.addEventListener('hero-location-data-ready', () => heroBoot.reach('places'));
window.addEventListener('hero-auth-state', e => {
    if (e.detail && !e.detail.authorized) hideCover();
});
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => heroBoot.reach('scripts'));
else heroBoot.reach('scripts');
// Auth settles before the cover is removed; the timeout below handles a stalled Firebase connection.
if (devUnlocked()) hideCover();
setTimeout(() => hideCover(true), 11000);
setInterval(() => applyDisableScreen(), 60000);
// The service worker also keeps an offline copy of the app (see firebase-messaging-sw.js).
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    window.addEventListener('load', () => navigator.serviceWorker.register('/firebase-messaging-sw.js').catch(() => {}));
}
