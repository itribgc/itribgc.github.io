import {identify} from '../library.mjs?v=tw2';
import {lessonFiles} from './lesson-files.mjs?v=film10';

// Neither an edited display name nor a member-provided BGG ID can select
// a different game's video. Drive IDs only come from the release list.
export function lessonFor(game){
 const lesson=lessonFiles.get(game?.id);
 return lesson&&lesson.bgg===game.bgg&&identify(game.canonical).id===game.id?lesson:null;
}

export const hasLessonKey=id=>lessonFiles.has(id);

export function lessonPlayers(game){
 const guide=lessonFor(game);
 if(!guide)return [];
 return [guide,guide.alternate].filter(clip=>/^[\w-]{20,100}$/.test(clip?.drive||'')).map(clip=>{
  const file='https://drive.google.com/file/d/'+clip.drive;
  return {url:file+'/view',embed:file+'/preview',edition:clip.edition,length:clip.length,note:clip.note};
 });
}
