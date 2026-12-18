// ================= INITIALIZE & UTILS =================
lucide.createIcons();

function showToast(message, type = 'info') {
    const cfg = { info: ['info', 'var(--hero-info)'], success: ['check-circle', 'var(--hero-success)'], error: ['alert-circle', 'var(--hero-danger)'] }[type] || ['info', 'var(--hero-info)'];
    const dur = type === 'error' ? 5000 : 3500;
    const container = document.getElementById('toast-container');
    while (container.children.length >= 4) container.firstElementChild.remove();

    const el = document.createElement('div');
    el.className = 'toast';
    el.setAttribute('role', type === 'error' ? 'alert' : 'status');
    el.style.setProperty('--tc', cfg[1]); el.style.setProperty('--td', dur + 'ms');
    el.innerHTML = `<svg class="toast-trace" aria-hidden="true"><rect class="toast-track"></rect><rect class="toast-line"></rect></svg>
                <div class="toast-body"><span class="toast-icon"><i data-lucide="${cfg[0]}"></i></span><span class="toast-msg"></span></div>`;
    el.querySelector('.toast-msg').textContent = message;
    container.appendChild(el);
    lucide.createIcons();

    // size the tracing line to the toast's outline (perimeter of a rounded rect)
    const w = el.offsetWidth, h = el.offsetHeight, r = 8, inset = 0.5;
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
// Hero is dark only; callers that still pass a preference are ignored.
function applyThemeAppearance() {
    const isDark = true;
    const html = document.documentElement;
    const moon = document.getElementById('theme-icon-moon');
    const sun = document.getElementById('theme-icon-sun');
    html.classList.toggle('dark', isDark);
    html.style.colorScheme = isDark ? 'dark' : 'light';
    if (moon) moon.classList.toggle('hidden', isDark);
    if (sun) sun.classList.toggle('hidden', !isDark);
    localStorage.setItem('theme', 'dark');
    if (typeof syncFaviconToTheme === 'function') syncFaviconToTheme();
}
function setThemeAppearance(isDark) { applyThemeAppearance(isDark); }
function toggleDarkMode() { applyThemeAppearance(); }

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

applyThemeAppearance();
