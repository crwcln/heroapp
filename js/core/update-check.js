(() => {
    const buildId = document.querySelector('meta[name="hero-build-id"]')?.content;
    const notice = document.getElementById('update-notice');
    if (!buildId || !notice) return;

    let updateFound = false;
    let checking = false, lastCheck = 0;

    function reloadPage() {
        location.reload();
    }

    const inRound = () => { const v = document.querySelector('.view-section:not(.hidden)'); return !!v && ['quiz-view', 'rapid-cram-view', 'summary-view'].includes(v.id); };
    function showUpdate() {
        updateFound = true;
        // Never interrupt a round: wait until the student leaves it.
        if (inRound()) return;
        notice.classList.add('show');
    }
    if (typeof onViewChange === 'function') onViewChange(() => { if (updateFound && !notice.classList.contains('show') && !inRound()) notice.classList.add('show'); });

    notice.querySelector('[data-update-reload]')?.addEventListener('click', reloadPage);
    notice.querySelector('[data-update-later]')?.addEventListener('click', () => {
        notice.classList.remove('show');
    });

    async function checkForUpdate() {
        if (updateFound || checking || document.visibilityState === 'hidden' || Date.now() - lastCheck < 60000) return;
        lastCheck = Date.now();
        const session = window.__HERO_SESSION__;
        if ((session && session.adminToken) || sessionStorage.getItem('mq_adminUnlocking') === '1') return;
        checking = true;

        try {
            const response = await fetch('/build.json', { cache: 'no-store', credentials: 'same-origin' });
            if (!response.ok) throw new Error(`Update check returned HTTP ${response.status}.`);
            const latest = (await response.json()).build;
            if (!latest) throw new Error('build.json has no build identifier.');
            if (latest.trim() !== buildId.trim()) showUpdate();
        } catch (error) {
            console.warn('Could not check for a site update:', error);
        } finally {
            checking = false;
        }
    }

    setTimeout(checkForUpdate, 20000);
    setInterval(checkForUpdate, 5 * 60 * 1000);
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') checkForUpdate();
    });
})();
