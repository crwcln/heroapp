// ================= INSTANT APPEARANCE SWITCH + MOUSE PARALLAX =================
(function () {
    let tx = 0, ty = 0, cx = 0, cy = 0, run = false; const root = document.documentElement;
    const fxMove = (x, y) => {
        root.style.setProperty('--fx-a-x', `${(-x * 18).toFixed(2)}px`);
        root.style.setProperty('--fx-a-y', `${(-y * 18).toFixed(2)}px`);
        root.style.setProperty('--fx-b-x', `${(x * 42).toFixed(2)}px`);
        root.style.setProperty('--fx-b-y', `${(y * 42).toFixed(2)}px`);
    };
    const step = () => {
        cx += (tx - cx) * .08; cy += (ty - cy) * .08;
        fxMove(cx, cy);
        if (Math.abs(tx - cx) > .002 || Math.abs(ty - cy) > .002) requestAnimationFrame(step); else run = false;
    };
    addEventListener('mousemove', e => {
        if (root.dataset.motion === 'off' || root.classList.contains('is-mobile')) return;
        tx = e.clientX / innerWidth * 2 - 1; ty = e.clientY / innerHeight * 2 - 1;
        if (!run) { run = true; requestAnimationFrame(step); }
    }, { passive: true });
})();
