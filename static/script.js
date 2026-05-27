let xmlData = [];
let profiles = [];
let activeProfileIndex = -1;
let isTranslating = false;

const elXmlPath = document.getElementById('xml-path');
const elBtnLoad = document.getElementById('btn-load');
const elBtnSave = document.getElementById('btn-save');
const elTableBody = document.getElementById('table-body');
const elSearchFilter = document.getElementById('search-filter');
const elTypeFilter = document.getElementById('type-filter');
const elStatusOverlay = document.getElementById('status-overlay');
const elStatusText = document.getElementById('status-text');
const elProfileList = document.getElementById('profile-list');
const elBtnAddProfile = document.getElementById('btn-add-profile');
const elProfileEditor = document.getElementById('profile-editor');
const elProfKeyword = document.getElementById('prof-keyword');
const elProfPrompt = document.getElementById('prof-prompt');
const elProfDirection = document.getElementById('prof-direction');
const elBtnSaveProfile = document.getElementById('btn-save-profile');
const elBtnTranslateAll = document.getElementById('btn-translate-all');

function showStatus(msg) {
    elStatusText.innerText = msg.toUpperCase();
    elStatusOverlay.style.display = 'flex';
}
function hideStatus() {
    elStatusOverlay.style.display = 'none';
}

async function loadXml() {
    const path = elXmlPath.value.trim();
    if (!path) { alert('ENTER XML PATH'); return; }
    showStatus('LOADING XML...');
    try {
        const res = await fetch('/api/load', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ path })
        });
        const data = await res.json();
        if (data.error) { alert('ERROR: ' + data.error); }
        else { xmlData = data.strings; renderTable(); }
    } catch (err) { alert('REQUEST FAILED: ' + err); }
    hideStatus();
}

async function saveXml() {
    if (xmlData.length === 0) { alert('NO XML LOADED'); return; }
    const updates = [];
    document.querySelectorAll('.textarea-dest').forEach(ta => {
        const id = parseInt(ta.getAttribute('data-id'));
        const item = xmlData.find(x => x.id === id);
        if (item) { item.dest = ta.value; updates.push({ id, dest: ta.value }); }
    });
    showStatus('SAVING...');
    try {
        const res = await fetch('/api/save', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ updates })
        });
        const data = await res.json();
        if (data.error) alert('ERROR: ' + data.error);
        else alert('SAVED TO: ' + data.path);
    } catch (err) { alert('REQUEST FAILED: ' + err); }
    hideStatus();
}

function getVisibleIds() {
    const search = elSearchFilter.value.toLowerCase();
    const type = elTypeFilter.value;
    const ids = [];
    for (const item of xmlData) {
        if (type && !item.rec.includes(type)) continue;
        if (search && !item.edid.toLowerCase().includes(search) && !item.source.toLowerCase().includes(search)) continue;
        if (ids.length >= 200) break;
        ids.push(item.id);
    }
    return ids;
}

function renderTable() {
    elTableBody.innerHTML = '';
    const ids = getVisibleIds();
    for (const id of ids) {
        const item = xmlData.find(x => x.id === id);
        if (!item) continue;
        const tr = document.createElement('tr');
        tr.setAttribute('data-id', item.id);
        tr.innerHTML = `
            <td class="col-id">${item.id}</td>
            <td class="col-edid"><strong>${item.edid || ''}</strong><br><small>${item.rec || ''}</small></td>
            <td class="col-source">${item.source || ''}</td>
            <td class="col-dest"><textarea class="textarea-dest" data-id="${item.id}">${item.dest || ''}</textarea></td>
            <td class="col-action"><button onclick="translateSingleRow(${item.id})">TRANSLATE</button></td>
        `;
        elTableBody.appendChild(tr);
    }
}

function getApplicableProfile(edid) {
    const lower = (edid || '').toLowerCase();
    for (const p of profiles) {
        if (p.keyword && lower.includes(p.keyword.toLowerCase())) return p;
    }
    return null;
}

async function callTranslate(item) {
    const prof = getApplicableProfile(item.edid);
    const prompt = prof ? prof.prompt : '';
    const direction = prof ? prof.direction : 'en_to_jp';
    const res = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: item.source, prompt, direction })
    });
    const data = await res.json();
    if (data.success) return data.translated;
    throw new Error(data.error || 'unknown error');
}

async function translateSingleRow(id) {
    if (isTranslating) return;
    const item = xmlData.find(x => x.id === id);
    if (!item) return;
    const row = document.querySelector(`tr[data-id="${id}"]`);
    if (row) row.style.opacity = '0.4';
    isTranslating = true;
    try {
        const translated = await callTranslate(item);
        item.dest = translated;
        if (row) {
            const ta = row.querySelector('.textarea-dest');
            if (ta) ta.value = translated;
            row.style.opacity = '1';
        }
    } catch (err) {
        if (row) row.style.opacity = '1';
        alert('TRANSLATION ERROR: ' + err.message);
    } finally {
        isTranslating = false;
    }
}

async function translateAllVisible() {
    if (isTranslating) return;
    const ids = getVisibleIds();
    if (ids.length === 0) return;
    if (!confirm(`TRANSLATE ${ids.length} ROWS? THIS MAY TAKE A WHILE.`)) return;

    isTranslating = true;
    elBtnTranslateAll.disabled = true;

    for (let i = 0; i < ids.length; i++) {
        const id = ids[i];
        showStatus(`TRANSLATING ${i + 1} / ${ids.length}...`);
        const item = xmlData.find(x => x.id === id);
        if (!item) continue;
        const row = document.querySelector(`tr[data-id="${id}"]`);
        if (row) row.style.opacity = '0.4';
        try {
            const translated = await callTranslate(item);
            item.dest = translated;
            if (row) {
                const ta = row.querySelector('.textarea-dest');
                if (ta) ta.value = translated;
                row.style.opacity = '1';
            }
        } catch (err) {
            if (row) row.style.opacity = '1';
            console.error(`Row ${id} failed:`, err.message);
        }
    }

    isTranslating = false;
    elBtnTranslateAll.disabled = false;
    hideStatus();
}

// Profile UI
function renderProfiles() {
    elProfileList.innerHTML = '';
    profiles.forEach((p, idx) => {
        const div = document.createElement('div');
        div.className = 'profile-item' + (idx === activeProfileIndex ? ' active' : '');
        div.innerText = p.keyword || '(NEW PROFILE)';
        div.onclick = () => selectProfile(idx);
        elProfileList.appendChild(div);
    });
}

function selectProfile(idx) {
    activeProfileIndex = idx;
    renderProfiles();
    if (idx >= 0 && idx < profiles.length) {
        const p = profiles[idx];
        elProfKeyword.value = p.keyword || '';
        elProfPrompt.value = p.prompt || '';
        elProfDirection.value = p.direction || 'en_to_jp';
        elProfileEditor.style.display = 'flex';
    } else {
        elProfileEditor.style.display = 'none';
    }
}

elBtnAddProfile.addEventListener('click', () => {
    profiles.push({ keyword: '', prompt: '', direction: 'en_to_jp' });
    selectProfile(profiles.length - 1);
});

elBtnSaveProfile.addEventListener('click', () => {
    if (activeProfileIndex >= 0) {
        profiles[activeProfileIndex] = {
            keyword: elProfKeyword.value,
            prompt: elProfPrompt.value,
            direction: elProfDirection.value
        };
        renderProfiles();
    }
});

elBtnLoad.addEventListener('click', loadXml);
elBtnSave.addEventListener('click', saveXml);
elBtnTranslateAll.addEventListener('click', translateAllVisible);

elSearchFilter.addEventListener('input', () => {
    clearTimeout(window._searchTimer);
    window._searchTimer = setTimeout(renderTable, 300);
});
elTypeFilter.addEventListener('change', renderTable);

renderProfiles();
