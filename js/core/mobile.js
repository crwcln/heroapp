// ================= MOBILE =================
const isMobile = () => document.documentElement.classList.contains('is-mobile');
// Keep the tapped marker in the upper part of the screen so its popup (and answer list) stays clear of the on-screen keyboard.
function mobileCenterMarker(marker) {
    if (!isMobile()) return;
    setTimeout(() => {
        if (!map) return;
        const size = map.getSize();
        const pt = map.latLngToContainerPoint(marker.getLatLng());
        const dy = pt.y - Math.max(230, size.y * 0.4);
        if (Math.abs(dy) > 8) map.panBy([0, dy], { animate: true, duration: 0.3 });
    }, 400);
}
document.querySelector('#mobile-tabbar button[data-tab="home-view"]').classList.add('active');
requestAnimationFrame(() => moveMobileTabIndicator('home-view'));
