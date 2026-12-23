import {originals} from './originals.mjs?v=layout1';
import {discussionFor,discussionPath} from './discussion.mjs?v=eng1';
import {articleCounts} from './row-counts.mjs?v=eng1';
import {newsStore,validKey,readableError} from './store.mjs';
import {card,story,button,link,el,date} from './views.mjs?v=20261218r';

const root=document.querySelector('#newsroom'),db=firebase.firestore();
const admin=root.dataset.mode==='admin';
let session=null,followTab;
if(admin)window.addEventListener('hashchange',()=>followTab?.());
function dispose(){
  session?.dispose?.();
  session=null;
  root.replaceChildren();
}
function changed(){
  return session?.busy||session?.dirty;
}
window.addEventListener('beforeunload',e=>{
  if(changed()){e.preventDefault();e.returnValue='';}
});
const title=()=>document.querySelector('main h1.page-title,main h1');
const pageTitle=document.title,header=title()?.textContent;
function reset(){
  followTab=null;
  dispose();
  document.title=pageTitle;
  if(header)title().textContent=header;
}
window.BGCEnrollment?.watch(user=>{
  reset();
  if(!user||!window.BGCEnrollment.staff(user.uid)){
    root.textContent='此功能目前僅供幹部與管理員使用。';return;
  }
  const store=newsStore(db,user);
  function open(section,id,writeHistory=false){
    if(writeHistory&&(session?.busy||(session?.dirty&&!confirm('離開會放棄未儲存的修改，確定離開嗎？')))){
      history.replaceState(null,'',session.url);
      return;
    }
    dispose();
    const active=()=>session===state&&firebase.auth().currentUser?.uid===user.uid&&window.BGCEnrollment.staff(user.uid);
    const state={dirty:false,busy:false,active,saved:key=>{
      history.replaceState(null,'','?id='+key+'#write');
      state.url=location.href;
    }};
    session=state;
    const body=el('div','press-panel');
    if(admin){
      if(writeHistory)history.replaceState(null,'','/news/admin/'+(id?'?id='+id:'')+'#'+section);
      state.url=location.href;
      const tabs=el('nav','press-tabs');tabs.setAttribute('aria-label','首頁管理');
      for(const [name,text] of [['write',id?'編輯貼文':'撰寫貼文'],['library','貼文列表'],['carousel','首頁輪播']]){
        const b=button(text,()=>{if(section!==name)open(name,null,true);});
        if(section===name)b.setAttribute('aria-current','page');tabs.append(b);
      }
      const info=el('div','press-row press-between');
      info.append(el('small','press-hint','測試期間僅幹部與管理員可見'),link('查看首頁','/'));
      info.lastChild.target='_blank';info.lastChild.rel='noopener';
      root.append(info,tabs);
    }
    root.append(body);
    body.textContent='正在載入…';
    async function load(){
      if(!admin&&id){
        const [{cleanBody},item]=await Promise.all([import('./content.mjs?v=ed1'),store.read(id)]);
        if(!active())return;
        document.title=item.title+' · 守夜人桌遊社';
        if(header)title().textContent='首頁貼文';
        const footer=el('div','press-row press-between');
        footer.append(link('← 所有貼文','/news/'),link('編輯貼文','/news/admin/?id='+id+'#write'));
        const article=story(item,cleanBody);
        if(originals.has(id)){
          footer.append(link('原站文章',originals.get(id)));
          article.append(el('small','press-hint','此處與原站文章共用按讚和留言，社員也能看到這些互動。'));
        }
        body.replaceChildren(article,footer);
        // Only a server-confirmed, published detail page can mount a discussion.
        if(originals.has(id)||window.BGCEnrollment.newsActivity?.(user.uid)){
          try{
            state.dispose=window.BGCMountPost({
              ...discussionFor(db,id),target:article,title:originals.has(id)?'原站文章':item.title,user,active
            });
          }catch{
            article.append(el('p','press-error','暫時無法載入留言，請稍後重新整理。'));
          }
        }
      }else if(section==='library'||!admin){
        const listing=el('div',admin?'press-index':'press-grid');
        const controller=new AbortController();
        state.dispose=()=>controller.abort();
        const observe=admin?null:articleCounts(user,controller.signal);
        const msg=el('p','press-feedback');
        msg.setAttribute('role','status');
        let cursor=null;
        const more=button('載入更多貼文',async()=>{
          if(more.disabled)return;
          more.disabled=true;msg.textContent='讀取貼文中…';
          try{
            const page=await store.page(!admin,cursor);
            if(!active())return;
            for(const row of page.rows){
              if(!admin){
                const item=card(row);
                item.dataset.discussion=discussionPath(row.id);
                const summary=el('small','press-counts');
                summary.innerHTML='按讚 <b data-likes>—</b>　留言 <b data-comments>—</b>';
                item.querySelector('.press-card-info').append(summary);
                listing.append(item);
                observe(item);
                continue;
              }
              const entry=el('div','press-line'),info=el('div','press-line-info');
              const published=row.status==='published';
              info.append(el('small','', (published?'已上架':'草稿')+(originals.has(row.id)?'　原站匯入':'')+'　'+date(row.updatedAt)+' 更新'),el('strong','',row.title));
              entry.append(info);
              if(published)entry.append(link('查看','/news/?id='+row.id));
              entry.append(button('編輯',()=>open('write',row.id,true)));
              listing.append(entry);
            }
            cursor=page.next;more.hidden=!cursor;
            msg.textContent=listing.children.length?'':'目前還沒有貼文。';
          }catch(e){msg.textContent=readableError(e);}
          finally{more.disabled=false;}
        },'press-more');
        body.replaceChildren(listing,more,msg);
        if(admin){
          const tools=el('div','press-row press-between');
          tools.append(el('h2','','貼文列表'),button('＋ 新增貼文',()=>open('write',null,true),'press-main'));
          body.prepend(tools);
        }
        more.click();
      }else if(section==='carousel'){
        const {curate}=await import('./curate.mjs?v=swipe1');
        if(active())await curate(body,db,store,state);
      }else{
        const [{editor},previous]=await Promise.all([import('./editor.mjs?v=ed1'),id?store.read(id,true):null]);
        if(active())editor(body,store,state,previous);
      }
    }
    load().catch(e=>{
      if(active()){
        const msg=el('p','press-error',readableError(e));msg.setAttribute('role','alert');
        body.replaceChildren(msg,link('返回貼文列表',admin?'/news/admin/#library':'/news/'));
      }
    });
  }
  const id=new URL(location.href).searchParams.get('id');
  if(id!==null&&!validKey(id)){root.textContent='找不到這篇貼文。';return;}
  const route=()=>admin&&['#library','#carousel'].includes(location.hash)?location.hash.slice(1):'write';
  if(admin)followTab=()=>{
    const tab=route();
    open(tab,tab==='write'?new URL(location.href).searchParams.get('id'):null,true);
  };
  open(route(),route()==='write'?id:null);
});
