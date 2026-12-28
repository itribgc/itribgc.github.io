import {sheet,writer} from '../news/writer.mjs?v=archive1';
import {markMissing} from '../news/missing.mjs?v=ab1';
import {cleanBody,prepareStory,sizeLabel,MAX_IMAGES} from '../news/content.mjs?v=archive1';
import {bytes,readableError} from '../news/store.mjs';
import {readBody,saveBody,displayBody} from './rich.mjs?v=ops1';
import {proofing} from '../news/proofing.mjs?v=d1';
import {savedCue} from '../assets/js/club-feedback.mjs?v=d1';

// A picker replaces only the current text node. Preserve formatting around
// the caret and keep the selection when a touch moves focus to a suggestion.
function caret(surface){
  const {paper,focusPaper}=surface;
  let node;
  return {
    beforeCaret(){
      const s=window.getSelection();
      if(s?.isCollapsed&&s.anchorNode?.nodeType===3&&paper.contains(s.anchorNode)){
        node=s.anchorNode;
        return node.data.slice(0,s.anchorOffset);
      }
      return null;
    },
    insert(value,start,end){
      if(!paper.isContentEditable)return;
      focusPaper();
      if(start!=null){
        if(!node||!paper.contains(node)||node.length<end)return;
        const r=document.createRange();r.setStart(node,start);r.setEnd(node,end);
        const sel=window.getSelection();sel.removeAllRanges();sel.addRange(r);
      }
      document.execCommand('insertText',false,value);
      surface.remember();
    }
  };
}

export async function compose({db,user,input,id,old}){
  const active=()=>window.BGCDiscussion.enabled(user.uid)&&firebase.auth().currentUser?.uid===user.uid;
  const initial=old?await readBody(db,id,old.richVersion):'';
  if(!active()||!input.isConnected)throw Error('請確認幹部權限。');
  const form=input.closest('.guide-editor'),host=document.createElement('div');
  const cover=form.querySelector('#guideCoverImage');
  const placeholder=cover.placeholder;
  if(/^data:image\//.test(cover.value))cover.value='';
  cover.placeholder='選填，留白時採用內文第一張圖片';
  host.className='press press-editor guide-compose';
  host.innerHTML='<strong>文章內容</strong>'+sheet+
    '<div class="press-row press-between"><small>可貼上文字或圖片。每篇最多 10,000 字、'+MAX_IMAGES+' 張圖，送出前自動壓縮。</small><small class="press-metric"></small></div>'+
    '<p class="press-feedback" role="status"></p>';
  form.classList.add('guide-visual');
  input.after(host);
  const buttons=form.querySelectorAll('.guide-editor-actions button');
  const session={active:()=>host.isConnected&&active(),onLock:value=>{for(const b of buttons)b.disabled=value;}};
  const surface=writer(host,session,initial);
  const {paper,say,lock}=surface;
  const reader=proofing(surface,host,session);
  const picker=window.BGCDiscussion.picker(paper,db,user,old?.mentions,caret(surface));
  const sync=()=>{
    if(reader.open())reader.leave(false);
    const text=paper.innerText.trim();
    input.value=text||(paper.querySelector('img')?'（圖片）':'');
  };
  paper.addEventListener('input',sync);
  sync();
  function cleanup(){
    reader.leave(false);
    picker?.remove();host.remove();cover.placeholder=placeholder;
    form.classList.remove('guide-visual');
    input.value='';
  }
  return {
    paper,sync,cleanup,lock,
    missing(field){markMissing(field===input?paper:field);},
    busy:()=>session.busy,
    preview(box,content){
      if(!session.active()||session.busy)return;
      if(reader.open()){reader.leave();return;}
      const {out}=cleanBody(paper);
      if(!out.textContent.trim()&&!out.querySelector('img')){say('請先輸入文章內容或加入圖片。',true);markMissing(paper);return;}
      displayBody(content,out.innerHTML);
      window.BGCDiscussion.markText(content,window.BGCDiscussion.tags(paper));
      const toggle=form.querySelector('#guidePreviewBtn'),label=toggle.textContent;
      const position=document.createComment('preview');
      box.before(position);host.before(box);
      const back=document.createElement('button');
      back.type='button';back.className='guide-preview-btn';back.textContent='← 繼續編輯';
      box.prepend(back);toggle.textContent='繼續編輯';say('');
      return reader.show(box,back,()=>{
        position.replaceWith(box);back.remove();content.replaceChildren();toggle.textContent=label;
        box.hidden=false;
      });
    },
    async save(ref,payload){
      if(!session.active()||session.busy)throw Error('請確認編輯狀態後再試。');
      lock(true);
      try{
        say('正在壓縮圖片並檢查文章…');
        const post=await prepareStory(payload.title,payload.summary,paper,say);
        if(!session.active())throw Error('請重新確認身分。');
        await saveBody(db,ref,payload,post,old);
        if(session.active())savedCue(form.querySelector('#guideSaveBtn,#guidePublishBtn'));
        say('已儲存圖文，約 '+sizeLabel(bytes(post.html)+post.cover.length)+'。');
      }catch(e){
        const reason=e.code==='permission-denied'?'文章可能已更新或權限已變更。請先保留內文，再重新開啟文章確認。':readableError(e);
        if(session.active()){lock(false);say(reason,true);}
        throw e;
      }
    }
  };
}
