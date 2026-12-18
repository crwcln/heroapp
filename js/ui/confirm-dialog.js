// ================= CUSTOM CONFIRM =================
let _cmResolve = null;
let _cmFields = null;
function _cmOpen(o) {
    document.getElementById('cm-title').innerText = o.title;
    const msg = document.getElementById('cm-msg');
    msg.innerText = o.message; msg.hidden = !o.message;
    document.getElementById('cm-cancel').innerText = o.cancelText;
    const ok = document.getElementById('cm-ok');
    ok.innerText = o.confirmText;
    ok.classList.toggle('danger', o.danger);
    const icon = document.getElementById('cm-icon');
    icon.classList.toggle('danger', o.danger);
    icon.hidden = !!o.hideIcon;
    document.getElementById('confirm-modal').classList.add('open');
}
// In-app replacement for window.prompt(). Resolves to { fieldName: value } or null when cancelled.
function customPrompt(opts) {
    const o = Object.assign({ title: 'Enter a value', message: '', confirmText: 'OK', cancelText: 'Cancel', danger: false, hideIcon: true, fields: [] }, opts);
    return new Promise(resolve => {
        if (_cmResolve) _cmResolve(false);
        const box = document.getElementById('cm-fields');
        box.replaceChildren(...o.fields.map((f, i) => {
            const id = 'cm-field-' + i;
            const wrap = document.createElement('div'); wrap.className = 'cm-field';
            const label = document.createElement('label'); label.htmlFor = id; label.textContent = f.label;
            const input = document.createElement('input');
            input.id = id; input.name = f.name; input.type = f.type || 'text'; input.value = f.value || '';
            input.placeholder = f.placeholder || ''; input.autocomplete = 'off';
            if (f.required) input.required = true;
            wrap.append(label, input); return wrap;
        }));
        box.hidden = !o.fields.length;
        _cmFields = box;
        _cmResolve = value => {
            const result = value ? Object.fromEntries([...box.querySelectorAll('input')].map(input => [input.name, input.value.trim()])) : null;
            box.replaceChildren(); box.hidden = true; _cmFields = null;
            resolve(result);
        };
        _cmOpen(o);
        setTimeout(() => (box.querySelector('input') || document.getElementById('cm-ok')).focus(), 60);
    });
}
function customConfirm(opts) {
    const o = Object.assign({ title: 'Are you sure?', message: '', confirmText: 'Confirm', cancelText: 'Cancel', danger: false }, typeof opts === 'string' ? { message: opts } : opts);
    return new Promise(resolve => {
        if (_cmResolve) _cmResolve(false);
        _cmResolve = resolve;
        _cmOpen(o);
        setTimeout(() => document.getElementById('cm-ok').focus(), 60);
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
// Inserts a node at a saved caret range inside a contenteditable editor (replaces execCommand('insertHTML')).
function insertNodeAtRange(editor, range, node) {
    editor.focus();
    const selection = window.getSelection();
    let target = range && editor.contains(range.commonAncestorContainer) ? range : null;
    if (!target) { target = document.createRange(); target.selectNodeContents(editor); target.collapse(false); }
    target.deleteContents();
    target.insertNode(node);
    target.setStartAfter(node); target.collapse(true);
    selection.removeAllRanges(); selection.addRange(target);
    editor.dispatchEvent(new Event('input', { bubbles: true }));
}
function safeHttpUrl(raw) {
    try { const url = new URL(String(raw || '').trim()); return /^https?:$/.test(url.protocol) ? url.href : ''; } catch { return ''; }
}
function openLightbox(url) { document.getElementById('lightbox-img').src = url; document.getElementById('lightbox').classList.add('open'); }
function closeLightbox() { document.getElementById('lightbox').classList.remove('open'); }
