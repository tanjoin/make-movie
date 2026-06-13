const express = require('express');
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const { processVideo, generateVoice } = require('./video_processor');

const app = express();
const PORT = process.env.PORT || 50000;

const uploadsDir = path.join(__dirname, 'uploads');
const outputDir = path.join(__dirname, 'output');

[uploadsDir, outputDir].forEach(dir => {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
});

const upload = multer({ dest: 'uploads/' });

app.use(express.static('public'));
app.use('/output', express.static('output'));
app.use(express.json());

app.post('/api/voice', async (req, res) => {
    try {
        const text = String(req.body.text || '').trim();
        const speed = Number(req.body.speed) || 1.0;
        const volume = Number.isFinite(Number(req.body.volume)) ? Number(req.body.volume) : 1.0;
        if (!text) return res.status(400).json({ error: '音声内容を入力してください' });

        const audioBuffer = await generateVoice(text, null, speed, volume);
        res.setHeader('Content-Type', 'audio/wav');
        res.send(audioBuffer);
    } catch (err) {
        console.error('音声生成エラー:', err);
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/generate', upload.single('video'), async (req, res) => {
    if (!req.file) return res.status(400).json({ error: '動画ファイルが選択されていません' });

    const jobId = Date.now().toString();
    const workDir = path.join(uploadsDir, jobId);
    
    try {
        fs.mkdirSync(workDir, { recursive: true });
        const subtitles = JSON.parse(req.body.subtitles || '[]');
        const speed = parseFloat(req.body.speed) || 1.0;
        
        const outputVideoName = await processVideo(jobId, workDir, outputDir, req.file, subtitles, speed);
        res.json({ success: true, downloadUrl: `/output/${outputVideoName}` });
    } catch (err) {
        console.error('バックエンド処理エラー:', err);
        res.status(500).json({ error: err.message });
    }
});

app.listen(PORT, () => {
    console.log(`サーバー起動中: http://localhost:${PORT}`);
});