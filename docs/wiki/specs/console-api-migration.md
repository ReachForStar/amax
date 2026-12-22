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

应用看板显示「COST TODAY 暂不可用 / TOKENS 暂不可用 / INPUT / OUTPUT 暂不可用 / 日志接口暂不可用」，统计页趋势图与汇总同时降级为本地估算。

实测（2026-12-22，本机 `curl` 直连 `https://ai.amaxsmp.com`）确认这不是凭据问题，而是官网接口契约变更：

| 请求 | 结果 |
|---|---|
| `POST /v1/logs/token-usage/by-model`（当前代码使用） | `HTTP 410 {"detail":"Use the session-authenticated console"}` |
| `POST /v1/console/logs/token-usage/by-model`（官网前端实际使用） | `HTTP 403 {"message":"请求来源无效"}`（缺来源校验头，路径存在） |
| `GET /api/token/console-session` | `HTTP 401`（路径存在，受会话保护） |
| `GET /api/user/self` | `HTTP 200`，未登录时 `{"message":"Unauthorized, not logged in and no access token provided"}`（未变） |
| `GET /v1/models` + `Authorization: Bearer sk-...` | `HTTP 200`（API Key 仅用于推理接口，账户级接口不接受） |

官网前端（`/_next/static/chunks/*.js`）中的调用原文：

```js
async function tl(t){let n=s(),e={};return n&&(e["new-api-user"]=n),
  d("/v1/console/logs/token-usage/by-model",{method:"POST",headers:o,
    body:JSON.stringify({start_time:t.start_time,end_time:t.end_time,
      status:null!==(n=t.status)&&void 0!==n?n:"success"})})}
```

`d()` 对 `/v1/console/` 前缀的请求追加 `redirect:"error"`、`mode:"same-origin"`、`cache:"no-store"`，并在 `M()` 中先取 CSRF：

```js
function M(){let{csrf_token:t}=await d("/api/token/console-session",{cache:"no-store",
  redirect:"error",mode:"same-origin"},"json",!0);if(!t)throw Error("会话校验失败");
  return{"X-Console-CSRF":t}}
```

由此得出三条契约变化：

1. **路径前缀变更**：`/v1/logs/...` → `/v1/console/logs/...`。
2. **请求体去掉 `user_id`**：官网前端只发 `start_time` / `end_time` / `status`，用户身份完全由会话决定。
3. **新增来源校验**：缺少 `Origin` / `Referer` 时返回 403「请求来源无效」；`X-Console-CSRF` 头由 `GET /api/token/console-session` 握手取得。

API Key（`.env` 的 `APIKEY`，`sk-` 前缀 51 字节）对账户级接口无效，只可用于 `/v1/*` 推理端点，因此不能替代会话 Cookie。

本规格只覆盖「恢复官方口径数据」的范围。是否连带修复 `.claude/worktrees` gitlink 与失效 Cookie，见「范围外」。

## 验收标准

### 成功例子

1. 有效 Cookie 下 `fetch_dashboard` 返回 `logs_available == true`，看板四行显示真实值（`COST TODAY ¥x`、`TOKENS n`、`INPUT / OUTPUT n / n`、`n 次请求`），不再出现「暂不可用 / 日志接口暂不可用」。
2. 有效 Cookie 下 `fetch_usage_stats` 返回官方区间聚合，`percent_basis` 为官方口径，统计页不再标注「本地估算」。
3. 请求体为 `{"start_time":…,"end_time":…,"status":"success"}`，**不含 `user_id`**。
4. 请求头含 `Origin: https://ai.amaxsmp.com` 与 `X-Console-CSRF: <握手值>`；CSRF 握手失败时按「接口契约异常」处理，不静默降级成空数据。
5. 旧路径 `/v1/logs/token-usage/by-model` 在代码中不再出现（桌面端与手机端均如此）。
6. `cargo test --workspace` 全绿，`cargo clippy --workspace --all-targets -- -D warnings` 无告警，`cargo fmt --all -- --check` 通过。

### 失败例子（边界）

1. **Cookie 失效**：`/api/user/self` 返回 401 → `code == "auth"`，前端回配置页；不得报成「网络错误」。
2. **CSRF 握手返回 401**：判定凭据失效（`auth`），不得降级为空数据后继续显示旧数字。
3. **CSRF 握手返回 5xx / 网络中断**：判定 `network`（可重试），看板保留上次数据并提示重试。
4. **`/v1/console/...` 返回 410 或 404**：判定 `data`（接口契约异常），日志写出状态码与响应片段，看板显示「暂不可用」，不得伪造为 0。
5. **响应缺少 `summary` / `models` / `daily`**：解析为空值并降级，不抛 panic。
6. **`quota` 全 0**：模型占比切换 `total_tokens` 口径（既有行为不回退）。
7. **区间起点/终点无法换算本地时间戳**：返回 `data` 错误，不 panic。

## 设计决策

- 认证模型不变：仍用会话 Cookie，不引入 API Key 走账户接口（实测无效）。见 [Linux 凭据加密采用本机密钥文件 + AES-256-GCM](../decisions/linux-credential-storage.md)。
- 新增一个私有的 `console_csrf_token(client, cookie)` 握手函数，与 `fetch_user_info` 同级；CSRF 值只在单次请求生命周期内持有，不落库、不进 `AppState`（无跨进程缓存语义，握手成本一次 RTT）。
- 路径与请求体集中定义在 `api.rs` 的常量/构造函数里，避免桌面端与手机端各写一份字面量。
- 来源头用 `reqwest::header::ORIGIN` 常量，`Referer` 用 `REFERER`，值取自 `BASE_URL` 派生，不硬编码第二处域名。

## 范围外

- `.claude/worktrees` 的 12 个 gitlink 清理（仓库卫生，另立清单）。
- 当前 Cookie 已失效（`/api/user/self` 401），真实验证需用户重新登录；本规格以「路径/请求体/头部正确 + 单测与静态检查通过」为可验证边界，真实数据链路标注为待人工确认。
- 官网前端新增的 `X-Company` 头：仅在企业版生效，本机 `/api/status` 未返回 company，不实现。

## 验证方式

1. 静态：`cargo fmt --all -- --check`、`cargo clippy --workspace --all-targets -- -D warnings`、`cargo check --workspace`。
2. 单测：`cargo test --workspace`，新增用例锁定「请求体不含 user_id」「路径为 /v1/console/ 前缀」「CSRF 握手失败的错误分级」。
3. 契约复现：`curl` 对 `/v1/console/logs/token-usage/by-model` 无来源头返回 403、对旧路径返回 410，作为变更存在的证据（脚本放 `tmp/`，不入库）。
4. 真实验证（需用户配合）：重新登录后 `cargo tauri dev`，确认看板四行有真实数值。

## 关联

- 代码：`src-tauri/src/api.rs`、`harmony/entry/src/main/ets/model/Api.ets`
- 清单：`task_todo/task-console-api-migration.md`
- 相关页面：[桌面官网请求受系统代理影响](../queries/desktop-direct-network.md)