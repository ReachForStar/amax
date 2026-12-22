---
title: 官网用量接口迁移到 /v1/console/（旧路径 410，来源校验看 Sec-Fetch-*）
type: query
tags: [API, 接口契约, 认证, CSRF, 看板]
created: 2026-12-22
updated: 2026-12-22
sources: [docs/raw/references/llm-wiki.md]
status: active
---

# 官网用量接口迁移到 /v1/console/（旧路径 410，来源校验看 Sec-Fetch-*）

## 问题

看板四行全部显示「暂不可用 / 日志接口暂不可用」，统计页趋势与汇总降级为本地估算。凭据未变、网络正常。

## 根因

官网（New API，`GET /api/status` 返回 `docs_link = https://docs.newapi.pro`）把用量查询迁到 console 前缀，旧路径下线，并新增来源校验。2026-12-22 实测：

| 请求 | 结果 |
|---|---|
| `POST /v1/logs/token-usage/by-model`（旧，代码原用） | `HTTP 410 {"detail":"Use the session-authenticated console"}` |
| `GET /api/token/console-session` 无 Cookie | `HTTP 401`（路径存在） |
| `GET /api/user/self` 带 `Authorization: Bearer sk-...` | `HTTP 200 {"message":"Unauthorized, invalid access token"}` |
| `GET /v1/models` 带同一 Bearer | `HTTP 200` |

API Key（`.env` 的 `APIKEY`，`sk-` 前缀）只对 `/v1/*` 推理端点有效，账户级接口一律不认，不能替代会话 Cookie。

### 关键坑：来源校验的真实判据是 `Sec-Fetch-*`

照官网前端抓到的 `Origin` / `Referer` / `X-Company-Domain` / `new-api-user` 全带齐，接口仍回 `403 请求来源无效`。用应用自己的 Cookie 做请求头对照才定位到：**缺浏览器 fetch 元信息头就 403，带上就 200**。

| 变异组 | 请求头 | 结果 |
|---|---|---|
| A | 仅 `Cookie` | 403 |
| B | `Cookie` + `Sec-Fetch-Site/Mode/Dest` | **200**（返回 `csrf_token`） |
| C | `Cookie` + `Origin`+`Referer`+`X-Company-Domain`+`new-api-user` | 403 |
| D | C 再加 `Sec-Fetch-*`（+ Accept/UA） | **200** |
| E/F/G/H | 分别去掉 Referer/Origin/new-api-user/X-Company-Domain | 403 |

所以 `Origin`、`Referer`、`X-Company-Domain`、`new-api-user` 都不是来源校验的决定性头（缺了 `Sec-Fetch-*` 回 403，带了 `Sec-Fetch-*` 才能过）；但浏览器都会发，代码仍一并带上。

### 契约变化

1. 路径前缀 `/v1/logs/` → `/v1/console/logs/`。
2. 请求体去掉 `user_id`，身份由会话决定（官网前端只发 `start_time` / `end_time` / `status`）。
3. 先握 `GET /api/token/console-session` 取 `csrf_token`，在后续 console 请求中带 `X-Console-CSRF`。
4. 来源校验看 `Sec-Fetch-Site: same-origin` / `Sec-Fetch-Mode: same-origin` / `Sec-Fetch-Dest: empty`。

## 解法

桌面端 `src-tauri/src/api.rs`：

- 常量集中：`USAGE_PATH = "/v1/console/logs/token-usage/by-model"`、`CSRF_PATH`、`CSRF_HEADER`、`USER_HEADER`、`COMPANY_DOMAIN_HEADER`。
- `with_console_headers()` 统一给 console 请求加 `Sec-Fetch-*`、`Origin`、`Referer`、`X-Company-Domain`、`new-api-user`；`console_csrf_token()` 握手与 `post_usage_query()` 共用这一个入口。
- `fetch_today_usage` 去掉 `user_id` 参数；`fetch_dashboard` 先取账户信息再查用量（不再并行）。
- 错误分级沿用 `status_error`：401/403 → `auth`，429/5xx → `network`，410/404 → `data`。

手机端 `harmony/.../model/Api.ets` 同步迁移（2026-12-22 补）：`UsageQuery` 去掉 `user_id`，新增 `ConsoleHeaders` / `mergedHeaders()` 统一加 `Sec-Fetch-*`、`Origin`、`Referer`、`X-Company-Domain`、`new-api-user`（ArkTS 不支持对象展开，故不用 `{ ...commonHeaders }`），`consoleCsrfToken()` + `postUsageQuery()` 与桌面端同口径。

## 同时修的两个登录问题

1. **清除 Cookie 缺失**：`save_config` 留空表示「不修改」，旧 Cookie 永远删不掉。新增 `db.clear_cookie()` + `clear_cookie` command + 设置页「清除」按钮（需确认）。测试 `clear_cookie_removes_cookie_and_expires` 与两条前端用例锁定。
2. **「使用官网登录获取」总是重新登录**：点击后先 `clear_cookie` 再 `open_login_window`；`open_login_window` 关闭已有窗口重建，并清掉 WebView Cookie 仓里的站点 Cookie（`cookies_for_url` + `delete_cookie`）。不清 WebView Cookie 的话，登录窗一加载就命中旧 session，轮询首个 tick 即判定成功并关窗，还会把旧 Cookie 写回库（实测复现）。

## 验证

- `cargo fmt --all -- --check` 干净；`cargo clippy --workspace --all-targets -- -D warnings` 零告警；`cargo test --workspace` 130 条全过；`node tests/frontend-navigation.test.js` 69 条全过。
- 真机验证（`cargo build` 后运行）：看板显示 `COST TODAY ¥20.390314`（916 次请求）、`TOKENS 81.95M`、`INPUT / OUTPUT 81.86M / 94.3K`、额度 18.7%。
- 点「清除」正常删库；点「使用官网登录获取」正常弹出登录页（不再秒关）。

## 涉及模块

- `src-tauri/src/api.rs`：看板与统计的官方数据源。
- `src-tauri/src/db.rs`、`src-tauri/src/lib.rs`：`clear_cookie`。
- `src-tauri/src/login.rs`：打开登录窗前清 WebView 站点 Cookie。
- `dist/app.js`、`dist/index.html`：清除按钮与登录按钮无条件重登。
- `harmony/entry/src/main/ets/model/Api.ets`：手机端同源实现（已迁移到 console 前缀）。

## 复发预防

官网前端是接口契约的事实基准：先抓 `/_next/static/chunks/*.js` 搜路径与请求封装，再对照状态码。`403 请求来源无效` 先查 `Sec-Fetch-*` 是否带上，不要只补 Origin/Referer。新增 console 接口必须走 `with_console_headers()` 同一入口。

规格见 [官网用量接口迁移到 /v1/console/ 的适配规格](../specs/console-api-migration.md)。