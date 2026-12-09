export const RACES = [{id:'human',name:'人類'},{id:'elf',name:'精靈'},{id:'goblin',name:'地精'},{id:'orc',name:'獸人'}];
export const GENDERS = [{id:'male',name:'男生'},{id:'female',name:'女生'}];
export const SHAPES = [{id:'fit',name:'精實'},{id:'slender',name:'瘦削'},{id:'plump',name:'臃腫'},{id:'bulky',name:'壯碩'}];
export const THEMES = [['阿瓦隆','泥金裝飾手抄本','看破不說破'],['風聲','黑色電影','先試探一下'],['卡坦島','木刻套色版畫','羊可以換嗎'],['卡卡頌','法式中古壁毯','這塊剛剛好'],['璀璨寶石','文藝復興油畫','聲望收藏家'],['花磚物語','藍白釉彩陶磚','拼出一面風景'],['鐵道任務','Art Deco 旅行海報','下一站守夜人'],['妙語說書人','超現實紙張拼貼','把夢說成故事'],['展翅翱翔','自然史水彩圖鑑','棲地守護者'],['Sushi Go!','日系可愛插畫','布丁留到最後'],['七大奇蹟','古希臘紅繪陶器','文明建築師'],['花火','浮世繪錦繪','提示收到']].map((t,index)=>({name:t[0],style:t[1],title:t[2],index}));
export const CHARACTERS = RACES.flatMap(race=>GENDERS.flatMap(gender=>SHAPES.map((shape,index)=>({id:`${race.id}-${gender.id}-${shape.id}`,race:race.id,gender:gender.id,shape:shape.id,index,sheet:`${race.id}-${gender.id}.png`,rig:`${race.id}-collar-v1`,name:`${race.name}${gender.name}・${shape.name}`}))));
const themed = THEMES.flatMap(t=>[
 {id:`p-avatar-${t.index}`,group:'public',slot:'avatar',name:`${t.name}典藏頭像`,price:t.index===0?0:1200+t.index*50,theme:t.index},
 {id:`p-banner-${t.index}`,group:'public',slot:'banner',name:`${t.name}小屋橫幅`,price:t.index===0?0:900+t.index*25,theme:t.index},
 {id:`p-title-${t.index}`,group:'public',slot:'title',name:t.title,price:t.index===0?0:500+t.index*20,theme:t.index},
 {id:`d-scene-${t.index}`,group:'doll',slot:'scene',name:`${t.name}紙娃娃場景`,price:t.index===0?0:700+t.index*25,theme:t.index}
]);
const parts=CHARACTERS.flatMap((c,i)=>['head','body'].map(slot=>({id:`d-${slot}-${c.id}`,group:'doll',slot,name:`${c.name}${slot==='head'?'頭部':'身體'}`,price:i===0?0:(slot==='head'?450:950)+Math.floor(i/8)*100,character:c.id,race:c.race,gender:c.gender,shape:c.shape,rig:c.rig})));
export const CATALOG=Object.freeze([...themed,...parts].map(i=>Object.freeze(i)));
export const ITEM_BY_ID=new Map(CATALOG.map(i=>[i.id,i]));
export const FREE_IDS=Object.freeze(CATALOG.filter(i=>i.price===0).map(i=>i.id));
export const DEFAULT_LOOK=Object.freeze({avatar:'p-avatar-0',banner:'p-banner-0',title:'p-title-0',head:'d-head-human-male-fit',body:'d-body-human-male-fit',scene:'d-scene-0',avatarSource:'collection',snapshot:null});
export function compatible(head,body){return Boolean(head&&body&&head.slot==='head'&&body.slot==='body'&&head.race===body.race&&head.rig===body.rig);}
export function validateLook(look,owned){if(!look||typeof look!=='object')throw Error('外觀資料不正確。');const clean={};for(const slot of ['avatar','banner','title','head','body','scene']){const i=ITEM_BY_ID.get(look[slot]);if(!i||i.slot!==slot||!owned.has(i.id))throw Error('造型尚未持有或部位不正確。');clean[slot]=i.id;}if(!compatible(ITEM_BY_ID.get(clean.head),ITEM_BY_ID.get(clean.body)))throw Error('頭部與身體需為同種族的共用接點。');if(!['collection','paper'].includes(look.avatarSource))throw Error('頭像來源不正確。');clean.avatarSource=look.avatarSource;clean.snapshot=null;if(look.avatarSource==='paper'){const s=look.snapshot;if(!s||!['head','body','scene'].every(slot=>ITEM_BY_ID.get(s[slot])?.slot===slot&&owned.has(s[slot]))||!compatible(ITEM_BY_ID.get(s.head),ITEM_BY_ID.get(s.body)))throw Error('上身頭像使用了未持有或不相容的造型。');clean.snapshot={head:s.head,body:s.body,scene:s.scene};}return clean;}
