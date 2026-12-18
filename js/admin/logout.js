// ================= ADMIN LOG OUT =================
(function () {
    const slot = document.getElementById('admin-head-actions');
    if (!slot) return;
    const out = document.createElement('button');
    out.type = 'button'; out.className = 'cm-btn ghost sm'; out.innerHTML = '<i data-lucide="log-out" class="w-4 h-4"></i> Log out';
    out.onclick = async () => {
        sessionStorage.removeItem('mq_devUnlocked');
        sessionStorage.removeItem('mq_server_session');
        devUnlockedState = false;
        await lockAdmin('Logged out.');
        fetch('/api/logout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ target: 'dev' }) }).catch(() => {});
        applyDevScreen();
    };
    slot.append(out); lucide.createIcons();
})();
