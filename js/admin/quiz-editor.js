// ================= ADMIN LOGIC =================
let adminChecking = false;
async function unlockAdmin() {
    if (adminChecking) return;
    const input = document.getElementById('admin-password');
    if (!input) return showToast('The admin password field is not available. Reopen the steward panel and try again.', 'error');
    const val = input.value;
    if (!val) return showToast("Enter the password.", "error");
    adminChecking = true;
    const overlay = window.__heroAdminUnlockOverlay;
    let unlocked = false;
    const btn = document.getElementById('admin-enter-btn');
    const origLabel = btn ? btn.textContent : '';
    if (btn) { btn.disabled = true; btn.textContent = 'Checking\u2026'; }
    try {
        const ok = await checkPassword('admin', val);
        if (ok === true) {
            adminToken = lastAuthToken;
            input.value = '';
            if (!adminToken) { showToast('The login server did not return a steward session token. Check /api/auth and try again.', 'error'); return; }
            unlocked = true;
            // The desk skeleton appears only once the password is right, so a typo never flashes a loading screen.
            if (overlay) overlay.show(true);
            if (window.__HERO_SESSION__) {
                // The steward panel is served only with the new session cookie: reload, keeping the skeleton up throughout.
                try { sessionStorage.setItem('mq_returnToAdmin', '1'); } catch (_) {}
                setTimeout(() => location.reload(), 120);
                return;
            }
            onAdminUnlocked();
            const lock = document.getElementById('admin-lock'), panel = document.getElementById('admin-panel');
            if (lock) lock.classList.add('hidden');
            if (panel) panel.classList.remove('hidden');
            window.dispatchEvent(new Event('hero-admin-ready'));
        } else if (ok === false) { showToast("Incorrect password.", "error"); badInput(input); }
        else showToast(authFailMsg(), "error");
    } finally {
        adminChecking = false;
        if (!unlocked && overlay) overlay.hide();
        if (btn) { btn.disabled = false; btn.textContent = origLabel; }
    }
}

async function geocodeAndAddPlace() {
    const name = document.getElementById('place-name-input').value.trim();
    const cat = document.getElementById('place-category-input').value.trim() || 'Custom';
    const yearValue = document.getElementById('place-year-input').value.trim();
    const historicalYear = yearValue === '' ? null : Number(yearValue);
    const btnLoader = document.getElementById('add-loader');
    
    if (!name) return showToast("Enter a place name.", "error");
    if (yearValue !== '' && (!Number.isInteger(historicalYear) || historicalYear < -5000 || historicalYear > 2100)) return showToast('Enter a whole year from 5000 BCE through 2100 CE.', 'error');
    btnLoader.classList.remove('hidden');

    try {
        const response = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(name)}&limit=1`);
        const data = await response.json();
        if (data && data.length > 0) {
            globalLocations.push({ id: 'loc_' + Date.now(), name: data[0].name || name, category: cat, lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon), ...(Number.isInteger(historicalYear) ? { year: historicalYear } : {}) });
            renderAdminList();
            document.getElementById('place-name-input').value = '';
            document.getElementById('place-year-input').value = '';
            showToast(`Added ${data[0].name || name} successfully.`, "success");
        } else showToast("Location not found.", "error");
    } catch (e) { showToast("Error during search.", "error"); } 
    finally { btnLoader.classList.add('hidden'); }
}
['place-name-input', 'place-category-input', 'place-year-input'].forEach(id => {
    const field = document.getElementById(id);
    field?.addEventListener('keydown', event => {
        if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && adminToken) {
            event.preventDefault(); geocodeAndAddPlace();
        }
    });
});

let deployedLocationsSnapshot = null;
function markLocationsClean() { deployedLocationsSnapshot = JSON.stringify(globalLocations); updateUnsavedBadge(); }
function updateUnsavedBadge() {
    const badge = document.getElementById('admin-unsaved-badge'); if (!badge) return;
    const dirty = deployedLocationsSnapshot !== null && deployedLocationsSnapshot !== JSON.stringify(globalLocations);
    badge.classList.toggle('hidden', !dirty);
}
window.markLocationsClean = markLocationsClean;
function renderAdminList() {
    const count = document.getElementById('admin-loc-count');
    if (count) count.innerText = globalLocations.length;
    updateUnsavedBadge();
    const listEl = document.getElementById('custom-list');
    if (!listEl) return;
    listEl.innerHTML = '';
    globalLocations.forEach((loc, idx) => {
        const item = document.createElement('div');
        item.className = 'flex justify-between items-center bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200 dark:border-slate-700';
        const hasYear = loc.year != null && loc.year !== '' && Number.isInteger(Number(loc.year));
        item.innerHTML = `<div class="min-w-0"><div class="font-bold text-sm text-slate-800 dark:text-white">${loc.name}</div><div class="flex flex-wrap items-center gap-2 mt-1"><span class="text-[10px] font-bold uppercase text-slate-500">${loc.category}${hasYear ? ` | ${Number(loc.year) < 0 ? `${Math.abs(Number(loc.year))} BCE` : `${loc.year} CE`}` : ''}</span>${locationBorderBadge(loc)}</div></div>`;
        const actions = document.createElement('div'); actions.className = 'flex items-center gap-2 shrink-0';
        const year = document.createElement('input'); year.type = 'number'; year.min = '-5000'; year.max = '2100'; year.step = '1'; year.value = hasYear ? String(loc.year) : '';
        year.placeholder = 'Year'; year.title = 'Historical year (use a negative number for BCE)'; year.setAttribute('aria-label', `Historical year for ${loc.name}`);
        year.className = 'w-24 p-2 text-xs border border-slate-300 dark:border-slate-600 rounded-lg bg-slate-50 dark:bg-slate-800 dark:text-white';
        year.onchange = () => { const value = year.value.trim(); if (value === '') delete loc.year; else if (Number.isInteger(Number(value))) loc.year = Number(value); else return showToast('Enter a whole historical year.', 'error'); renderAdminList(); };
        const remove = document.createElement('button'); remove.className = 'text-rose-500 p-2 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-900/30 transition-colors'; remove.setAttribute('aria-label', `Remove ${loc.name}`); remove.innerHTML = '<i data-lucide="trash-2" class="w-4 h-4"></i>'; remove.onclick = () => removeAdminLoc(idx);
        actions.append(year, remove); item.appendChild(actions);
        listEl.appendChild(item);
    });
    lucide.createIcons();
}

async function removeAdminLoc(idx) {
    const L0 = globalLocations[idx]; if (!L0) return;
    if (!(await customConfirm({ title: 'Remove location?', message: `"${L0.name}" will be removed from this quiz once you deploy.`, confirmText: 'Remove', danger: true }))) return;
    await rowOut('#custom-list', idx); globalLocations.splice(idx, 1); renderAdminList(); showToast('Location removed.', 'success');
}

function saveGlobalQuiz() {
    if(!db || !userId) return showToast("Cannot deploy offline.", "error");
    const titleInput = document.getElementById('admin-quiz-title'), messageInput = document.getElementById('admin-global-msg'), btn = document.getElementById('save-global-btn');
    if (!titleInput || !messageInput || !btn) return showToast('The steward panel is not available in this session.', 'error');
    const newTitle = titleInput.value.trim() || 'The Grand Tour';
    const newMessage = messageInput.value.trim();
    const orig = btn.innerHTML;
    btn.innerHTML = `<div class="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div> <span>Deploying...</span>`;
    
    db.collection('artifacts').doc(appId).collection('public').doc('data').collection('globalSettings').doc(QUIZZES[yearMode].doc)
        .set({ locations: globalLocations, title: newTitle, message: newMessage })
        .then(() => {
            showToast("Live! Challenge updated.", "success");
            markLocationsClean();
            btn.innerHTML = orig;
        }).catch(e => { btn.innerHTML = orig; showToast("Failed to deploy.", "error"); });
}

// ADDED: Clear Leaderboard Logic
async function clearLeaderboard() {
    if (!(await customConfirm({ title: 'Wipe leaderboard?', message: `This permanently deletes ALL ${QUIZZES[yearMode].label} leaderboard entries. This cannot be undone.`, confirmText: 'Wipe leaderboard', danger: true }))) return;
    
    if (!db || !userId) return showToast("Cannot clear leaderboard in offline mode.", "error");
    
    const btn = document.getElementById('clear-lb-btn');
    const origHTML = btn.innerHTML;
    
    // Show loading state
    btn.innerHTML = `<div class="w-4 h-4 border-2 border-rose-500 border-t-transparent rounded-full animate-spin"></div> <span>Wiping...</span>`;
    btn.disabled = true;
    
    try {
        const collectionRef = db.collection('artifacts').doc(appId).collection('public').doc('data').collection(QUIZZES[yearMode].lb);
        const snapshot = await collectionRef.get();
        
        if (snapshot.empty) {
            showToast("Leaderboard is already empty.", "info");
            btn.innerHTML = origHTML;
            btn.disabled = false;
            return;
        }

        // Firebase batch deletes allow up to 500 operations at once
        const batch = db.batch();
        snapshot.docs.forEach((doc) => {
            batch.delete(doc.ref);
        });
        
        await batch.commit();
        showToast("Leaderboard completely wiped.", "success");
        
    } catch (error) {
        console.error("Error clearing leaderboard: ", error);
        showToast("Failed to clear leaderboard.", "error");
    } finally {
        // Restore button state
        btn.innerHTML = origHTML;
        btn.disabled = false;
        lucide.createIcons(); // Re-render the trash icon
    }
}
