// ================= POST-QUIZ SURVEY =================
(function () {
    const DEFAULT_CONFIG = {
        enabled: true,
        title: 'Tell us how that round felt',
        intro: 'Two quick ratings and a line of feedback. Your answers go straight to the steward and shape what comes next in Hero.'
    };
    const DID = [
        { value: 'better', label: 'Better than expected', hint: 'I surprised myself' },
        { value: 'expected', label: 'About what I expected', hint: 'Right in the middle' },
        { value: 'rough', label: 'Not my best', hint: 'More misses than usual' }
    ];
    const DID_META = {
        better: { label: 'Better than expected', cls: 'is-good' },
        expected: { label: 'About what I expected', cls: 'is-mid' },
        rough: { label: 'Not my best', cls: 'is-low' }
    };

    const state = {
        config: Object.assign({}, DEFAULT_CONFIG),
        roundReady: false,
        submitted: false,
        skipped: false,
        saving: false,
        configUnsub: null,
        adminUnsub: null,
        adminDocs: [],
        adminError: ''
    };

    const dataBase = () => db.collection('artifacts').doc(appId).collection('public').doc('data');
    const configRef = () => dataBase().collection('globalSettings').doc('surveyConfig');
    const surveysRef = () => dataBase().collection('surveys');

    const esc = (value) => String(value == null ? '' : value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const cleanText = (value, max) => Array.from(String(value == null ? '' : value).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim()).slice(0, max).join('');

    function buildInputs() {
        const did = document.getElementById('pq-did-choices');
        if (did && !did.children.length) {
            did.innerHTML = DID.map((item) => `<label class="pq-choice"><input type="radio" name="pq-did" value="${item.value}"><span><b>${esc(item.label)}</b><em>${esc(item.hint)}</em></span></label>`).join('');
        }
        const scale = document.getElementById('pq-scale');
        if (scale && !scale.children.length) {
            scale.innerHTML = Array.from({ length: 10 }, (_, index) => `<label class="pq-score"><input type="radio" name="pq-useful" value="${index + 1}" aria-label="${index + 1} out of 10"><span aria-hidden="true">${index + 1}</span></label>`).join('');
        }
    }

    function applyConfigCopy() {
        const title = document.getElementById('pq-survey-title');
        const intro = document.getElementById('pq-survey-intro');
        if (title) title.textContent = state.config.title;
        if (intro) intro.textContent = state.config.intro;
    }

    function updateSurveyVisibility() {
        const section = document.getElementById('post-quiz-survey');
        if (!section) return;
        const visible = state.config.enabled && state.roundReady && !state.skipped;
        section.classList.toggle('hidden', !visible);
        if (!visible) return;
        const form = document.getElementById('pq-survey-form');
        const thanks = document.getElementById('pq-survey-thanks');
        if (form) form.classList.toggle('hidden', state.submitted);
        if (thanks) thanks.classList.toggle('hidden', !state.submitted);
    }

    function setSubmitting(busy) {
        const button = document.getElementById('pq-survey-submit');
        if (!button) return;
        if (busy) {
            if (!button.dataset.label) button.dataset.label = button.textContent;
            button.disabled = true;
            button.textContent = 'Sending…';
        } else {
            button.disabled = false;
            button.textContent = button.dataset.label || 'Send answers';
        }
    }

    function showSurveyError(message) {
        const error = document.getElementById('pq-survey-error');
        if (!error) return;
        error.textContent = message || '';
        error.classList.toggle('hidden', !message);
    }

    function totalMistakes() {
        return Object.values(quizStats || {}).reduce((total, item) => total + (Number(item && item.mistakes) || 0), 0);
    }

    function totalHints() {
        return Object.values(quizStats || {}).reduce((total, item) => total + (item && Array.isArray(item.hintsUsed) ? item.hintsUsed.length : 0), 0);
    }

    function resetRound() {
        state.roundReady = false;
        state.submitted = false;
        state.skipped = false;
        state.saving = false;
        const form = document.getElementById('pq-survey-form');
        if (form) form.reset();
        showSurveyError('');
        setSubmitting(false);
        updateSurveyVisibility();
    }

    function showForRound() {
        if (state.roundReady) return;
        state.roundReady = true;
        state.submitted = false;
        state.skipped = false;
        showSurveyError('');
        const form = document.getElementById('pq-survey-form');
        if (form) form.reset();
        updateSurveyVisibility();
        window.setTimeout(() => {
            const section = document.getElementById('post-quiz-survey');
            const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            if (section && !section.classList.contains('hidden')) section.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest' });
        }, 700);
    }

    async function submitSurvey() {
        if (state.saving) return;
        const form = document.getElementById('pq-survey-form');
        if (!form) return;
        const did = form.querySelector('input[name="pq-did"]:checked');
        const useful = form.querySelector('input[name="pq-useful"]:checked');
        if (!did) return showSurveyError('Choose how you think you did.');
        if (!useful) return showSurveyError('Rate how useful Hero was, from 1 to 10.');
        if (!db || !userId) return showSurveyError('The survey cannot be sent while Hero is offline. Try again after you reconnect.');
        showSurveyError('');
        state.saving = true;
        setSubmitting(true);
        const id = 'sq_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
        const total = activeQuizData ? activeQuizData.length : 0;
        const hints = totalHints();
        const payload = {
            id,
            userId,
            selfAssessment: did.value,
            usefulness: Number(useful.value),
            improve: cleanText(document.getElementById('pq-improve') ? document.getElementById('pq-improve').value : '', 600),
            feedback: cleanText(document.getElementById('pq-feedback') ? document.getElementById('pq-feedback').value : '', 1000),
            score: Math.max(0, Math.floor(Number(finalScore) || 0)),
            solved: Math.max(0, Math.floor(Number(solvedCount) || 0)),
            total: Math.max(0, Math.floor(Number(total) || 0)),
            mistakes: Math.max(0, Math.floor(totalMistakes())),
            hints: Math.max(0, Math.floor(hints)),
            seconds: Math.max(0, Math.floor(Number(secondsElapsed) || 0)),
            mode: yearMode,
            tour: QUIZZES && QUIZZES[yearMode] ? QUIZZES[yearMode].label : '',
            perfect: total > 0 && solvedCount === total && Object.values(quizStats || {}).every((item) => item && item.solved && item.mistakes === 0 && item.hintsUsed && item.hintsUsed.length === 0),
            createdAt: firebase.firestore.FieldValue.serverTimestamp()
        };
        const version = typeof clEntries !== 'undefined' && clEntries[0] && clEntries[0].version;
        if (version) payload.appVersion = String(version).slice(0, 30);
        try {
            await surveysRef().doc(id).set(payload);
            state.submitted = true;
            state.skipped = false;
            updateSurveyVisibility();
            showToast('Survey answers sent. Thank you.', 'success');
        } catch (error) {
            console.error('Survey submit failed:', error);
            showSurveyError(`Could not send your answers (${error.code || 'error'}). Please try again.`);
        } finally {
            state.saving = false;
            setSubmitting(false);
        }
    }

    function bindSurveyForm() {
        const form = document.getElementById('pq-survey-form');
        if (form && !form.dataset.bound) {
            form.dataset.bound = '1';
            form.addEventListener('submit', (event) => { event.preventDefault(); submitSurvey(); });
            form.addEventListener('change', () => showSurveyError(''));
        }
        const skip = document.getElementById('pq-survey-skip');
        if (skip && !skip.dataset.bound) {
            skip.dataset.bound = '1';
            skip.addEventListener('click', () => {
                state.skipped = true;
                updateSurveyVisibility();
                showToast('No problem. The survey will return after your next round.', 'info');
            });
        }
    }

    function startConfig() {
        if (!db || !userId || state.configUnsub) return;
        state.configUnsub = configRef().onSnapshot((doc) => {
            const data = doc.exists ? doc.data() : null;
            state.config = {
                enabled: data ? data.enabled !== false : true,
                title: (data && data.title) || DEFAULT_CONFIG.title,
                intro: (data && data.intro) || DEFAULT_CONFIG.intro
            };
            applyConfigCopy();
            paintAdminConfig();
            updateSurveyVisibility();
        }, (error) => {
            console.warn('Survey config could not load:', error);
        });
    }

    function stopConfig() {
        if (!state.configUnsub) return;
        state.configUnsub();
        state.configUnsub = null;
    }

    // ================= STEWARD SURVEY DASHBOARD =================
    function buildAdminSection() {
        const panel = document.getElementById('admin-panel');
        if (!panel || document.getElementById('sq-admin')) return;
        const section = document.createElement('section');
        section.id = 'sq-admin';
        section.dataset.atab = 'survey';
        section.className = 'sq-admin bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm p-5';
        section.innerHTML = `<div class="sq-admin-head">
                <div>
                    <span class="sq-eyebrow">STEWARD VIEW</span>
                    <h3>Post-round survey</h3>
                    <p>See how players rate each round and what they want Hero to improve. Answers are anonymous and tied to this browser's guest ID.</p>
                </div>
                <label class="sq-switch" for="sq-enabled">
                    <input type="checkbox" id="sq-enabled">
                    <span class="sq-switch-track" aria-hidden="true"></span>
                    <span class="sq-switch-label">Ask after each round</span>
                    <span class="sq-switch-state" id="sq-enabled-state">On</span>
                </label>
            </div>
            <div class="sq-kpis" id="sq-kpis"></div>
            <div class="sq-panels">
                <div class="sq-panel"><h4>Usefulness (1–10)</h4><div id="sq-bars-useful"></div></div>
                <div class="sq-panel"><h4>Self-assessment</h4><div id="sq-bars-did"></div></div>
            </div>
            <div class="sq-panel">
                <h4>Survey wording</h4>
                <div class="pq-field" style="margin-bottom:10px"><label class="pq-label" for="sq-title-input">Heading</label><input id="sq-title-input" class="fb-input" maxlength="80" placeholder="Tell us how that round felt"></div>
                <div class="pq-field" style="margin-bottom:10px"><label class="pq-label" for="sq-intro-input">Intro</label><textarea id="sq-intro-input" maxlength="400" rows="2" placeholder="A short note about why the survey matters."></textarea></div>
                <div class="flex justify-end"><button type="button" id="sq-save-wording" class="cm-btn go"><i data-lucide="save"></i> Save wording</button></div>
            </div>
            <div class="sq-panel">
                <h4>Latest answers</h4>
                <div id="sq-list" class="sq-list"></div>
            </div>`;
        panel.appendChild(section);
        section.classList.toggle('atab-off', panel.dataset.active !== 'survey');
        if (window.lucide && typeof lucide.createIcons === 'function') lucide.createIcons();
        const toggle = section.querySelector('#sq-enabled');
        if (toggle) toggle.addEventListener('change', () => saveSurveyConfig({ enabled: toggle.checked }, toggle.checked ? 'Survey is now shown after each round.' : 'Survey is now hidden after rounds.'));
        const save = section.querySelector('#sq-save-wording');
        if (save) save.addEventListener('click', saveSurveyWording);
        const list = section.querySelector('#sq-list');
        if (list) list.addEventListener('click', async (event) => {
            const button = event.target.closest('[data-sq-del]');
            if (!button) return;
            const id = button.getAttribute('data-sq-del');
            if (!id) return;
            if (!(await customConfirm({ title: 'Delete this survey answer?', message: 'The response and its written feedback will be permanently removed.', confirmText: 'Delete', danger: true }))) return;
            button.disabled = true;
            button.textContent = 'Deleting…';
            surveysRef().doc(id).delete()
                .then(() => showToast('Survey answer deleted.', 'success'))
                .catch((error) => {
                    console.error(error);
                    button.disabled = false;
                    button.textContent = 'Delete';
                    showToast(`Could not delete (${error.code || 'error'}).`, 'error');
                });
        });
        paintAdminConfig();
    }

    function paintAdminConfig(force) {
        const enabled = document.getElementById('sq-enabled');
        if (enabled && (force || document.activeElement !== enabled)) enabled.checked = !!state.config.enabled;
        const enabledState = document.getElementById('sq-enabled-state');
        if (enabledState) enabledState.textContent = state.config.enabled ? 'On' : 'Off';
        const title = document.getElementById('sq-title-input');
        if (title && (force || document.activeElement !== title)) title.value = state.config.title;
        const intro = document.getElementById('sq-intro-input');
        if (intro && (force || document.activeElement !== intro)) intro.value = state.config.intro;
    }

    async function saveSurveyConfig(partial, successMessage) {
        if (!db || !userId) return showToast('Survey settings cannot be saved while Hero is offline.', 'error');
        const previous = Object.assign({}, state.config);
        state.config = Object.assign({}, state.config, partial);
        paintAdminConfig();
        applyConfigCopy();
        updateSurveyVisibility();
        try {
            await configRef().set(Object.assign({ updatedAt: firebase.firestore.FieldValue.serverTimestamp() }, partial), { merge: true });
            paintAdminConfig(true);
            if (successMessage) showToast(successMessage, 'success');
        } catch (error) {
            console.error('Survey settings failed:', error);
            state.config = previous;
            paintAdminConfig(true);
            applyConfigCopy();
            updateSurveyVisibility();
            showToast(`Could not save survey settings (${error.code || 'error'}).`, 'error');
        }
    }

    function saveSurveyWording() {
        const titleInput = document.getElementById('sq-title-input');
        const introInput = document.getElementById('sq-intro-input');
        const title = cleanText(titleInput ? titleInput.value : '', 80) || DEFAULT_CONFIG.title;
        const intro = cleanText(introInput ? introInput.value : '', 400) || DEFAULT_CONFIG.intro;
        saveSurveyConfig({ title, intro }, 'Survey wording saved.');
    }

    function startSurveyAdmin() {
        if (!db || !userId) return;
        const canReadAdmin = (typeof adminToken !== 'undefined' && adminToken) || (window.__HERO_SESSION__ && window.__HERO_SESSION__.adminToken);
        if (!canReadAdmin) { renderSurveyAdmin(); return; }
        if (!state.adminUnsub) {
            state.adminError = '';
            state.adminUnsub = surveysRef().orderBy('createdAt', 'desc').limit(300).onSnapshot((snapshot) => {
                state.adminDocs = snapshot.docs.map((doc) => Object.assign({ _id: doc.id }, doc.data()));
                state.adminError = '';
                renderSurveyAdmin();
            }, (error) => {
                console.error('Survey inbox:', error);
                state.adminError = error.code || error.message || 'error';
                const failedUnsub = state.adminUnsub;
                state.adminUnsub = null;
                if (failedUnsub) { try { failedUnsub(); } catch (_) {} }
                renderSurveyAdmin();
            });
        }
        paintAdminConfig();
        renderSurveyAdmin();
    }

    function stopSurveyAdmin() {
        if (state.adminUnsub) { state.adminUnsub(); state.adminUnsub = null; }
        state.adminDocs = [];
        state.adminError = '';
        renderSurveyAdmin();
    }

    function formatWhen(stamp) {
        let date = null;
        if (stamp && typeof stamp.toDate === 'function') date = stamp.toDate();
        else if (stamp && typeof stamp.seconds === 'number') date = new Date(stamp.seconds * 1000);
        else if (stamp instanceof Date) date = stamp;
        if (!date || isNaN(date.getTime())) return 'just now';
        return date.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    }

    function bars(entries, max) {
        if (!entries.length) return '<p class="sq-empty">No answers yet.</p>';
        return entries.map(([label, value]) => {
            const count = Number(value) || 0;
            const width = max > 0 ? Math.max(count > 0 ? 3 : 0, Math.round(count / max * 100)) : 0;
            return `<div class="sq-bar"><span title="${esc(label)}">${esc(label)}</span><div class="sq-bar-track" role="meter" aria-label="${esc(label)}" aria-valuemin="0" aria-valuemax="${max}" aria-valuenow="${count}"><i style="width:${width}%"></i></div><b>${count}</b></div>`;
        }).join('');
    }

    function renderSurveyAdmin() {
        const section = document.getElementById('sq-admin');
        if (!section) return;
        paintAdminConfig();
        const kpis = document.getElementById('sq-kpis');
        const usefulBars = document.getElementById('sq-bars-useful');
        const didBars = document.getElementById('sq-bars-did');
        const list = document.getElementById('sq-list');
        if (!kpis || !usefulBars || !didBars || !list) return;
        if (state.adminError) {
            kpis.innerHTML = `<div class="sq-panel" style="grid-column:1/-1;border-color:rgba(235,87,87,.5)"><h4>Survey data unavailable</h4><p style="margin:0;color:var(--ink-500);font-size:12px">Could not read answers (${esc(state.adminError)}). Unlock Admin in this tab again and confirm the deployed Firestore rules include <code>surveys</code> for admins.</p></div>`;
            usefulBars.innerHTML = '';
            didBars.innerHTML = '';
            list.innerHTML = '';
            return;
        }
        const docs = state.adminDocs;
        const total = docs.length;
        const usefulTotal = docs.reduce((sum, doc) => sum + (Number(doc.usefulness) || 0), 0);
        const average = total ? usefulTotal / total : 0;
        const better = docs.filter((doc) => doc.selfAssessment === 'better').length;
        const betterPct = total ? Math.round(better / total * 100) : 0;
        const written = docs.filter((doc) => doc.feedback || doc.improve).length;
        kpis.innerHTML = [
            ['Answers', total.toLocaleString(), 'All rounds recorded'],
            ['Avg usefulness', total ? average.toFixed(1) + '/10' : '—', 'How useful Hero felt'],
            ['Felt great', total ? betterPct + '%' : '—', 'Said they beat expectations'],
            ['Wrote feedback', written.toLocaleString(), 'Shared a note to improve']
        ].map(([label, value, note]) => `<div class="sq-kpi"><small>${label}</small><strong>${value}</strong><span>${note}</span></div>`).join('');

        const usefulCounts = Array.from({ length: 10 }, () => 0);
        docs.forEach((doc) => {
            const score = Math.round(Number(doc.usefulness));
            if (score >= 1 && score <= 10) usefulCounts[score - 1] += 1;
        });
        const maxUseful = Math.max(1, ...usefulCounts);
        usefulBars.innerHTML = total
            ? bars(usefulCounts.map((count, index) => [String(index + 1), count]), maxUseful)
            : '<p class="sq-empty">No answers yet.</p>';

        const didCounts = ['better', 'expected', 'rough'].map((key) => [DID_META[key].label, docs.filter((doc) => doc.selfAssessment === key).length]);
        const maxDid = Math.max(1, ...didCounts.map(([, count]) => count));
        didBars.innerHTML = total ? bars(didCounts, maxDid) : '<p class="sq-empty">No answers yet.</p>';

        if (!total) {
            list.innerHTML = '<p class="sq-empty">No survey answers yet. Responses will appear here after players finish a round.</p>';
            return;
        }
        list.innerHTML = docs.map((doc) => {
            const meta = DID_META[doc.selfAssessment] || DID_META.expected;
            const score = Number.isFinite(Number(doc.usefulness)) ? Number(doc.usefulness) : '—';
            const solved = Number(doc.solved) || 0;
            const outOf = Number(doc.total) || 0;
            const detail = [
                doc.tour || (doc.mode === 'twoyear' ? '2 Year' : '1 Year'),
                (Number(doc.score) || 0).toLocaleString() + ' pts',
                outOf ? solved + '/' + outOf + ' solved' : '',
                (Number(doc.seconds) || 0) + 's',
                (Number(doc.mistakes) || 0) + ' misses',
                Number(doc.hints) ? Number(doc.hints) + ' hints' : ''
            ].filter(Boolean).join(' · ');
            return `<article class="sq-response">
                    <div class="sq-response-head">
                        <span class="sq-tag ${meta.cls}">${esc(meta.label)}</span>
                        <span class="sq-tag is-score">${esc(score)}/10 useful</span>
                        ${doc.perfect ? '<span class="sq-tag is-good">Perfect</span>' : ''}
                        <span class="sq-response-time">${esc(formatWhen(doc.createdAt))}</span>
                    </div>
                    ${doc.improve ? `<p class="sq-response-text"><b>Do better</b>${esc(doc.improve)}</p>` : ''}
                    ${doc.feedback ? `<p class="sq-response-text"><b>For Hero</b>${esc(doc.feedback)}</p>` : ''}
                    <div class="sq-response-foot"><span class="sq-response-meta">${esc(detail)}</span><button type="button" class="sq-del" data-sq-del="${esc(doc._id)}">Delete</button></div>
                </article>`;
        }).join('');
    }

    function boot() {
        buildInputs();
        bindSurveyForm();
        buildAdminSection();
        if (window.__heroAuthResolved) startConfig();
        const panel = document.getElementById('admin-panel');
        if (panel && panel.dataset.active === 'survey') startSurveyAdmin();
    }

    const originalStartQuiz = startQuiz;
    startQuiz = function (mode) {
        originalStartQuiz(mode);
        resetRound();
    };

    const originalEndQuiz = endQuizEarly;
    endQuizEarly = function () {
        originalEndQuiz();
        const summary = document.getElementById('summary-view');
        if (summary && !summary.classList.contains('hidden')) showForRound();
    };

    window.renderSurveyAdmin = renderSurveyAdmin;
    window.startSurveyAdmin = startSurveyAdmin;

    window.addEventListener('hero-auth-state', (event) => {
        if (event.detail && event.detail.authorized) startConfig();
        else { stopConfig(); stopSurveyAdmin(); }
    });
    window.addEventListener('hero-admin-authenticated', () => { stopSurveyAdmin(); startSurveyAdmin(); });
    window.addEventListener('hero-admin-locked', () => { stopSurveyAdmin(); });

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
    else boot();
    window.setTimeout(() => { if (!state.configUnsub) startConfig(); }, 1600);
    window.setTimeout(() => { if (!state.configUnsub) startConfig(); }, 5000);
})();
