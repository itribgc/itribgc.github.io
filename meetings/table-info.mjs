export function clearArchivedImages(meeting) {
  if (meeting.status !== '已結束') throw Error('請先結束例會，再清理桌圖。');
  for (const table of meeting.tables) delete table.image;
}

export function titles(table) {
  return table.games.map(game=>typeof game==='string'?game:[game.name,game.difficulty].filter(Boolean).join(' '));
}

export function gameText(table) {
  return titles(table).join(' ＋ ');
}

export function description(table) {
  return table.description ?? table.games.map(game => [
    game.minutes ? game.minutes + ' 分鐘' : '', game.note
  ].filter(Boolean).join(' · ')).filter(Boolean).join('\n');
}

export function checkMeetingSize(meeting) {
  if (new TextEncoder().encode(JSON.stringify(meeting)).length > 800000) {
    throw Error('本屆圖文容量已滿。請先移除部分桌圖或縮短簡介，再儲存。');
  }
}

export async function thumbnail(file,small=false) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) {
    throw Error('請選擇 10 MB 以內的 JPG、PNG 或 WebP 圖片。');
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    try { await img.decode(); } catch { throw Error('讀取圖片失敗。請重新選擇可開啟的 JPG 或 PNG 圖片。'); }
    const canvas = document.createElement('canvas');
    for (const side of (small?[320,256,208,160,128]:[720,512,360,240])) {
      const scale = Math.min(1, side / Math.max(img.width, img.height));
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      let data = canvas.toDataURL(small?'image/webp':'image/jpeg', small?0.73:0.76);
      if (small&&!data.startsWith('data:image/webp;')) data=canvas.toDataURL('image/jpeg',0.72);
      if (data.length <= (small?24000:64000)) return data;
    }
    throw Error('縮圖仍過大，請裁切圖片後再上傳。');
  } finally { URL.revokeObjectURL(url); }
}
