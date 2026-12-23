// The original issues keep their permalinks. An edit in Firestore takes priority
// over these entries. Removed originals leave a marker so they stay removed.
// Firestore validates the original archive size for metadata-only edits.
// The current static file size is separate, including after a title edit.
export const originals=[
  {id:'20260206',title:'2026 年 02–06 月電子報',summary:'從迎新、愚人節魔王挑戰到保齡球與城市尋寶，一起回顧上半年的冒險。',
    pages:9,size:11862256,legacySize:22422445,path:'/newsletter-2026-02~06/',pdf:'/assets/newsletter/2026_02_06/2026-02~06.pdf'},
  {id:'20250508',title:'2025 年 05–08 月電子報',summary:'林園芳華城市謎案、花磚物語比賽，以及桌遊競賽心得分享。',
    pages:12,size:8029665,legacySize:20206471,path:'/newsletter-2025-05-08/',pdf:'/assets/newsletter/2025_05_08/2025-05~08.pdf'},
  {id:'20250304',title:'2025 年 03–04 月電子報',summary:'體驗日、迎新與勞動社畜主題日，還有城市尋寶和桌遊比賽預告。',
    pages:8,size:7866301,legacySize:17596281,path:'/newsletter-2025-03+04/',pdf:'/assets/newsletter/2025_03_04/2025-03+04.pdf'}
].map(o=>({...o,period:o.id,rev:0,file:'',cover:'/assets/newsletter/covers/'+o.id.slice(0,4)+'_'+o.id.slice(4,6)+'_'+o.id.slice(6)+'.webp'}));

export const original=id=>originals.find(item=>item.id===id);
export const validId=id=>typeof id==='string'&&(/^[A-Za-z0-9]{20}$/.test(id)||!!original(id));
export const issueLink=id=>original(id)?.path||(validId(id)?'/newsletter/read/?id='+id:'');
export const PART=720*1024,MAX_PARTS=64,MAX_BYTES=PART*MAX_PARTS,MAX_COVER=108000;
export const pad=n=>String(n).padStart(2,'0');
export function sizeText(bytes){
  if(bytes<1000000)return Math.max(1,Math.round(bytes/1000))+' KB';
  return (bytes/1000000).toFixed(2).replace(/\.?0+$/,'')+' MB';
}
export function periodKey(year,first,last=first){
  if(!/^(19|20)\d{2}$/.test(String(year))||![first,last].every(m=>/^(0?[1-9]|1[0-2])$/.test(String(m)))||+first>+last)
    throw Error('請確認出版年份與月份，結束月份不得早於開始月份。');
  return String(year)+pad(+first)+pad(+last);
}
export function monthLabel(key){
  const first=key.slice(4,6),last=key.slice(6,8);
  return key.slice(0,4)+' 年 '+first+(first===last?'':'–'+last)+' 月';
}
export const defaultTitle=key=>monthLabel(key)+'電子報';
export function periodFromFile(name){
  const normalized=name.normalize('NFKC');
  const match=normalized.match(/(?:^|\D)((?:19|20)\d{2})(0[1-9]|1[0-2])(0[1-9]|1[0-2])(?!\d)/)||
    normalized.match(/(?:^|\D)((?:19|20)\d{2})[\s年._/-]*(1[0-2]|0?[1-9])(?:\s*月?\s*[- _+~–—至]\s*(1[0-2]|0?[1-9]))?(?!\d)/);
  if(match)try{return periodKey(match[1],match[2],match[3]);}catch{}
  return '';
}
export function details(form){
  const title=form.title.trim(),summary=form.summary.trim();
  if(!title||title.length>80)throw Error('請輸入刊名，最多 80 字。');
  if(summary.length>150)throw Error('本期簡介最多 150 字。');
  return {period:periodKey(form.year,form.first,form.last),title,summary};
}
export function resolveIssue(id,data){
  if(!validId(id)||data?.removed)return null;
  const base=original(id);
  if(!data)return base||null;
  if(!data.file&&!base)return null;
  if(data.file)return {...data,id,path:issueLink(id),pdf:''};
  return {...data,id,path:base.path,pdf:base.pdf,cover:base.cover,size:base.size};
}
export function mergeIssues(docs){
  const map=new Map(originals.map(item=>[item.id,item]));
  for(const doc of docs){
    const record=resolveIssue(doc.id,doc.data());
    if(record)map.set(doc.id,record);
    else map.delete(doc.id);
  }
  return [...map.values()].sort((a,b)=>b.period.localeCompare(a.period)||
    (b.updatedAt?.seconds||0)-(a.updatedAt?.seconds||0)||a.id.localeCompare(b.id));
}
export function issueError(error){
  if(error?.code==='permission-denied')return '目前無法存取電子報，請確認登入身分與權限。';
  if(error?.code==='unavailable'||error?.code==='deadline-exceeded')return '連線暫時中斷，請確認網路後再試。';
  if(error?.code==='aborted')return '這一期剛被其他人更新，請重新載入後再編輯。';
  return error?.code?'操作未完成，請重新整理後再試。':error?.message||'無法讀取電子報。';
}
