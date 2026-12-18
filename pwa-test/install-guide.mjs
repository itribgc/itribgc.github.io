export const installPath='/pwa-test/#install';

// Browsers do not expose the contents of the iOS share sheet. Use the
// browser name only for the wording, never for permissions or push support.
export function installGuide(nav){
  const ua=nav.userAgent||'';
  const ios=/iPhone|iPad|iPod/i.test(ua)||(nav.platform==='MacIntel'&&nav.maxTouchPoints>1);
  const android=/Android/i.test(ua);
  const embedded=/Line\/|FBAN|FBAV|Instagram|MicroMessenger|GSA\/|; wv\)/i.test(ua);
  if(!ios&&!android)return null;
  if(embedded)return {
    kind:'embedded',browser:ios?'Safari':'Chrome',
    steps:ios?['複製下方的安裝網址。','開啟 Safari 或 Chrome，貼到網址列。','登入社團帳號，依頁面說明加入主畫面。']:
      ['複製下方的安裝網址。','開啟 Chrome，貼到網址列後登入。','依頁面說明安裝 App。']
  };
  if(!ios)return {kind:'android',browser:'Chrome',steps:[
    '點瀏覽器右上角的「⋮」選單。',
    '選「安裝應用程式」或「加到主畫面」。',
    '依畫面指示確認，再從主畫面開啟。'
  ]};
  const version=ua.match(/(?:CPU (?:iPhone )?OS|iPhone OS) (\d+)_(\d+)/i);
  const old=version&&(+version[1]<16||(+version[1]===16&&+version[2]<4));
  const chrome=/CriOS\//i.test(ua);
  const safari=/Version\/.*Safari\//i.test(ua)&&!chrome;
  if(old&&!safari)return {kind:'legacy',browser:'Safari',steps:[
    '這個 iOS 版本請改用 Safari。複製下方安裝網址，在 Safari 開啟。',
    '登入後點「分享」，再選「加入主畫面」。',
    '點「加入」，再從主畫面開啟。'
  ]};
  return {kind:'ios',browser:chrome?'Chrome':safari?'Safari':'瀏覽器',steps:[
    chrome?'點 Chrome 網址列右側的「分享」按鈕（方框向上箭頭）。':
      safari?'點 Safari 的「分享」按鈕。找不到時，先點網址列旁的頁面選單或「⋯」，再點「分享」。':
      '打開瀏覽器的「分享」選單。',
    '向下滑動分享清單，點「加入主畫面」。',
    '若有「打開為網頁 App」，請開啟它，再點「加入」或「新增」。'
  ],tip:safari?'滑到分享清單底部，點「編輯動作」，將「加入主畫面」加回清單。':
    '可更新 Chrome 和 iOS 後再試，或複製下方網址到 Safari。點「分享」，滑到底部，在「編輯動作」中加入「加入主畫面」。'};
}
