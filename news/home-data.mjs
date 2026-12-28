import {mergeIssues,original} from '../newsletter/catalog.mjs?v=ed2';
import {guideMeta} from '../site-notices/articles.mjs?v=20261218r';
import {rankMembers} from '../rankings/model.mjs';
import {server} from './store.mjs';

// The shelf mixes three static editions with uploads. A deletion marker has
// no period, so check an apparent static winner before linking to it.
export async function latestIssue(db,active){
  const issues=db.collection('clubNewsletters'),byDate=issues.orderBy('period','desc');
  const docs=new Map();
  let query=byDate;
  while(active()){
    const page=await query.limit(2).get(server);
    for(const doc of page.docs)docs.set(doc.id,doc);
    let latest=mergeIssues(docs.values())[0];
    while(active()&&latest&&original(latest.id)&&!docs.has(latest.id)){
      docs.set(latest.id,await issues.doc(latest.id).get(server));
      latest=mergeIssues(docs.values())[0];
    }
    const last=page.docs.at(-1);
    // Only continue across a tie. mergeIssues uses edit time to break it.
    if(page.size<2||!latest||last.data().period<latest.period)return latest;
    query=byDate.startAfter(last);
  }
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
        select:{fields:['title','summary','category','coverImage','status','createdAt'].map(fieldPath=>({fieldPath}))},
        where:{fieldFilter:{field:{fieldPath:'status'},op:'EQUAL',value:{stringValue:'published'}}},
        orderBy:[{field:{fieldPath:'createdAt'},direction:'DESCENDING'}],limit:1
      }});
      const doc=rows.find(row=>row.document)?.document;
      if(!doc)return null;
      const f=doc.fields;
      const meta=guideMeta(doc.name.split('/').at(-1),{
        title:f.title?.stringValue,summary:f.summary?.stringValue,
        status:f.status?.stringValue,coverImage:f.coverImage?.stringValue
      });
      if(!meta)return null;
      const date=new Date(f.createdAt?.timestampValue);
      const time=Number.isFinite(date.getTime())?date.toLocaleDateString('zh-TW',{
        timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit'
      }):'';
      return {...meta,label:[f.category?.stringValue,time].filter(Boolean).join(' · ')};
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
