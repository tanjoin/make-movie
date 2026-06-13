const list = document.getElementById('subtitlesList');
const preview = document.getElementById('preview');
const downloadLink = document.getElementById('downloadLink');
const resultArea = document.getElementById('resultArea');
const statusArea = document.getElementById('statusArea');

document.getElementById('addRowBtn').onclick = () => {
    const div = document.createElement('div');
    div.className = 'grid grid-cols-2 gap-3 border p-4 rounded-xl bg-gray-50';
    div.innerHTML = `
        <input placeholder="音声内容" class="audioText border p-2 rounded w-full">
        <input placeholder="字幕内容" class="subText border p-2 rounded w-full">
        <input placeholder="開始秒" class="start border p-2 rounded">
        <input placeholder="終了秒" class="end border p-2 rounded">
    `;
    list.appendChild(div);
};

document.getElementById('submitBtn').onclick = async () => {
    const formData = new FormData();
    formData.append('video', document.getElementById('videoFile').files[0]);
    const subs = Array.from(list.children).map(d => ({
        audioText: d.querySelector('.audioText').value,
        subText: d.querySelector('.subText').value,
        startTime: d.querySelector('.start').value,
        endTime: d.querySelector('.end').value
    }));
    formData.append('subtitles', JSON.stringify(subs));
    
    statusArea.classList.remove('hidden');
    const res = await fetch('/api/generate', { method: 'POST', body: formData });
    const data = await res.json();
    
    statusArea.classList.add('hidden');
    if (res.ok) {
        preview.src = data.downloadUrl;
        downloadLink.href = data.downloadUrl;
        resultArea.classList.remove('hidden');
    } else {
        alert("エラー: " + data.error);
    }
};