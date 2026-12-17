// Run from the repository root with Node 22+ and sharp installed.
// CGE web publicity images and the individually credited Commons photos.
// Usage notice and publisher credit: https://www.czechgames.com/for-press-games
const sharp = require('sharp');
const {mkdir,readFile,writeFile} = require('node:fs/promises');
const {join} = require('node:path');
const path=join(__dirname,'..','meetings','covers');
const press={
  "codenames": "683628f1faacab84950b1961_CN%203D%20box%20ENwebp.webp",
  "codenames-duet": "6835a87392eb0f1f5406dc0e_743805845-cnd_box_d.webp",
  "codenames-pictures": "68c155bf07700f242b49afc0_CP_Box%20image.webp",
  "lost-ruins-of-arnak": "67d17a45b4e1484b40ea8ca0_Box%20image.webp",
  "galaxy-trucker": "67d17a45b4e1484b40ea8c78_Box%20image%20(1).webp",
  "through-the-ages-a-new-story-of-civilization": "67d83f967caa1f5b3abf6d6b_Box%20Image.webp",
  "seti-search-for-extraterrestrial-intelligence": "67d17a45b4e1484b40ea8b32_Box%20image.webp"
};

async function get(url){
  const res=await fetch(url,{headers:{'User-Agent':'ITRIBGCMeeting/1.0 (https://itribgc.github.io/)'},signal:AbortSignal.timeout(25000),redirect:'error'});
  if(!res.ok)throw Error(url+' HTTP '+res.status);
  return res;
}
async function commons(){
  const {photos}=await import('../meetings/photos.mjs');
  const missing=[];
  for(const [slug,[file,author,license]] of Object.entries(photos)){
    const target=join(path,slug+'.webp');
    if(process.argv.includes('--refresh')||!(await readFile(target).catch(()=>null)))missing.push({slug,file,author,license,target});
  }
  for(let start=0;start<missing.length;start+=12){
    const batch=missing.slice(start,start+12);
    const query=new URLSearchParams({action:'query',format:'json',formatversion:2,titles:batch.map(p=>'File:'+p.file).join('|'),
      prop:'imageinfo',iiprop:'url|extmetadata|mime',iiurlwidth:330});
    const pages=(await (await get('https://commons.wikimedia.org/w/api.php?'+query)).json()).query.pages;
    for(const {slug,file,author,license,target} of batch){
      const info=pages.find(p=>p.title==='File:'+file)?.imageinfo?.[0];
      const meta=info?.extmetadata;
      if(!author||meta?.LicenseShortName?.value!==license || meta?.Restrictions?.value ||
         !/^https:\/\/(?:thumb|upload)\.wikimedia\.org\/wikipedia\/commons\//.test(info.thumburl)){
        throw Error('Recheck the source / credit: '+file);
      }
      const img=await get(info.thumburl);
      const buf=await sharp(Buffer.from(await img.arrayBuffer()),{limitInputPixels:2000000}).resize(300,300,{fit:'inside',withoutEnlargement:true}).webp({quality:72}).toBuffer();
      if(buf.length>30000)throw Error('Reduce thumbnail size for '+file);
      await writeFile(target,buf);
      console.log(slug,buf.length);
      await new Promise(r=>setTimeout(r,600));
    }
  }
}
async function build(){
  await mkdir(path,{recursive:true});
  for(const [slug,filename] of Object.entries(press)){
    const target=join(path,slug+'.webp');
    if(!process.argv.includes('--refresh') && (await readFile(target).catch(()=>null)))continue;
    const page='https://www.czechgames.com/for-press-games/'+slug;
    const link='https://cdn.prod.website-files.com/67d17a45b4e1484b40ea8869/'+filename;
    if(!(await (await get(page)).text()).includes(link))throw Error('Publisher changed image: '+page);
    const data=await get(link);
    if(!data.headers.get('content-type')?.startsWith('image/webp'))throw Error('Not a WebP: '+slug);
    const img=sharp(Buffer.from(await data.arrayBuffer()),{limitInputPixels:26000000});
    for(const side of [320,256,192,160]){
      const buf=await img.clone().resize(side,side,{fit:'inside',withoutEnlargement:true}).webp({quality:75}).toBuffer();
      if(buf.length<24000){await writeFile(target,buf);console.log(slug,buf.length);break;}
      if(side===160)throw Error('Thumbnail too large: '+slug);
    }
  }
  await commons();
}
build().catch(e=>{console.error(e.message,e.cause?.message||'');process.exitCode=1;});
