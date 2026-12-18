// ================= DEV MODE =================
let siteDev = false, siteDevMessage = '';
let siteLaunch = { at: '', label: '' };
let siteDisable = { enabled: false, message: '', start: '', end: '', repeat: 'once', days: [], timeOnly: false };
const DEFAULT_DEV_MESSAGE = 'Sorry for the inconvenience! Hero is currently under construction. Please check back soon.';
const DEFAULT_DISABLE_MESSAGE = 'Hero is taking a short break for scheduled maintenance. Please check back soon.';
const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const devUnlocked = () => window.__HERO_SESSION__ ? devUnlockedState : sessionStorage.getItem('mq_devUnlocked') === '1';
const siteModeRef = () => gs().doc('siteMode');

function loadSiteMode() {
    if (!db || !userId) return;
    siteModeRef().onSnapshot(doc => {
        const settings = doc.exists ? doc.data() : {};
        siteDev = settings.dev === true;
        siteDevMessage = typeof settings.devMessage === 'string' ? settings.devMessage.slice(0, 280) : '';
        siteLaunch = {
            at: typeof settings.launchAt === 'string' ? settings.launchAt : '',
            label: typeof settings.launchLabel === 'string' ? settings.launchLabel.slice(0, 120) : ''
        };
        const disable = settings.disable && typeof settings.disable === 'object' ? settings.disable : {};
        siteDisable = {
            enabled: disable.enabled === true,
            message: typeof disable.message === 'string' ? disable.message.slice(0, 280) : '',
            start: typeof disable.start === 'string' ? disable.start : '',
            end: typeof disable.end === 'string' ? disable.end : '',
            repeat: ['once', 'daily', 'weekly'].includes(disable.repeat) ? disable.repeat : 'once',
            days: Array.isArray(disable.days) ? disable.days.map(Number).filter(day => day >= 0 && day <= 6) : [],
            timeOnly: disable.timeOnly === true
        };
        applyDevScreen();
    }, err => { console.error('Site mode listener:', err); hideCover(); });
}
function applyDevScreen() {
    const show = siteDev && !devUnlocked();
    const screen = document.getElementById('dev-screen');
    if (screen) {
        screen.classList.toggle('hidden', !show);
        const message = document.getElementById('dev-message');
        if (message) message.innerText = siteDevMessage || DEFAULT_DEV_MESSAGE;
    }
    hideCover();
    renderDevCard();
    renderLaunchCard();
    applyDisableScreen();
    renderDisableCard();
    if (!show && !disableActive()) maybeShowChangelogPopup();
}
function renderDevCard() {
    const locked = document.getElementById('dev-card-locked'), openCard = document.getElementById('dev-card-open');
    if (!locked || !openCard) return;
    const open = devUnlocked();
    locked.classList.toggle('hidden', open);
    openCard.classList.toggle('hidden', !open);
    const status = document.getElementById('dev-status');
    if (status) status.innerText = siteDev
        ? 'Dev mode is ON. Visitors see the under-construction screen.'
        : 'Dev mode is OFF. The site is open to everyone.';
    const btn = document.getElementById('dev-toggle-btn');
    if (btn) {
        btn.innerText = siteDev ? 'Disable Dev Mode' : 'Enable Dev Mode';
        btn.className = 'w-full text-white font-bold py-3 rounded-lg transition shadow ' + (siteDev ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-amber-600 hover:bg-amber-700');
    }
    const messageInput = document.getElementById('dev-message-input');
    if (messageInput && document.activeElement !== messageInput) messageInput.value = siteDevMessage;
}
function effectiveLaunchAt() {
    const value = siteLaunch.at !== '' ? Date.parse(siteLaunch.at) : Date.parse(SITE.launchAt);
    return Number.isNaN(value) ? Date.parse(SITE.launchAt) : value;
}
function renderLaunchCard() {
    const locked = document.getElementById('launch-card-locked'), open = document.getElementById('launch-card-open');
    if (!locked || !open) return;
    const unlocked = devUnlocked();
    locked.classList.toggle('hidden', unlocked);
    open.classList.toggle('hidden', !unlocked);
    const status = document.getElementById('launch-status');
    if (status) {
        const date = new Date(effectiveLaunchAt());
        const when = Number.isNaN(date.getTime()) ? 'not set' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
        status.innerText = (siteLaunch.at ? 'Saved launch time: ' : 'Configured launch time: ') + when + '. Changes reach visitors within about 30 seconds.';
    }
    const at = document.getElementById('launch-at-input');
    if (at && document.activeElement !== at) at.value = toLocalInput(siteLaunch.at || SITE.launchAt);
    const label = document.getElementById('launch-label-input');
    if (label && document.activeElement !== label) label.value = siteLaunch.label;
}
async function writeLaunchTime(at, label, successMessage) {
    try {
        await siteModeRef().set({ launchAt: at, launchLabel: label }, { merge: true });
        showToast(successMessage, 'success');
    } catch (err) {
        console.error('Launch timer save failed:', err);
        showToast(`Could not save launch timer (${err.code || 'error'}).`, 'error');
    }
}
async function saveLaunchTime() {
    if (!db || !userId) return showToast('Cannot update the launch timer offline.', 'error');
    if (!devUnlocked()) return showToast('Unlock Dev Mode before changing the launch timer.', 'error');
    const value = document.getElementById('launch-at-input')?.value || '';
    const date = new Date(value);
    if (!value || Number.isNaN(date.getTime())) return showToast('Choose a valid launch date and time.', 'error');
    const label = (document.getElementById('launch-label-input')?.value || '').trim().slice(0, 120);
    await writeLaunchTime(date.toISOString(), label, 'Launch timer saved.');
}
async function launchNow() {
    if (!db || !userId) return showToast('Cannot update the launch timer offline.', 'error');
    if (!devUnlocked()) return showToast('Unlock Dev Mode before changing the launch timer.', 'error');
    if (!(await customConfirm({ title: 'Open the site now?', message: 'The launch gate will unlock for visitors within about 30 seconds.', confirmText: 'Open now', danger: true }))) return;
    await writeLaunchTime(new Date(Date.now() - 60000).toISOString(), 'Hero is live.', 'Site opened.');
}
async function devLogin(inputId) {
    const input = document.getElementById(inputId);
    if (!input.value) { showToast('Enter the password.', 'error'); return; }
    const ok = await checkPassword('dev', input.value);
    if (ok === true) {
        sessionStorage.setItem('mq_devUnlocked', '1');
        devUnlockedState = true;
        input.value = '';
        applyDevScreen();
    } else if (ok === false) { showToast('Incorrect password.', 'error'); badInput(input); }
    else showToast(authFailMsg('dev'), 'error');
}
const unlockDevScreen = () => devLogin('dev-password');
const unlockDevCard = () => devLogin('dev-card-password');
const unlockDevFromDisable = () => devLogin('disable-password');

function disableScheduleValid(cfg) {
    if (!cfg.start || !cfg.end) return false;
    const start = new Date(cfg.start), end = new Date(cfg.end);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return false;
    if (cfg.repeat === 'once') return end > start;
    const startMinutes = start.getHours() * 60 + start.getMinutes();
    const endMinutes = end.getHours() * 60 + end.getMinutes();
    if (startMinutes === endMinutes) return false;
    return cfg.repeat !== 'weekly' || (Array.isArray(cfg.days) && cfg.days.length > 0);
}
function disableActive(now = new Date()) {
    if (!siteDisable.enabled || !disableScheduleValid(siteDisable)) return false;
    const start = new Date(siteDisable.start), end = new Date(siteDisable.end);
    if (siteDisable.repeat === 'once') return now >= start && now <= end;
    const startMinutes = start.getHours() * 60 + start.getMinutes();
    const endMinutes = end.getHours() * 60 + end.getMinutes();
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    if (startMinutes < endMinutes) {
        const inWindow = nowMinutes >= startMinutes && nowMinutes < endMinutes;
        return siteDisable.repeat === 'daily' ? inWindow : inWindow && siteDisable.days.includes(now.getDay());
    }
    const overnight = nowMinutes >= startMinutes || nowMinutes < endMinutes;
    if (siteDisable.repeat === 'daily') return overnight;
    const nowDay = now.getDay();
    return siteDisable.days.some(day =>
        (nowDay === day && nowMinutes >= startMinutes) ||
        (nowDay === (day + 1) % 7 && nowMinutes < endMinutes));
}
function toLocalInput(value) {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    const pad = number => String(number).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
function toTimeInput(value) {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    const pad = number => String(number).padStart(2, '0');
    return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
function withTimeAnchor(value) {
    if (!/^\d{2}:\d{2}$/.test(value || '')) return '';
    const date = siteDisable.start ? new Date(siteDisable.start) : new Date();
    const base = Number.isNaN(date.getTime()) ? new Date() : date;
    const pad = number => String(number).padStart(2, '0');
    return `${base.getFullYear()}-${pad(base.getMonth() + 1)}-${pad(base.getDate())}T${value}`;
}
function formatDisableSchedule() {
    if (!disableScheduleValid(siteDisable)) return 'No downtime window is saved yet.';
    const start = new Date(siteDisable.start), end = new Date(siteDisable.end);
    const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
    if (siteDisable.repeat === 'once') {
        const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
        return `${dateFormat.format(start)} – ${dateFormat.format(end)}`;
    }
    const when = siteDisable.repeat === 'daily' ? 'Every day' : 'Every ' + [...siteDisable.days].sort((a, b) => a - b).map(day => DAY_LABELS[day]).join(', ');
    return `${when}, ${timeFormat.format(start)} – ${timeFormat.format(end)}`;
}
function applyDisableScreen() {
    const screen = document.getElementById('disable-screen');
    if (!screen) return;
    const show = disableActive() && !devUnlocked();
    screen.classList.toggle('hidden', !show);
    const message = document.getElementById('disable-message');
    if (message) message.innerText = siteDisable.message || DEFAULT_DISABLE_MESSAGE;
    const schedule = document.getElementById('disable-schedule');
    if (schedule) schedule.innerText = formatDisableSchedule();
}
function renderDisableCard() {
    const locked = document.getElementById('disable-card-locked'), open = document.getElementById('disable-card-open');
    if (!locked || !open) return;
    const unlocked = devUnlocked();
    locked.classList.toggle('hidden', unlocked);
    open.classList.toggle('hidden', !unlocked);
    const status = document.getElementById('disable-status');
    if (status) status.innerText = siteDisable.enabled
        ? (disableActive() ? 'Downtime is ON and active now. Visitors see the unavailable screen.' : 'Downtime is ON. Visitors will see the screen during the saved window.')
        : 'Downtime is OFF. The site stays open outside other modes.';
    const btn = document.getElementById('disable-toggle-btn');
    if (btn) {
        btn.innerText = siteDisable.enabled ? 'Disable scheduled downtime' : 'Enable scheduled downtime';
        btn.className = 'w-full text-white font-bold py-3 rounded-lg transition shadow ' + (siteDisable.enabled ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700');
    }
    const timeOnlyBox = document.getElementById('disable-time-only');
    if (timeOnlyBox && document.activeElement !== timeOnlyBox) timeOnlyBox.checked = siteDisable.timeOnly;
    const timeOnly = !!(timeOnlyBox && timeOnlyBox.checked);
    const desiredType = timeOnly ? 'time' : 'datetime-local';
    const syncInput = (input, stored) => {
        if (!input) return;
        if (input.type !== desiredType) {
            const previous = input.value;
            input.type = desiredType;
            input.value = timeOnly ? (toTimeInput(previous || stored) || toTimeInput(stored)) : (withTimeAnchor(previous) || toLocalInput(stored));
        }
        if (document.activeElement === input) return;
        const nextValue = timeOnly ? toTimeInput(stored) : toLocalInput(stored);
        if (nextValue) input.value = nextValue;
    };
    syncInput(document.getElementById('disable-start'), siteDisable.start);
    syncInput(document.getElementById('disable-end'), siteDisable.end);
    const daysWrap = document.getElementById('disable-days-wrap');
    if (daysWrap) daysWrap.classList.toggle('hidden', timeOnly || siteDisable.repeat !== 'weekly');
    const repeat = document.getElementById('disable-repeat');
    if (repeat) {
        repeat.disabled = timeOnly;
        if (document.activeElement !== repeat) repeat.value = timeOnly ? 'daily' : siteDisable.repeat;
    }
    const message = document.getElementById('disable-message-input');
    if (message && document.activeElement !== message) message.value = siteDisable.message;
    document.querySelectorAll('input[name="disable-day"]').forEach(input => { input.checked = siteDisable.days.includes(Number(input.value)); });
}
async function saveDisableSchedule() {
    if (!db || !userId) return showToast('Cannot update the downtime schedule offline.', 'error');
    if (!devUnlocked()) return showToast('Unlock Dev Mode before changing this schedule.', 'error');
    const timeOnly = document.getElementById('disable-time-only')?.checked === true;
    const repeat = timeOnly ? 'daily' : (document.getElementById('disable-repeat')?.value || 'once');
    const start = document.getElementById('disable-start')?.value || '';
    const end = document.getElementById('disable-end')?.value || '';
    const days = timeOnly ? [] : [...document.querySelectorAll('input[name="disable-day"]:checked')].map(input => Number(input.value)).sort((a, b) => a - b);
    const startDate = new Date(timeOnly ? withTimeAnchor(start) : start);
    const endDate = new Date(timeOnly ? withTimeAnchor(end) : end);
    if (!start || !end || Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
        return showToast('Choose a valid start and end time.', 'error');
    }
    const next = {
        ...siteDisable,
        message: (document.getElementById('disable-message-input')?.value || '').trim().slice(0, 280),
        start: startDate.toISOString(),
        end: endDate.toISOString(),
        repeat,
        days,
        timeOnly
    };
    if (!disableScheduleValid(next)) return showToast('Choose a valid window and at least one weekday for weekly downtime.', 'error');
    try {
        await siteModeRef().set({ disable: next }, { merge: true });
        showToast('Downtime schedule saved.', 'success');
    } catch (err) {
        console.error('Downtime schedule save failed:', err);
        showToast(`Could not save schedule (${err.code || 'error'}).`, 'error');
    }
}
async function toggleSiteDisable() {
    if (!db || !userId) return showToast('Cannot change mode offline.', 'error');
    if (!devUnlocked()) return showToast('Unlock Dev Mode before changing this mode.', 'error');
    const next = !siteDisable.enabled;
    if (next && !disableScheduleValid(siteDisable)) return showToast('Save a valid downtime schedule before turning it on.', 'error');
    if (!(await customConfirm(next
        ? { title: 'Turn on scheduled downtime?', message: 'Visitors will see the unavailable screen during the saved window.', confirmText: 'Enable downtime', danger: true }
        : { title: 'Turn off scheduled downtime?', message: 'The unavailable screen will stop appearing on its schedule.', confirmText: 'Disable downtime' }))) return;
    siteModeRef().set({ disable: { ...siteDisable, enabled: next } }, { merge: true })
        .then(() => showToast(next ? 'Scheduled downtime enabled.' : 'Scheduled downtime disabled.', 'success'))
        .catch(err => { console.error(err); showToast(`Failed to update (${err.code || 'error'}).`, 'error'); });
}

async function saveDevMessage() {
    if (!db || !userId) return showToast('Cannot update the construction message offline.', 'error');
    if (!devUnlocked()) return showToast('Unlock Dev Mode before changing this message.', 'error');
    const input = document.getElementById('dev-message-input');
    const message = input.value.trim();
    if (message.length > 280) return showToast('Keep the message to 280 characters or fewer.', 'error');
    try {
        await siteModeRef().set({ devMessage: message }, { merge: true });
        showToast(message ? 'Construction message saved.' : 'Default construction message restored.', 'success');
    } catch (err) {
        console.error('Construction message save failed:', err);
        showToast(`Could not save message (${err.code || 'error'}).`, 'error');
    }
}

async function toggleDevMode() {
    if (!db || !userId) return showToast('Cannot change mode offline.', 'error');
    const next = !siteDev;
    if (!(await customConfirm(next ? { title: 'Turn on dev mode?', message: 'All visitors will see the under-construction screen until you turn it off.', confirmText: 'Enable dev mode', danger: true } : { title: 'Turn off dev mode?', message: 'The site will reopen to everyone.', confirmText: 'Disable dev mode' }))) return;
    siteModeRef().set({ dev: next })
        .then(() => showToast(next ? 'Dev mode enabled.' : 'Dev mode disabled.', 'success'))
        .catch(err => { console.error(err); showToast(`Failed to update (${err.code || 'error'}).`, 'error'); });
}
