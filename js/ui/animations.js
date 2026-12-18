// ================= ANIMATION HELPERS =================
function animateNumber(el, to, dur = 900) {
    const from = Number(String(el.textContent).replace(/[^\d.-]/g, '')) || 0;
    cancelAnimationFrame(el._raf);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || from === to) { el.textContent = Number(to).toLocaleString(); return; }
    const t0 = performance.now();
    const tick = (t) => {
        const p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3);
        el.textContent = Math.round(from + (to - from) * e).toLocaleString();
        if (p < 1) el._raf = requestAnimationFrame(tick);
    };
    el._raf = requestAnimationFrame(tick);
}
['q-score', 'q-solved'].forEach(id => {
    const el = document.getElementById(id);
    new MutationObserver(() => { el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }).observe(el, { childList: true, characterData: true, subtree: true });
});
const _endQuiz = endQuizEarly;
endQuizEarly = function () {
    _endQuiz();
    const el = document.getElementById('sum-final-score');
    el.textContent = '0';
    animateNumber(el, finalScore, 1400);
};
