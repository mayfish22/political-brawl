# 政壇大亂鬥：投開票所對決 — 開發與協作記錄 (DEVLOG)

本文件紀錄《政壇大亂鬥：投開票所對決 (1P VS PC)》的專案架構、部署資訊、開發歷程與協作規範，供後續團隊成員或協作者快速上手與維護。

---

## 1. 專案總覽

- **專案名稱**：政壇大亂鬥：六合夜市 × 立法院 3D 雙人闖關 (`1P VS PC / 連勝 / 2P`) — Web Arcade Edition **v3.3.0**
- **線上遊玩網址（GitHub Pages）**：https://mayfish22.github.io/political-brawl/
- **GitHub Repository**：https://github.com/mayfish22/political-brawl
- **Google Drive 協作資料夾**：https://drive.google.com/drive/folders/1bsG8FlrLOy3SxLtaaN3coNtnMG754mx1
  - Drive 資料夾 ID：`1bsG8FlrLOy3SxLtaaN3coNtnMG754mx1`
- **Google Drive 圖檔資源資料夾（`assets/`）**：https://drive.google.com/drive/folders/1XTqHCVr-JPQfGNMk-KA4dRPmLxyGm9o1
  - 內含 2 張場景圖（`title-bg.jpg`、`stage-bg.jpg`）及 `sprites/` 子資料夾（https://drive.google.com/drive/folders/1kzJUpw2HNdXdSV359iRA-C4tLrlNKRnd ，保存全部 10 位角色原始圖表）
- **目前狀態**：**v3.3.0** 已發佈上線（2026-12-16，P0 主迴圈異常容錯與 `game.props`/`applyHit` 根因修復、WebP 輕量精靈、Three.js `disposeObject()` 與光源池、0.12s 輸入緩衝、Bluetooth Gamepad API、離線預編譯靜態 Tailwind CSS）

---

## 2. 專案檔案與技術架構

### 2.1 檔案清單
| 檔案 / 目錄 | 說明 |
| --- | --- |
| `index.html` | 零捲動自適應主頁面外殼（雙畫布 `#gl-canvas` + `#game-canvas`、3 種模式、3 座舞台切換、藍芽手把狀態與靜態 CSS） |
| `css/tailwind.min.css` | 透過 Tailwind CSS v3.4.17 CLI 預編譯壓縮產出之純靜態樣式檔（約 19 KB） |
| `js/` | 模組化引擎與 3D 資源：`game.js`、`scene3d.js`、`clothDamage.js`、`roster.js`、`sfx.js`、`vendor/three.module.min.js`（Three.js r170） |
| `assets/title-bg.jpg` | 標題畫面背景（`1280×720` JPEG） |
| `assets/stage-bg.jpg` | 投開票所對戰場景背景（`1280×720` JPEG） |
| `assets/sprites/*.webp` | 全 10 位角色精靈圖表（WebP q85，合計 910 KB，3 欄 × 4 列、`240×200` 格狀對齊）：`rocket`、`saber`、`mega`、`veg`、`tariff`、`aura`、`wind`、`shield`、`podium`、`doc` |
| `README.md` | 專案簡介、線上遊玩連結、全 10 角色列表與操作／連段保護說明 |
| `.nojekyll` | 空白標記檔，告知 GitHub Pages 略過 Jekyll 編譯，直接以純靜態檔案形式提供服務 |
| `DEVLOG.md` | 本開發與部署記錄文件（於 GitHub 與 Google Drive 同步維護） |

### 2.2 技術堆疊與相依資源
- **架構特性**：純靜態網頁部署（靜態 HTML + ES Modules + 預編譯 `css/tailwind.min.css`），零執行期 CDN CSS 編譯風險。
- **外部資源**：
  - `Google Fonts`（`<link>` 非阻塞式載入 `Inter`、`Noto Sans TC`）— 繁體中文與街機介面字型
- **音效與資料儲存**：
  - Web Audio API（`SFX` 模組）：依各角色 `projStyle` 即時合成點擊、揮擊、重擊、防禦、受身脫離、氣功波、奧義與 K.O. 音效（零外部音訊檔）。
  - 本地戰績儲存：`localStorage`（key：`political_brawl_record_v2`，含完整欄位型別轉型防護）。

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

### 2026-12-16 (v3.3.0) — P0 主迴圈凍結根因除錯 × P1 效能／手把體感升級 × P2 靜態 CSS 預編譯
- **P0 凍結容錯與兩大崩潰根因修復（`js/game.js`）**：
  - 主迴圈 `loop(ts)` 改為幀首優先排程 `requestAnimationFrame(loop)`，並將 `update(dt)` / `render(ts)` 包覆 `try/catch`：發生例外時僅記錄一次錯訊 `[political-brawl] frame error, auto-paused` 並自動開啟暫停選單，讓玩家可直接重開或返回主選單而不再永久凍結；`beginCurrentStageMatch()` 同步重置 `_loopErrorLogged` 與 `lastTs`。
  - 根因一（連鎖瓦斯引爆越界）：重構 `triggerGasExplosion()`、`damageGroundPropsInRange()`、空中重砸、`updateProps()` 與 `updateProjectiles()`，改採 `filter + indexOf` 物件快照與索引邊界保護，防止連鎖炸毀鄰近物件後 `game.props` 長度縮減導致回頭讀取 `undefined.state / undefined.kind`。
  - 根因二（淺拷貝 `attacker` 遺失屬性）：移除所有 `{ ...attacker }` 淺拷貝寫法，為 `applyHit()` 新增 `knockDirOverride` 與完整 null 防護（`defender`、`atkX`、`atkSpec`、`fallbackAttacker`），確保爆炸與遠程濺射安全執行並傳入有效 `winner` 給 `triggerKO()`。
- **P1 效能優化、輸入緩衝與藍芽手把（`js/clothDamage.js` / `js/scene3d.js` / `js/game.js` / `assets/sprites/*.webp`）**：
  - **精靈圖轉 WebP**：10 張角色精靈圖全面轉為 WebP q85（4,270 KB → 910 KB，體積下降 **78.7%**）；Google Drive 原始 `.png` 與專案資產資料夾保留供協作者查閱。
  - **精靈快取與零冗餘上傳**：`FighterSpriteRenderer` 追蹤 `_lastKey` 與 `dirty` 旗標，未換格、未換破衣等級且未閃白時跳過重繪與 GPU 貼圖上傳。
  - **3D 資源釋放與光源池化**：新增 `disposeObject()` 在移除道具／投射物／碎片／火球／震波時釋放 GPU `geometry`、`material` 與非共用 `map`；移除未使用的 `preserveDrawingBuffer: true`；以 2 盞固定 `explosionLightPool` 重用取代爆炸時動態新增光源引起的 shader 重編譯。
  - **輸入衛生與街機體感**：主選單新增 `Enter` 焦點守衛（`<select>` / `<button>` / `<input>` / `<textarea>` 聚焦或說明彈窗開啟時不誤觸開戰）；監聽 `blur` / `visibilitychange` 觸發 `clearAllInputs()`；導入 **120ms（`0.12s`）時間戳動作緩衝** 且於 `hitstop` 期間保留按鍵，連段銜接更流暢；新增 **Bluetooth / USB Gamepad API** 支援與頂部 `#gamepad-badge`（`2P` 模式單手把預設控 2P 並可點擊切換 1P/2P）。
- **P2 穩定性與離線 CSS（`index.html` / `css/tailwind.min.css` / `js/game.js`）**：
  - `localStorage` 戰績載入對所有數值欄位執行 `Number(...) || 0` 轉型防護，避免舊版缺失 `maxCombo` / `stallsBroken` / `gasBlasts` 時累積成 `NaN`。
  - 移除外部 `cdn.tailwindcss.com` Play CDN 與阻塞式 Google Fonts `@import`，預編譯產出靜態 **`css/tailwind.min.css`**（約 19 KB）並改採 `<link>` 非阻塞字型載入。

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
- [x] **JS 模組拆檔**（v3.0.0 已完成拆分為 `js/roster.js`、`js/sfx.js`、`js/clothDamage.js`、`js/scene3d.js`、`js/game.js`；後續可再補 Tailwind 靜態編譯實現 100% 離線 CSS）。
- [x] **本地 2P 同鍵盤雙人對戰與第二座 3D 舞台**（v3.2.0 已實裝《立法院議場 3D》、同鍵盤 1P/2P 分割熱鍵與 5 關連勝闖關模式）。
- [ ] **後續擴充項目**：雙手把（Gamepad API）支援、第 3 座 3D 場地（總統府凱道 3D）、背景音樂（BGM）與音效音量細部調整。

---

## 6. v3.0.0 重大升級記錄（2026-12-15）：2D 人物 × 3D 六合夜市 × 物件互動 × 四大破壞

### 6.1 核心架構重構（ES Modules + Three.js r170）
將原本單檔 `<script>` 重構為清潔模組化前端結構（免建置工具，原生瀏覽器 ES Modules 直接載入）：
- `index.html`：版號升級 `v3.0.0`、加入 SVG inline favicon（消除 404）、雙層畫布（`#gl-canvas` 3D 底層 + `#game-canvas` 2D HUD／特效層）、舞台切換器（`🏮 六合夜市 (3D)` / `🗳️ 投開票所 (2D)`）與 `[E]` 觸控按鈕。
- `js/vendor/three.module.min.js`：離線同梱 Three.js r170 ES Module（無外部 CDN 依賴與 CORS 風險）。
- `js/roster.js`：版號與常數、雙舞台定義（`STAGES`）、10 位角色破衣色板與眼鏡設定、6 種夜市物件數值（`PROP_DEFS`）、3 階 AI 設定（`DIFF_CONFIG`）。
- `js/sfx.js`：擴充 Web Audio API 音效庫，新增 `pickup`、`gulp`、`metalClang`、`woodSmash`、`explosion`、`terrainCrack`、`clothRip`。
- `js/clothDamage.js`：`FighterSpriteRenderer` 離屏畫布（`240×200` `CanvasTexture`），依受擊與血量即時合成 4 段衣物破損（完好 → 微破 → 大破 → 襤褸覺醒 `ATK +12%`）、燒灼焦痕、繃帶／破鏡片與飛散布片。
- `js/scene3d.js`：Three.js 3D 高雄六合夜市場景（`六合觀光夜市` 霓虹牌樓、高雄騎樓透天厝群與直式招牌、12 盞懸掛搖曳紅燈籠、5 座可破壞夜市攤販、7 塊可破壞柏油路面 + 地下管線與蒸氣坑洞、3D 道具網格、2D 角色平面投影與動態鏡頭）。
- `js/game.js`：完整主遊戲迴圈、道具空投／拾取／揮擊／舉盾／飲用／投擲引爆、四大破壞聯動判定、搶道具 AI 與反無限連段系統（保留 `MAX_LIGHT_CHAIN = 3`、`MAX_COMBO_HITS = 5`、牆角推開與 `Shift`/`S` 主動受身）。

### 6.2 場景物件與四大破壞系統規格
1. **場景物件（按 `E` 鍵互動）**：
   - `紅塑膠椅`（3 次耐久，揮擊 96／投擲 105）
   - `熱炒大鐵鍋`（3 次耐久，揮擊 118／投擲 115，金屬敲擊音效）
   - `攤販招牌盾`（耐久 160，持有防禦減傷 **95%**，亦可投擲 92）
   - `木瓜牛奶`（飲用即回 **+220 HP / +18 氣**）
   - `鹽酥雞蚵仔煎`（享用回 **+150 HP + 6 秒 ATK +20%**）
   - `夜市瓦斯桶`（受擊或 `[E]` 投擲引爆：爆破傷 **148**、半徑 **235**、同時重創地形與攤販）
2. **場景破壞**：5 座夜市攤販（`鄭老牌木瓜牛奶`、`炭烤胡椒餅`、`六合海鮮蚵仔煎`、`阿明鹽酥雞`、`夜市彈珠台`）與 12 盞紅燈籠皆可擊毀；攤販全毀倒塌時掉落 `木瓜牛奶` 或 `夜市美食` 補給。
3. **地形破壞**：7 塊柏油路面受重擊、投擲重物或瓦斯爆破會依「完好 → 龜裂 → 塌陷（露出地下管線與冒煙）」破壞，碎石坑洞造成微減速與重摔加傷。
4. **物件破壞**：武器／招牌盾耐久歸零或投擲撞擊後碎裂成 3D 飛散碎片（塑膠、木屑、金屬）。
5. **人物衣服破壞**：雙側 HUD 同步顯示衣物破損狀態標籤，進入第 4 段「襤褸覺醒」獲得 `ATK +12%` 覺醒加成。

### 6.3 實機瀏覽器驗證結果（v3.0.0）
- 測試流程：Playwright 啟動實機載入 `http://127.0.0.1:8765/`（`蔬果大師` VS `質詢戰神`，預設 `🏮 六合夜市 (3D)` 簡單難度）。
- 檢查成果：主文件 HTTP `200 OK`、Console Errors / Page Errors 均為 **0**，確認 3D 場景、道具撿取／掉落、四大破壞與角色破衣全數正常運作。

---

## 7. v3.2.0 重大升級記錄（2026-12-15）：一屏同框 × 難度重調 × 連勝闖關 × 雙人同鍵盤 × 3D 高台 × 拋物／遁地彈道

針對外部實測回饋與大亂鬥玩法許願，整併完成 v3.1 + v3.2 升級項目：

### 7.1 版面自適應與新手難度重平衡（對應體驗痛點 #1、#2）
1. **一屏同框零捲動 RWD（`index.html`）**：
   - `.stage-wrap` 採用 `min(100%, 1160px, calc((100dvh - var(--chrome-h, 114px)) * 16 / 9))` 配合 `body { height: 100dvh; overflow: hidden; }`，確保頂部功能列、完整 `16:9` 畫布與底部觸控列於桌機／筆電視窗（實測 `1280×712`）**同框不捲動**。
   - 頂部新增「`按鍵：開 / 關`」（`#btn-toggle-pad`），純鍵盤玩家可收合底部操作列進一步放大對戰視野。
2. **簡單難度重平衡（`js/roster.js` / `js/game.js`）**：
   - `easy` 難度：`dmgMult: 0.55`、`spMult: 0.60`、`moveScale: 0.68`、`react: 0.72s`、`aggro: 0.24`、新增攻擊後主動留白 `postAttackPause: 0.55s` 與遠距觀望機率 `idleSpacingChance: 0.45`，避免新手首場被貼臉瞬秒。

### 7.2 玩法深度與重玩誘因（對應體驗痛點 #3）
1. **🏆 5 關連勝闖關模式（`arcade`）**：
   - 隨機配對 5 位對手，難度由 `easy → easy → normal → normal → hard` 遞增；過關回復 **35% HP** 並修復一階服裝。
   - 全破 5 關後解鎖角色專屬 **👑 通關皇冠** 標記（`localStorage` key：`political_brawl_record_v2`，同步紀錄最高連勝、最大連段、擊毀攤販數與瓦斯爆破數，並相容遷移舊版戰績）。
2. **👥 本地雙人同鍵盤對戰（`vs_2p`）**：
   - 1P 使用 `WASD + F/G/H/T/E + 左Shift/Q`，2P 使用 `方向鍵 + J/K/L/U/O + 右Shift/0`。
3. **進階戰鬥手感（`js/sfx.js` / `js/game.js`）**：
   - **完美彈反（Just Guard）**：受擊前 `0.17s` 內按防禦鍵觸發閃金彈反（零傷害、`+16` 氣、近戰震退對手、非奧義遠程彈道直接反彈）。
   - **空中重砸（Air Slam）**：跳躍中按重擊高速下壓，落地觸發震波與高台／地面破壞。

### 7.3 任天堂大亂鬥風 3D 可站立高台、第二座 3D 舞台與客製遠程彈道
1. **雙 3D 舞台切換（`js/scene3d.js` `setTheme()`）**：
   - **《六合夜市 3D》（`liuhe3d`）**＋新增 **《立法院議場 3D》（`legislature3d`）**（木質議場牆面、即時表決看板、10 盞吊燈、紅地毯可破壞地板）。
   - 兩座 3D 舞台的 5 座建築（攤販屋頂／質詢台／中央 `立院主席台`）均具備平滑頂面與發光前緣，採三層錯落高度（`worldY = 2.15 / 2.65 / 3.55`），可透過**二段跳**站上高台搶奪高處道具、`S+W`（或連按兩下 `S`）下穿高台；建物遭擊毀全塌後該高台隨即失效、上方角色與道具墜落。
   - 追蹤攝影機隨玩家登上高台平滑抬升視角；修正換場／重開時 `f3dP1.tex.image` / `f3dCpu.tex.image` 與新 `FighterSpriteRenderer` 畫布重綁問題。
2. **依角色外型設計的 3 種遠程彈道（`ROSTER.*.projPattern`）**：
   - **直線氣功**：粉紅光劍姬、大聲公女俠、氣功戰神、翠風武者
   - **拋物線爆破／彈跳**：火箭胖帥（高拋爆破 Splash）、蔬果大師（彈跳發大財）、戰術護盾俠（彈跳六角盾）、阿北記錄師（高拋 SOP 飛頁）
   - **遁地追蹤破土**：金髮大亨（遁地黃金關稅噴發）、質詢戰神（遁地咆哮「太離譜了！」）— 先於地表鑽地追蹤、顯示 `!地面異動` 警示圈後破土上衝擊飛。

### 7.4 實機瀏覽器驗證結果（v3.2.0）
- 語法檢查：`node --check` 通過全部 5 支 ES Module（`roster.js`、`sfx.js`、`clothDamage.js`、`scene3d.js`、`game.js`）。
- 實機 Playwright 測試（`http://127.0.0.1:8765/`，`1280×712`）：
  - 全頁零捲動同框（header、stage、`#btn-start`、`#controls-bar` 均在 `712px` 內完整顯示），`#btn-toggle-pad` 切換正常，Console Errors 為 **0**。
  - 驗證 Match 1（`liuhe3d` 簡單模式，`蔬果大師` 二段跳＋高拋彈跳氣功與攤販／路面受損）→ 回主選單 → Match 2（`legislature3d` 雙人模式，`金髮大亨` VS `火箭胖帥`），確認換場後雙角色貼圖精準更新，1P 遁地關稅波、2P 高拋飛彈與中央主席台 3D 場景互動流暢無誤。
- 線上發佈驗證：已推送 GitHub Pages（https://mayfish22.github.io/political-brawl/）並同步更新本機與 Google Drive 協作記錄。


