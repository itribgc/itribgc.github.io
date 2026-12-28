import {mergeIssues,original} from '../newsletter/catalog.mjs?v=ed2';
import {guideMeta} from '../site-notices/articles.mjs?v=20261218r';
import {rankMembers} from '../rankings/model.mjs';
import {server} from './store.mjs';

// These short game notes describe the reviewed PDFs, not other uploads
// for the same period. A replacement file does not inherit the old note.
const issueNotes=new Map([
  ['0cf091db4125737e',['卡斯卡迪亞之旅','每輪選一片地形和一隻動物。拼出大片棲地，還要讓動物排成能得分的隊形。']],
  ['20260206',['璀璨寶石','用寶石買發展卡，每張卡都能讓之後的購買更便宜。湊齊指定顏色，還能吸引貴族來訪。']],
  ['20250508',['花磚物語','從工坊挑走同色花磚，鋪上牆時和相鄰的花磚一起計分。小心拿太多，掉到地上會扣分。']],
  ['20250304',['卡坦島','擲骰收集資源，和對手談交易。用木材和磚塊修路，搶先在好地點蓋村莊。']]
]);

export function editionCopy(item){
  const summary=(item.summary||'').trim();
  const lines=summary.split(/\r?\n/);
  const note=lines.at(-1).trim().match(/^《([^《》]{1,40})》\s*(.{1,120})$/u);
  if(note&&note[2].trim()&&lines.length>1){
    return {summary:lines.slice(0,-1).join('\n').trim(),game:note[1].trim(),play:note[2].trim()};
  }
  const key=item.file?item.digest?.slice(0,16):item.id;
  const [game,play]=issueNotes.get(key)||[];
  return {summary,game,play};
}

// The publication list combines uploaded editions and static originals.
// A removal marker has no period. Check only originals that could make the
// first three, and follow a tie across the cutoff in the same order as the shelf.
export async function recentIssues(db,active){
  const issues=db.collection('clubNewsletters'),byDate=issues.orderBy('period','desc');
  const docs=new Map();
  let query=byDate;
  while(active()){
    const page=await query.limit(4).get(server);
    for(const doc of page.docs)docs.set(doc.id,doc);
    let top=mergeIssues(docs.values()).slice(0,3);
    while(active()){
      const check=top.filter(item=>original(item.id)&&!docs.has(item.id));
      if(!check.length)break;
      const edits=await Promise.all(check.map(item=>issues.doc(item.id).get(server)));
      for(const doc of edits)docs.set(doc.id,doc);
      top=mergeIssues(docs.values()).slice(0,3);
    }
    const last=page.docs.at(-1);
    if(page.size<4||top.length===3&&last.data().period<top[2].period)return top;
    query=byDate.startAfter(last);
  }
  return [];
}

function forumPreview(doc){
  if(!doc?.fields)return null;
  const f=doc.fields;
  const meta=guideMeta(doc.name.split('/').at(-1),{
    title:f.title?.stringValue,
    status:f.status?.stringValue,coverImage:f.coverImage?.stringValue
  });
  if(!meta)return null;
  const date=new Date(f.createdAt?.timestampValue);
  const time=Number.isFinite(date.getTime())?date.toLocaleDateString('zh-TW',{
    timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit'
  }):'';
  return {...meta,label:[f.category?.stringValue,time].filter(Boolean).join(' · ')};
}

// Project only the forum preview and member document keys. Neither the full
// article body nor member profiles need to be downloaded on the home page.
export function homeReader(project,user,signal){
  const base='projects/'+encodeURIComponent(project)+'/databases/(default)/documents';
  async function post(method,body){
    const response=await fetch('https://firestore.googleapis.com/v1/'+base+':'+method,{
      method:'POST',cache:'no-store',redirect:'error',signal,
      headers:{Authorization:'Bearer '+await user.getIdToken(),'Content-Type':'application/json'},
      body:JSON.stringify(body)
    });
    if(!response.ok)throw Error('目前無法讀取首頁資料。');
    return response.json();
  }
  return {
    async forum(){
      const rows=await post('runQuery',{structuredQuery:{
        from:[{collectionId:'guides'}],
        select:{fields:['title','category','coverImage','status','createdAt'].map(fieldPath=>({fieldPath}))},
        where:{fieldFilter:{field:{fieldPath:'status'},op:'EQUAL',value:{stringValue:'published'}}},
        orderBy:[{field:{fieldPath:'createdAt'},direction:'DESCENDING'}],limit:4
      }});
      // One leading story followed by up to three distinct compact rows.
      return rows.map(row=>forumPreview(row.document)).filter(Boolean).slice(0,4);
    },
    async members(ids){
      if(!ids.length)return [];
      const matches=await post('batchGet',{
        documents:ids.map(id=>base+'/users/'+id),mask:{fieldPaths:['uid']}
      });
      return matches.filter(row=>row.found).map(row=>row.found.name.split('/').at(-1));
    }
  };
}

// Same exclusions, negative balances and competition ranks as /rankings/.
// Bound the look-ahead for disabled, orphaned and tied accounts.
export async function topThree(db,reader,active){
  const byScore=db.collection('pilotMemberPoints').orderBy('balance','desc');
  const accounts=new Map();
  let query=byScore,rows=[];
  for(const limit of [4,8,8]){
    if(!active())return [];
    const page=await query.limit(limit).get(server);
    if(!active())return [];
    const eligible=new Map();
    for(const doc of page.docs){
      const a=doc.data();
      if(a.enabled!==false&&Number.isSafeInteger(a.balance))eligible.set(doc.id,a);
    }
    const ids=await reader.members([...eligible.keys()]);
    for(const id of ids)if(eligible.has(id))accounts.set(id,eligible.get(id));
    rows=rankMembers(accounts.keys(),accounts).slice(0,3);
    const last=page.docs.at(-1);
    if(page.size<limit||rows.length===3&&rows[2].points>last.data().balance)break;
    query=byScore.startAfter(last);
  }
  return rows;
}
