---
title: README 与 CLAUDE.md 文档维护（2026-12）
type: spec
tags: [文档, 仓库卫生]
created: 2026-12-22
updated: 2026-12-22
status: active
---

# README 与 CLAUDE.md 文档维护（2026-12）

## 问题陈述

0.3.0 开发周期加入了清除 Cookie、无条件重新登录、worktree gitlink 清理等功能与仓库变更，README.md 与 CLAUDE.md 存在与代码不一致的陈述。文档不一致会直接误导后续 agent 与读者。

## 验收标准

成功例子：
- IPC command 数量与清单和 `lib.rs::invoke_handler` 一一对应（16 个，含 `clear_cookie`）。
- `login.rs` 段落描述与代码一致：`open_login_window` 每次关闭旧窗、清站点 Cookie、重建（不存在「已存在则仅聚焦」与「秒开秒关是成功路径」）。
- README「上面五条命令就是 CI 的门槛」与实际命令数一致（verify action 共 5 项检查，README 代码块含 6 行，需消歧）。
- README 功能表体现「清除已保存 Cookie」「总是重新登录」。
- CHANGELOG 有 Unreleased 小节记录 0.3.0 之后的仓库维护项。

失败例子（改后若出现即不合格）：
- 文档仍写「十五个」。
- 文档仍把「登录窗口秒开秒关」描述为现行成功路径。
- `docs/wiki/` 在 README「文档」小节仍不可发现。

## 设计决策

- 不新建 wiki 概念页：本次为文档一致性维护，沉淀范围以实际触及页面为限（核心卡 10）。
- CHANGELOG 只补 Unreleased 的维护条目；功能条目已在 0.3.0 小节。

## 验证方式

- `grep` 对照 `lib.rs` 命令注册表与 README/CLAUDE.md 清单逐项一致。
- `git grep` 确认「十五」「仅聚焦」「秒开秒关」等旧表述不再出现。
- wiki 相对链接检查 + `qmd update`。

## 关联

- 清单：`task_todo/task-docs-maintenance.md`
- 上游功能记录：[官网用量接口迁移](../queries/console-api-migration.md)、[CI worktree gitlink 清理](../queries/ci-worktree-gitlink-warning.md)
