import {filterTitles,identify,normalizeTitle} from './library.mjs?v=rank2';

import {weightId} from './difficulty.mjs?v=weights1';

// The stored title and shared cover key stay unchanged. Rank matches locally
// so that looking up a game also works when the exact term is an alias.
export function catalogueMatches(titles,query){
 const term=normalizeTitle(query);
 if(!term)return titles;
 const id=identify(term).id;
 const number=term.match(/^(?:bgg\s*)?#?\s*(\d+)$/)?.[1];
 const results=[[],[],[],[]];
 const matches=new Set(filterTitles(titles,term));
 if(number)for(const name of titles)if(weightId(name)===Number(number))matches.add(name);
 for(const name of matches){
  const label=normalizeTitle(name),game=identify(name);
  const rank=label===term||game.id===id||(number&&weightId(name)===Number(number))?0:
   label.startsWith(term)?1:label.includes(term)?2:3;
  results[rank].push(name);
 }
 return results.flat();
}
