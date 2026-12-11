function element(tag,text) {
  const node=document.createElement(tag);
  node.textContent=text;
  return node;
}

export function rankingView(panel) {
  const search=panel.querySelector('[data-search]');
  const body=panel.querySelector('[data-roster]');
  const podium=panel.querySelector('[data-podium]');
  const mine=panel.querySelector('[data-mine]');
  const count=panel.querySelector('[data-count]');
  let rows=[], viewer='';
  function list() {
    body.replaceChildren();
    const query=search.value.trim().normalize('NFKC').toLocaleLowerCase();
    const found=rows.filter(r=>r.name.normalize('NFKC').toLocaleLowerCase().includes(query));
    count.textContent=query?'找到 '+found.length+' 位社員':'共 '+rows.length+' 位社員';
    for (const r of found) {
      const tr=body.insertRow();
      tr.classList.toggle('is-mine',r.uid===viewer);
      for(const value of [r.rank,r.name+(r.uid===viewer?'（我）':''),r.points,r.attendance]) tr.insertCell().textContent=value;
    }
    if(!found.length) {
      const cell=body.insertRow().insertCell();
      cell.colSpan=4;
      cell.textContent=query?'沒有符合的姓名，請修改搜尋文字。':'目前沒有參與排名的社員。';
    }
  }
  search.oninput=list;
  return {
    clear() {
      rows=[]; viewer=''; search.value=''; body.replaceChildren(); podium.replaceChildren(); mine.textContent='';count.textContent='';
    },
    show(ranked,uid) {
      rows=ranked; viewer=uid;
      const own=rows.find(r=>r.uid===uid);
      mine.textContent=own?'第 '+own.rank+' 名　｜　'+own.points+' 點　｜　出席 '+own.attendance+' 次':'目前未列入排名';
      podium.replaceChildren();
      for(const [index,metal] of ['金','銀','銅'].entries()) {
        const place=index+1, winners=rows.filter(r=>r.rank===place);
        const card=element('section','');card.className='rank-card place-'+place;
        const trophy=element('span','');trophy.className='rank-trophy';trophy.setAttribute('aria-hidden','true');
        card.append(trophy,element('h3',metal+'盃 · 第 '+place+' 名'));
        if(winners.length) {
          card.append(element('strong',winners[0].name),element('span',winners[0].points+' 點'));
          if(winners.length>1) {
            const group=element('details','');
            group.append(element('summary','並列 '+winners.length+' 人'));
            for(const r of winners.slice(1)) group.append(element('div',r.name));
            card.append(group);
          }
        } else card.append(element('span','本名次從缺'));
        podium.append(card);
      }
      list();
    }
  };
}
