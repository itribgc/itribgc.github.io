import {el,link,button,story} from './views.mjs?v=20261218r';
import {storyURL,bytes,readableError} from './store.mjs';
import {cleanBody,prepareStory,sizeLabel,MAX_IMAGES} from './content.mjs?v=ed1';

import {sheet,writer} from './writer.mjs?v=ed1';
import {markMissing} from './missing.mjs?v=ab1';
import {pagePicker} from './links.mjs?v=ed1';
import {savedCue} from '../assets/js/club-feedback.mjs?v=d1';
import {proofing} from './proofing.mjs?v=d1';

export function editor(host,store,session,previous=null){
  let current=previous;
  host.innerHTML='<section class="press-editor">'+
    '<div class="press-row press-between"><h2></h2><small class="press-state"></small></div>'+
    '<label>貼文標題<input data-title maxlength="80" placeholder="輸入標題" required></label>'+
    '<label>首頁摘要（選填）<input data-summary maxlength="150" placeholder="留白時自動擷取內文前 90 字"></label>'+
    sheet+
    '<div class="press-row press-between"><small>每篇最多 '+MAX_IMAGES+' 張圖片。首張用作封面，發布前會自動壓縮。</small><small class="press-metric"></small></div>'+
    '<p class="press-feedback" role="status"></p><div class="press-row press-save"></div>'+
    '</section><section class="press-proof" hidden></section>';
  const q=sel=>host.querySelector(sel),title=q('[data-title]'),summary=q('[data-summary]');
  const main=q('.press-editor'),proof=q('.press-proof'),actions=q('.press-save');
  const surface=writer(main,session,previous?.html,pagePicker);
  const {paper,say,lock,mark}=surface,reader=proofing(surface,main,session);
  if(previous){title.value=previous.title;summary.value=previous.summary;}
  title.oninput=summary.oninput=mark;
  function state(){
    const live=current?.status==='published';
    q('h2').textContent=current?'編輯貼文':'撰寫貼文';
    q('.press-state').textContent=live?'已上架':current?'草稿':'尚未儲存';
    actions.replaceChildren(
      button(live?'下架為草稿':'儲存草稿',()=>save('draft'),live?'press-danger':''),
      button('預覽貼文',()=>save('preview')),
      button(live?'更新貼文':'上架貼文',()=>save('published'),'press-main')
    );
    if(live)actions.append(link('查看貼文',storyURL(current.id)));
  }
  async function save(mode){
    if(session.busy||!session.active())return;
    const openLink=q('.press-link-form:not([hidden])');
    if(openLink){openLink.querySelector('[role=alert]').textContent='請先加入連結或按取消，再儲存貼文。';openLink.querySelector('select').focus();return;}
    if(mode==='draft'&&current?.status==='published'&&!confirm('確定要下架並保留為草稿？首頁和輪播將不再顯示這篇貼文。'))return;
    let missing;
    surface.remember();lock(true);say('正在壓縮圖片並檢查貼文…');
    try{
      const post=await prepareStory(title.value,summary.value,paper,say);
      if(!session.active())return;
      const size=sizeLabel(bytes(post.html)+bytes(post.title)+bytes(post.summary)+post.cover.length);
      if(mode==='preview'){
        const back=button('← 繼續編輯',()=>reader.leave());
        proof.replaceChildren(back,el('small','press-size','含縮圖約 '+size),story(post,cleanBody,true));
        await reader.show(proof,back,()=>proof.replaceChildren());
        say('');return;
      }
      const published=mode==='published';
      const saved=await store.save(current,post,published);
      if(!session.active())return;
      current=saved;session.dirty=false;
      session.saved(saved.id);
      state();say((published?'已上架，僅幹部與管理員可見。':'已儲存為草稿。')+'含縮圖約 '+size+'。');
      savedCue(actions.children[published?2:0]);
    }catch(e){
      say(readableError(e),true);
      if(!title.value.trim())missing=title;
      else if(!paper.textContent.trim()&&!paper.querySelector('img'))missing=paper;
    }finally{
      if(session.active()){
        lock(false);
        if(missing)markMissing(missing);
      }
    }
  }
  state();
}
