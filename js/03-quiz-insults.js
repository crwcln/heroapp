(function () {
    'use strict';
    const KEY = 'insultTone';
    const PUBLIC_KEY = 'hero_insult_tone';
    const ORDER = ['off', 'snarky', 'vulgar', 'extreme'];
    const LABELS = { off: 'Off', snarky: 'Snarky', vulgar: 'Vulgar', extreme: 'Extreme' };
    const TONES = {
        off: [],
        snarky: [
            "You're never passing this quiz at this rate.",
            'That was a guess wearing a fake moustache.',
            'Your GPS just filed a missing person report.',
            "You're not lost; you're just aggressively wrong.",
            'The map just scrolled past your dignity.',
            'That answer died on arrival. So will your grade.',
            'Even the hint button is embarrassed for you.',
            "That's not a wrong answer; that's a cry for help.",
            'Bold of you to click that with a straight face.',
            'You have the confidence of someone who skipped the entire chapter.',
            'The curriculum has entered witness protection.',
            'If confidence were points, you would be valedictorian.',
            'You are the reason hints have a union.',
            'Congratulations, you found a new way to be geographically illegal.',
            'Sweetie, that pin was nowhere near the plot.',
            'Your brain just returned to sender.'
        ],
        vulgar: [
            "You fucking idiot — you're never passing this quiz.",
            'What the fuck was that?',
            'You dumb son of a bitch, even the map gave up on you.',
            'That was so wrong it should be reported to HR.',
            'Holy shit, did you aim for the wrong continent on purpose?',
            'You absolute walnut, that pin was not even close.',
            'Fuck me, that was painful to watch.',
            "You've got the geographic instincts of a wet paper bag.",
            'That answer is a steaming pile of bullshit.',
            'No wonder the map is looking at you like that, you degenerate.',
            "If dumb were a country, you'd have just found the capital.",
            'You worthless little gremlin, try reading the question next time.',
            'That click was a crime against geography and common sense.',
            'Get the fuck out of here with that answer.',
            "You're a walking L and this quiz is your arrest record.",
            "Even the hint button just muttered `Jesus Christ.`"
        ],
        extreme: [
            'You absolute fucking disaster, even the answer key is embarrassed to be seen with you.',
            'That was so fucking wrong the map wants a restraining order.',
            'You planetary-grade dumbass, you just clicked the geographic equivalent of your own face.',
            'Congratulations, you achieved a perfect score in being insufferably wrong.',
            'The map just reported you to the geography police. Book yourself a lawyer, champ.',
            'You dumb motherfucker, that was never a possibility. Not even in a fever dream.',
            'If embarrassment had a delete key, you would have worn it out by now.',
            'That answer was a war crime against basic map literacy.',
            'You sick little goblin, did you spin the globe and pick with your eyes closed?',
            'Get the fuck out of the quiz before the other answers start laughing.',
            "You're a fucking embarrassment to every compass ever made.",
            'Even your shadow just shook its head and walked away.',
            'That click was so stupid it needs its own warning label.',
            'You have the brainpower of a damp cracker and the confidence of a dictator.',
            'The quiz is not hard; you are just spectacularly badly built.',
            'You absolute shitgibbon, you are never passing this quiz or any quiz.'
        ]
    };
    const LAST = { snarky: -1, vulgar: -1, extreme: -1 };
    let adminMax = 'off';
    let publicTone = 'off';
    window.quizInsultMode = 'off';

    function valid(tone) {
        const value = String(tone || 'off');
        return ORDER.indexOf(value) >= 0 ? value : 'off';
    }

    function label(tone) {
        return LABELS[valid(tone)];
    }

    function toneIndex(tone) {
        return ORDER.indexOf(valid(tone));
    }

    window.quizInsultToneAt = function quizInsultToneAt(index) {
        return ORDER[Math.max(0, Math.min(ORDER.length - 1, Number(index) || 0))];
    };

    window.quizInsultToneLabel = function quizInsultToneLabel(tone) {
        return label(tone);
    };

    function effective() {
        return ORDER[Math.min(ORDER.indexOf(valid(publicTone)), ORDER.indexOf(adminMax))];
    }

    function toneRef() {
        if (typeof db === 'undefined' || !db || typeof appId === 'undefined' || !appId) return null;
        return db.collection(`artifacts/${appId}/public/data/globalSettings`).doc('siteMode');
    }

    function setStatus(id, message, error) {
        const el = document.getElementById(id);
        if (!el) return;
        el.textContent = message;
        el.className = `text-xs mt-2 font-medium ${error ? 'text-rose-600 dark:text-rose-300' : 'text-slate-500'}`;
    }

    function sync() {
        window.quizInsultMode = effective();
        const adminSlider = document.getElementById('quiz-insult-tone');
        if (adminSlider) {
            adminSlider.value = String(toneIndex(adminMax));
            const adminLabel = document.getElementById('quiz-insult-tone-label');
            if (adminLabel) adminLabel.textContent = label(adminMax);
        }
        const publicSlider = document.getElementById('public-insult-tone');
        if (publicSlider) {
            const cap = toneIndex(adminMax);
            const shownTone = ORDER[Math.min(toneIndex(publicTone), cap)];
            publicSlider.max = String(cap);
            publicSlider.disabled = cap === 0;
            publicSlider.value = String(toneIndex(shownTone));
            const publicLabel = document.getElementById('public-insult-tone-label');
            if (publicLabel) publicLabel.textContent = label(shownTone);
        }
        if (document.getElementById('public-insult-status')) {
            const active = label(window.quizInsultMode);
            setStatus('public-insult-status', adminMax === 'off'
                ? 'Steward has quiz insults off. Public choices are locked.'
                : `Steward maximum: ${label(adminMax)}. Active tone: ${active}.`);
        }
    }

    function applyAdmin(mode) {
        adminMax = valid(mode);
        sync();
    }

    function applyPublic(mode, announce) {
        publicTone = valid(mode);
        try { localStorage.setItem(PUBLIC_KEY, publicTone); } catch (error) { /* storage unavailable */ }
        sync();
        if (announce && typeof showToast === 'function') {
            const active = label(window.quizInsultMode);
            showToast(active === label(publicTone) ? `Quiz insults set to ${active}.` : `Saved ${label(publicTone)}. Active tone stays ${active} under the steward cap.`, 'info');
        }
    }

    window.quizInsult = function quizInsult() {
        const tone = valid(window.quizInsultMode);
        const list = TONES[tone];
        if (!list.length) return '';
        let index = Math.floor(Math.random() * list.length);
        if (index === LAST[tone] && list.length > 1) index = (index + 1 + Math.floor(Math.random() * (list.length - 1))) % list.length;
        LAST[tone] = index;
        return list[index];
    };

    window.setPublicQuizInsultTone = function setPublicQuizInsultTone(mode) {
        applyPublic(mode, true);
    };

    window.saveQuizInsultTone = async function saveQuizInsultTone() {
        const slider = document.getElementById('quiz-insult-tone');
        if (!slider) return;
        const mode = valid(window.quizInsultToneAt(Number(slider.value)));
        const ref = toneRef();
        if (!ref) return setStatus('quiz-insult-tone-status', 'Settings are not connected yet.', true);
        try {
            await ref.set({ [KEY]: mode }, { merge: true });
            applyAdmin(mode);
            setStatus('quiz-insult-tone-status', mode === 'off' ? 'Quiz insults disabled globally.' : `Maximum tone set to ${label(mode)}. Visitors can choose up to this level.`);
        } catch (error) {
            setStatus('quiz-insult-tone-status', `Could not save tone (${(error && (error.code || error.message)) || 'error'}).`, true);
        }
    };

    function watch() {
        if (typeof document === 'undefined') return;
        const ref = toneRef();
        if (!ref) { setTimeout(watch, 500); return; }
        const read = snapshot => {
            const data = snapshot && typeof snapshot.data === 'function' ? (snapshot.data() || {}) : {};
            applyAdmin(data[KEY]);
        };
        if (typeof ref.onSnapshot === 'function') ref.onSnapshot(read, () => applyAdmin('off'));
        else if (typeof ref.get === 'function') ref.get().then(read).catch(() => applyAdmin('off'));
    }

    if (typeof document !== 'undefined') {
        try { publicTone = valid(localStorage.getItem(PUBLIC_KEY) || 'off'); } catch (error) { /* storage unavailable */ }
        sync();
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch, { once: true });
        else watch();
    }
})();
