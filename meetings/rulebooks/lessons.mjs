import {identify} from '../library.mjs?v=tw2';
import {hasFadedPreview} from './lesson-preview.mjs?v=box1';
import {lessonFiles} from './lesson-files.mjs?v=film166';
import {describeTime,lessonState} from './lesson-index.mjs?v=1';

// An edited label or BGG ID must never select another game's video.
export function originalLesson(game){
 const lesson=lessonFiles.get(game?.id);
 return lesson&&lesson.bgg===game.bgg&&identify(game.canonical).id===game.id?lesson:null;
}

export function lessonFor(game){
 if(!game?.canonical)return null;
 const id=identify(game.canonical).id;
 const current=lessonState(id);
 if(!current||current.mode==='base')return originalLesson(game);
 // A custom title can borrow a rulebook, never another title's upload.
 if(current.mode==='hide'||current.bgg!==(game.bgg??0)||id!==(game.catalogKey??game.id))return null;
 return {drive:current.drive,bgg:current.bgg,title:game.canonical,length:describeTime(current.seconds),uploaded:true};
}
export const hasLessonKey=id=>{
 const current=lessonState(id);
 return !current||current.mode==='base'?lessonFiles.has(id):current.mode==='show';
};

export function lessonPlayers(game){
 const guide=lessonFor(game);
 if(!guide)return [];
 return [guide].filter(clip=>/^[\w-]{20,100}$/.test(clip?.drive||'')).map(clip=>{
  const file='https://drive.google.com/file/d/'+clip.drive;
  return {faded:clip.uploaded===true||hasFadedPreview(clip.drive),url:file+'/view',embed:file+'/preview',edition:clip.edition,length:clip.length,note:clip.note};
 });
}
