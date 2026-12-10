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
