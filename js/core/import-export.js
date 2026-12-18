// ================= JSON IMPORT & EXPORT UTILS =================
function importJSON(type) {
    try {
        const textareaId = type === 'admin' ? 'json-import-admin' : 'json-import-user';
        const val = document.getElementById(textareaId).value;
        const arr = JSON.parse(val);
        
        const mapped = arr.map(a => ({ 
            id: 'loc_' + Math.random().toString(36).substr(2, 9), 
            name: a.name, 
            category: a.category || 'Imported',
            lat: parseFloat(a.lat), 
            lng: parseFloat(a.lng),
            ...(Array.isArray(a.aliases) ? { aliases: a.aliases.filter(x => typeof x === 'string' && x.trim()).map(x => x.trim()) } : {}),
            ...(typeof a.boundaryType === 'string' && a.boundaryType.trim() ? { boundaryType: a.boundaryType.trim() } : {}),
            ...(typeof a.region === 'string' && a.region.trim() ? { region: a.region.trim() } : {}),
            ...(a.year != null && a.year !== '' && Number.isInteger(Number(a.year)) ? { year: Number(a.year) } : {})
        }));

        if (type === 'admin') { 
            globalLocations.push(...mapped); 
            renderAdminList(); 
        } else { 
            customLocations.push(...mapped); 
            localStorage.setItem(QUIZZES[yearMode].custom, JSON.stringify(customLocations)); 
            renderUserCustomList(); 
        }
        
        showToast(type === 'admin'
            ? `Imported ${mapped.length} locations. Save the tour, then rebuild borders to check map matches.`
            : `Imported ${mapped.length} locations successfully!`, 'success');
        document.getElementById(textareaId).value = '';
    } catch(e) { 
        showToast('Invalid JSON format. Please check your syntax.', 'error'); 
    }
}

function copyAIPrompt() {
    const output = document.getElementById('ai-prompt-text');
    if (!output) return showToast('The prompt field is not available right now.', 'error');
    output.select();
    output.setSelectionRange(0, 99999);
    try {
        navigator.clipboard.writeText(output.value).then(() => {
            showToast('Prompt copied to clipboard!', 'success');
        }).catch(() => {
            document.execCommand("copy");
            showToast('Prompt copied! (Fallback)', 'success');
        });
    } catch (err) {
        document.execCommand("copy");
        showToast('Prompt copied! (Fallback)', 'success');
    }
}
