// Share the catalogue's IDs, aliases and links. Only titles from a single
// visible meeting are considered, never its roster or the signup wish list.
import {identify,listedTitles} from '../meetings/library.mjs?v=tw2';
import {coverId,isCover} from '../meetings/cover-store.mjs?v=ops1';
import {CLOUD_PILOT,MEETINGS_PUBLIC_ENABLED,seatTesters} from '../meetings/config.mjs';
import {server} from './store.mjs';

const titles=new Map(listedTitles.map(({id,names})=>[id,names[0]]));
const pool=[...titles.values()].filter(name=>identify(name).cover);
const displayCount=4;

export function tableGames(meeting){
  if(!['開放選位','已結束'].includes(meeting?.status))return [];
  // The meeting records a single start time. Resolve ties by table number
  // and the host's game order, keeping the first occurrence of each game.
  const names=new Map();
  const tables=[...(meeting.tables||[])].sort((a,b)=>(a.order??Infinity)-(b.order??Infinity));
  for(const table of tables){
    if(table.closed)continue;
    for(const game of table.games||[]){
      const name=typeof game==='string'?game:game?.name;
      if(typeof name!=='string'||!name.trim())continue;
      const {id}=identify(name);
      if(id!=='?'&&!names.has(id))names.set(id,name.trim());
    }
  }
  return [...names.values()];
}

async function recentGames(db,uid,staff,active){
  // The seating pointer also checks the preview window and the latest
  // registration. Never enumerate meeting history for ordinary members.
  const {firestoreStore}=await import('../meetings/store.mjs?v=hosts3');
  if(!active())return [];
  const [board]=await firestoreStore(db,true,uid,true).all();
  if(board||!staff||!active())return tableGames(board);
  const history=await db.collection('meetingAdminPilot').orderBy('opens','desc').limit(5).get(server);
  const [latest]=history.docs.map(doc=>doc.data()).filter(m=>m.status==='已結束')
    .sort((a,b)=>(b.when??b.opens)-(a.when??a.opens));
  return tableGames(latest);
}

function* shuffled(random){
  const remaining=pool.slice();
  // Limit the fallback even if every sampled entry has been withdrawn.
  for(let left=displayCount*3;left>0&&remaining.length;left--){
    const i=Math.floor(random()*remaining.length);
    yield remaining[i];
    remaining[i]=remaining[remaining.length-1];
    remaining.pop();
  }
}

// Look up just the relevant keys. A single bounded query checks overrides,
// custom games and removals together, without reading the entire catalogue.
async function matches(db,names,staff,canRead,active){
  const keys=canRead?await Promise.all(names.map(coverId)):[];
  if(!active())return [];
  const records=new Map();
  if(canRead){
    const collection=staff?'meetingGameLibrary':'meetingGameTitles';
    const rows=await db.collection(collection)
      .where(firebase.firestore.FieldPath.documentId(),'in',keys).limit(keys.length).get(server);
    for(const doc of rows.docs)records.set(doc.id,doc.data());
  }
  const results=[];
  for(const [i,name] of names.entries()){
    const key=keys[i],row=records.get(key);
    const game=identify(name);
    let title=titles.get(game.id);
    if(row){
      if(!row.name||identify(row.name).id!==game.id||staff&&row.hidden!==false)continue;
      title=staff?row.displayName||row.name:title||row.name;
    }
    if(title)results.push({title,key,cover:game.cover,genre:game.genre,summary:row?.how||game.how,
      href:'/meetings/library/?rules=1&book='+encodeURIComponent(game.id)});
  }
  return results;
}

async function collect(db,candidates,staff,canRead,active){
  const items=[],seen=new Set();
  const source=candidates[Symbol.iterator]();
  while(active()&&items.length<displayCount){
    const batch=[];
    while(batch.length<(items.length?displayCount*2:displayCount)){
      const {value,done}=source.next();
      if(done)break;
      const {id}=identify(value);
      if(!seen.has(id)){batch.push(value);seen.add(id);}
    }
    if(!batch.length)break;
    const found=await matches(db,batch,staff,canRead,active);
    items.push(...found.slice(0,displayCount-items.length));
  }
  return items;
}

export async function recommendations(db,user,staff,active,random=Math.random){
  const canRead=CLOUD_PILOT&&(staff||MEETINGS_PUBLIC_ENABLED||Object.hasOwn(seatTesters,user.uid));
  let games=[];
  if(canRead){
    try{games=await recentGames(db,user.uid,staff,active);}
    catch{ /* The built-in catalogue remains usable without seating access. */ }
  }
  let items=await collect(db,games,staff,canRead,active);
  const weekly=items.length>0;
  // Don't fill short lineups with unrelated games or previous meetings.
  if(!weekly)items=await collect(db,shuffled(random),staff,canRead,active);
  if(!active())return [];
  return Promise.all(items.map(async ({key,genre,...item})=>{
    if(canRead){
      const art=(await db.collection('meetingGameCovers').doc(key).get(server)).data();
      if(isCover(art?.image))item.cover=art.image;
    }
    return {...item,label:[weekly?'近期開桌':'典籍精選',genre].filter(Boolean).join(' · ')};
  }));
}
