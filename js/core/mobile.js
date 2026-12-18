// ================= MOBILE =================
const isMobile = () => document.documentElement.classList.contains('is-mobile');
// The part of the quiz map a popup can use: below the score bar and above the on-screen keyboard.
function quizVisibleBounds() {
    const container = map ? map.getContainer().getBoundingClientRect() : { top: 0, bottom: innerHeight };
    const hud = document.querySelector('#quiz-view .quiz-toolbar');
    const hudRect = hud && getComputedStyle(hud).display !== 'none' ? hud.getBoundingClientRect() : null;
    const vv = window.visualViewport;
    const viewportBottom = vv ? vv.offsetTop + vv.height : innerHeight;
    return { top: Math.max(container.top, hudRect && hudRect.height ? hudRect.bottom : container.top) + 8, bottom: Math.min(container.bottom, viewportBottom) - 8 };
}
// While the keyboard is up, give the answer box the space the score bar would take.
function syncKeyboardState() {
    const vv = window.visualViewport;
    const open = !!vv && isMobile() && vv.height < window.innerHeight * 0.75;
    document.body.classList.toggle('kb-open', open);
}
if (window.visualViewport) window.visualViewport.addEventListener('resize', syncKeyboardState);
// Pan the map so the open answer popup sits fully between the score bar and the keyboard.
// If it can't fit, keep its top (the answer field) in view.
function mobileCenterMarker(marker) {
    if (!isMobile()) return;
    let shifted = [0, 0];
    const fit = () => {
        const popup = marker.getPopup && marker.getPopup();
        const el = popup && popup.getElement && popup.getElement();
        if (!map || !el || !popup.isOpen()) return;
        syncKeyboardState();
        const rect = el.getBoundingClientRect();
        const area = quizVisibleBounds();
        let dy = 0, dx = 0;
        if (rect.top < area.top) dy = rect.top - area.top;
        else if (rect.bottom > area.bottom) dy = Math.min(rect.bottom - area.bottom, rect.top - area.top);
        if (rect.left < 8) dx = rect.left - 8;
        else if (rect.right > innerWidth - 8) dx = rect.right - innerWidth + 8;
        if (Math.abs(dy) > 4 || Math.abs(dx) > 4) {
            map.panBy([dx, dy], { animate: true, duration: 0.25 });
            shifted = [shifted[0] + dx, shifted[1] + dy];
        }
    };
    const onResize = () => setTimeout(fit, 80);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', onResize);
    marker.once('popupclose', () => {
        if (window.visualViewport) window.visualViewport.removeEventListener('resize', onResize);
        syncKeyboardState();
        // Put the map back where the student left it.
        if (map && (shifted[0] || shifted[1])) map.panBy([-shifted[0], -shifted[1]], { animate: true, duration: 0.25 });
    });
    setTimeout(fit, 80);
}
document.querySelector('#mobile-tabbar button[data-tab="home-view"]').classList.add('active');
requestAnimationFrame(() => moveMobileTabIndicator('home-view'));
