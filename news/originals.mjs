// Stable source links keep the original discussion and member-facing articles intact.
export const originals=new Map([
  ['club20260608original','/example/2026-06-08-site-user-guide/'],
  ['club20260516original','/example/2026-05-16-city_treasure_hunt/'],
  ['club20260408original','/example/2026-04-08-Orientation/'],
  ['club20260401original','/example/2026-04-01-demon_king_challenge/']
]);
export const importedPath=path=>[...originals.values()].includes(path);

// Hide only the original four slots while the staff feed is active. All
// other GitHub posts and the original page on logout remain available.
export function replaceOriginals(){
  const hidden=[];
  function hide(el){
    if(!el||el.hidden)return;
    hidden.push([el,el.style.display]);el.hidden=true;el.style.display='none';
  }
  for(const link of document.querySelectorAll('a.home-post-card[href],main ul.related-posts>li>a[href]')){
    if(link.origin===location.origin&&importedPath(link.pathname))hide(link.closest('.home-post-card,li'));
  }
  for(const list of document.querySelectorAll('.home-post-list,main ul.related-posts')){
    if(!list.children.length||[...list.children].some(el=>!el.hidden))continue;
    if(list.matches('.home-post-list'))hide(list.closest('.home-post-section'));
    else{
      hide(list);
      if(list.previousElementSibling?.matches('h2[id^="y-"]'))hide(list.previousElementSibling);
    }
  }
  return ()=>{for(const [el,display] of hidden){el.hidden=false;el.style.display=display;}};
}
