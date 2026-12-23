import {el,link,button} from './views.mjs?v=20261218r';
import {readableError} from './store.mjs';
import {cleanLink,cleanBody,pasteBody,photo,MAX_IMAGES} from './content.mjs?v=ed1';

export const sheet=
    '<div class="press-sheet"><div class="press-tools" role="toolbar" aria-label="文字與圖片工具"></div>'+
    '<form class="press-link-form" hidden><label>連結網址<input placeholder="https://… 或 /站內頁面/" inputmode="url" required></label><button>加入連結</button><button type="button">取消</button></form>'+
    '<div class="press-text press-edit" contenteditable="true" role="textbox" aria-label="貼文內文" aria-multiline="true" data-placeholder="寫下想分享的內容，可直接貼上文字與圖片…" spellcheck="true"></div>'+
    '<input type="file" multiple hidden accept="image/jpeg,image/png,image/gif,image/webp,image/avif,image/heic,image/heif"></div>';

// Home and forum posts share one editing surface, clipboard policy and byte budget.
export function writer(main,session,initial='',picker=null){
  let pending=false,selection=null;
  const q=sel=>main.querySelector(sel),paper=q('.press-edit');
  const bar=q('.press-tools'),file=q('input[type=file]'),feedback=q('.press-feedback');
  const anchor=q('.press-link-form'),url=anchor.querySelector('input');
  const say=(text,bad=false)=>{feedback.classList.toggle('press-error',bad);feedback.textContent=text;};
  if(initial)paper.append(...cleanBody(initial).out.childNodes);
  function metric(){
    q('.press-metric').textContent=Array.from(paper.textContent).length+' 字　'+paper.querySelectorAll('img').length+' 張圖';
  }
  function mark(){session.dirty=true;metric();say('');}
  paper.oninput=mark;
  function remember(){
    const sel=window.getSelection();
    if(sel?.rangeCount&&paper.contains(sel.anchorNode)&&paper.contains(sel.focusNode))selection=sel.getRangeAt(0).cloneRange();
  }
  for(const event of ['keyup','mouseup','touchend','blur','input','focusout'])paper.addEventListener(event,remember);
  function focusPaper(){
    const sel=window.getSelection();
    if(!selection||!paper.contains(selection.commonAncestorContainer)){
      selection=document.createRange();selection.selectNodeContents(paper);selection.collapse(false);
    }
    paper.focus({preventScroll:true});sel.removeAllRanges();sel.addRange(selection);
  }
  // Browser editing commands keep keyboard shortcuts, IME and the native undo stack.
  function command(name,value=null){
    if(pending||!session.active())return;
    focusPaper();
    const ok=document.execCommand(name,false,value);
    if(!ok&&name==='insertHTML'&&value){
      const part=cleanBody(value).out;
      const fragment=document.createDocumentFragment();fragment.append(...part.childNodes);
      const end=fragment.lastChild;
      if(end){
        selection.deleteContents();selection.insertNode(fragment);selection.setStartAfter(end);selection.collapse(true);
      }
    }
    remember();mark();
  }
  function tool(symbol,caption,fn,cls=''){
    const b=button(symbol,fn,cls);b.title=caption;b.setAttribute('aria-label',caption);
    b.onmousedown=e=>{e.preventDefault();remember();};bar.append(b);return b;
  }
  tool('↶','復原',()=>command('undo'));tool('↷','重做',()=>command('redo'));
  const format=el('select');format.setAttribute('aria-label','段落樣式');
  for(const [value,label] of [['','樣式'],['p','內文'],['h2','大標題'],['h3','小標題'],['blockquote','引言']])format.add(new Option(label,value));
  format.onpointerdown=remember;
  format.onchange=()=>{if(format.value)command('formatBlock',format.value);format.value='';};
  bar.append(format);
  for(const [key,label,name] of [['B','粗體','bold'],['I','斜體','italic'],['U','底線','underline'],['• ≡','項目符號','insertUnorderedList'],['1.≡','編號清單','insertOrderedList'],
    ['靠左','靠左對齊','justifyLeft'],['置中','置中對齊','justifyCenter'],['靠右','靠右對齊','justifyRight'],['清除','清除文字格式','removeFormat']]){
    tool(key,label,()=>command(name),name);
  }
  if(picker){
    const choose=picker(anchor,session.active);
    tool('連結','加入連結',()=>{
      remember();
      const target=selection?.commonAncestorContainer;
      const a=(target?.nodeType===1?target:target?.parentElement)?.closest('a[href]');
      const existing=a&&paper.contains(a)?a:null;
      if(existing)selection.selectNode(existing);
      const saved=selection?.cloneRange(),text=saved?.toString()||'';
      choose(text,existing?.getAttribute('href'),(href,caption)=>{
        selection=saved;
        if(!existing&&text===caption)command('createLink',href);
        else command('insertHTML',link(caption,href).outerHTML);
      },()=>{selection=saved;focusPaper();});
    });
  }else{
    tool('連結','加入連結',()=>{anchor.hidden=false;url.focus();});
    anchor.onsubmit=e=>{
      e.preventDefault();
      const href=cleanLink(url.value);
      if(!href){say('請輸入 https:// 開頭的網址或以 / 開頭的站內路徑。',true);return;}
      if(!selection||selection.collapsed)command('insertHTML',link(href,href).outerHTML);
      else command('createLink',href);
      anchor.hidden=true;url.value='';
    };
    anchor.querySelector('button[type=button]').onclick=()=>{anchor.hidden=true;focusPaper();};
  }
  tool('＋ 圖片','加入圖片',()=>{remember();file.click();},'press-photo');
  function lock(value){
    session.busy=pending=value;
    session.onLock?.(value);
    paper.contentEditable=String(!value);
    for(const item of main.querySelectorAll('button,select,input'))item.disabled=value;
  }
  async function insert(files=[],html=''){
    if(pending||!session.active())return;
    const count=paper.querySelectorAll('img').length;
    remember();lock(true);say('正在處理貼上的內容…');
    try{
      if(count+files.length>MAX_IMAGES)throw Error('單篇最多 '+MAX_IMAGES+' 張圖片，請減少張數。');
      const {out,lost}=await pasteBody(html);
      for(const [i,f] of files.entries()){
        if(!session.active())return;
        if(files.length>1)say('正在壓縮第 '+(i+1)+'／'+files.length+' 張圖片…');
        const img=new Image();img.src=await photo(f);img.alt='';
        const block=el('p');block.append(img);out.append(block);
      }
      if(count+out.querySelectorAll('img').length>MAX_IMAGES)throw Error('單篇最多 '+MAX_IMAGES+' 張圖片，請減少張數。');
      if(!session.active())return;
      if(out.lastElementChild?.matches('img')||out.lastElementChild?.lastElementChild?.matches('img')){
        const line=el('p');line.append(el('br'));out.append(line);
      }
      lock(false);
      if(out.innerHTML)command('insertHTML',out.innerHTML);
      if(lost)say('未匯入外部圖片。請直接貼上圖片檔，或使用「＋ 圖片」加入。',true);
      else say('');
    }catch(e){say(readableError(e),true);}
    finally{if(session.active())lock(false);}
  }
  file.onchange=()=>{const files=[...file.files];file.value='';if(files.length)insert(files);};
  function fromClipboard(data){
    const images=Array.from(data.files||[]).filter(f=>f.type.startsWith('image/'));
    const html=data.getData('text/html'),text=data.getData('text/plain');
    if(images.length){
      // A screenshot is often provided as both an image file and an HTML image.
      const fragment=html?cleanBody(html).out:null;
      if(fragment?.textContent.trim()){
        for(const img of fragment.querySelectorAll('img'))img.remove();
        insert(images,fragment.innerHTML);
      }else insert(images);
    }else if(html)insert([],html);
    else if(text)command('insertText',text);
  }
  paper.onpaste=e=>{e.preventDefault();if(!pending&&e.clipboardData)fromClipboard(e.clipboardData);};
  paper.ondragover=e=>e.preventDefault();
  paper.ondrop=e=>{e.preventDefault();if(!pending&&e.dataTransfer)fromClipboard(e.dataTransfer);};
  metric();
  return {paper,say,lock,mark,remember,focusPaper};
}
