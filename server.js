const express = require('express');
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const { processVideo } = require('./video_processor');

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