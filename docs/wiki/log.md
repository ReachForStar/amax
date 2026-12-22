# Wiki 操作日志

> 只追加、不修改历史。可用 `grep "^## \[" docs/wiki/log.md | tail -5` 看最近记录。
> 前缀格式：`## [YYYY-MM-DD] <init|feat|fix|query|lint|chore> | <简述>`

## [2026-09-29] init | wiki-memory hook 自动创建知识库骨架

## [2026-09-29] query | 核对桌面源码、旧 MSI 与已安装程序的告警功能版本

## [2026-09-29] query | 记录官网直连与系统代理冲突的排查证据

## [2026-09-29] fix | 官网数据客户端改直连，隔离 MeoW 投递网络配置并通过 Rust 验证

## [2026-09-29] query | 验证官网两个接口均可不经代理抵达服务端

## [2026-09-29] query | 记录 WiX 下载超时及经哈希校验的本地缓存修复

## [2026-09-29] feat | 构建 0.2.6 中英文 MSI 和更新签名并核对功能与版本

## [2026-09-29] chore | 校验知识库索引与链接；当前目录无 Git 元数据，未提交

## [2026-09-29] query | 接入远端后确认告警界面未提交是发布安装包缺功能的原因

## [2026-09-29] feat | 提交告警前端、前端测试和版本文件 9aa3dc4

## [2026-09-29] fix | 提交直连与打包校验 6ffb51c，并核验远端 master 已包含两项提交

## [2026-09-29] query | Windows Test 工作流 36546013697 验证代码提交成功

## [2026-09-29] query | 发布前核对 0.2.6 版本、远端提交、签名配置及标签缺失

## [2026-09-29] feat | 推送 v0.2.6 注记标签并启动 Release 工作流 36547050572

## [2026-09-29] query | 核对 v0.2.6 Release 工作流成功、五个公开资产和匿名更新端点

## [2026-10-08] feat | 完成 Linux 适配：凭据 AES-GCM、deb+AppImage、双平台 CI、发布脚本与双平台文档

## [2026-10-08] decision | 沉淀 Linux 凭据加密与发布更新两项决策，更新打包实体页与索引

## [2026-10-08] chore | 工作区行尾归一为 LF（与索引一致，消除 CRLF 假改动）；本地静态检查与前端 66 条回归通过

## [2026-10-08] fix | 修复首轮 Linux 编译三处错误（图标 RGBA、Cargo 段落归属、io 错误映射）；更新包形态校正为原始 AppImage；打包核验与界面冒烟通过

## [2026-10-08] fix | 修复 Linux 登录窗口不显示：GIO resolver 直连 + 10 秒兜底，双场景验证通过

## [2026-10-08] fix | 修复 crypto.rs 密钥文件并发读竞争（进程级互斥锁），两轮 126 条测试通过

## [2026-10-08] fix | 沉淀登录窗口代理挂起查询页：根因、修复、验证与「已登录即关窗」测试陷阱

## [2026-10-08] fix | 重建含登录修复的 deb/AppImage：签名须显式传空口令环境变量；核验与冒烟通过；线上 v0.2.6 只含 Windows MSI

## [2026-10-08] query | 定位 CI checkout 警告根因：误提交的 .claude worktree gitlink（无 .gitmodules），清理待定

## [2026-12-22] fix | 官网用量接口迁移到 /v1/console/：旧路径 410，新路径需 Origin + CSRF 且请求体去掉 user_id；桌面端与手机端同步改造，128 条测试通过

## [2026-12-22] docs | 同步旧接口路径：CLAUDE.md/README 改指 /v1/console/，desktop-direct-network 页补迁移交叉引用

## [2026-12-22] query | 核对推送后 CI：Test 双平台通过（run 50949625304），gitlink 警告仍在（.claude/worktrees 未清理）

## [2026-12-22] fix | 定位 403 真因：console 接口要 Sec-Fetch-* 头（缺则「请求来源无效」）；看板恢复真实数据；补清除 Cookie 与无条件重登

## [2026-12-22] fix | 手机端 Api.ets 迁移到 /v1/console/：Sec-Fetch-* 头与 CSRF 握手，请求体去掉 user_id

## [2026-12-22] fix | 清理误提交工具目录：解除 .claude/worktrees 等 12 gitlink（966486d），CI Post Checkout 警告消失；.gitignore 补 .env/task_todo，保留 dist/ 跟踪

## [2026-12-22] docs | 文档维护：README/CLAUDE.md 同步 clear_cookie 与无条件重新登录（16 command）、登录窗描述改为重建+清站点 Cookie；CHANGELOG 补 Unreleased；登记 specs/docs-maintenance-2026-12

## [2026-12-22] fix | v0.3.0 首发 publish 失败根因定位：upload-artifact 多 glob 按公共前缀嵌套目录；摊平上传修复（a57d3e5），本地用真实产物验证清单生成通过；沉淀 queries/ci-artifact-nesting 并更新 desktop-packaging

## [2026-12-22] fix | v0.3.0 重发成功：标签重指 97aea06（非强推：删远端标签再推），run 50978468341 四作业 success，线上 latest.json 与双平台包匿名核验通过；旧误触发 run 已取消
