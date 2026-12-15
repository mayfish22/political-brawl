# 政壇大亂鬥：投開票所對決 — 開發與協作記錄 (DEVLOG)

本文件紀錄《政壇大亂鬥：投開票所對決 (1P VS PC)》的專案架構、部署資訊、開發歷程與協作規範，供後續團隊成員或協作者快速上手與維護。

---

## 1. 專案總覽

- **專案名稱**：政壇大亂鬥：投開票所對決 (`1P VS PC`) — Web Arcade Edition **v2.0.1**
- **線上遊玩網址（GitHub Pages）**：https://mayfish22.github.io/political-brawl/
- **GitHub Repository**：https://github.com/mayfish22/political-brawl
- **Google Drive 協作資料夾**：https://drive.google.com/drive/folders/1bsG8FlrLOy3SxLtaaN3coNtnMG754mx1
  - Drive 資料夾 ID：`1bsG8FlrLOy3SxLtaaN3coNtnMG754mx1`
- **Google Drive 圖檔資源資料夾（`assets/`）**：https://drive.google.com/drive/folders/1XTqHCVr-JPQfGNMk-KA4dRPmLxyGm9o1
  - 內含 2 張場景圖（`title-bg.jpg`、`stage-bg.jpg`）及 `sprites/` 子資料夾（https://drive.google.com/drive/folders/1kzJUpw2HNdXdSV359iRA-C4tLrlNKRnd ，含全部 10 位角色精靈圖表）
- **目前狀態**：v2.0.1 已發佈上線（2026-12-15，全 10 位角色參戰、反輕拳無限連段保護、頂部常駐版號顯示）

---

## 2. 專案檔案與技術架構

### 2.1 檔案清單
| 檔案 / 目錄 | 說明 |
| --- | --- |
| `index.html` | 遊戲主程式（約 93 KB），含 HTML 選單 UI、Canvas 2D 格鬥引擎、10 位角色定義、防無限連段戰鬥系統與 Web Audio 音效合成 |
| `assets/title-bg.jpg` | 標題畫面背景（`1280×720` JPEG） |
| `assets/stage-bg.jpg` | 投開票所對戰場景背景（`1280×720` JPEG） |
| `assets/sprites/*.png` | 全 10 位角色精靈圖表（統一 `720×800` RGBA PNG，3 欄 × 4 列、`240×200` 格狀對齊）：`rocket`、`saber`、`mega`、`veg`、`tariff`、`aura`、`wind`、`shield`、`podium`、`doc` |
| `README.md` | 專案簡介、線上遊玩連結、全 10 角色列表與操作／連段保護說明 |
| `.nojekyll` | 空白標記檔，告知 GitHub Pages 略過 Jekyll 編譯，直接以純靜態檔案形式提供服務 |
| `DEVLOG.md` | 本開發與部署記錄文件（於 GitHub 與 Google Drive 同步維護） |

### 2.2 技術堆疊與相依資源
- **架構特性**：零建置步驟（Zero-build）純靜態網頁，無須 Node.js bundler 或後端伺服器。
- **外部 CDN 相依**：
  - `Tailwind CSS 3.4.17`（`https://cdn.tailwindcss.com/3.4.17`）— UI 版面與選單樣式
  - `Google Fonts`（`Inter`、`Noto Sans TC`）— 繁體中文與街機介面字型
- **音效與資料儲存**：
  - Web Audio API（`SFX` 模組）：依各角色 `projStyle` 即時合成點擊、揮擊、重擊、防禦、受身脫離、氣功波、奧義與 K.O. 音效（零外部音訊檔）。
  - 本地戰績儲存：`localStorage`（key：`political_brawl_record`）保存玩家勝敗場數 `{ wins, losses }`。

### 2.3 全 10 位可選角色（`ROSTER`）
依主視覺圖從左至右收錄全 10 位角色（`ROSTER_ORDER`）：

| ID | 角色名稱 | 稱號 | HP / 速度 | 重擊（K） | 氣功波（L） | 超必殺奧義（U） | 專屬特性 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `rocket` | 火箭胖帥 | 飛彈煙火王 | 1080 / 320 | 火箭重砸 | 紅白飛彈 | 奧義・洲際煙火彈 | 重擊高傷 (`128`)、飛彈半徑 `+12` |
| `saber` | 粉紅光劍姬 | 星戰應援使 | 920 / 410 | 粉紅光劍斬 | 愛心光劍波 | 奧義・原力粉紅星爆 | 高機動、近戰光劍攻擊距離 `+18px` |
| `mega` | 大聲公女俠 | 分貝音浪手 | 950 / 395 | 擴音震爆擊 | 分貝音浪波 | 奧義・超音速全場吶喊 | 高速藍白音浪環 (`720px/s`) |
| `veg` | 蔬果大師 | 北農重擊王 | 1020 / 350 | 高麗菜重擊 | 發大財氣功 | 奧義・台灣發大財 | 元祖重擊爆發與金幣波動 |
| `tariff` | 金髮大亨 | 關稅震撼王 | 1050 / 340 | 關稅重磅鎚 | 黃金關稅波 | 奧義・超級加徵大衝擊 | 高傷鐵鎚重擊 (`124`) 與關稅印章波 |
| `aura` | 氣功戰神 | 雙極能量師 | 980 / 385 | 雙氣升龍拳 | 雙極氣功波 | 奧義・雙極大氣功 | 升龍躍空重擊與雙極能量彈 |
| `wind` | 翠風武者 | 旋風氣勁師 | 960 / 405 | 疾風破空掌 | 旋風氣刃 | 奧義・狂嵐龍捲破 | 升空破空重擊與高速旋風氣刃 |
| `shield` | 戰術護盾俠 | 全息防禦者 | 1120 / 335 | 戰術光盾撞 | 六角光盾飛盤 | 奧義・全息堡壘爆破 | 最高血量、防禦減傷提升至 **85%** |
| `podium` | 質詢戰神 | 拍桌咆哮王 | 1000 / 365 | 拍桌震撼擊 | 太離譜了！ | 奧義・全場質詢大咆哮 | 講台重砸配「太離譜了！」文字氣波 |
| `doc` | 阿北記錄師 | SOP 筆記王 | 990 / 375 | SOP 鐵板砸 | 飛頁筆記彈 | 奧義・終極 SOP 龍捲 | 筆記飛頁連射與穩健機動 |

### 2.4 反無限連段與受身保護機制
為解決「連續輕拳 (`J`) 可無限硬直連死對手」的問題，於 `startAttack()`、`applyHit()`、`updateFighter()` 與 `updateAI()` 實作對稱式保護（1P 與 CPU 均適用）：
- **輕拳連打上限與冷卻（`MAX_LIGHT_CHAIN = 3`）**：連續出輕拳第 3 次後會套用 `lightCd = 0.36s` 收招冷卻；使用重擊、氣功、奧義、防禦或衝刺會重置連打計數。
- **輕拳 3 段強制受身脫離**：受擊方在單次連段中累積吃下第 3 下輕拳時，強制觸發「**受身脫離！**」（大幅擊飛 `vx = 480, vy = -250`、賦予 `0.62s` 無敵並彈開攻擊者），且輕拳受擊硬直縮短為 `0.24s`（第 2 下遞減為 `0.20s`）。
- **5 段連段保護（`MAX_COMBO_HITS = 5`）**：非奧義的連續受擊達 5 段時自動觸發「**連段保護！**」（`vx = 540, vy = -290`、`0.68s` 無敵並彈開進攻方）。
- **連段傷害遞減與牆角推開**：連段中傷害逐步遞減（一般招式下限 `45%`、奧義下限 `75%`）；當防守方位於舞台邊界（`x <= 125` 或 `x >= W - 125`）時，格擋與受擊皆會反推攻擊方，避免死角卡死。
- **主動受身反擊（`ACTIVE_ESCAPE_COST = 20` 氣）**：受擊達 2 段以上且氣力 ≥ 20 時，玩家按 `Shift` 或 `S` 可消耗 20 氣立即震開對手並獲得 `0.45s` 無敵（`normal`/`hard` 難度 AI 亦會依機率觸發）。
- **AI 反應與投射物偵測修復**：修正 `updateAI()` 偵測迎面飛來氣功波的方向符號錯誤（`Math.sign(pr.vx) === -dir`），並在受擊硬直結束時即時重設 `aiTimer = 0.04` 以便立刻防禦或反擊。

---

## 3. 開發與部署歷程記錄（Changelog）

### 2026-12-15 (v2.0.1) — 網頁常駐版號顯示與圖檔資源歸檔
- **介面版號呈現**：於 `index.html` 頂部工具列（`#app-version-badge`）、標題畫面（`#title-version-badge`）與招式說明彈窗（`#help-version-badge`）加入版號徽章，並集中由常數 `APP_VERSION`（及 `syncVersionBadges()`）統一維護。
- **Google Drive 圖檔歸檔**：於 Google Drive `political_brawl/` 內建立 `assets/`（ID：`1XTqHCVr-JPQfGNMk-KA4dRPmLxyGm9o1`）與 `assets/sprites/`（ID：`1kzJUpw2HNdXdSV359iRA-C4tLrlNKRnd`），與 GitHub 倉庫結構一致地保存全部 2 張場景圖與 10 位角色精靈圖表，便於協作者查找。
- **文件與同步**：更新 `DEVLOG.md` 並同步至 GitHub Pages 與 Google Drive。

### 2026-12-15 (v2.0) — 全 10 位標題角色實裝、反輕拳連死修正與 `assets/` 模組化
- **資源分離重構**：將原本內嵌於 `index.html` 的 Base64 背景與精靈圖檔抽離至 `assets/title-bg.jpg`、`assets/stage-bg.jpg` 與 `assets/sprites/{veg,aura}.png`。
- **新增 8 位角色精靈表與去背品管**：依標題圖主視覺生成 `rocket`、`saber`、`mega`、`tariff`、`wind`、`shield`、`podium`、`doc` 的 3×4 精靈圖表，透過 Pillow 執行外圍 flood-fill 去背、底部地面陰影移除與腳間縫隙二次清邊、邊緣抗鋸齒除白邊及暗底（`#1e293b`）逐張檢視 QA，統一輸出為 `720×800` RGBA PNG（對齊基準線 `y = 188`）。
- **UI 與角色擴充**：
  - 標題畫面升級為 **2×5 全角色選擇格**（即時擷取精靈圖第一格繪製頭像），新增 **電腦對手選擇下拉選單（`#cpu-select`，支援隨機或指定任意 10 位角色）**，並同步更新招式表與連段保護說明彈窗。
  - 為 10 位角色實作各自的專屬 Canvas 2D 氣功／奧義投射物繪製、粒子形狀與 Web Audio 音效變奏。
- **戰鬥系統防連死修正與實測**：
  - 實裝 `MAX_LIGHT_CHAIN = 3`、`MAX_COMBO_HITS = 5`、牆角反推、傷害遞減與主動受身反擊。
  - 經本地瀏覽器實機測試（`rocket` vs `podium`）：確認 12 張圖檔全數載入、零 JS 錯誤，且對 CPU 連續快按 `J` 14 次無法將其連死，CPU 會成功脫困並發動反擊（`拍桌震撼擊！` / `太離譜了！`）。
- **部署與文件同步**：更新 `README.md` 與 `DEVLOG.md`，推送至 GitHub `main` 部署 GitHub Pages，並同步更新 Google Drive 的 `DEVLOG.md`。

### 2026-12-15 (v1.0) — 初版靜態部署與協作文件建置
- **來源匯入與上線**：自 Google Drive `political_brawl/` 匯入原始 `index.html`（`1,788,412` bytes）與 `README.md`，建立公開 repository [`mayfish22/political-brawl`](https://github.com/mayfish22/political-brawl)，啟用 GitHub Pages 並建立初版 `DEVLOG.md`。

---

## 4. 協作與維護指南

### 4.1 本地開發與預覽
由於 `v2.0` 已將圖檔抽離至 `assets/`，建議使用本地靜態伺服器預覽（避免部分瀏覽器 `file://` CORS 限制）：
```bash
git clone https://github.com/mayfish22/political-brawl.git
cd political-brawl
python3 -m http.server 8000
# 開啟瀏覽器瀏覽 http://localhost:8000
```

### 4.2 建議 Git 協作流程
1. 由最新 `main` 分支切出開發分支（例如 `git checkout -b feat/2p-mode`）。
2. 完成修改後於本地伺服器實測全角色頭像載入、桌機鍵盤與觸控按鈕操作、連段保護與各難度 AI。
3. 推送分支至 GitHub 並建立 Pull Request（PR）進行審閱。
4. PR 合併至 `main` 後，GitHub Pages 會自動觸發 `pages-build-deployment` 重新部署線上網頁。

### 4.3 調整遊戲平衡與擴充角色
- **角色數值與招式文案**：修改 `ROSTER` 物件內的 `hp`、`speed`、`jumpVel`、`reachBonus`、`blockReduction` 與招式名稱。
- **連段保護參數**：調整常數 `MAX_LIGHT_CHAIN`、`MAX_COMBO_HITS`、`ACTIVE_ESCAPE_COST` 或 `applyHit()` 中的 `invuln` / 擊退速度。
- **新增角色精靈圖**：準備 `720×800` 透明底 PNG（4 列 × 3 欄，每格 `240×200`，腳底對齊每格 `y = 188`，全部朝右）：
  - Row 0：待機／移動／挑釁（3 格）
  - Row 1：輕拳／重擊預備／重擊爆發（3 格）
  - Row 2：集氣／發射／全威力氣功（3 格）
  - Row 3：受擊硬直／浮空擊飛／倒地 K.O.（3 格）
  - 放入 `assets/sprites/<id>.png`、於隱藏預載區塊新增 `<img>` 標籤，並在 `ROSTER` 與 `ROSTER_ORDER` 註冊即可自動生成選單按鈕與招式表。

### 4.4 同步更新提醒
- 每次完成功能開發、數值平衡或部署調整後，請於 `index.html` 更新 `APP_VERSION` 常數（網頁各處版號將同步顯示），並在 **第 3 節 Changelog** 補上日期、異動摘要與對應 commit，最後使用 `gdrive mutate update`（或手動上傳覆寫）將最新版 `DEVLOG.md` 同步至 Google Drive `political_brawl/` 資料夾。
- **Google Drive 共用權限提醒**：`political_brawl/` 資料夾目前為未開啟公開分享狀態（`Shared: false`），開始與其他人協作前，請先於 Google Drive 設定資料夾共用對象與權限。

---

## 5. 後續可優化方向（Backlog）

- [x] **資源檔案模組化**：已將內嵌 Base64 圖片抽離至 `assets/` 與 `assets/sprites/`（v2.0 完成）。
- [x] **新增更多政壇主題角色**：已將標題畫面全 10 位角色實裝為可玩角色（v2.0 完成）。
- [ ] **JS / CSS 模組拆檔與 Tailwind 靜態編譯**：進一步將 `index.html` 內的引擎腳本拆分為 `js/` 模組，並編譯靜態 Tailwind CSS 以支援完全離線遊玩與加速載入。
- [ ] **遊戲功能擴充**：
  - 加入本地 2P 雙人對戰模式（鍵盤分區或雙手把支援）。
  - 新增更多特色對戰場地（例如議場、辯論台）、背景音樂（BGM）與音效音量細部調整。
