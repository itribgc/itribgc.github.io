import {issueError} from './catalog.mjs?v=ed1';
export function node(tag,cls='',text=''){
  const elem=document.createElement(tag);
  if(cls)elem.className=cls;
  if(text)elem.textContent=text;
  return elem;
}
export function link(path,cls,text=''){
  const a=node('a',cls,text);a.href=path;a.classList.add('no-push-state');return a;
}
export function button(label,click,cls=''){
  const b=node('button',cls,label);b.type='button';b.onclick=click;return b;
}
export function jacket(item,lazy=true){
  const span=node('span','ed-cover'),image=new Image();
  image.alt='';image.decoding='async';image.src=item.cover;
  if(lazy)image.loading='lazy';
  image.onerror=()=>span.replaceChildren(node('span','ed-missing',item.title));
  span.append(image);return span;
}
export function screen(mode,render){
  const selector='[data-editions="'+mode+'"]';
  function boot(){
    const root=document.querySelector(selector);
    if(!root||root.dataset.bound)return;
    root.dataset.bound='1';
    let state,unwatch;
    const cleanup=()=>{state?.stop?.();state=null;};
    async function show(user){
      cleanup();root.replaceChildren();
      if(!user){root.textContent='請先登入社員帳號。';return;}
      const staff=window.BGCEnrollment.staff(user.uid);
      if(!staff&&mode==='admin'){root.textContent='電子報管理僅供幹部與管理員使用。';return;}
      const active=()=>state===session&&root.isConnected&&window.BGCEnrollment.ready(user.uid);
      const session={root,user,staff,active,db:firebase.firestore()};
      state=session;
      try{await render(session);}
      catch(e){
        if(!active())return;
        root.replaceChildren(node('p','ed-error',issueError(e)),button('重新讀取',()=>show(user)));
      }
    }
    const revisit=e=>{if(e.persisted&&!state?.dirty&&root.isConnected)show(firebase.auth().currentUser);};
    const detach=()=>{
      if(root.isConnected)return;
      cleanup();unwatch?.();window.removeEventListener('pageshow',revisit);
      document.removeEventListener('hy-push-state-load',detach);
    };
    unwatch=window.BGCEnrollment?.watch(show);
    window.addEventListener('pageshow',revisit);
    document.addEventListener('hy-push-state-load',detach);
  }
  boot();document.addEventListener('hy-push-state-load',boot);
}
