# 活動調查

幹部與管理員從「後端管理 → 活動調查管理」建立與查閱。發布時可選首頁、社員論壇或兩者，社員從對應貼文進入填答。
每份調查固定先問是否參加，最多再加 8 項內容。每題有 2 至 10 個選項，文字回覆上限為 1,000 字。
預覽只在頁面試填。發布後題目與截止時間固定，可在結果頁調整刊登位置、提前截止或複製為另一份調查。舊調查保留原有連結和回覆，指定刊登位置後才會在對應頁面出現。

## 資料與規則

- 調查存於 `clubSurveys/{sid}`，回覆存於 `clubSurveys/{sid}/responses/{uid}`。題目順序對應答案鍵，說明與不適用的項目存為 null。每人每場只有一筆，交易檢查原始版本，保留首次回覆時間。
- 一般社員僅能讀已發布調查及自己的回覆。既有帳號停用、改密碼與現任幹部條件照舊。草稿、結果與匯出限現任幹部及管理員。讀取單場結果時只查該場填答者的名稱，資料來源依序為社員本名、點數名冊、站內 ID。
- 首頁與論壇依 `status` 及 `onHome` 或 `onForum` 等值查詢開放中的調查，再略過已到期的項目。伺服器依 request.time 拒絕過期回覆。後台清單一次載入 20 份，個別調查的回覆才訂閱即時更新。
- `surveys.rules.fragment` 是新增區段。將它放在 Firestore 的資料庫文件 match 範圍內，沿用 signed、staff 和 pilotRecipient，不可用此片段覆蓋其他功能的規則。專案完整規則及備份請保留在網站外。
- 不建立例會、簽到、點數、守夜幣或推播紀錄。

## 隔離驗證

1. 在網站根目錄執行 `node --test tests/activities/model.test.mjs`。
2. 使用本機 Firestore 模擬器，專案設為 `demo-club-chat`，迴路埠取 8366 至 8379。載入含活動調查的完整規則並設定環境變數 `CHAT_EMULATOR_PORT`，執行 `node tests/activities/permissions.mjs`。
3. 使用另一個空白模擬器測試介面。將 `SURVEY_FIREBASE_DIR` 設為 Firebase 10.12.2 的兩個本機檔案 `firebase-app-compat.js` 和 `firebase-firestore-compat.js` 所在資料夾。安裝 Playwright 與 Chrome 後執行 `node tests/activities/browser.mjs`。可把 `SURVEY_THEME` 設為 Hydejack 樣式檔路徑，`SURVEY_SHOTS` 設為網站外的私人輸出目錄。
4. 若要回退，先還原這次發布的網站提交。再還原活動調查的上版規則並保留其他更新。不要刪除已收的回覆。
