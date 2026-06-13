const subtitlesList = document.getElementById('subtitlesList');
const addRowBtn = document.getElementById('addRowBtn');
const form = document.getElementById('videoForm');
const statusArea = document.getElementById('statusArea');
const resultArea = document.getElementById('resultArea');
const downloadLink = document.getElementById('downloadLink');

// セリフ入力行を追加する関数
function addRow(text = '', startTime = '0.000', endTime = '3.000') {
    const row = document.createElement('div');
    row.className = 'flex items-center space-x-3 bg-white p-3 rounded-lg border border-gray-200 shadow-sm';
    row.innerHTML = 
        '<div class="flex-1">' +
            '<input type="text" placeholder="セリフを入力 (例: ずんだもんなのだ)" value="' + text + '" required class="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-green-500 focus:outline-none">' +
        '</div>' +
        '<div class="flex items-center space-x-2 bg-gray-50 p-1.5 rounded-md border border-gray-100">' +
            '<div class="flex flex-col">' +
                '<span class="text-[10px] text-gray-500 font-bold ml-1">開始 (秒)</span>' +
                '<input type="number" step="0.001" placeholder="0.000" value="' + startTime + '" required class="w-20 px-2 py-1 border border-gray-300 rounded-md focus:ring-2 focus:ring-green-500 focus:outline-none text-sm text-right">' +
            '</div>' +
            '<span class="text-gray-400 font-bold mt-4">〜</span>' +
            '<div class="flex flex-col">' +
                '<span class="text-[10px] text-gray-500 font-bold ml-1">終了 (秒)</span>' +
                '<input type="number" step="0.001" placeholder="3.000" value="' + endTime + '" required class="w-20 px-2 py-1 border border-gray-300 rounded-md focus:ring-2 focus:ring-green-500 focus:outline-none text-sm text-right">' +
            '</div>' +
        '</div>' +
        '<button type="button" class="text-red-400 hover:text-red-600 hover:bg-red-50 p-2 rounded-md transition remove-btn" title="削除">' +
            '<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg>' +
        '</button>';
    row.querySelector('.remove-btn').addEventListener('click', () => {
        if(subtitlesList.children.length > 1) row.remove();
    });
    subtitlesList.appendChild(row);
}

addRowBtn.addEventListener('click', () => addRow());
// 初期行を1つ追加
addRow('ずんだもんなのだ', '0.500', '3.500');

form.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const fileInput = document.getElementById('videoFile');
    if (!fileInput.files[0]) return alert('動画を選択してください。');

    const rows = subtitlesList.children;
    const subtitles = [];
    for (const row of rows) {
        const inputs = row.querySelectorAll('input');
        subtitles.push({
            text: inputs[0].value,
            // 入力された数値を文字列のまま送信し、サーバー側で丸めずに処理
            startTime: inputs[1].value, 
            endTime: inputs[2].value
        });
    }

    const formData = new FormData();
    formData.append('video', fileInput.files[0]);
    formData.append('subtitles', JSON.stringify(subtitles));

    statusArea.classList.remove('hidden');
    resultArea.classList.add('hidden');
    document.getElementById('submitBtn').disabled = true;
    document.getElementById('submitBtn').classList.add('opacity-50');

    try {
        const res = await fetch('/api/generate', {
            method: 'POST',
            body: formData
        });
        const data = await res.json();
        
        if (!res.ok) throw new Error(data.error || '不明なエラーが発生しました');

        downloadLink.href = data.downloadUrl;
        resultArea.classList.remove('hidden');
        
    } catch (err) {
        alert('エラー: ' + err.message);
    } finally {
        statusArea.classList.add('hidden');
        document.getElementById('submitBtn').disabled = false;
        document.getElementById('submitBtn').classList.remove('opacity-50');
    }
});