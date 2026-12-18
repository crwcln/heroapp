// ================= REDEPLOY =================
let deployBusy = false, deployCooldownTimer = null;
function renderDeployLast() {
    const el = document.getElementById('deploy-last');
    if (!el) return;
    const t = Number(localStorage.getItem('mq_lastDeploy'));
    el.innerText = t ? new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'Never';
}
function setDefaultDeployMessage() {
    const input = document.getElementById('deploy-message');
    if (input && !input.value.trim() && typeof SITE !== 'undefined' && SITE.version) input.value = `v${SITE.version}`;
}
function setDeployBtn(busy, label) {
    const btn = document.getElementById('deploy-btn'), spin = document.getElementById('deploy-spin'), icon = document.getElementById('deploy-icon'), text = document.getElementById('deploy-btn-label');
    if (!btn || !spin || !icon || !text) return;
    btn.disabled = busy;
    spin.classList.toggle('hidden', busy !== 'spin');
    icon.classList.toggle('hidden', busy === 'spin');
    text.innerText = label;
}
function setDeployStatus(message, error = false) {
    const status = document.getElementById('deploy-status');
    if (!status) return;
    status.textContent = message;
    status.classList.toggle('text-rose-600', error);
    status.classList.toggle('text-emerald-600', !error);
}
function startDeployCooldown(sec) {
    let left = sec;
    clearInterval(deployCooldownTimer);
    setDeployBtn(true, `Redeploy again in ${left}s`);
    deployCooldownTimer = setInterval(() => {
        left--;
        if (left <= 0) { clearInterval(deployCooldownTimer); setDeployBtn(false, 'Redeploy Site'); }
        else setDeployBtn(true, `Redeploy again in ${left}s`);
    }, 1000);
}
const rbEsc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let rebuildBordersBusy = false;
function rebuildReviewLabel(item) {
    const requested = item.requestedYear ?? item.year;
    if (item.status === 'missing-historical-year') return 'Add a historical year';
    if (item.status === 'historical-year-review') return `Uses ${item.selectedYear}; check against requested year ${requested}`;
    if (item.status === 'point-fallback-review') return `Using the surrounding ${item.suggestedBoundary || 'region'} outline; check for a closer match`;
    if (item.status === 'historical-name-not-found') return 'No historical boundary matched; check the name, aliases, and year';
    if (item.status === 'manual-feature-not-found') return `Manual outline not found in ${item.file || 'the configured file'}`;
    if (item.status === 'not-matched') return 'No boundary matched; check the name or add a manual outline';
    return String(item.status || 'Needs review').replace(/-/g, ' ');
}
function setRebuildBordersStatus(message, tone) {
    const box = document.getElementById('rebuild-borders-status'); if (!box) return;
    box.classList.remove('hidden', 'border-rose-300', 'text-rose-600', 'border-emerald-300', 'text-emerald-700', 'border-slate-200', 'text-slate-600', 'dark:border-rose-800', 'dark:text-rose-400', 'dark:border-emerald-800', 'dark:text-emerald-400', 'dark:border-slate-700', 'dark:text-slate-400');
    const tones = { error: 'border-rose-300 text-rose-600 dark:border-rose-800 dark:text-rose-400', success: 'border-emerald-300 text-emerald-700 dark:border-emerald-800 dark:text-emerald-400', info: 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-400' };
    box.className = 'mt-3 text-xs rounded-lg p-3 border ' + (tones[tone] || tones.info);
    box.innerHTML = message;
}
async function rebuildBordersNow() {
    if (rebuildBordersBusy) return;
    if (!adminToken) { setRebuildBordersStatus('Steward session is missing or expired. Sign in again.', 'error'); return; }
    if (!(await customConfirm({ title: 'Rebuild map borders?', message: 'The server will read your live 1 Year, 2 Year, and Fallback locations, match them to map data, commit the result, and ask EdgeOne to deploy. This can take a little while.', confirmText: 'Rebuild now' }))) return;
    rebuildBordersBusy = true;
    const btn = document.getElementById('rebuild-borders-btn'), label = document.getElementById('rebuild-borders-label');
    if (btn) btn.disabled = true;
    if (label) label.textContent = 'Rebuilding…';
    setRebuildBordersStatus('Fetching map data and matching your 1 Year, 2 Year, and Fallback locations. The server will commit and trigger a deployment when it finishes.', 'info');
    try {
        const r = await fetch('/api/build-boundaries', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token: adminToken, appId: SITE.id })
        });
        const edgeLogId = r.headers.get('EO-LOG-UUID') || r.headers.get('x-eo-log-uuid') || '';
        const responseText = await r.text();
        let d;
        try { d = JSON.parse(responseText); }
        catch {
            const responseDetail = responseText.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 260);
            d = responseDetail ? { detail: responseDetail } : {};
        }
        if (r.status === 401) { lockAdmin(); throw new Error('Steward session expired. Sign in again.'); }
        if (!r.ok) {
            if (d.commitCreated) {
                const commit = rbEsc((d.commitSha || '').slice(0, 7));
                const hookMessage = d.error === 'hook_failed'
                    ? `EdgeOne rejected the deployment request (HTTP ${d.status || 'unknown'}).`
                    : `The deployment service could not be reached. ${d.detail || ''}`;
                throw new Error(`Boundary files were committed (${commit}), but ${hookMessage} Check DEPLOY_WEBHOOK_URL or start a deployment from EdgeOne.`);
            }
            const msg = {
                not_configured: `Missing EdgeOne environment variable${d.missing?.length === 1 ? '' : 's'}: ${(d.missing || []).join(', ')}.`,
                no_locations: d.detail || 'The shared tours and fallback list are empty or missing. Check the Quiz and Fallback tabs.',
                missing_app_id: 'Could not determine this site’s id.',
                invalid_boundary_overrides: d.detail || 'The boundary overrides file is not a valid list.',
                invalid_manual_boundary_path: d.detail || 'A manual boundary must be inside content/manual/.',
                invalid_manual_boundary: d.detail || 'A manual boundary file is not valid GeoJSON.',
                google_auth_failed: `Google rejected the service-account token request (HTTP ${d.status || 'unknown'}): ${d.detail || 'Check FIREBASE_CLIENT_EMAIL and FIREBASE_PRIVATE_KEY_1..N in EdgeOne.'}`,
                invalid_firebase_project: d.detail || 'The Firebase project id is missing or invalid. Set FIREBASE_PROJECT_ID in EdgeOne settings.',
                firebase_project_mismatch: `EdgeOne FIREBASE_PROJECT_ID (${d.configuredProject}) does not match the project in FIREBASE_CLIENT_EMAIL (${d.serviceAccountProject}). Set it to ${d.serviceAccountProject}, or remove the override.`,
                invalid_github_config: 'Check GITHUB_REPOSITORY and DEPLOY_BRANCH in EdgeOne settings.',
                firestore_api_disabled: d.detail || 'Enable the Firestore API (firestore.googleapis.com) for the Firebase project.',
                firestore_scope_denied: d.detail || 'Deploy the latest boundary function; this error indicates the deployed function is using an unsupported Google OAuth scope.',
                firestore_permission_denied: d.detail || 'Firestore denied the service-account read. Confirm Cloud Datastore Viewer is granted to FIREBASE_CLIENT_EMAIL on this exact project.',
                firestore_auth_failed: d.detail || 'Firestore rejected the access token. Check the service-account key and redeploy the function.',
                firestore_unavailable: d.detail || `Firestore is temporarily unavailable (HTTP ${d.status || 'unknown'}). Try again shortly.`,
                firestore_path_not_found: d.detail || 'Firestore could not find the quiz document. Check the app id and saved quiz documents.',
                firestore_read_failed: `${d.detail || 'Firestore read failed.'} (HTTP ${d.status || 'unknown'})`,
                github_read_failed: d.status === 401 || d.status === 403
                    ? `GitHub denied reading the repository (HTTP ${d.status}). Check GITHUB_TOKEN access and Contents: Read permission for the configured repository. ${d.detail || ''}`
                    : `Could not read the boundary files from GitHub (HTTP ${d.status || 'unknown'}). Check GITHUB_REPOSITORY, DEPLOY_BRANCH, and the repository path. ${d.detail || ''}`,
                github_failed: !d.status
                    ? `Could not connect to GitHub while committing the boundary files. ${d.detail || 'Check the Cloud Function request log.'}`
                    : d.status === 401 || d.status === 403
                        ? `GitHub denied ${d.operation || 'the write'} (HTTP ${d.status}). Confirm the token has Contents: Read and write access and that the branch allows updates.${d.detail ? ` GitHub says: ${d.detail}` : ''}`
                        : d.status === 404
                            ? `GitHub returned 404 while trying to ${d.operation || 'commit the boundary files'} in ${d.repository || 'the configured repository'} on branch ${d.branch || 'main'}. Confirm the Cloud Function has the intended repository, branch, and token.${d.detail ? ` GitHub says: ${d.detail}` : ''}`
                            : d.status === 409 || d.status === 422
                                ? `GitHub could not ${d.operation || 'advance the branch'} (HTTP ${d.status}). The branch may be protected or may have changed during the rebuild.${d.detail ? ` GitHub says: ${d.detail}` : ''}`
                                : `GitHub could not ${d.operation || 'commit the boundary files'} (HTTP ${d.status || r.status}).${d.detail ? ` GitHub says: ${d.detail}` : ''}`,
                map_data_fetch_failed: `Could not download a required Natural Earth or historical map file. Check the server network access and retry. ${d.detail || ''}`,
                map_data_invalid: `A downloaded Natural Earth or historical map file was invalid. ${d.detail || ''}`,
                build_failed: `Could not build the boundaries: ${d.detail || 'unknown error'}`,
            }[d.error] || (r.status === 404
                ? 'The boundary builder route was not found. Confirm cloud-functions/api/build-boundaries.js is included in the EdgeOne deployment and that the project has finished deploying.'
                : r.status === 545
                    ? `EdgeOne's boundary function crashed while running${edgeLogId ? ` (request ID ${edgeLogId})` : ''}. This is a server runtime exception, not a Firestore permission response. Check the EdgeOne function execution logs for the stack trace${d.detail ? `; response: ${d.detail}` : ''}.`
                : r.status === 504
                    ? 'The boundary build timed out. Check EdgeOne and GitHub for a commit before retrying; the server time limit may need the work split into smaller steps.'
                    : `Rebuild failed (HTTP ${r.status})${d.detail ? `: ${d.detail}` : '.'}`);
            throw new Error(msg);
        }
        const missing = Math.max(0, d.total - d.matched);
        const review = Array.isArray(d.unmatched) ? d.unmatched : [];
        const lines = [`<strong>${d.matched} of ${d.total}</strong> locations have a matched boundary. <strong>${review.length}</strong> need review; <strong>${missing}</strong> still have no match.`];
        if (review.length) {
            lines.push(`<details open class="mt-2"><summary class="font-bold cursor-pointer">Review these ${review.length} locations</summary>`);
            lines.push('<ul class="mt-1 space-y-1 list-disc list-inside max-h-52 overflow-y-auto break-words">' + review.map((item) => `<li>${rbEsc(item.name || 'Unnamed location')} — ${rbEsc(rebuildReviewLabel(item))}</li>`).join('') + '</ul></details>');
        } else lines.push('<div class="mt-2">Every location matched and none need review.</div>');
        lines.push(`<div class="mt-2">Commit ${rbEsc((d.commitSha || '').slice(0, 7))} created. EdgeOne accepted the deployment request; the new map will appear after its build finishes.</div>`);
        setRebuildBordersStatus(lines.join(''), review.length ? 'info' : 'success');
        showToast('Borders committed; EdgeOne accepted the deployment request.', 'success');
    } catch (err) {
        console.error('Rebuild borders failed:', err);
        const message = err instanceof TypeError
            ? 'Could not reach the boundary builder. Check EdgeOne and GitHub for a commit before retrying; the server may have finished after the connection closed.'
            : err.message || 'Something went wrong.';
        setRebuildBordersStatus(rbEsc(message), 'error');
        showToast(message, 'error');
    } finally {
        rebuildBordersBusy = false;
        if (btn) btn.disabled = false;
        if (label) label.textContent = 'Rebuild borders now';
    }
}
async function triggerRedeploy() {
    if (deployBusy) return;
    if (!adminToken) {
        const error = new Error('Admin session is missing or expired. Sign in to the Steward panel again.');
        console.error('Redeploy failed:', error); setDeployStatus(error.message, true); showToast(error.message, 'error'); return;
    }
    const message = document.getElementById('deploy-message')?.value.trim() || '';
    if (!message || message.length > 120 || /[\r\n]/.test(message)) {
        const error = new Error('Enter a commit message (up to 120 characters).');
        setDeployStatus(error.message, true); showToast(error.message, 'error'); return;
    }
    if (!(await customConfirm({ title: 'Create commit and redeploy?', message: `A new commit will be created on the deployment branch. Commit message: ${message}`, confirmText: 'Create and redeploy' }))) return;
    deployBusy = true;
    setDeployBtn('spin', 'Creating commit...');
    setDeployStatus('Creating the GitHub commit and requesting an EdgeOne build...');
    let cooldown = false;
    try {
        const r = await fetch('/api/deploy', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token: adminToken, message })
        });
        const d = await r.json().catch(() => ({}));
        if (r.status === 401) {
            lockAdmin();
            throw new Error('Admin session expired. Please sign in again.');
        }
        if (!r.ok) {
            let messageText;
            if (d.commitCreated) {
                localStorage.setItem('mq_lastDeploy', String(Date.now())); renderDeployLast();
                messageText = `Commit ${d.commitSha?.slice(0, 7) || 'created'}, but EdgeOne did not accept the build request. Check DEPLOY_WEBHOOK_URL.`;
            } else {
                messageText = {
                    not_configured: `Missing EdgeOne environment variable${d.missing?.length === 1 ? '' : 's'}: ${(d.missing || ['ADMIN_PASSWORD', 'DEPLOY_WEBHOOK_URL', 'GITHUB_TOKEN']).join(', ')}.`,
                    invalid_deploy_config: 'Check GITHUB_REPOSITORY and DEPLOY_BRANCH in EdgeOne environment variables.',
                    invalid_message: 'Enter a commit message up to 120 characters.',
                    github_failed: d.status === 403 ? 'GitHub denied the commit. Check that GITHUB_TOKEN can write repository contents and that the branch allows updates.' : `Could not create the GitHub commit (HTTP ${d.status || r.status}). Check GITHUB_TOKEN, GITHUB_REPOSITORY, and DEPLOY_BRANCH.`,
                    hook_failed: `The commit was created, but EdgeOne rejected the build trigger (HTTP ${d.status}). Check DEPLOY_WEBHOOK_URL.`,
                    hook_unreachable: 'The commit was created, but the EdgeOne build trigger could not be reached.'
                }[d.error] || (r.status === 404 ? 'Add edge-functions/api/deploy.js and redeploy.' : `Redeploy request failed (HTTP ${r.status}).`);
            }
            throw new Error(messageText);
        }
        localStorage.setItem('mq_lastDeploy', String(Date.now()));
        renderDeployLast();
        const commitLabel = d.commitSha?.slice(0, 7) || 'new commit';
        setDeployStatus(`Commit ${commitLabel} created. EdgeOne accepted the build request; check Build & Deploy for the final build result.`);
        showToast(`Commit created (${commitLabel}); build request accepted.`, 'success');
        cooldown = true;
    } catch (err) {
        const error = err instanceof TypeError
            ? new Error('Could not reach /api/deploy. Check the site connection and confirm the EdgeOne function is deployed.')
            : err instanceof Error ? err : new Error('Redeploy failed. Check the EdgeOne deployment settings.');
        console.error('Redeploy failed:', error);
        setDeployStatus(error.message, true);
        showToast(error.message, 'error');
    } finally {
        deployBusy = false;
        if (cooldown) startDeployCooldown(30); else setDeployBtn(false, 'Redeploy Site');
    }
}

clReset();
renderChangelog();
renderDevCard();
setDefaultDeployMessage();
renderDeployLast();
