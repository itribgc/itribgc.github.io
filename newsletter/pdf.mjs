// Use the same PDF.js distribution as the rulebook reader. Older WebKit
// builds which cannot import it retain the existing newsletter fallback.
const base='/assets/pdfjs-5.6.205/';
let library;
async function engine(){
  try{
    const lib=await import('/assets/pdfjs-5.6.205/pdf.min.mjs');
    lib.GlobalWorkerOptions.workerSrc=base+'pdf.worker.min.mjs';
    return lib;
  }catch{
    const cdn='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.16.105/';
    if(!window.pdfjsLib)await new Promise((ok,fail)=>{
      const script=document.createElement('script');
      script.src=cdn+'pdf.min.js';script.onload=ok;script.onerror=fail;
      document.head.append(script);
    });
    window.pdfjsLib.GlobalWorkerOptions.workerSrc=cdn+'pdf.worker.min.js';
    return window.pdfjsLib;
  }
}
export async function openPDF(source){
  const lib=await (library??=engine().catch(e=>{library=null;throw e;}));
  return lib.getDocument({...source,isEvalSupported:false,enableXfa:false,
    wasmUrl:base+'wasm/',iccUrl:base+'iccs/',verbosity:0});
}
