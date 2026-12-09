# 管理員紙娃娃預覽版

本次發布僅增加 GitHub Pages 靜態頁面，不部署 Cloudflare 或變更 Firebase 資料與設定。

- 入口：首頁的管理員小屋測試入口 → 原版體驗／新版紙娃娃。
- 原版 `/admin/member-lab/` 保留原本獨立示範資料與示範購買。
- 新版 `/admin/member-space-next/` 沿用 Firebase 管理員登入，提供小屋、紙娃娃試穿、造型商店、頭像取景與亮暗主題預覽。
- 新版 `config.mjs` 的 `API_BASE` 留空。正式錢包、購買、入帳與穿戴儲存皆尚未啟用；重新整理會恢復預設試穿。
- 未發放 99,999 幣，未新增自動發文／按讚獎勵，也未把新版頭像與稱號套用到正式論壇留言。
- `server/member-space/` 是未部署的免費 Worker + D1 後端原始碼；Jekyll 排除 `server/`、`scripts/`、`tests/`。後續需另行完成免費帳號、D1 初始化、實際環境測試與 API 設定。

GitHub Pages 上的 HTML、JavaScript、圖片均是公開靜態資源；登入限制控制互動介面，不能把未公開個資或管理密鑰放入其中。正式交易須由後端再次驗證管理員身分。

回退方式：還原本次 Git 提交即可移除新版入口；不要刪除原版瀏覽器示範資料。
