function element(tag,text) {
  const node=document.createElement(tag);
  node.textContent=text;
  return node;
}

function pointsCell(row,previous) {
  const value=element('span',row.points);
  const before=previous?.get(row.uid);
  if(before==null||before===row.points)return value;
  // Keep the confirmed total available to assistive technology throughout.
  const difference=row.points-before;
  const total=element('span',row.points),rolling=element('span',before),badge=element('span',(difference>0?'+':'')+difference);
  value.className='rank-total';
  rolling.className='rank-rolling';
  badge.className='rank-change'+(difference<0?' decrease':'');
  for(const extra of [rolling,badge])extra.setAttribute('aria-hidden','true');
  value.replaceChildren(total,rolling,badge);
  const start=performance.now();
  function tick(now){
    if(!value.isConnected)return;
    const t=Math.max(0,Math.min(1,(now-start)/660));
    if(t===1){
      rolling.remove();
      return;
    }
    rolling.textContent=Math.round(before+difference*(1-(1-t)**3));
    requestAnimationFrame(tick);
  }
  badge.onanimationcancel=badge.onanimationend=()=>badge.remove();
  requestAnimationFrame(tick);
  return value;
}

export function rankingView(panel) {
  const search=panel.querySelector('[data-search]');
  const body=panel.querySelector('[data-roster]');
  const podium=panel.querySelector('[data-podium]');
  const mine=panel.querySelector('[data-mine]');
  const count=panel.querySelector('[data-count]');
  let rows=[], viewer='';
  function list(previous) {
    body.replaceChildren();
    const query=search.value.trim().normalize('NFKC').toLocaleLowerCase();
    const found=rows.filter(r=>r.name.normalize('NFKC').toLocaleLowerCase().includes(query));
    count.textContent=query?'找到 '+found.length+' 位社員':'共 '+rows.length+' 位社員';
    for (const r of found) {
      const tr=body.insertRow();
      tr.classList.toggle('is-mine',r.uid===viewer);
      for(const value of [r.rank,r.name+(r.uid===viewer?'（我）':''),pointsCell(r,previous),r.attendance]) tr.insertCell().append(value);
    }
    if(!found.length) {
      const cell=body.insertRow().insertCell();
      cell.colSpan=4;
      cell.textContent=query?'沒有符合的姓名，請修改搜尋文字。':'目前沒有參與排名的社員。';
    }
  }
  search.oninput=()=>list();
  return {
    clear() {
      rows=[]; viewer=''; search.value=''; body.replaceChildren(); podium.replaceChildren(); mine.textContent='';count.textContent='';
    },
    show(ranked,uid) {
      const previous=uid===viewer&&window.matchMedia('(prefers-reduced-motion: no-preference)').matches
        ?new Map(rows.map(r=>[r.uid,r.points])):null;
      rows=ranked; viewer=uid;
      const own=rows.find(r=>r.uid===uid);
      if(own)mine.replaceChildren('第 '+own.rank+' 名　｜　',pointsCell(own,previous),' 點　｜　出席 '+own.attendance+' 次');
      else mine.textContent='目前未列入排名';
      podium.replaceChildren();
      for(const [index,metal] of ['金','銀','銅'].entries()) {
        const place=index+1, winners=rows.filter(r=>r.rank===place);
        const card=element('section','');card.className='rank-card place-'+place;
        const trophy=element('span','');trophy.className='rank-trophy';trophy.setAttribute('aria-hidden','true');
        card.append(trophy,element('h3',metal+'盃 · 第 '+place+' 名'));
        if(winners.length) {
          const score=element('span','');
          score.append(pointsCell(winners[0],previous),' 點');
          card.append(element('strong',winners[0].name),score);
          if(winners.length>1) {
            const group=element('details','');
            group.append(element('summary','並列 '+winners.length+' 人'));
            for(const r of winners.slice(1)) group.append(element('div',r.name));
            card.append(group);
          }
        } else card.append(element('span','本名次從缺'));
        podium.append(card);
      }
      list(previous);
    }
  };
}
