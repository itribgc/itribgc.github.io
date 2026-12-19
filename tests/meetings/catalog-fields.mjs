// Apply only to a verified current private ruleset. No change to identities,
// read/write predicates, query limits, title projection or revision checks.
export function catalogFields(base){
 const marker='    match /meetingGameLibrary/{gameId} {';
 const keys="['name','key','how','tip','hidden','rev','at']";
 const anchor='          d.name is string && d.name.size()>0 && d.name.size()<=200 &&';
 const start=base.indexOf(marker),end=base.indexOf('\n    }',start);
 const block=base.slice(start,end);
 if(start<0||end<0||base.lastIndexOf(marker)!==start||block.split(keys).length!==2||block.split(anchor).length!==2)
  throw Error('Expected the current game library validation block.');
 const extra="['name','key','how','tip','hidden','rev','at','displayName','bggId','ruleSource']";
 const checks=String.raw`          (!('displayName' in d) || (d.displayName is string && d.displayName.size()>0 && d.displayName.size()<=200)) &&
          (!('bggId' in d) || (d.bggId is int && d.bggId>=0 && d.bggId<=99999999)) &&
          (!('ruleSource' in d) || (d.bggId>0 && d.ruleSource is map &&
            d.ruleSource.keys().hasOnly(['page','file','language','section']) &&
            d.ruleSource.page is string && d.ruleSource.page.size()<=220 &&
            d.ruleSource.page.matches('^[0-9]+_'+string(d.bggId)+'_[a-zA-Z0-9_-]+[.]html$') &&
            d.ruleSource.file is string && d.ruleSource.file.size()<=240 &&
            d.ruleSource.file.matches('^rules_zh_.+[.]md$') &&
            d.ruleSource.language in ['zh-Hant','zh-Hans'] &&
            d.ruleSource.section is int && d.ruleSource.section>0 && d.ruleSource.section<=100)) &&`;
 return base.slice(0,start)+block.replace(keys,extra).replace(anchor,()=>checks+'\n'+anchor)+base.slice(end);
}
