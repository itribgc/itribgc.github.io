// Loaded only when the section approaches the viewport. Reuse the catalogue's
// aliases, cover keys and deep links rather than duplicating the game database.
import {identify,listedTitles,choices} from '../meetings/library.mjs?v=tw2';
import {coverId,isCover} from '../meetings/cover-store.mjs?v=ops1';
import {CLOUD_PILOT,MEETINGS_PUBLIC_ENABLED,seatTesters} from '../meetings/config.mjs';
import {server} from './store.mjs';

const titles=new Map(listedTitles.map(({id,names})=>[id,names[0]]));
const pool=[...titles.values()].filter(name=>identify(name).cover);

export function tableGames(meeting){
  if(!['開放選位','已結束'].includes(meeting?.status))return [];
  const names=[];
  for(const table of meeting.tables||[]){
    if(table.closed)continue;
    for(const game of table.games||[]){
      const name=typeof game==='string'?game:game?.name;
      if(typeof name==='string'&&name.trim())names.push(name.trim());
    }
  }
  return choices(names);
}

async function recentGames(db,uid,staff,active){
  // The seating pointer also checks the preview window and the latest
  // registration. Never enumerate meeting history for ordinary members.
  const {firestoreStore}=await import('../meetings/store.mjs?v=hosts3');
  if(!active())return [];
  const [board]=await firestoreStore(db,true,uid,true).all();
  const games=tableGames(board);
  if(games.length||!staff||!active())return games;
  const history=await db.collection('meetingAdminPilot').orderBy('opens','desc').limit(5).get(server);
  const ended=history.docs.map(doc=>doc.data()).filter(m=>m.status==='已結束')
    .sort((a,b)=>(b.when??b.opens)-(a.when??a.opens));
  for(const m of ended){
    const names=tableGames(m);
    if(names.length)return names;
  }
  return [];
}

async function lookup(db,name,staff,canRead,active){
  const game=identify(name);
  let title=titles.get(game.id),cover=game.cover,summary=game.how;
  if(canRead){
    const id=await coverId(name);
    if(!active())return;
    if(staff){
      const row=(await db.collection('meetingGameLibrary').doc(id).get(server)).data();
      if(row){
        if(row.hidden!==false||!row.name||identify(row.name).id!==game.id)return;
        title=row.displayName||row.name;
        summary=row.how||summary;
      }
    }else{
      const index=await db.collection('meetingGameTitles')
        .where(firebase.firestore.FieldPath.documentId(),'==',id).limit(1).get(server);
      if(index.size){
        const saved=index.docs[0].data().name;
        if(!saved||identify(saved).id!==game.id)return;
        title=title||saved;
      }
    }
    if(!title||!active())return;
    const art=(await db.collection('meetingGameCovers').doc(id).get(server)).data();
    if(isCover(art?.image))cover=art.image;
  }
  if(!title)return;
  return {title,cover,summary,genre:game.genre,
    href:'/meetings/library/?rules=1&book='+encodeURIComponent(game.id)};
}

export async function recommendation(db,user,staff,active,random=Math.random){
  const canRead=CLOUD_PILOT&&(staff||MEETINGS_PUBLIC_ENABLED||Object.hasOwn(seatTesters,user.uid));
  let games=[];
  if(canRead){
    try{games=await recentGames(db,user.uid,staff,active);}
    catch{ /* The built-in catalogue can still be used without seating access. */ }
  }
  for(const weekly of [true,false]){
    const candidates=weekly?games:pool.slice();
    // Sample without replacement and skip hidden or unrecognised titles.
    for(let tries=0;tries<5&&candidates.length&&active();tries++){
      const [name]=candidates.splice(Math.floor(random()*candidates.length),1);
      const item=await lookup(db,name,staff,canRead,active);
      if(item)return {...item,label:[weekly?'近期開桌':'典籍精選',item.genre].filter(Boolean).join(' · ')};
    }
  }
}
