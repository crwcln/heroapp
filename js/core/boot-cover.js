// ================= BOOT COVER =================
function hideCover(force = false) {
    if (!force && window.__heroAuthResolved === false) return;
    const c = document.getElementById('site-cover');
    if (c && !c.classList.contains('fade')) { setTimeout(() => { c.classList.add('fade'); setTimeout(() => c.classList.add('hidden'), 260); }, Math.max(0, 700 - performance.now())); } // hold just long enough for the mark to draw
}
window.addEventListener('hero-auth-state', e => {
    if (e.detail && !e.detail.authorized) hideCover();
});
// Auth settles before the cover is removed; the timeout below handles a stalled Firebase connection.
if (devUnlocked()) hideCover();
setTimeout(() => hideCover(true), 11000);
setInterval(() => applyDisableScreen(), 60000);
