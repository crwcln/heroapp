        (function () {
            if (!document.getElementById('rapid-cram-view') || typeof startQuiz !== 'function') return;
            const RC_LIMIT = 45 * 60;
            const RC_KEY_SETTINGS = 'hero_rc_settings';
            const RC_KEY_NOTES = 'hero_rc_notes';
            const rcDefaults = { tour: 'default', count: 18, chunkSize: 6, weak: false, unseen: false, geo: true };
            const rcState = {
                ...rcDefaults,
                active: false,
                summary: null,
                phase: 'setup',
                pool: [],
                chunks: [],
                chunkIndex: 0,
                hits: {},
                attempts: {},
                misses: {},
                mastered: {},
                notes: {},
                due: [],
                final: false,
                startedAt: 0,
                deadline: 0,
                paused: false,
                pausedRemaining: RC_LIMIT * 1000,
                clockHidden: false,
                timer: null
            };
            const rcDrill = { active: false, pending: false, queue: [], index: 0, done: 0, need: 2, label: '', tour: 'default' };
            const rcName = loc => String(loc && (loc.name || loc.title) || 'Unnamed place');
            const rcKey = loc => rcName(loc).trim().toLocaleLowerCase();

            function rcReadJson(key, fallback) {
                try {
                    const value = JSON.parse(localStorage.getItem(key) || 'null');
                    return value && typeof value === 'object' && !Array.isArray(value) ? value : fallback;
                } catch (_) { return fallback; }
            }

            function rcWriteJson(key, value) {
                try { localStorage.setItem(key, JSON.stringify(value || {})); } catch (_) {}
            }

            function rcLoadSettings() {
                const saved = rcReadJson(RC_KEY_SETTINGS, {});
                rcState.tour = ['default', 'twoyear', 'custom'].includes(saved.tour) ? saved.tour : rcDefaults.tour;
                rcState.count = [15, 18, 20].includes(Number(saved.count)) ? Number(saved.count) : rcDefaults.count;
                rcState.chunkSize = [5, 6].includes(Number(saved.chunkSize)) ? Number(saved.chunkSize) : rcDefaults.chunkSize;
                rcState.weak = !!saved.weak;
                rcState.unseen = !!saved.unseen;
                rcState.geo = saved.geo !== false;
            }

            function rcSaveSettings() {
                rcWriteJson(RC_KEY_SETTINGS, {
                    tour: rcState.tour,
                    count: rcState.count,
                    chunkSize: rcState.chunkSize,
                    weak: rcState.weak,
                    unseen: rcState.unseen,
                    geo: rcState.geo
                });
            }

            function rcSetText(id, value) {
                const el = document.getElementById(id);
                if (el) el.textContent = value == null ? '' : String(value);
            }

            function rcSetHidden(id, hidden) {
                const el = document.getElementById(id);
                if (el) el.classList.toggle('hidden', !!hidden);
            }

            function rcFormatClock(ms) {
                const total = Math.max(0, Math.ceil((Number(ms) || 0) / 1000));
                return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
            }

            function rcRemaining() {
                return Math.max(0, rcState.paused ? rcState.pausedRemaining : rcState.deadline - Date.now());
            }

            function rcElapsed() {
                return Math.max(0, RC_LIMIT * 1000 - rcRemaining());
            }

            function rcSprint() {
                return Math.min(3, Math.max(1, Math.floor(rcElapsed() / (15 * 60 * 1000)) + 1));
            }

            function rcTourLabel() {
                return rcState.tour === 'custom' ? 'Private charts' : (rcState.tour === 'twoyear' ? '2 Year' : '1 Year');
            }

            function rcShuffle(items) {
                const list = items.slice();
                for (let i = list.length - 1; i > 0; i--) {
                    const j = Math.floor(Math.random() * (i + 1));
                    [list[i], list[j]] = [list[j], list[i]];
                }
                return list;
            }

            function rcSourceList(tour) {
                if (tour === 'custom') {
                    if (typeof customLocations !== 'undefined' && Array.isArray(customLocations)) return customLocations.slice();
                    if (typeof activeQuizData !== 'undefined' && Array.isArray(activeQuizData)) return activeQuizData.slice();
                    return [];
                }
                if (typeof store !== 'undefined' && store && store[tour] && Array.isArray(store[tour].locs)) return store[tour].locs.slice();
                if (typeof globalLocations !== 'undefined' && Array.isArray(globalLocations)) return globalLocations.slice();
                return [];
            }

            function rcCandidates() {
                const misses = typeof famReadMisses === 'function' ? famReadMisses(rcState.tour) : {};
                const seen = typeof famReadSeen === 'function' ? famReadSeen(rcState.tour) : {};
                let scored = rcSourceList(rcState.tour).map((loc, index) => {
                    const name = rcName(loc), key = rcKey(loc);
                    const miss = misses[name] || misses[key] || {};
                    const mark = seen[key] || {};
                    return {
                        loc,
                        index,
                        key,
                        miss: Number(miss.n) || 0,
                        missTime: Number(miss.t) || 0,
                        done: !!mark.done,
                        previewed: Number(mark.previewed) || 0
                    };
                });
                if (rcState.weak) scored = scored.filter(item => item.miss > 0);
                if (rcState.unseen) scored = scored.filter(item => !item.done && !item.previewed);
                scored.sort((a, b) => (b.miss - a.miss) || (b.missTime - a.missTime) || (b.previewed - a.previewed) || (a.index - b.index));
                return scored.slice(0, rcState.count).map(item => item.loc);
            }

            function rcCue(loc, index, label) {
                const detail = loc.mnemonic || loc.fact || loc.hint || loc.region || loc.country || loc.category || label;
                return `Stop ${index + 1} — recall ${rcName(loc)} at ${detail}.`;
            }

            function rcMakeChunks(pool) {
                const groups = new Map();
                pool.forEach(loc => {
                    const label = String(loc.continent || loc.country || loc.region || loc.category || 'Mixed places');
                    if (!groups.has(label)) groups.set(label, []);
                    groups.get(label).push(loc);
                });
                const ordered = [];
                [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0])).forEach(([label, places]) => {
                    const list = rcState.geo && typeof famRouteOrder === 'function' ? famRouteOrder(places) : places;
                    list.forEach(loc => ordered.push({ label, loc }));
                });
                const chunks = [];
                for (let i = 0; i < ordered.length; i += rcState.chunkSize) {
                    chunks.push({ label: ordered[i].label, stops: ordered.slice(i, i + rcState.chunkSize).map(item => item.loc) });
                }
                return chunks;
            }

            function rcCurrentChunk() {
                if (rcState.final && rcState.due.length) return { label: 'Final shuffle', stops: rcState.due.slice() };
                return rcState.chunks[rcState.chunkIndex] || null;
            }

            function rcTopTroublemakers() {
                return Object.entries(rcState.misses)
                    .filter(([, count]) => Number(count) > 0)
                    .map(([key, count]) => ({
                        key,
                        count: Number(count),
                        loc: rcState.pool.find(loc => rcKey(loc) === key)
                    }))
                    .filter(item => !!item.loc)
                    .sort((a, b) => b.count - a.count || rcName(a.loc).localeCompare(rcName(b.loc)));
            }

            function rcCheatSheet() {
                const lines = [
                    `RAPID CRAM · ${rcTourLabel()}`,
                    `${Object.keys(rcState.mastered).length}/${rcState.pool.length} mastered · ${rcElapsed() ? rcFormatClock(rcElapsed()) : '00:00'} used`,
                    ''
                ];
                rcState.pool.forEach((loc, index) => {
                    const key = rcKey(loc);
                    const miss = Number(rcState.misses[key]) || 0;
                    const note = rcState.notes[key] || '';
                    const detail = loc.mnemonic || loc.fact || loc.hint || loc.region || loc.country || loc.category || '';
                    lines.push(`${index + 1}. ${rcName(loc)}${miss ? ` · missed ${miss}×` : ''}${detail ? ` · ${detail}` : ''}${note ? ` · NOTE: ${note}` : ''}`);
                });
                return lines.join('\n');
            }

            function rcRenderStops(container, stops, label) {
                if (!container) return;
                const list = document.createElement('ol');
                list.className = 'fam-stops rc-stops';
                stops.forEach((loc, index) => {
                    const item = document.createElement('li');
                    const name = document.createElement('strong');
                    name.textContent = rcName(loc);
                    const note = rcState.notes[rcKey(loc)];
                    item.append(name, document.createTextNode(` — ${rcCue(loc, index, label)}${note ? ` · ${note}` : ''}`));
                    list.append(item);
                });
                container.replaceChildren(list);
            }

            function rcRenderNotes(container, stops) {
                if (!container) return;
                const trouble = stops.filter(loc => Number(rcState.misses[rcKey(loc)]) > 0);
                if (!trouble.length) {
                    const empty = document.createElement('p');
                    empty.className = 'rc-note-empty';
                    empty.textContent = 'No troublemakers in this block yet. Wrong picks get a note field here.';
                    container.replaceChildren(empty);
                    return;
                }
                const rows = trouble.map((loc, index) => {
                    const key = rcKey(loc);
                    const row = document.createElement('div');
                    row.className = 'rc-note-row';
                    const label = document.createElement('label');
                    label.htmlFor = `rc-note-${index}`;
                    label.textContent = `Note for ${rcName(loc)}`;
                    const input = document.createElement('textarea');
                    input.id = `rc-note-${index}`;
                    input.rows = 2;
                    input.placeholder = 'One cue that will make this stick…';
                    input.value = rcState.notes[key] || '';
                    input.addEventListener('input', () => window.rapidCramNote(key, input.value));
                    row.append(label, input);
                    return row;
                });
                container.replaceChildren(...rows);
            }

            function rcSyncInputs() {
                const tour = document.getElementById('rc-tour');
                if (tour) tour.value = rcState.tour;
                const count = document.getElementById('rc-count');
                if (count) count.value = String(rcState.count);
                const chunk = document.getElementById('rc-chunk');
                if (chunk) chunk.value = String(rcState.chunkSize);
                const weak = document.getElementById('rc-weak');
                if (weak) weak.checked = rcState.weak;
                const unseen = document.getElementById('rc-unseen');
                if (unseen) unseen.checked = rcState.unseen;
                const geo = document.getElementById('rc-geo');
                if (geo) geo.checked = rcState.geo;
            }

            function rcPaintClock() {
                const text = rcState.clockHidden ? '--:--' : rcFormatClock(rcRemaining());
                rcSetText('rc-clock', text);
                const clock = document.getElementById('rc-clock');
                if (clock) clock.classList.toggle('hidden', rcState.clockHidden);
                const banner = document.getElementById('rc-drill-banner');
                if (banner && banner.firstChild) {
                    banner.firstChild.textContent = `Rapid cram · S${rcSprint()} · ${rcState.paused ? 'paused' : (rcState.clockHidden ? 'timer hidden' : text)}`;
                }
            }

            function rcStopClock() {
                if (rcState.timer) clearInterval(rcState.timer);
                rcState.timer = null;
            }

            function rcStartClock() {
                rcStopClock();
                rcPaintClock();
                rcState.timer = setInterval(() => {
                    rcPaintClock();
                    if (Date.now() >= rcState.deadline) window.rapidCramFinish('time');
                }, 1000);
            }

            function rcRenderSetup() {
                rcSetHidden('rc-setup', false);
                rcSetHidden('rc-card', true);
                rcSetHidden('rc-summary', true);
                rcSyncInputs();
                const available = rcSourceList(rcState.tour).length;
                const matched = rcCandidates().length;
                rcSetText('rc-setup-note', available
                    ? `${matched} of ${available} places match. Each block is recalled twice; misses return in the final shuffle.`
                    : 'Add places to this tour first, then start the cram.');
            }

            function rcRenderCard() {
                const chunk = rcCurrentChunk();
                if (!chunk) return window.rapidCramFinish('complete');
                rcSetHidden('rc-setup', true);
                rcSetHidden('rc-card', false);
                rcSetHidden('rc-summary', true);
                const blocks = rcState.chunks.length + (rcState.due.length ? 1 : 0);
                const block = rcState.final ? blocks : rcState.chunkIndex + 1;
                rcSetText('rc-phase', rcState.final ? 'Final shuffle' : `Block ${block} of ${blocks}`);
                rcSetText('rc-title', chunk.label);
                rcSetText('rc-meta', `${chunk.stops.length} places · sprint ${rcSprint()} of 3 · ${rcState.paused ? 'clock paused' : 'recall twice to master'}`);
                rcRenderStops(document.getElementById('rc-stops'), chunk.stops, chunk.label);
                rcRenderNotes(document.getElementById('rc-notes'), chunk.stops);
                const track = document.getElementById('rc-track-fill');
                if (track) track.style.width = `${blocks ? ((block - 1) / blocks) * 100 : 0}%`;
                rcPaintClock();
                const mastered = Object.keys(rcState.mastered).length;
                rcSetText('rc-drill-btn', `Recall ${chunk.stops.length} places${mastered ? ` · ${mastered} mastered` : ''}`);
                const trouble = rcTopTroublemakers().length;
                rcSetHidden('rc-final-btn', !(trouble > 0 && !rcState.final && rcState.chunkIndex >= rcState.chunks.length - 1));
                rcSetText('rc-final-btn', `Final shuffle · ${trouble}`);
                rcSetText('rc-pause-btn', rcState.paused ? 'Resume clock' : 'Pause clock');
                rcSetText('rc-hide-btn', rcState.clockHidden ? 'Show clock' : 'Hide clock');
            }

            function rcRenderSummary() {
                rcSetHidden('rc-setup', true);
                rcSetHidden('rc-card', true);
                rcSetHidden('rc-summary', false);
                const summary = rcState.summary || {};
                rcSetText('rc-summary-reason', summary.reason === 'time' ? 'Time is up — here is the debrief.'
                    : (summary.reason === 'early' ? 'Cram stopped early — here is the debrief.'
                        : 'Cram complete — here is the debrief.'));
                rcSetText('rc-summary-mastered', `${Object.keys(rcState.mastered).length}/${rcState.pool.length} mastered`);
                const wrong = Object.values(rcState.misses).reduce((total, count) => total + (Number(count) || 0), 0);
                rcSetText('rc-summary-misses', `${wrong} wrong pick${wrong === 1 ? '' : 's'}`);
                rcSetText('rc-summary-time', `${rcFormatClock(summary.elapsed || 0)} used`);
                const list = document.getElementById('rc-trouble-list');
                if (list) {
                    const top = rcTopTroublemakers().slice(0, 5);
                    if (!top.length) {
                        const item = document.createElement('li');
                        item.textContent = 'No troublemakers — clean pass.';
                        list.replaceChildren(item);
                    } else {
                        list.replaceChildren(...top.map(entry => {
                            const item = document.createElement('li');
                            const note = rcState.notes[entry.key];
                            item.textContent = `${rcName(entry.loc)} — ${entry.count}×${note ? ` · ${note}` : ''}`;
                            return item;
                        }));
                    }
                }
                rcSetText('rc-cheat-sheet', rcCheatSheet());
            }

            function rcRender() {
                if (rcState.summary) return rcRenderSummary();
                if (!rcState.active || rcState.phase === 'setup') return rcRenderSetup();
                return rcRenderCard();
            }

            function rcCleanupDrill() {
                document.getElementById('rc-drill-banner')?.remove();
                document.getElementById('find-banner')?.remove();
                document.getElementById('fam-drill-banner')?.remove();
                document.querySelectorAll('.marker-pin.rc-reveal').forEach(el => el.classList.remove('rc-reveal'));
                if (typeof hlClear === 'function') hlClear();
            }

            function rcMarker(loc) {
                if (!loc || typeof map === 'undefined' || !map || typeof map.eachLayer !== 'function') return null;
                let found = null;
                map.eachLayer(layer => { if (!found && layer && layer._loc && layer._loc.id === loc.id) found = layer; });
                return found;
            }

            function rcSetMarkerIcon(marker, solved) {
                if (!marker || typeof marker.setIcon !== 'function' || typeof L === 'undefined') return;
                const icons = typeof HeroMap !== 'undefined' && typeof HeroMap.markerIcons === 'function' ? HeroMap.markerIcons() : null;
                const icon = solved ? icons?.solved : icons?.unsolved;
                marker.setIcon(icon || L.divIcon({
                    className: 'custom-div-icon',
                    html: `<div class="marker-pin ${solved ? 'solved' : 'unsolved'}"></div>`,
                    iconSize: [26, 26],
                    iconAnchor: [13, 13]
                }));
                marker._rcDone = !!solved;
            }

            function rcPaintMarkerStates() {
                const current = rcDrill.queue[rcDrill.index];
                (typeof activeQuizData !== 'undefined' && Array.isArray(activeQuizData) ? activeQuizData : []).forEach(loc => {
                    const marker = rcMarker(loc);
                    if (!marker) return;
                    const key = rcKey(loc);
                    rcSetMarkerIcon(marker, !!rcState.mastered[key] && (!current || current.key !== key));
                });
                if (current) {
                    const marker = rcMarker(current.loc);
                    if (marker) rcSetMarkerIcon(marker, false);
                }
            }

            function rcShowCurrent(show) {
                const current = rcDrill.queue[rcDrill.index];
                if (!current) return;
                const marker = rcMarker(current.loc);
                const pin = marker && typeof marker.getElement === 'function' ? marker.getElement() : null;
                if (pin) pin.classList.toggle('rc-reveal', !!show);
                if (show && typeof hlShow === 'function') hlShow(current.loc);
                if (!show && typeof hlClear === 'function') hlClear();
            }

            function rcDrillBanner() {
                const banner = document.getElementById('rc-drill-banner');
                if (!rcDrill.active || !rcDrill.queue.length) {
                    if (banner) banner.remove();
                    return;
                }
                let el = banner;
                if (!el) {
                    el = document.createElement('div');
                    el.id = 'rc-drill-banner';
                    document.getElementById('quiz-view')?.appendChild(el);
                }
                if (!el) return;
                el.innerHTML = '<small></small><strong></strong><span></span>';
                rcPaintClock();
                el.lastChild.textContent = rcName(rcDrill.queue[rcDrill.index]?.loc);
                rcSetText('q-solved', String(rcDrill.done));
                rcSetText('q-total', String(rcDrill.queue.length));
                rcCleanupBaseBanners();
            }

            function rcCleanupBaseBanners() {
                document.getElementById('find-banner')?.remove();
                document.getElementById('fam-drill-banner')?.remove();
            }

            function rcDrillClick(marker, loc) {
                if (rcState.paused) return showToast('Clock paused — resume to keep drilling.', 'info');
                const item = rcDrill.queue[rcDrill.index];
                if (!item || marker._rcDone) return;
                if (loc.id !== item.loc.id) {
                    rcState.attempts[item.key] = (Number(rcState.attempts[item.key]) || 0) + 1;
                    rcState.misses[item.key] = (Number(rcState.misses[item.key]) || 0) + 1;
                    item.hits = 0;
                    rcDrill.queue.push({ loc: item.loc, key: item.key, hits: 0 });
                    const stat = typeof quizStats !== 'undefined' ? quizStats[item.loc.id] : null;
                    if (stat) stat.mistakes += 1;
                    if (typeof recordMiss === 'function') recordMiss(rcName(item.loc));
                    if (typeof badInput === 'function') badInput(document.getElementById('rc-drill-banner'));
                    const insult = typeof quizInsult === 'function' ? quizInsult() : '';
                    showToast(insult ? `Not that one — ${insult} Add a note and it will come back.` : 'Not that one — add a note and it will come back.', 'error');
                    rcPaintMarkerStates();
                    rcShowCurrent(true);
                    rcDrillBanner();
                    return;
                }
                rcState.attempts[item.key] = (Number(rcState.attempts[item.key]) || 0) + 1;
                item.hits += 1;
                rcDrill.done += 1;
                points += 1000;
                const stat = typeof quizStats !== 'undefined' ? quizStats[item.loc.id] : null;
                if (stat) stat.solved = true;
                if (item.hits >= rcDrill.need) rcState.mastered[item.key] = true;
                else rcDrill.queue.push({ loc: item.loc, key: item.key, hits: item.hits });
                rcSetMarkerIcon(marker, true);
                rcSetText('q-score', Math.max(0, points).toLocaleString());
                rcShowCurrent(false);
                rcDrill.index += 1;
                rcPaintMarkerStates();
                rcDrillBanner();
                if (rcDrill.index >= rcDrill.queue.length) setTimeout(rcDrillFinish, 500);
                else rcShowCurrent(true);
            }

            function rcDrillFinish() {
                rcDrill.active = false;
                rcDrill.pending = false;
                rcCleanupDrill();
                if (typeof timerInterval !== 'undefined' && timerInterval) clearInterval(timerInterval);
                if (rcState.final) return window.rapidCramFinish('complete');
                rcState.chunkIndex += 1;
                rcState.phase = 'preview';
                if (rcState.chunkIndex >= rcState.chunks.length) {
                    const trouble = rcTopTroublemakers();
                    if (trouble.length && Date.now() < rcState.deadline) {
                        rcState.due = rcShuffle(trouble.map(entry => entry.loc));
                        rcState.final = true;
                        showToast(`Final shuffle of ${rcState.due.length} troublemaker${rcState.due.length === 1 ? '' : 's'}.`, 'info');
                    } else return window.rapidCramFinish('complete');
                } else showToast('Block complete. Recall the next one.', 'success');
                switchView('rapid-cram-view');
                rcRender();
            }

            window.rapidCramSetting = function (key, value) {
                if (key === 'tour') rcState.tour = ['default', 'twoyear', 'custom'].includes(value) ? value : 'default';
                else if (key === 'count') rcState.count = [15, 18, 20].includes(Number(value)) ? Number(value) : 18;
                else if (key === 'chunkSize') rcState.chunkSize = [5, 6].includes(Number(value)) ? Number(value) : 6;
                else if (key === 'weak') rcState.weak = !!value;
                else if (key === 'unseen') rcState.unseen = !!value;
                else if (key === 'geo') rcState.geo = !!value;
                rcSaveSettings();
                if (!rcState.active && !rcState.summary) rcRender();
            };

            window.rapidCramNote = function (key, value) {
                rcState.notes[String(key)] = String(value).slice(0, 300);
                rcWriteJson(RC_KEY_NOTES, rcState.notes);
                if (rcState.summary) rcSetText('rc-cheat-sheet', rcCheatSheet());
            };

            window.rapidCramStart = function () {
                if (rcState.active) return showToast('A cram is already running. Finish it first.', 'info');
                const available = rcSourceList(rcState.tour).length;
                const pool = rcCandidates();
                if (!pool.length) return showToast(available ? 'No places match these filters.' : 'Add places to this tour first.', 'error');
                rcState.active = true;
                rcState.summary = null;
                rcState.phase = 'preview';
                rcState.pool = pool;
                rcState.chunks = rcMakeChunks(pool);
                rcState.chunkIndex = 0;
                rcState.hits = {};
                rcState.attempts = {};
                rcState.misses = {};
                rcState.mastered = {};
                rcState.due = [];
                rcState.final = false;
                rcState.startedAt = Date.now();
                rcState.deadline = rcState.startedAt + RC_LIMIT * 1000;
                rcState.paused = false;
                rcState.pausedRemaining = RC_LIMIT * 1000;
                rcState.clockHidden = false;
                rcStartClock();
                switchView('rapid-cram-view');
                rcRender();
                showToast('45-minute cram started. Recall twice to master.', 'info');
            };

            window.rapidCramRecall = function () {
                if (!rcState.active || rcState.summary || rcState.paused) return showToast(rcState.paused ? 'Resume the clock first.' : 'Start a cram first.', 'info');
                if (Date.now() >= rcState.deadline) return window.rapidCramFinish('time');
                const chunk = rcCurrentChunk();
                if (!chunk || !chunk.stops.length) return showToast('No places in this block.', 'error');
                rcDrill.queue = rcShuffle(chunk.stops.map(loc => ({ loc, key: rcKey(loc), hits: 0 })));
                rcDrill.index = 0;
                rcDrill.done = 0;
                rcDrill.need = 2;
                rcDrill.label = chunk.label;
                rcDrill.tour = rcState.tour;
                rcDrill.pending = true;
                startQuiz(rcState.tour);
            };

            window.rapidCramFinal = function () {
                if (!rcState.active || rcState.summary) return showToast('Start a cram first.', 'info');
                const trouble = rcTopTroublemakers();
                if (!trouble.length) return showToast('No troublemakers to shuffle yet.', 'info');
                rcState.due = rcShuffle(trouble.map(entry => entry.loc));
                rcState.final = true;
                rcState.phase = 'preview';
                rcRender();
                showToast(`Final shuffle ready — ${rcState.due.length} place${rcState.due.length === 1 ? '' : 's'}.`, 'info');
            };

            window.rapidCramTogglePause = function () {
                if (!rcState.active || rcState.summary) return;
                if (rcState.paused) {
                    rcState.deadline = Date.now() + rcState.pausedRemaining;
                    rcState.paused = false;
                    rcStartClock();
                } else {
                    rcState.pausedRemaining = rcRemaining();
                    rcState.paused = true;
                    rcStopClock();
                }
                rcRender();
            };

            window.rapidCramToggleClock = function () {
                rcState.clockHidden = !rcState.clockHidden;
                rcPaintClock();
                if (rcState.active && !rcState.summary) rcRenderCard();
            };

            window.rapidCramFinish = function (reason = 'early') {
                if (!rcState.active && !rcState.summary) return;
                rcStopClock();
                rcDrill.active = false;
                rcDrill.pending = false;
                rcCleanupDrill();
                if (typeof timerInterval !== 'undefined' && timerInterval) clearInterval(timerInterval);
                const wasActive = rcState.active;
                rcState.active = false;
                rcState.phase = 'summary';
                rcState.summary = { reason, elapsed: rcState.startedAt && wasActive ? rcElapsed() : (rcState.summary?.elapsed || 0) };
                switchView('rapid-cram-view');
                rcRender();
                showToast(reason === 'time' ? 'Time is up — debrief ready.' : 'Cram debrief ready.', reason === 'time' ? 'info' : 'success');
            };

            window.rapidCramExit = function () {
                rcStopClock();
                rcDrill.active = false;
                rcDrill.pending = false;
                rcCleanupDrill();
                if (typeof timerInterval !== 'undefined' && timerInterval) clearInterval(timerInterval);
                rcState.active = false;
                rcState.summary = null;
                rcState.phase = 'setup';
                switchView('home-view');
                rcRender();
            };

            window.rapidCramReset = function () {
                rcStopClock();
                rcDrill.active = false;
                rcDrill.pending = false;
                rcCleanupDrill();
                rcState.active = false;
                rcState.summary = null;
                rcState.phase = 'setup';
                rcRender();
            };

            window.rapidCramCopy = function () {
                const text = document.getElementById('rc-cheat-sheet')?.textContent || rcCheatSheet();
                if (typeof window.clCopyText === 'function') return window.clCopyText(text, 'Cheat sheet copied.', 'Cheat sheet copied.');
                const done = () => showToast('Cheat sheet copied.', 'success');
                const legacy = () => {
                    const input = document.createElement('textarea');
                    input.value = text;
                    input.setAttribute('readonly', '');
                    input.style.position = 'fixed';
                    input.style.opacity = '0';
                    document.body.appendChild(input);
                    input.select();
                    document.execCommand('copy');
                    input.remove();
                };
                try { navigator.clipboard.writeText(text).then(done).catch(() => { legacy(); done(); }); }
                catch (_) { legacy(); done(); }
            };

            const rcBaseStartQuiz = window.startQuiz;
            window.startQuiz = function (mode) {
                if (!rcDrill.pending) return rcBaseStartQuiz(mode);
                rcDrill.pending = false;
                const random = document.getElementById('rand-locs');
                const savedRandom = !!(random && random.checked);
                if (random) random.checked = false;
                const hasDaily = typeof dailyLaunch !== 'undefined';
                const savedDaily = hasDaily ? dailyLaunch : null;
                if (hasDaily) dailyLaunch = false;
                if (typeof setGameMode === 'function') setGameMode('find');
                const subset = rcDrill.queue.map(item => item.loc);
                const custom = rcDrill.tour === 'custom';
                const savedGlobal = globalLocations;
                const savedCustom = customLocations;
                if (custom) customLocations = subset; else globalLocations = subset;
                let result;
                try { result = rcBaseStartQuiz(rcDrill.tour); }
                finally {
                    globalLocations = savedGlobal;
                    customLocations = savedCustom;
                    if (hasDaily) dailyLaunch = savedDaily;
                    if (random) random.checked = savedRandom;
                }
                findQueue = [];
                rcDrill.active = true;
                rcPaintMarkerStates();
                rcDrillBanner();
                rcShowCurrent(true);
                return result;
            };

            const rcBaseFindClick = window.findClick;
            window.findClick = function (marker, loc) {
                if (rcDrill.active) return rcDrillClick(marker, loc);
                return rcBaseFindClick ? rcBaseFindClick(marker, loc) : undefined;
            };

            const rcBaseEndQuizEarly = window.endQuizEarly;
            window.endQuizEarly = function () {
                if (rcDrill.active || (rcState.active && !rcState.summary)) return window.rapidCramFinish('early');
                return rcBaseEndQuizEarly ? rcBaseEndQuizEarly() : undefined;
            };

            const rcBaseSwitchView = window.switchView;
            window.switchView = function (id) {
                if (rcDrill.active && id !== 'quiz-view') {
                    rcDrill.active = false;
                    rcDrill.pending = false;
                    rcCleanupDrill();
                    if (typeof timerInterval !== 'undefined' && timerInterval) clearInterval(timerInterval);
                }
                return rcBaseSwitchView(id);
            };

            rcLoadSettings();
            rcState.notes = rcReadJson(RC_KEY_NOTES, {});
            rcSyncInputs();
            rcRender();
            if (window.lucide) lucide.createIcons();
        })();
