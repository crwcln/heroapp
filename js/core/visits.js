// ================= VISITS =================
        const statsRef = () => gs().doc('stats');
        function loadVisits() {
            if (!db || !userId) return;
            statsRef().onSnapshot(doc => {
                const n = doc.exists ? (doc.data().visits || 0) : 0;
                animateNumber(document.getElementById('visit-count'), n, 1200);
                const adminCount = document.getElementById('visit-admin-count'); if (adminCount) adminCount.textContent = n.toLocaleString();
            }, err => console.error('Visits listener:', err));
        }
async function resetVisitCounter() {
            if (!db || !userId) return showToast('Cannot reset while offline.', 'error');
            if (!(await customConfirm({ title: 'Reset the visit counter?', message: 'This sets the public counter back to 0. It cannot be undone.', confirmText: 'Reset to 0', danger: true }))) return;
            try { await statsRef().set({ visits: 0 }, { merge: true }); showToast('Visit counter reset.', 'success'); }
            catch (e) { showToast(`Could not reset (${e.code || 'error'}).`, 'error'); }
        }
        function countVisit() {
            if (!db || !userId || sessionStorage.getItem('mq_counted')) return;
            statsRef().set({ visits: firebase.firestore.FieldValue.increment(1) }, { merge: true })
                .then(() => { if (window.showToast && location.search.includes('debug')) showToast('Visit counted.', 'info'); })
                .catch(err => { console.error('Visit count failed:', err.code || err.message); sessionStorage.removeItem('mq_counted'); });
        }
        // hide the counter over the quiz map
        const _origSwitchView = switchView;
        const mobileMoreDialog = document.getElementById('mobile-more-sheet');
        const mobileMoreButton = document.getElementById('mobile-more-button');
        const mobileMoreViews = new Set([...document.querySelectorAll('#mobile-more-sheet [data-mobile-view]')].map(button => button.dataset.mobileView));
        function currentMobileViewId() {
            const routed = document.body.dataset.view;
            if (routed && document.getElementById(routed)?.classList.contains('view-section')) return routed;
            return [...document.querySelectorAll('.view-section:not(.hidden):not(.view-transition-out)')].at(-1)?.id || '';
        }
        function moveMobileTabIndicator(id) {
            const bar = document.getElementById('mobile-tabbar'), indicator = document.getElementById('mobile-tab-indicator');
            if (!bar || !indicator) return;
            const moreTab = bar.querySelector('button[data-tab="mobile-more"]');
            const tab = [...bar.querySelectorAll('button[data-tab]')].find(button => button.dataset.tab === id)
                || (id === 'mobile-more' || mobileMoreViews.has(id) ? moreTab : null);
            bar.querySelectorAll('button[data-tab]').forEach(button => button.classList.toggle('active', button === tab));
            if (!tab) { indicator.classList.remove('ready'); return; }
            const br = bar.getBoundingClientRect(), tr = tab.getBoundingClientRect();
            indicator.style.width = `${tr.width}px`;
            indicator.style.transform = `translate3d(${tr.left - br.left - bar.clientLeft}px,0,0)`;
            indicator.classList.add('ready');
        }
        window.openMobileMore = function () {
            if (!mobileMoreDialog) return;
            if (!mobileMoreDialog.open) mobileMoreDialog.showModal();
            mobileMoreButton?.setAttribute('aria-expanded', 'true');
            moveMobileTabIndicator('mobile-more');
        };
        window.closeMobileMore = function () {
            if (mobileMoreDialog?.open) mobileMoreDialog.close();
            mobileMoreButton?.setAttribute('aria-expanded', 'false');
        };
        mobileMoreDialog?.addEventListener('close', () => {
            mobileMoreButton?.setAttribute('aria-expanded', 'false');
            const currentId = currentMobileViewId();
            if (currentId) moveMobileTabIndicator(currentId);
        });
        mobileMoreDialog?.addEventListener('click', event => {
            if (event.target === mobileMoreDialog) window.closeMobileMore();
        });
        mobileMoreDialog?.querySelectorAll('[data-mobile-view]').forEach(button => button.addEventListener('click', () => {
            switchView(button.dataset.mobileView);
            window.closeMobileMore();
        }));
        mobileMoreDialog?.querySelector('[data-mobile-action="open-blank"]')?.addEventListener('click', () => {
            openInAboutBlank();
            window.closeMobileMore();
        });
        window.addEventListener('resize', () => {
            const currentId = currentMobileViewId();
            if (currentId) moveMobileTabIndicator(currentId);
        });
        switchView = function (id) {
            _origSwitchView(id);
            document.getElementById('visit-counter').classList.toggle('hidden', id === 'quiz-view');
            document.body.classList.toggle('in-quiz', id === 'quiz-view');
            if (id === 'feedback-view') fbPrevView = fbCurView;
            fbCurView = id;
            document.querySelectorAll('#nav-actions button[onclick^="switchView"]').forEach(b => b.classList.toggle('nav-active', b.getAttribute('onclick').includes("'" + id + "'")));
            moveMobileTabIndicator(id);
        };
        moveMobileTabIndicator(currentMobileViewId());
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => moveMobileTabIndicator(currentMobileViewId()));
        if ('ResizeObserver' in window) {
            const tabBar = document.getElementById('mobile-tabbar');
            if (tabBar) {
                const tabResizeObserver = new ResizeObserver(() => moveMobileTabIndicator(currentMobileViewId()));
                tabResizeObserver.observe(tabBar);
                tabBar.querySelectorAll('button[data-tab]').forEach(button => tabResizeObserver.observe(button));
            }
        }
