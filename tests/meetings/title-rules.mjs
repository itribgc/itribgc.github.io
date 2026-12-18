// Apply to the exact, privately backed-up ruleset. Do not expose staff notes
// or removed names to the member autocomplete.
export function titleRules(base){
 const marker='    match /meetingGameLibrary/{gameId} {';
 if(base.split(marker).length!==2||base.includes('match /meetingGameTitles/'))throw Error('Unexpected rules baseline');
 const index=`    match /meetingGameTitles/{gameId} {
      function matchesGame(){
        let game=getAfter(/databases/$(database)/documents/meetingGameLibrary/$(gameId)).data;
        return request.resource.data.keys().hasOnly(['name']) &&
          request.resource.data.name is string && request.resource.data.name.size()<=200 &&
          request.resource.data.name==(game.get('hidden',false) ? '' : game.name);
      }
      allow list: if roundUser() && request.query.limit<=40;
      allow create,update: if attUser() && attStaff() && gameId.matches('^[0-9a-f]{64}$') && matchesGame();
    }
`;
 return base.replaceAll('\r\n','\n').replace(marker,()=>index+marker);
}
