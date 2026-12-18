// ================= INITIALIZE & UTILS =================
lucide.createIcons();

function showToast(message, type = 'info') {
    const cfg = { info: ['info', '#38bdf8', 'rgba(56,189,248,.16)'], success: ['check-circle', '#34d399', 'rgba(52,211,153,.16)'], error: ['alert-circle', '#fb7185', 'rgba(251,113,133,.16)'] }[type] || ['info', '#38bdf8', 'rgba(56,189,248,.16)'];
    const dur = type === 'error' ? 5000 : 3500;
    const container = document.getElementById('toast-container');
    while (container.children.length >= 4) container.firstElementChild.remove();
    // The same message twice in a row adds nothing: keep the one already showing.
    if ([...container.children].some(t => !t.classList.contains('out') && t.querySelector('.toast-msg')?.textContent === message)) return;

    const el = document.createElement('div');
    el.className = 'toast';
    el.setAttribute('role', type === 'error' ? 'alert' : 'status');
    el.style.setProperty('--tc', cfg[1]); el.style.setProperty('--tb', cfg[2]); el.style.setProperty('--td', dur + 'ms');
    el.innerHTML = `<svg class="toast-trace" aria-hidden="true"><rect class="toast-track"></rect><rect class="toast-line"></rect></svg>
                <div class="toast-body"><span class="toast-icon"><i data-lucide="${cfg[0]}"></i></span><span class="toast-msg"></span></div>`;
    el.querySelector('.toast-msg').textContent = message;
    container.appendChild(el);
    lucide.createIcons();

    // size the tracing line to the toast's outline (perimeter of a rounded rect)
    const w = el.offsetWidth, h = el.offsetHeight, r = 14, inset = 1.25;
    const rw = w - inset * 2, rh = h - inset * 2;
    const perim = 2 * (rw + rh) - (8 - 2 * Math.PI) * r;
    const svg = el.querySelector('.toast-trace');
    svg.setAttribute('width', w); svg.setAttribute('height', h);
    el.style.setProperty('--h', h + 'px');
    el.querySelectorAll('rect').forEach(rc => { rc.setAttribute('x', inset); rc.setAttribute('y', inset); rc.setAttribute('width', rw); rc.setAttribute('height', rh); rc.setAttribute('rx', r - inset); });
    const line = el.querySelector('.toast-line');
    line.style.strokeDasharray = perim; line.style.setProperty('--P', perim);

    let gone = false;
    const dismiss = () => {
        if (gone) return; gone = true;
        el.classList.add('leaving');
        el.addEventListener('animationend', ev => { if (ev.animationName === 'toastOut') el.remove(); });
        setTimeout(() => el.remove(), 600);
    };
    line.addEventListener('animationend', dismiss);   // line finished tracing -> swipe away
    el.addEventListener('click', dismiss);
    setTimeout(dismiss, dur + 1200);                  // safety net
}

const norm = (str) => {
    if (!str) return "";
    return str.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
};

// Theme Toggle
function applyThemeAppearance(isDark) {
    const html = document.documentElement;
    const moon = document.getElementById('theme-icon-moon');
    const sun = document.getElementById('theme-icon-sun');
    html.classList.toggle('dark', isDark);
    html.style.colorScheme = isDark ? 'dark' : 'light';
    if (moon) moon.classList.toggle('hidden', isDark);
    if (sun) sun.classList.toggle('hidden', !isDark);
    document.getElementById('theme-btn')?.setAttribute('aria-label', `Switch to ${isDark ? 'light' : 'dark'} appearance`);
    localStorage.setItem('theme', isDark ? 'dark' : 'light');
    if (typeof syncFaviconToTheme === 'function') syncFaviconToTheme();
}
function setThemeAppearance(isDark) { applyThemeAppearance(isDark); }
function toggleDarkMode() {
    const html = document.documentElement;
    const isDark = !html.classList.contains('dark');
    const apply = () => {
        html.classList.add('theme-switching');
        applyThemeAppearance(isDark);
    };
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reduced && document.startViewTransition) {
        const rect = document.getElementById('theme-btn')?.getBoundingClientRect();
        const x = rect ? rect.left + rect.width / 2 : innerWidth - 24;
        const y = rect ? rect.top + rect.height / 2 : 24;
        html.style.setProperty('--theme-x', `${x}px`);
        html.style.setProperty('--theme-y', `${y}px`);
        html.style.setProperty('--theme-radius', `${Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))}px`);
        const transition = document.startViewTransition(apply);
        const cleanup = () => {
            html.classList.remove('theme-switching');
            html.style.removeProperty('--theme-x'); html.style.removeProperty('--theme-y'); html.style.removeProperty('--theme-radius');
        };
        transition.finished.then(cleanup, cleanup);
    } else {
        apply();
        requestAnimationFrame(() => requestAnimationFrame(() => html.classList.remove('theme-switching')));
    }
}

// Open in about:blank cloaking function
function openInAboutBlank() {
    const win = window.open('about:blank', '_blank');
    if (win) {
        const iframe = win.document.createElement('iframe');
        iframe.src = window.location.href;
        iframe.style.width = '100vw';
        iframe.style.height = '100vh';
        iframe.style.border = 'none';
        iframe.style.margin = '0';
        iframe.style.padding = '0';
        
        win.document.body.style.margin = '0';
        win.document.body.style.overflow = 'hidden';
        win.document.title = window.__cloakTitle || "Home"; // Cloaks the tab title
        
        // Adds a generic favicon to complete the cloak
        const link = win.document.createElement('link');
        link.rel = 'icon';
        link.href = 'data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 16 16%22><rect width=%2216%22 height=%2216%22 rx=%224%22 fill=%22%2364748b%22/></svg>';
        win.document.head.appendChild(link);
        
        win.document.body.appendChild(iframe);
    } else {
        showToast("Popup blocked! Please allow popups to use this feature.", "error");
    }
}

if (localStorage.getItem('theme') !== 'light') {
    document.documentElement.classList.add('dark');
    document.documentElement.style.colorScheme = 'dark';
    document.getElementById('theme-icon-sun').classList.remove('hidden');
    document.getElementById('theme-btn')?.setAttribute('aria-label', 'Switch to light appearance');
} else {
    document.documentElement.style.colorScheme = 'light';
    document.getElementById('theme-icon-moon').classList.remove('hidden');
    document.getElementById('theme-btn')?.setAttribute('aria-label', 'Switch to dark appearance');
}
