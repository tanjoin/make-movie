const express = require('express');
const multer = require('multer');
const fs = require('fs');
const path = require('path');

// 動画処理ロジックを読み込み
const { processVideo } = require('./video_processor');

const app = express();
const PORT = 50000;

// 作業用ディレクトリの作成
const uploadsDir = path.join(__dirname, 'uploads');
const outputDir = path.join(__dirname, 'output');

try {
    if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
    if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });
} catch (err) {
    console.error('初期ディレクトリの作成に失敗しました:', err);
    process.exit(1);
}

const upload = multer({ dest: 'uploads/' });

// フロントエンド(publicフォルダ)と出力(outputフォルダ)の静的配信設定
app.use(express.static('public'));
app.use('/output', express.static('output'));
app.use(express.json());

// 動画生成 API
app.post('/api/generate', upload.single('video'), async (req, res) => {
    if (!req.file) {
        return res.status(400).json({ error: '動画ファイルがアップロードされていません。' });
    }

    const jobId = Date.now().toString();
    const workDir = path.join(uploadsDir, jobId);
    
    try {
        if (!fs.existsSync(workDir)) fs.mkdirSync(workDir, { recursive: true });
        
        const subtitles = JSON.parse(req.body.subtitles || '[]');
        
        // 分離した動画処理関数を実行
        const outputVideoName = await processVideo(jobId, workDir, outputDir, req.file, subtitles);

        // 完了レスポンス
        res.json({ success: true, downloadUrl: `/output/${outputVideoName}` });
    } catch (err) {
        console.error('バックエンド処理エラー:', err);
        res.status(500).json({ error: err.message });
    }
});

// 未キャッチのエラーを拾う
process.on('uncaughtException', (err) => {
    console.error('予期せぬエラー:', err);
});

// サーバー起動
const server = app.listen(PORT, () => {
    console.log(`==================================================`);
    console.log(`ずんだもん動画メーカー サーバーが起動しました！`);
    console.log(`ブラウザで http://localhost:${PORT} を開いてください`);
    console.log(`サーバーを終了するには Ctrl+C を押してください`);
    console.log(`==================================================`);
});

// サーバーが正常に起動しているか確認用の出力
server.on('error', (e) => {
    console.error('サーバー起動エラー:', e);
});