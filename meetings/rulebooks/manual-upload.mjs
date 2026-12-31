import {fingerprint,lessonClient,uploadLesson,jobId} from '../lesson-upload.mjs?v=2';
import {isPdf,manualLimit,validManual} from './manual-source.mjs?v=1';

export async function inspectPDF(file,signal){
 if(!file||!/[.]pdf$/i.test(file.name)||file.size<128)throw Error('請選擇完整的 PDF 檔案。');
 if(file.size>manualLimit)throw Error('PDF 超過 25 MB。請先壓縮，或改用「貼上網址」。');
 const head=new Uint8Array(await file.slice(0,10).arrayBuffer());
 if(!isPdf(head)||!/^%PDF-[12]\.[0-9]/.test(String.fromCharCode(...head))||
    !/%%EOF[\s\x00]*$/.test(await file.slice(-1024).text()))throw Error('檔案格式不正確，或 PDF 下載不完整。');
 const lib=await import('/assets/pdfjs-5.6.205/pdf.min.mjs');
 const path='/assets/pdfjs-5.6.205/';
 lib.GlobalWorkerOptions.workerSrc=path+'pdf.worker.min.mjs';
 const data=new Uint8Array(await file.arrayBuffer());
 signal.throwIfAborted();
 const task=lib.getDocument({data,isEvalSupported:false,useSystemFonts:true,maxImageSize:24000000,
    wasmUrl:new URL(path+'wasm/',location.origin).href,iccUrl:new URL(path+'iccs/',location.origin).href});
 const dispose=()=>task.destroy().catch(()=>{});
 const timer=setTimeout(dispose,24000);
 signal.addEventListener('abort',dispose,{once:true});
 try{
  const pdf=await task.promise;
  const first=await pdf.getPage(1),box=first.getViewport({scale:1});
  const page=first.getViewport({scale:Math.min(164/box.width,202/box.height)});
  const canvas=document.createElement('canvas');
  canvas.width=Math.ceil(page.width);canvas.height=Math.ceil(page.height);
  if(!canvas.width||!canvas.height||!pdf.numPages)throw Error('malformed');
  canvas.setAttribute('aria-label','規則書首頁預覽');
  await first.render({canvasContext:canvas.getContext('2d',{alpha:false}),viewport:page}).promise;
  return {canvas,pages:pdf.numPages,fingerprint:await fingerprint(file,signal),job:jobId(),file};
 }catch(e){
  throw Error(e.name==='PasswordException'?'請選擇不需要密碼的 PDF。':'無法讀取 PDF，請確認檔案完整且沒有密碼。');
 }finally{
  clearTimeout(timer);
  signal.removeEventListener('abort',dispose);
  dispose();
 }
}

const methods={start:'pdfStart',part:'pdfPart',probe:'pdfProbe',finish:'pdfFinish'};
export async function uploadManual({uid,active,title,selection,signal,progress}){
 const send=lessonClient(uid,active);
 const {file,job,fingerprint}=selection;
 try{
  const result=await uploadLesson({
   send:(action,...args)=>send(methods[action],...args),file,job,signal,progress,
   request:{title,fingerprint,bytes:file.size}
  });
  const resource=result.resourceKey?'?resourcekey='+result.resourceKey:'';
  const url='https://drive.google.com/file/d/'+result.drive+'/view'+resource;
  const book={kind:'drive',url,provider:'upload',lang:'zh-Hant'};
  if(!result.published||!validManual(book))throw Error('invalid');
  return book;
 }catch(e){
  if(e.code==='expired')selection.job=jobId();
  const errors={denied:'請確認登入及幹部權限。',space:'規則書專用雲端空間不足，請改用網址。',file:'檔案未通過 PDF 驗證，請重新選擇。',sharing:'尚未確認檔案的唯讀分享權限，請再儲存一次。',expired:'上傳已逾時，請再儲存一次。'};
  throw Error(errors[e.code]||'PDF 上傳未完成。保留選檔並再次儲存即可重試。');
 }
}