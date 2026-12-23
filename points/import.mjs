import {integer} from './ledger.mjs?v=ops1';
import {directoryRows,matchDirectory} from './directory.mjs';

const labels=[
  ['姓名',['姓名','社員姓名','社員名稱']],
  ['行政點數',['點數加總','行政點數','點數','積分']],
  ['出席次數',['出席次數','出席']],
  ['UID（選填）',['uid','firebase uid']]
];
export function suggestedColumns(headers){
  const names=headers.map(h=>String(h??'').trim().toLowerCase());
  return labels.map(([,accepted])=>{
    const matches=names.flatMap((v,i)=>accepted.includes(v)?[i]:[]);
    return matches.length===1?matches[0]:-1;
  });
}

export function download(blob,name){
  const link=document.createElement('a'),url=URL.createObjectURL(blob);
  link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function select(options){
  const el=document.createElement('select');
  for(const [value,label] of options)el.add(new Option(label,value));
  return el;
}
function button(label,click){const b=document.createElement('button');b.textContent=label;b.onclick=click;return b;}
let library;
function reader(){
  if(!library)library=new Promise((ok,fail)=>{
    const s=document.createElement('script');s.src='/points/xlsx/read-excel-file-5.8.8.min.js';
    s.onload=()=>ok(window.readXlsxFile);s.onerror=()=>{library=null;fail(Error('無法載入 Excel 讀取元件。'));};document.head.append(s);
  });
  return library;
}
export async function configureImport(file,root,people,review,say,alive){
  root.replaceChildren();
  const read=await reader(),sheets=await read(file,{getSheets:true});
  if(!alive())return;
  const sheet=select(sheets.map(s=>[s.name,s.name])),line=document.createElement('input'),map=document.createElement('div');
  line.type='number';line.min=1;line.value=1;
  const directoryFile=document.createElement('input'),directoryLabel=document.createElement('label'),directoryStatus=document.createElement('p');
  directoryFile.type='file';directoryFile.accept='.xlsx';
  directoryLabel.append('社員 Email 對照表（選填）',directoryFile);
  root.append('工作表 ',sheet,' 標題列 ',line,directoryLabel,directoryStatus,map);
  let directory=null,loadingDirectory=false,selection=0;
  directoryFile.onchange=async()=>{
    const version=++selection;
    ++generation;map.replaceChildren();directory=null;loadingDirectory=true;
    try{
      const file=directoryFile.files[0];
      if(file){
        const sheets=await read(file,{getSheets:true});
        const target=sheets.find(s=>s.name==='社員名單')||(sheets.length===1?sheets[0]:null);
        if(!target)throw Error('請選擇含「社員名單」工作表的檔案。');
        const result=directoryRows(await read(file,{sheet:target.name}));
        if(version!==selection||!alive())return;
        directory=result;
      }
      if(version!==selection||!alive())return;
      loadingDirectory=false;directoryStatus.textContent=directory?'已讀取 '+directory.length+' 筆名單，依姓名及信箱配對。':'';
      await columns();
    }catch(e){if(version===selection&&alive())directoryStatus.textContent=e.message;}
  };
  let generation=0;
  async function columns(){
    if(loadingDirectory)return;
    const check=++generation;map.replaceChildren();
    try{
      const raw=await read(file,{sheet:sheet.value});
      if(check!==generation||!alive())return;
      const headerIndex=integer(line.value,'標題列')-1,headers=raw[headerIndex];
      if(!headers)throw Error('找不到標題列，請檢查列號。');
      const suggested=suggestedColumns(headers);
      const selectors=labels.map(([title],column)=>{
        const s=select([['','選擇欄位'],...headers.map((v,i)=>[i,(i+1)+' · '+(v??'')])]);
        if(suggested[column]>=0)s.value=String(suggested[column]);
        const l=document.createElement('label');l.append(title,s);map.append(l);return s;
      });
      const pairs=document.createElement('div');
      selectors.forEach(s=>s.onchange=()=>pairs.replaceChildren());
      map.append(button('配對社員',()=>{
        pairs.replaceChildren();
        try{
          const cols=selectors.map(s=>s.value===''?-1:Number(s.value));
          if(cols.slice(0,3).includes(-1)||new Set(cols.filter(i=>i>=0)).size!==cols.filter(i=>i>=0).length)throw Error('請分別指定姓名、行政點數及出席次數欄位。');
          const matches=[];
          const sourceNames=raw.slice(headerIndex+1).map(row=>String(row[cols[0]]??'').trim());
          for(const [i,row] of raw.slice(headerIndex+1).entries()){
            if(row.every(v=>v===null||v===''))continue;
            const name=String(row[cols[0]]??'').trim(),uid=String(row[cols[3]]??'').trim();
            const verified=directory?matchDirectory(name,uid,directory,people):null;
            const candidates=verified?people.filter(p=>p.uid===verified.uid):people.filter(p=>uid?p.uid===uid:(p.name===name||p.nickname===name));
            const s=select([['','請核對後指定社員'],['-skip','本次略過'],...people.map(p=>[p.uid,p.name+' · '+(p.email||'無')])]);
            s.value=candidates.length===1&&sourceNames.filter(n=>n===name).length===1?candidates[0].uid:'-skip';
            const label=document.createElement('label');
            label.append('第 '+(headerIndex+i+2)+' 列　'+name+'　點數 '+(row[cols[1]]??'空白')+'　出席 '+(row[cols[2]]??'空白')+(verified?'　'+(verified.email||'')+'　'+verified.reason:''),s);
            const div=document.createElement('div');div.append(label);pairs.append(div);
            matches.push({s,name,points:row[cols[1]],attendance:row[cols[2]]});
          }
          const summary=document.createElement('p');
          function totals(){
            const chosen=matches.filter(m=>m.s.value && m.s.value!=='-skip');
            const skipped=matches.filter(m=>m.s.value==='-skip').length;
            summary.textContent='共 '+matches.length+' 列，已配對 '+chosen.length+'，待指定 '+(matches.length-chosen.length-skipped)+'，略過 '+skipped+'。';
            try{
              const sum=(rows,key)=>rows.reduce((n,m)=>n+BigInt(integer(m[key],key==='points'?'點數':'出席次數')),0n);
              summary.textContent+=' 原表合計 '+sum(matches,'points')+' 點、出席 '+sum(matches,'attendance')+' 人次。已配對合計 '+sum(chosen,'points')+' 點、出席 '+sum(chosen,'attendance')+' 人次。';
            }catch{summary.textContent+=' 請核對空白或非整數的點數與出席欄。';}
          }
          for(const m of matches)m.s.onchange=totals;
          totals();pairs.prepend(summary);
          pairs.append(button('備份並預覽匯入',()=>{
            try{
              const chosen=matches.filter(m=>m.s.value!=='-skip');
              if(!chosen.length||chosen.some(m=>!m.s.value))throw Error('請完成每列配對，或明確選擇略過。');
              if(new Set(chosen.map(m=>m.s.value)).size!==chosen.length)throw Error('多列對應相同 UID，請修正或略過重複列。');
              const items=chosen.map(m=>({uid:m.s.value,realName:m.name,delta:integer(m.points,'點數'),attendance:integer(m.attendance,'出席次數')}));
              if(items.some(i=>!i.realName||i.realName.length>120))throw Error('配對的社員姓名須為 1 至 120 字。');
              if(items.some(i=>i.attendance<0))throw Error('出席次數不能為負數。');
              download(file,'匯入前備份-'+file.name);review(items,'首次 Excel 匯入','import');
            }catch(e){say(e.message);}
          }));
        }catch(e){say(e.message);}
      }),pairs);
    }catch(e){if(alive())say(e.message);}
  }
  line.onchange=sheet.onchange=columns;await columns();
}
