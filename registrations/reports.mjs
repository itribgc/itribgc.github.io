import {seatTesters,MEETINGS_PUBLIC_ENABLED} from '../meetings/config.mjs';
import {sources,planNames,choiceLabel,range} from './survey.mjs?v=tw2';
import {guestStatus} from './guest.mjs?v=g1';

// Taiwan does not observe DST. Use a fixed sortable format in both the UI and Excel.
export function time(value){
  if(!value)return '';
  const ms=value.toMillis ? value.toMillis() : Date.parse(value);
  return Number.isFinite(ms)?new Date(ms+28800000).toISOString().slice(0,19).replace('T',' '):'';
}

// The compat SDK omits Firestore's createTime. Reading the document metadata
// also recovers the original registration time of previously edited forms.
export function participant(doc){
  const f=doc.fields;
  const numbers=fields=>Object.fromEntries(['minimum','maximum','minutes','minutesMax'].map(key=>[key,Number(fields[key]?.integerValue||0)]));
  const plans=(f.plans?.arrayValue?.values||[]).map(item=>{
    const fields=item.mapValue.fields;
    const plan=numbers(fields);
    for(const key of Object.keys(sources))plan[key]=fields[key]?.stringValue||'';
    return plan;
  });
  // Old registrations did not distinguish ownership. Never attribute a loan
  // to the club or a member when displaying or exporting an old response.
  if(!f.plans&&f.game?.stringValue)plans.push({...numbers(f),legacyGame:f.game.stringValue});
  const decision=f.guestDecision?.mapValue?.fields;
  return {uid:doc.name.split('/').pop(),created:doc.createTime,modified:f.at?.timestampValue||doc.updateTime,
    guestName:f.guestName?.stringValue||'',
    guestDecision:decision?{status:decision.status?.stringValue,at:decision.at?.timestampValue}:null,
    choice:f.choice?.stringValue||'',notes:f.notes?.stringValue||'',guest:f.guest?.booleanValue===true,plans};
}

export async function registrations(project,user,sid,staff){
  const path='https://firestore.googleapis.com/v1/projects/'+encodeURIComponent(project)+
    '/databases/(default)/documents/clubMeetingRounds/'+encodeURIComponent(sid)+'/participants';
  const headers={Authorization:'Bearer '+await user.getIdToken()};
  const rows=[];
  let token='';
  do {
    const url=staff ? path+'?pageSize=250'+(token?'&pageToken='+encodeURIComponent(token):'') : path+'/'+encodeURIComponent(user.uid);
    const res=await fetch(url,{headers,cache:'no-store',redirect:'error'});
    if(!staff&&res.status===404)return [];
    if(!res.ok)throw Error('無法讀取報名紀錄，請確認帳號權限後按「更新場次」。');
    const data=await res.json();
    if(!staff)return [participant(data)];
    rows.push(...(data.documents||[]).map(participant));
    token=data.nextPageToken;
  }while(token);
  return rows.sort((a,b)=>a.created.localeCompare(b.created)||a.uid.localeCompare(b.uid));
}

export async function directory(db,admin){
  const [profiles,books,access,roles]=await Promise.all([
    db.collection('users'),db.collection('pilotMemberPoints'),db.collection('clubAccess'),
    db.collection('clubRoles').where('active','==',true)
  ].map(q=>q.get({source:'server'})));
  const names=new Map(books.docs.map(d=>[d.id,d.data().realName]));
  const disabled=new Set(access.docs.filter(d=>d.data().enabled===false).map(d=>d.id));
  const pilot=new Set([admin,...Object.keys(seatTesters),...roles.docs.map(d=>d.id)]);
  return new Map(profiles.docs.map(d=>[d.id,{
    name:names.get(d.id)||d.data().displayName||'姓名待匯入',
    active:!disabled.has(d.id), eligible:MEETINGS_PUBLIC_ENABLED||pilot.has(d.id)
  }]));
}

export function report(members,people,signed){
  const ids=new Set(people.map(p=>p.uid));
  const name=uid=>members.get(uid)?.name||'姓名待匯入';
  const registered=people.map(p=>{
    const profile=members.get(p.uid),a=signed.get(p.uid);
    const access=!profile?.active?'非現役':profile.eligible?'本場範圍':'尚未開放';
    const self=a?.actor===p.uid&&a?.reason==='本人簽到';
    return {...p,name:name(p.uid),access,arrival:a,actor:a?name(a.actor):'',method:a?(self?'本人簽到':'幹部補簽'):'未簽到'};
  });
  const missing=Array.from(members,([uid,m])=>({uid,...m})).filter(m=>m.active&&!ids.has(m.uid))
    .sort((a,b)=>Number(b.eligible)-Number(a.eligible)||a.name.localeCompare(b.name,'zh-Hant'));
  return {registered,missing};
}

export function csv(round,data,kind){
  const {registered,missing}=data;
  const columns=['例會名稱','例會開始（臺灣時間）','姓名'];
  let rows;
  if(kind==='未報名社員'){
    columns.push('依目前啟用名單比對');
    rows=missing.map(m=>[m.name,m.eligible?'本場範圍':'尚未開放']);
  }else if(kind==='報名結果'){
    columns.push('報名時間（臺灣時間）','最後修改時間（臺灣時間）','開桌意願','希望帶一位朋友',
      ...planNames.flatMap(title=>[...Object.values(sources),'最少人數','最多人數','遊玩分鐘'].map(label=>title+'－'+label)),
      '舊報名桌遊（來源未註明）','意見回饋','目前帳號範圍','朋友姓名','攜伴審核','審核時間（臺灣時間）');
    rows=registered.map(p=>[p.name,time(p.created),time(p.modified),choiceLabel(p.choice),p.guest?'是':'',
      ...planNames.flatMap((_,i)=>{
        const plan=p.plans[i]||{};
        return [...Object.keys(sources).map(key=>plan[key]),plan.minimum||'',plan.maximum||'',range(plan.minutes,plan.minutesMax)];
      }),p.plans[0]?.legacyGame,p.notes,p.access,p.guestName||'',guestStatus(p),time(p.guestDecision?.at)]);
  }else if(kind==='簽到名單'){
    columns.push('簽到狀態','簽到時間（臺灣時間）','登記人','補簽原因','結算時間（臺灣時間）','實發點數');
    rows=registered.map(p=>[p.name,p.method,time(p.arrival?.at),p.actor,p.method==='幹部補簽'?p.arrival.reason:'',
      time(p.arrival?.settledAt),p.arrival?.awarded??'']);
  }else throw Error('未知的報表類型');
  const quote=value=>'"'+String(value??'').replace(/^(?=\s*[=+@-]|[\t\r\n])/,"'").replaceAll('"','""')+'"';
  return '\uFEFF'+[columns,...rows.map(row=>[round.title,round.starts?time(round.starts):'待設定',...row])]
    .map(row=>row.map(quote).join(',')).join('\r\n');
}

export function download(round,data,kind){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([csv(round,data,kind)],{type:'text/csv;charset=utf-8'}));
  a.download=[time(round.starts??round.deadline).slice(0,10),round.title,kind].join('_').replace(/[\\/:*?"<>|\u0000-\u001F]/g,'_')+'.csv';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
