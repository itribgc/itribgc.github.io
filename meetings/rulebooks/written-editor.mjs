import {sheet,writer} from '../../news/writer.mjs?v=ed1';
import {pagePicker} from '../../news/links.mjs?v=ed1';
import {prepareStory,cleanBody,sizeLabel,MAX_IMAGES} from '../../news/content.mjs?v=ed1';
import {bytes} from '../../news/store.mjs';
import {typeset,chapters,windowFrame} from './written-view.mjs?v=w1';

const outline=['遊戲目標','開局準備','回合流程','遊戲結束與計分'];
export function composeWritten({name,initial,active,signal,onDirty,onApply,onDismiss,restoring=false}){
 if(signal.aborted||!active())return;
 let preview=false,scroll=0;
 const {frame,q,show,close,signal:live}=windowFrame(name,'守夜人典籍　撰寫規則',signal,cancel);
 frame.dataset.scribe='editor';
 const here=()=>active()&&!live.aborted;
 const bar=q('.wr-bar'),body=q('.wr-body'),footer=q('.wr-actions');
 bar.innerHTML='<button type="button" data-back hidden>← 繼續編輯</button><button type="button" data-outline>套用章節範本</button><small data-limit hidden>最多 '+MAX_IMAGES+' 張圖，儲存時自動壓縮</small><span data-sections hidden></span><button type="button" data-proof>預覽</button>';
 body.innerHTML='<div class="wr-compose">'+sheet+'</div><article class="press-text wr-page" hidden></article>';
 footer.innerHTML='<div><span class="press-feedback" role="status"></span><small class="press-metric"></small><small data-next>套用後請再按「儲存桌遊」</small></div><button type="button" data-apply>套用規則</button>';
 const proof=q('article'),compose=q('.wr-compose'),insert=q('[data-outline]'),apply=q('[data-apply]');
 if(restoring)q('[data-next]').textContent='套用後請再按「復原桌遊」';
 const link=q('.press-link-form'),back=q('[data-back]'),peek=q('[data-proof]'),sections=q('[data-sections]');
 const session={busy:false,edited:false,active:here,
  set dirty(value){this.edited=value;if(value){onDirty();update();}},
  onLock(value){frame.setAttribute('aria-busy',String(value));}
 };
 const surface=writer(frame,session,initial,pagePicker);
 const {paper,say,lock,remember,focusPaper}=surface;
 paper.setAttribute('aria-label','規則內文');
 paper.dataset.placeholder='直接輸入規則，或貼上文字與圖片。也可以先套用上方的章節範本。';
 function update(){
  insert.hidden=preview||!!(paper.textContent.trim()||paper.querySelector('img'));
  q('[data-limit]').hidden=preview||!insert.hidden;
 }
 function cancel(){
  if(session.busy||!here())return;
  if(!link.hidden){link.querySelector('[data-cancel]').click();return;}
  if(preview){edit();return;}
  if(session.edited&&!confirm('放棄這次尚未套用的規則修改？'))return;
  close();onDismiss();
 }
 function edit(){
  if(!here()||session.busy)return;
  preview=false;proof.hidden=true;proof.replaceChildren();
  back.hidden=sections.hidden=true;compose.hidden=peek.hidden=false;update();say('');
  body.scrollTop=scroll;focusPaper();
 }
 back.onclick=edit;
 insert.onclick=()=>{
  if(!here()||session.busy||paper.textContent.trim()||paper.querySelector('img'))return;
  focusPaper();
  const template=outline.map(label=>'<h2>'+label+'</h2><p><br></p>').join('');
  document.execCommand('insertHTML',false,template);
  if(!paper.querySelector('h2'))paper.replaceChildren(...cleanBody(template).out.childNodes);
  const first=paper.querySelector('p');
  if(first)window.getSelection()?.collapse(first,0);
  remember();surface.mark();
 };
 let ready;
 async function finish(proofOnly){
  if(session.busy||!here())return;
  if(!link.hidden){link.querySelector('[role=alert]').textContent='請先加入連結或按取消。';return;}
  if(!preview&&!paper.querySelector('img')&&paper.textContent.replace(/\s/g,'')===outline.join('')){
   say('請在章節標題下補上規則，或貼上圖片。',true);return;
  }
  remember();lock(true);say('正在整理圖文…');
  try{
   if(!preview)ready=await prepareStory(name,'',paper,say);
   if(!here())return;
   const {html}=ready;
   if(proofOnly){
    typeset(proof,html,live);
    scroll=body.scrollTop;preview=true;
    compose.hidden=peek.hidden=true;proof.hidden=back.hidden=false;
    update();chapters(sections,proof,body);body.scrollTop=0;
    say('預覽　'+sizeLabel(bytes(html)));
   }else{
    onApply(html);
    close();
   }
  }catch(e){
   if(here())say((e.message||'無法整理規則書，請稍後再試。').replaceAll('貼文','規則').replace('請寫一些內文或加入圖片。','請先輸入規則或加入圖片。').replace('或分篇發表',''),true);
  }finally{if(here()){lock(false);if(preview)back.focus({preventScroll:true});}}
 }
 peek.onclick=()=>finish(true);
 apply.onclick=()=>finish(false);
 frame.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!link.hidden){e.preventDefault();link.querySelector('[data-cancel]').click();}
  if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='s'){e.preventDefault();finish(false);}
 },true);
 update();show();
 if(!initial&&window.matchMedia('(min-width:760px)').matches)focusPaper();
}
