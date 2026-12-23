// Native pickers must be called while the user's click is still active.
export function csvText(rows){
 const quote=value=>{
  let cell=String(value??'');
  if(typeof value!=='number'&&/^[\s\u200b-\u200f]*[=+@\-＝＋＠－]/u.test(cell))cell="'"+cell;
  return '"'+cell.replaceAll('"','""')+'"';
 };
 return '\uFEFF'+rows.map(row=>row.map(quote).join(',')).join('\r\n')+'\r\n';
}
export function taipeiTime(time){
 const value=time?.toMillis?.()??time;
 if(!Number.isFinite(value))return '';
 return new Date(value+8*3600000).toISOString().slice(0,19).replace('T',' ').replaceAll('-','/');
}
export async function saveCSV(name,rows){
 const filename=name.replace(/[\x00-\x1f\\/:*?"<>|]/g,'_').trim().slice(0,96)+'.csv';
 const options={suggestedName:filename,types:[{description:'CSV 表格',accept:{'text/csv':['.csv']}}]};
 let handle;
 try{
  if(typeof window.showSaveFilePicker==='function')handle=await window.showSaveFilePicker(options);
 }catch(e){
  if(e.name==='AbortError')return '已取消匯出。';
  if(!['NotAllowedError','SecurityError','NotSupportedError'].includes(e.name))throw e;
 }
 const data=typeof rows==='function'?await rows():rows;
 if(data.length<2)return '目前沒有可匯出的紀錄。';
 const file=new File([csvText(data)],filename,{type:'text/csv'});
 if(handle){
  const stream=await handle.createWritable();
  try{await stream.write(file);await stream.close();}
  catch(e){await stream.abort().catch(()=>{});throw e;}
  return '已儲存 CSV。';
 }
 if(navigator.share&&navigator.canShare?.({files:[file]})){
  try{await navigator.share({files:[file],title:filename});return '已交給裝置處理。';}
  catch(e){if(e.name==='AbortError')return '已取消匯出。';}
 }
 const link=document.createElement('a');
 link.href=URL.createObjectURL(file);link.download=filename;
 document.body.append(link);link.click();link.remove();
 setTimeout(()=>URL.revokeObjectURL(link.href),30000);
 return '已開始下載，儲存位置依瀏覽器設定。';
}
