import {bytes,MAX_HTML} from '../../news/store.mjs';

// Store only the revision number in the card. The HTML, including compressed
// images, never goes into the list, a meeting guide or the catalogue intro.
export function isWritten(book){
 return !!book&&book.kind==='written'&&book.provider==='club'&&book.lang==='zh-Hant'&&
  book.url===''&&Number.isSafeInteger(book.textRev)&&book.textRev>0;
}
export function writtenBook(previous=0){
 const book={kind:'written',provider:'club',lang:'zh-Hant',url:'',textRev:previous+1};
 if(!isWritten(book))throw Error('規則版本無效，請重新開啟。');
 return book;
}
export function validateHTML(html){
 if(typeof html!=='string'||!html.trim()||bytes(html)>MAX_HTML)
  throw Error('規則內容空白或容量過大，請調整圖文。');
 return html;
}
export function validBody(data,revision){
 if(!data||!Number.isSafeInteger(data.rev)||data.rev<1||revision!==undefined&&data.rev!==revision)
  throw Error('規則書已更新，請重新開啟這款桌遊。');
 return {rev:data.rev,html:validateHTML(data.html)};
}
