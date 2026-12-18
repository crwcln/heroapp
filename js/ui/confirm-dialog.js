// ================= CUSTOM CONFIRM =================
let _cmResolve = null;
function customConfirm(opts) {
    const o = Object.assign({ title: 'Are you sure?', message: '', confirmText: 'Confirm', cancelText: 'Cancel', danger: false }, typeof opts === 'string' ? { message: opts } : opts);
    return new Promise(resolve => {
        if (_cmResolve) _cmResolve(false);
        _cmResolve = resolve;
        document.getElementById('cm-title').innerText = o.title;
        document.getElementById('cm-msg').innerText = o.message;
        document.getElementById('cm-cancel').innerText = o.cancelText;
        const ok = document.getElementById('cm-ok');
        ok.innerText = o.confirmText;
        ok.classList.toggle('danger', o.danger);
        document.getElementById('cm-icon').classList.toggle('danger', o.danger);
        document.getElementById('confirm-modal').classList.add('open');
        setTimeout(() => ok.focus(), 60);
    });
}
function _cmClose(v) {
    document.getElementById('confirm-modal').classList.remove('open');
    const r = _cmResolve; _cmResolve = null;
    if (r) r(v);
}
document.getElementById('confirm-modal').addEventListener('click', e => { if (e.target.id === 'confirm-modal') _cmClose(false); });
document.addEventListener('keydown', e => {
    if (document.getElementById('lightbox').classList.contains('open') && e.key === 'Escape') closeLightbox();
    if (!document.getElementById('confirm-modal').classList.contains('open')) return;
    if (e.key === 'Escape') _cmClose(false);
    else if (e.key === 'Enter') { e.preventDefault(); _cmClose(document.activeElement !== document.getElementById('cm-cancel')); }
});
function openLightbox(url) { document.getElementById('lightbox-img').src = url; document.getElementById('lightbox').classList.add('open'); }
function closeLightbox() { document.getElementById('lightbox').classList.remove('open'); }
