// Share the catalogue's IDs, aliases and links. Only titles from a single
// visible meeting are considered, never its roster or the signup wish list.
import {identify,listedTitles} from '../meetings/library.mjs?v=tw2';
import {coverId,isCover} from '../meetings/cover-store.mjs?v=ops1';
import {CLOUD_PILOT} from '../meetings/config.mjs';
import {displayCount,tableEntries,readTitles,saveTitles} from './home-game-feed.mjs?v=games1';
import {server} from './store.mjs';

const titles=new Map(listedTitles.map(({id,names})=>[id,names[0]]));
const pool=[...titles.values()].filter(name=>identify(name).cover);
export function tableGames(meeting){
  return tableEntries(meeting).map(({name})=>name.trim());
}

async function recentGames(db,uid,active){
  // The seating pointer also checks the preview window and the latest
  // registration. Never enumerate meeting history for ordinary members.
  const {firestoreStore}=await import('../meetings/store.mjs?v=hosts3');
  if(!active())return [];
  const [board]=await firestoreStore(db,true,uid,true).all();
  const live=tableGames(board);
  if(live.length||!active())return live;
  // Drafts and cancellations can occupy the first page. Use the existing
  // index, reading extra pages only if all earlier rows were ineligible.
  const history=db.collection('meetingAdminPilot').orderBy('opens','desc');
  let cursor;
  for(let page=0;page<3&&active();page++){
    const chunk=await (cursor?history.startAfter(cursor):history).limit(5).get(server);
    const ended=chunk.docs.map(doc=>doc.data()).filter(m=>m.status==='已結束')
      .sort((a,b)=>(b.when??b.opens)-(a.when??a.opens));
    for(const meeting of ended){
      const games=tableGames(meeting);
      if(games.length)return games;
    }
    if(chunk.size<5)return [];
    cursor=chunk.docs.at(-1);
  }
  // The bounded lookup could not prove there is no meeting.
  if(active())throw Error('暫時無法確認上一場開桌資料。');
  return [];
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
async function matches(db,names,canRead,active){
  const keys=canRead?await Promise.all(names.map(coverId)):[];
  if(!active())return [];
  const records=new Map();
  if(canRead){
    const rows=await db.collection('meetingGameLibrary')
      .where(firebase.firestore.FieldPath.documentId(),'in',keys).limit(keys.length).get(server);
    for(const doc of rows.docs)records.set(doc.id,doc.data());
  }
  const results=[];
  for(const [i,name] of names.entries()){
    const key=keys[i],row=records.get(key);
    const game=identify(name);
    // The name-only feed has already been filtered against the catalogue.
    let title=titles.get(game.id)||(!canRead?name:null);
    if(row){
      if(!row.name||identify(row.name).id!==game.id||row.hidden!==false)continue;
      title=row.displayName||row.name;
    }
    if(title)results.push({title,key,sourceName:name,cover:game.cover,genre:game.genre,summary:row?.how||game.how,
      href:'/meetings/library/?rules=1&book='+encodeURIComponent(game.id)});
  }
  return results;
}

async function collect(db,candidates,canRead,active){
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
    const found=await matches(db,batch,canRead,active);
    items.push(...found.slice(0,displayCount-items.length));
  }
  return items;
}

// Only publish catalogue hits. Do not copy raw free-text suggestions.
export async function publishTableGames(db,meeting,active){
  if(!active()||!['開放選位','已結束'].includes(meeting.status))return;
  const entries=tableEntries(meeting);
  // Finishing a meeting with every table closed should not erase the
  // previous completed lineup. Current boards are rechecked by rules.
  if(meeting.status==='已結束'&&!entries.length)return;
  const valid=await collect(db,entries.map(({name})=>name.trim()),true,active);
  if(!active())return;
  const selected=new Set(valid.map(item=>item.sourceName));
  await saveTitles(db,meeting,entries.filter(({name})=>selected.has(name.trim())));
}

export async function recommendations(db,user,staff,active,random=Math.random){
  if(!active())return [];
  const canRead=CLOUD_PILOT&&staff;
  // The same title-only publication drives the pilot and a later rollout.
  // Only staff may recover a missing legacy feed, never ordinary members.
  const published=CLOUD_PILOT?await readTitles(db,active):[];
  const games=canRead&&!published.length&&active()?await recentGames(db,user.uid,active):published;
  let items=await collect(db,games,canRead,active);
  const weekly=items.length>0;
  // Don't fill short lineups with unrelated games or previous meetings.
  if(!weekly)items=await collect(db,shuffled(random),canRead,active);
  if(!active())return [];
  return Promise.all(items.map(async ({key,genre,sourceName,...item})=>{
    if(canRead){
      const art=(await db.collection('meetingGameCovers').doc(key).get(server)).data();
      if(isCover(art?.image))item.cover=art.image;
    }
    return {...item,label:[weekly?'近期開桌':'典籍精選',genre].filter(Boolean).join(' · ')};
  }));
}
