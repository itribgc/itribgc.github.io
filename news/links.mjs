import {articlePage} from '../site-notices/articles.mjs?v=20261218r';
import {cleanLink} from './content.mjs?v=ed1';
import {issues} from '../newsletter/store.mjs?v=ed1';

const pages=[
 ['首頁','/'],['電子報報（所有期數）','/newsletter/'],['社員論壇','/guides/'],['文章列表','/example/'],
 ['守夜人典籍','/meetings/library/'],['例會報名','/registrations/'],['例會選位','/meetings/'],
 ['個人小屋','/cabin/'],['點數查詢','/rankings/'],['官方聊天室','/official-chat/']
];

// Fetch only the selected source, only after the editor asks for a link.
export function pagePicker(form,active){
  form.classList.add('press-destination');
  form.innerHTML=`
   <label>連結類型<select data-from>
    <option value="page">站內頁面</option><option value="issue">各期電子報</option>
    <option value="static">首頁文章</option><option value="news">後台首頁貼文（限幹部）</option>
    <option value="guide">社員論壇文章</option>
    <option value="manual">自行輸入網址</option>
   </select></label>
   <label data-list>選擇頁面<select data-dest><option value="">請選擇</option></select></label>
   <label data-manual hidden>連結網址<input data-url placeholder="https://… 或 /newsletter/" inputmode="url"></label>
   <div class="press-dest-help"><small role="status"></small><button type="button" hidden data-more>載入更多文章</button></div>
   <label class="press-link-caption">連結顯示文字<input data-caption required placeholder="例如　2026年 02-06月 電子報"></label>
   <div class="press-row"><button type="submit" class="press-main">加入連結</button><button type="button" data-cancel>取消</button></div>
   <small class="press-dest-error press-error" role="alert"></small>`;
  const q=s=>form.querySelector(s),type=q('[data-from]'),dest=q('[data-dest]'),url=q('[data-url]');
  const caption=q('[data-caption]'),hint=q('[role=status]'),error=q('[role=alert]'),more=q('[data-more]');
  let cursor,token=0,edited=false,submit,cancel;
  function close(){
    ++token;form.hidden=true;
    if(form.dataset.holding){delete form.dataset.holding;cancel();}
  }
  function reset(){error.textContent='';}
  async function fill(append=false){
    const generation=++token,key=type.value;
    const manual=key==='manual';
    more.hidden=true;reset();
    if(!append){
      cursor=null;dest.replaceChildren(new Option('請選擇…',''));
      if(!edited)caption.value='';
    }
    q('[data-list]').hidden=manual;q('[data-manual]').hidden=!manual;
    url.required=manual;dest.required=!manual;
    if(manual){hint.textContent='站內路徑可填 /newsletter/，外部網址請用 https:// 開頭。';return;}
    if(key==='page'){
      hint.textContent='要連到特定期數，請將連結類型改為「各期電子報」。連結會沿用目的頁的閱讀權限。';
      for(const [label,value] of pages)dest.add(new Option(label,value));
      return;
    }
    hint.textContent='正在讀取清單…';
    try{
      const db=firebase.firestore();
      const batch=key==='issue'?{items:(await issues(db)).map(item=>[item.id,{title:item.title,href:item.path}]),next:null}:
        await articlePage(db,key,cursor);
      if(token!==generation||!active())return;
      for(const [,item] of batch.items)if(cleanLink(item.href))dest.add(new Option(item.title,item.href));
      cursor=batch.next;more.hidden=!cursor;
      hint.textContent=dest.length>1?(key==='news'?'後台首頁貼文目前只開放幹部與管理員閱讀。':'選定後可直接修改下方的顯示文字。'):'目前沒有可選的內容。';
    }catch{
      if(token!==generation||!active())return;
      hint.textContent='暫時無法載入清單，請重新選擇類型，或切換為自行輸入網址。';
    }
  }
  type.onchange=()=>fill();more.onclick=()=>fill(true);
  caption.oninput=()=>{edited=!!caption.value.trim();reset();};
  url.oninput=reset;
  dest.onchange=()=>{
    reset();
    if(!edited)caption.value=dest.value?dest.selectedOptions[0].text:'';
  };
  q('[data-cancel]').onclick=close;
  form.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();close();}};
  form.onsubmit=e=>{
    e.preventDefault();
    if(!active()||form.hidden)return;
    const href=cleanLink(type.value==='manual'?url.value:dest.value),text=caption.value.trim();
    if(!href){error.textContent='請選擇頁面，或輸入有效的站內路徑或 HTTPS 網址。';return;}
    if(!text){error.textContent='請輸入連結顯示文字。';caption.focus();return;}
    ++token;form.hidden=true;delete form.dataset.holding;
    submit(href,text);
  };
  return (selection,existing,insert,restore)=>{
    submit=insert;cancel=restore;
    caption.value=selection;edited=!!selection;
    url.value=existing||'';
    type.value=existing?'manual':'page';
    form.hidden=false;form.dataset.holding='1';
    q('[type=submit]').textContent=existing?'更新連結':'加入連結';
    fill();type.focus();form.scrollIntoView({block:'nearest'});
  };
}
