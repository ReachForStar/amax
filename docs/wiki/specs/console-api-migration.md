---
title: 官网用量接口迁移到 /v1/console/ 的适配规格
type: spec
tags: [API, 接口契约, 认证, CSRF]
created: 2026-12-22
updated: 2026-12-22
sources: [docs/raw/references/llm-wiki.md]
status: active
---

# 官网用量接口迁移到 /v1/console/ 的适配规格

## 问题陈述

看板四行显示「暂不可用 / 日志接口暂不可用」，统计页降级为本地估算。

实测确认是官网接口契约变更（2026-12-22，本机 `curl` 与应用内诊断）：

| 请求 | 结果 |
|---|---|
| `POST /v1/logs/token-usage/by-model`（旧路径） | `410 {"detail":"Use the session-authenticated console"}` |
| `GET /api/token/console-session` 无 Cookie | `401`（路径存在） |
| `GET /api/user/self` 带 `Authorization: Bearer sk-...` | `200 {"message":"Unauthorized, invalid access token"}`（API Key 只通 `/v1/models`） |

三条契约变化：

1. 路径前缀 `/v1/logs/` → `/v1/console/logs/`。
2. 请求体去掉 `user_id`（官网前端只发 `start_time` / `end_time` / `status`）。
3. 先 `GET /api/token/console-session` 取 `csrf_token`，console 请求带 `X-Console-CSRF`；来源校验的**决定性请求头是 `Sec-Fetch-Site: same-origin` / `Sec-Fetch-Mode: same-origin` / `Sec-Fetch-Dest: empty`**，缺了即使 Origin/Referer/X-Company-Domain/new-api-user 全齐也回 `403 {"message":"请求来源无效"}`（应用内对照实验：仅 Cookie → 403，Cookie + Sec-Fetch-* → 200）。

同时要修的两个既有缺陷：

- 缺「清除已保存 Cookie」的手段：`save_config` 留空表示不修改，旧 Cookie 无法删除。
- 「使用官网登录获取」应无条件重新登录：旧窗口中已有会话 Cookie 时，登录窗一开就秒判成功并关闭。

## 验收标准

### 成功例子

1. 有效 Cookie 下看板显示真实值（实测：`COST TODAY ¥20.390314`、916 次请求、`TOKENS 81.95M`、`INPUT / OUTPUT 81.86M / 94.3K`）。
2. 请求体为 `{"start_time":…,"end_time":…,"status":"success"}`，不含 `user_id`。
3. console 请求带 `Sec-Fetch-Site/Mode/Dest`、`Origin`、`Referer`、`X-Company-Domain`、`new-api-user` 与 `X-Console-CSRF`。
4. 设置页显示「清除」按钮，点击并确认后删除 Cookie 与到期时间，界面回到未配置状态；取消确认时不删除。
5. 点「使用官网登录获取」先清旧 Cookie（数据库 + WebView Cookie 仓），再打开登录窗；即使之前已保存 Cookie 也走重新登录，登录窗停在官网登录页而非秒关。

### 失败例子（边界）

1. **Cookie 失效**：`/api/user/self` 401 → `code == "auth"`，回配置页。
2. **CSRF 握手 401/403** → `auth`；5xx/429 → `network`；其它（如 410/404）→ `data`，不逼用户重登。
3. **响应缺 `summary` / `models` / `daily`**：解析为空值并降级，不 panic。
4. **`quota` 全 0**：模型占比切换 `total_tokens` 口径（既有行为）。
5. **区间起止无法换算时间戳**：返回 `data` 错误。

## 设计决策

- 认证模型不变：仍用会话 Cookie，不引入 API Key 走账户接口（实测无效）。
- 所有 console 请求走 `with_console_headers()` 一个入口，避免漏头；`console_csrf_token()` 与 `post_usage_query()` 共用。
- CSRF 值只在单次请求生命周期内持有，不落库、不进 `AppState`。
- 清 Cookie 由后端 `clear_cookie` command（DB 事务删 `cookie` + `cookie_expires_at`）与 `login.rs` 清 WebView 站点 Cookie 两处配合，缺一都会让旧会话复活。
- 手机端 `harmony/.../model/Api.ets` 同步迁移：同一 `mergedHeaders()` 入口、同一组头，`UsageQuery` 不含 `user_id`。

## 范围外

- 手机端真实数据链路验证（需真机 + 有效 Cookie）。
- `.claude/worktrees` 的 gitlink 清理。

## 验证方式

1. 静态与单测：`cargo fmt --all -- --check`、`cargo clippy --workspace --all-targets -- -D warnings`、`cargo test --workspace`（130 条）、`node tests/frontend-navigation.test.js`（69 条）全绿。
2. 真机：`cargo build` 后运行，确认看板四行真实数值、清除按钮生效、登录窗正常打开不秒关。
3. 契约对照：`Sec-Fetch-*` 有无决定 200/403（应用内 A–H 变异组实测）。

## 关联

- 排查记录：[官网用量接口迁移到 /v1/console/](../queries/console-api-migration.md)
- 代码：`src-tauri/src/api.rs`、`src-tauri/src/db.rs`、`src-tauri/src/lib.rs`、`src-tauri/src/login.rs`、`dist/app.js`、`dist/index.html`
