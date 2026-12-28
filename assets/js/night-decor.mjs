import {managementTabs} from './management-tabs.mjs?v=d1';
import {nightPassage} from './night-passage.mjs?v=e1';
// Decorative marks have no links, no user content and no backend of their own.
// One mount belongs to the approved staff session and the current Hydejack page.
const flightKey='bgc.night-flight.v1';
let witnessed;
export function nightKey(now){
  const taipei=new Date(now.getTime()+8*3600000);
  const hour=taipei.getUTCHours();
  if(hour>=6&&hour<18)return '';
  if(hour<6)taipei.setUTCDate(taipei.getUTCDate()-1);
  return taipei.toISOString().slice(0,10);
}

const lantern=`
  <defs>
    <linearGradient id="night-brass"><stop stop-color="#a0622f"/><stop offset=".4" stop-color="#ffdc89"/><stop offset="1" stop-color="#b36f35"/></linearGradient>
    <radialGradient id="night-glow"><stop stop-color="#ffec98" stop-opacity=".74"/><stop offset=".4" stop-color="#ffb23b" stop-opacity=".32"/><stop offset="1" stop-color="#fc8521" stop-opacity="0"/></radialGradient>
  </defs>
  <g class="night-swing">
    <circle cx="0" cy="76" r="97" fill="url(#night-glow)"/>
    <path d="M0 -2V25" stroke="#bd8f52" stroke-width="3.5" stroke-dasharray="4 1"/>
    <ellipse cy="28" rx="5" ry="6" fill="none" stroke="#f5cc80" stroke-width="2.6"/>
    <g stroke="#1c1d21" stroke-width="2.6" stroke-linejoin="round" fill="url(#night-brass)">
      <path d="M-14 45Q0 18 14 45L25 53H-25Z"/>
      <path d="M0 35V42M-10 45Q-1 42 10 45" fill="none" stroke-width="2"/>
      <path d="M-20 54H20L15 93H-15Z" fill="#ffc35f" stroke-width="3.5"/>
      <path d="M-18 56L-12 92M18 56L12 92M-18 63H18" stroke="#935335" stroke-width="2"/>
      <path class="night-flame" d="M1 59Q2 70 6 74Q14 87 0 90Q-13 85-6 74L-3 77Q-3 68 1 59" fill="#fff4c4" stroke="none"/>
      <path d="M-16 92H16L22 100H-22ZM-4 101H4L0 109Z"/>
    </g>
  </g>`;
const bird=`<path d="M-13 0L-13 4L-4 3Q1 5 6 1L12-1L7-2Q4-5 1-3L-6 1Z"/>
  <path class="night-wing" d="M-4 1L-12-11L-26-17L-19-17L-24-20Q-10-19 0-6Q12-18 22-14L15-12L18-11L9-10L3 1Z"/>`;
const sky=`
  <defs><radialGradient id="night-haze"><stop stop-color="#4d737a" stop-opacity=".52"/><stop offset="1" stop-color="#225967" stop-opacity="0"/></radialGradient></defs>
  <ellipse cx="140" cy="52" rx="140" ry="52" fill="url(#night-haze)"/>
  <path d="M58 19l1 5 5 1-5 1-1 5-1-5-5-1 5-1ZM198 31l2 6 6 2-6 1-2 6-1-6-6-1 6-2ZM88 64l1 4 4 1-4 1-1 4-1-4-4-1 4-1Z" fill="currentColor"/>
  <circle cx="141" cy="46" r="32" fill="#fff0bc" stroke="#ffebae" stroke-width="1.3"/>
  <path d="M120 39Q127 24 141 26M160 55Q159 63 149 67" stroke="#dbc096" opacity=".6" stroke-width="4" fill="none" stroke-linecap="round"/>
  <path class="night-mist" d="M18 43Q36 31 51 36Q75 22 92 39Q105 36 121 43ZM159 59Q171 51 194 54Q207 41 222 54Q237 50 254 59Z" fill="#fff8dd" opacity=".44"/>
  <g fill="#09191d"><g class="night-bird">${bird}</g><g class="night-bird night-second">${bird}</g></g>`;
const twig=`
  <path class="night-stem" pathLength="1" d="M0 0C29-24 53 18 78 0Q92-10 105-5M46 1C61-10 50-22 64-21M70 4Q76 16 95 14M20-5Q27-20 42-18M78 0Q100-5 101-19" stroke="currentColor" stroke-width="1.9" fill="none"/>
  <g class="night-leaves" fill="currentColor">
    <path d="M28-10Q24-26 14-24Q19-14 28-10M38-17Q47-26 52-20Q47-15 38-17M51-3Q54 10 41 12Q42 1 51-3M58-13Q61-23 72-15Q67-10 58-13M82 13Q88 23 100 20Q93 14 82 13M85 10Q89 0 95 4Q91 12 85 10M95-10Q91-21 100-26Q102-17 95-10M102-9Q108-18 114-13Q113-8 102-9"/>
    <circle cx="12" cy="-12" r="2"/><circle cx="65" cy="-21" r="2.5"/>
  </g>`;
const flower=`<g>${twig}</g><g transform="scale(-1 1)">${twig}</g>
  <path d="M0-14L10 0L0 14L-10 0Z" fill="var(--body-bg,#203638)" stroke="currentColor" stroke-width="2"/>
  <path d="M0-8L2-2L6 0L2 2L0 8L-2 2L-6 0L-2-2Z" fill="currentColor"/>`;

const gear=`<g fill="none" stroke="currentColor">
  <circle r="26" pathLength="120" stroke-dasharray="5 5" stroke-width="12"/>
  <circle r="20.5" stroke-width="8"/><circle r="6" stroke-width="4"/>
  <path d="M19 0H7M-7 0H-19M9 16L4 6M-4-6L-9-16M-9 16L-4 6M4-6L9-16" stroke-width="5"/>
</g>`;
const brass=`
  <path d="M-49-31Q0-70 49-31" fill="none" stroke="currentColor" stroke-width="5" stroke-dasharray="2 6"/>
  <g transform="translate(-29,3)"><g class="night-gear">${gear}</g></g>
  <g transform="translate(29,3) rotate(15)"><g class="night-counter">${gear}</g></g>
  <g class="night-needle">
    <path d="M-3 13L-2-30L0-41L2-30L3 13Z" stroke="#1d3431" fill="var(--night-jade)" stroke-width="1.5"/>
    <circle r="6" fill="#1d3330" stroke="var(--night-jade)" stroke-width="3"/>
  </g>
  <path class="night-lock" d="M0-61L9-51L0-41L-9-51Z" fill="currentColor"/>`;
const stars=`
  <g stroke-linecap="round" stroke-linejoin="round" fill="none" stroke="currentColor" stroke-width="2">
    <path d="M-136 0H-108L-101-5L-94 0H-58M136 0H108L101-5L94 0H58" opacity=".6"/>
    <path class="night-line" pathLength="1" d="M0-46L40-23L40 23L0 46L-40 23L-40-23Z"/>
    <path class="night-line night-detail" stroke="var(--night-jade)" pathLength="1" d="M0-46L-25-14L0 29L25-14L0-46M-40-23L-25-14L25-14L40-23M-40 23L-25-14M40 23L25-14M-40 23L0 29L40 23M0 29V46"/>
  </g>
  <g fill="currentColor">
    ${[[0,-46],[40,-23],[40,23],[0,46],[-40,23],[-40,-23],[-25,-14],[25,-14],[0,29],[-74,-12],[74,12]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="3.4"/>`).join('')}
    <path class="night-shine" d="M0-10Q2 0 11 1Q2 3 0 15Q-2 3-11 1Q-2 0 0-10Z"/>
  </g>`;

function mark(kind,box,art){
  const el=document.createElement('span');
  el.className='night-mark night-'+kind;
  el.setAttribute('aria-hidden','true');
  el.innerHTML=`<svg viewBox="${box}" focusable="false">${art}</svg>`;
  return el;
}
function observe(el,fn,signal,{once=true,threshold=0,leave}={}){
  if(!window.IntersectionObserver){fn();return;}
  const io=new IntersectionObserver(entries=>{
    if(signal.aborted)return;
    const last=entries[entries.length-1];
    if(last.isIntersecting&&last.intersectionRatio>=threshold){
      if(once)io.disconnect();
      fn();
    }else leave?.();
  },{threshold});
  io.observe(el);
  signal.addEventListener('abort',()=>io.disconnect(),{once:true});
}

function lightSidebar(signal){
  const sidebar=document.querySelector('#_sidebar');
  if(!sidebar)return;
  const light=mark('lantern','-33 0 66 113',lantern);
  sidebar.append(light);
  // The drawer is always partially open on desktop. Observe the actual lamp
  // rather than the full, translated sidebar or its offscreen background.
  observe(light,()=>light.classList.add('is-awake'),signal,{
    once:false,threshold:.75,leave:()=>light.classList.remove('is-awake')
  });
  signal.addEventListener('abort',()=>light.remove(),{once:true});
}

function flight(main,signal){
  const cover=main.querySelector('#homeCarousel');
  const title=main.querySelector('h1.page-title');
  if(!cover||!title||!nightKey(new Date())||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  observe(title,()=>{
    const day=nightKey(new Date());
    if(!day||day===witnessed||document.hidden||!title.isConnected)return;
    try{if(localStorage.getItem(flightKey)===day)return;}catch{}
    // Keep the transient illustration clear of the title at larger text sizes.
    // It lives above the rotating photographs, which may have their own moon.
    const text=document.createRange();
    text.selectNodeContents(title);
    const room=title.getBoundingClientRect().right-text.getBoundingClientRect().right-6;
    if(room<60)return;
    const scene=mark('flight','0 0 280 104',sky);
    scene.style.maxWidth=room+'px';
    title.append(scene);
    witnessed=day;
    try{localStorage.setItem(flightKey,day);}catch{}
    const timer=setTimeout(()=>scene.remove(),3550);
    signal.addEventListener('abort',()=>{clearTimeout(timer);scene.remove();},{once:true});
  },signal,{threshold:.6});
}

function titleMark(main,signal){
  const story=main.querySelector(':scope.layout-post > article.post, #guideDetail, #newsroom[data-mode="read"]');
  if(!story)return;
  const vine=mark('vine','-117 -28 234 53',flower);
  let shown=false;
  function place(){
    const title=story.querySelector('header > h1.post-title,.guide-detail-title-wrap > h1,.press-story > h2');
    if(!title||title.nextElementSibling===vine)return;
    title.after(vine);
    if(!shown){
      shown=true;
      observe(vine,()=>vine.classList.add('is-awake'),signal);
    }
  }
  place();
  // The forum and newsroom load the article after the session becomes ready.
  // Ignore live likes, comment threads and profile refreshes inside the article.
  const watcher=new MutationObserver(records=>{
    if(records.some(r=>r.target===story||r.target.parentElement===story))place();
  });
  if(!story.matches('article.post'))watcher.observe(story,{childList:true,subtree:true});
  signal.addEventListener('abort',()=>{watcher.disconnect();vine.remove();},{once:true});
}

function mount(signal){
  const main=document.querySelector('main');
  if(!main)return;
  managementTabs(main,signal);
  nightPassage(main,signal);
  if(window.BGCDiscussion||main.querySelector('#activity-surveys,#club-points')){
    import('./night-actions.mjs?v=f1').then(({nightActions})=>{
      if(!signal.aborted)nightActions(main,signal);
    }).catch(()=>{}); // Optional feedback must never block a form or a submission.
  }
  lightSidebar(signal);
  flight(main,signal);
  titleMark(main,signal);
  const heading=main.querySelector('[data-directory="club-admin"]')&&main.querySelector('h1.page-title');
  if(heading){
    const clock=mark('clock','-63 -64 126 104',brass);
    heading.append(clock);
    observe(clock,()=>clock.classList.add('is-awake'),signal);
    signal.addEventListener('abort',()=>clock.remove(),{once:true});
  }
  const foot=main.querySelector(':scope > footer[role="contentinfo"]');
  if(foot){
    const dice=mark('stars','-140 -53 280 106',stars);
    const separator=foot.previousElementSibling;
    if(separator?.matches('hr.dingbat'))separator.before(dice);
    else foot.prepend(dice);
    observe(dice,()=>dice.classList.add('is-awake'),signal);
    signal.addEventListener('abort',()=>dice.remove(),{once:true});
  }
}

export function decorate(){
  const controller=new AbortController(),{signal}=controller;
  const sheet=document.createElement('link');
  sheet.rel='stylesheet';
  sheet.href='/assets/css/night-decor.css?v=e1';
  const html=document.documentElement;
  let started=false;
  const wake=()=>{
    if(started||signal.aborted||!sheet.sheet||document.hidden||html.hasAttribute('data-watchfire'))return;
    started=true;
    veil.disconnect();
    mount(signal);
  };
  const veil=new MutationObserver(wake);
  veil.observe(html,{attributes:true,attributeFilter:['data-watchfire']});
  document.addEventListener('visibilitychange',wake,{signal});
  sheet.addEventListener('load',wake,{signal});
  document.head.append(sheet);
  return ()=>{controller.abort();veil.disconnect();sheet.remove();};
}
