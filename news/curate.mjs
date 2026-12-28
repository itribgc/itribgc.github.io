import {importedPath} from './originals.mjs';
import {articleInfo,articlePage} from '../site-notices/articles.mjs?v=20261218r';
import {MAX_SLIDES,readableError} from './store.mjs';
import {button,el,picture,kind} from './views.mjs?v=20261218r';
import {rotation} from './rotation.mjs?v=d1';
import {savedCue} from '../assets/js/club-feedback.mjs?v=d1';

export async function curate(host,db,store,session) {
  const config=await store.settings();
  let rev=config?.rev||0,cursor=null,seq=0,preview;
  const lookup=articleInfo(db),library=new Map(),rows=[];
  const selected=await Promise.all((config?.items||[]).map(async path=>[path,await lookup(path)]));
  if(!session.active())return;
  host.innerHTML='<div class="press-row press-between"><h2>首頁輪播</h2><button type="button" class="press-main">儲存輪播</button></div>'+
    '<p class="press-hint">依清單順序播放，最多 6 篇。左右滑動或拖曳切換，點選可開啟原文。移除全部並儲存，可關閉輪播。</p>'+
    '<div role="status" class="press-feedback"></div><div class="press-reel"></div>'+
    '<div class="press-row press-between"><h3>播放順序</h3><strong data-count></strong></div><ol class="press-lineup"></ol>'+
    '<section class="press-picker"><h3>加入文章</h3><div class="press-row"><select aria-label="文章來源">'+
    '<option value="news">首頁貼文</option><option value="static">其他原站文章</option><option value="guide">社員論壇</option></select>'+
    '<input type="search" placeholder="篩選已載入的標題" aria-label="依標題篩選"></div>'+
    '<div class="press-choices"></div><button type="button" class="press-more">載入更多文章</button></section>';
  const q=sel=>host.querySelector(sel),line=q('.press-lineup'),picker=q('.press-choices'),more=q('.press-more');
  const save=q('.press-main'),search=q('input'),source=q('select'),message=q('[role=status]');
  const say=(text,error=false)=>{message.textContent=text;message.classList.toggle('press-error',error);};
  const renderable=()=>selected.filter(([,meta])=>!!meta);
  function label(path,meta){
    const info=el('div','press-line-info');
    info.append(el('small','',kind(path)),el('strong','',meta?.title||'文章目前無法讀取，請移除或重新載入'));
    return info;
  }
  function draw(){
    q('[data-count]').textContent=selected.length+' / '+MAX_SLIDES;
    save.disabled=session.busy||selected.some(([,meta])=>!meta);
    line.replaceChildren();
    if(!selected.length)line.append(el('li','press-hint',rev?'目前未選擇文章。':'尚未自訂輪播，現在沿用原首頁。從下方挑選文章開始編排。'));
    selected.forEach(([path,meta],i)=>{
      const item=el('li','press-line');
      const change=to=>{
        if(session.busy)return;
        const [row]=selected.splice(i,1);
        if(to>=0)selected.splice(to,0,row);
        changed();
      };
      const controls=el('div','press-row');
      for(const [name,text,offset] of [['上移','↑',-1],['下移','↓',1],['移除','移除',null]]){
        const action=button(text,()=>change(offset==null?-1:i+offset));
        action.setAttribute('aria-label',name+'第 '+(i+1)+' 篇');
        action.disabled=session.busy||i+offset<0||i+offset>=selected.length;controls.append(action);
      }
      item.append(el('b','press-num',String(i+1)),picture(meta),label(path,meta),controls);line.append(item);
    });
    preview?.stop();preview=rotation(renderable(),true);
    q('.press-reel').replaceChildren(preview.box);
    choices();
  }
  session.dispose=()=>preview?.stop();
  function changed(){session.dirty=true;say('順序已調整，請儲存輪播。');draw();}
  function choices(){
    const filter=search.value.trim().toLowerCase();
    picker.replaceChildren();
    for(const path of rows){
      const meta=library.get(path);
      if(!meta.title.toLowerCase().includes(filter))continue;
      const item=el('div','press-line');
      const chosen=selected.some(([p])=>p===path);
      const add=button(chosen?'已加入':'加入',()=>{
        if(session.busy||selected.length>=MAX_SLIDES||selected.some(([p])=>p===path))return;
        selected.push([path,meta]);changed();
      });
      add.setAttribute('aria-label',(chosen?'已加入 ':'加入輪播 ')+meta.title);
      add.disabled=chosen||session.busy||selected.length>=MAX_SLIDES;
      item.append(picture(meta),label(path,meta),add);picker.append(item);
    }
    if(!picker.children.length)picker.append(el('p','press-hint',filter?'沒有符合的標題。':'這個來源目前沒有已上架文章。'));
  }
  async function load(append=false){
    const token=++seq;
    if(!append){rows.length=0;cursor=null;search.value='';picker.textContent='正在讀取文章…';}
    more.hidden=true;
    try{
      const page=await articlePage(db,source.value,cursor);
      if(!session.active()||token!==seq)return;
      for(const [key,meta] of page.items){
        if(source.value==='static'&&importedPath(key))continue;
        library.set(key,meta);if(!rows.includes(key))rows.push(key);
      }
      cursor=page.next;choices();more.hidden=!cursor;more.textContent='載入更多文章';
    }catch{
      if(!session.active()||token!==seq)return;
      if(!rows.length)picker.textContent='暫時無法載入可選文章。';
      more.hidden=false;more.textContent='重新讀取';
    }
  }
  source.onchange=()=>load();search.oninput=choices;more.onclick=()=>load(true);
  save.onclick=async()=>{
    if(session.busy)return;
    if(!selected.length&&!confirm('確定要關閉幹部測試首頁的輪播？既有文章都會保留。'))return;
    session.busy=true;draw();say('正在核對上架狀態…');
    try{
      // Recheck the selected sources, including older GitHub posts, at save time.
      const fresh=articleInfo(db),keys=selected.map(([path])=>path);
      const meta=await Promise.all(keys.map(fresh));
      if(!session.active())return;
      if(meta.some(item=>!item))throw Error('有文章已下架或無法讀取，請重新確認後再儲存。');
      await store.setSlides(keys,rev);
      if(!session.active())return;
      selected.forEach((entry,i)=>{entry[1]=meta[i];});
      rev++;session.dirty=false;
      savedCue(save);
      say(keys.length?'已儲存 '+keys.length+' 篇輪播，重新開啟首頁即可查看。':'已關閉測試首頁的輪播。');
    }catch(e){say(readableError(e),true);}
    finally{if(session.active()){session.busy=false;draw();}}
  };
  draw();await load();
}
