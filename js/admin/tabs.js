// ================= ADMIN TABS =================
const ATABS = [['quiz', 'Quiz', 'map-pin'], ['fallback', 'Fallback', 'map'], ['changelog', 'Changelog', 'scroll-text'], ['feedback', 'Feedback', 'inbox'], ['survey', 'Survey', 'clipboard-list'], ['bugs', 'Bugs', 'bug'], ['analytics', 'Analytics', 'bar-chart-3'], ['global', 'Global', 'megaphone'], ['site', 'Site', 'sliders-horizontal']];
function initAdminTabs() {
    const panel = document.getElementById('admin-panel');
    if (!panel || !panel.querySelector('#save-global-btn')) return;
    Object.entries({ 'admin-quiz-title': 'quiz', 'place-name-input': 'quiz', 'json-import-admin': 'quiz', 'custom-list': 'quiz', 'ai-prompt-text': 'quiz', 'cl-version': 'changelog', 'cl-json': 'changelog', 'inbox-list': 'feedback', 'dev-card-locked': 'site', 'disable-card-locked': 'site', 'launch-card-locked': 'site', 'deploy-btn': 'site', 'visit-admin-count': 'site' })
        .forEach(([id, t]) => { const el = document.getElementById(id); const box = el && el.closest('[class*="rounded-2xl"]'); if (box) box.dataset.atab = t; });
    const an = document.createElement('div');
    an.dataset.atab = 'analytics'; an.className = 'an-dashboard bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm p-5 space-y-4';
    an.innerHTML = `<header class="an-hero"><div><span class="an-eyebrow">STEWARD VIEW</span><h3>Analytics</h3><p>Understand visits, quiz activity, and who is exploring Hero right now.</p></div><div class="an-live-badge"><i class="an-dot"></i> Live overview</div></header>
                <div id="an-kpis" class="an-grid an-kpi-grid"></div>
                <section class="an-box an-chart-box"><div class="an-box-head"><div><h4>Traffic over time</h4><p id="an-chart-caption">Daily sessions, UTC</p></div><div class="an-chart-actions"><div class="an-range" role="group" aria-label="Chart range"><button type="button" data-days="7" data-on-click="setAnalyticsRange:7">7 days</button><button type="button" data-days="14" data-on-click="setAnalyticsRange:14">14 days</button></div><button id="an-refresh" type="button" class="an-refresh" data-on-click="refreshAnalyticsAdmin"><i data-lucide="refresh-cw"></i><span>Refresh</span></button></div></div><div id="an-chart" class="an-chart"></div></section>
                <div class="an-insights-grid"><div id="an-split" class="an-breakdowns"></div><section id="an-funnel" class="an-box"></section></div>
                <section class="an-box an-live-box"><div class="an-box-head"><div><h4>Live sessions</h4><p>Visitors active in the last 75 seconds</p></div><span id="an-live-count" class="an-count-pill">0 online</span></div><div id="an-live" class="an-scroll"></div></section>`;
    panel.appendChild(an);
    const global = document.createElement('section');
    global.dataset.atab = 'global'; global.className = 'bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm p-5 space-y-4';
    global.innerHTML = '<div><h3 class="text-lg font-bold">Global announcements</h3><p class="text-sm text-slate-500">Write one announcement for the Announcements page and site notice.</p></div><input id="ann-title" maxlength="100" placeholder="Announcement title" class="w-full p-3 border border-slate-300 dark:border-slate-600 rounded-lg bg-slate-50 dark:bg-slate-900 dark:text-white"><div class="ann-editor-wrap"><div class="ann-toolbar" role="toolbar" aria-label="Announcement formatting"><button type="button" data-ann-cmd="bold" title="Bold"><b>B</b></button><button type="button" data-ann-cmd="italic" title="Italic"><i>I</i></button><button type="button" data-ann-cmd="underline" title="Underline"><u>U</u></button><button type="button" data-ann-cmd="strikeThrough" title="Strikethrough"><s>S</s></button><span></span><button type="button" data-ann-cmd="insertUnorderedList" title="Bulleted list">• List</button><button type="button" data-ann-link="1" title="Add named link">↗ Link</button><button type="button" data-ann-image="1" title="Insert image by URL">▧ Image</button></div><div id="ann-body" class="ann-editor" contenteditable="true" role="textbox" aria-multiline="true" data-placeholder="Write your announcement…"></div></div><input id="ann-tags" maxlength="120" placeholder="Tags, separated by commas (optional)" class="w-full p-3 border border-slate-300 dark:border-slate-600 rounded-lg bg-slate-50 dark:bg-slate-900 dark:text-white"><div id="ann-preview-wrap" class="hidden"><h4 class="text-sm font-bold">Preview</h4><div id="ann-preview" class="ann-preview"></div></div><div class="flex gap-2"><button type="button" class="cm-btn" data-on-click="toggleAnnouncementPreview">Preview</button><button data-on-click="postAnnouncement" class="cm-btn go"><i data-lucide="send"></i> Post globally</button></div><div><h4 class="font-bold mb-2">Recent announcements</h4><div id="ann-admin-list" class="space-y-2 max-h-72 overflow-y-auto"></div></div>';
    global.querySelectorAll('[data-ann-cmd]').forEach(button => button.onclick = () => { document.getElementById('ann-body').focus(); document.execCommand(button.dataset.annCmd, false); });
    const annEsc = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const annBody = global.querySelector('#ann-body');
    const annSavedRange = () => { const sel = window.getSelection(); return sel && sel.rangeCount && annBody.contains(sel.anchorNode) ? sel.getRangeAt(0).cloneRange() : null; };
    global.querySelector('[data-ann-link]').onclick = async () => {
        const range = annSavedRange();
        const answer = await customPrompt({ title: 'Add a link', confirmText: 'Add link', fields: [{ name: 'url', label: 'Link URL', placeholder: 'https://…', type: 'url' }, { name: 'text', label: 'Text to show', placeholder: 'Leave blank to show the URL' }] });
        if (!answer) return;
        const href = safeHttpUrl(answer.url); if (!href) return showToast('Use a valid http or https link.', 'error');
        const link = document.createElement('a'); link.href = href; link.textContent = answer.text || href;
        insertNodeAtRange(annBody, range, link);
    };
    global.querySelector('[data-ann-image]').onclick = async () => {
        const range = annSavedRange();
        const answer = await customPrompt({ title: 'Insert an image', confirmText: 'Insert image', fields: [{ name: 'url', label: 'Image URL', placeholder: 'https://…', type: 'url' }, { name: 'alt', label: 'Short image description', placeholder: 'What the image shows' }] });
        if (!answer) return;
        const src = safeHttpUrl(answer.url); if (!src) return showToast('Use a valid http or https image link.', 'error');
        const img = document.createElement('img'); img.src = src; img.alt = answer.alt;
        insertNodeAtRange(annBody, range, img);
    };
    panel.appendChild(global);
    const nav = document.createElement('div');
    nav.id = 'admin-tabs';
    nav.innerHTML = ATABS.map(([k, l, i]) => `<button data-t="${k}" data-tab="${k}" data-on-click="setAdminTab"><i data-lucide="${i}"></i><span>${l}</span><b id="atb-${k}" class="hidden"></b></button>`).join('');
    panel.insertBefore(nav, panel.children[1]);
    lucide.createIcons();
    setAdminTab(sessionStorage.getItem('mq_atab') || 'quiz');
}
function setAdminTab(t) {
    const panel = document.getElementById('admin-panel');
    if (!panel || !document.getElementById('admin-tabs')) return;
    panel.dataset.active = t; sessionStorage.setItem('mq_atab', t);
    document.querySelectorAll('#admin-tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === t));
    panel.querySelectorAll('[data-atab]').forEach(c => c.classList.toggle('atab-off', c.dataset.atab !== t));
    if (t === 'analytics') anRender();
    if (t === 'survey' && window.startSurveyAdmin) window.startSurveyAdmin();
    if (t === 'global' && window.startAnnouncements) startAnnouncements();
    if (t === 'bugs' && window.renderRuntimeBugs) window.renderRuntimeBugs();
}
