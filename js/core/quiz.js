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
        popupWrap.innerHTML = `<div class="font-extrabold text-sm border-b border-slate-200 dark:border-slate-700 pb-1 mb-1">Identify Location</div>`;

        const searchWrap = document.createElement('div');
        searchWrap.className = 'relative';
        
        const input = document.createElement('input');
        input.type = 'text'; input.placeholder = 'Type the place name';
        input.setAttribute('aria-label', 'Place name');
        input.autocomplete = 'off'; input.spellcheck = false;
        input.setAttribute('autocapitalize', 'words'); input.setAttribute('autocorrect', 'off'); input.setAttribute('enterkeyhint', 'done');
        input.className = 'w-full p-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm bg-white dark:bg-slate-800 dark:text-white outline-none focus:ring-2 focus:ring-indigo-500';
        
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

        const populateList = (filterText = '') => {
            dropdownList.innerHTML = '';
            activeDropdownIndex = -1;
            const matches = activeQuizData.filter(d => norm(d.name).includes(norm(filterText)));
            
            if (matches.length === 0) {
                dropdownList.innerHTML = `<div class="p-2 text-xs text-center text-slate-500 italic">No matches</div>`;
            } else {
                matches.sort((a,b) => a.name.localeCompare(b.name)).forEach((m, index) => {
                    const item = document.createElement('div');
                    item.className = 'combo-item';
                    item.innerText = m.name;
                    item.dataset.id = m.id;
                    item.dataset.index = index;
                    
                    item.onclick = (e) => {
                        e.stopPropagation();
                        input.value = m.name;
                        input.dataset.selectedId = m.id;
                        dropdownList.classList.add('hidden');
                        setTimeout(() => btn.click(), 50); // Auto submit on click
                    };
                    dropdownList.appendChild(item);
                });
            }
        };

        const updateHighlight = () => {
            const items = dropdownList.querySelectorAll('.combo-item');
            items.forEach(el => el.classList.remove('bg-indigo-50', 'dark:bg-slate-700', 'text-indigo-600'));
            if (activeDropdownIndex >= 0 && items[activeDropdownIndex]) {
                items[activeDropdownIndex].classList.add('bg-indigo-50', 'dark:bg-slate-700', 'text-indigo-600');
                items[activeDropdownIndex].scrollIntoView({ block: 'nearest' });
            }
        };

        input.onfocus = () => { populateList(input.value); dropdownList.classList.remove('hidden'); positionDropdown(); };
        input.oninput = (e) => { populateList(e.target.value); dropdownList.classList.remove('hidden'); positionDropdown(); input.dataset.selectedId = ''; };
        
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
                } else if (input.dataset.selectedId) {
                    btn.click();
                } else if (items.length === 1) {
                    items[0].click();
                } else if (items.length > 0) {
                    items[0].click();
                }
            }
        };

        document.addEventListener('click', (e) => { if (!searchWrap.contains(e.target)) dropdownList.classList.add('hidden'); });

        searchWrap.appendChild(input); searchWrap.appendChild(dropdownList);
        popupWrap.appendChild(searchWrap);

        const btn = document.createElement('button');
        btn.className = 'w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-lg p-2 text-sm hidden'; // Hidden because Enter does it
        btn.innerText = 'Lock';
        popupWrap.appendChild(btn);

        const feedback = document.createElement('div');
        feedback.className = 'text-xs font-bold hidden text-center rounded-lg p-2';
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

        btn.onclick = () => {
            const selectedId = input.dataset.selectedId;
            if (!selectedId) return;

            if (selectedId === loc.id) {
                const mks = quizStats[loc.id].mistakes;
                points += mks === 0 ? 1000 : (mks === 1 ? 500 : 100);
                solvedCount++; quizStats[loc.id].solved = true;

                marker.setIcon(solvedIcon);
                updateScoreDisplay();
                document.getElementById('q-solved').innerText = solvedCount;
                
                marker.closePopup();
                marker.unbindPopup();
                marker.bindPopup(`<div class="font-black text-emerald-600 text-base text-center px-2 py-1">${loc.name}</div>`);

                if (solvedCount === activeQuizData.length) setTimeout(endQuizEarly, 1000);
            } else {
                quizStats[loc.id].mistakes++; badInput(input); recordMiss(loc.name);
                const insult = typeof quizInsult === 'function' ? quizInsult() : '';
                feedback.innerText = insult ? `Incorrect — ${insult}` : 'Incorrect';
                feedback.className = 'text-xs font-bold text-rose-700 bg-rose-100 text-center block rounded p-1 animate-bounce-short';
                input.value = ''; input.dataset.selectedId = '';
                setTimeout(() => feedback.classList.add('hidden'), 1500);
            }
        };

        // Pushes the map down automatically to prevent popup hiding under the header toolbar
        if (gameMode !== 'find') marker.bindPopup(popupWrap, { minWidth: 220, offset: [0, -10], autoPanPaddingTopLeft: [10, 90] });
        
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
    switchView('summary-view');
    fireConfetti();
}

function getSubmittedName() {
    const input = document.getElementById('submit-player-name');
    const name = String(input ? input.value : '').replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24) || 'Guest';
    if (input) input.value = name === 'Guest' ? '' : name;
    localStorage.setItem('hero_player_name', name);
    const profileName = document.getElementById('profile-name');
    if (profileName && !profileName.value.trim()) profileName.value = name === 'Guest' ? '' : name;
    return name;
}

function submitScore() {
    if(!db || !userId) return showToast("Offline mode.", "error");
    // Only the shared tour counts: custom quizzes have their own locations, so their scores aren't comparable.
    if (activeQuizMode !== 'default') return showToast("Custom quiz scores aren't posted to the leaderboard.", "info");
    const name = getSubmittedName();
    const perfect = activeQuizData.length > 0 && solvedCount === activeQuizData.length && Object.values(quizStats).every(q => q.solved && q.mistakes === 0 && q.hintsUsed.length === 0);
    const scoreRef = db.collection('artifacts').doc(appId).collection('public').doc('data').collection(QUIZZES[yearMode].lb).doc(userId);
    const payload = {
        userId, name, score: finalScore, time: Math.max(1, secondsElapsed), tour: QUIZZES[yearMode].label, perfect,
        timestamp: firebase.firestore.FieldValue.serverTimestamp()
    };
    scoreRef.get().then(snapshot => {
        const previous = snapshot.exists ? snapshot.data() : null;
        const better = !previous || finalScore > Number(previous.score) || (finalScore === Number(previous.score) && secondsElapsed < Number(previous.time));
        if (!better) {
            if (previous.name === name) return false;
            return scoreRef.update({ name, timestamp: firebase.firestore.FieldValue.serverTimestamp() }).then(() => false);
        }
        return scoreRef.set(payload).then(() => true);
    }).then(saved => {
        if (typeof window.appendProfileEntry === 'function') window.appendProfileEntry({ board: QUIZZES[yearMode].label, name, score: finalScore, time: secondsElapsed, perfect, hints: Object.values(quizStats).reduce((total, q) => total + q.hintsUsed.length, 0), at: Date.now() });
        if (typeof window.confirmLeaderboardName === 'function') window.confirmLeaderboardName(name, saved);
        else showToast(`Score saved for ${name}!`, 'success');
        if (!saved) return;
        window.dispatchEvent(new Event('hero-score-saved'));
        setTimeout(() => switchView('leaderboard-view'), 1000);
    }).catch(e => showToast(`Could not save score (${e.code || 'error'}).`, 'error'));
}

function fireConfetti() {
    const canvas = document.getElementById('confetti-canvas');
    canvas.classList.remove('hidden'); canvas.width = window.innerWidth; canvas.height = window.innerHeight;
    const ctx = canvas.getContext('2d'), pieces = [], colors = ['#4f46e5', '#10b981', '#f59e0b', '#ec4899'];
    for (let i = 0; i < 150; i++) pieces.push({ x: Math.random() * canvas.width, y: -canvas.height * Math.random(), size: Math.random() * 10 + 5, color: colors[Math.floor(Math.random() * colors.length)], speed: Math.random() * 5 + 3, angle: Math.random() * 360, spin: Math.random() * 0.2 - 0.1 });
    function animate() {
        if(canvas.classList.contains('hidden')) return;
        ctx.clearRect(0, 0, canvas.width, canvas.height); let active = false;
        pieces.forEach(p => { p.y += p.speed; p.angle += p.spin; if (p.y < canvas.height) active = true;
            ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.angle); ctx.fillStyle = p.color; ctx.fillRect(-p.size/2, -p.size/2, p.size, p.size); ctx.restore(); });
        if (active) requestAnimationFrame(animate); else canvas.classList.add('hidden');
    } animate();
}
