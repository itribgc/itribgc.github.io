# 行政整合功能及資料規格

## 第一階段實作

社員來自已建立的 users 文件，以文件 ID 當 memberUid。保留未填姓名者並顯示完整 UID，允許同名。計數含所有有社員文件的人；管理員計入社員總數，幹部總數只計現任幹部。只有 Authentication 帳號而無 users 文件的人，要先經既有網站登入建檔。本階段未定義停權或退社狀態。

|位置|資料及授權|
|---|---|
|users/{uid}|沿用 displayName；管理頁只讀。登入及個人資料仍使用既有規則|
|clubRoles/{uid}|active、year、by、at、revision、lastEvent。by 是既有管理員 UID，at 是寫入的伺服器時間；無文件即一般社員|
|clubRoles/{uid}/events/{eventId}|同一異動的不可變快照；active=false 表示撤銷，active=true 表示初任、重新任命或續任。依 revision 重建歷次任免人、時間及年度|

管理員沿用 access-policy.js 中的固定 UID 和現有登入驗證。前端只控制呈現，授權由 Firestore Rules 決定。本次管理員試行期間，只有網站管理員能讀取角色、名單與歷史。禁止客戶端刪除角色、變更歷史或調整管理員本人。交易讀取確認時的版本，發現過期即要求重新確認；跨文件以 getAfter 和 request.time 驗證角色及事件一致。未選定交接日，故每次任命或撤銷均在交易成功時生效；跨年不自動卸任。續任選較新年度，撤銷沿用原任期。

後續幹部專屬路徑在每次授權讀寫時使用 currentOfficer() 或既有管理員 UID。撤銷後新的受保護伺服器讀取須拒絕；已經傳到裝置的內容無法追溯收回。後續服務中心應監聽自己的角色，撤銷即關閉畫面、清除資料和訂閱；PWA 快取只放公開靜態資源。

## 階段二至八的共用契約（規劃）

- 身分。memberUid 一律取 Firebase Auth UID。角色權限與發言身分分開。officialChats/{memberUid}/messages/{messageId} 保存 senderUid、senderMode、文字及伺服器時間。收件匣只讀摘要；讀取指定對話才分頁載入訊息。社員可讀自己的對話，幹部可以官方模式回覆自己。若記錄實際幹部 UID 需僅後台可見，應將內部稽核放在獨立受限文件，避免與前台可讀訊息同存。
- 廣播與通知。announcementId 固定，投遞鍵為廣播 ID＋接收者 UID。先記錄發送人、接收者快照及預覽確認，重試只補失敗的投遞。notificationJobs 保存 Asia/Taipei 排程、meetingId、targetPath、各管道狀態；每個排程時段及管道使用唯一執行鍵。跳轉只接受允許的站內路徑，登入後復檢權限、活動狀態。
- 免費排程候選為 Apps Script 的時間觸發器。由受信任的專案擁有者部署，以伺服端憑證發送，限制可編輯腳本的人員；每次執行核對到期時間、任務狀態、收件者與防重紀錄。觸發時間可能浮動，寄送與執行都有帳戶配額；第五階段應測延遲、監控失敗與擁有者交接。不得向前端公開推播私鑰。[觸發器](https://developers.google.com/apps-script/guides/triggers/installable) · [配額](https://developers.google.com/apps-script/guides/services/quotas)
- 點數。memberPoints/{uid} 分開 balance 與 attendanceCount；pointTransactions/{operationId} 記錄原值、新值、操作者、時間及原因。逐人批次鍵採 batchId＋uid，重試逐筆核對。Excel 先備份、比對 UID、顯示差異後由管理員確認首次匯入。負餘額政策待決。
- 報名。每場一個 meetingId，每人一筆 registrations/{uid}。報名意願為主動開桌、不開桌、需要時可協助；主動開桌另填遊戲、分鐘、正整數人數範圍及備註。草稿、尚未開放、開放、截止、進行中、結束、取消須有清楚轉移。可信時間限制本人建立、修改、取消，幹部例外須稽核；提案須核准，再形成選位桌次。名單比對、CSV 匯出與通知均依同一場次。
- 銜接。既有選位資料內嵌於 meetingAdminPilot/{id}，正式新版候選 meetings/{meetingId}。先以相同 ID 建立隔離測試樣本、核對桌長、保留位與所有占用，於選位交易及規則檢查有效報名。通過舊例會唯讀、滿桌競爭及取消報名後座位處理驗收，再決定遷移及回退。人數是否含桌長、取消報名如何釋位，須在第七階段確認。
- 簽到。以 meetingId＋memberUid 唯一識別簽到與領獎。可信時間、有效報名、尚未領取為交易前提；同時建立簽到、出席次數、獎勵帳本及餘額，補簽另記原因。截止、遲到及獎勵變更是否追溯待決。先以 Emulator 驗證 getAfter 跨文件一致性、限制及失敗重試，無法完整驗證時評估可信後端。

## 第三階段資料與授權

沿用 officialChats/{memberUid}，摘要增加 caseState、unreadMembers、lastMemberId、lastReadMemberId、receiptId。新社員來訊含 counted 標記，由服務中心開啟可見訊息時以交易同步摘要與已讀。官方訊息的 senderMode 為 official，實際 senderUid、伺服器時間存於同一聊天室的 replyAudit/{messageId}。Security Rules 要求三份文件配對，限制改寫已送出的訊息，僅管理員與現任幹部能讀取稽核。一般社員可查自己的角色文件以決定入口，角色任免仍沿用第一階段管理流程。

## 第四階段廣播

officialBroadcasts/{broadcastId} 固定保存標題、內文、建立者、伺服器時間、接收對象類型與 UID 清單。第一版 audience 為 all，未來可擴充對象解析。標題上限 100、內文 1,899，含換行後符合單則聊天室訊息 2,000 字上限。調整時需同步修改前端與規則。

每位收件者使用該 broadcastId 作為其私人聊天室內的訊息 ID。每次投遞以一筆交易寫入摘要、訊息、實際投遞幹部的 replyAudit、officialBroadcasts/{broadcastId}/deliveries/{memberUid}。送達紀錄必須對應本次新建、文字與廣播相符的官方訊息。固定 UID 名單只限現任幹部與管理員讀取。追蹤送達與社員是否已讀是兩個獨立狀態。手機推播留到第五階段，預計由可信任服務發送，裝置允許後可顯示最新來訊摘要。
