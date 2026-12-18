// ================= GUIDED TOUR =================
// The tour keeps its original topics, but moves through the real views so each feature is
// introduced where it lives. The spotlight follows the selected control as the page changes.
const TUT = [
    { view: 'home-view', sel: '#global-quiz-title', h: 'Welcome to Hero', p: 'Named for Herodotus, the “father of history.” Take a quick guided walk through the places to explore.', tag: 'YOUR FIELD GUIDE' },
    { view: 'home-view', sel: '#year-toggle', h: 'Choose your tour', p: 'Switch between the 1 Year and 2 Year collections. Try either button now—the highlighted controls stay interactive. Your progress and leaderboards are kept separate.', tag: 'START HERE' },
    { view: 'home-view', sel: '.home-setup', h: 'Choose how to play', p: 'Name the Place asks you to identify a marker. Find the Land gives you a name to locate. Study tools below the start buttons cover missed places, Lodestone™ spaced review and familiarization.', tag: 'TWO WAYS TO PLAY' },
    { view: 'leaderboard-view', sel: '#leaderboard-list', h: 'Hall of Heroes', p: 'Compare top scores for both tours and see how your time and accuracy stack up.', tag: 'THE HONOR ROLL' },
    { view: 'custom-loc-view', sel: '#user-place-name', h: 'Private Charts', p: 'Build a personal study map by searching for places or importing a list of coordinates.', tag: 'MAKE A MAP YOURS' },
    { view: 'announcements-view', sel: '#announcements-view h2', h: 'Stay in the loop', p: 'Find global announcements here. The Chronicle keeps a record of what has changed.', tag: 'NEWS & UPDATES' },
    { view: 'ai-view', sel: '#ai-shell .sh-head', h: 'Meet Clio', p: 'Ask the muse of history for explanations, study help, and memory tricks while you explore.', tag: 'YOUR STUDY COMPANION' },
    { view: 'settings-view', sel: '.st-grid', h: 'Make it yours', p: 'Choose colorways, backgrounds, fonts, and ambient music in Settings and Customs.', tag: 'PERSONALIZE HERO' },
];
let tutI = 0, tutSequence = 0, tutPositionHandler = null, tutKeyHandler = null;
function tutStart() { tutI = 0; tutShow(); }
function tutEnsureUI() {
    let shield = document.getElementById('tut-shield');
    if (!shield) {
        shield = document.createElement('div'); shield.id = 'tut-shield'; shield.setAttribute('aria-hidden', 'true');
        shield.innerHTML = '<i data-side="top"></i><i data-side="left"></i><i data-side="right"></i><i data-side="bottom"></i>';
        document.body.appendChild(shield);
    }
    let spotlight = document.getElementById('tut-spotlight');
    if (!spotlight) { spotlight = document.createElement('div'); spotlight.id = 'tut-spotlight'; spotlight.setAttribute('aria-hidden', 'true'); document.body.appendChild(spotlight); }
    let card = document.getElementById('tut');
    if (!card) { card = document.createElement('section'); card.id = 'tut'; card.className = 'glass-panel'; document.body.appendChild(card); }
    return { shield, spotlight, card };
}
function tutShow() {
    if (!TUT.length) return;
    if (!Number.isFinite(tutI)) tutI = 0;
    tutI = Math.max(0, Math.min(tutI, TUT.length - 1));
    const sequence = ++tutSequence, step = TUT[tutI], last = tutI === TUT.length - 1;
    const { shield, spotlight, card } = tutEnsureUI();
    const reveal = () => {
        if (sequence !== tutSequence) return;
        card.innerHTML = `<div class="tut-topline"><span class="tut-mark" aria-hidden="true">H</span><span class="tut-tag"></span><span class="tut-count"></span></div>
                    <div class="tut-progress" aria-hidden="true"><i></i></div>
                    <h2 class="tut-title"></h2><p class="tut-copy"></p>
                    <div class="tut-actions"><button type="button" class="cm-btn ghost" id="tut-skip">End tour</button><span class="tut-action-spacer"></span><button type="button" class="cm-btn ghost" id="tut-back">Back</button><button type="button" class="cm-btn go" id="tut-next">${last ? 'Finish tour' : 'Continue'}</button></div>`;
        card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'false'); card.setAttribute('aria-labelledby', 'tut-title'); card.setAttribute('aria-describedby', 'tut-copy');
        card.querySelector('.tut-tag').textContent = step.tag;
        card.querySelector('.tut-count').textContent = `STEP ${String(tutI + 1).padStart(2, '0')} / ${String(TUT.length).padStart(2, '0')}`;
        card.querySelector('.tut-progress i').style.width = `${(tutI + 1) / TUT.length * 100}%`;
        card.querySelector('.tut-title').id = 'tut-title'; card.querySelector('.tut-title').textContent = step.h;
        card.querySelector('.tut-copy').id = 'tut-copy'; card.querySelector('.tut-copy').textContent = step.p;
        const back = card.querySelector('#tut-back'); back.hidden = tutI === 0; back.onclick = () => { tutI--; tutShow(); };
        card.querySelector('#tut-skip').onclick = tutEnd;
        card.querySelector('#tut-next').onclick = () => { if (last) tutEnd(); else { tutI++; tutShow(); } };

        const target = step.sel && document.querySelector(step.sel);
        if (target) target.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' });
        const panels = Object.fromEntries([...shield.querySelectorAll('[data-side]')].map(panel => [panel.dataset.side, panel]));
        const setPanel = (side, left, top, width, height) => {
            const panel = panels[side];
            panel.hidden = width <= 0 || height <= 0;
            panel.style.left = `${left}px`; panel.style.top = `${top}px`;
            panel.style.width = `${Math.max(0, width)}px`; panel.style.height = `${Math.max(0, height)}px`;
        };
        const placeSpotlight = () => {
            if (!target || !target.isConnected) {
                spotlight.hidden = true;
                setPanel('top', 0, 0, innerWidth, innerHeight);
                setPanel('left', 0, 0, 0, 0); setPanel('right', 0, 0, 0, 0); setPanel('bottom', 0, 0, 0, 0);
                return;
            }
            const rect = target.getBoundingClientRect(), pad = 9;
            if (!rect.width || !rect.height) {
                spotlight.hidden = true;
                setPanel('top', 0, 0, innerWidth, innerHeight);
                setPanel('left', 0, 0, 0, 0); setPanel('right', 0, 0, 0, 0); setPanel('bottom', 0, 0, 0, 0);
                return;
            }
            const width = Math.min(rect.width + pad * 2, innerWidth - 24), height = Math.min(rect.height + pad * 2, innerHeight - 24);
            const left = Math.max(12, Math.min(rect.left - pad, innerWidth - width - 12));
            const top = Math.max(12, Math.min(rect.top - pad, innerHeight - height - 12));
            spotlight.hidden = false; spotlight.style.left = `${left}px`; spotlight.style.top = `${top}px`;
            spotlight.style.width = `${width}px`; spotlight.style.height = `${height}px`;
            // Four real panels create a square-cornered opening. Only the highlighted
            // control is exposed to pointer and keyboard interaction during the tour.
            setPanel('top', 0, 0, innerWidth, top);
            setPanel('left', 0, top, left, height);
            setPanel('right', left + width, top, innerWidth - left - width, height);
            setPanel('bottom', 0, top + height, innerWidth, innerHeight - top - height);
        };
        if (tutPositionHandler) { window.removeEventListener('resize', tutPositionHandler); window.removeEventListener('scroll', tutPositionHandler, true); }
        tutPositionHandler = () => requestAnimationFrame(placeSpotlight);
        window.addEventListener('resize', tutPositionHandler); window.addEventListener('scroll', tutPositionHandler, true);
        requestAnimationFrame(placeSpotlight); setTimeout(placeSpotlight, 450);

        if (tutKeyHandler) document.removeEventListener('keydown', tutKeyHandler, true);
        tutKeyHandler = e => {
            if (e.key === 'Escape') { e.preventDefault(); tutEnd(); return; }
            if (e.key !== 'Tab') return;
            const selectors = 'a[href],button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex]:not([tabindex="-1"])';
            const targetControls = target && target.isConnected ? [...(target.matches(selectors) ? [target] : []), ...target.querySelectorAll(selectors)] : [];
            const tourControls = [...card.querySelectorAll('button:not([hidden])')];
            const controls = [...targetControls, ...tourControls];
            const first = controls[0], lastControl = controls[controls.length - 1];
            if (e.shiftKey && document.activeElement === first) { e.preventDefault(); lastControl.focus(); }
            else if (!e.shiftKey && document.activeElement === lastControl) { e.preventDefault(); first.focus(); }
        };
        document.addEventListener('keydown', tutKeyHandler, true);
        card.querySelector('#tut-next').focus({ preventScroll: true });
    };
    if (step.view && fbCurView !== step.view) { switchView(step.view); setTimeout(reveal, 260); }
    else reveal();
}
function tutEnd() {
    ++tutSequence; localStorage.setItem('hero_tut', '1');
    if (tutPositionHandler) { window.removeEventListener('resize', tutPositionHandler); window.removeEventListener('scroll', tutPositionHandler, true); tutPositionHandler = null; }
    if (tutKeyHandler) { document.removeEventListener('keydown', tutKeyHandler, true); tutKeyHandler = null; }
    ['tut', 'tut-shield', 'tut-spotlight'].forEach(id => { const node = document.getElementById(id); if (node) node.remove(); });
    if (fbCurView !== 'home-view') switchView('home-view');
}
window.tutMaybe = () => { if (!document.getElementById('intro') && !localStorage.getItem('hero_tut') && consent && document.getElementById('dev-screen').classList.contains('hidden') && document.getElementById('changelog-popup').classList.contains('hidden')) tutShow(); };
setTimeout(tutMaybe, 5200);
