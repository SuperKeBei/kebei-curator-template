# Kebei Curator artifact template

對應 `agent/AGENT.md` §9 v2.3 規格。把每日 artifact 共用的 MCP / Chat fallback 邏輯抽出來，避免 Curator 每 run 重複輸出 ~80 行 JS 模板。

## 內容

- `apply.js` — 共用 JS。提供 `window.KebeiApply.{init, applyDirect, copyAllSql, selectAll, mcpAvailable, buildApplyToken, showToast}`。

## artifact 端用法（v2.3 新格式）

artifact HTML 末尾只需要：

```html
<script src="https://YOUR-CDN/apply.js"></script>
<script>
  window.kebeiProposals = [
    {
      id: 'designer-jensen',
      name: 'Jacob Jensen',
      sql: 'UPDATE designers SET ... WHERE id = ...;'
    }
    // ... more proposals
  ];
  KebeiApply.init({
    artifactId: 'kebei-curator-2026-05-05',
    projectId: 'oaagsmvflgquazxsmezs'
  });
</script>
```

按鈕用 `data-action` 標記，KebeiApply 會自動 wire：

```html
<button data-action="select-all">&#x5168;&#x9078;</button>
<button data-action="deselect-all">&#x53d6;&#x6d88;&#x9078;&#x64c7;</button>
<button data-action="copy-sql">&#x8907;&#x88fd; SQL</button>
<button data-action="apply-direct">&#x5957;&#x7528;&#x6240;&#x9078;</button>
<span id="kebei-selected-count">0 / 0</span>
```

每張提案卡需要 `data-card-id` 與 checkbox `data-proposal-id`：

```html
<div class="proposal-card" data-card-id="designer-jensen">
  <input type="checkbox" data-proposal-id="designer-jensen" />
  ...
</div>
```

`apply.js` 在套用成功 / 失敗時會把 `data-status="applied|failed"` 寫到對應 card，artifact 端用 CSS attribute selector 顯示視覺反饋。

## 部署選項（之後再決定）

目前 `apply.js` 只放在本地 `agent/artifact-template/`。Cowork artifact iframe 是沙箱、無法 `file://`，所以 artifact 真正使用前必須 host 到 CDN allowlist 內的 origin：

| 選項 | 步驟 | 備註 |
|---|---|---|
| **A. jsdelivr from public GitHub** | (1) push 此資料夾到 public repo 例如 `kebei/curator-template` (2) tag `v1.0.0` (3) URL: `https://cdn.jsdelivr.net/gh/kebei/curator-template@v1.0.0/apply.js` | 最簡單，repo 一定要 public |
| **B. npm publish** | (1) `npm init` + `npm publish` (2) URL: `https://cdn.jsdelivr.net/npm/kebei-curator-template@1.0.0/apply.js` | 不需公開 repo，但要佔一個 npm package name |
| **C. unpkg from public GitHub** | 等同 A，URL 改 `https://unpkg.com/...` | 同 A |
| **D. 自架 mirror** | 自己架一個 cdnjs allowlist 內的 host | 麻煩，不建議 |

決定後：
1. 改 `AGENT.md` §9 v2.3 把 `KEBEI_TEMPLATE_URL` placeholder 換成實際 URL
2. Curator 下次 run 自動套新格式

## 改版流程

修改 `apply.js` → 升 `version` 字串 → push 新 tag（如 `v1.1.0`）→ 改 AGENT.md 的 URL 版本號。舊 artifact 不影響（pin 在舊 tag）。

## 為什麼這樣做

見 `agent/reports/2026-05-05` 系列日報 + 5/5 chat 討論：5/5 一天跑了 4 輪 (r1–r4)，每輪 artifact 都要重複輸出 80 行 fallback JS，token 浪費。抽出共用檔可降每 run artifact 輸出 ~70%。
