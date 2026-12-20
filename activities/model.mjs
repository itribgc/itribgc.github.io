// Both forms and reports use the published order. Published question text is immutable.
export const limits=Object.freeze({blocks:8,options:10,title:80,description:3000,label:160,info:1000,option:80,answer:1000});
export const kinds=Object.freeze({info:'文字說明',single:'單選題',multi:'多選題',text:'文字回覆'});
export function block(kind) {
  return {kind,label:'',options:['single','multi'].includes(kind)?['','']:[],required:false,onlyGoing:kind!=='info'};
}
export function blank(){
  return {title:'',description:'',deadline:'',blocks:[],onHome:true,onForum:false};
}
export function placement(data,required=true){
  const onHome=data.onHome===true,onForum=data.onForum===true;
  if(required&&!onHome&&!onForum)throw Error('請選擇要發布到首頁、社員論壇，或同時勾選兩處。');
  return {onHome,onForum};
}
export function channels(survey){
  return [survey.onHome===true?'首頁':'',survey.onForum===true?'社員論壇':''].filter(Boolean).join('、')||'尚未選擇';
}
export function time(value,seconds=false) {
  if(!value)return '';
  const date=new Date((value.toMillis?.()??Number(value))+8*3600000);
  return Number.isFinite(date.getTime())?date.toISOString().slice(0,seconds?19:16).replace('T',' '):'';
}
export function parseDeadline(value){
  if(!value)return null;
  const date=new Date(value+':00+08:00');
  if(!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value)||time(date).replace(' ','T')!==value)
    throw Error('請確認截止日期和時間。');
  return date;
}
export function editable(data,copy=false){
  if(!data)return blank();
  return {title:data.title,description:data.description,deadline:copy?'':time(data.closesAt).replace(' ','T'),
    ...placement(data,false),
    blocks:data.blocks.map(q=>({...q,options:[...q.options]}))};
}
export function expired(survey,now=Date.now()){
  return !!survey.closesAt&&(survey.closesAt.toMillis?.()??Number(survey.closesAt))<=now;
}
export function open(survey,now=Date.now()){
  return survey.status==='open'&&!expired(survey,now);
}
export function stateLabel(survey){
  return survey.status==='draft'?'草稿':open(survey)?'開放中':'已截止';
}
function clean(value,max,field,required=false){
  const s=typeof value==='string'?value.trim():'';
  if(required&&!s)throw Error('請填寫'+field+'。');
  if(s.length>max)throw Error(field+'最多 '+max+' 字。');
  return s;
}
export function definition(draft,publish=false,now=Date.now()){
  const title=clean(draft.title,limits.title,'活動名稱',true);
  const description=clean(draft.description,limits.description,'活動說明');
  const closesAt=parseDeadline(draft.deadline);
  if(publish&&closesAt&&closesAt.getTime()<=now)throw Error('截止時間必須晚於現在，或留空改為手動截止。');
  if(!Array.isArray(draft.blocks)||draft.blocks.length>limits.blocks)throw Error('最多新增 '+limits.blocks+' 個項目。');
  const blocks=draft.blocks.map((q,i)=>{
    const prefix='第 '+(i+1)+' 項的';
    if(!Object.hasOwn(kinds,q.kind))throw Error('請確認'+prefix+'題型。');
    const info=q.kind==='info',hasChoices=['single','multi'].includes(q.kind);
    const label=clean(q.label,info?limits.info:limits.label,prefix+(info?'說明':'題目'),true);
    const options=hasChoices?q.options.map((v,j)=>clean(v,limits.option,prefix+'選項 '+(j+1),true)):[];
    if(hasChoices&&(options.length<2||options.length>limits.options))throw Error(prefix+'選項需有 2 至 '+limits.options+' 個。');
    if(new Set(options.map(v=>v.normalize('NFKC').toLowerCase())).size!==options.length)
      throw Error(prefix+'選項重複了，請修改。');
    return {kind:q.kind,label,options,required:!info&&q.required===true,onlyGoing:q.onlyGoing===true};
  });
  return {title,description,blocks,closesAt,...placement(draft,publish)};
}
export const hidden=(q,going)=>q.onlyGoing&&going!==true;
function missing(message,field){throw Object.assign(Error(message),{field});}
export function response(survey,going,values){
  if(typeof going!=='boolean')missing('請選擇是否參加。','going');
  const answers={};
  survey.blocks.forEach((q,i)=>{
    const key='q'+i, value=values[key];
    if(q.kind==='info'||hidden(q,going)){answers[key]=null;return;}
    const choice=q.kind==='multi';
    let answer=choice?(Array.isArray(value)?value:[]):clean(value,limits.answer,'「'+q.label+'」');
    if(!answer.length){
      if(q.required)missing('請回答「'+q.label+'」。',key);
      answers[key]=null;return;
    }
    if(choice){
      if(answer.some(v=>!q.options.includes(v))||new Set(answer).size!==answer.length)
        throw Error('請重新確認「'+q.label+'」的選項。');
      answer=q.options.filter(option=>answer.includes(option));
    }else if(q.kind==='single'&&!q.options.includes(answer))throw Error('請重新選擇「'+q.label+'」。');
    answers[key]=answer;
  });
  return {going,answers};
}
export function questions(survey) {
  return survey.blocks.map((q,i)=>({...q,key:'q'+i})).filter(q=>q.kind!=='info');
}
export function valueFor(q,r) {
  if(hidden(q,r.going))return '不適用';
  const v=r.answers[q.key];
  return Array.isArray(v)?v.join('、'):v||'未填寫';
}
export function stats(survey,rows) {
  const count=rows.filter(r=>r.going).length;
  const groups=questions(survey).filter(q=>q.options.length).map(q=>{
    const values=rows.map(r=>r.answers[q.key]).filter(v=>v!=null);
    return {label:q.label,kind:q.kind,count:values.length,choices:q.options.map(option=>({
      option,count:values.filter(v=>Array.isArray(v)?v.includes(option):v===option).length
    }))};
  });
  return {yes:count,no:rows.length-count,groups};
}
export function csv(survey,rows) {
  const qs=questions(survey);
  const cols=['活動名稱','姓名或站內 ID','是否參加',...qs.map((q,i)=>(i+1)+'. '+q.label),'首次回覆（臺灣時間）','最後修改（臺灣時間）'];
  const cells=rows.map(r=>[survey.title,r.name,r.going?'參加':'不參加',...qs.map(q=>valueFor(q,r)),time(r.createdAt,true),time(r.updatedAt,true)]);
  const quote=v=>'"'+String(v??'').replace(/^(?=\s*[=+@\-＝＋＠－]|[\t\r\n])/u,"'").replaceAll('"','""')+'"';
  return '\uFEFF'+[cols,...cells].map(row=>row.map(quote).join(',')).join('\r\n');
}
