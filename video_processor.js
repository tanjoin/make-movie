const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');
const util = require('util');
const execPromise = util.promisify(exec);

const VOICEVOX_URL = 'http://127.0.0.1:50021';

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

async function generateVoice(text, filepath, speed) {
    const queryRes = await fetch(`${VOICEVOX_URL}/audio_query?text=${encodeURIComponent(text)}&speaker=3`, { method: 'POST' });
    const queryData = await queryRes.json();
    queryData.speedScale = speed;
    const synthRes = await fetch(`${VOICEVOX_URL}/synthesis?speaker=3`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(queryData)
    });
    fs.writeFileSync(filepath, Buffer.from(await synthRes.arrayBuffer()));
}

async function processVideo(jobId, workDir, outputDir, fileObj, subtitles, speed) {
    const videoPath = path.join(workDir, 'input' + path.extname(fileObj.originalname));
    fs.copyFileSync(fileObj.path, videoPath);

    let audioInputs = '', filterComplexAudio = '', srtContent = '';

    for (let i = 0; i < subtitles.length; i++) {
        const sub = subtitles[i];
        const wavPath = path.join(workDir, `voice_${i}.wav`);
        await generateVoice(sub.audioText || sub.subText, wavPath, speed);
        
        srtContent += `${i + 1}\n${formatSrtTime(sub.startTime)} --> ${formatSrtTime(sub.endTime)}\n${sub.subText}\n\n`;
        audioInputs += `-i "voice_${i}.wav" `;
        const delayMs = Math.floor(Number(sub.startTime) * 1000);
        filterComplexAudio += `[${i + 1}:a]atempo=${speed},adelay=${delayMs}|${delayMs}[a${i}];`;
    }

    fs.writeFileSync(path.join(workDir, 'subtitles.srt'), srtContent);
    const outputName = `output_${jobId}.mp4`;
    const cmd = `ffmpeg -i "${path.basename(videoPath)}" ${audioInputs} -filter_complex "${filterComplexAudio}${subtitles.map((_, i) => `[a${i}]`).join('')}amix=inputs=${subtitles.length}:normalize=0[a_out];[0:v]subtitles=subtitles.srt[v_out]" -map "[v_out]" -map "[a_out]" -c:v libx264 -preset ultrafast -c:a aac -y "${path.join(outputDir, outputName)}"`;
    
    await execPromise(cmd, { cwd: workDir });
    return outputName;
}

module.exports = { processVideo };