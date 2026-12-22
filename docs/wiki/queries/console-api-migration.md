---
title: 官网用量接口迁移到 /v1/console/（旧路径 410）
type: query
tags: [API, 接口契约, 认证, CSRF, 看板]
created: 2026-12-22
updated: 2026-12-22
sources: [docs/raw/references/llm-wiki.md]
status: active
---

# 官网用量接口迁移到 /v1/console/（旧路径 410）

## 问题

看板四行全部显示「暂不可用 / 日志接口暂不可用」，统计页趋势与汇总降级为本地估算。凭据未变、网络正常，怀疑接口变更。

## 根因

官网（New API，`GET /api/status` 返回 `docs_link = https://docs.newapi.pro`）把用量查询迁到 console 前缀，旧路径直接下线。2026-12-22 本机 `curl` 实测：

| 请求 | 结果 |
|---|---|
| `POST /v1/logs/token-usage/by-model`（旧，代码原用） | `HTTP 410 {"detail":"Use the session-authenticated console"}` |
| `POST /v1/console/logs/token-usage/by-model`（新）无来源头 | `HTTP 403 {"message":"请求来源无效"}` |
| `GET /api/token/console-session` 无 Cookie | `HTTP 401`（路径存在，受会话保护） |
| `GET /api/user/self` 带 `Authorization: Bearer sk-...` | `HTTP 200 {"message":"Unauthorized, invalid access token"}` |
| `GET /v1/models` 带同一 Bearer | `HTTP 200` |

结论三条契约变化：

1. 路径前缀 `/v1/logs/` → `/v1/console/logs/`。
2. 请求体去掉 `user_id`，身份由会话决定（官网前端只发 `start_time` / `end_time` / `status`）。
3. 新增来源校验：缺 `Origin` 回 403；`X-Console-CSRF` 由 `GET /api/token/console-session` 握手取得，握手响应体字段 `csrf_token`。

API Key（`.env` 的 `APIKEY`，`sk-` 前缀）只对 `/v1/*` 推理端点有效，账户级接口一律不认，因此不能替代会话 Cookie。官网前端调用原文（`/_next/static/chunks/*.js`）：

```js
async function tl(t){let n=s(),e={};return n&&(e["new-api-user"]=n),
  d("/v1/console/logs/token-usage/by-model",{method:"POST",headers:o,
    body:JSON.stringify({start_time:t.start_time,end_time:t.end_time,status:"success"})})}
```

`d()` 对 `/v1/console/` 前缀追加 `redirect:"error"`、`mode:"same-origin"`、`cache:"no-store"`，并先经 `M()` 取 `X-Console-CSRF`。

## 解法

桌面端 `src-tauri/src/api.rs`：

- 新增常量 `USAGE_PATH = "/v1/console/logs/token-usage/by-model"`、`CONSOLE_ORIGIN`、`CSRF_PATH`、`CSRF_HEADER`，路径只定义一处。
- 新增 `console_csrf_token()` 握手函数与 `post_usage_query()` 统一入口，两处调用（当日看板、区间统计）共用；CSRF 值只在单次请求内持有，不落库、不进 `AppState`。
- `fetch_today_usage` 去掉 `user_id` 参数；`fetch_dashboard` 不再并行取账户信息与用量（并行会让换号后的用量打到旧会话上），改为先取账户信息再查用量。
- 错误分级沿用 `status_error`：401/403 → `auth`，429/5xx → `network`，410/404 → `data`（契约异常，不逼用户重登）。

手机端 `harmony/entry/src/main/ets/model/Api.ets` 同步：`UsageQuery` 去掉 `user_id`，`request()` 增加可选 `extraHeaders`，新增 `consoleCsrfToken()` 与 `postUsageQuery()`。

## 验证

- `cargo fmt --all -- --check` 干净；`cargo clippy --workspace --all-targets -- -D warnings` 零告警；`cargo test --workspace` 128 条全过（新增 3 条：`console_usage_contract_uses_console_prefix_and_origin_headers`、`csrf_handshake_failure_uses_the_same_grading_as_usage_query`、既有分级用例）。
- 契约证据脚本 `tmp/verify-console-contract.sh` 复现上表全部状态码。
- 真实验证未完成：本机 Cookie 已失效（`/api/user/self` 返回 401），需用户重新登录后跑 `cargo tauri dev` 确认四行有真实数值。

## 涉及模块

- `src-tauri/src/api.rs`：看板与统计的官方数据源。
- `harmony/entry/src/main/ets/model/Api.ets`：手机端同源实现。
- `dist/app.js`：`logs_available` 决定四行显示真实值还是「暂不可用」。

## 复发预防

官网前端是接口契约的事实基准：怀疑接口变更时，先抓 `/_next/static/chunks/*.js` 搜路径字面量，再用 `curl` 对比新旧路径状态码，不要从错误文案猜。`/v1/console/` 前缀的请求都带来源校验与 CSRF，新增 console 接口必须走 `post_usage_query` 同一入口，不要另写一份请求。

规格见 [官网用量接口迁移到 /v1/console/ 的适配规格](../specs/console-api-migration.md)。