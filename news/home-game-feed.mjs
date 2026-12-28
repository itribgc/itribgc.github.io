// Keep references to tables in the private binding only. The two public
// documents carry game names, never meeting IDs, dates, seats or people.
import {identify} from '../meetings/library.mjs?v=tw2';
import {server} from './store.mjs';

export const displayCount=4;

export function tableEntries(meeting){
  if(!['開放選位','已結束'].includes(meeting?.status))return [];
  const games=new Map();
  // Preserve the source indices for rules checks even after sorting by table.
  const tables=(meeting.tables||[]).map((table,t)=>({table,t}))
    .sort((a,b)=>(a.table.order??Infinity)-(b.table.order??Infinity));
  for(const {table,t} of tables){
    if(table.closed)continue;
    for(const [g,game] of (table.games||[]).entries()){
      const name=typeof game==='string'?game:game?.name;
      if(typeof name!=='string'||!name.trim()||name.length>200)continue;
      const {id}=identify(name);
      if(id!=='?'&&!games.has(id))games.set(id,{name,position:{t,g}});
    }
  }
  return [...games.values()];
}

export async function readTitles(db,active){
  // A scheduled, cancelled or superseded current board is deliberately
  // unreadable. Only that case may fall through to the completed lineup.
  for(const slot of ['current','last']){
    if(!active())return [];
    let doc;
    try{
      doc=await db.collection('clubHomeGames').doc(slot).get(server);
    }catch(error){
      if(slot==='current'&&error.code==='permission-denied')continue;
      throw error;
    }
    if(!doc.exists)continue;
    const data=doc.data(),names=data?.titles;
    if(!Array.isArray(names)||Object.keys(data).length!==1||names.length>displayCount||
      names.some(name=>typeof name!=='string'||!name.trim()||name.length>200)){
      throw Error('推薦清單格式不正確');
    }
    if(names.length)return names.map(name=>name.trim());
  }
  return [];
}

export async function saveTitles(db,meeting,entries){
  const slot=meeting.status==='已結束'?'last':'current';
  if(!meeting.id||!['開放選位','已結束'].includes(meeting.status)||entries.length>displayCount)
    throw Error('例會資料尚未就緒');
  const batch=db.batch();
  batch.set(db.collection('clubHomeGameSources').doc(slot),{
    sid:meeting.id,positions:entries.map(({position})=>position)
  });
  batch.set(db.collection('clubHomeGames').doc(slot),{titles:entries.map(({name})=>name)});
  await batch.commit();
}
