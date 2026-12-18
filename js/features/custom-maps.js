// ================= USER CUSTOM MAP LOGIC =================
async function userAddPlace() {
    const name = document.getElementById('user-place-name').value.trim();
    const category = document.getElementById('user-place-category').value.trim() || 'Custom';
    const btnLoader = document.getElementById('user-add-loader');
    
    if (!name) return showToast("Enter a place name.", "error");
    btnLoader.classList.remove('hidden');

    try {
        const response = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(name)}&limit=1`);
        const data = await response.json();
        if (data && data.length > 0) {
            customLocations.push({ id: 'loc_' + Date.now(), name: data[0].name || name, category, lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon) });
            localStorage.setItem(QUIZZES[yearMode].custom, JSON.stringify(customLocations));
            renderUserCustomList();
            document.getElementById('user-place-name').value = '';
            showToast(`Added ${data[0].name || name} to My Map!`, "success");
        } else showToast("Location not found.", "error");
    } catch (e) { showToast("Network error.", "error"); } 
    finally { btnLoader.classList.add('hidden'); }
}

function locationBorderBadge(loc) {
    const hasBorder = typeof window.__heroHasBoundary === 'function' ? window.__heroHasBoundary(loc) : null;
    const state = hasBorder === null ? 'checking' : hasBorder ? 'yes' : 'no';
    const label = state === 'checking' ? 'Checking border…' : state === 'yes' ? 'Has border' : 'No border';
    return `<span class="location-border-status is-${state}" title="${label}">${label}</span>`;
}
document.addEventListener('hero-boundaries-ready', () => {
    renderAdminList();
    renderUserCustomList();
});

function renderUserCustomList(animateCounts = false) {
    if (animateCounts && window.rollYearNumber) {
        rollYearNumber(document.getElementById('user-loc-count'), customLocations.length, '', true);
        rollYearNumber(document.getElementById('custom-quiz-count'), customLocations.length, customLocations.length === 1 ? ' location' : ' locations', true);
    } else {
        document.getElementById('user-loc-count').innerText = customLocations.length;
        document.getElementById('custom-quiz-count').innerText = `${customLocations.length} locations`;
    }
    const listEl = document.getElementById('user-custom-list');
    listEl.innerHTML = '';
    const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    customLocations.forEach((loc, idx) => {
        const item = document.createElement('div');
        item.className = 'flex justify-between items-center bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200 dark:border-slate-700';
        item.innerHTML = `<div><div class="font-bold text-sm text-slate-800 dark:text-white">${esc(loc.name)}</div><div class="text-[10px] font-bold uppercase text-slate-500 mt-1">${esc(loc.category)}${Number.isFinite(Number(loc.year)) ? ` · ${Number(loc.year) < 0 ? `${Math.abs(Number(loc.year))} BCE` : `${loc.year} CE`}` : ''}</div></div>
                    <button type="button" aria-label="Remove ${esc(loc.name)}" data-idx="${idx}" data-on-click="removeUserLoc" class="text-rose-500 p-2 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-900/30 transition-colors"><i data-lucide="trash-2" class="w-4 h-4"></i></button>`;
        listEl.appendChild(item);
    });
    lucide.createIcons();
}

async function removeUserLoc(idx) {
    const L0 = customLocations[idx]; if (!L0) return;
    if (!(await customConfirm({ title: 'Remove location?', message: `"${L0.name}" will be removed from My Map.`, confirmText: 'Remove', danger: true }))) return;
    await rowOut('#user-custom-list', idx); customLocations.splice(idx, 1);
    localStorage.setItem(QUIZZES[yearMode].custom, JSON.stringify(customLocations)); renderUserCustomList(); showToast('Location removed.', 'success');
}
