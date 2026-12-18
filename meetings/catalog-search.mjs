import {filterTitles,identify,normalizeTitle} from './library.mjs?v=rank2';

// The stored title and shared cover key stay unchanged. Rank matches locally
// so that looking up a game also works when the exact term is an alias.
export function catalogueMatches(titles,query){
 const term=normalizeTitle(query);
 if(!term)return titles;
 const id=identify(term).id;
 const number=term.match(/^(?:bgg\s*)?#?\s*(\d+)$/)?.[1];
 const results=[[],[],[],[]];
 for(const name of filterTitles(titles,term)){
  const label=normalizeTitle(name),game=identify(name);
  const rank=label===term||game.id===id||(number&&game.bgg===Number(number))?0:
   label.startsWith(term)?1:label.includes(term)?2:3;
  results[rank].push(name);
 }
 return results.flat();
}
