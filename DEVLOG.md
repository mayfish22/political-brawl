# 政壇大亂鬥：投開票所對決 — 開發與協作記錄 (DEVLOG)

本文件紀錄《政壇大亂鬥：投開票所對決 (1P VS PC)》的專案架構、部署資訊、開發歷程與協作規範，供後續團隊成員或協作者快速上手與維護。

---

## 1. 專案總覽

- **專案名稱**：政壇大亂鬥：投開票所對決 (`1P VS PC`)
- **線上遊玩網址（GitHub Pages）**：https://mayfish22.github.io/political-brawl/
- **GitHub Repository**：https://github.com/mayfish22/political-brawl
- **Google Drive 協作資料夾**：https://drive.google.com/drive/folders/1bsG8FlrLOy3SxLtaaN3coNtnMG754mx1
  - Drive 資料夾 ID：`1bsG8FlrLOy3SxLtaaN3coNtnMG754mx1`
- **目前狀態**：已發佈並驗證上線（2026-12-15，GitHub Pages `built` / `HTTP/2 200`）

---

## 2. 專案檔案與技術架構

### 2.1 檔案清單
| 檔案 | 說明 |
| --- | --- |
| `index.html` | 遊戲主程式（約 1.79 MB，1,845 行），包含完整 HTML UI、CSS 樣式、內嵌 Base64 美術資源、Web Audio 音效合成與 Canvas 2D 遊戲引擎 |
| `README.md` | 專案簡介、線上遊玩連結、鍵盤操作說明與協作連結 |
| `.nojekyll` | 空白標記檔，告知 GitHub Pages 略過 Jekyll 編譯，直接以純靜態檔案形式提供服務 |
| `DEVLOG.md` | 本開發與部署記錄文件（於 GitHub 與 Google Drive 同步維護） |

### 2.2 技術堆疊與相依資源
- **架構特性**：零建置步驟（Zero-build）純靜態網頁，無須 Node.js bundler 或後端伺服器。
- **外部 CDN 相依**：
  - `Tailwind CSS 3.4.17`（`https://cdn.tailwindcss.com/3.4.17`）— UI 版面與選單樣式
  - `Google Fonts`（`Inter`、`Noto Sans TC`）— 繁體中文與街機介面字型
- **內嵌靜態資源（無額外圖片/音訊檔）**：
  - `asset-title-bg`（JPEG Base64 Data URI）：標題畫面背景
  - `asset-stage-bg`（JPEG Base64 Data URI）：投開票所對戰場景背景
  - `asset-veg-sheet`（PNG Base64 Data URI）：「蔬果大師」精靈圖表
  - `asset-aura-sheet`（PNG Base64 Data URI）：「氣功戰神」精靈圖表
  - Web Audio API（`SFX` 模組）：即時合成點擊、揮擊、重擊、防禦、氣功波、奧義與 K.O. 音效
- **本地紀錄儲存**：使用瀏覽器 `localStorage`（key：`political_brawl_record`）保存玩家勝敗場數 `{ wins, losses }`。

### 2.3 `index.html` 程式結構導覽
`index.html` 內的遊戲邏輯以 IIFE（`'use strict'`）封裝，分為 8 個主要區塊：

1. **1. CONSTANTS & ROSTER**（約 `L278`）
   - 畫布解析度 `1280 × 720`（`GROUND_Y = 635`、`GRAVITY = 2150`）、精靈格尺寸 `CELL_W = 240`、`CELL_H = 200`。
   - `ROSTER` 定義可選角色：
     - `veg`（**蔬果大師／北農重擊王**）：`hp: 1000`、`speed: 350`、`jumpVel: -760`；重擊「高麗菜重擊！」、氣功「發大財氣功！」、奧義「奧義・台灣發大財！」。
     - `aura`（**氣功戰神／雙極能量師**）：`hp: 960`、`speed: 385`、`jumpVel: -790`；重擊「雙氣升龍拳！」、氣功「雙極氣功波！」、奧義「奧義・雙極大氣功！」。
   - `DIFF_CONFIG` 定義電腦 AI 三種難度：`easy`（簡單）、`normal`（普通）、`hard`（困難）。
2. **2. WEB AUDIO SYNTHESIZER**（約 `L333`）
   - `SFX` 模組管理 `AudioContext` 生命週期、頻率包絡 `tone()` 與濾波雜訊 `noise()`。
3. **3. STATE & DOM REFERENCES**（約 `L429`）
   - 綁定 `game-canvas`、各狀態覆蓋層（標題、暫停、結算、說明視窗）與 `localStorage` 戰績讀寫 `saveRecord()`。
4. **4. FIGHTER FACTORY & COMBAT HELPERS**（約 `L519`）
   - `createFighter()`、`resetRound()`、`startMatch()`、`startAttack()`（輕拳 / 重擊 / 耗 30 氣之氣功波 / 耗 100 氣之奧義）、`applyHit()`（含防禦減傷 75% 與 hitstop/震動反饋）、`triggerKO()`、`spawnWaveProjectile()`。
5. **5. CPU AI CONTROLLER**（約 `L777`）
   - `updateAI(dt)` 依據難度設定控制移動距離、閃避、格擋與必殺技反擊決策。
6. **6. UPDATE LOOP**（約 `L890`）
   - `updateFighter()`（每秒被動回氣 `+5.2`、重力與碰撞邊界）、`updateProjectiles()`、`update(dt)` 與 `finishMatch()`。
7. **7. RENDERING**（約 `L1210`）
   - `getSpriteCoords()` 讀取 `240×200` 精靈格（Row 0 待機與移動／防禦、Row 1 輕拳與重擊、Row 2 氣功與奧義、Row 3 受擊與 K.O. 倒地）。
   - `drawFighter()`、`drawProjectiles()`、`drawHUD()`（血條殘影、氣力條與回合指示）、`render()` 與響應式縮放 `resizeCanvas()`。
8. **8. INPUT & UI EVENT BINDINGS**（約 `L1698`）
   - `mapKey()` 支援鍵盤雙組方向與攻擊鍵，同時綁定底部虛擬街機按鈕的 `pointerdown` / `pointerup` / `pointerleave` / `pointercancel` 事件，兼顧桌機與行動裝置觸控操作。

---

## 3. 開發與部署歷程記錄（Changelog）

### 2026-12-15 — 初版靜態部署與協作文件建置
- **來源匯入**：自 Google Drive `political_brawl/` 資料夾取得原始 `index.html`（`1,788,412` bytes）與 `README.md`（`549` bytes）。
- **建立 Repository**：於 GitHub 建立公開 repository [`mayfish22/political-brawl`](https://github.com/mayfish22/political-brawl)（預設分支 `main`）。
- **靜態化設定與推送**：
  - 保留原始 `index.html` 內容未變動，新增 `.nojekyll` 避免 Jekyll 處理。
  - 更新 `README.md` 補充 GitHub Pages 線上遊玩網址與協作記錄連結。
  - 提交 commit `fb0fbe5`（`Deploy Political Brawl static site`）至 `main` 分支。
- **GitHub Pages 啟用與驗證**：
  - 透過 GitHub Pages API 啟用 `main` 分支根目錄（`/`）部署，強制啟用 HTTPS。
  - GitHub Actions `pages-build-deployment`（Run ID `49482572456`）建置結果為 `success`，Pages 狀態為 `built`。
  - 實測 `https://mayfish22.github.io/political-brawl/` 回傳 `HTTP/2 200`，檔案長度 `1,788,412` bytes 與來源一致。
- **協作記錄建立**：撰寫 `DEVLOG.md` 並同步上傳至 Google Drive `political_brawl/` 資料夾與 GitHub repository。

---

## 4. 協作與維護指南

### 4.1 本地開發與預覽
```bash
git clone https://github.com/mayfish22/political-brawl.git
cd political-brawl
# 方式一：直接用瀏覽器開啟 index.html
# 方式二：啟動簡易本地靜態伺服器後開啟 http://localhost:8000
python3 -m http.server 8000
```

### 4.2 建議 Git 協作流程
1. 由最新 `main` 分支切出開發分支（例如 `git checkout -b feat/new-character`）。
2. 完成修改後於本地瀏覽器實測桌機鍵盤與觸控按鈕操作、音效與各難度 AI。
3. 推送分支至 GitHub 並建立 Pull Request（PR）進行審閱。
4. PR 合併至 `main` 後，GitHub Pages 會自動觸發 `pages-build-deployment` 重新部署線上網頁。

### 4.3 調整遊戲平衡與擴充角色
- **角色數值與招式文案**：修改 `ROSTER` 物件內的 `hp`、`speed`、`jumpVel` 與招式名稱。
- **傷害與氣力消耗**：於 `startAttack()`、`applyHit()` 與 `spawnWaveProjectile()` 調整冷卻時間、耗氣量（預設氣功 30、奧義 100）與基礎傷害。
- **AI 行為難度**：調整 `DIFF_CONFIG` 的 `react`（反應間隔）、`blockChance`、`aggro`、`specialChance`、`superChance`。
- **新增角色精靈圖**：精靈表需依 `240×200` 格狀排版（4 列 × 3 欄）：
  - Row 0：待機／移動（3 格）
  - Row 1：輕拳／重擊（3 格）
  - Row 2：氣功／奧義施放（3 格）
  - Row 3：受擊硬直／K.O. 倒地（3 格）
  - 完成後於 `ROSTER` 註冊並在 `#screen-title` 角色選單新增對應按鈕。

### 4.4 同步更新提醒
- 每次完成功能開發、數值平衡或部署調整後，請於本檔 **第 3 節 Changelog** 補上日期、異動摘要與對應 commit，並將更新後的 `DEVLOG.md` 同步上傳至 Google Drive `political_brawl/` 資料夾。
- **Google Drive 共用權限提醒**：`political_brawl/` 資料夾目前為未開啟公開分享狀態（`Shared: false`），開始與其他人協作前，請先於 Google Drive 設定資料夾共用對象與權限。

---

## 5. 後續可優化方向（Backlog）

- [ ] **資源檔案模組化**：將內嵌於 `index.html` 的 4 組 Base64 Data URI 圖片抽離至 `assets/` 目錄（搭配 CSS/JS 拆檔），減少單檔行數與 Git diff 負擔，提升多人協作維護效率。
- [ ] **Tailwind CSS 離線化／靜態編譯**：目前透過 runtime CDN（`cdn.tailwindcss.com/3.4.17`）即時編譯樣式，若需支援離線遊玩或加快首屏載入，可改用建置工具輸出精簡靜態 CSS。
- [ ] **遊戲功能擴充**：
  - 加入本地 2P 雙人對戰模式（鍵盤分區或雙手把支援）。
  - 新增更多政壇主題角色、特色關卡場景與動態背景音樂（BGM）。
  - 擴充對戰統計、連勝紀錄或音效音量細部調整面板。
