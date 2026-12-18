// ================= GAME MODES + WEAK SPOTS =================
let gameMode = localStorage.getItem('hero_gm') === 'find' ? 'find' : 'identify', findQueue = [];
let missGuestUid = '', missSyncUnsub = null, missSyncBusy = false;
let missCloud = {}, missSyncTimer = null, missRetryTimer = null, missQuotaUntil = 0;
const missModes = ['default', 'twoyear'];
const missSyncDelay = 1200, missQuotaCooldown = 60000;
const missKey = (mode = yearMode, uid = missGuestUid) => uid ? `hero_miss_${mode}_guest_${uid}` : 'hero_miss_' + mode;
const readMiss = (mode, uid) => { try { return JSON.parse(localStorage.getItem(missKey(mode, uid))) || {}; } catch (e) { return {}; } };
const writeMiss = (mode, value, uid = missGuestUid) => localStorage.setItem(missKey(mode, uid), JSON.stringify(value || {}));
const getMiss = () => readMiss(yearMode, missGuestUid);
const mergeMiss = (...maps) => {
    const merged = {};
    maps.forEach(map => Object.entries(map || {}).forEach(([name, stat]) => {
        const n = Math.max(Number(merged[name]?.n) || 0, Number(stat?.n) || 0);
        const t = Math.max(Number(merged[name]?.t) || 0, Number(stat?.t) || 0);
        if (n > 0) merged[name] = { n, t };
    }));
    return merged;
};
const sameMiss = (a, b) => JSON.stringify(Object.entries(a || {}).sort(([x], [y]) => x.localeCompare(y))) === JSON.stringify(Object.entries(b || {}).sort(([x], [y]) => x.localeCompare(y)));
const missDoc = uid => db.collection('artifacts').doc(appId).collection('public').doc('data').collection('memberStats').doc(uid);
const isMissQuotaError = error => String((error && (error.code || error.message)) || '').includes('resource-exhausted');
function scheduleMissRetry() {
    if (missRetryTimer || Date.now() >= missQuotaUntil) return;
    missRetryTimer = setTimeout(() => {
        missRetryTimer = null;
        reconcileMisses(missGuestUid, missCloud);
    }, missQuotaCooldown);
}
function scheduleMissSync() {
    if (!missGuestUid || !window.__heroCanAccessApp || Date.now() < missQuotaUntil) return;
    clearTimeout(missSyncTimer);
    missSyncTimer = setTimeout(() => {
        missSyncTimer = null;
        reconcileMisses(missGuestUid, missCloud);
    }, missSyncDelay);
}
function reconcileMisses(uid, cloud = {}) {
    if (!uid || uid !== missGuestUid || missSyncBusy || !window.__heroCanAccessApp) return;
    missCloud = cloud && typeof cloud === 'object' ? cloud : {};
    if (Date.now() < missQuotaUntil) { scheduleMissRetry(); return; }
    const importingLegacy = localStorage.getItem('hero_miss_legacy_imported') !== '1';
    const local = Object.fromEntries(missModes.map(mode => [mode, mergeMiss(readMiss(mode, uid), importingLegacy ? readMiss(mode, '') : {})]));
    const fields = { default: 'missesOneYear', twoyear: 'missesTwoYear' };
    const merged = Object.fromEntries(missModes.map(mode => [mode, mergeMiss(cloud[fields[mode]], local[mode])]));
    missModes.forEach(mode => writeMiss(mode, merged[mode], uid));
    if (importingLegacy) localStorage.setItem('hero_miss_legacy_imported', '1');
    const changed = !cloud.userId || missModes.some(mode => !sameMiss(merged[mode], cloud[fields[mode]]));
    if (!changed) return;
    missSyncBusy = true;
    db.runTransaction(async transaction => {
        const ref = missDoc(uid), snapshot = await transaction.get(ref), current = snapshot.exists ? snapshot.data() : {};
        const next = Object.fromEntries(missModes.map(mode => [mode, mergeMiss(current[fields[mode]], merged[mode])]));
        transaction.set(ref, {
            userId: uid, missesOneYear: next.default, missesTwoYear: next.twoyear,
            updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        }, { merge: true });
        return next;
    }).then(next => {
        if (uid !== missGuestUid) return;
        missCloud = { ...missCloud, userId: uid, missesOneYear: next.default, missesTwoYear: next.twoyear };
        missModes.forEach(mode => writeMiss(mode, next[mode], uid));
        missBadge(); renderReview();
    }).catch(error => {
        if (isMissQuotaError(error)) {
            missQuotaUntil = Date.now() + missQuotaCooldown;
            scheduleMissRetry();
        }
        console.warn('Could not sync weak spots for this guest session:', error);
    }).finally(() => { missSyncBusy = false; });
}
function syncGuestWeakSpots(event) {
    const detail = event?.detail || {};
    const uid = detail.authorized && detail.user ? detail.user.uid : '';
    if (uid === missGuestUid) return;
    if (missSyncUnsub) missSyncUnsub();
    clearTimeout(missSyncTimer); clearTimeout(missRetryTimer);
    missSyncUnsub = null; missGuestUid = uid; missSyncBusy = false;
    missSyncTimer = null; missRetryTimer = null; missQuotaUntil = 0; missCloud = {};
    missBadge(); renderReview();
    if (!uid || !window.__heroCanAccessApp) return;
    missSyncUnsub = missDoc(uid).onSnapshot(snapshot => {
        if (uid !== missGuestUid) return;
        reconcileMisses(uid, snapshot.exists ? snapshot.data() : {});
    }, error => {
        if (isMissQuotaError(error)) {
            missQuotaUntil = Date.now() + missQuotaCooldown;
            scheduleMissRetry();
        }
        console.warn('Could not load weak spots for this guest session:', error);
    });
}
window.addEventListener('hero-auth-state', syncGuestWeakSpots);
function recordMiss(name) {
    const mode = yearMode, uid = missGuestUid, local = getMiss();
    local[name] = { n: ((local[name] && local[name].n) || 0) + 1, t: Date.now() };
    writeMiss(mode, local, uid); missBadge();
    scheduleMissSync();
}
const topMissed = () => Object.entries(getMiss()).sort((a, b) => b[1].n - a[1].n || b[1].t - a[1].t).slice(0, 12);
function missBadge() { const n = Object.keys(getMiss()).length; document.getElementById('miss-count').textContent = n ? `(${n})` : ''; }
function setGameMode(m) { gameMode = m; localStorage.setItem('hero_gm', m); document.querySelectorAll('#mode-pick [data-gm]').forEach(b => b.classList.toggle('on', b.dataset.gm === m)); showToast(m === 'find' ? 'Find the Land: you get a name, tap its marker.' : 'Identify: tap a marker, then name it.', 'info'); }
function renderReview() {
    const list = document.getElementById('review-list'), rows = topMissed(); list.innerHTML = '';
    if (!rows.length) { list.innerHTML = '<p class="text-center text-slate-500 italic py-8">Nothing missed yet. Play a round and your weak spots will show up here.</p>'; return; }
    const max = rows[0][1].n;
    rows.forEach(([name, v]) => { const r = document.createElement('div'); r.className = 'rv-row'; r.innerHTML = `<span style="min-width:120px"></span><div class="bar"><i style="width:${Math.round(v.n / max * 100)}%"></i></div><span>${v.n}\u00d7</span>`; r.firstChild.textContent = name; list.appendChild(r); });
}
async function clearMisses() {
    const uid = missGuestUid, message = uid ? 'This clears the missed places for this tour from this browser’s guest session.' : 'This forgets your missed places for this quiz on this device.';
    if (!(await customConfirm({ title: 'Clear weak spots?', message, confirmText: 'Clear', danger: true }))) return;
    clearTimeout(missSyncTimer); clearTimeout(missRetryTimer);
    missSyncTimer = null; missRetryTimer = null; missQuotaUntil = 0;
    if (uid && window.__heroCanAccessApp) {
        const mode = yearMode, fields = { default: 'missesOneYear', twoyear: 'missesTwoYear' }, ref = missDoc(uid);
        try {
            await db.runTransaction(async transaction => {
                const snapshot = await transaction.get(ref), data = snapshot.exists ? snapshot.data() : {};
                transaction.set(ref, {
                    userId: uid, missesOneYear: mode === 'default' ? {} : (data.missesOneYear || {}),
                    missesTwoYear: mode === 'twoyear' ? {} : (data.missesTwoYear || {}),
                    updatedAt: firebase.firestore.FieldValue.serverTimestamp()
                }, { merge: true });
            });
            localStorage.removeItem(missKey(mode, uid));
        } catch (error) { showToast(`Could not clear weak spots (${error.code || 'error'}).`, 'error'); return; }
    } else localStorage.removeItem(missKey(yearMode, ''));
    renderReview(); missBadge();
}
function findClick(marker, loc) {
    const t = findQueue[0]; if (!t || marker._done || findClick.busy) return;
    const stat = quizStats[t.id];
    if (loc.id === t.id) {
        const mk = stat.mistakes; points += mk === 0 ? 1000 : (mk === 1 ? 500 : 100); solvedCount++; stat.solved = true; marker._done = true;
        marker.setIcon(L.divIcon({ className: 'custom-div-icon', html: "<div class='marker-pin solved'></div>", iconSize: [26, 26], iconAnchor: [13, 13] }));
        document.getElementById('q-solved').innerText = solvedCount;
        if (typeof updateScoreDisplay === 'function') updateScoreDisplay(); else document.getElementById('q-score').innerText = points.toLocaleString();
        findQueue.shift(); findBanner();
        if (!findQueue.length) setTimeout(endQuizEarly, 900);
        return;
    }
    stat.mistakes++; recordMiss(t.name); badInput(document.getElementById('find-banner'));
    const insult = typeof quizInsult === 'function' ? quizInsult() : '';
    if (stat.mistakes < 2) {
        showToast(`That's ${loc.name}. One more try, then the answer is shown.${insult ? ' ' + insult : ''}`, 'error');
        return;
    }
    // Second miss: show where the place really is, then move on. It counts as placed for 0 points.
    let answer = null;
    map.eachLayer(layer => { if (!answer && layer._loc && layer._loc.id === t.id) answer = layer; });
    const pin = answer && answer.getElement && answer.getElement()?.querySelector('.marker-pin');
    pin?.classList.add('fam-reveal', 'is-answer');
    if (answer) {
        const label = document.createElement('div');
        label.textContent = t.name;
        answer.bindTooltip(label, { permanent: true, direction: 'top', offset: [0, -14], className: 'rc-label rc-label-answer' }).openTooltip();
        if (!map.getBounds().pad(-0.1).contains(answer.getLatLng())) map.panTo(answer.getLatLng());
    }
    showToast(`That's ${loc.name}. ${t.name} is the gold pin. It's marked for review.${insult ? ' ' + insult : ''}`, 'info');
    findClick.busy = true;
    setTimeout(() => {
        findClick.busy = false;
        if (answer) {
            answer.unbindTooltip();
            answer._done = true;
            answer.setIcon(L.divIcon({ className: 'custom-div-icon', html: "<div class='marker-pin solved revealed'></div>", iconSize: [26, 26], iconAnchor: [13, 13] }));
        }
        stat.solved = true; stat.revealed = true; solvedCount++;
        document.getElementById('q-solved').innerText = solvedCount;
        findQueue.shift(); findBanner();
        if (!findQueue.length) setTimeout(endQuizEarly, 600);
    }, 2600);
}
function findBanner() {
    let b = document.getElementById('find-banner');
    if (gameMode !== 'find' || !findQueue.length) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement('div'); b.id = 'find-banner'; document.getElementById('quiz-view').appendChild(b); }
    b.innerHTML = '<small></small><span></span>'; b.firstChild.textContent = findQueue[0].category || 'Find'; b.lastChild.textContent = findQueue[0].name;
}
function shuffled(arr) { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
{ const r = document.getElementById('rand-locs'); if (r) r.checked = localStorage.getItem('hero_rand') === '1'; }
const _sq2 = startQuiz;
startQuiz = function (m) {
    const rnd = document.getElementById('rand-locs');
    if (m !== 'review' && rnd && rnd.checked && !(typeof LEGENDS !== 'undefined' && globalLocations === LEGENDS)) {   // random 10-15 places, works in all 3 game modes
        const custom = m === 'custom', pool = custom ? customLocations : globalLocations;
        if (pool.length > 5) {
            const saved = pool, picked = shuffled(pool).slice(0, Math.min(pool.length, 10 + Math.floor(Math.random() * 6)));
            if (custom) customLocations = picked; else globalLocations = picked;
            try { _sq2(m); } finally { if (custom) customLocations = saved; else globalLocations = saved; }
            findQueue = gameMode === 'find' ? shuffled(activeQuizData) : []; findBanner(); return;
        }
    }
    if (m === 'review') {
        const names = new Set(topMissed().map(e => e[0])), list = store[yearMode].locs.filter(l => names.has(l.name));
        if (!list.length) return showToast('No missed places yet. Play a round first!', 'info');
        const saved = globalLocations; globalLocations = list; _sq2('default'); globalLocations = saved;
    } else _sq2(m);
    findQueue = gameMode === 'find' ? [...activeQuizData].sort(() => Math.random() - .5) : []; findBanner();
};
document.querySelector(`#mode-pick [data-gm="${gameMode}"]`).classList.add('on'); missBadge();
