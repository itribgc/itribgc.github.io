# 第一階段驗收與進度

本機分支 codex/officer-role-management。第一階段本機操作已獲驗收；依管理員指示發布正式站管理員限定試行。第二至八階段為規劃。正式規則僅加入管理員 UID 驗證及 clubRoles 路徑，本次未建立或變更正式任命。

## 操作

1. 開啟 http://127.0.0.1:8194/ ，名單含管理員與三位虛構社員。搜尋「林小安」，確認兩個 UID 可分辨。
2. 選一個 UID 開啟 Switch，先取消確認，計數應不變。再開啟並確認，切換角色篩選至「現任幹部」。開第二個視窗，兩邊應同步。
3. 修改年度至下一年，點「續任」並確認。關閉 Switch 後，幹部總數減一。年度是交接紀錄，任免立即生效，未排程未來任期。
4. 點頁首「社員」切換預覽身分，即使已受任也不能進入任免頁。網站管理員沒有可關閉的 Switch。
5. Chrome 裝置工具列選 390 或 768 px，核對搜尋、角色篩選、長 UID、按鈕與確認視窗。Android 實機可用 USB 偵錯的 Chrome 連接埠轉送，將手機 8194、8193 分別轉送至電腦 localhost 同號埠，再用手機開啟相同網址。iOS/iPad 實機與正式登入整合待驗收。手機直接開 loopback 會連到手機本身。

## 檔案與重跑方式

- admin/officers/index.html、roles.css、app.mjs、store.mjs 包含頁面、顯示與交易；assets/js/member-lab-nav.js 加入管理員首頁入口；tests/member-lab-nav.test.cjs 驗證該入口。
- tests/officers/firestore.rules 是獨立模擬器規則；emulator.mjs 提供測試工具、check.mjs 驗證權限及並行操作、preview.mjs 提供本機預覽。三份根目錄文件記錄路線、規格與驗收。
- 在專案根目錄啟動 Firestore 模擬器後，另開終端執行如下。JAR 路徑可依安裝位置替換；預覽讀取官方 Firebase SDK，需可連線至 gstatic.com。

```powershell
java -jar "$env:USERPROFILE/AppData/Local/Temp/cloud-firestore-emulator-v1.19.8.jar" --host 127.0.0.1 --port 8193 --rules tests/officers/firestore.rules --project_id demo-club-roles
# 第二個終端
node tests/officers/check.mjs
node tests/officers/preview.mjs
# 一般回歸測試
node --test tests/*.test.mjs tests/*.test.cjs
```

## 驗證與上線條件

Firestore Emulator 已實測一般社員、訪客無法列出角色，社員與現任幹部無法任命他人，管理員不能變更自身或不存在社員的角色；缺少事件或角色的單邊寫入會失敗。兩個相同版本的續任只有一個成功；稽核紀錄依序有三個版本。撤銷後同 UID 再讀受保護的測試文件立即被拒，管理員仍可讀。瀏覽器已核對四筆測試名單、UID 搜尋及管理員列無開關。模擬器不保證重啟後保留資料。

上線前須先匯出並保存當時完整有效規則，逐條檢查重疊的 match，再僅合併 roleAdmin、currentOfficer 及 clubRoles 規則。不要部署這份模擬器整檔，其中 users 與 officerTestData 路徑專供測試。合併後須對既有 PWA、登入、例會、論壇與 XP 做回歸。正式社員名單完整性、退社辨識、年份是否需要自動到期仍待社團確認。

## 免費配額

模擬器操作不耗正式專案配額。以 50 筆社員、10 筆角色文件估算，管理員首次開頁約 60 筆文件讀取；曾卸任者的角色文件亦須計入。搜尋及篩選在本機完成。每次任免為 2 筆文件寫入，另有交易讀取、規則相依文件讀取、監聽更新與可能的重試。按目前文件，免費配額每日讀取 50,000、寫入 20,000，和既有網站共用。50 人廣播、聊天室即時監聽及簽到批次需在各自階段另做估算。[Firestore 配額](https://firebase.google.com/docs/firestore/quotas)

下一階段為個人官方聊天室；第一階段獲得明確確認後才開始。

## 第二階段 · 個人官方聊天室（正式站測試）

分支 `codex/official-chat`。首頁新增登入社員入口，聊天室沿用 Firebase Auth、users 文件與既有 SDK。進入聊天室才監聽本人的最新 25 則；按「載入更早的 25 則」才往前查詢。幹部在此以個人社員身分使用。訊息及送達摘要同筆交易送出，保留原文重試沿用同一訊息 ID。離開或換帳號時結束舊監聽。

- 新增 `official-chat/index.html`、`app.mjs`、`chat.css`、`entry.mjs`，修改 `index.html`。模擬器設定與工具在 `tests/chat/firestore.rules`、`emulator.mjs`、`check.mjs`、`preview.mjs`。
- `officialChats/{memberUid}` 記錄 lastId、lastText、lastMode、lastAt；messages/{messageId} 保存 text、senderUid、senderMode、sentAt、read。read 是收件方是否已讀。社員發出的訊息由未來服務中心讀取；社員在前景聊天室看到官方來訊時自動標記已讀。正式官方回覆及幹部操作者稽核留待第三階段。
- Rules 要求非匿名登入、有 users 文件、路徑 UID 等於本人；不提供全站對話查詢。訊息和摘要須一致、使用伺服器時間；禁止社員以官方身分發言或改寫既有文字。原規則已備份，正式環境已增補 officialChats 規則。
- 目前文字上限 2,000 字、每頁 25 則。調整時須同步更新頁面與規則。以 50 名社員每人首次載入一個完整頁估算，約 1,250 筆訊息讀取，另有資格檢查、重連、歷史翻頁與後續新訊息。每次發訊息寫入兩份文件；標記一則已讀寫一份。此階段無排程或付費後端。
- 電腦開啟 http://127.0.0.1:8198/ ，社員甲有超過 25 則歷史測試資料，可測翻頁；滑至官方來訊時應自動已讀，背景分頁或畫面外的來訊應保留未讀。用兩分頁選同一身分，其中一頁送出，另一頁應即時更新；再切換社員乙只看自己的訊息，訪客看到登入提示。Android USB 轉送本機 8197、8198 兩埠，可用相同網址測手機；亦可先用瀏覽器手機尺寸模式。實機與正式 Firebase 特定帳號的端對端流程待驗收。
- 模擬器已驗證不同 UID 與訪客拒絕讀取他人資料、不能代人發文、不能以官方身分發文、不能刪除訊息、缺少配對摘要或訊息失敗、重送既有 ID 無法重複建立、同時發兩則都保留、已讀更新及 25 則查詢限制。瀏覽器實測送出、跨身分隔離與歷史分頁。個別已載入的歷史頁是單次讀取快照；最新 25 則即時監聽。測試資料不代表正式聊天室內容。

重啟本機服務時，在專案根目錄執行：

```powershell
java -jar "$env:USERPROFILE/AppData/Local/Temp/cloud-firestore-emulator-v1.19.8.jar" --host 127.0.0.1 --port 8197 --rules tests/chat/firestore.rules --project_id demo-club-chat
# 另一個終端
node tests/chat/check.mjs
node tests/chat/preview.mjs
```

本階段已授權部署供網頁測試。下一階段規劃為幹部服務中心、官方回覆及案件狀態。

## 第三階段 · 幹部服務中心（本機統一驗收）

分支為 codex/officer-inbox。首頁加入幹部服務中心入口，使用 officer-center/ 的 index.html、inbox.css、role.mjs、inbox.mjs。official-chat/ 的 conversation.mjs 供社員與幹部共用，app.mjs 與 entry.mjs 分別負責個人對話與首頁入口。tests/center/ 內含規則、驗證腳本和預覽服務，tests/chat/ 的模擬器工具及預覽支援兩版測試。

收件匣依最後發訊時間排序。點開對話才監聽最新 25 則，需查閱更早訊息時可往前載入並搜尋。訊息可見且視窗在前景時寫入已讀回條。服務中心的已讀代表已有一位幹部看過，社員端已讀代表該社員看過官方回覆。未讀數自新版社員發訊開始累計，舊對話僅能由最後社員來訊及個別訊息回條判斷。

預覽使用本機測試身分。開啟 http://127.0.0.1:8203/ ，分兩個分頁選「社員乙個人對話」和「幹部甲服務中心」。由乙發問，甲選擇乙、閱讀、切換處理狀態並回覆。由乙閱讀回覆，再切回甲核對已讀。另可透過「社員甲個人對話」測幹部本人提出問題，「社員乙測試權限」測一般社員直接開啟服務中心。電腦可先縮窄視窗驗收排版。Android USB 可用 Chrome 遠端偵錯將手機的 8202、8203 連接埠轉送至電腦同號連接埠；手機直接輸入 localhost 只會連回手機。iPhone、iPad 實機與正式登入仍待測試。

重啟服務時，從本專案目錄在兩個 PowerShell 視窗依序執行下列指令。

```powershell
java -jar "$env:USERPROFILE/AppData/Local/Temp/cloud-firestore-emulator-v1.19.8.jar" --host 127.0.0.1 --port 8202 --rules tests/center/firestore.rules --project_id demo-club-chat
# 第二個視窗
$env:CHAT_EMULATOR_PORT='8202'
node tests/chat/check.mjs
node tests/center/check.mjs
node tests/center/preview.mjs
```

以 50 份社員資料、50 個既有對話估算，一位幹部初開收件匣約讀 100 份文件，再加上角色驗證；進入一個對話最多再讀 25 則。10 位幹部各開一次約 1,000 份清單文件。重連、規則讀取、即時更新、交易重試與往前翻頁另計。每個官方回覆原子寫入摘要、訊息及稽核各一份。社員來訊更新已讀時最多寫兩份文件。測試完全使用模擬器。文字長度及每頁上限須同步調整前端及規則，案件狀態選項亦同。

正式發布前需比對當下已發布的完整規則，合併 officialChats、增加本人角色文件的單筆讀取及執行整站回歸。tests/center/firestore.rules 是局部模擬器配置，直接覆蓋正式規則會影響其他功能。第四階段為官方廣播，待本階段驗收後再進行。

## 第四階段 · 官方廣播（本機測試）

入口位於幹部服務中心的「訊息與通知中心」。幹部或網站管理員輸入標題與內文，預覽全體社員姓名與人數後按確認。預覽時固定收件 UID 清單。逐人送達各自的官方聊天室，收到的訊息沿用「官方幹部群」署名、個人未讀紅圈及已讀回條。預覽後新增的社員會從下一次廣播開始納入。

後台顯示廣播內容、建立者 UID、時間與收件人數。「查看進度／補送」會查詢成功清單；有缺件時，確認後僅補送缺少的社員。發送分頁關閉會中斷後續投遞，任何現任幹部可從原紀錄接續。以 50 名社員為例，成功廣播寫入一份廣播紀錄，每人四份文件，共 201 次寫入，另計交易讀取、預覽清單、通知監聽與重試。服務中心只在展開廣播面板時讀取最近 10 筆發送紀錄。

資料結構與規則見 FEATURE_SPEC.md。變更範圍為 officer-center/broadcasts.mjs、inbox.mjs、inbox.css，以及 tests/center/ 的 firestore.rules、broadcast-check.mjs、preview.mjs。模擬器規則須與當時完整的線上規則合併，再發布正式站。

本機測試從專案根目錄分兩個 PowerShell 視窗執行。

```powershell
java -jar "$env:USERPROFILE/AppData/Local/Temp/cloud-firestore-emulator-v1.19.8.jar" --host 127.0.0.1 --port 8218 --rules tests/center/firestore.rules --project_id demo-club-chat
# 另一個視窗
$env:CHAT_EMULATOR_PORT='8218'
node tests/center/broadcast-check.mjs
node tests/center/preview.mjs
```

開啟 http://127.0.0.1:8219/ ，用幹部甲預覽、確認、查看送達總數；切換「社員乙個人對話」核對訊息與署名，再從原紀錄補送，應只看到既有送達數。Android 可用 USB 將手機的 8218、8219 轉送至電腦同號埠。瀏覽器已實測 11 個測試帳號投遞，模擬器已驗證尚無聊天室、收件人隔離、無權發送、部分投遞、雙幹部競爭、卸任拒絕。正式會員、實體手機與鎖定畫面推播留待後續驗收。

### 第四階段幹部限定測試版

正式站測試使用 pilotOfficialBroadcasts 與 pilotOfficialChats。收件範圍為現任幹部和網站管理員。廣播可選全體測試帳號或勾選個別帳號，確認後固定收件 UID。發送紀錄可展開原名單，姓名按目前社員資料顯示。相同廣播補送時僅處理原名單中仍有權限且缺少送達紀錄的帳號。例會報名者等對象留待報名系統完成後整合。

此版本機驗收使用 Firestore Emulator 8222 埠、demo-club-chat 專案及 tests/center/firestore.rules。設定 CHAT_EMULATOR_PORT=8222 後執行 tests/center/broadcast-check.mjs 與 tests/center/preview.mjs，管理員預覽位於 http://127.0.0.1:8225/officer-center/?as=admin 。本版與原幹部限定版共用 Firestore 規則。查閱原名單只在展開時讀取每位收件者的社員資料。手機背景推播與排程屬第五階段。
### 第五階段的聊天室廣播排程

幹部服務中心支援預約單次及每週廣播，以臺灣時間設定。建立時保存測試收件名單，每次執行重新確認幹部權限。社團 Google 帳號的既有分鐘觸發器同時查詢到期工作，空佇列每天仍約有 1,440 次查詢。每名收件人的訊息與投遞憑證一併寫入，重試會略過已送達的收件人。後續手機新訊息通知須另行啟用。
### 第六階段本機測試

行政點數可為負數，出席次數為非負整數。查詢頁位於 `/points/`。有社員檔案的登入者可讀餘額，管理員與現任幹部可調整，只有管理員可首次匯入。管理員先選工作表、標題列與欄位，再核對姓名及 UID。遇到同名或缺少相符帳號時必須人工配對或明確略過。確認前可下載原始檔備份。已有帳本的社員無法再次匯入。

本機規則測試埠為 8260，專案為 `demo-club-chat`，規則在 `tests/points/firestore.rules`。設定 `CHAT_EMULATOR_PORT=8260` 後可執行 `node tests/points/check.mjs` 及 `node tests/points/preview.mjs`。預覽使用 8261 埠，可切換管理員、幹部與社員。測試使用虛構姓名與數字。

每名社員的一次調整以交易更新 `pilotMemberPoints/{uid}`，並建立 `transactions/{batchId}`。規則同時核對原值、版本、異動原因、執行者及伺服器時間。批次分社員提交，預覽與重試沿用同一批號，已成功的交易可辨識。名單及餘額在初次載入、手動重新整理或調整完成後讀取，稽核紀錄按需每頁讀取 25 筆。發布前必須只合併點數集合的規則，預覽用的 users 和 clubRoles 規則僅供模擬器使用。
