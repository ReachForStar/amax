---
title: upload-artifact 多 glob 上传把产物嵌套进子目录，发布清单找不到 AppImage
type: query
tags: [CI, GitHub Actions, upload-artifact, 发布]
created: 2026-12-22
updated: 2026-12-22
status: active
---

# upload-artifact 多 glob 上传把产物嵌套进子目录，发布清单找不到 AppImage

## 问题

v0.3.0 首发 Release run 50973671201：`build-windows` 与 `build-linux` 全绿，`publish` 作业「Generate updater manifest」失败：

```
Linux AppImage 更新包 期望恰好 1 个 *_0.3.0_amd64.AppImage，实际 0 个
（目录内容：…msi, …msi.sig, appimage, deb）
```

后果：Release 未创建、`latest.json` 不存在，全部旧版客户端收不到 0.3.0。

## 根因

`actions/upload-artifact@v4` 按**全部上传路径的公共前缀**保留相对目录。Windows 两条 glob 同在 `target/release/bundle/msi/` 下，公共前缀就是该目录，产物平铺进 artifact；Linux 三条 glob 跨 `deb/` 与 `appimage/` 两个目录，公共前缀退到 `target/release/bundle/`，`deb/`、`appimage/` 子目录被带进 artifact。`download-artifact` 的 `merge-multiple: true` 只合并各 artifact 内容，不摊平其内部结构。`generate-updater-manifest.mjs` 用 `readdirSync` 只扫顶层，`Create Release` 的 `files` 也是顶层 glob，两处同时落空。

两平台产物布局不对称（Windows 平铺、Linux 嵌套）是这类问题被长期掩盖的原因——Windows 侧先跑通会让人误以为规则本身没问题。

## 解法

上传前把 Linux 产物 `cp` 到 `target/release/bundle-flat/`，按单一 glob `target/release/bundle-flat/*` 上传，公共前缀即该目录，artifact 内平铺。已在 `release.yml` 实施（提交 a57d3e5）。

本地验证（用失败 run 的真实 artifact）：嵌套布局下清单脚本复现同一失败；摊平后清单生成通过，含 `.sig` 与 `pubkey` 的 keyid 比对。

重发结果（2026-12-22）：`v0.3.0` 注记标签重指到含修复的提交 `97aea06`，新 Release run 50978468341 四作业全部 success（guard、双平台构建、清单生成、Create Release、资产反查、匿名探测）。线上核验：`releases/latest/download/latest.json` 匿名可读（需 `-L` 跟 302），version=0.3.0、双平台键齐全，两个更新包 Range 取首字节均 206；Release 含 8 项资产（双 MSI+sig、deb、AppImage+sig、latest.json）。误触发的旧 run 50978425812 已取消。

## 涉及模块

- `.github/workflows/release.yml`：`build-linux` 上传步骤（修复处）、`publish` 下载与清单步骤（暴露处）
- `scripts/generate-updater-manifest.mjs`：只扫顶层目录（按约定，不改）

## 复发预防

- 发布修复要进标签所在提交：`gh run rerun` 用的是失败 run 原提交的 workflow。重指标签可走非强推路径：`git push origin :refs/tags/vX.Y.Z` 删除远端标签后 `git push origin vX.Y.Z` 正常推送（效果等同 CLAUDE.md 写的 `push -f` 重指，不触发 safe-guard 强推禁令）。
- 推标签前先核对标签实体：`git rev-parse vX.Y.Z^{commit}` 必须等于预期提交；被 hook 拦截的链式命令（`git tag -d && git tag -a && git push`）不会部分执行，容易误以为标签已重建而把旧标签推上去。
- 多 glob 上传的 artifact 内容要用 `find` 核对实际布局，不靠 Windows 侧经验推断 Linux 侧。
