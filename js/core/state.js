// ================= DATA & STATE =================
let customLocations = JSON.parse(localStorage.getItem(QUIZZES[yearMode].custom)) || [];
let map = null, tileLayer = null, mapStyleIndex = 0;
let activeQuizData = [], quizStats = {}, points = 0, hintPenalty = 0, solvedCount = 0, timerInterval = null, secondsElapsed = 0;
function updateScoreDisplay() {
    const el = document.getElementById('q-score'); if (el) el.innerText = Math.max(0, points - hintPenalty).toLocaleString();
    const total = activeQuizData.length || 0;
    const percent = total ? Math.round((solvedCount / total) * 100) : 0;
    const progress = document.querySelector('.quiz-progress');
    const fill = document.getElementById('quiz-progress-fill');
    if (progress) progress.setAttribute('aria-valuenow', String(percent));
    if (fill) fill.style.width = percent + '%';
}

let heroViewChangeId = 0;
// Features react to screen changes by registering here instead of re-wrapping switchView.
// `before` hooks run before the new screen is shown (cleanup); `after` hooks run once it is shown.
const heroViewHooks = { before: [], after: [] };
function onViewChange(fn, options = {}) { heroViewHooks[options.before ? 'before' : 'after'].push(fn); }
function runViewHooks(list, viewId) { list.forEach(fn => { try { fn(viewId); } catch (err) { console.error('View hook failed:', err); } }); }
window.heroSkeletonRows = (count = 3) => `<div class="hero-skeleton-stack" role="status" aria-label="Loading content"><span class="hero-skeleton-sr">Loading content</span>${Array.from({ length: Math.max(1, Math.min(6, count)) }, () => '<div class="hero-skeleton-row" aria-hidden="true"><i></i><span><b></b><b></b></span><strong></strong></div>').join('')}</div>`;
function switchView(viewId) {
    const target = document.getElementById(viewId);
    if (!target) return;
    runViewHooks(heroViewHooks.before, viewId);
    const views = [...document.querySelectorAll('.view-section')];
    const particles = document.getElementById('particles-bg');
    if (particles) particles.style.display = viewId === 'quiz-view' ? 'none' : 'block';

    // Cancel any previous exit immediately. This keeps rapid navigation from
    // leaving two visible pages or hiding the page the user just chose.
    views.filter(el => el.classList.contains('view-transition-out')).forEach(el => {
        el.classList.add('hidden');
        el.classList.remove('view-transition-out');
        el.inert = false;
        el.removeAttribute('aria-hidden');
    });
    const current = views.find(el => !el.classList.contains('hidden'));
    const changeId = ++heroViewChangeId;
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (current !== target) {
        if (current) {
            current.inert = true;
            current.setAttribute('aria-hidden', 'true');
            if (reducedMotion) current.classList.add('hidden');
            else current.classList.add('view-transition-out');
        }
        target.classList.remove('hidden', 'fade-out', 'view-transition-out');
        target.inert = false;
        target.removeAttribute('aria-hidden');
        if (current && !reducedMotion) setTimeout(() => {
            if (changeId !== heroViewChangeId) return;
            current.classList.add('hidden');
            current.classList.remove('view-transition-out');
            current.inert = false;
            current.removeAttribute('aria-hidden');
        }, 240);
    } else {
        target.classList.remove('hidden', 'fade-out', 'view-transition-out');
        target.inert = false;
        target.removeAttribute('aria-hidden');
    }

    if (viewId !== 'quiz-view' && timerInterval) clearInterval(timerInterval);
    if (viewId === 'quiz-view' && map) setTimeout(() => map.invalidateSize(), reducedMotion ? 0 : 260);
    runViewHooks(heroViewHooks.after, viewId);
    document.dispatchEvent(new CustomEvent('hero:viewchange', { detail: { id: viewId } }));
}
