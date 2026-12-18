// ================= CHANGELOG =================
let clEntries = [], clEditing = null, clDirty = false, clChecked = false;
const gs = () => db.collection('artifacts').doc(appId).collection('public').doc('data').collection('globalSettings');
const clRef = () => gs().doc('changelog');
const clToday = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const clSorted = () => [...clEntries].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
// Bundled release notes keep the Chronicle useful for a fresh project too. When a
// steward has already published the same version, merge in any missing major notes.
const clBundledEntries = [
    { id: 'hero-release-1.5.2.0', version: '1.5.2.0', date: '2026-12-18', notes: 'Added: Lodestone™ spaced review, replacing Rapid Cram\nAdded: A round summary that lists what to review next\nAdded: Scores saved offline and sent when you reconnect\nAdded: Lodestone progress that follows your profile to other devices\nChanged: A wrong answer now shows the right place after two tries\nChanged: Name the Place suggestions start after two letters and wait for Check\nChanged: Quitting a round now asks first\nChanged: Reorganized the steward panel and smoothed its sign-in\nChanged: A new route-map loading screen\nFixed: Announcements and update notes no longer open on top of each other\nFixed: Stronger protection against spam and abuse\nChanged: The intro film skips with one tap\nChanged: Update checks are lighter and never interrupt a round\nChanged: Quicker, calmer animations: screens, toasts and map pins settle in under a quarter second, and nothing loops in the background\nChanged: A sea-chart background with compass roses and rhumb lines, in your colorway\nAdded: AP World History primary sources in the daily quote, labeled by unit, and more about Herodotus, the namesake\nFixed: Steward sign-in after the security update\nFixed: First-time visitors see one welcome step at a time\nFixed: The visit counter no longer covers buttons\nRemoved: The vulgar and extreme insult tones' },
    { id: 'hero-release-1.4.7.6', version: '1.4.7.6', date: '2026-11-22', notes: 'Added: Animated tour changes with rolling titles and counters\nChanged: Resized the home panel as tours change' },
    { id: 'hero-release-1.4.7.5', version: '1.4.7.5', date: '2026-11-22', notes: 'Added: A site FAQ and more helpful answers from Clio\nAdded: Skeleton loading for standings and updates\nChanged: Made page changes smoother and quicker\nFixed: Kept the site working when ambient audio cannot start' },
    { id: 'hero-release-1.4.7.4', version: '1.4.7.4', date: '2026-11-20', notes: 'Changed: Improved historical empire boundary matching\nAdded: Gold ripples when a map border appears' },
    { id: 'hero-release-1.4.7.3', version: '1.4.7.3', date: '2026-11-20', notes: 'Changed: Replaced custom symbols with clearer Lucide icons' },
    { id: 'hero-release-1.4.7.0', version: '1.4.7.0', date: '2026-11-19', notes: 'Added: EB Garamond as a historical font choice\nAdded: Editable featured cards on the home page' },
    { id: 'hero-release-1.4.6.9', version: '1.4.6.9', date: '2026-11-19', notes: 'Added: Daily and per-message limits for Clio\nChanged: Improved theme switching and dropdown accessibility' },
    { id: 'hero-release-1.4.6.5', version: '1.4.6.5', date: '2026-11-19', notes: 'Added: Border status labels to location lists\nChanged: Improved the AI prompt for map locations' },
    { id: 'hero-release-1.4.6.4', version: '1.4.6.4', date: '2026-11-19', notes: 'Fixed: Corrected coordinates for historical map locations' },
    { id: 'hero-release-1.4.6.2', version: '1.4.6.2', date: '2026-11-18', notes: 'Changed: Made boundary build errors easier to understand' },
    { id: 'hero-release-1.4.6.1', version: '1.4.6.1', date: '2026-11-18', notes: 'Added: A server tool to rebuild and publish map borders' },
    { id: 'hero-release-1.4.6.0', version: '1.4.6.0', date: '2026-11-18', notes: 'Changed: Improved AI location imports and map styling' }
];
const clPublicSorted = () => {
    const entries = clEntries.map(entry => ({ ...entry }));
    clBundledEntries.forEach(bundled => {
        const existing = entries.find(entry => String(entry.version || '') === bundled.version);
        if (!existing) { entries.push({ ...bundled }); return; }
        const lines = String(existing.notes || '').split('\n').map(line => line.trim()).filter(Boolean);
        String(bundled.notes || '').split('\n').map(line => line.trim()).filter(line => line && !lines.includes(line)).forEach(line => lines.push(line));
        existing.notes = lines.join('\n');
        if (!existing.date) existing.date = bundled.date;
    });
    return entries.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
};
const clFmtDate = (s) => { const d = new Date(s + 'T00:00:00'); return isNaN(d) ? (s || '') : d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }); };
const CL_TAGS = {
    Added: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
    Changed: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300',
    Fixed: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
    Removed: 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300'
};

function clJsonDate(value) {
    const raw = String(value || '').trim();
    if (!raw) return clToday();
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
    const parsed = new Date(raw);
    if (isNaN(parsed)) return clToday();
    return new Date(parsed.getTime() - parsed.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

function clJsonNotes(value) {
    const source = Array.isArray(value) ? value : String(value || '').split(/\r?\n/);
    return source.map(note => {
        if (typeof note === 'string') return note.trim();
        if (!note || typeof note !== 'object') return '';
        const text = String(note.text ?? note.note ?? note.message ?? '').trim();
        const type = String(note.type ?? note.kind ?? '').trim();
        if (!text) return '';
        if (type && !/^(Added|Changed|Fixed|Removed):/i.test(text)) return `${type}: ${text}`;
        return text;
    }).filter(Boolean);
}

function clEntryToJson(entry) {
    return {
        version: String(entry.version || '').trim() || 'Update',
        date: clJsonDate(entry.date),
        notes: clJsonNotes(entry.notes)
    };
}

function clNormalizeJsonEntry(raw, index) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error(`Entry ${index + 1} is not an object.`);
    const notes = clJsonNotes(raw.notes ?? raw.changes ?? raw.lines);
    if (!notes.length) throw new Error(`Entry ${index + 1} needs at least one note.`);
    const id = String(raw.id || '').trim() || `cl_${Date.now()}_${index}`;
    return { id, ...clEntryToJson({ ...raw, notes }), notes: notes.join('\n') };
}

function clParseJsonEntries(text) {
    let data;
    try { data = JSON.parse(text); } catch (error) { throw new Error('Invalid JSON. Check commas, quotes, and brackets.'); }
    const rawEntries = Array.isArray(data) ? data : (data && typeof data === 'object' && Array.isArray(data.entries) ? data.entries : [data]);
    if (!rawEntries.length) throw new Error('No changelog entries found in that JSON.');
    return rawEntries.map(clNormalizeJsonEntry);
}

function clEntrySignature(entry) {
    return `${entry.version || ''}|${entry.date || ''}|${entry.notes || ''}`;
}

function clCopyText(text, success, fallbackSuccess) {
    try {
        navigator.clipboard.writeText(text).then(() => showToast(success, 'success'))
            .catch(() => { clLegacyCopy(text); showToast(fallbackSuccess, 'success'); });
    } catch (error) { clLegacyCopy(text); showToast(fallbackSuccess, 'success'); }
}

function clLegacyCopy(text) {
    const input = document.createElement('textarea');
    input.value = text;
    input.setAttribute('readonly', '');
    input.style.position = 'fixed';
    input.style.opacity = '0';
    document.body.appendChild(input);
    input.select();
    document.execCommand('copy');
    input.remove();
}

function loadChangelog() {
    const list = document.getElementById('changelog-list');
    if (!list) return;
    if (!db || !userId) {
        list.setAttribute('aria-busy', 'false');
        renderChangelog();
        return;
    }
    list.setAttribute('aria-busy', 'true');
    list.innerHTML = window.heroSkeletonRows ? window.heroSkeletonRows(3) : '<p class="text-center text-slate-500 py-8">Loading updates…</p>';
    clRef().onSnapshot(doc => {
        if (!clDirty) clEntries = doc.exists ? (doc.data().entries || []) : [];
        renderChangelog();
        renderChangelogAdmin();
        if (!clDirty) maybeShowChangelogPopup();
    }, err => {
        list.setAttribute('aria-busy', 'false');
        renderChangelog();
        console.error('Changelog listener:', err);
    });
}

function clNoteLine(t) {
    const li = document.createElement('li');
    li.className = 'flex items-start gap-2';
    const m = t.match(/^(Added|Changed|Fixed|Removed):\s*(.*)$/i);
    const txt = document.createElement('span');
    if (m) {
        const key = m[1][0].toUpperCase() + m[1].slice(1).toLowerCase();
        const b = document.createElement('span');
        b.className = 'shrink-0 mt-0.5 px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wide ' + CL_TAGS[key];
        b.textContent = key;
        li.appendChild(b);
        txt.textContent = m[2];
    } else txt.textContent = t;
    li.appendChild(txt);
    return li;
}

function clBuildEntry(e, bare) {
    const card = document.createElement('div');
    if (!bare) card.className = 'p-5 rounded-2xl border bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700';
    const head = document.createElement('div');
    head.className = 'flex items-center justify-between mb-3';
    const v = document.createElement('span');
    v.className = 'font-extrabold text-lg text-indigo-600 dark:text-indigo-400';
    v.textContent = e.version || 'Update';
    const d = document.createElement('span');
    d.className = 'text-xs font-bold text-slate-500';
    d.textContent = clFmtDate(e.date);
    head.append(v, d);
    const ul = document.createElement('ul');
    ul.className = 'space-y-2 text-sm text-slate-600 dark:text-slate-300 font-medium';
    (e.notes || '').split('\n').map(s => s.trim()).filter(Boolean).forEach(t => ul.appendChild(clNoteLine(t)));
    card.append(head, ul);
    return card;
}

function renderChangelog() {
    const list = document.getElementById('changelog-list');
    list.setAttribute('aria-busy', 'false');
    list.innerHTML = '';
    const entries = clPublicSorted();
    if (!entries.length) {
        const p = document.createElement('p');
        p.className = 'text-center text-slate-500 italic py-8';
        p.textContent = 'No updates yet.';
        list.appendChild(p);
        return;
    }
    entries.forEach(e => list.appendChild(clBuildEntry(e, false)));
}

window.addEventListener('hero-auth-state', event => {
    if (event.detail?.authorized) return;
    const standings = document.getElementById('leaderboard-list');
    if (standings?.getAttribute('aria-busy') === 'true') {
        standings.setAttribute('aria-busy', 'false');
        standings.innerHTML = '<p class="text-center text-slate-500 italic py-8">Tour standings are unavailable while offline.</p>';
    }
    const updates = document.getElementById('changelog-list');
    if (updates?.getAttribute('aria-busy') === 'true') {
        updates.setAttribute('aria-busy', 'false');
        renderChangelog();
    }
});

// Popup: once per new update (clEntries[0] is always the most recently added entry)
function maybeShowChangelogPopup() {
    const latest = clPublicSorted()[0];
    if (clChecked || !latest) return;
    if (siteDev && !devUnlocked()) return;
    clChecked = true;
    const lastSeen = localStorage.getItem('mq_lastSeenChangelog');
    // Someone who has never been here has nothing to catch up on: start them at the current release.
    if (!lastSeen || document.documentElement.classList.contains('intro-first') || document.getElementById('intro') || document.getElementById('hero-welcome')) {
        if (!lastSeen) localStorage.setItem('mq_lastSeenChangelog', latest.id);
        return;
    }
    if (lastSeen === latest.id) return;
    // Don't cover a round in progress or the steward's desk.
    const view = document.querySelector('.view-section:not(.hidden)');
    if (view && ['quiz-view', 'editor-view', 'rapid-cram-view'].includes(view.id)) return;
    // One popup per visit: if an announcement already opened, the changelog shows next visit.
    if (window.__heroPopupShown) return;
    window.__heroPopupShown = 'changelog';
    const body = document.getElementById('changelog-popup-body');
    body.innerHTML = '';
    body.appendChild(clBuildEntry(latest, true));
    document.getElementById('changelog-popup').classList.remove('hidden');
}
function closeChangelogPopup(goToPage) {
    const latest = clPublicSorted()[0];
    if (latest) localStorage.setItem('mq_lastSeenChangelog', latest.id);
    document.getElementById('changelog-popup').classList.add('hidden');
    if (goToPage) switchView('changelog-view');
}

function renderChangelogAdmin() {
    const dirty = document.getElementById('cl-dirty-note'), list = document.getElementById('cl-admin-list');
    if (!list) return;
    if (dirty) dirty.classList.toggle('hidden', !clDirty);
    list.innerHTML = '';
    clSorted().forEach(e => {
        const row = document.createElement('div');
        row.className = 'flex justify-between items-center bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200 dark:border-slate-700';
        const info = document.createElement('div');
        info.className = 'min-w-0';
        const t = document.createElement('div');
        t.className = 'font-bold text-sm text-slate-800 dark:text-white truncate';
        t.textContent = e.version || 'Update';
        const s = document.createElement('div');
        s.className = 'text-[10px] font-bold uppercase text-slate-500 mt-1';
        s.textContent = clFmtDate(e.date);
        info.append(t, s);
        const btns = document.createElement('div');
        btns.className = 'flex shrink-0';
        btns.innerHTML = `<button type="button" aria-label="Edit" class="text-indigo-500 p-2 rounded-lg hover:bg-indigo-50 dark:hover:bg-indigo-900/30 transition-colors"><i data-lucide="pencil" class="w-4 h-4"></i></button>
                    <button type="button" aria-label="Delete" class="text-rose-500 p-2 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-900/30 transition-colors"><i data-lucide="trash-2" class="w-4 h-4"></i></button>`;
        btns.children[0].onclick = () => clEdit(e.id);
        btns.children[1].onclick = () => clDelete(e.id);
        btns.children[0].setAttribute('aria-label', `Edit ${e.version || 'update'}`);
        btns.children[1].setAttribute('aria-label', `Delete ${e.version || 'update'}`);
        row.append(info, btns);
        list.appendChild(row);
    });
    lucide.createIcons();
}

function clReset() {
    clEditing = null;
    const version = document.getElementById('cl-version'), notes = document.getElementById('cl-notes'), date = document.getElementById('cl-date'), save = document.getElementById('cl-save-btn'), cancel = document.getElementById('cl-cancel-btn');
    if (!version || !notes || !date || !save || !cancel) return;
    version.value = '';
    notes.value = '';
    date.value = clToday();
    save.innerText = 'Add Entry';
    cancel.classList.add('hidden');
}

function clSaveEntry() {
    const version = document.getElementById('cl-version').value.trim();
    const date = document.getElementById('cl-date').value || clToday();
    const notes = document.getElementById('cl-notes').value.trim();
    if (!version || !notes) return showToast('Version and notes are required.', 'error');
    if (clEditing) {
        const e = clEntries.find(x => x.id === clEditing);
        if (e) Object.assign(e, { version, date, notes });
    } else {
        clEntries.unshift({ id: 'cl_' + Date.now(), version, date, notes });
    }
    clDirty = true;
    clReset();
    renderChangelogAdmin();
    renderChangelog();
    showToast('Entry staged. Click Publish Changelog to go live.', 'info');
}

function clImportJson() {
    const box = document.getElementById('cl-json');
    const text = box && box.value.trim();
    if (!text) return showToast('Paste changelog JSON first.', 'error');
    let entries;
    try { entries = clParseJsonEntries(text); }
    catch (error) { return showToast(error.message || 'That JSON could not be imported.', 'error'); }
    const known = new Set(clEntries.map(clEntrySignature));
    const fresh = [];
    entries.forEach(entry => {
        const signature = clEntrySignature(entry);
        if (known.has(signature)) return;
        known.add(signature);
        fresh.push(entry);
    });
    if (!fresh.length) return showToast('Those entries are already in the changelog.', 'info');
    clEntries = [...fresh, ...clEntries];
    clDirty = true;
    if (box) box.value = '';
    clReset();
    renderChangelogAdmin();
    renderChangelog();
    showToast(`Imported ${fresh.length} changelog ${fresh.length === 1 ? 'entry' : 'entries'}. Click Publish Changelog to go live.`, 'success');
}

function clCopyJson() {
    const box = document.getElementById('cl-json');
    const text = box && box.value.trim();
    let payload;
    if (text) {
        try {
            const entries = clParseJsonEntries(text);
            payload = entries.length === 1 ? clEntryToJson(entries[0]) : { entries: entries.map(clEntryToJson) };
        } catch (error) { return showToast(error.message || 'That JSON could not be copied.', 'error'); }
    } else {
        const version = document.getElementById('cl-version').value.trim();
        const date = document.getElementById('cl-date').value.trim();
        const notes = clJsonNotes(document.getElementById('cl-notes').value);
        if (!version && !notes.length) return showToast('Add an entry or paste JSON first.', 'error');
        payload = clEntryToJson({ version, date, notes });
    }
    clCopyText(JSON.stringify(payload, null, 2), 'Changelog JSON copied!', 'Changelog JSON copied! (Fallback)');
}

function clEdit(id) {
    const e = clEntries.find(x => x.id === id);
    if (!e) return;
    clEditing = id;
    document.getElementById('cl-version').value = e.version || '';
    document.getElementById('cl-date').value = e.date || clToday();
    document.getElementById('cl-notes').value = e.notes || '';
    document.getElementById('cl-save-btn').innerText = 'Update Entry';
    document.getElementById('cl-cancel-btn').classList.remove('hidden');
}

async function clDelete(id) {
    if (!(await customConfirm({ title: 'Delete entry?', message: 'This changelog entry will be removed once you publish.', confirmText: 'Delete', danger: true }))) return;
    clEntries = clEntries.filter(x => x.id !== id);
    clDirty = true;
    if (clEditing === id) clReset();
    renderChangelogAdmin();
    renderChangelog();
}

function publishChangelog() {
    if (!db || !userId) return showToast('Cannot publish offline.', 'error');
    const btn = document.getElementById('cl-publish-btn');
    const orig = btn.innerHTML;
    btn.innerHTML = `<div class="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div> <span>Publishing...</span>`;
    btn.disabled = true;
    clRef().set({ entries: clEntries })
        .then(() => { clDirty = false; renderChangelogAdmin(); showToast('Changelog published!', 'success'); })
        .catch(err => { console.error(err); showToast(`Failed to publish (${err.code || 'error'}).`, 'error'); })
        .finally(() => { btn.innerHTML = orig; btn.disabled = false; lucide.createIcons(); });
}

function copyClPrompt() {
    const input = document.getElementById('cl-ai-prompt');
    if (!input) return showToast('The prompt field is not available right now.', 'error');
    input.select();
    input.setSelectionRange(0, 99999);
    try {
        navigator.clipboard.writeText(input.value).then(() => showToast('Prompt copied to clipboard!', 'success'))
            .catch(() => { document.execCommand('copy'); showToast('Prompt copied! (Fallback)', 'success'); });
    } catch (err) { document.execCommand('copy'); showToast('Prompt copied! (Fallback)', 'success'); }
}
