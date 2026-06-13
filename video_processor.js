const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');
const util = require('util');
const execPromise = util.promisify(exec);

const VOICEVOX_URL = 'http://127.0.0.1:50021';

function normalizeRow(row) {
    return {
        audioText: String(row.audioText || row.subText || '').trim(),
        subText: String(row.subText || row.audioText || '').trim(),
        startTime: String(row.startTime || '0'),
        endTime: String(row.endTime || '0'),
        speed: Number(row.speed) || 1.0,
        volume: Number.isFinite(Number(row.volume)) ? Number(row.volume) : 1.0,
        fontSize: Number(row.fontSize) || 42,
        fontColor: String(row.fontColor || '#ffffff'),
        outlineColor: String(row.outlineColor || '#000000'),
        fontFamily: String(row.fontFamily || 'Hiragino Sans'),
        fontStyle: String(row.fontStyle || 'normal')
    };
}

function escapeAssText(text) {
    return String(text)
        .replace(/\\/g, '\\\\')
        .replace(/\{/g, '\\{')
        .replace(/\}/g, '\\}')
        .replace(/\r?\n/g, '\\N');
}

function escapeAssValue(value) {
    return String(value).replace(/[{},]/g, '');
}

function formatAssTime(timeStr) {
    const timeNum = Number(timeStr) || 0;
    const hours = Math.floor(timeNum / 3600);
    const minutes = Math.floor((timeNum % 3600) / 60);
    const seconds = Math.floor(timeNum % 60);
    const centiseconds = Math.floor((timeNum - Math.floor(timeNum)) * 100);
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(centiseconds).padStart(2, '0')}`;
}

function htmlColorToAss(color) {
    const match = String(color).trim().match(/^#?([0-9a-f]{6})$/i);
    if (!match) return '&H00FFFFFF';
    const hex = match[1];
    const red = hex.substring(0, 2);
    const green = hex.substring(2, 4);
    const blue = hex.substring(4, 6);
    return `&H00${blue}${green}${red}`.toUpperCase();
}

function buildAssContent(rows) {
    const events = rows.map(row => {
        const bold = row.fontStyle.includes('bold') ? '\\b1' : '\\b0';
        const italic = row.fontStyle.includes('italic') ? '\\i1' : '\\i0';
        const style = `{\\fn${escapeAssValue(row.fontFamily)}\\fs${row.fontSize}\\c${htmlColorToAss(row.fontColor)}\\3c${htmlColorToAss(row.outlineColor)}\\bord3${bold}${italic}}`;
        return `Dialogue: 0,${formatAssTime(row.startTime)},${formatAssTime(row.endTime)},Default,,0,0,36,,${style}${escapeAssText(row.subText)}`;
    }).join('\n');

    return `[Script Info]
ScriptType: v4.00+
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Hiragino Sans,42,&H00FFFFFF,&H00FFFFFF,&H00000000,&H64000000,0,0,0,0,100,100,0,0,1,2,0,2,24,24,36,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${events}
`;
}

// 数値を勝手に省略・四捨五入せず、入力された文字列ベースで SRT の時間形式に変換
function formatSrtTime(timeStr) {
    const timeNum = Number(timeStr);
    const hours = Math.floor(timeNum / 3600);
    const minutes = Math.floor((timeNum % 3600) / 60);
    const seconds = Math.floor(timeNum % 60);
    const msStr = timeStr.toString().includes('.') 
        ? timeStr.toString().split('.')[1].padEnd(3, '0').substring(0, 3) 
        : "000";
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')},${msStr}`;
}

async function generateVoice(text, filepath, speed, volume = 1.0) {
    const queryRes = await fetch(`${VOICEVOX_URL}/audio_query?text=${encodeURIComponent(text)}&speaker=3`, { method: 'POST' });
    if (!queryRes.ok) throw new Error('VOICEVOXの音声クエリ作成に失敗しました');
    const queryData = await queryRes.json();
    queryData.speedScale = speed;
    queryData.volumeScale = volume;
    const synthRes = await fetch(`${VOICEVOX_URL}/synthesis?speaker=3`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(queryData)
    });
    if (!synthRes.ok) throw new Error('VOICEVOXの音声合成に失敗しました');
    const audioBuffer = Buffer.from(await synthRes.arrayBuffer());
    if (filepath) fs.writeFileSync(filepath, audioBuffer);
    return audioBuffer;
}

async function processVideo(jobId, workDir, outputDir, fileObj, subtitles, speed) {
    const videoPath = path.join(workDir, 'input' + path.extname(fileObj.originalname));
    fs.copyFileSync(fileObj.path, videoPath);

    const rows = subtitles.map(normalizeRow).filter(row => row.subText && Number(row.endTime) > Number(row.startTime));
    let audioInputs = '', filterComplexAudio = '';

    for (let i = 0; i < rows.length; i++) {
        const sub = rows[i];
        const wavPath = path.join(workDir, `voice_${i}.wav`);
        await generateVoice(sub.audioText || sub.subText, wavPath, sub.speed || speed, sub.volume);

        audioInputs += `-i "voice_${i}.wav" `;
        const delayMs = Math.floor(Number(sub.startTime) * 1000);
        filterComplexAudio += `[${i + 1}:a]adelay=${delayMs}|${delayMs}[a${i}];`;
    }

    fs.writeFileSync(path.join(workDir, 'subtitles.ass'), buildAssContent(rows));
    const outputName = `output_${jobId}.mp4`;
    const audioMix = rows.map((_, i) => `[a${i}]`).join('');
    const cmd = rows.length > 0
        ? `ffmpeg -i "${path.basename(videoPath)}" ${audioInputs} -filter_complex "${filterComplexAudio}${audioMix}amix=inputs=${rows.length}:normalize=0[a_out];[0:v]subtitles=subtitles.ass[v_out]" -map "[v_out]" -map "[a_out]" -c:v libx264 -preset ultrafast -c:a aac -y "${path.join(outputDir, outputName)}"`
        : `ffmpeg -i "${path.basename(videoPath)}" -c:v copy -c:a copy -y "${path.join(outputDir, outputName)}"`;
    
    await execPromise(cmd, { cwd: workDir });
    return outputName;
}

module.exports = { processVideo, generateVoice };