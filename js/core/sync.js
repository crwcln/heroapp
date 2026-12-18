// ================= FIREBASE SYNC & MESSAGES =================
function loadGlobalSettings() {
    if(!db || !userId) return;
    Object.keys(QUIZZES).forEach(key => {
        const ref = db.collection('artifacts').doc(appId).collection('public').doc('data').collection('globalSettings').doc(QUIZZES[key].doc);
        ref.onSnapshot(doc => {
            if (doc.exists) {
                const data = doc.data();
                store[key] = { locs: data.locations || [], title: data.title || QUIZZES[key].defTitle, msg: data.message || '' };
                window.dispatchEvent(new CustomEvent('hero-location-data-ready', { detail: { yearMode: key, count: store[key].locs.length } }));
            }
            if (key === yearMode) applyMode();
        });
    });
}

function dismissGlobalMsg() {
    document.getElementById('global-msg-modal').classList.add('hidden');
    if (currentGlobalMessage) {
        localStorage.setItem(QUIZZES[yearMode].seen, currentGlobalMessage);
    }
}

function leaderboardDisplayNames(rows) {
    const seen = new Map(), used = new Set();
    return rows.map(row => {
        const base = String(row && row.name || 'Guest');
        const key = base.toLocaleLowerCase();
        let suffix = (seen.get(key) || 0) + 1;
        seen.set(key, suffix);
        let display = suffix > 1 ? `${base} ${suffix}` : base;
        while (used.has(display.toLocaleLowerCase())) {
            suffix += 1;
            seen.set(key, suffix);
            display = `${base} ${suffix}`;
        }
        used.add(display.toLocaleLowerCase());
        return display;
    });
}
window.heroLeaderboardDisplayNames = leaderboardDisplayNames;

function confirmLeaderboardName(name, savedScore) {
    const label = `${name} submitted to the leaderboard.`;
    const el = document.getElementById('submit-name-confirmation');
    if (el) {
        el.textContent = `✓ ${label}`;
        el.classList.remove('hidden');
    }
    showToast(savedScore ? `Score saved — ${label}` : label, 'success');
}
window.confirmLeaderboardName = confirmLeaderboardName;

function loadLeaderboard() {
    const list = document.getElementById('leaderboard-list');
    if (!list) return;
    if (lbUnsub) lbUnsub();
    if (!db || !userId) {
        list.setAttribute('aria-busy', 'false');
        list.innerHTML = '<p class="text-center text-slate-500 italic py-8">Tour standings are unavailable while offline.</p>';
        return;
    }
    list.setAttribute('aria-busy', 'true');
    list.innerHTML = window.heroSkeletonRows ? window.heroSkeletonRows(4) : '<p class="text-center text-slate-500 py-8">Loading standings…</p>';
    lbUnsub = db.collection('artifacts').doc(appId).collection('public').doc('data').collection(QUIZZES[yearMode].lb)
    .onSnapshot(snapshot => {
        let data = [];
        snapshot.forEach(doc => data.push({ id: doc.id, ...doc.data() }));
        data.sort((a, b) => b.score - a.score || a.time - b.time);
        list.setAttribute('aria-busy', 'false');
        list.innerHTML = '';
        
        if (data.length === 0) return list.innerHTML = '<p class="text-center text-slate-500 italic py-8">No scores yet. Be the first!</p>';

        const top = data.slice(0, 50), displayNames = leaderboardDisplayNames(top);
        top.forEach((entry, idx) => {
            const item = document.createElement('div');
            item.className = `flex justify-between items-center p-4 rounded-2xl border ${idx === 0 ? 'bg-white dark:bg-slate-800 border-amber-300 dark:border-amber-400/50' : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700'}`;
            const mins = String(Math.floor(entry.time / 60)).padStart(2, '0'), secs = String(entry.time % 60).padStart(2, '0');
            item.innerHTML = `<div class="flex items-center gap-3"><span class="font-semibold w-6 text-slate-500 dark:text-slate-400 tabular-nums">${idx+1}</span><div class="leaderboard-player-name font-bold text-lg"></div></div><div class="text-right"><div class="font-semibold text-slate-900 dark:text-white text-xl tabular-nums">${Number(entry.score).toLocaleString()} <span class="text-xs font-medium text-slate-500 dark:text-slate-400">pts</span></div><div class="text-xs text-slate-500 dark:text-slate-400 tabular-nums">${mins}:${secs}</div></div>`;
            item.querySelector('.leaderboard-player-name').textContent = displayNames[idx];
            list.appendChild(item);
        });
    }, error => {
        list.setAttribute('aria-busy', 'false');
        list.innerHTML = '<p class="text-center text-slate-500 italic py-8">Tour standings could not load. Check your connection and try again.</p>';
        console.error('Tour leaderboard could not load:', error);
    });
}
