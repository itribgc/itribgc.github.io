import {surveys} from './store.mjs?v=post2';
import {alarm} from './form.mjs?v=post2';
import {open,time} from './model.mjs?v=post2';

const area=document.querySelector('[data-survey-board]');
const forum=area?.dataset.surveyBoard==='forum';
const from=forum?'forum':location.pathname.startsWith('/pwa-test/')?'app':'home';
const channel=forum?'onForum':'onHome';
const enrollment=window.BGCEnrollment;
let dispose=()=>{};

function element(tag,style,text){
  const el=document.createElement(tag);
  el.className=style;
  if(text)el.textContent=text;
  return el;
}
function posting(survey){
  const link=element('a','sv-post');
  link.href='/activities/?id='+encodeURIComponent(survey.id)+'&from='+from;
  const body=element('span','sv-post-copy');
  const info=element('span','sv-post-info');
  info.append(element('strong','sv-post-kind','活動調查'));
  if(survey.closesAt)info.append(element('span','','回覆至 '+time(survey.closesAt)+'（臺灣時間）'));
  body.append(info,element('strong','sv-post-title',survey.title));
  if(survey.description)body.append(element('span','sv-post-brief',survey.description));
  link.append(body,element('span','sv-post-link','填寫或修改回覆 →'));
  return link;
}
function display(user){
  dispose();
  if(!user||user.isAnonymous||!enrollment.ready(user.uid))return;
  let active=true,alarms=[],stop=()=>{};
  const current=()=>active&&enrollment.ready(user.uid)&&firebase.auth().currentUser?.uid===user.uid;
  function clear(){
    for(const cancel of alarms.splice(0))cancel();
    area.hidden=true;
    area.replaceChildren();
  }
  dispose=()=>{active=false;stop();clear();};
  stop=surveys(firebase.firestore(),user).posted(channel,items=>{
    if(!current())return;
    clear();
    for(const survey of items){
      if(!open(survey)||!(/^[A-Za-z0-9]{20}$/.test(survey.id)))continue;
      const card=posting(survey);
      area.append(card);
      alarms.push(alarm(survey,()=>{
        card.remove();
        area.hidden=!area.childElementCount;
      }));
    }
    area.hidden=!area.childElementCount;
  },()=>{
    if(!current())return;
    clear();
    const retry=element('button','sv-post-retry','活動調查暫時無法載入，點此重試');
    retry.type='button';
    retry.onclick=()=>{if(current())display(user);};
    area.append(retry);area.hidden=false;
  });
}
if(area&&enrollment)enrollment.watch(display);
