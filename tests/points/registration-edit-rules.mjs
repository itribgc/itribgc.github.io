import {readFileSync} from 'node:fs';

// Patch only the current private ruleset. The fragment is not the deployed ruleset.
export function registrationEditRules(base){
  const fragment=readFileSync(new URL('./registration.rules.fragment',import.meta.url),'utf8').replaceAll('\r\n','\n');
  const match='    match /clubMeetingRounds/{sid} {';
  const start='      function editForm(r,d){',anchor='      function removeForm(r,d){';
  const section=base.indexOf(match),end=base.indexOf('\n    }',section),pos=base.indexOf(anchor);
  if(section<0||section!==base.lastIndexOf(match)||pos<section||pos>=end||pos!==base.lastIndexOf(anchor)||
     !base.slice(section,pos).includes('function staffRound(){return attUser() && attStaff();}')||
     base.includes(start)||fragment.indexOf(start)<0||fragment.indexOf(anchor)<=fragment.indexOf(start))
    throw Error('請確認目前使用的例會報名規則版本。');
  const insert=fragment.slice(fragment.indexOf(start),fragment.indexOf(anchor));
  return base.slice(0,pos)+insert.replaceAll('\n',base.includes('\r\n')?'\r\n':'\n')+base.slice(pos);
}
