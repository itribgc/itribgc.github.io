import {MAX_BYTES,MAX_COVER,sizeText} from './catalog.mjs?v=ed1';
import {checksum} from './store.mjs?v=ed1';
import {openPDF} from './pdf.mjs?v=ed1';

const pause=()=>new Promise(resolve=>setTimeout(resolve,0));
const formatError='無法讀取這份 PDF，請確認檔案完整且未受密碼保護。';
const check=active=>{if(!active())throw Error('處理已取消。');};

// Only decode plain, bounded RGB streams. Indexed colours, masks, custom
// decode arrays and CMYK must keep their original representation.
async function inflate(data,size){
  const reader=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate')).getReader();
  const rgb=new Uint8ClampedArray(size);
  let pos=0;
  try{
    for(;;){
      const {value,done}=await reader.read();
      if(done)return pos===size?rgb:null;
      if(pos+value.length>size)return null;
      rgb.set(value,pos);pos+=value.length;
    }
  }finally{reader.cancel().catch(()=>{});}
}

async function encode(lib,stream){
  const key=name=>lib.PDFName.of(name);
  const get=name=>stream.dict.lookup(key(name));
  const type=String(get('Filter')),raw=stream.getContents();
  if(raw.length<45000||!['/DCTDecode','/FlateDecode'].includes(type)||
     get('Decode')||get('DecodeParms')||get('ImageMask')||get('Mask')||get('BitsPerComponent')?.asNumber()!==8)return;
  const space=get('ColorSpace');
  const rgb=space instanceof lib.PDFArray&&String(space.lookup(0))==='/ICCBased'&&
    space.lookup(1)?.dict?.lookup(key('N'))?.asNumber()===3;
  if(!rgb&&String(space)!=='/DeviceRGB')return;
  const w=get('Width')?.asNumber(),h=get('Height')?.asNumber();
  if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w*h>16000000)return;
  const scale=get('SMask')?1:Math.min(1,2200/Math.max(w,h));
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{alpha:false});
  if(!ctx)return;
  let url;
  try{
    if(type==='/FlateDecode'){
      if(!globalThis.DecompressionStream)return;
      const pixels=await inflate(raw,w*h*3);
      if(!pixels)return;
      const image=ctx.createImageData(w,h),rgba=image.data;
      for(let i=0,j=0;i<pixels.length;){
        rgba[j++]=pixels[i++];rgba[j++]=pixels[i++];rgba[j++]=pixels[i++];rgba[j++]=255;
      }
      canvas.width=w;canvas.height=h;
      ctx.putImageData(image,0,0);
    }else{
      const img=new Image();
      img.src=url=URL.createObjectURL(new Blob([raw],{type:'image/jpeg'}));
      await img.decode();
      if(img.naturalWidth!==w||img.naturalHeight!==h)return;
      canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
      ctx.imageSmoothingQuality='high';ctx.drawImage(img,0,0,canvas.width,canvas.height);
    }
    const jpeg=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.84));
    if(!jpeg||jpeg.type!=='image/jpeg'||jpeg.size>=raw.length*.95)return;
    const dict=stream.dict.clone();
    dict.set(key('Filter'),key('DCTDecode'));
    dict.set(key('Width'),lib.PDFNumber.of(canvas.width));
    dict.set(key('Height'),lib.PDFNumber.of(canvas.height));
    dict.set(key('Length'),lib.PDFNumber.of(jpeg.size));
    return lib.PDFRawStream.of(dict,new Uint8Array(await jpeg.arrayBuffer()));
  }finally{
    if(url)URL.revokeObjectURL(url);
    canvas.width=canvas.height=1;
  }
}

async function optimize(bytes,active,say){
  const lib=await import('/assets/pdf-lib-1.17.1/pdf-lib.min.mjs');
  const key=lib.PDFName.of;
  const doc=await lib.PDFDocument.load(bytes,{updateMetadata:false}).catch(()=>{throw Error(formatError);});
  if(doc.isEncrypted)throw Error(formatError);
  const objects=doc.context.enumerateIndirectObjects();
  const images=[];
  for(const [ref,obj] of objects){
    const dict=obj instanceof lib.PDFDict?obj:obj.dict;
    if(!dict)continue;
    if(['/JavaScript','/Launch'].includes(String(dict.get(key('S'))))||
      ['/Sig','/EmbeddedFile'].includes(String(dict.get(key('Type'))))||dict.has(key('XFA')))
      throw Error('這份 PDF 包含簽章、附件或互動程式，請先匯出一般閱讀版。');
    if(obj instanceof lib.PDFRawStream&&String(dict.get(key('Subtype')))==='/Image'&&obj.getContentsSize()>=45000)
      images.push([ref,obj]);
  }
  let changed=0;
  for(const [i,[ref,stream]] of images.entries()){
    check(active);
    say('正在壓縮圖片　'+(i+1)+' / '+images.length);
    // Unsupported streams stay untouched. Never rasterize the text or links.
    const replacement=await encode(lib,stream).catch(()=>null);
    if(replacement){doc.context.assign(ref,replacement);changed++;}
    if(i%3===0)await pause();
  }
  check(active);
  const optimized=changed?await doc.save({updateFieldAppearances:false,objectsPerTick:80}):bytes;
  return {bytes:optimized.length<bytes.length?optimized:bytes,pages:doc.getPageCount()};
}

async function thumbnail(doc){
  const first=await doc.getPage(1),view=first.getViewport({scale:1});
  const scale=Math.min(540/view.width,850/view.height);
  const viewport=first.getViewport({scale});
  const canvas=document.createElement('canvas');
  try{
    canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
    await first.render({canvasContext:canvas.getContext('2d',{alpha:false}),viewport,background:'#fff'}).promise;
    for(let quality=.85;quality>.22;quality-=.1){
      let result=canvas.toDataURL('image/webp',quality);
      if(!result.startsWith('data:image/webp;'))result=canvas.toDataURL('image/jpeg',quality);
      if(result.length<=MAX_COVER&&result.startsWith('data:image/'))return result;
    }
    throw Error('封面過大，請先縮小 PDF 的第一頁圖片。');
  }finally{canvas.width=canvas.height=1;}
}

export async function preparePDF(file,say=()=>{},active=()=>true){
  if(!file||!file.size||!(/\.pdf$/i.test(file.name)||file.type==='application/pdf'))throw Error('請選擇 PDF 檔案。');
  if(file.size>64*1024*1024)throw Error('請選擇 64 MiB 以內的 PDF。');
  if(!(await file.slice(0,1024).text()).includes('%PDF-'))throw Error(formatError);
  say('正在檢查 PDF…');
  const source=new Uint8Array(await file.arrayBuffer());
  const {bytes,pages}=await optimize(source,active,say);
  if(bytes.length>MAX_BYTES)throw Error('壓縮後仍超過 '+sizeText(MAX_BYTES)+'，請降低原始照片大小再上傳。');
  check(active);
  say('正在確認頁數與擷取封面…');
  const task=await openPDF({data:bytes.slice()});
  try{
    const doc=await task.promise;
    if(doc.numPages!==pages||!pages||pages>500)throw Error('請使用頁數正確且不超過 500 頁的 PDF。');
    const cover=await thumbnail(doc);
    check(active);
    return {bytes,pages,cover,digest:await checksum(bytes),originalSize:file.size};
  }finally{await task.destroy();}
}
