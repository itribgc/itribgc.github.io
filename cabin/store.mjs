import {isWarden,regalia,visibleLook} from './warden.mjs?v=armor1';
import {awards,defaults,stock,slots} from './catalog.mjs?v=club19';
import {starters,gifts,starter,faceData,fallback,publicName} from './starters.mjs?v=20261218r';
const server={source:'server'};
const stamp=()=>firebase.firestore.FieldValue.serverTimestamp();
const amount=v=>{
  const n=Number(v);
  if(String(v).trim()===''||!Number.isSafeInteger(n)||n<0||n>99999)throw Error('請輸入 0 到 99,999 的整數。');
  return n;
};

export function cabinStore(db,uid){
  const wallet=db.collection('nightWallets').doc(uid),entries=wallet.collection('entries');
  const products=db.collection('nightItems'),looks=db.collection('nightLooks');
  const settings=db.collection('nightSettings').doc('awards');
  const ownedEntry=id=>'buy-'+id;
  function current(){
    if(firebase.auth().currentUser?.uid!==uid)throw Error('登入身分已變更，請重新整理。');
  }

  // Each event has exactly one immutable receipt. Its ID doubles as the inventory key.
  async function record(kind,source='',expected){
    const key=kind==='buy'?ownedEntry(source):kind,receipt=entries.doc(key);
    current();
    return db.runTransaction(async tx=>{
      const [book,existing]=await Promise.all([tx.get(wallet),tx.get(receipt)]);
      if(existing.exists)return false;
      const {balance=0,seq=0}=book.data()||{};
      let delta;
      if(kind==='buy'){
        const builtIn=stock.find(x=>x.id===source);
        const product=builtIn||(await tx.get(products.doc(source))).data();
        if(!product?.active)throw Error('這件造型已下架。');
        if(product.price!==expected)throw Error('價格已變更，請更新商店後再確認。');
        delta=-amount(product.price);
      }else if(kind==='opening'){
        if(balance>=99999)throw Error('餘額已達測試額度。');
        delta=99999-balance;
      }else{
        if(!Object.hasOwn(awards,kind))throw Error('獎勵類型不正確。');
        delta=(await tx.get(settings)).data()?.[kind];
        if(!delta)return false;
      }
      if(balance+delta<0)throw Error('守夜幣不足，沒有扣款。');
      current();
      const data={balance:balance+delta,seq:seq+1,at:stamp()};
      tx.set(wallet,{...data,last:key});
      tx.set(receipt,{...data,kind,source,delta});
      return true;
    });
  }

  async function syncAwards(policy){
    const credited=[];
    for(const kind of Object.keys(awards)){
      if(!policy[kind]||(await entries.doc(kind).get(server)).exists)continue;
      let source='';
      if(kind!=='welcome'){
        const query=kind==='post'
          ?db.collection('guides').where('authorUid','==',uid).where('status','==','published').where('reviewStatus','==','approved')
          :db.collection('comments').where('uid','==',uid);
        source=(await query.limit(1).get(server)).docs[0]?.id;
        if(!source)continue;
      }
      if(await record(kind,source))credited.push(awards[kind]);
    }
    return credited;
  }
  async function load(target,adminPage){
    const privateView=target===uid&&!adminPage;
    // The store lists active products only. A retired purchase can still be
    // worn, and a visitor only needs the three items in the saved look.
    const listing=adminPage?products:privateView?products.where('active','==',true):null;
    const [custom,profile,identity,program,book,receipts]=await Promise.all([
      listing?.get(server),looks.doc(target).get(server),db.collection('users').doc(target).get(server),
      adminPage||privateView?settings.get(server):null,privateView?wallet.get(server):null,privateView?entries.orderBy('seq','desc').get(server):null
    ]);
    current();
    if(!adminPage&&!identity.exists)throw Error('找不到這位社員。');
    const face=!adminPage&&!profile.exists?(await db.collection('memberFaces').doc(target).get(server)).data():null;
    const exclusive=adminPage?[]:regalia(target);
    const items=[...exclusive,...stock,...(adminPage?[]:[...starters,...gifts]),...(custom?.docs||[]).map(d=>({...d.data(),id:d.id}))];
    const history=receipts?.docs.map(d=>d.data())||[];
    const owned=new Set([...exclusive.map(p=>p.id),...stock.filter(p=>!p.price).map(p=>p.id),...starters.map(p=>p.id),...gifts.map(p=>p.id),...history.filter(e=>e.kind==='buy').map(e=>e.source)]);
    const look=visibleLook(target,profile.data()||{...defaults,avatar:(starter(face?.avatar)||fallback(target)).id});
    const needed=new Set([...owned,...Object.keys(slots).map(slot=>look[slot])]);
    for(const item of items)needed.delete(item.id);
    const extra=await Promise.all([...needed].map(id=>products.doc(id).get(server)));
    current();
    for(const doc of extra)if(doc.exists)items.push({...doc.data(),id:doc.id});
    return {items,name:publicName(identity.data()?.displayName),look,owned,history,
      balance:book?.data()?.balance||0,policy:program?.data()||{}};
  }
  return {load,syncAwards,record,
    async save(look,previous){
      const ref=looks.doc(uid);
      await db.runTransaction(async tx=>{
        const old=(await tx.get(ref)).data();
        if(old?.at?!old.at.isEqual(previous.at):!!previous.at)throw Error('其他裝置已更新小屋，請重新整理再編輯。');
        current();
        const {avatar,banner,title,bio}=look;
        if(starter(avatar))tx.set(db.collection('memberFaces').doc(uid),faceData(avatar));
        tx.set(ref,{avatar,banner,title,bio:bio.trim(),at:stamp(),...(isWarden(uid)?{adminOutfit:true}:{})});
      });
    },
    async configure(fields){
      current();
      const policy=Object.fromEntries(Object.keys(awards).map(k=>[k,amount(fields[k])]));
      await settings.set({...policy,at:stamp(),by:uid});
    },
    async upload(slot,name,price,jpeg){
      current();
      if(!Object.hasOwn(slots,slot)||!name.trim()||name.trim().length>32)throw Error('請填寫 1 至 32 字的商品名稱。');
      if(slot==='title'&&name.trim()==='全能者')throw Error('「全能者」為管理員專屬稱號。');
      if(slot!=='title'&&!jpeg)throw Error('請先選擇圖片並確認預覽。');
      const ref=products.doc(slot+'-'+products.doc().id),batch=db.batch();
      batch.set(ref,{slot,name:name.trim(),price:amount(price),active:true,at:stamp(),by:uid});
      if(slot!=='title')batch.set(ref.collection('art').doc('main'),{jpeg});
      await batch.commit();
    },
    async revise(item,price,active){
      const ref=products.doc(item.id);
      await db.runTransaction(async tx=>{
        const old=(await tx.get(ref)).data();
        if(!old?.at.isEqual(item.at))throw Error('其他幹部已更新商品，請重新整理後再操作。');
        current();
        tx.update(ref,{price:amount(price),active,by:uid,at:stamp()});
      });
    }
  };
}
