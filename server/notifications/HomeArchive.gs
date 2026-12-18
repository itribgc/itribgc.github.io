// Run once, manually, from the existing club script. No timer, posts from
// other domains, messages, uploads or changes to the originals on GitHub.
function importOriginalHomePosts(){
  const host='https://itribgc.github.io';
  const paths=[
    '/example/2026-06-08-site-user-guide/',
    '/example/2026-05-16-city_treasure_hunt/',
    '/example/2026-04-08-Orientation/',
    '/example/2026-04-01-demon_king_challenge/'
  ];
  const original=path=>'club'+path.slice(9,19).replace(/-/g,'')+'original';
  const field=textField_,posts=paths.map(original),writes=[];
  const asset=(path,prefix='')=>'/assets/img/news-archive/'+prefix+path.split('/').pop().replace(/\.(?:png|jpg)$/i,'.webp');
  const read=path=>{
    // Request only public files at fixed paths. Never forward a Google token.
    const res=UrlFetchApp.fetch(host+path,{followRedirects:false,muteHttpExceptions:true});
    if(res.getResponseCode()!==200)throw Error('無法讀取原首頁文章 '+path);
    return res.getContentText('UTF-8');
  };
  const index=JSON.parse(read('/site-notices/posts.json'));
  for(const [i,path] of paths.entries()){
    const key=posts[i],card=getDoc_('clubNews/'+key),body=getDoc_('clubNewsBodies/'+key);
    if(card||body){
      if(!card||!body||card.fields.rev.integerValue!==body.fields.rev.integerValue)
        throw Error('貼文版本不一致，已停止匯入 '+key);
      continue; // Never restore, republish or overwrite a changed draft.
    }
    const source=index.find(row=>row.path===path);
    if(!source?.title||source.title.length>80||!/^\/assets\/img\/(?:[\w-]+\/)*[\w-]+\.(?:jpg|png)$/i.test(source.cover))
      throw Error('原貼文資料不完整 '+key);
    const page=read(path),article=page.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i)?.[1]||'';
    const head=article.split('</header>')[0],content=article.slice(head.length+'</header>'.length).trim();
    const published=head.match(/<time\b[^>]*datetime="([^"]+)"/)?.[1];
    if(!published||published.slice(0,10)!==path.slice(9,19)||!content||
       /<(?:script|iframe|object|form|embed)\b/i.test(content)||content.length>160000)
      throw Error('原貼文日期或版型已改變 '+key);
    const summary=(head.match(/<p\b[^>]*class="note-sm"[^>]*>([\s\S]*)/i)?.[1]||'')
      .replace(/<[^>]*>/g,'').replace(/&amp;/g,'&').replace(/\s+/g,' ').trim().slice(0,150);
    const first=content.match(/^\s*(?:<p[^>]*>\s*)?<img\b[^>]*src="([^"]+)"/i)?.[1];
    const html=((first===source.cover?'':'<p><img src="'+source.cover+'" alt=""></p>')+content)
      .replace(/(<img\b[^>]*?\bsrc=")(\/assets\/img\/[\w/-]+\.(?:png|jpg))"/gi,(_,tag,path)=>tag+asset(path)+'"');
    const photos=html.match(/<img\b/gi)||[];
    if(photos.length>30||photos.length!==(html.match(/src="\/assets\/img\/news-archive\/[\w-]+\.webp"/g)||[]).length)
      throw Error('無法核對壓縮後的圖片 '+key);
    const common={rev:{integerValue:'1'},updatedAt:stamp_(published)};
    writes.push(newDoc_('clubNews/'+key,{...common,title:field(source.title),summary:field(summary),cover:field(asset(source.cover,'cover-')),
      status:field('published'),publishedAt:stamp_(published),editor:field(ADMIN)}),
      newDoc_('clubNewsBodies/'+key,{...common,html:field(html)}));
  }
  const config=getDoc_('clubNewsSettings/home'),settings=config?.fields;
  const before=(settings?.items?.arrayValue?.values||[]).map(x=>x.stringValue);
  const chosen=config?before.map(value=>{
    const i=paths.indexOf(value);
    return i<0?value:'news:'+posts[i];
  }):posts.map(k=>'news:'+k);
  const items=[...new Set(chosen)];
  if(!config||JSON.stringify(items)!==JSON.stringify(before)){
    const fields={items:{arrayValue:{values:items.map(field)}},rev:{integerValue:String(Number(settings?.rev.integerValue||0)+1)},
      editor:field(ADMIN),updatedAt:stamp_(Date.now())};
    writes.push(config?change_(config,fields):newDoc_('clubNewsSettings/home',fields));
  }
  if(writes.length)commit_(writes); // All original cards, bodies and slots together.
  for(const key of posts){
    const card=getDoc_('clubNews/'+key),body=getDoc_('clubNewsBodies/'+key);
    if(!body?.fields.html.stringValue||!card||card.fields.rev.integerValue!==body.fields.rev.integerValue)
      throw Error('貼文匯入查核失敗 '+key);
  }
  const after=getDoc_('clubNewsSettings/home').fields.items.arrayValue.values||[];
  if(JSON.stringify(after.map(x=>x.stringValue))!==JSON.stringify(items))throw Error('輪播內容已變動，請重新確認');
  console.log('已核對原首頁 4 篇貼文及內文，輪播 '+after.length+' 篇，本次寫入 '+writes.length+' 份文件。');
}
