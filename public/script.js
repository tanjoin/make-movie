const list = document.getElementById('subtitlesList');
const preview = document.getElementById('preview');
const downloadLink = document.getElementById('downloadLink');
const resultArea = document.getElementById('resultArea');
const statusArea = document.getElementById('statusArea');
const subtitleOverlay = document.getElementById('subtitleOverlay');
const videoFileInput = document.getElementById('videoFile');
const jsonFileInput = document.getElementById('jsonFile');

let videoObjectUrl = '';
let voiceCache = new Map();
let audioTimers = [];
let activeAudios = [];
let isGeneratedVideo = false;

const defaultRow = {
    audioText: '',
    subText: '',
    startTime: '0',
    endTime: '2',
    speed: '1.2',
    volume: '2.5',
    fontSize: '24',
    fontColor: '#ffffff',
    outlineColor: '#000000',
    fontFamily: 'Hiragino Sans',
    fontStyle: 'normal'
};

function getRows() {
    return getRowElements().map(getRowData);
}

function getRowElements() {
    return Array.from(list.children);
}

function getRowData(row) {
    return {
        audioText: row.querySelector('.audioText').value,
        subText: row.querySelector('.subText').value,
        startTime: row.querySelector('.start').value,
        endTime: row.querySelector('.end').value,
        speed: row.querySelector('.speed').value,
        volume: row.querySelector('.volume').value,
        fontSize: row.querySelector('.fontSize').value,
        fontColor: row.querySelector('.fontColor').value,
        outlineColor: row.querySelector('.outlineColor').value,
        fontFamily: row.querySelector('.fontFamily').value,
        fontStyle: row.querySelector('.fontStyle').value
    };
}

function formatTimeValue(value) {
    return Number(value).toFixed(2).replace(/\.00$/, '');
}

function settingFromPreviousRow() {
    const rows = getRows();
    const previous = rows[rows.length - 1] || defaultRow;
    const previousStart = Number(previous.startTime) || 0;
    const previousEnd = Number(previous.endTime) || previousStart;
    const previousDuration = Math.max(0.1, previousEnd - previousStart || 3);
    const nextStart = rows.length ? previousEnd + 0.1 : Number(defaultRow.startTime);
    return {
        ...defaultRow,
        startTime: formatTimeValue(nextStart),
        endTime: formatTimeValue(nextStart + previousDuration),
        speed: previous.speed || defaultRow.speed,
        volume: previous.volume || defaultRow.volume,
        fontSize: previous.fontSize || defaultRow.fontSize,
        fontColor: previous.fontColor || defaultRow.fontColor,
        outlineColor: previous.outlineColor || defaultRow.outlineColor,
        fontFamily: previous.fontFamily || defaultRow.fontFamily,
        fontStyle: previous.fontStyle || defaultRow.fontStyle
    };
}

function addRow(data = settingFromPreviousRow()) {
    const row = document.createElement('div');
    row.className = 'grid grid-cols-2 lg:grid-cols-4 gap-3 border border-slate-200 p-4 rounded-lg bg-slate-50';
    row.innerHTML = `
        <label class="text-sm font-bold text-slate-700 col-span-2">音声内容<input value="${escapeHtml(data.audioText || '')}" class="audioText mt-1 border p-2 rounded w-full font-normal"></label>
        <label class="text-sm font-bold text-slate-700 col-span-2">字幕内容<input value="${escapeHtml(data.subText || '')}" class="subText mt-1 border p-2 rounded w-full font-normal"></label>
        <label class="text-sm font-bold text-slate-700">開始秒<input type="number" step="0.01" min="0" value="${escapeHtml(data.startTime || '0')}" class="start mt-1 border p-2 rounded w-full font-normal"></label>
        <label class="text-sm font-bold text-slate-700">終了秒<input type="number" step="0.01" min="0" value="${escapeHtml(data.endTime || '3')}" class="end mt-1 border p-2 rounded w-full font-normal"></label>
        <label class="text-sm font-bold text-slate-700">速度<input type="number" step="0.1" min="0.5" max="2" value="${escapeHtml(data.speed || '1.0')}" class="speed mt-1 border p-2 rounded w-full font-normal"></label>
        <label class="text-sm font-bold text-slate-700">音量<input type="number" step="0.1" min="0" max="3" value="${escapeHtml(data.volume || '1.0')}" class="volume mt-1 border p-2 rounded w-full font-normal"></label>
        <label class="text-sm font-bold text-slate-700">フォントサイズ<input type="number" step="1" min="12" value="${escapeHtml(data.fontSize || '42')}" class="fontSize mt-1 border p-2 rounded w-full font-normal"></label>
        <label class="text-sm font-bold text-slate-700">フォント色<input type="color" value="${escapeHtml(data.fontColor || '#ffffff')}" class="fontColor mt-1 border p-1 rounded w-full h-11"></label>
        <label class="text-sm font-bold text-slate-700">縁取り色<input type="color" value="${escapeHtml(data.outlineColor || '#000000')}" class="outlineColor mt-1 border p-1 rounded w-full h-11"></label>
        <label class="text-sm font-bold text-slate-700">フォントファミリー
            <select class="fontFamily mt-1 border p-2 rounded w-full font-normal">
                <option>Hiragino Sans</option>
                <option>Hiragino Mincho ProN</option>
                <option>Yu Gothic</option>
                <option>Yu Mincho</option>
                <option>Noto Sans CJK JP</option>
            </select>
        </label>
        <label class="text-sm font-bold text-slate-700">フォントスタイル
            <select class="fontStyle mt-1 border p-2 rounded w-full font-normal">
                <option value="normal">通常</option>
                <option value="bold">太字</option>
                <option value="italic">斜体</option>
                <option value="bold italic">太字斜体</option>
            </select>
        </label>
        <button type="button" class="removeRow self-end py-2 bg-white hover:bg-red-50 text-red-600 border border-red-100 rounded font-bold">削除</button>
    `;
    row.querySelector('.fontFamily').value = data.fontFamily || defaultRow.fontFamily;
    row.querySelector('.fontStyle').value = data.fontStyle || defaultRow.fontStyle;
    row.querySelector('.removeRow').onclick = () => {
        row.remove();
        updateSubtitleOverlay();
        resetPreviewAudio();
        adjustFollowingRows(0);
    };
    row.querySelectorAll('input, select').forEach(input => {
        input.addEventListener('input', () => {
            updateSubtitleOverlay();
            resetPreviewAudio();
            handleRowInput(row, input);
        });
    });
    list.appendChild(row);
}

function handleRowInput(row, input) {
    if (input.classList.contains('start')) {
        applyDurationToRow(row);
        adjustFollowingRows(getRowElements().indexOf(row) + 1);
        return;
    }
    if (input.classList.contains('end')) {
        rememberRowDuration(row);
        adjustFollowingRows(getRowElements().indexOf(row) + 1);
        return;
    }
    if (input.classList.contains('audioText') || input.classList.contains('subText') || input.classList.contains('speed') || input.classList.contains('volume')) {
        queueRowTimingUpdate(row);
    }
}

function rememberRowDuration(row) {
    const data = getRowData(row);
    const duration = Number(data.endTime) - Number(data.startTime);
    if (Number.isFinite(duration) && duration > 0) row.dataset.audioDuration = String(duration);
}

function applyDurationToRow(row) {
    const duration = Number(row.dataset.audioDuration);
    if (!Number.isFinite(duration) || duration <= 0) return;
    const startTime = Number(row.querySelector('.start').value) || 0;
    row.querySelector('.end').value = formatTimeValue(startTime + duration);
}

function adjustFollowingRows(startIndex) {
    const rows = getRowElements();
    for (let index = Math.max(1, startIndex); index < rows.length; index++) {
        const previousData = getRowData(rows[index - 1]);
        const currentData = getRowData(rows[index]);
        const previousEnd = Number(previousData.endTime) || 0;
        const currentStart = Number(currentData.startTime) || 0;
        const currentEnd = Number(currentData.endTime) || currentStart;
        const currentDuration = Number(rows[index].dataset.audioDuration) || Math.max(0.1, currentEnd - currentStart || 2);
        const nextStart = previousEnd + 0.1;
        rows[index].querySelector('.start').value = formatTimeValue(nextStart);
        rows[index].querySelector('.end').value = formatTimeValue(nextStart + currentDuration);
    }
}

function queueRowTimingUpdate(row) {
    clearTimeout(row.timingTimerId);
    row.timingTimerId = setTimeout(() => updateRowTimingFromVoice(row), 600);
}

async function updateRowTimingFromVoice(row) {
    const rowData = getRowData(row);
    const text = (rowData.audioText || rowData.subText || '').trim();
    if (!text) return;

    const cacheKey = getVoiceCacheKey(rowData);
    row.dataset.voiceTimingKey = cacheKey;
    try {
        const voiceUrl = await getVoiceUrl(rowData);
        const duration = await getAudioDuration(voiceUrl);
        if (row.dataset.voiceTimingKey !== cacheKey || !Number.isFinite(duration) || duration <= 0) return;

        row.dataset.audioDuration = String(duration);
        applyDurationToRow(row);
        adjustFollowingRows(getRowElements().indexOf(row) + 1);
        updateSubtitleOverlay();
        resetPreviewAudio();
    } catch (error) {
        console.warn('音声の長さ取得に失敗しました:', error);
    }
}

async function updateAllTimingsFromVoice() {
    for (const row of getRowElements()) {
        await updateRowTimingFromVoice(row);
    }
}

function getAudioDuration(url) {
    return new Promise(resolve => {
        const audio = new Audio(url);
        audio.preload = 'metadata';
        audio.onloadedmetadata = () => resolve(audio.duration);
        audio.onerror = () => resolve(0);
    });
}

function escapeHtml(value) {
    return String(value).replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char]));
}

function showSelectedVideo() {
    const file = videoFileInput.files[0];
    if (!file) return;
    if (videoObjectUrl) URL.revokeObjectURL(videoObjectUrl);
    videoObjectUrl = URL.createObjectURL(file);
    isGeneratedVideo = false;
    preview.src = videoObjectUrl;
    downloadLink.classList.add('hidden');
    resultArea.classList.remove('hidden');
    resetPreviewAudio();
}

function updateSubtitleOverlay() {
    if (isGeneratedVideo) {
        subtitleOverlay.textContent = '';
        return;
    }
    const currentTime = preview.currentTime || 0;
    const row = getRows().find(item => currentTime >= Number(item.startTime) && currentTime <= Number(item.endTime));
    if (!row) {
        subtitleOverlay.textContent = '';
        return;
    }
    subtitleOverlay.textContent = row.subText;
    subtitleOverlay.style.fontSize = `${Number(row.fontSize) || 42}px`;
    subtitleOverlay.style.color = row.fontColor || '#ffffff';
    subtitleOverlay.style.fontFamily = row.fontFamily || 'Hiragino Sans';
    subtitleOverlay.style.fontWeight = row.fontStyle.includes('bold') ? '800' : '700';
    subtitleOverlay.style.fontStyle = row.fontStyle.includes('italic') ? 'italic' : 'normal';
    subtitleOverlay.style.webkitTextStroke = `2px ${row.outlineColor || '#000000'}`;
    subtitleOverlay.style.paintOrder = 'stroke fill';
    subtitleOverlay.style.textShadow = `0 2px 6px ${row.outlineColor || '#000000'}`;
}

function resetPreviewAudio() {
    audioTimers.forEach(timerId => clearTimeout(timerId));
    activeAudios.forEach(audio => {
        audio.pause();
        audio.currentTime = 0;
    });
    audioTimers = [];
    activeAudios = [];
}

async function getVoiceUrl(row) {
    const text = (row.audioText || row.subText || '').trim();
    if (!text) return '';
    const cacheKey = getVoiceCacheKey(row);
    if (voiceCache.has(cacheKey)) return voiceCache.get(cacheKey);

    const response = await fetch('/api/voice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            text,
            speed: Number(row.speed) || 1.0,
            volume: Number.isFinite(Number(row.volume)) ? Number(row.volume) : 1.0
        })
    });
    if (!response.ok) throw new Error('プレビュー音声の生成に失敗しました');
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    voiceCache.set(cacheKey, url);
    return url;
}

function getVoiceCacheKey(row) {
    const text = (row.audioText || row.subText || '').trim();
    return JSON.stringify({ text, speed: row.speed || defaultRow.speed, volume: row.volume || defaultRow.volume });
}

async function schedulePreviewAudio() {
    if (isGeneratedVideo) return;
    resetPreviewAudio();
    const currentTime = preview.currentTime || 0;
    const rows = getRows().filter(row => Number(row.endTime) > currentTime);
    for (const row of rows) {
        const startTime = Number(row.startTime) || 0;
        if (startTime < currentTime) continue;
        const voiceUrl = await getVoiceUrl(row);
        if (!voiceUrl || preview.paused) return;
        const timerId = setTimeout(() => {
            if (preview.paused || isGeneratedVideo) return;
            const audio = new Audio(voiceUrl);
            activeAudios.push(audio);
            audio.play().catch(() => {});
        }, Math.max(0, (startTime - preview.currentTime) * 1000));
        audioTimers.push(timerId);
    }
}

document.getElementById('addRowBtn').onclick = () => {
    addRow();
};

videoFileInput.onchange = showSelectedVideo;
preview.addEventListener('timeupdate', updateSubtitleOverlay);
preview.addEventListener('play', schedulePreviewAudio);
preview.addEventListener('pause', resetPreviewAudio);
preview.addEventListener('seeked', () => {
    updateSubtitleOverlay();
    if (!preview.paused) schedulePreviewAudio();
});

document.getElementById('refreshPreviewBtn').onclick = async () => {
    voiceCache.forEach(url => URL.revokeObjectURL(url));
    voiceCache = new Map();
    await updateAllTimingsFromVoice();
    if (!preview.paused) schedulePreviewAudio();
};

document.getElementById('importBtn').onclick = () => jsonFileInput.click();
jsonFileInput.onchange = async () => {
    const file = jsonFileInput.files[0];
    if (!file) return;
    const importedRows = JSON.parse(await file.text());
    list.innerHTML = '';
    importedRows.forEach(row => addRow({ ...defaultRow, ...row }));
    updateSubtitleOverlay();
    updateAllTimingsFromVoice();
};

document.getElementById('exportBtn').onclick = () => {
    const blob = new Blob([JSON.stringify(getRows(), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'zundamon_subtitles.json';
    link.click();
    URL.revokeObjectURL(url);
};

document.getElementById('submitBtn').onclick = async () => {
    const videoFile = videoFileInput.files[0];
    if (!videoFile) {
        alert('動画ファイルを選択してください');
        return;
    }

    statusArea.classList.remove('hidden');
    await updateAllTimingsFromVoice();

    const formData = new FormData();
    formData.append('video', videoFile);
    formData.append('subtitles', JSON.stringify(getRows()));

    const res = await fetch('/api/generate', { method: 'POST', body: formData });
    const data = await res.json();
    
    statusArea.classList.add('hidden');
    if (res.ok) {
        resetPreviewAudio();
        isGeneratedVideo = true;
        subtitleOverlay.textContent = '';
        preview.src = data.downloadUrl;
        downloadLink.href = data.downloadUrl;
        downloadLink.classList.remove('hidden');
        resultArea.classList.remove('hidden');
    } else {
        alert("エラー: " + data.error);
    }
};

addRow(defaultRow);