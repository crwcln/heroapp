// ================= SCHEDULED CLASS SURVEY =================
(function () {
    const DEFAULT_CONFIG = {
        enabled: true,
        title: 'Map test reflection',
        intro: 'The test is done. Two quick ratings and a line of feedback for the steward.',
        label: ''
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
    const SUBMIT_PREFIX = 'hero_class_survey_submitted_';
    const DISMISS_PREFIX = 'hero_class_survey_dismissed_';

    const state = {
        config: Object.assign({}, DEFAULT_CONFIG, { opensAt: null, closesAt: null }),
        authOk: typeof userId !== 'undefined' && !!userId,
        userId: typeof userId !== 'undefined' ? userId : null,
        pageReady: false,
        submitted: false,
        remoteSubmitted: false,
        remoteChecked: false,
        saving: false,
        modalOpen: false,
        lastFocus: null,
        closeTimer: null,
        runKey: null,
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
    const byteTrim = (value, max) => {
        let out = '';
        const encoder = new TextEncoder();
        for (const char of String(value == null ? '' : value)) {
            if (encoder.encode(out + char).length > max) break;
            out += char;
        }
        return out;
    };
    const storageGet = (storage, key) => {
        try { return storage.getItem(key); } catch (_) { return null; }
    };
    const storageSet = (storage, key, value) => {
        try { storage.setItem(key, value); } catch (_) {}
    };
    const storageRemove = (storage, key) => {
        try { storage.removeItem(key); } catch (_) {}
    };

    function toDate(value) {
        if (!value) return null;
        if (value instanceof Date) return isNaN(value.getTime()) ? null : value;
        if (typeof value.toDate === 'function') {
            try {
                const date = value.toDate();
                return date instanceof Date && !isNaN(date.getTime()) ? date : null;
            } catch (_) { return null; }
        }
        if (typeof value.seconds === 'number') {
            const date = new Date(value.seconds * 1000);
            return isNaN(date.getTime()) ? null : date;
        }
        if (typeof value === 'number' || typeof value === 'string') {
            const date = new Date(value);
            return isNaN(date.getTime()) ? null : date;
        }
        return null;
    }

    function asMillis(value) {
        const date = toDate(value);
        return date ? date.getTime() : 0;
    }

    function runKeyFor(config) {
        const opens = asMillis(config && config.opensAt);
        return opens ? 'run_' + opens : 'manual';
    }

    function runKey() {
        return runKeyFor(state.config);
    }

    function scopeId() {
        return typeof userId !== 'undefined' && userId ? String(userId) : 'guest';
    }

    function profileHash() {
        try {
            return typeof window.heroProfileHash === 'function' ? (window.heroProfileHash() || '') : '';
        } catch (_) { return ''; }
    }

    // A password profile is the cross-device identity. Guest sessions fall back to
    // the per-browser Firebase UID so the survey still only opens once per device.
    function personKey() {
        return profileHash() || ('guest_' + scopeId());
    }

    function submittedKey() {
        return SUBMIT_PREFIX + personKey() + '_' + runKey();
    }

    function dismissKey() {
        return DISMISS_PREFIX + personKey() + '_' + runKey();
    }

    function hasSubmitted() {
        return state.remoteSubmitted || storageGet(window.localStorage, submittedKey()) === '1';
    }

    async function refreshRemoteSubmission() {
        const hash = profileHash();
        if (!hash || !state.authOk || typeof window.heroProfileSurveyRuns !== 'function') {
            state.remoteSubmitted = false;
            return false;
        }
        let runs = null;
        try { runs = await window.heroProfileSurveyRuns(); } catch (_) { runs = null; }
        state.remoteChecked = true;
        if (!runs) return state.remoteSubmitted;
        const key = runKey();
        const claimed = !!runs[key];
        if (claimed) markSubmitted(submittedKey());
        state.remoteSubmitted = claimed;
        return claimed;
    }

    function dismissedThisSession() {
        return storageGet(window.sessionStorage, dismissKey()) === '1';
    }

    function markSubmitted(key) {
        storageSet(window.localStorage, key || submittedKey(), '1');
    }

    function markDismissed() {
        storageSet(window.sessionStorage, dismissKey(), '1');
    }

    function clearDismissed() {
        storageRemove(window.sessionStorage, dismissKey());
    }

    function formatLocal(date) {
        if (!date) return '';
        const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
        return local.toISOString().slice(0, 16);
    }

    function parseLocal(value) {
        if (!value) return null;
        const date = new Date(value);
        return isNaN(date.getTime()) ? null : date;
    }

    function formatWhen(value) {
        const date = toDate(value);
        if (!date) return '—';
        return date.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    }

    function surveyStatus() {
        const opens = toDate(state.config.opensAt);
        const closes = toDate(state.config.closesAt);
        const now = new Date();
        if (!state.config.enabled) return { text: 'Paused', cls: 'is-closed' };
        if (!opens) return { text: 'Not scheduled', cls: 'is-idle' };
        if (closes && closes <= opens) return { text: 'Check close time', cls: 'is-closed' };
        if (now < opens) return { text: 'Opens ' + formatWhen(opens), cls: 'is-scheduled' };
        if (closes && now >= closes) return { text: 'Closed ' + formatWhen(closes), cls: 'is-closed' };
        return { text: 'Open now', cls: 'is-open' };
    }

    function surveyIsOpen() {
        const opens = toDate(state.config.opensAt);
        const closes = toDate(state.config.closesAt);
        if (!state.authOk || !state.config.enabled || !opens) return false;
        const now = new Date();
        if (now < opens) return false;
        if (closes && now >= closes) return false;
        return true;
    }

    function isVisible(node) {
        return !!(node && node.getClientRects && node.getClientRects().length);
    }

    function isBusyView() {
        const ids = ['quiz-view', 'admin-panel', 'site-cover', 'intro', 'launch-gate', 'admin-unlock-overlay', 'tut', 'changelog-popup', 'global-msg-modal', 'mobile-more-sheet'];
        for (let index = 0; index < ids.length; index += 1) {
            if (isVisible(document.getElementById(ids[index]))) return true;
        }
        const auth = document.querySelector('.hero-auth-gate, .hero-auth-overlay, .hero-password-reset-page, .timeout-overlay');
        if (isVisible(auth)) return true;
        const cookie = document.getElementById('cookie-banner');
        if (cookie && cookie.classList.contains('show')) return true;
        const active = document.activeElement;
        if (active && active !== document.body && isVisible(active) && !active.closest('#class-survey-modal')) {
            if (active.isContentEditable) return true;
            if (/^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName)) return true;
        }
        return false;
    }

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

    function renderSurveyFormState() {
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

    function updateAdminStatus() {
        const stateNode = document.getElementById('sq-enabled-state');
        if (stateNode) stateNode.textContent = state.config.enabled ? 'On' : 'Off';
        const node = document.getElementById('sq-schedule-status');
        if (!node) return;
        const status = surveyStatus();
        node.textContent = status.text;
        node.className = 'sq-schedule-status ' + status.cls;
    }

    function updateSurveyVisibility() {
        updateAdminStatus();
        const modal = document.getElementById('class-survey-modal');
        if (!modal) return;
        const pill = document.getElementById('class-survey-pill');
        const open = surveyIsOpen();
        const submitted = open && (state.submitted || hasSubmitted());
        if (!open || !state.authOk) {
            if (state.modalOpen) closeSurvey('closed');
            if (pill) pill.classList.add('hidden');
            return;
        }
        const busy = isBusyView();
        if (state.modalOpen) {
            if (busy) {
                closeSurvey('closed', false);
                return;
            }
            if (pill) pill.classList.add('hidden');
            return;
        }
        if (submitted) {
            if (pill) pill.classList.add('hidden');
            return;
        }
        const remotePending = !!profileHash() && !state.remoteChecked;
        const canOffer = state.pageReady && !document.hidden && !busy && !remotePending;
        if (!canOffer) {
            if (pill) pill.classList.add('hidden');
            return;
        }
        if (dismissedThisSession()) {
            if (pill) {
                pill.classList.remove('hidden');
                pill.setAttribute('aria-hidden', 'false');
            }
            return;
        }
        openSurvey();
    }

    function openSurvey() {
        if (state.modalOpen || !state.authOk || !surveyIsOpen() || state.submitted || hasSubmitted()) return;
        const modal = document.getElementById('class-survey-modal');
        if (!modal) return;
        state.modalOpen = true;
        state.lastFocus = document.activeElement;
        if (state.closeTimer) {
            window.clearTimeout(state.closeTimer);
            state.closeTimer = null;
        }
        modal.classList.remove('hidden');
        modal.setAttribute('aria-hidden', 'false');
        document.body.classList.add('pq-modal-open');
        const pill = document.getElementById('class-survey-pill');
        if (pill) pill.classList.add('hidden');
        const scroller = modal.querySelector('.pq-survey');
        if (scroller) scroller.scrollTop = 0;
        window.setTimeout(() => {
            const close = document.getElementById('pq-survey-close');
            if (close && state.modalOpen) close.focus();
        }, 30);
    }

    function closeSurvey(reason, restoreFocus) {
        if (!state.modalOpen) return;
        const modal = document.getElementById('class-survey-modal');
        state.modalOpen = false;
        if (state.closeTimer) {
            window.clearTimeout(state.closeTimer);
            state.closeTimer = null;
        }
        if (reason === 'dismiss') markDismissed();
        if (modal) {
            modal.classList.add('hidden');
            modal.setAttribute('aria-hidden', 'true');
        }
        document.body.classList.remove('pq-modal-open');
        const restore = state.lastFocus;
        state.lastFocus = null;
        updateSurveyVisibility();
        if (restoreFocus === false) {
            if (modal && modal.contains(document.activeElement)) {
                try { document.activeElement.blur(); } catch (_) {}
            }
            return;
        }
        if (restore && restore !== document.body && typeof restore.focus === 'function' && isVisible(restore)) {
            try { restore.focus(); } catch (_) {}
        } else {
            const pill = document.getElementById('class-survey-pill');
            if (isVisible(pill)) {
                try { pill.focus(); } catch (_) {}
            }
        }
    }

    async function submitSurvey() {
        if (state.saving) return;
        const form = document.getElementById('pq-survey-form');
        if (!form) return;
        const did = form.querySelector('input[name="pq-did"]:checked');
        const useful = form.querySelector('input[name="pq-useful"]:checked');
        if (!did) return showSurveyError('Choose how you think you did on the test.');
        if (!useful) return showSurveyError('Rate how useful Hero was, from 1 to 10.');
        if (!db || !userId) return showSurveyError('The survey cannot be sent while Hero is offline. Try again after you reconnect.');
        showSurveyError('');
        state.saving = true;
        setSubmitting(true);
        const sentRunKey = runKey();
        const sentSubmittedKey = submittedKey();
        // Deterministic per-person id: a second submit for the same run (even from
        // another device signed into the same profile) is rejected as an update.
        const safePerson = personKey().replace(/[^A-Za-z0-9_-]/g, '').slice(0, 90);
        const safeRun = sentRunKey.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40);
        const id = `sq_${safePerson}_${safeRun}`;
        const payload = {
            id,
            userId,
            selfAssessment: did.value,
            usefulness: Number(useful.value),
            improve: cleanText(document.getElementById('pq-improve') ? document.getElementById('pq-improve').value : '', 600),
            feedback: cleanText(document.getElementById('pq-feedback') ? document.getElementById('pq-feedback').value : '', 1000),
            label: byteTrim(cleanText(state.config.label, 80) || cleanText(state.config.title, 80) || DEFAULT_CONFIG.title, 80),
            createdAt: firebase.firestore.FieldValue.serverTimestamp()
        };
        const opens = toDate(state.config.opensAt);
        if (opens) payload.opensAt = firebase.firestore.Timestamp.fromDate(opens);
        const version = typeof clEntries !== 'undefined' && clEntries[0] && clEntries[0].version;
        if (version) payload.appVersion = String(version).slice(0, 30);
        try {
            await surveysRef().doc(id).set(payload);
            markSubmitted(sentSubmittedKey);
            if (profileHash() && typeof window.heroMarkProfileSurveyRun === 'function') {
                await window.heroMarkProfileSurveyRun(sentRunKey);
            }
            state.remoteSubmitted = !!profileHash();
            state.saving = false;
            setSubmitting(false);
            if (runKey() !== sentRunKey) {
                showToast('Survey answers sent. Thank you.', 'success');
                return;
            }
            state.submitted = true;
            renderSurveyFormState();
            const pill = document.getElementById('class-survey-pill');
            if (pill) pill.classList.add('hidden');
            showToast('Survey answers sent. Thank you.', 'success');
            window.setTimeout(() => {
                const close = document.getElementById('pq-survey-close');
                if (close && state.modalOpen) close.focus();
            }, 50);
            state.closeTimer = window.setTimeout(() => {
                state.closeTimer = null;
                closeSurvey('submitted');
            }, 3000);
        } catch (error) {
            // The deterministic id already exists for this person and run, which
            // means they answered on another device. Treat it as already submitted.
            if (error && error.code === 'permission-denied') {
                markSubmitted(sentSubmittedKey);
                state.remoteSubmitted = true;
                state.submitted = true;
                state.saving = false;
                setSubmitting(false);
                renderSurveyFormState();
                showToast('You already sent your survey answers. Thank you.', 'info');
                if (state.modalOpen) closeSurvey('closed');
                return;
            }
            console.error('Survey submit failed:', error);
            const message = `Could not send your answers (${error.code || 'error'}). Please try again.`;
            if (runKey() === sentRunKey && state.modalOpen) showSurveyError(message);
            else showToast(message, 'error');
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
        const close = document.getElementById('pq-survey-close');
        if (close && !close.dataset.bound) {
            close.dataset.bound = '1';
            close.addEventListener('click', () => closeSurvey('dismiss'));
        }
        const later = document.getElementById('pq-survey-later');
        if (later && !later.dataset.bound) {
            later.dataset.bound = '1';
            later.addEventListener('click', () => {
                closeSurvey('dismiss');
                showToast('You can reopen the survey from the button on the page.', 'info');
            });
        }
        const backdrop = document.getElementById('pq-survey-backdrop');
        if (backdrop && !backdrop.dataset.bound) {
            backdrop.dataset.bound = '1';
            backdrop.addEventListener('click', () => closeSurvey('dismiss'));
        }
        const pill = document.getElementById('class-survey-pill');
        if (pill && !pill.dataset.bound) {
            pill.dataset.bound = '1';
            pill.addEventListener('click', () => openSurvey());
        }
        if (!document.body.dataset.classSurveyKeys) {
            document.body.dataset.classSurveyKeys = '1';
            document.addEventListener('keydown', (event) => {
                if (!state.modalOpen) return;
                const modal = document.getElementById('class-survey-modal');
                if (!modal) return;
                if (event.key === 'Escape') {
                    event.preventDefault();
                    closeSurvey('dismiss');
                    return;
                }
                if (event.key !== 'Tab') return;
                const focusable = Array.from(modal.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'))
                    .filter((node) => !node.disabled && isVisible(node));
                if (!focusable.length) {
                    event.preventDefault();
                    return;
                }
                const first = focusable[0];
                const last = focusable[focusable.length - 1];
                if (!modal.contains(document.activeElement)) {
                    event.preventDefault();
                    first.focus();
                    return;
                }
                if (event.shiftKey && document.activeElement === first) {
                    event.preventDefault();
                    last.focus();
                } else if (!event.shiftKey && document.activeElement === last) {
                    event.preventDefault();
                    first.focus();
                }
            });
        }
    }

    function startConfig() {
        if (!db || !userId || !state.authOk || state.configUnsub) return;
        state.configUnsub = configRef().onSnapshot((doc) => {
            const data = doc.exists ? doc.data() : null;
            const next = {
                enabled: data ? data.enabled !== false : true,
                title: (data && data.title) || DEFAULT_CONFIG.title,
                intro: (data && data.intro) || DEFAULT_CONFIG.intro,
                label: (data && data.label) || '',
                opensAt: toDate(data && data.opensAt),
                closesAt: toDate(data && data.closesAt)
            };
            const nextKey = runKeyFor(next);
            const firstLoad = state.runKey === null;
            const changed = !firstLoad && nextKey !== state.runKey;
            if (changed) {
                state.remoteSubmitted = false;
                state.remoteChecked = false;
            }
            state.runKey = nextKey;
            state.config = next;
            state.submitted = firstLoad || changed ? hasSubmitted() : (state.submitted || hasSubmitted());
            if (changed) {
                if (state.closeTimer) {
                    window.clearTimeout(state.closeTimer);
                    state.closeTimer = null;
                }
                clearDismissed();
                const form = document.getElementById('pq-survey-form');
                if (form) form.reset();
                showSurveyError('');
                setSubmitting(false);
            }
            applyConfigCopy();
            paintAdminConfig();
            renderSurveyFormState();
            updateSurveyVisibility();
            refreshRemoteSubmission().then((claimed) => {
                if (claimed) {
                    state.remoteSubmitted = true;
                    state.submitted = true;
                    renderSurveyFormState();
                    if (state.modalOpen) closeSurvey('closed');
                }
                updateSurveyVisibility();
            });
        }, (error) => {
            console.warn('Survey config could not load:', error);
            const failed = state.configUnsub;
            state.configUnsub = null;
            if (failed) { try { failed(); } catch (_) {} }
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
                    <h3>Class survey</h3>
                    <p>Schedule the reflection survey that appears across Hero after the class test. Responses are anonymous and limited to one per person: each password profile answers once per run on every device.</p>
                </div>
                <label class="sq-switch" for="sq-enabled">
                    <input type="checkbox" id="sq-enabled">
                    <span class="sq-switch-track" aria-hidden="true"></span>
                    <span class="sq-switch-label">Survey enabled</span>
                    <span class="sq-switch-state" id="sq-enabled-state">On</span>
                </label>
            </div>
            <div class="sq-kpis" id="sq-kpis"></div>
            <div class="sq-panel">
                <h4>Schedule</h4>
                <div class="pq-field" style="margin-bottom:10px"><label class="pq-label" for="sq-label-input">Survey label</label><input id="sq-label-input" class="fb-input" maxlength="80" placeholder="e.g. Unit 4 map test"></div>
                <div class="sq-schedule-grid">
                    <div class="pq-field" style="margin:0"><label class="pq-label" for="sq-opens-input">Opens at</label><input id="sq-opens-input" type="datetime-local" class="fb-input"></div>
                    <div class="pq-field" style="margin:0"><label class="pq-label" for="sq-closes-input">Closes at (optional)</label><input id="sq-closes-input" type="datetime-local" class="fb-input"></div>
                </div>
                <div class="sq-schedule-actions">
                    <button type="button" id="sq-save-schedule" class="cm-btn go"><i data-lucide="calendar-check"></i> Save schedule</button>
                    <button type="button" id="sq-open-now" class="cm-btn">Open now</button>
                    <button type="button" id="sq-close-now" class="cm-btn">Close now</button>
                    <span id="sq-schedule-status" class="sq-schedule-status is-idle" role="status" aria-live="polite">Not scheduled</span>
                </div>
                <p class="sq-hint">Times use this device's time zone. The survey opens automatically for everyone when the window starts, unless that person already answered this run. A password profile is counted once across all devices.</p>
            </div>
            <div class="sq-panels">
                <div class="sq-panel"><h4>Usefulness (1–10)</h4><div id="sq-bars-useful"></div></div>
                <div class="sq-panel"><h4>Self-assessment</h4><div id="sq-bars-did"></div></div>
            </div>
            <div class="sq-panel">
                <h4>Survey wording</h4>
                <div class="pq-field" style="margin-bottom:10px"><label class="pq-label" for="sq-title-input">Heading</label><input id="sq-title-input" class="fb-input" maxlength="80" placeholder="Map test reflection"></div>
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
        if (toggle) toggle.addEventListener('change', () => saveSurveyConfig({ enabled: toggle.checked }, toggle.checked ? 'Class survey enabled.' : 'Class survey paused.'));
        const saveWording = section.querySelector('#sq-save-wording');
        if (saveWording) saveWording.addEventListener('click', saveSurveyWording);
        const saveSchedule = section.querySelector('#sq-save-schedule');
        if (saveSchedule) saveSchedule.addEventListener('click', saveSurveySchedule);
        const openNow = section.querySelector('#sq-open-now');
        if (openNow) openNow.addEventListener('click', openSurveyNow);
        const closeNow = section.querySelector('#sq-close-now');
        if (closeNow) closeNow.addEventListener('click', closeSurveyNow);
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
        updateAdminStatus();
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
        const label = document.getElementById('sq-label-input');
        if (label && (force || document.activeElement !== label)) label.value = state.config.label || '';
        const opens = document.getElementById('sq-opens-input');
        if (opens && (force || document.activeElement !== opens)) opens.value = formatLocal(toDate(state.config.opensAt));
        const closes = document.getElementById('sq-closes-input');
        if (closes && (force || document.activeElement !== closes)) closes.value = formatLocal(toDate(state.config.closesAt));
        updateAdminStatus();
    }

    async function saveSurveyConfig(partial, successMessage) {
        if (!db || !userId) return showToast('Survey settings cannot be saved while Hero is offline.', 'error');
        const previous = Object.assign({}, state.config);
        state.config = Object.assign({}, state.config, partial);
        paintAdminConfig();
        applyConfigCopy();
        updateSurveyVisibility();
        try {
            const writes = Object.assign({}, partial);
            ['opensAt', 'closesAt'].forEach((key) => {
                if (!Object.prototype.hasOwnProperty.call(writes, key)) return;
                const date = toDate(writes[key]);
                writes[key] = date ? firebase.firestore.Timestamp.fromDate(date) : null;
            });
            writes.updatedAt = firebase.firestore.FieldValue.serverTimestamp();
            await configRef().set(writes, { merge: true });
            paintAdminConfig(true);
            updateSurveyVisibility();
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

    function saveSurveySchedule() {
        const labelInput = document.getElementById('sq-label-input');
        const opensInput = document.getElementById('sq-opens-input');
        const closesInput = document.getElementById('sq-closes-input');
        const opensValue = opensInput ? opensInput.value : '';
        const closesValue = closesInput ? closesInput.value : '';
        const opens = parseLocal(opensValue);
        const closes = parseLocal(closesValue);
        const label = cleanText(labelInput ? labelInput.value : '', 80);
        if (opensValue && !opens) return showToast('Choose a valid open time.', 'error');
        if (closesValue && !closes) return showToast('Choose a valid close time.', 'error');
        if (!opens && closes) return showToast('Set an open time before a close time.', 'error');
        if (opens && closes && closes <= opens) return showToast('Close time must be after open time.', 'error');
        if (!opens) {
            saveSurveyConfig({ opensAt: null, closesAt: null, label }, 'Survey schedule cleared.');
            return;
        }
        saveSurveyConfig({ enabled: true, opensAt: opens, closesAt: closes, label }, 'Survey scheduled.');
    }

    function openSurveyNow() {
        const labelInput = document.getElementById('sq-label-input');
        const label = cleanText(labelInput ? labelInput.value : '', 80);
        const previousOpen = toDate(state.config.opensAt);
        const opens = new Date();
        if (previousOpen && opens.getTime() <= previousOpen.getTime()) opens.setTime(previousOpen.getTime() + 1);
        saveSurveyConfig({ enabled: true, opensAt: opens, closesAt: null, label }, 'Class survey is open now.');
    }

    function closeSurveyNow() {
        const opens = toDate(state.config.opensAt);
        const now = new Date();
        if (!opens || now <= opens) {
            saveSurveyConfig({ enabled: false }, 'Class survey paused.');
            return;
        }
        saveSurveyConfig({ closesAt: now }, 'Class survey closed.');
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
            kpis.innerHTML = `<div class="sq-panel sq-admin-error"><h4>Survey data unavailable</h4><p>Could not read answers (${esc(state.adminError)}). Unlock Admin in this tab again and confirm the deployed Firestore rules include <code>surveys</code> for admins.</p></div>`;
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
            ['Answers', total.toLocaleString(), 'Responses recorded'],
            ['Avg usefulness', total ? average.toFixed(1) + '/10' : '—', 'Out of 10'],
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
            list.innerHTML = '<p class="sq-empty">No survey answers yet. Responses will appear here after the class survey opens.</p>';
            return;
        }
        list.innerHTML = docs.map((doc) => {
            const meta = DID_META[doc.selfAssessment] || DID_META.expected;
            const rawScore = Number(doc.usefulness);
            const score = Number.isFinite(rawScore) && rawScore >= 1 && rawScore <= 10 ? rawScore : '—';
            const label = cleanText(doc.label || doc.title || '', 80) || 'Class survey';
            const detail = [
                label,
                doc.opensAt ? 'Opened ' + formatWhen(doc.opensAt) : '',
                doc.appVersion ? 'v' + doc.appVersion : ''
            ].filter(Boolean).join(' · ');
            return `<article class="sq-response">
                    <div class="sq-response-head">
                        <span class="sq-tag ${meta.cls}">${esc(meta.label)}</span>
                        <span class="sq-tag is-score">${esc(score)}/10 useful</span>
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

        const baseSwitchView = window.switchView;
        if (typeof baseSwitchView === 'function' && !baseSwitchView.__classSurveyWrapped) {
            const wrapped = function () {
                const result = baseSwitchView.apply(this, arguments);
                window.setTimeout(updateSurveyVisibility, 80);
                return result;
            };
            wrapped.__classSurveyWrapped = true;
            window.switchView = wrapped;
        }

        const ready = () => {
            if (state.pageReady) return;
            state.pageReady = true;
            updateSurveyVisibility();
        };
        window.setTimeout(ready, 1600);
        if (document.readyState === 'complete') window.setTimeout(ready, 1200);
        else window.addEventListener('load', () => window.setTimeout(ready, 1200), { once: true });
        window.setInterval(updateSurveyVisibility, 5000);
    }

    window.renderSurveyAdmin = renderSurveyAdmin;
    window.startSurveyAdmin = startSurveyAdmin;

    window.addEventListener('hero-auth-state', (event) => {
        if (event.detail && event.detail.authorized) {
            const nextUid = event.detail.user && event.detail.user.uid ? event.detail.user.uid : (typeof userId !== 'undefined' ? userId : null);
            const identityChanged = !!(state.userId && nextUid && state.userId !== nextUid);
            state.userId = nextUid;
            state.authOk = true;
            if (identityChanged) {
                state.authOk = false;
                state.submitted = false;
                state.runKey = null;
                stopConfig();
                stopSurveyAdmin();
                if (state.modalOpen) closeSurvey('closed');
                const form = document.getElementById('pq-survey-form');
                if (form) form.reset();
                showSurveyError('');
                setSubmitting(false);
                state.authOk = true;
                startConfig();
                return;
            }
            startConfig();
            updateSurveyVisibility();
        } else {
            state.authOk = false;
            stopConfig();
            stopSurveyAdmin();
            if (state.modalOpen) closeSurvey('closed');
            const pill = document.getElementById('class-survey-pill');
            if (pill) pill.classList.add('hidden');
        }
    });
    window.addEventListener('hero-admin-authenticated', () => { stopSurveyAdmin(); startSurveyAdmin(); });
    window.addEventListener('hero-admin-locked', () => { stopSurveyAdmin(); });
    window.addEventListener('hero-profile-changed', () => {
        if (!state.authOk) return;
        state.remoteSubmitted = false;
        state.remoteChecked = false;
        state.submitted = hasSubmitted();
        renderSurveyFormState();
        refreshRemoteSubmission().then((claimed) => {
            if (claimed) {
                state.remoteSubmitted = true;
                state.submitted = true;
                renderSurveyFormState();
                if (state.modalOpen) closeSurvey('closed');
            }
            updateSurveyVisibility();
        });
    });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) updateSurveyVisibility(); });

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
    else boot();
    window.setTimeout(() => { if (!state.configUnsub && state.authOk) startConfig(); }, 1600);
    window.setTimeout(() => { if (!state.configUnsub && state.authOk) startConfig(); }, 5000);
})();
