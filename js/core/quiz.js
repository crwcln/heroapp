// ================= QUIZ LOGIC =================
let activeQuizMode = 'default';
function startQuiz(mode) {
    activeQuizMode = mode === 'default' ? 'default' : 'custom';
    activeQuizData = mode === 'default' ? globalLocations : customLocations;
    if (activeQuizData.length === 0) return showToast("No locations to play!", "error");

    points = 0; hintPenalty = 0; solvedCount = 0; secondsElapsed = 0; quizStats = {};
    activeQuizData.forEach(loc => quizStats[loc.id] = { name: loc.name, mistakes: 0, solved: false, hintsUsed: [], hintPenalty: 0 });

    document.getElementById('q-score').innerText = '0';
    document.getElementById('q-solved').innerText = '0';
    document.getElementById('q-total').innerText = activeQuizData.length;
    updateScoreDisplay();
    
    switchView('quiz-view');
    initMap();
    
    if(timerInterval) clearInterval(timerInterval);
    timerInterval = setInterval(() => {
        secondsElapsed++;
        const m = String(Math.floor(secondsElapsed / 60)).padStart(2, '0');
        const s = String(secondsElapsed % 60).padStart(2, '0');
        document.getElementById('timer-display').innerText = `${m}:${s}`;
    }, 1000);
}

function toggleMapStyle() {
    if(!map) return;
    const next = HeroMap.cycleTileLayer(map, tileLayer, mapStyleIndex);
    tileLayer = next.layer;
    mapStyleIndex = next.index;
}

function initMap() {
    if (map) { map.remove(); map = null; }
    map = HeroMap.createMap('map-container');

    mapStyleIndex = 0;
    tileLayer = HeroMap.addTileLayer(map, 0);

    const icons = HeroMap.markerIcons();
    const unsolvedIcon = icons.unsolved;
    const solvedIcon = icons.solved;

    activeQuizData.forEach(loc => {
        const marker = L.marker([loc.lat, loc.lng], { icon: unsolvedIcon }).addTo(map);
        marker._loc = loc; hlBind(marker, loc);
        if (gameMode === 'find') marker.on('click', () => findClick(marker, loc));

        const popupWrap = document.createElement('div');
        popupWrap.className = 'w-56 font-sans flex flex-col gap-2 relative';
        popupWrap.innerHTML = `<div class="quiz-popup-title">Name this place</div>`;

        const searchWrap = document.createElement('div');
        searchWrap.className = 'relative';
        
        const input = document.createElement('input');
        input.type = 'text'; input.placeholder = 'Type the place name';
        input.setAttribute('aria-label', 'Place name');
        input.autocomplete = 'off'; input.spellcheck = false;
        input.setAttribute('autocapitalize', 'words'); input.setAttribute('autocorrect', 'off'); input.setAttribute('enterkeyhint', 'done');
        input.className = 'quiz-answer-input';
        
        const dropdownList = document.createElement('div');
        dropdownList.className = 'custom-combo-list hidden';

        let activeDropdownIndex = -1;

        const positionDropdown = () => {
            if (dropdownList.classList.contains('hidden')) return;
            const clip = searchWrap.closest('.leaflet-container') || document.documentElement;
            const clipRect = typeof quizVisibleBounds === 'function' && isMobile() ? quizVisibleBounds() : clip.getBoundingClientRect();
            const wrapRect = searchWrap.getBoundingClientRect();
            const below = clipRect.bottom - wrapRect.bottom - 8;
            const above = wrapRect.top - clipRect.top - 8;
            const openUp = below < 160 && above > below;
            const room = openUp ? above : below;
            const preferredMax = window.innerWidth <= 640 ? 170 : 150;
            dropdownList.classList.toggle('open-up', openUp);
            dropdownList.style.maxHeight = `${Math.max(0, Math.min(preferredMax, room))}px`;
        };

        // Suggestions appear only after two letters, so the list never turns recall into
        // picking from every name in the tour. Places already solved are left out.
        const populateList = (filterText = '') => {
            dropdownList.innerHTML = '';
            activeDropdownIndex = -1;
            const query = norm(filterText).trim();
            if (query.length < 2) {
                const tip = document.createElement('div');
                tip.className = 'combo-note';
                tip.textContent = 'Type at least 2 letters';
                dropdownList.appendChild(tip);
                return;
            }
            const matches = activeQuizData.filter(d => !(quizStats[d.id] && quizStats[d.id].solved) && norm(d.name).includes(query));
            
            if (matches.length === 0) {
                const none = document.createElement('div');
                none.className = 'combo-note';
                none.textContent = 'No matching places';
                dropdownList.appendChild(none);
            } else {
                matches.sort((a,b) => a.name.localeCompare(b.name)).forEach((m, index) => {
                    const item = document.createElement('div');
                    item.className = 'combo-item';
                    item.innerText = m.name;
                    item.dataset.id = m.id;
                    item.dataset.index = index;
                    
                    // Choosing a suggestion fills the box; Check (or Enter) submits, so a slip of the finger costs nothing.
                    item.onclick = (e) => {
                        e.stopPropagation();
                        input.value = m.name;
                        input.dataset.selectedId = m.id;
                        dropdownList.classList.add('hidden');
                        btn.disabled = false;
                        input.focus();
                    };
                    dropdownList.appendChild(item);
                });
            }
        };

        const updateHighlight = () => {
            const items = dropdownList.querySelectorAll('.combo-item');
            items.forEach(el => el.classList.remove('is-active'));
            if (activeDropdownIndex >= 0 && items[activeDropdownIndex]) {
                items[activeDropdownIndex].classList.add('is-active');
                items[activeDropdownIndex].scrollIntoView({ block: 'nearest' });
            }
        };

        input.onfocus = () => { populateList(input.value); dropdownList.classList.remove('hidden'); positionDropdown(); };
        input.oninput = (e) => { populateList(e.target.value); dropdownList.classList.remove('hidden'); positionDropdown(); input.dataset.selectedId = ''; btn.disabled = !exactMatch(); };
        // A fully typed name counts as a choice even without picking it from the list.
        const exactMatch = () => {
            const typed = norm(input.value).trim();
            return typed ? activeQuizData.find(d => !(quizStats[d.id] && quizStats[d.id].solved) && norm(d.name).trim() === typed) : null;
        };
        
        input.onkeydown = (e) => {
            const items = dropdownList.querySelectorAll('.combo-item');
            if (e.key === 'ArrowDown') {
                e.preventDefault();
                activeDropdownIndex = (activeDropdownIndex + 1) % items.length;
                updateHighlight();
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                activeDropdownIndex = (activeDropdownIndex - 1 + items.length) % items.length;
                updateHighlight();
            } else if (e.key === 'Enter') {
                e.preventDefault();
                if (!dropdownList.classList.contains('hidden') && activeDropdownIndex >= 0) {
                    items[activeDropdownIndex].click();
                } else if (input.dataset.selectedId || exactMatch()) {
                    btn.click();
                } else if (items.length === 1) {
                    items[0].click();
                }
            }
        };

        document.addEventListener('click', (e) => { if (!searchWrap.contains(e.target)) dropdownList.classList.add('hidden'); });

        searchWrap.appendChild(input); searchWrap.appendChild(dropdownList);
        popupWrap.appendChild(searchWrap);

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cm-btn go sm quiz-check';
        btn.textContent = 'Check';
        btn.disabled = true;
        popupWrap.appendChild(btn);

        const feedback = document.createElement('div');
        feedback.className = 'quiz-feedback hidden';
        feedback.setAttribute('role', 'status');
        feedback.setAttribute('aria-live', 'polite');
        popupWrap.appendChild(feedback);

        const hintPanel = document.createElement('div');
        hintPanel.className = 'quiz-hints';
        const hintMessage = document.createElement('div');
        hintMessage.className = 'quiz-hint-message';
        hintMessage.setAttribute('aria-live', 'polite');
        const regionHintButton = document.createElement('button');
        regionHintButton.type = 'button'; regionHintButton.className = 'quiz-hint-button';
        regionHintButton.textContent = 'Region hint -100 pts';
        const letterHintButton = document.createElement('button');
        letterHintButton.type = 'button'; letterHintButton.className = 'quiz-hint-button';
        letterHintButton.textContent = 'First letter -200 pts';
        const useHint = async (kind) => {
            const stat = quizStats[loc.id]; if (!stat || stat.solved) return;
            const field = kind === 'region' ? 'region' : 'letter';
            if (!stat.hintsUsed.includes(field)) {
                const cost = field === 'region' ? 100 : 200;
                stat.hintsUsed.push(field); stat.hintPenalty += cost; hintPenalty += cost; updateScoreDisplay();
            }
            if (field === 'region') regionHintButton.textContent = 'Region hint revealed';
            else letterHintButton.textContent = 'First letter revealed';
            const value = field === 'region'
                ? (typeof window.__heroRegionHint === 'function' ? await window.__heroRegionHint(loc) : '')
                : String(loc.name || '').trim().charAt(0).toLocaleUpperCase();
            hintMessage.textContent = field === 'region'
                ? (value ? `Region: ${value}` : 'Region hint unavailable; use the map position.')
                : `Starts with: ${value || '?'}`;
        };
        regionHintButton.onclick = (event) => { event.stopPropagation(); useHint('region'); };
        letterHintButton.onclick = (event) => { event.stopPropagation(); useHint('letter'); };
        const syncHintButtons = () => {
            const stat = quizStats[loc.id]; if (!stat) return;
            regionHintButton.textContent = stat.hintsUsed.includes('region') ? 'Region hint revealed' : 'Region hint -100 pts';
            letterHintButton.textContent = stat.hintsUsed.includes('letter') ? 'First letter revealed' : 'First letter -200 pts';
        };
        hintPanel.append(hintMessage, regionHintButton, letterHintButton);
        popupWrap.appendChild(hintPanel);

        const showSolvedLabel = (text, revealed) => {
            const label = document.createElement('div');
            label.className = revealed ? 'quiz-solved-label is-revealed' : 'quiz-solved-label';
            label.textContent = text;
            marker.bindPopup(label);
        };

        btn.onclick = () => {
            const match = input.dataset.selectedId ? null : exactMatch();
            const selectedId = input.dataset.selectedId || (match && match.id) || '';
            if (!selectedId) return;
            const stat = quizStats[loc.id];

            if (selectedId === loc.id) {
                const mks = stat.mistakes;
                points += mks === 0 ? 1000 : (mks === 1 ? 500 : 100);
                solvedCount++; stat.solved = true;

                marker.setIcon(solvedIcon);
                updateScoreDisplay();
                document.getElementById('q-solved').innerText = solvedCount;
                
                marker.closePopup();
                marker.unbindPopup();
                showSolvedLabel(loc.name, false);

                if (solvedCount === activeQuizData.length) setTimeout(endQuizEarly, 1000);
                return;
            }
            stat.mistakes++; badInput(input); recordMiss(loc.name);
            const guessed = activeQuizData.find(d => d.id === selectedId);
            const insult = typeof quizInsult === 'function' ? quizInsult() : '';
            if (stat.mistakes >= 2) {
                // Second miss: show the answer so the round teaches instead of becoming a guessing game.
                stat.solved = true; stat.revealed = true; solvedCount++;
                marker.setIcon(L.divIcon({ className: 'custom-div-icon', html: "<div class='marker-pin solved revealed'></div>", iconSize: [26, 26], iconAnchor: [13, 13] }));
                document.getElementById('q-solved').innerText = solvedCount;
                feedback.textContent = `This is ${loc.name}. It's marked for review.${insult ? ' ' + insult : ''}`;
                feedback.className = 'quiz-feedback is-reveal';
                input.disabled = true; btn.disabled = true;
                setTimeout(() => {
                    marker.closePopup(); marker.unbindPopup();
                    showSolvedLabel(loc.name, true);
                    if (solvedCount === activeQuizData.length) setTimeout(endQuizEarly, 600);
                }, 2600);
                return;
            }
            feedback.textContent = `Not ${guessed ? guessed.name : 'that one'}. One more try, then the answer is shown.${insult ? ' ' + insult : ''}`;
            feedback.className = 'quiz-feedback is-wrong';
            input.value = ''; input.dataset.selectedId = ''; btn.disabled = true;
            clearTimeout(feedback._t);
            feedback._t = setTimeout(() => feedback.classList.add('hidden'), 4000);
        };

        // Pushes the map down automatically to prevent popup hiding under the header toolbar
        if (gameMode !== 'find') marker.bindPopup(popupWrap, { minWidth: 220, offset: [0, -10], autoPanPaddingTopLeft: [10, 150] });
        
        // Auto focus input when dot is clicked
        marker.on('popupopen', () => { syncHintButtons(); setTimeout(() => { input.focus(); }, 50); mobileCenterMarker(marker); });
    });
}

let finalScore = 0;
function endQuizEarly() {
    clearInterval(timerInterval);
    const tb = Math.max(0, 10000 - (secondsElapsed * 10));
    finalScore = Math.max(0, points + tb - hintPenalty);
    document.getElementById('sum-final-score').innerText = finalScore.toLocaleString();
    renderRoundSummary();
    switchView('summary-view');
    if (activeQuizData.length && solvedCount === activeQuizData.length) fireConfetti();
}

// The end screen says what actually happened: how many places were placed, which ones
// need another look, and what to do next.
function renderRoundSummary() {
    const total = activeQuizData.length;
    const stats = Object.values(quizStats);
    const placed = stats.filter(q => q.solved && !q.revealed).length;
    const clean = stats.filter(q => q.solved && !q.revealed && q.mistakes === 0 && q.hintsUsed.length === 0).length;
    const complete = total > 0 && solvedCount === total;
    const set = (id, text) => { const el = document.getElementById(id); if (el) el.textContent = text; };
    if (complete && clean === total) { set('sum-kicker', 'Flawless'); set('sum-title', 'Victory Is Thine!'); }
    else if (complete) { set('sum-kicker', 'Round complete'); set('sum-title', 'Every Place Charted'); }
    else if (placed) { set('sum-kicker', 'Ended early'); set('sum-title', 'The Voyage Pauses'); }
    else { set('sum-kicker', 'Ended early'); set('sum-title', 'No Places Charted Yet'); }
    set('sum-line', `You placed ${placed} of ${total}${clean && clean !== placed ? `, ${clean} on the first try` : (clean && clean === placed && placed ? ', all on the first try' : '')}.`);

    const review = activeQuizData
        .map(loc => ({ loc, q: quizStats[loc.id] }))
        .filter(({ q }) => q && (!q.solved || q.revealed || q.mistakes > 0 || q.hintsUsed.length));
    const list = document.getElementById('sum-review-list');
    if (list) {
        list.replaceChildren(...review.slice(0, 24).map(({ loc, q }) => {
            const li = document.createElement('li');
            const name = document.createElement('strong');
            name.textContent = loc.name;
            const note = document.createElement('span');
            note.textContent = !q.solved ? 'not reached' : q.revealed ? 'answer shown' : q.mistakes ? `${q.mistakes} wrong ${q.mistakes === 1 ? 'try' : 'tries'}` : 'hint used';
            li.append(name, note);
            return li;
        }));
    }
    document.getElementById('sum-review')?.classList.toggle('hidden', !review.length);
    document.getElementById('sum-study-btn')?.classList.toggle('hidden', !review.some(({ q }) => q.solved));
    // Nothing placed means nothing worth posting.
    document.getElementById('submit-score-section')?.classList.toggle('hidden', !placed);
}

async function confirmQuitQuiz() {
    const left = Math.max(0, activeQuizData.length - solvedCount);
    const ok = await customConfirm({
        title: 'End this round?',
        message: left ? `${left} ${left === 1 ? 'place is' : 'places are'} still unplaced. Your score so far will be shown.` : 'Your score will be shown.',
        confirmText: 'End round',
        cancelText: 'Keep playing',
        danger: true
    });
    if (ok) endQuizEarly();
}

function playAgain() { startQuiz(activeQuizMode === 'custom' ? 'custom' : 'default'); }
function studyMissed() { switchView('rapid-cram-view'); }

function getSubmittedName() {
    const input = document.getElementById('submit-player-name');
    const name = String(input ? input.value : '').replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24) || 'Guest';
    if (input) input.value = name === 'Guest' ? '' : name;
    localStorage.setItem('hero_player_name', name);
    const profileName = document.getElementById('profile-name');
    if (profileName && !profileName.value.trim()) profileName.value = name === 'Guest' ? '' : name;
    return name;
}

// Scores that couldn't be sent (offline, or the connection dropped) wait in this browser
// and are sent when the connection returns, so a classroom Wi-Fi hiccup never loses a round.
const PENDING_SCORES_KEY = 'hero_pending_scores';
const readPendingScores = () => { try { const v = JSON.parse(localStorage.getItem(PENDING_SCORES_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
const writePendingScores = list => { try { list.length ? localStorage.setItem(PENDING_SCORES_KEY, JSON.stringify(list.slice(-5))) : localStorage.removeItem(PENDING_SCORES_KEY); } catch {} };
function queueScore(entry) {
    // Keep only the best pending score per board.
    const list = readPendingScores().filter(e => e.board !== entry.board || e.score > entry.score);
    if (!list.some(e => e.board === entry.board)) list.push(entry);
    writePendingScores(list);
}
const isNetworkError = e => !navigator.onLine || ['unavailable', 'deadline-exceeded', 'network-request-failed'].includes(e && e.code);

function sendScore(entry) {
    const scoreRef = db.collection('artifacts').doc(appId).collection('public').doc('data').collection(entry.board).doc(userId);
    const payload = {
        userId, name: entry.name, score: entry.score, time: entry.time, tour: entry.tour, perfect: entry.perfect,
        timestamp: firebase.firestore.FieldValue.serverTimestamp()
    };
    return scoreRef.get().then(snapshot => {
        const previous = snapshot.exists ? snapshot.data() : null;
        const better = !previous || entry.score > Number(previous.score) || (entry.score === Number(previous.score) && entry.time < Number(previous.time));
        if (!better) {
            if (previous.name === entry.name) return false;
            return scoreRef.update({ name: entry.name, timestamp: firebase.firestore.FieldValue.serverTimestamp() }).then(() => false);
        }
        return scoreRef.set(payload).then(() => true);
    });
}

function flushPendingScores() {
    if (!db || !userId || !navigator.onLine) return;
    const list = readPendingScores();
    if (!list.length) return;
    writePendingScores([]);
    list.reduce((chain, entry) => chain.then(() => sendScore(entry)
        .then(() => showToast(`Your saved ${entry.tour} score was sent.`, 'success'))
        .catch(e => { if (isNetworkError(e)) queueScore(entry); })), Promise.resolve());
}
window.addEventListener('online', () => setTimeout(flushPendingScores, 1500));
window.addEventListener('hero-auth-state', () => setTimeout(flushPendingScores, 2500));

function submitScore() {
    // Only the shared tour counts: custom quizzes have their own locations, so their scores aren't comparable.
    if (activeQuizMode !== 'default') return showToast("Custom quiz scores aren't posted to the leaderboard.", "info");
    const name = getSubmittedName();
    const perfect = activeQuizData.length > 0 && solvedCount === activeQuizData.length && Object.values(quizStats).every(q => q.solved && !q.revealed && q.mistakes === 0 && q.hintsUsed.length === 0);
    const entry = { board: QUIZZES[yearMode].lb, name, score: finalScore, time: Math.max(1, secondsElapsed), tour: QUIZZES[yearMode].label, perfect, at: Date.now() };
    const button = document.getElementById('submit-score-btn');
    if (!db || !userId || !navigator.onLine) {
        queueScore(entry);
        if (button) button.disabled = true;
        return showToast("You're offline. Your score is saved here and will be sent when you reconnect.", 'info');
    }
    sendScore(entry).then(saved => {
        if (typeof window.appendProfileEntry === 'function') window.appendProfileEntry({ board: entry.tour, name, score: finalScore, time: secondsElapsed, perfect, hints: Object.values(quizStats).reduce((total, q) => total + q.hintsUsed.length, 0), at: Date.now() });
        if (typeof window.confirmLeaderboardName === 'function') window.confirmLeaderboardName(name, saved);
        else showToast(`Score saved for ${name}!`, 'success');
        if (!saved) return;
        window.dispatchEvent(new Event('hero-score-saved'));
        setTimeout(() => switchView('leaderboard-view'), 1000);
    }).catch(e => {
        if (isNetworkError(e)) {
            queueScore(entry);
            return showToast('The connection dropped. Your score is saved here and will be sent when you reconnect.', 'info');
        }
        showToast(`Could not save score (${e.code || 'error'}).`, 'error');
    });
}

function fireConfetti() {
    if (document.documentElement.dataset.motion === 'off' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const canvas = document.getElementById('confetti-canvas');
    canvas.classList.remove('hidden'); canvas.width = window.innerWidth; canvas.height = window.innerHeight;
    const ctx = canvas.getContext('2d'), pieces = [], colors = (() => { const css = getComputedStyle(document.documentElement); return ['--sec', '--brand-500', '--brand-600', '--ink-500'].map(v => css.getPropertyValue(v).trim() || '#d4af37'); })();
    for (let i = 0; i < 150; i++) pieces.push({ x: Math.random() * canvas.width, y: -canvas.height * Math.random(), size: Math.random() * 10 + 5, color: colors[Math.floor(Math.random() * colors.length)], speed: Math.random() * 5 + 3, angle: Math.random() * 360, spin: Math.random() * 0.2 - 0.1 });
    function animate() {
        if(canvas.classList.contains('hidden')) return;
        ctx.clearRect(0, 0, canvas.width, canvas.height); let active = false;
        pieces.forEach(p => { p.y += p.speed; p.angle += p.spin; if (p.y < canvas.height) active = true;
            ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.angle); ctx.fillStyle = p.color; ctx.fillRect(-p.size/2, -p.size/2, p.size, p.size); ctx.restore(); });
        if (active) requestAnimationFrame(animate); else canvas.classList.add('hidden');
    } animate();
}
