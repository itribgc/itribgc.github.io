import {homeArticles,articleInfo,articlePage} from '../site-notices/articles.mjs?v=20261218r';

// Derive URLs in the reader from a published article. A form never accepts a free-form URL.
export function articlePicker(form,db,initial='') {
  const section=document.createElement('div');
  section.className='promotion';
  section.innerHTML='<label>推廣頁面（選填）<select name="source"><option value="">純文字提醒</option><option value="post">首頁文章</option><option value="guide">社員論壇文章</option></select></label><label hidden>選擇文章<select name="article"></select></label><button type="button" hidden>載入更多文章</button><small role="status"></small>';
  form.elements.body.closest('label').after(section);
  const [source,article]=section.querySelectorAll('select'),more=section.querySelector('button');
  const tip=section.querySelector('small');
  let version=0,cursor=null,loading=false;
  const reset=()=>{
    version++;cursor=null;loading=false;
    tip.textContent='';more.hidden=true;
    article.replaceChildren(new Option('請選擇已發布的文章',''));
    article.closest('label').hidden=!source.value;
    article.required=!!source.value;
  };
  const add=(path,name)=>{
    if(!Array.from(article.options).some(o=>o.value===path))article.add(new Option(name,path));
  };
  async function load(append=false,selected=''){
    if(!append)reset();
    if(!source.value||loading)return;
    const token=version;
    loading=true;more.hidden=true;tip.textContent='讀取文章中…';
    try{
      if(selected){
        const meta=await articleInfo(db)(selected);
        if(token!==version)return;
        add(selected,meta?.title||'原文章目前無法讀取，請重新選擇');
        article.value=selected;
      }
      const home=source.value==='post';
      if(home&&!append){
        const posts=await homeArticles();
        if(token!==version)return;
        for(const post of posts.values())add(post.href,post.title);
      }
      const page=await articlePage(db,home?'news':'guide',cursor);
      if(token!==version)return;
      for(const [path,meta] of page.items)add(path,meta.title);
      cursor=page.next;
      more.hidden=!cursor;
      tip.textContent=article.options.length===1?'目前沒有可選文章，可改用純文字提醒。':'';
    }catch{
      if(token===version){tip.textContent='未能讀取文章，請重試。';more.hidden=false;}
    }finally{if(token===version)loading=false;}
  }
  source.onchange=()=>load();
  more.onclick=()=>load(true);
  if(initial){
    source.value=initial.startsWith('guide:')?'guide':'post';
    load(false,initial);
  }
  return {
    reset(){source.value='';reset();},
    async read(){
      if(!source.value)return {target:''};
      const target=article.value;
      if(loading||!target)throw Error('請等待文章載入並選擇一篇文章，或改用純文字提醒。');
      const meta=await articleInfo(db)(target);
      if(!meta||article.value!==target)throw Error('文章已下架或無法讀取，請重新選擇或改用純文字提醒。');
      return {target,meta};
    }
  };
}
export function articleAnchor(meta) {
  const link=document.createElement('a');link.textContent='閱讀文章 · '+meta.title;
  link.href=meta.href;link.className='no-push-state';return link;
}
