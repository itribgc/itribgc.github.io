// Keep the stored willingness values compatible with existing registrations.
export const choices = {
  '主動開桌': '主動開桌',
  '需要時可協助': '被動開桌',
  '不開桌': '不開桌'
};
export const sources = {own:'自備桌遊', club:'借用社產', borrowed:'向其他社員借用'};
export const planNames = ['第一套劇本','第二套劇本'];
export const playerLimit = 40;
export const titleLimit = 250;
export const choiceLabel = choice => choices[choice] || choice;

// Only infer missing separators when the whole run can be accounted for.
// Keep the user's spelling and preserve expansions, subtitles and English spaces.
const known = [
  '抵抗組織 阿瓦隆','風聲 黑名單','瘋狂詭宅 第二版','星杯傳說 破曉','榮耀之城 修訂版',
  '工業革命 伯明罕','展翅翱翔 亞洲擴充版','票劵之旅','票券之旅',
  '阿瓦隆','花磚物語','殖民火星','瘋狂詭宅','山中小屋','風聲','狼人殺','星杯傳說破曉',
  '星杯傳說','化裝舞會','化妝舞會','西國建築師','卡坦島','卡坦','卡卡頌','璀璨寶石',
  '鐵道任務','展翅翱翔','方舟動物園','妙語說書人','富饒之城','七大奇蹟','農家樂',
  '情書','矮人礦坑','機密代號','駱駝大賽','大搜查','拉密','牛頭王','誰是牛頭王',
  'Ticket to Ride','Terraforming Mars','Avalon','Azul','Catan','Splendor','Wingspan','Dixit','UNO'
].sort((a,b)=>b.length-a.length);
const expansion = /^(?:擴充|擴展|延伸包|資料片|DLC\b|expansion\b)/i;
function inferNames(value,recognize){
  if(recognize){
    if(recognize(value))return [value];
    const words=value.split(/\s+/u);
    // Split only if every word is an exact, distinct title. A subtitle,
    // a version or a second language for the same game stays attached.
    if(words.length>1){
      const ids=words.map(recognize);
      if(ids.every(Boolean)&&new Set(ids).size===ids.length)return words;
    }
  }
  let rest=value;
  const found=[];
  while(rest){
    const lower=rest.toLowerCase();
    const title=known.find(name=>lower.startsWith(name.toLowerCase()));
    if(!title)break;
    found.push(rest.slice(0,title.length));
    rest=rest.slice(title.length).trimStart();
    if(!rest)return found;
    if(/^[和與及或&＆]/.test(rest)&&rest.length>1)rest=rest.slice(1).trimStart();
  }
  // A space alone is not evidence for two games (e.g. 伊斯坦堡 大盒).
  return [value];
}

const pairs={'《':'》','「':'」','『':'』','（':'）','(':')','【':'】','[':']','"':'"'};
// Punctuation inside these catalogue titles belongs to the name. Keep this
// small list here so filling out the survey never loads the full guide.
const punctuated=/^(?:海王、\s*舔狗、\s*對的人|書櫃、\s*植栽、\s*我的貓|(?:特工解碼|Secret Code)\s*13\s*[+＋]\s*4|1,\s*2,\s*3!\s*Now you see me\.{3}|Air,\s*Land,\s*&\s*Sea|Unmatched:\s*Battle of Legends,\s*Volume (?:One|Two)|Labyrinth:\s*The War on Terror,\s*2001\s*[–—-]\s*\?|Power Grid Deluxe:\s*Europe\/North America)(?=\s|[;；、,，/／+＋|｜]|$)/i;
// Share the same boundaries with the picker so replacing a title in the
// middle of a list never discards neighbouring games or quoted punctuation.
export function gameSegments(input){
  const segments=[],ends=[];
  let part='',start=0;
  function push(end){
    segments.push({start,end,value:part.trim()});
    start=end+1;part='';
  }
  for(let i=0;i<input.length;i++){
    const ch=input[i];
    if(!ends.length&&!part.trim()&&/[a-z1海書特]/i.test(ch)){
      const full=input.slice(i).match(punctuated);
      if(full){
        part+=full[0];
        i+=full[0].length-1;
        continue;
      }
    }
    if(ends.length&&ch===ends.at(-1))ends.pop();
    else if(pairs[ch])ends.push(pairs[ch]);
    else if(!ends.length&&/[;；、,，\r\n/／+＋|｜]/.test(ch)){
      if(!(/[+＋]/.test(ch)&&part.trim()&&expansion.test(input.slice(i+1).trimStart()))){
        push(i);
        continue;
      }
    }
    part+=ch;
  }
  push(input.length);
  return segments;
}
// Older forms wrote an inferred separator before version suffixes. Rejoin
// those labels only within a single source, never across plans or people.
export function gameNames(input,recognize){
  const names=[];
  for(const {value} of gameSegments(input)){
    if(!value)continue;
    if(names.length&&/^(?:大盒(?:版)?|大盒裝|豪華版|典藏版|收藏版|紀念版|修訂版|第二版|第三版|big\s*box(?: edition)?)$/iu.test(value))
      names[names.length-1]+=' '+value;
    else names.push(...inferNames(value,recognize));
  }
  return names;
}

export function duration(value){
  const normalized=value.replace(/[０-９]/g,c=>String(c.charCodeAt(0)-0xff10));
  const match=/^\s*(\d+)\s*(?:分鐘|分)?\s*(?:[~～〜–—至到-]\s*(\d+)\s*(?:分鐘|分)?)?\s*$/.exec(normalized);
  if(!match)return null;
  const minutes=Number(match[1]),minutesMax=Number(match[2]??match[1]);
  return minutes>=1&&minutes<=minutesMax&&minutesMax<=1440 ? {minutes,minutesMax} : null;
}

export function range(min,max){
  if(!min)return '';
  return max&&min!==max ? min+'～'+max : String(min);
}
export function planDetails(plan){
  const players=range(plan.minimum,plan.maximum),minutes=range(plan.minutes,plan.minutesMax);
  return [players&&players+' 人',minutes&&minutes+' 分鐘'].filter(Boolean).join(' · ');
}

// FormData omits disabled fieldsets. Also choose the plan count explicitly so
// hidden drafts can never be included after switching to a different answer.
import {guestName} from './guest.mjs?v=g1';
export function surveyData(fields,recognize){
  const choice=fields.get('choice');
  const fail=(field,message)=>{throw Object.assign(new Error(message),{field});};
  if(!Object.hasOwn(choices,choice))fail('choice','請選擇本週的開桌意願。');
  const count=choice==='不開桌'?0:fields.has('second')?2:1;
  const plans=[];
  for(let i=0;i<count;i++){
    const key=name=>'plan'+i+'-'+name;
    const read=name=>(fields.get(key(name))||'').trim();
    const invalid=(name,message)=>fail(key(name),planNames[i]+'的'+message);
    const names={};
    for(const name of Object.keys(sources)){
      const titles=gameNames(read(name),recognize);
      names[name]=titles.join('；');
      if(names[name].length>titleLimit)invalid(name,sources[name]+'請縮短至 '+titleLimit+' 字以內，包含分隔符號。');
    }
    if(!Object.values(names).some(Boolean))invalid('own','三個來源至少要填一款桌遊。');
    const minimum=Number(read('minimum')),maximum=Number(read('maximum'));
    if(!Number.isInteger(minimum)||minimum<1||minimum>playerLimit)invalid('minimum','最少人數請從選單選擇。');
    if(!Number.isInteger(maximum)||maximum<1||maximum>playerLimit)invalid('maximum','最多人數請從選單選擇。');
    if(maximum<minimum)invalid('maximum','最多人數不能小於最少人數。固定人數請選相同數字。');
    const playTime=duration(read('minutes'));
    if(!playTime)invalid('minutes','遊玩時間請填 1 至 1440 分鐘，例如 90 或 120～150。');
    plans.push({...names,minimum,maximum,...playTime});
  }
  const notes=(fields.get('notes')||'').trim();
  if(notes.length>500)fail('notes','意見回饋請縮短至 500 字以內。');
  const guest=fields.has('guest');
  return {choice,plans,guest,...(guest?{guestName:guestName(fields.get('guestName'))}:{}),notes};
}
