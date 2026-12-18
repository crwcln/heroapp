// ================= PASSWORD-ONLY PLAYER PROFILES =================
// The password is never stored: a one-way hash is the Firestore document ID, so knowing the password is what loads the profile.
(function () {
    const HASH_PREFIX = 'hero-profile-v1|';
    const NAME_KEY = 'hero_player_name';
    const HASH_KEY = 'hero_profile_hash';
    const MAX_HISTORY = 400;

    const $ = id => document.getElementById(id);
    const profileCollection = () => db.collection('artifacts').doc(appId).collection('public').doc('data').collection('playerProfiles');
    let profileDataCache = null;

    function cleanName(value) {
        return String(value || '').replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24) || 'Guest';
    }

    async function hashPassword(password) {
        const value = String(password || '');
        if (value.length < 4 || value.length > 64) throw new Error('Use a password between 4 and 64 characters.');
        if (!window.crypto || !crypto.subtle || !window.TextEncoder) throw new Error('Password profiles need a secure (HTTPS) connection.');
        const bytes = new TextEncoder().encode(HASH_PREFIX + value);
        const digest = await crypto.subtle.digest('SHA-256', bytes);
        return Array.from(new Uint8Array(digest)).map(byte => byte.toString(16).padStart(2, '0')).join('');
    }

    function setStatus(message, error = false) {
        const el = $('profile-status');
        if (!el) return;
        el.textContent = message;
        el.classList.toggle('text-rose-500', error);
        el.classList.toggle('text-slate-500', !error);
    }

    function setProfileSetConfirmation(message) {
        const el = $('profile-set-confirmation');
        if (!el) return;
        el.textContent = message ? `✓ ${message}` : '';
        el.classList.toggle('hidden', !message);
    }

    function setBusy(on) {
        ['profile-save-btn', 'profile-load-btn'].forEach(id => { const el = $(id); if (el) el.disabled = on; });
    }

    function formatTime(seconds) {
        const total = Math.max(0, Math.floor(Number(seconds) || 0));
        return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
    }

    function formatDate(ms) {
        const time = Number(ms);
        return time ? new Date(time).toLocaleString() : '—';
    }

    function renderHistory(history) {
        const list = $('profile-history');
        if (!list) return;
        list.replaceChildren();
        if (!history.length) {
            const empty = document.createElement('p');
            empty.className = 'py-4 text-sm italic text-slate-500';
            empty.textContent = 'No scores yet. Submit a quiz to start your history.';
            list.append(empty);
            return;
        }
        history.slice(0, MAX_HISTORY).forEach(entry => {
            const row = document.createElement('div');
            row.className = 'flex items-center justify-between gap-4 rounded-xl border border-slate-200 px-4 py-3 dark:border-slate-700';
            const left = document.createElement('div');
            left.className = 'min-w-0';
            const title = document.createElement('div');
            title.className = 'truncate text-sm font-bold text-slate-800 dark:text-slate-100';
            title.textContent = String(entry.board || 'Score');
            const meta = document.createElement('div');
            meta.className = 'mt-0.5 text-[11px] tabular-nums text-slate-500';
            const parts = [formatDate(entry.at), formatTime(entry.time)];
            if (entry.perfect) parts.push('Perfect');
            if (Number(entry.hints)) parts.push(`${entry.hints} hints`);
            meta.textContent = parts.join(' · ');
            left.append(title, meta);
            const right = document.createElement('div');
            right.className = 'shrink-0 text-right';
            const score = document.createElement('div');
            score.className = 'font-black tabular-nums text-slate-900 dark:text-white';
            score.textContent = `${Number(entry.score || 0).toLocaleString()} pts`;
            const streak = document.createElement('div');
            streak.className = 'text-[10px] tabular-nums text-slate-500';
            streak.textContent = String(entry.board || '').startsWith('Daily') ? `${Number(entry.currentStreak) || 0}-day streak` : '';
            right.append(score, streak);
            row.append(left, right);
            list.append(row);
        });
    }

    function currentProfileHash() {
        try { return localStorage.getItem(HASH_KEY) || ''; } catch (_) { return ''; }
    }

    async function fetchProfileData(hash) {
        const snap = await profileCollection().doc(hash).get();
        if (!snap.exists) throw new Error('Profile no longer exists.');
        profileDataCache = Object.assign({ _hash: hash }, snap.data());
        return profileDataCache;
    }

    function surveyRunsFromCache(hash) {
        if (!profileDataCache || profileDataCache._hash !== hash) return null;
        const runs = profileDataCache.surveyRuns;
        return runs && typeof runs === 'object' ? runs : {};
    }

    async function renderProfile(hash) {
        const data = await fetchProfileData(hash);
        const name = cleanName(data.name);
        const nameEl = $('profile-display-name');
        if (nameEl) nameEl.textContent = name;
        const input = $('profile-name');
        if (input && !input.value.trim()) input.value = name === 'Guest' ? '' : name;

        const history = data.history && typeof data.history === 'object' ? Object.values(data.history) : [];
        history.sort((a, b) => Number(b.at || 0) - Number(a.at || 0));
        const countEl = $('profile-entry-count');
        if (countEl) countEl.textContent = `${history.length} submitted score${history.length === 1 ? '' : 's'}`;

        const best = { '1 Year': null, '2 Year': null, Daily: null };
        let longest = 0, current = 0, latestDay = '';
        history.forEach(entry => {
            const board = String(entry.board || '');
            const group = board.startsWith('Daily') ? 'Daily' : (board === '1 Year' || board === '2 Year' ? board : null);
            if (group && (!best[group] || Number(entry.score) > Number(best[group].score))) best[group] = entry;
            longest = Math.max(longest, Number(entry.longestStreak) || 0);
            if (board.startsWith('Daily') && board > latestDay) { latestDay = board; current = Number(entry.currentStreak) || 0; }
        });

        const bests = $('profile-bests');
        if (bests) {
            bests.replaceChildren();
            [['1 Year', 'Best 1 Year'], ['2 Year', 'Best 2 Year'], ['Daily', 'Best daily score']].forEach(([key, label]) => {
                const card = document.createElement('div');
                card.className = 'rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/50';
                const heading = document.createElement('div');
                heading.className = 'text-[10px] font-bold uppercase tracking-wider text-slate-500';
                heading.textContent = label;
                const value = document.createElement('div');
                value.className = 'mt-1 text-2xl font-black tabular-nums text-indigo-600 dark:text-indigo-400';
                value.textContent = best[key] ? Number(best[key].score).toLocaleString() : '—';
                const meta = document.createElement('div');
                meta.className = 'mt-1 text-xs tabular-nums text-slate-500';
                meta.textContent = best[key] ? `${formatTime(best[key].time)} · ${formatDate(best[key].at)}` : 'No score yet';
                card.append(heading, value, meta);
                bests.append(card);
            });
        }

        const streakEl = $('profile-streak');
        if (streakEl) {
            streakEl.textContent = history.length
                ? `Current streak: ${current} day${current === 1 ? '' : 's'} · Longest: ${longest} day${longest === 1 ? '' : 's'}`
                : 'No scores yet — submit one to start your history.';
        }
        renderHistory(history);
        const details = $('profile-details');
        if (details) details.classList.remove('hidden');
    }

    window.savePlayerProfile = async function () {
        setProfileSetConfirmation('');
        const password = ($('profile-password') || {}).value || '';
        const confirm = ($('profile-confirm') || {}).value || '';
        if (password !== confirm) return setStatus('Passwords do not match.', true);
        if (!db || !userId) return setStatus('Profiles are unavailable while offline.', true);
        const name = cleanName(($('profile-name') || {}).value);
        let hash;
        try { hash = await hashPassword(password); } catch (error) { return setStatus(error.message, true); }
        setBusy(true);
        try {
            const ref = profileCollection().doc(hash);
            const snap = await ref.get();
            const now = firebase.firestore.FieldValue.serverTimestamp();
            if (snap.exists) await ref.update({ name, updatedAt: now });
            else await ref.set({ name, history: {}, createdAt: now, updatedAt: now });
            localStorage.setItem(HASH_KEY, hash);
            localStorage.setItem(NAME_KEY, name);
            $('profile-password').value = '';
            $('profile-confirm').value = '';
            await renderProfile(hash);
            setStatus(`Password set for ${name}. Enter it anywhere to load this profile.`);
            setProfileSetConfirmation(`Password set for ${name}. Save it — there is no recovery.`);
            showToast(`Password set for ${name}. Save it — no recovery.`, 'success');
            window.dispatchEvent(new CustomEvent('hero-profile-changed', { detail: { hash, name } }));
        } catch (error) {
            setStatus(`Could not save profile (${error.code || 'error'}).`, true);
        } finally { setBusy(false); }
    };

    window.loadPlayerProfile = async function () {
        setProfileSetConfirmation('');
        const password = ($('profile-password') || {}).value || '';
        if (!db || !userId) return setStatus('Profiles are unavailable while offline.', true);
        let hash;
        try { hash = await hashPassword(password); } catch (error) { return setStatus(error.message, true); }
        setBusy(true);
        try {
            await renderProfile(hash);
            localStorage.setItem(HASH_KEY, hash);
            const name = cleanName((profileDataCache && profileDataCache.name) || '');
            localStorage.setItem(NAME_KEY, name);
            const submitName = $('submit-player-name');
            if (submitName) submitName.value = name === 'Guest' ? '' : name;
            $('profile-password').value = '';
            $('profile-confirm').value = '';
            setStatus('Profile loaded on this device. New scores will be added to it.');
            showToast('Profile loaded.', 'success');
            window.dispatchEvent(new CustomEvent('hero-profile-changed', { detail: { hash, name } }));
        } catch (error) {
            const details = $('profile-details');
            if (details) details.classList.add('hidden');
            setStatus(error.code === 'permission-denied' ? 'Could not load that profile.' : 'No profile found for that password. Set one first.', true);
        } finally { setBusy(false); }
    };

    window.forgetPlayerProfile = function () {
        setProfileSetConfirmation('');
        localStorage.removeItem(HASH_KEY);
        profileDataCache = null;
        const details = $('profile-details');
        if (details) details.classList.add('hidden');
        setStatus('Profile removed from this device. The saved profile is unchanged.');
        window.dispatchEvent(new CustomEvent('hero-profile-changed', { detail: { hash: '', name: '' } }));
    };

    window.heroProfileHash = currentProfileHash;

    // Cross-device survey dedupe: the profile document records which survey runs
    // this person has already answered, so the modal stays closed on every device.
    window.heroProfileSurveyRuns = async function () {
        const hash = currentProfileHash();
        if (!hash || !db || !userId) return null;
        const cached = surveyRunsFromCache(hash);
        if (cached) return cached;
        try {
            const data = await fetchProfileData(hash);
            const runs = data.surveyRuns;
            return runs && typeof runs === 'object' ? runs : {};
        } catch (_) {
            return null;
        }
    };

    window.heroMarkProfileSurveyRun = function (runKey) {
        const hash = currentProfileHash();
        const key = String(runKey || '').replace(/[^A-Za-z0-9_]/g, '').slice(0, 80);
        if (!hash || !key || !db || !userId) return Promise.resolve(false);
        const record = { at: Date.now() };
        return profileCollection().doc(hash).update({
            [`surveyRuns.${key}`]: record,
            updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        }).then(() => {
            if (profileDataCache && profileDataCache._hash === hash) {
                profileDataCache.surveyRuns = Object.assign({}, profileDataCache.surveyRuns, { [key]: record });
            }
            return true;
        }).catch(() => false);
    };

    // Lodestone™ review schedules travel with the profile, so they follow the student between devices.
    window.heroProfileLodestone = async function () {
        const hash = currentProfileHash();
        if (!hash || !db || !userId) return null;
        try {
            const data = await fetchProfileData(hash);
            return data.lodestone && typeof data.lodestone === 'object' ? data.lodestone : {};
        } catch (_) { return null; }
    };
    window.heroSaveProfileLodestone = function (decks) {
        const hash = currentProfileHash();
        if (!hash || !db || !userId) return Promise.resolve(false);
        return profileCollection().doc(hash).update({
            lodestone: decks,
            updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        }).then(() => {
            if (profileDataCache && profileDataCache._hash === hash) profileDataCache.lodestone = decks;
            return true;
        }).catch(() => false);
    };

    window.appendProfileEntry = function (entry) {
        const hash = localStorage.getItem(HASH_KEY);
        if (!hash || !db || !userId) return Promise.resolve(false);
        const id = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
        const record = Object.assign({ at: Date.now() }, entry);
        return profileCollection().doc(hash).update({
            [`history.${id}`]: record,
            name: cleanName(record.name),
            updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        }).then(() => true).catch(() => false);
    };

    window.syncProfileForm = function () {
        const name = localStorage.getItem(NAME_KEY) || '';
        const profileName = $('profile-name'), submitName = $('submit-player-name');
        if (profileName && !profileName.value) profileName.value = name === 'Guest' ? '' : name;
        if (submitName && !submitName.value) submitName.value = name === 'Guest' ? '' : name;
        const hash = localStorage.getItem(HASH_KEY);
        if (!hash || !db || !userId) {
            const details = $('profile-details');
            if (details) details.classList.add('hidden');
            return;
        }
        profileCollection().doc(hash).get().then(snap => { if (snap.exists) return renderProfile(hash); }).catch(() => {});
    };

    onViewChange(viewId => {
        if (viewId === 'profile-view' && typeof syncProfileForm === 'function') syncProfileForm();
    }, { before: true });

    document.addEventListener('DOMContentLoaded', () => {
        const submitName = $('submit-player-name');
        const savedName = localStorage.getItem(NAME_KEY) || '';
        if (submitName && !submitName.value && savedName && savedName !== 'Guest') submitName.value = savedName;
        ['profile-password', 'profile-confirm'].forEach(id => {
            const input = $(id);
            if (input) input.addEventListener('input', () => setProfileSetConfirmation(''));
        });
    });
})();
