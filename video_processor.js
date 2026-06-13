const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');
const util = require('util');
const execPromise = util.promisify(exec);

const VOICEVOX_URL = 'http://127.0.0.1:50021'; // VOICEVOXのデフォルトURL

// 数値を勝手に省略・四捨五入せず、入力された文字列ベースで SRT の時間形式 (HH:MM:SS,mmm) に変換する
function formatSrtTime(timeStr) {
    const timeNum = Number(timeStr);
    if (isNaN(timeNum)) return "00:00:00,000";

    const hours = Math.floor(timeNum / 3600);
    const minutes = Math.floor((timeNum % 3600) / 60);
    const seconds = Math.floor(timeNum % 60);
    
    // 小数点以下の取得（丸め誤差を防ぐため文字列処理）
    let msStr = "000";
    const strVal = timeStr.toString();
    if (strVal.includes('.')) {
        msStr = strVal.split('.')[1].padEnd(3, '0').substring(0, 3);
    }
    
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')},${msStr}`;
}

// VOICEVOX API を呼び出して音声を生成する
async function generateVoice(text, filepath) {
    try {
        // speaker=3 は「ずんだもん ノーマル」
        const queryRes = await fetch(`${VOICEVOX_URL}/audio_query?text=${encodeURIComponent(text)}&speaker=3`, {
            method: 'POST'
        });
        if (!queryRes.ok) throw new Error(`audio_query failed: ${queryRes.status}`);
        const queryData = await queryRes.json();

        const synthRes = await fetch(`${VOICEVOX_URL}/synthesis?speaker=3`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(queryData)
        });
        if (!synthRes.ok) throw new Error(`synthesis failed: ${synthRes.status}`);

        const arrayBuffer = await synthRes.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);
        fs.writeFileSync(filepath, buffer);
    } catch (err) {
        throw new Error(`VOICEVOX API エラー: VOICEVOXが起動しているか確認してください。(${err.message})`);
    }
}

// メインの動画処理関数
async function processVideo(jobId, workDir, outputDir, fileObj, subtitles) {
    const originalName = fileObj.originalname || 'unknown.mp4';
    const videoExt = path.extname(originalName) || '.mp4';
    const inputVideoName = `input${videoExt}`;
    const videoPath = path.join(workDir, inputVideoName);
    
    // 環境によって renameSync はエラーになりやすいため、コピーしてから削除するアプローチを採用
    fs.copyFileSync(fileObj.path, videoPath);
    fs.unlinkSync(fileObj.path);

    let srtContent = '';
    let audioInputs = '';
    let filterComplexAudio = '';

    // 1. 各セリフの音声(WAV)生成と SRT(字幕)作成
    for (let i = 0; i < subtitles.length; i++) {
        const sub = subtitles[i];
        const wavFileName = `voice_${i}.wav`;
        const wavPath = path.join(workDir, wavFileName);
        
        // VOICEVOX で音声生成
        await generateVoice(sub.text, wavPath);
        
        // SRT の追記
        srtContent += `${i + 1}\n`;
        srtContent += `${formatSrtTime(sub.startTime)} --> ${formatSrtTime(sub.endTime)}\n`;
        srtContent += `${sub.text}\n\n`;
        
        // FFmpeg の音声入力と遅延フィルタ（adelay）の構築
        audioInputs += `-i "${wavFileName}" `;
        // adelay はミリ秒指定
        const delayMs = Math.floor(Number(sub.startTime) * 1000); 
        filterComplexAudio += `[${i + 1}:a]adelay=${delayMs}|${delayMs}[a${i}];`;
    }

    const srtFileName = 'subtitles.srt';
    fs.writeFileSync(path.join(workDir, srtFileName), srtContent);

    // 2. FFmpeg コマンドの組み立て
    const outputVideoName = `output_${jobId}.mp4`;
    const outputPath = path.join(outputDir, outputVideoName);

    // 元動画の音声は消去し、ずんだもんの音声のみにする構成
    let command = `ffmpeg -i "${inputVideoName}" ${audioInputs} `;
    let filterComplex = '';

    if (subtitles.length > 0) {
        filterComplex += filterComplexAudio;
        
        // 複数の音声を一つにミックス
        if (subtitles.length > 1) {
            const amixInputs = subtitles.map((_, i) => `[a${i}]`).join('');
            filterComplex += `${amixInputs}amix=inputs=${subtitles.length}:normalize=0[a_out];`;
        } else {
            filterComplex += `[a0]anull[a_out];`; 
        }
        
        // 字幕フィルタ
        filterComplex += `[0:v]subtitles=${srtFileName}[v_out]`;
        
        command += `-filter_complex "${filterComplex}" -map "[v_out]" -map "[a_out]" `;
    } else {
        command += `-c copy `;
    }

    // エンコード設定 (H.264 / AAC)
    command += `-c:v libx264 -c:a aac -y "${outputPath}"`;

    // 3. FFmpegの実行
    await execPromise(command, { cwd: workDir });

    return outputVideoName;
}

module.exports = {
    processVideo
};