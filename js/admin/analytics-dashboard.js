// ================= ADMIN ANALYTICS (live) =================
let anPresence = [], anDays = [], anUnsubs = [], anTimer = null, anErr = '', anRange = 14;
async function anFail(e) {
    console.error(e); let why = '';
    try {
        const t = auth && auth.currentUser ? await auth.currentUser.getIdTokenResult(true) : null;
        why = t && t.claims.admin
            ? ' This browser has an admin token; check that the deployed Firestore rules include presence and analytics access for admins, and that this site uses the matching Firebase project.'
            : ' This tab does not currently have an admin token. Unlock Admin in this tab again; a different tab’s login is not a reliable admin session here.';
    } catch (_) { why = ' Could not inspect the current Firebase sign-in. Unlock Admin in this tab again.'; }
    anErr = (e.code === 'permission-denied' ? 'Permission denied.' : 'Analytics failed: ' + (e.code || e.message)) + why; anRender();
}
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function startAnalyticsAdmin() {
    stopAnalyticsAdmin(); anErr = '';
    anUnsubs.push(anBase().collection('presence').orderBy('lastSeen', 'desc').limit(300).onSnapshot(s => { anPresence = s.docs.map(d => d.data()); anRender(); }, anFail));
    anUnsubs.push(anBase().collection('analytics').orderBy('day', 'desc').limit(14).onSnapshot(s => { anDays = s.docs.map(d => d.data()); anRender(); }, anFail));
    anTimer = setInterval(anRender, 10000);
}
let anRefreshTimer = null;
window.refreshAnalyticsAdmin = function () {
    const button = document.getElementById('an-refresh');
    if (!button || button.disabled) return;
    button.disabled = true; button.classList.add('is-refreshing');
    const label = button.querySelector('span'); if (label) label.textContent = 'Refreshing';
    startAnalyticsAdmin();
    clearTimeout(anRefreshTimer);
    anRefreshTimer = setTimeout(() => {
        button.disabled = false; button.classList.remove('is-refreshing');
        if (label) label.textContent = 'Refresh';
    }, 1200);
};
window.setAnalyticsRange = function (days) {
    anRange = days === 7 ? 7 : 14;
    anRender();
};
function stopAnalyticsAdmin() { anUnsubs.forEach(u => u()); anUnsubs = []; clearInterval(anTimer); anPresence = []; anDays = []; }
const anLabel = k => ({ ios:'iOS', osx:'macOS', mac:'macOS', chromeos:'Chrome OS', twoyear:'2 Year', default:'1 Year' }[k] || String(k).replace(/[-_]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase()));
const anNum = value => Number.isFinite(Number(value)) ? Math.max(0, Math.floor(Number(value))) : 0;
const anBars = entries => {
    const rows = entries.filter(([, value]) => Number.isFinite(Number(value)) && Number(value) >= 0);
    const max = Math.max(1, ...rows.map(([, value]) => Number(value)));
    return rows.length ? rows.map(([key, value], i) => {
        const n = Number(value), width = Math.max(n > 0 ? 2 : 0, Math.round(n / max * 100));
        return `<div class="an-bar" style="--bar-delay:${Math.min(i, 8) * 45}ms" title="${esc(anLabel(key))}: ${n.toLocaleString()}"><span>${esc(anLabel(key))}</span><div class="an-bar-track" role="meter" aria-label="${esc(anLabel(key))}" aria-valuemin="0" aria-valuemax="${max}" aria-valuenow="${n}"><i style="--bar-width:${width}%"></i></div><b>${n.toLocaleString()}</b></div>`;
    }).join('') : '<p class="fb-hint">No data yet</p>';
};
const anSum = (p, source = anDays) => { const o = {}; source.forEach(d => Object.keys(d).forEach(k => { if (k.startsWith(p) && typeof d[k] === 'number') o[k.slice(p.length)] = (o[k.slice(p.length)] || 0) + d[k]; })); return Object.entries(o).sort((a, b) => b[1] - a[1]); };
const anCount = (arr, key) => { const o = {}; arr.forEach(p => { o[p[key]] = (o[p[key]] || 0) + 1; }); return Object.entries(o).sort((a, b) => b[1] - a[1]); };
function anRender() {
    const panel = document.getElementById('admin-panel');
    if (!panel || panel.dataset.active !== 'analytics' || panel.classList.contains('hidden')) return;
    const msg = anErr || (!anUnsubs.length ? 'Waiting for the admin secure sign-in. If it failed, a toast explains why.' : '');
    if (msg) { document.getElementById('an-kpis').innerHTML = '<div class=\"an-box\" style=\"grid-column:1/-1;border-color:#f43f5e\"><h4>Analytics unavailable</h4><p class=\"text-sm\">' + esc(msg) + '</p></div>'; return; }
    const now = Date.now();
    const live = anPresence.filter(p => p.lastSeen && p.lastSeen.toMillis && now - p.lastSeen.toMillis() < 75000);
    const today = anDays.find(d => d.day === anDay()) || {};
    const rangeStart = new Date(); rangeStart.setUTCDate(rangeStart.getUTCDate() - (anRange - 1));
    const rangeStartKey = rangeStart.toISOString().slice(0, 10);
    const period = anDays.filter(d => d.day >= rangeStartKey);
    const tot = (key, source = period) => source.reduce((a, d) => a + anNum(d[key]), 0);
    const started = tot('started'), done = tot('completed'), quit = tot('quit'), completion = started ? Math.round(done / started * 100) : 0;
    const kpi = (label, val, note, liveDot = false) => `<div class="an-kpi"><small>${liveDot ? '<i class="an-dot"></i>' : ''}${label}</small><strong>${val}</strong><span>${note}</span></div>`;
    document.getElementById('an-kpis').innerHTML = kpi('Live now', live.length, 'Active in the last 75 seconds', true)
        + kpi('Sessions today', anNum(today.sessions).toLocaleString(), 'Since midnight UTC')
        + kpi(`Sessions · ${anRange} days`, tot('sessions').toLocaleString(), `${period.length} days with recorded data`)
        + kpi('Quiz completion', `${completion}%`, `${done.toLocaleString()} finished of ${started.toLocaleString()} started`);
    const chartDays = Array.from({ length: anRange }, (_, i) => {
        const date = new Date(); date.setUTCHours(0, 0, 0, 0); date.setUTCDate(date.getUTCDate() - (anRange - i - 1));
        const day = date.toISOString().slice(0, 10);
        return anDays.find(item => item.day === day) || { day, sessions: 0 };
    });
    document.querySelectorAll('.an-range button').forEach(button => button.classList.toggle('on', Number(button.dataset.days) === anRange));
    const max = Math.max(1, ...chartDays.map(d => anNum(d.sessions))), w = 48, chartH = 118;
    document.getElementById('an-chart-caption').textContent = `Daily sessions · ${chartDays[0].day} to ${chartDays[chartDays.length - 1].day} (UTC)`;
    document.getElementById('an-chart').innerHTML = `<svg class="an-chart-svg" viewBox="0 0 ${chartDays.length * w} ${chartH}" role="img" aria-label="Sessions per day over the last ${anRange} days" preserveAspectRatio="none"><defs><linearGradient id="anGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--brand-500)"/><stop offset="1" stop-color="var(--sec)" stop-opacity=".55"/></linearGradient></defs>${[0.25, 0.5, 0.75].map(y => `<line class="an-chart-gridline" x1="0" x2="${chartDays.length * w}" y1="${y * 82}" y2="${y * 82}"/>`).join('')}${chartDays.map((d, i) => { const sessions = anNum(d.sessions); const h = Math.round(sessions / max * 66); const x = i * w + 8; return `<rect x="${x}" y="${82 - h}" width="${w - 16}" height="${h}" rx="6"><title>${esc(d.day)}: ${sessions.toLocaleString()} sessions</title></rect><text x="${i * w + w / 2}" y="106" text-anchor="middle">${esc(d.day.slice(5))}</text>`; }).join('')}</svg>`;
    document.getElementById('an-split').innerHTML = [['Devices', anSum('d_', period)], ['Operating systems', anSum('o_', period)], ['Browsers', anSum('b_', period)], ['Tour mode', anSum('m_', period)]].map(([t, e]) => `<section class="an-box"><h4>${t}<small>Last ${anRange} days</small></h4>${anBars(e)}</section>`).join('');
    const maxQuiz = Math.max(started, done, quit, 1);
    document.getElementById('an-funnel').innerHTML = `<h4>Quiz activity<small>Last ${anRange} days</small></h4><p class="an-funnel-note">See how sessions turn into completed journeys.</p><div class="an-funnel-row"><span>Started</span><div><i style="--bar-width:${Math.max(2, Math.round(started / maxQuiz * 100))}%"></i></div><b>${started.toLocaleString()}</b></div><div class="an-funnel-row"><span>Completed</span><div><i style="--bar-width:${Math.max(done ? 2 : 0, Math.round(done / maxQuiz * 100))}%"></i></div><b>${done.toLocaleString()}</b></div><div class="an-funnel-row"><span>Left early</span><div><i class="is-quiet" style="--bar-width:${Math.max(quit ? 2 : 0, Math.round(quit / maxQuiz * 100))}%"></i></div><b>${quit.toLocaleString()}</b></div><div class="an-funnel-foot">Completion rate <strong>${completion}%</strong></div>`;
    document.getElementById('an-live-count').textContent = `${live.length} online`;
    document.getElementById('an-live').innerHTML = live.length ? `<table class="an-table"><thead><tr><th>Visitor</th><th>Device</th><th>Current page</th><th>Tour</th><th>Active</th></tr></thead><tbody>${live.slice(0, 30).map(p => `<tr><td><span class="an-visitor-dot"></span>Guest</td><td>${esc(anLabel(p.device))}</td><td>${esc(String(p.view || 'Home').replace('-view', '').replace(/[-_]/g, ' '))}</td><td>${p.mode === 'twoyear' ? '2 Year' : '1 Year'}</td><td>${Math.max(0, Math.round((now - p.lastSeen.toMillis()) / 1000))}s ago</td></tr>`).join('')}</tbody></table>` : '<p class="an-empty-live">Nobody online right now. Live visitors appear here while they explore.</p>';
}
initAdminTabs();
