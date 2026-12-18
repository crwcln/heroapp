// ================= LODESTONE™ =================
// Spaced retrieval practice for map locations. It replaced Rapid Cram, whose "recall" drill
// highlighted the answer before the student tapped. How a session runs:
//   1. Review: places learned before are tested first, with no hints (retrieve before restudying).
//   2. Study: new places are shown in small blocks, labelled on the map.
//   3. Find: the labels go and the student finds each place among every pin in the tour.
//      A new place counts as learned after two correct finds with other questions in between.
//      A wrong tap shows where the place really is and names the pin that was tapped.
//   4. Final mix: every place in the session once more, shuffled.
// Results feed a Leitner schedule saved per place: a clean session moves a place up a box,
// so it comes back after 1, 3, 7, 16, then 35 days. A miss sends it back to box 1, due next session.
(function () {
    if (!document.getElementById('rapid-cram-view') || typeof startQuiz !== 'function') return;

    const KEY_SETTINGS = 'hero_rc_settings';
    const KEY_NOTES = 'hero_rc_notes';
    const KEY_DECK = 'hero_lodestone_deck';
    const DAY = 86400000;
    const INTERVALS = [0, 1, 3, 7, 16, 35];
    const GAP = 3;              // other questions between two asks of the same place
    const COUNTS = [12, 18, 24];
    const BLOCKS = [4, 5, 6];
    const defaults = { tour: 'default', count: 18, chunkSize: 5, weak: false, geo: true };
    const settings = { ...defaults };
    let notes = {};
    let S = null;               // the running session
    let summary = null;         // the last finished session

    const nameOf = loc => String(loc && (loc.name || loc.title) || 'Unnamed place');
    const keyOf = loc => nameOf(loc).trim().toLocaleLowerCase();
    const reduced = () => document.documentElement.dataset.motion === 'off' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

    function readJson(key, fallback) {
        try {
            const value = JSON.parse(localStorage.getItem(key) || 'null');
            return value && typeof value === 'object' && !Array.isArray(value) ? value : fallback;
        } catch (_) { return fallback; }
    }
    function writeJson(key, value) {
        try { localStorage.setItem(key, JSON.stringify(value || {})); } catch (_) {}
    }
    function shuffle(items) {
        const list = items.slice();
        for (let i = list.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [list[i], list[j]] = [list[j], list[i]];
        }
        return list;
    }
    function setText(id, value) {
        const el = document.getElementById(id);
        if (el) el.textContent = value == null ? '' : String(value);
    }
    function setHidden(id, hidden) {
        document.getElementById(id)?.classList.toggle('hidden', !!hidden);
    }
    function clock(ms) {
        const total = Math.max(0, Math.round((Number(ms) || 0) / 1000));
        return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
    }
    const dayStart = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
    function whenLabel(due, now = Date.now()) {
        const days = Math.round((dayStart(due) - dayStart(now)) / DAY);
        if (days <= 0) return 'next session';
        if (days === 1) return 'tomorrow';
        return `in ${days} days`;
    }

    // ---------- Settings and saved progress ----------
    function loadSettings() {
        const saved = readJson(KEY_SETTINGS, {});
        settings.tour = ['default', 'twoyear', 'custom'].includes(saved.tour) ? saved.tour : defaults.tour;
        settings.count = COUNTS.includes(Number(saved.count)) ? Number(saved.count) : defaults.count;
        settings.chunkSize = BLOCKS.includes(Number(saved.chunkSize)) ? Number(saved.chunkSize) : defaults.chunkSize;
        settings.weak = !!saved.weak;
        settings.geo = saved.geo !== false;
    }
    function readDeck(tour) {
        const deck = readJson(KEY_DECK, {})[tour];
        return deck && typeof deck === 'object' ? deck : {};
    }
    function writeDeck(tour, deck) {
        const all = readJson(KEY_DECK, {});
        all[tour] = deck;
        writeJson(KEY_DECK, all);
        pushDecks();
    }

    // ---------- Sync through the player profile ----------
    // Each place keeps whichever copy was reviewed most recently, so two devices merge cleanly.
    function mergeDecks(local, remote) {
        const out = {};
        ['default', 'twoyear', 'custom'].forEach(tour => {
            const a = (local && local[tour]) || {}, b = (remote && remote[tour]) || {};
            const merged = { ...a };
            Object.entries(b).forEach(([key, card]) => {
                if (!card || typeof card !== 'object') return;
                if (!merged[key] || Number(card.seen || 0) > Number(merged[key].seen || 0)) merged[key] = card;
            });
            if (Object.keys(merged).length) out[tour] = merged;
        });
        return out;
    }
    let pushTimer = null;
    function pushDecks() {
        if (typeof window.heroSaveProfileLodestone !== 'function') return;
        clearTimeout(pushTimer);
        pushTimer = setTimeout(() => window.heroSaveProfileLodestone(readJson(KEY_DECK, {})), 1500);
    }
    async function pullDecks() {
        if (typeof window.heroProfileLodestone !== 'function') return;
        const remote = await window.heroProfileLodestone();
        if (!remote) return;
        const local = readJson(KEY_DECK, {});
        const merged = mergeDecks(local, remote);
        if (JSON.stringify(merged) !== JSON.stringify(local)) writeJson(KEY_DECK, merged);
        if (JSON.stringify(merged) !== JSON.stringify(remote)) pushDecks();
        if (!S && !summary) renderSetup();
    }
    function sourceList(tour) {
        if (tour === 'custom') return typeof customLocations !== 'undefined' && Array.isArray(customLocations) ? customLocations.slice() : [];
        if (typeof store !== 'undefined' && store && store[tour] && Array.isArray(store[tour].locs) && store[tour].locs.length) return store[tour].locs.slice();
        if (typeof yearMode !== 'undefined' && yearMode === tour && typeof globalLocations !== 'undefined' && Array.isArray(globalLocations)) return globalLocations.slice();
        return [];
    }
    function missCounts(tour) {
        return tour !== 'custom' && typeof famReadMisses === 'function' ? famReadMisses(tour) : {};
    }

    function deckStats(tour) {
        const deck = readDeck(tour), now = Date.now();
        const stats = { total: 0, due: 0, fresh: 0, learning: 0, known: 0, longTerm: 0, nextDue: Infinity };
        sourceList(tour).forEach(loc => {
            stats.total++;
            const card = deck[keyOf(loc)];
            if (!card || !card.box) { stats.fresh++; return; }
            if (card.due <= now) stats.due++; else stats.nextDue = Math.min(stats.nextDue, card.due);
            if (card.box >= 5) stats.longTerm++; else if (card.box >= 3) stats.known++; else stats.learning++;
        });
        return stats;
    }

    // Due reviews first (weakest box, most overdue), then places missed in other modes,
    // then new places in random order, then not-yet-due reviews if there is room left.
    function buildPool() {
        const tour = settings.tour, deck = readDeck(tour), now = Date.now();
        const misses = missCounts(tour);
        const missesFor = loc => Number((misses[nameOf(loc)] || misses[keyOf(loc)] || {}).n) || 0;
        const due = [], weak = [], fresh = [], ahead = [], seen = new Set();
        sourceList(tour).forEach(loc => {
            const key = keyOf(loc);
            if (seen.has(key)) return;
            seen.add(key);
            const card = deck[key];
            if (card && card.box) (card.due <= now ? due : ahead).push({ loc, card, review: true });
            else if (missesFor(loc) > 0) weak.push({ loc, n: missesFor(loc), review: false });
            else fresh.push({ loc, review: false });
        });
        due.sort((a, b) => (a.card.box - b.card.box) || (a.card.due - b.card.due));
        weak.sort((a, b) => b.n - a.n);
        ahead.sort((a, b) => a.card.due - b.card.due);
        let ordered = settings.weak
            ? [...due.filter(x => (x.card.lapses || 0) > 0 || x.card.box <= 2), ...weak]
            : [...due, ...weak, ...shuffle(fresh)];
        // Places that aren't due yet are only used once nothing else is left to study.
        if (!settings.weak && !ordered.length) ordered.push(...ahead);
        return ordered.slice(0, settings.count);
    }

    // Study blocks: places from the same region together, in route order when "group nearby" is on.
    function makeBlocks(places) {
        let ordered;
        if (settings.geo) {
            const groups = new Map();
            places.forEach(loc => {
                const label = String(loc.continent || loc.country || loc.region || loc.category || 'Mixed');
                if (!groups.has(label)) groups.set(label, []);
                groups.get(label).push(loc);
            });
            ordered = [];
            [...groups.values()].forEach(list => ordered.push(...(typeof famRouteOrder === 'function' ? famRouteOrder(list) : list)));
        } else ordered = shuffle(places);
        const blocks = [];
        for (let i = 0; i < ordered.length; i += settings.chunkSize) blocks.push(ordered.slice(i, i + settings.chunkSize));
        // Don't leave a block of one: fold it into the block before.
        if (blocks.length > 1 && blocks[blocks.length - 1].length === 1) blocks[blocks.length - 2].push(...blocks.pop());
        return blocks;
    }

    // ---------- Map helpers ----------
    const mapEl = () => document.getElementById('map-container');
    const pinOf = marker => marker && typeof marker.getElement === 'function' ? marker.getElement()?.querySelector('.marker-pin') : null;

    function addLabel(marker, text, sub, className, below = false) {
        if (!marker || typeof marker.bindTooltip !== 'function') return;
        const box = document.createElement('div');
        const name = document.createElement('strong');
        name.textContent = text;
        box.append(name);
        if (sub) {
            const small = document.createElement('small');
            small.textContent = sub;
            box.append(small);
        }
        marker.bindTooltip(box, { permanent: true, direction: below ? 'bottom' : 'top', offset: [0, below ? 14 : -14], className: `rc-label ${className || ''}`.trim(), interactive: false });
        marker.openTooltip();
        S.labelled.add(marker);
    }

    function clearMarks() {
        if (!S) return;
        S.labelled.forEach(marker => { try { marker.unbindTooltip(); } catch (_) {} });
        S.labelled.clear();
        S.markers.forEach(marker => pinOf(marker)?.classList.remove('rc-focus', 'rc-answer', 'rc-wrong', 'rc-hit'));
        mapEl()?.classList.remove('rc-studying');
        if (typeof hlClear === 'function') hlClear();
    }

    function fitTo(locs, maxZoom) {
        if (typeof map === 'undefined' || !map || !locs.length || typeof L === 'undefined') return;
        const bounds = L.latLngBounds(locs.map(loc => [loc.lat, loc.lng]));
        const mobile = document.documentElement.classList.contains('is-mobile');
        map.fitBounds(bounds, {
            paddingTopLeft: [40, mobile ? 170 : 150],
            paddingBottomRight: [40, 40],
            maxZoom: maxZoom || 6,
            animate: !reduced()
        });
    }

    // ---------- Banner on the map ----------
    function banner({ phase, title, progress, action }) {
        let el = document.getElementById('rc-drill-banner');
        if (!el) {
            el = document.createElement('div');
            el.id = 'rc-drill-banner';
            el.setAttribute('role', 'status');
            el.setAttribute('aria-live', 'polite');
            document.getElementById('quiz-view')?.appendChild(el);
        }
        if (!el) return;
        const small = document.createElement('small');
        small.textContent = phase;
        const strong = document.createElement('strong');
        strong.textContent = title;
        const parts = [small, strong];
        if (progress) {
            const span = document.createElement('span');
            span.textContent = progress;
            parts.push(span);
        }
        if (action) {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'cm-btn go sm';
            button.dataset.onClick = 'rapidCramReady';
            button.textContent = action;
            parts.push(button);
        }
        el.classList.toggle('has-action', !!action);
        el.replaceChildren(...parts);
        if (action) setTimeout(() => el.querySelector('button')?.focus({ preventScroll: true }), 60);
    }
    function removeBanner() { document.getElementById('rc-drill-banner')?.remove(); }

    function setHud(done, total) {
        setText('q-solved', done);
        setText('q-total', total);
        setText('q-score', Math.max(0, points).toLocaleString());
    }

    // ---------- Session flow ----------
    function launchMap() {
        const custom = S.tour === 'custom';
        const random = document.getElementById('rand-locs');
        const savedRandom = !!(random && random.checked);
        const savedGlobal = globalLocations, savedCustom = customLocations;
        if (random) random.checked = false;
        gameMode = 'find';  // markers get find-mode click handlers and no name popups
        if (custom) customLocations = S.places; else globalLocations = S.places;
        try { startQuiz(custom ? 'custom' : 'default'); }
        finally {
            globalLocations = savedGlobal;
            customLocations = savedCustom;
            if (random) random.checked = savedRandom;
        }
        findQueue = [];
        document.getElementById('find-banner')?.remove();
        if (typeof map === 'undefined' || !map) return false;
        map.eachLayer(layer => { if (layer && layer._loc) S.markers.set(keyOf(layer._loc), layer); });
        return S.markers.size > 0;
    }

    function nextPhase() {
        if (!S) return;
        if (S.phase === 'idle' && S.reviews.length) return startRound('review', shuffle(S.reviews));
        if (S.phase === 'idle' || S.phase === 'review' || S.phase === 'recall') {
            S.blockIndex += 1;
            if (S.blockIndex < S.blocks.length) return startStudy();
            if (!S.blocks.length) return finish('complete');
            return startRound('final', shuffle([...S.items.keys()]));
        }
        return finish('complete');
    }

    function startStudy() {
        S.phase = 'study';
        clearMarks();
        const block = S.blocks[S.blockIndex];
        S.studyKeys = block.map(keyOf);
        mapEl()?.classList.add('rc-studying');
        // Alternate labels above and below by latitude, so close neighbours don't cover each other.
        block.slice().sort((a, b) => b.lat - a.lat).forEach((loc, index) => {
            const key = keyOf(loc), marker = S.markers.get(key);
            pinOf(marker)?.classList.add('rc-focus');
            addLabel(marker, nameOf(loc), notes[key] || '', 'rc-label-study', index % 2 === 1);
        });
        fitTo(block, 6);
        banner({
            phase: `Study · block ${S.blockIndex + 1} of ${S.blocks.length}`,
            title: `Learn where these ${block.length} places are`,
            action: 'Hide names and test me'
        });
        setHud(0, block.length);
    }

    function startRound(phase, keys, extras = []) {
        S.phase = phase;
        clearMarks();
        const need = phase === 'recall' ? 2 : 1;
        S.round = [
            ...keys.map(key => ({ key, need, streak: 0, nextAt: S.counter, done: false })),
            // Places learned earlier in the session come back once, a few questions in.
            ...extras.map(key => ({ key, need: 1, streak: 0, nextAt: S.counter + 2, done: false }))
        ];
        fitTo(S.places, 7);
        ask();
    }

    function phaseLabel() {
        if (S.phase === 'review') return 'Review · from memory';
        if (S.phase === 'final') return 'Final mix';
        return `Find · block ${S.blockIndex + 1} of ${S.blocks.length}`;
    }

    function ask() {
        if (!S) return;
        const open = S.round.filter(r => !r.done);
        if (!open.length) return nextPhase();
        const choices = open.length > 1 ? open.filter(r => r.key !== S.lastKey) : open;
        const ready = choices.filter(r => r.nextAt <= S.counter);
        const from = ready.length ? ready : choices;
        const soonest = Math.min(...from.map(r => r.nextAt));
        S.current = shuffle(from.filter(r => r.nextAt === soonest))[0];
        S.locked = false;
        const done = S.round.length - open.length;
        banner({ phase: phaseLabel(), title: nameOf(S.items.get(S.current.key).loc), progress: `${done}/${S.round.length}` });
        setHud(done, S.round.length);
    }

    function onPinClick(marker, loc) {
        if (!S || S.locked || !S.current) return;
        if (S.phase === 'study') return showToast('Study the names first, then press "Hide names and test me".', 'info');
        const r = S.current, item = S.items.get(r.key);
        const clickedKey = keyOf(loc);
        const right = clickedKey === r.key || (loc.id != null && loc.id === item.loc.id);
        S.locked = true;
        S.counter += 1;
        S.lastKey = r.key;
        item.asked += 1;
        if (item.asked === 1) item.firstRight = right;
        if (right) {
            item.correct += 1;
            r.streak += 1;
            if (r.streak >= r.need) {
                r.done = true;
                if (S.phase !== 'final') S.learned.add(r.key);
            } else r.nextAt = S.counter + GAP;
            points += 100;
            const pin = pinOf(marker);
            pin?.classList.add('rc-hit');
            setTimeout(() => pin?.classList.remove('rc-hit'), 400);
            setTimeout(ask, reduced() ? 200 : 420);
            return;
        }
        item.misses += 1;
        item.confused[clickedKey] = (item.confused[clickedKey] || 0) + 1;
        r.streak = 0;
        r.need = Math.max(r.need, 2);   // after a miss, two spaced correct finds are needed
        r.nextAt = S.counter + 2;
        if (S.tour !== 'custom' && typeof yearMode !== 'undefined' && S.tour === yearMode && typeof recordMiss === 'function') recordMiss(nameOf(item.loc));
        reveal(item, marker, loc);
        setTimeout(() => { if (!S) return; clearMarks(); ask(); }, 2400);
    }

    // Wrong tap: show where the place really is, and name the pin that was tapped.
    function reveal(item, wrongMarker, wrongLoc) {
        const answer = S.markers.get(item.key);
        pinOf(answer)?.classList.add('rc-answer');
        pinOf(wrongMarker)?.classList.add('rc-wrong');
        addLabel(answer, nameOf(item.loc), notes[item.key] ? `Cue: ${notes[item.key]}` : 'is here', 'rc-label-answer');
        addLabel(wrongMarker, nameOf(wrongLoc), 'is what you tapped', 'rc-label-wrong');
        if (typeof hlShow === 'function') setTimeout(() => { if (S) hlShow(item.loc); }, 0);
        if (answer && typeof map !== 'undefined' && map && !map.getBounds().pad(-0.1).contains(answer.getLatLng())) {
            fitTo([item.loc, wrongLoc], map.getZoom());
        }
        banner({ phase: 'Not quite', title: `${nameOf(item.loc)} is the gold pin`, progress: 'It comes back soon' });
        if (typeof badInput === 'function') badInput(document.getElementById('rc-drill-banner'));
    }

    // Leitner update. A place only moves when it was asked this session.
    function applySchedule(s, reason) {
        const deck = readDeck(s.tour), now = Date.now();
        const rows = [];
        s.items.forEach(item => {
            if (!item.asked) return;
            const card = { box: 0, due: 0, lapses: 0, ...(deck[item.key] || {}) };
            let outcome;
            if (item.misses > 0) {
                card.box = 1; card.due = now; card.lapses = (card.lapses || 0) + 1; outcome = 'again';
            } else if (s.learned.has(item.key)) {
                card.box = Math.min(5, (card.box || 0) + 1);
                card.due = dayStart(now) + INTERVALS[card.box] * DAY;
                outcome = 'up';
            } else {
                // Asked and right, but the session ended before it was learned: keep it due.
                if (!card.box) card.box = 1;
                card.due = Math.min(card.due || now, now);
                outcome = 'same';
            }
            card.seen = now;
            deck[item.key] = card;
            rows.push({ key: item.key, loc: item.loc, misses: item.misses, confused: item.confused, firstRight: item.firstRight, box: card.box, due: card.due, outcome });
        });
        writeDeck(s.tour, deck);
        return { reason, tour: s.tour, elapsed: now - s.startedAt, total: s.items.size, rows, names: s.names };
    }

    function finish(reason, { stay = false } = {}) {
        if (!S) return;
        const s = S;
        clearMarks();
        S = null;
        removeBanner();
        if (typeof timerInterval !== 'undefined' && timerInterval) clearInterval(timerInterval);
        gameMode = s.savedGameMode;
        summary = applySchedule(s, reason);
        if (!stay) switchView('rapid-cram-view');
        render();
        if (!stay) showToast(reason === 'complete' ? 'Session complete. Your schedule is saved.' : 'Session ended. Places you answered are saved.', 'success');
    }

    // ---------- Screens ----------
    function syncInputs() {
        const set = (id, prop, value) => { const el = document.getElementById(id); if (el) el[prop] = value; };
        set('rc-tour', 'value', settings.tour);
        set('rc-count', 'value', String(settings.count));
        set('rc-chunk', 'value', String(settings.chunkSize));
        set('rc-weak', 'checked', settings.weak);
        set('rc-geo', 'checked', settings.geo);
    }

    function renderSetup() {
        setHidden('rc-setup', false);
        setHidden('rc-summary', true);
        syncInputs();
        const stats = deckStats(settings.tour);
        setText('rc-stat-due', stats.due);
        setText('rc-stat-new', stats.fresh);
        setText('rc-stat-learning', stats.learning);
        setText('rc-stat-known', stats.known);
        setText('rc-stat-long', stats.longTerm);
        setText('rc-due-badge', stats.total ? `${stats.due} due today` : '');
        if (!stats.total) return setText('rc-setup-note', 'This tour has no places yet. Pick another tour or add places first.');
        const pool = buildPool();
        if (!pool.length) return setText('rc-setup-note', settings.weak ? 'No weak spots yet. Turn off "Weak spots only" to learn new places.' : 'Nothing to study in this tour.');
        const reviews = pool.filter(p => p.review).length, fresh = pool.length - reviews;
        const blocks = Math.ceil(fresh / settings.chunkSize);
        const parts = [];
        if (reviews) parts.push(`review ${plural(reviews, 'place')} from memory`);
        if (fresh) parts.push(`learn ${plural(fresh, 'new place')} in ${plural(blocks, 'block')}`);
        let note = `This session: ${parts.join(', then ')}.`;
        if (!stats.due && stats.nextDue !== Infinity) note += ` Your next review is ${whenLabel(stats.nextDue)}.`;
        setText('rc-setup-note', note);
    }

    function renderSummary() {
        setHidden('rc-setup', true);
        setHidden('rc-summary', false);
        const sm = summary;
        setText('rc-summary-reason', sm.reason === 'complete' ? 'Session complete' : 'Ended early');
        const learned = sm.rows.filter(r => r.outcome === 'up').length;
        const firstRight = sm.rows.filter(r => r.firstRight).length;
        setText('rc-summary-mastered', `${learned}/${sm.total} learned`);
        setText('rc-summary-misses', `${firstRight}/${sm.rows.length} right first time`);
        setText('rc-summary-time', `${clock(sm.elapsed)} spent`);

        const buckets = new Map();
        sm.rows.forEach(r => {
            const label = r.outcome === 'up' ? whenLabel(r.due) : 'next session';
            buckets.set(label, (buckets.get(label) || 0) + 1);
        });
        const order = label => label === 'next session' ? 0 : label === 'tomorrow' ? 1 : Number(label.replace(/\D/g, '')) || 99;
        const parts = [...buckets.entries()].sort((a, b) => order(a[0]) - order(b[0])).map(([label, n]) => `${n} ${label}`);
        setText('rc-summary-next', parts.length ? `Coming back: ${parts.join(' · ')}.` : 'No places were answered, so nothing was scheduled.');

        const trouble = sm.rows.filter(r => r.misses > 0).sort((a, b) => b.misses - a.misses);
        const list = document.getElementById('rc-trouble-list');
        if (list) {
            if (!trouble.length) {
                const li = document.createElement('li');
                li.textContent = sm.rows.length ? 'None. Every place was found without a miss.' : 'None yet.';
                list.replaceChildren(li);
            } else {
                list.replaceChildren(...trouble.slice(0, 8).map((r, index) => troubleRow(r, index)));
            }
        }
        setText('rc-cheat-sheet', cheatSheet());
    }

    function confusedWith(row) {
        const top = Object.entries(row.confused || {}).sort((a, b) => b[1] - a[1])[0];
        if (!top) return '';
        const other = summary.names.get(top[0]);
        return other ? `mixed up with ${other}` : '';
    }

    function troubleRow(r, index) {
        const li = document.createElement('li');
        li.className = 'rc-trouble';
        const head = document.createElement('div');
        const name = document.createElement('strong');
        name.textContent = nameOf(r.loc);
        const meta = [`missed ${r.misses}×`, confusedWith(r)].filter(Boolean).join(' · ');
        head.append(name, document.createTextNode(` — ${meta}`));
        const label = document.createElement('label');
        label.htmlFor = `rc-note-${index}`;
        label.textContent = `Memory cue for ${nameOf(r.loc)}`;
        const input = document.createElement('textarea');
        input.id = `rc-note-${index}`;
        input.rows = 2;
        input.maxLength = 300;
        input.placeholder = 'A cue to help it stick. It shows on the map whenever you study or miss this place.';
        input.value = notes[r.key] || '';
        input.addEventListener('input', () => {
            notes[r.key] = input.value.slice(0, 300);
            writeJson(KEY_NOTES, notes);
            setText('rc-cheat-sheet', cheatSheet());
        });
        li.append(head, label, input);
        return li;
    }

    function cheatSheet() {
        if (!summary) return '';
        const tourName = summary.tour === 'custom' ? 'Private charts' : (summary.tour === 'twoyear' ? '2 Year' : '1 Year');
        const lines = [`Lodestone™ · ${tourName}`, ''];
        summary.rows.forEach((r, i) => {
            const detail = r.loc.region || r.loc.country || r.loc.category || '';
            const bits = [
                detail,
                r.misses ? `missed ${r.misses}×` : '',
                confusedWith(r),
                `next: ${r.outcome === 'up' ? whenLabel(r.due) : 'next session'}`,
                notes[r.key] ? `cue: ${notes[r.key]}` : ''
            ].filter(Boolean);
            lines.push(`${i + 1}. ${nameOf(r.loc)} — ${bits.join(' · ')}`);
        });
        return lines.join('\n');
    }

    function render() {
        if (summary && !S) return renderSummary();
        return renderSetup();
    }

    // ---------- Actions ----------
    window.rapidCramSetting = function (key, value) {
        if (key === 'tour') settings.tour = ['default', 'twoyear', 'custom'].includes(value) ? value : 'default';
        else if (key === 'count') settings.count = COUNTS.includes(Number(value)) ? Number(value) : defaults.count;
        else if (key === 'chunkSize') settings.chunkSize = BLOCKS.includes(Number(value)) ? Number(value) : defaults.chunkSize;
        else if (key === 'weak') settings.weak = !!value;
        else if (key === 'geo') settings.geo = !!value;
        writeJson(KEY_SETTINGS, settings);
        if (!S && !summary) renderSetup();
    };

    window.rapidCramStart = function () {
        if (S) return showToast('A session is already running.', 'info');
        const places = sourceList(settings.tour);
        if (!places.length) return showToast('This tour has no places yet.', 'error');
        const pool = buildPool();
        if (!pool.length) return showToast(settings.weak ? 'No weak spots yet. Turn off "Weak spots only".' : 'Nothing to study in this tour.', 'error');
        const items = new Map();
        pool.forEach(p => items.set(keyOf(p.loc), { key: keyOf(p.loc), loc: p.loc, review: p.review, asked: 0, correct: 0, misses: 0, firstRight: false, confused: {} }));
        S = {
            tour: settings.tour,
            places,
            names: new Map(places.map(loc => [keyOf(loc), nameOf(loc)])),
            items,
            reviews: pool.filter(p => p.review).map(p => keyOf(p.loc)),
            blocks: makeBlocks(pool.filter(p => !p.review).map(p => p.loc)),
            blockIndex: -1,
            phase: 'idle',
            round: [],
            studyKeys: [],
            counter: 0,
            current: null,
            lastKey: null,
            locked: false,
            learned: new Set(),
            markers: new Map(),
            labelled: new Set(),
            savedGameMode: typeof gameMode !== 'undefined' ? gameMode : 'identify',
            startedAt: Date.now()
        };
        summary = null;
        if (!launchMap()) {
            gameMode = S.savedGameMode;
            S = null;
            return showToast('The map could not load. Try again.', 'error');
        }
        nextPhase();
    };

    window.rapidCramReady = function () {
        if (!S || S.phase !== 'study') return;
        const keys = S.studyKeys.slice();
        const earlier = shuffle([...S.learned].filter(key => !keys.includes(key))).slice(0, 2);
        startRound('recall', shuffle(keys), earlier);
    };

    window.rapidCramReset = function () {
        summary = null;
        renderSetup();
        document.getElementById('rapid-cram-view')?.scrollTo?.(0, 0);
    };

    window.rapidCramCopy = function () {
        const text = cheatSheet();
        if (typeof window.clCopyText === 'function') return window.clCopyText(text, 'Cheat sheet copied.', 'Cheat sheet copied.');
        if (navigator.clipboard && navigator.clipboard.writeText) {
            return navigator.clipboard.writeText(text)
                .then(() => showToast('Cheat sheet copied.', 'success'))
                .catch(() => showToast('Copy failed. Select the text and copy it instead.', 'error'));
        }
        showToast('Copy failed. Select the text and copy it instead.', 'error');
    };

    // ---------- Hooks into the quiz map ----------
    const baseFindClick = window.findClick;
    window.findClick = function (marker, loc) {
        if (S) return onPinClick(marker, loc);
        return baseFindClick ? baseFindClick(marker, loc) : undefined;
    };

    const baseEndQuizEarly = window.endQuizEarly;
    window.endQuizEarly = function () {
        if (S) return finish('early');
        return baseEndQuizEarly ? baseEndQuizEarly() : undefined;
    };

    // Leaving the map mid-session saves what was answered.
    onViewChange(id => { if (S && id !== 'quiz-view') finish('early', { stay: true }); }, { before: true });
    onViewChange(id => { if (id === 'rapid-cram-view' && !S) render(); });
    window.addEventListener('hero-location-data-ready', () => { if (!S && !summary) renderSetup(); });
    window.addEventListener('hero-profile-changed', () => pullDecks());
    window.addEventListener('hero-auth-state', () => setTimeout(pullDecks, 1200));
    onViewChange(id => { if (id === 'rapid-cram-view' && !S) pullDecks(); });

    loadSettings();
    notes = readJson(KEY_NOTES, {});
    render();
})();
