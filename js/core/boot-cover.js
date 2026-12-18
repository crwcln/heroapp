// ================= BOOT COVER =================
// The loading screen's bar follows real milestones instead of a fixed timer:
//   page scripts loaded → places loaded → sign-in checked.
// Between milestones it creeps slowly toward the next one, so a slow network never looks frozen.
const heroBoot = (() => {
    const fill = document.getElementById('ld-bar-fill');
    const status = document.getElementById('ld-status');
    const stages = { start: [0.08, 'Opening the atlas'], scripts: [0.35, 'Charting the places'], places: [0.7, 'Checking your seal'], auth: [1, 'Ready'] };
    const order = ['start', 'scripts', 'places', 'auth'];
    let reached = 0, shown = 0.08, creep = null;

    function paint() { if (fill) fill.style.transform = `scaleX(${shown.toFixed(3)})`; }
    function reach(name) {
        const index = order.indexOf(name);
        if (index <= reached) return;
        reached = index;
        const [value, text] = stages[name];
        shown = Math.max(shown, value);
        if (status) status.textContent = text;
        paint();
    }
    // Ease toward just short of the next milestone.
    creep = setInterval(() => {
        const next = stages[order[Math.min(order.length - 1, reached + 1)]][0];
        const cap = reached >= order.length - 1 ? 1 : next - 0.04;
        if (shown < cap) { shown += (cap - shown) * 0.12; paint(); }
    }, 300);
    paint();
    return { reach, stop() { clearInterval(creep); } };
})();

function hideCover(force = false) {
    if (!force && window.__heroAuthResolved === false) return;
    const c = document.getElementById('site-cover');
    if (!c || c.classList.contains('fade')) return;
    heroBoot.reach('auth');
    // Let the bar finish its last step, and don't flash the cover on very fast loads.
    const wait = Math.max(260, 700 - performance.now());
    setTimeout(() => {
        heroBoot.stop();
        c.classList.add('fade');
        setTimeout(() => c.classList.add('hidden'), 260);
    }, wait);
}
window.addEventListener('hero-location-data-ready', () => heroBoot.reach('places'));
window.addEventListener('hero-auth-state', e => {
    heroBoot.reach('auth');
    if (e.detail && !e.detail.authorized) hideCover();
});
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => heroBoot.reach('scripts'));
else heroBoot.reach('scripts');
// Auth settles before the cover is removed; the timeout below handles a stalled Firebase connection.
if (devUnlocked()) hideCover();
setTimeout(() => hideCover(true), 11000);
setInterval(() => applyDisableScreen(), 60000);
