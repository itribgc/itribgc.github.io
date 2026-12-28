import {saveCSV,taipeiTime} from '../assets/js/club-csv.mjs?v=ops1';
import {server} from './members.mjs?v=ops1';

const signed=n=>n>0?'+'+n:String(n);
const reason=e=>e.source==='archive'?String(e.reason).replace(/^例會補簽：/,'例會更正：'):e.reason;
const kinds={name:'姓名',attendance:'出席',reset:'歸零',disable:'停用',enable:'啟用',manual:'手動',import:'匯入',meeting:'例會',activity:'特殊活動',year:'年度重置'};
export function historyPanel({db,root,active,name}){
 const choose=root.querySelector('select');
 const list=root.querySelector('[data-list=history]'),state=root.querySelector('[data-list=history-state]');
 const button=n=>root.querySelector('[data-action='+n+']');
 const older=button('older'),csv=button('csv');
 const el=(tag,text)=>{const node=document.createElement(tag);node.textContent=text;return node;};
 let generation=0,cursor;
 function query(uid){
  return uid?db.collection('pilotMemberPoints').doc(uid).collection('transactions').orderBy('revision','desc'):db.collection('clubPointFeed').orderBy('at','desc');
 }
 function row(e){
  const item=document.createElement('article');
  item.className='ledger-line';
  item.append(el('b',name(e.uid)),el('strong',signed(e.delta)+' 點'),el('time',taipeiTime(e.at)),
   el('p',reason(e)),el('small',(kinds[e.source]||'歷史異動')+' · '+e.before+' → '+e.balance+' 點 · 經手 '+name(e.actor)));
  return item;
 }
 async function show(append=false){
  const uid=choose.value,version=++generation;
  if(!append){cursor=null;list.replaceChildren();}
  older.hidden=true;state.textContent='查詢中…';
  try{
   const source=query(uid);
   const page=await (cursor?source.startAfter(cursor):source).limit(25).get(server);
   if(!active()||version!==generation)return;
   list.append(...page.docs.map(doc=>row(doc.data())));
   state.textContent=list.childElementCount?'':'目前沒有調整紀錄。';
   cursor=page.docs.at(-1);older.hidden=page.size<25;
  }catch(e){if(active()&&version===generation)state.textContent='履歷讀取失敗，請確認權限與連線後重新查詢。';}
 }
 choose.onchange=()=>show();
 button('history').onclick=()=>show();
 older.onclick=()=>show(true);
 csv.onclick=async()=>{
  if(!active())return;
  const uid=choose.value;
  choose.disabled=csv.disabled=true;
  try{
   state.textContent='正在準備完整履歷…';
   const rows=[['姓名','增減點數','時間（臺灣）','事由','異動前','異動後','類別','經手人','序號']];
   let last;
   const q=query(uid);
   for(;;){
    const page=await (last?q.startAfter(last):q).limit(100).get(server);
    if(!active())return;
    for(const doc of page.docs){
     const e=doc.data();
     rows.push([name(e.uid),e.delta,taipeiTime(e.at),reason(e),e.before,e.balance,kinds[e.source]||'歷史異動',name(e.actor),e.revision]);
    }
    if(page.size<100)break;
    last=page.docs.at(-1);
   }
   if(rows.length===1){state.textContent='目前沒有可匯出的紀錄。';return;}
   // Network pagination can outlive transient user activation. Open the picker on a fresh click.
   state.textContent='共 '+(rows.length-1)+' 筆。';
   const download=el('button','選擇儲存位置');
   download.onclick=async()=>{
    if(!active()||choose.value!==uid)return;
    download.disabled=true;
    try{state.textContent=await saveCSV((uid?name(uid):'全體社員')+'-點數調整履歷',rows);}
    catch{state.textContent='檔案未儲存，請重新匯出。';}
   };
   state.append(download);
   download.dispatchEvent(new CustomEvent('bgc-ledger-ready',{bubbles:true}));
  }catch{if(active())state.textContent='未能取得全部資料，未匯出不完整的檔案。';}
  finally{csv.disabled=choose.disabled=false;}
 };
 return show;
}
