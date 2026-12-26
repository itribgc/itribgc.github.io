import {identify} from '../library.mjs?v=tw2';

// Only confirmed standalone uploads. Display names, search terms and custom
// BGG overrides must never redirect an existing lesson to another game.
const lessons=new Map([
 ['avalon',{bgg:128882,video:'Jl69H3wsKCU',drive:'1VGDI7ahluaqO9hLiW0Q6UGmDuzmy4TAH',length:'1:55',title:'阿瓦隆'}],
 ['?說夢人',{bgg:198454,video:'qe8w5LIwTbc',length:'1:08',title:'說夢人'}],
 ['?估估劃劃',{bgg:3818,video:'OiAEzXhk47c',length:'1:11',title:'估估劃劃'}],
 ['bgg-225694',{bgg:225694,video:'U3JtqpxU6N8',length:'1:11',title:'截碼戰'}],
 ['?炸彈競技場2:基地爭霸戰',{bgg:0,video:'cXiFtd23IsA',length:'1:08',title:'炸彈競技場2：基地爭霸戰'}],
 ['bgg-35677',{bgg:35677,video:'GzMCET5fZrc',length:'1:10',title:'港都情濃'}],
 ['bgg-148949',{bgg:148949,video:'gWFj42EjfMw',length:'1:10',title:'伊斯坦堡',edition:'大盒版基本玩法'}],
 ['stone',{bgg:34635,video:'RmQ7y0vyUPA',length:'1:11',title:'石器時代'}],
 ['bgg-108745',{bgg:108745,video:'p7Syx3TCueU',length:'1:07',title:'四季物語'}],
 ['bgg-196340',{bgg:196340,video:'l0WniOdrlz0',length:'1:06',title:'橫濱',edition:'橫濱紳商傳・基本玩法',note:'0:16–0:31 為路線練習，請跟著動畫與字幕試走。'}],
]);

export function lessonFor(game){
 const lesson=lessons.get(game?.id);
 return lesson&&lesson.bgg===game.bgg&&identify(game.canonical).id===game.id?lesson:null;
}

export const hasLessonKey=id=>lessons.has(id);

// IDs are curated here, never read from the query string or a member's edits.
// A game waiting for a YouTube upload may have a Drive file alone.
export function lessonPlayers(game){
 const guide=lessonFor(game),players=[];
 if(/^[\w-]{11}$/.test(guide?.video||'')){
  players.push({name:'YouTube',url:'https://youtu.be/'+guide.video,
   embed:'https://www.youtube-nocookie.com/embed/'+guide.video+'?playsinline=1&autoplay=1&mute=1&rel=0&hl=zh-TW'});
 }
 if(/^[\w-]{20,100}$/.test(guide?.drive||'')){
  const file='https://drive.google.com/file/d/'+guide.drive;
  players.unshift({name:'Drive',url:file+'/view',embed:file+'/preview'});
 }
 return players;
}
