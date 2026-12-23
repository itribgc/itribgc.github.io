import {fallback,starter,starters,colors,titles,faceData,roomURL,publicName} from './starters.mjs?v=20261218r';
import {articleInfo,guideMeta,threadLink,validId,showCover} from '../site-notices/articles.mjs?v=eng1';
import {newsScope} from '../news/discussion.mjs?v=eng1';

const server={source:'server'};
const el=(tag,text='',css='')=>{
  const node=document.createElement(tag);
  node.textContent=text;if(css)node.className=css;return node;
};
const iconName='守夜人-官方';
export function officialPortrait(){
  const img=new Image();img.src='/cabin/avatars/official.webp';img.className='club-chat-img';img.alt='';
  return [img,document.createTextNode(iconName)];
}
export async function memberRealName(db,uid,{includeAdmin=false}={}) {
  if(!validId(uid))return '本名待補';
  const admin=uid===window.BGCMemberLabPolicy?.ADMIN_UID;
  if(admin&&!includeAdmin)return '管理員';
  const name=(await db.collection('memberNames').doc(uid).get(server)).data()?.realName;
  if(name)return name;
  // Before a member completes onboarding, only staff may see an imported roster name.
  const imported=(await db.collection('pilotMemberPoints').doc(uid).get(server).catch(()=>null))?.data()?.realName;
  return imported || (admin?'管理員（本名待補）':'本名待補');
}
function modal(title,signal) {
  const dialog=el('dialog','','club-modal'),top=el('div','','club-modal-head');
  const exit=el('button','×','club-modal-close');exit.type='button';exit.setAttribute('aria-label','關閉');
  dialog.setAttribute('aria-label',title);top.append(el('h2',title),exit);dialog.append(top);
  const dispose=()=>{dialog.close();dialog.remove();};
  exit.onclick=dispose;
  dialog.addEventListener('close',()=>{dialog.remove();signal.removeEventListener('abort',dispose);},{once:true});
  signal.addEventListener('abort',dispose,{once:true});
  document.body.append(dialog);
  return dialog;
}
function cacheFor(uid,suffix,age=0){
  const key='club-avatar-v1:'+uid+':'+suffix;
  try {
    if(age)sessionStorage.setItem(key,String(Date.now()+age));
    return Number(sessionStorage.getItem(key))>Date.now();
  }catch{return false;}
}
export function chooseStarter(db,user,signal,selected,onSave,auto=false,pilot=false){
  const uid=user.uid;
  const decorate=auto&&pilot,lookChoice={banner:colors[0].id,title:titles[0].id};
  const box=modal(decorate?'選擇你的初始造型':'選擇你的頭像',signal);box.classList.add('club-starters');
  const grid=el('div','','club-face-grid'),save=el('button',decorate?'儲存造型':'套用頭像','club-primary'),later=el('button',auto?'稍後再選':'取消');
  const error=el('p','','club-form-error');error.setAttribute('role','alert');
  const footer=el('div','','club-footer');
  for(const p of starters){
    const b=el('button'),img=new Image();
    img.alt='';img.src=p.src;img.width=80;img.height=80;
    b.type='button';b.append(img,el('span',p.name));b.setAttribute('aria-pressed',String(p.id===selected));
    b.onclick=()=>{
      selected=p.id;for(const item of grid.children)item.setAttribute('aria-pressed',String(b===item));
      save.disabled=false;
    };
    grid.append(b);
  }
  footer.append(later,save);save.disabled=!starter(selected);
  const choices=el('div');
  choices.append(el('p',decorate?'請選一款頭像。背景與稱號已預選，都可以在個人小屋免費更換。':'頭像會顯示在小屋、文章、留言和按讚名單。之後可以在個人小屋更換。'),grid);
  if(decorate)for(const [label,options] of [['小屋背景',colors],['稱號',titles]]){
    const group=el('div','','club-free-options club-free-'+options[0].slot);
    group.setAttribute('role','group');group.setAttribute('aria-label',label);
    for(const item of options){
      const b=el('button');b.type='button';
      if(item.color){
        const chip=el('span','','club-color-chip');
        chip.style.backgroundColor=item.color;b.append(chip);
      }
      b.append(el('span',item.name));
      b.setAttribute('aria-pressed',String(lookChoice[item.slot]===item.id));
      b.onclick=()=>{
        lookChoice[item.slot]=item.id;
        for(const other of group.children)other.setAttribute('aria-pressed',String(other===b));
      };
      group.append(b);
    }
    choices.append(el('h3',label),group);
  }
  box.append(choices,error,footer);
  box.addEventListener('close',()=>{if(auto&&!signal.aborted)cacheFor(uid,'later',24*3600000);});
  later.onclick=()=>box.close();
  save.onclick=async()=>{
    if(!starter(selected)||signal.aborted)return;
    const choice=selected,ref=db.collection('memberFaces').doc(uid);
    save.disabled=later.disabled=choices.inert=true;error.textContent='儲存中…';
    try{
      await db.runTransaction(async tx=>{
        const current=await tx.get(ref);
        const look=pilot?await tx.get(db.collection('nightLooks').doc(uid)):null;
        if(signal.aborted||firebase.auth().currentUser?.uid!==uid)throw Error('stale');
        if(auto&&(current.exists||look?.exists))throw Error('changed');
        tx.set(ref,faceData(choice));
        if(decorate)tx.set(look.ref,{avatar:choice,...lookChoice,bio:'',at:firebase.firestore.FieldValue.serverTimestamp()});
      });
      if(signal.aborted)return;
      cacheFor(uid,'chosen',86400000);box.close();onSave(choice);
      window.dispatchEvent(new CustomEvent('club-avatar-change',{detail:{uid}}));
    }catch(e){
      error.textContent=e.message==='changed'?'其他裝置已選好頭像，請重新整理。':'儲存失敗，請確認登入狀態及網路。';
      save.disabled=later.disabled=choices.inert=false;
    }
  };
  box.showModal();
}
export async function offerStarter(db,user,pilot,signal){
  const uid=user.uid;
  if(uid===window.BGCMemberLabPolicy?.ADMIN_UID)return;
  if(document.querySelector('#club-alerts:not([hidden])')||cacheFor(uid,'later')||cacheFor(uid,'chosen')||location.pathname==='/change-password/')return;
  try{
    const [face,look]=await Promise.all([db.collection('memberFaces').doc(uid).get(server),
      pilot?db.collection('nightLooks').doc(uid).get(server):null]);
    if(signal.aborted||firebase.auth().currentUser?.uid!==uid)return;
    if(face.exists||look?.exists){cacheFor(uid,'chosen',86400000);return;}
    if(document.querySelector('dialog[open],#club-alerts:not([hidden])'))return;
    chooseStarter(db,user,signal,null,()=>{},true,pilot);
  }catch{/* A transient failure must not interrupt reading. */}
}

function longPress(link,tip,signal) {
  let timer=0,hideTimer=0,pressed=false;
  function reset(){clearTimeout(timer);}
  function reveal(){
    const r=link.getBoundingClientRect(),box=tip.parentElement.getBoundingClientRect();
    tip.textContent=link.getAttribute('aria-label').replace(/ 的小屋$/,'');
    tip.hidden=false;
    const x=Math.max(6,Math.min(box.width-tip.offsetWidth-6,r.left+r.width/2-box.left-tip.offsetWidth/2));
    tip.style.left=x+'px';tip.style.top=Math.max(4,r.top-box.top-tip.offsetHeight-4)+'px';
    clearTimeout(hideTimer);
    hideTimer=setTimeout(()=>{if(tip.dataset.owner===link.href)tip.hidden=true;},2600);
    tip.dataset.owner=link.href;
  }
  const hide=()=>{if(tip.dataset.owner===link.href)tip.hidden=true;};
  link.onpointerenter=e=>{if(e.pointerType==='mouse')reveal();};
  link.onpointerleave=e=>{reset();if(e.pointerType==='mouse')hide();};
  link.onfocus=()=>{if(link.matches(':focus-visible'))reveal();};
  link.onblur=hide;
  link.oncontextmenu=e=>e.preventDefault();
  link.onpointerdown=e=>{
    reset();pressed=false;
    if(e.pointerType==='mouse')return;
    timer=setTimeout(()=>{pressed=true;reveal();},480);
  };
  link.onpointercancel=link.onpointerup=reset;
  link.addEventListener('click',e=>{
    if(pressed&&e.detail!==0){e.preventDefault();e.stopPropagation();pressed=false;}
  },true);
  signal.addEventListener('abort',()=>{reset();clearTimeout(hideTimer);},{once:true});
}
export function likeDirectory(db,signal) {
  const names=new Map();
  document.addEventListener('click',event=>{
    const btn=event.target.closest('button.club-like-count');
    if(!btn)return;
    event.preventDefault();event.stopPropagation();
    const uids=[...new Set(btn.dataset.likers.split(',').filter(validId))];
    const dialog=modal('按讚的社員',signal),grid=el('div','','club-likers'),tip=el('span','','club-name-tip');
    tip.hidden=true;tip.setAttribute('role','status');
    const more=el('button','顯示更多','club-show-more'),stop=new AbortController();
    dialog.addEventListener('close',()=>stop.abort(),{once:true});
    const hint=el('p',uids.length?'按一下造訪小屋，滑鼠移入或長按可查看名稱。':'目前沒有按讚紀錄。');
    let shown=0;
    function add(){
      for(const uid of uids.slice(shown,shown+20)){
        const link=el('a'),node=el('night-author');
        link.href=roomURL(uid);link.draggable=false;link.className='club-member-link';
        link.setAttribute('aria-label','社員的小屋');
        node.dataset.uid=uid;node.dataset.faceOnly='';link.append(node);grid.append(link);
        if(!names.has(uid))names.set(uid,db.collection('users').doc(uid).get(server).then(d=>publicName(d.data()?.displayName)).catch(()=>{names.delete(uid);return '守夜人';}));
        names.get(uid).then(name=>{
          if(!signal.aborted&&link.isConnected){
            link.setAttribute('aria-label',name+' 的小屋');
            if(tip.dataset.owner===link.href)tip.textContent=name;
          }
        });
        longPress(link,tip,stop.signal);
      }
      shown+=20;more.hidden=shown>=uids.length;
    }
    more.onclick=add;
    dialog.append(hint,grid,more,tip);add();dialog.showModal();
    grid.onscroll=()=>{tip.hidden=true;};
  },{signal,capture:true});
}

const date=new Intl.DateTimeFormat('zh-TW',{year:'numeric',month:'numeric',day:'numeric',timeZone:'Asia/Taipei'});
export function activities(db,uid,signal){
  const info=articleInfo(db),area=el('section','','nw-card club-activity');
  const make=(title,loader)=>{
    const col=el('section'),status=el('p','正在讀取…');
    col.append(el('h2',title),status);area.append(col);
    loader().then(rows=>{
      if(signal.aborted)return;
      const items=rows.filter(Boolean).slice(0,3);
      if(!items.length){status.textContent='目前沒有可顯示的內容。';return;}
      status.remove();
      for(const {title,excerpt,href,cover,at} of items){
        const a=el('a'),copy=el('span'),thumb=el('span',excerpt?'↳':'✎','club-activity-thumb');
        a.href=href;
        copy.append(el('strong',title));
        if(excerpt)copy.append(el('span',excerpt.replace(/@【([^】]+)】/g,'$1')));
        if(at?.toDate)copy.append(el('small',date.format(at.toDate())));
        a.append(thumb,copy);col.append(a);
        if(cover){thumb.textContent='';showCover(thumb,cover);}
      }
    }).catch(()=>{if(!signal.aborted)status.textContent='暫時無法讀取，請稍後再試。';});
  };
  make('近期文章',async()=>{
    const rows=await db.collection('guides').where('authorUid','==',uid).where('status','==','published').orderBy('createdAt','desc').limit(3).get(server);
    return rows.docs.map(d=>{const data=d.data(),article=guideMeta(d.id,data);return article&&{...article,at:data.createdAt};});
  });
  make('近期留言',async()=>{
    const recent=scope=>scope.collection('comments').where('uid','==',uid).orderBy('createdAt','desc').limit(5).get(server);
    const [rows,news]=await Promise.all([recent(db),window.BGCEnrollment?.newsActivity?.()
      ?recent(newsScope(db)).catch(()=>null):null]);
    if(signal.aborted)return [];
    const sources=rows.docs.filter(row=>!row.data().postPath?.startsWith('news:'));
    if(news&&window.BGCEnrollment.newsActivity())sources.push(...news.docs);
    const latest=sources.filter(row=>!Object.hasOwn(row.data(),'deletedAt'))
      .sort((a,b)=>b.data().createdAt.toMillis()-a.data().createdAt.toMillis()).slice(0,5);
    return Promise.all(latest.map(async row=>{
      const data=row.data();
      const meta=await info(data.postPath),href=threadLink(data.postPath,row.id);
      return meta&&href?{...meta,href,at:data.createdAt,excerpt:String(data.content||'').slice(0,100)}:null;
    }));
  });
  return area;
}

export function basicRoom(root,user) {
  const abort=new AbortController(),{signal}=abort,db=firebase.firestore();
  const area=root.querySelector('[data-room]'),message=root.querySelector('[role=status]');
  const uid=new URLSearchParams(location.search).get('uid')||user.uid;
  const mine=uid===user.uid;
  async function render(){
    if(!validId(uid)){message.textContent='小屋連結無效。';return;}
    try{
      const [row,face]=await Promise.all([db.collection('users').doc(uid).get(server),db.collection('memberFaces').doc(uid).get(server)]);
      if(signal.aborted)return;
      if(!row.exists){message.textContent='找不到這位社員。';return;}
      const profile=el('div','','nw-card nw-profile'),cover=el('div','','nw-cover club-basic-cover'),person=el('div','','nw-person');
      const avatar=el('night-author');avatar.dataset.uid=uid;avatar.dataset.faceOnly='';
      const name=el('strong',publicName(row.data()?.displayName));
      person.append(avatar,name);profile.append(cover,person);area.append(profile);message.textContent='';
      if(mine){
        const change=el('button','更換頭像');let chosen=face.data()?.avatar;
        change.onclick=()=>chooseStarter(db,user,signal,chosen,next=>{chosen=next;message.textContent='頭像已更新。';});
        person.append(change);
      }else{
        const back=el('a','返回我的小屋');back.href='/cabin/';person.append(back);
      }
      area.append(activities(db,uid,signal));
    }catch{if(!signal.aborted)message.textContent='小屋暫時無法載入，請確認網路後重新整理。';}
  }
  render();
  return ()=>{abort.abort();area.replaceChildren();};
}
