# 更新日志

本文件记录各版本的修改说明。发布新版本（推送 `v*` 标签）前，先在此文件顶部新增 `## [x.y.z] - YYYY-MM-DD` 小节；Release 工作流会自动提取对应小节作为 Release Notes，缺失时回退为提交列表。

格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，小节标题必须为 `## [版本号]` 形式。

## [0.3.0] - 2026-12-22

### 新增

- **Linux 桌面版**：新增 deb 与 AppImage 两种安装包，与 Windows MSI 同源同功能。凭据改用本机密钥文件 + AES-256-GCM 加密（Windows 仍为 DPAPI），两侧密文互不通用，不做跨设备同步。deb 的安装交由系统包管理器，应用内更新只提示手动下载；AppImage 走验签后空闲安装。
- **「清除」已保存的 Session Cookie**（桌面端与手机端）：设置页 Session Cookie 一行新增「清除」按钮，确认后删除本机保存的 Cookie 与官网下发的到期时间，API Key 保留。保存时留空表示「不修改」，此前没有任何入口能删掉旧 Cookie。
- **双平台发布链路**：Release 工作流一次产出 Windows MSI 与 Linux deb/AppImage，并校验更新清单与线上资产一致、更新端点可匿名读取。

### 变更

- **「使用官网登录获取」总是重新登录**（桌面端与手机端）：点击后先清掉本机旧 Cookie，再关闭旧登录窗口、清掉 WebView 中的站点 Cookie 并重新打开登录页。此前已有会话时窗口会「秒开秒关」，并把旧 Cookie 写回本机。
- **官网用量接口迁移**（桌面端与手机端）：旧路径 `/v1/logs/token-usage/by-model` 已被官网下线（返回 410）。新接口改为先取 CSRF 令牌，并在请求中携带浏览器 fetch 元信息头（`Sec-Fetch-Site/Mode/Dest`；缺失时官网返回 403「请求来源无效」，只补 Origin/Referer 无效）；请求体不再传 `user_id`，身份由会话决定。
- 仓库维护：解除对 `.claude/worktrees/`、`.codegraph/`、`.superpowers/` 等本机工具生成物的版本跟踪（消除 CI checkout 的 gitlink 警告），`.gitignore` 补 `.env` 与 `task_todo/`；HarmonyOS 端删除被告警引擎取代后已无引用的 `common/Notify.ets`。

### 修复

- 看板 `COST TODAY` / `TOKENS` / `INPUT / OUTPUT` 恒显示「暂不可用」、统计页降级为本地估算：截图为证恢复当日真实费用、Token 与成功请求数，统计页恢复官网区间数据。
- Linux 登录窗口不显示：系统代理（GNOME manual）会让 WebKitGTK 连接官网挂起，现改为进程内直连解析并加 10 秒兜底显示。
- Linux 凭据偶发读取失败：密钥文件并发读取存在竞争（可能读到另一线程刚创建、尚未写完的空文件），现用进程级互斥锁串行化。
- Linux 编译与打包：修正图标 RGBA 格式、Cargo 段落归属与 IO 错误映射；应用内更新包形态校正为原始 AppImage。
- 发布链：Linux 产物上传前摊平（upload-artifact 对跨目录多 glob 按公共前缀嵌套子目录，首发时清单生成找不到 AppImage、发布失败；本版按修复后链路重新发布）。

## [0.2.6] - 2026-09-29

- 补齐远端仓库尚未同步的桌面告警规则与通知渠道界面，确保发布安装包包含本地已实现的功能。
- 官网数据请求改为直连，避免系统代理配置仍指向已停用的代理时无法获取数据；MeoW 投递继续使用系统网络配置。
- 重新构建桌面 MSI，并校验安装包版本与告警功能内容，避免复用工作区中残留的旧版安装包。

## [0.2.5] - 2026-09-22

### 新增

- **告警引擎**（桌面端）：`src-tauri/src/alert.rs` 用三条规则替代原先的单一低余额提示——`quota_low` 剩余水位低于阈值、`runout_soon` 按近 7 日日均算出的耗尽天数进入阈值、`spike` 当日花费达到近 7 日中位数的指定倍数。规则为纯函数，不碰数据库也不发通知，可单测
  - 四个可调参数（阈值百分比 / 耗尽天数 / 突增倍数 / 每日最多投递次数）与逐规则开关持久化到本机，默认 `10% / 5 天 / 3× / 2 次`，写入时逐字段夹到合法区间
  - 新增 `alert_state` / `alert_delivery` 两张表：前者是跨进程的按日去重账本（重启不再重复告警），后者只增不改地记下每次投递结果与失败原因
  - 新增后端 command `get_alert_settings` / `set_alert_settings` 与事件 `alert://status`（`{ state, day, firedToday, cap }`）
  - 设置页新增「告警规则」区：三条规则逐条勾选、四个参数就地修改、总开关，右上角显示「今天 x / cap 次」并随 `alert://status` 刷新；空框与非法小数在发出 IPC 前就拦下（否则后端会静默夹到区间下限），保存后按后端回读的夹取值显示，界面不会亮出一个并不生效的数字
- **告警投递层**（桌面端）：`src-tauri/src/deliver.rs` 把告警送到三个渠道——系统通知、MeoW 推送、SMTP 邮件（QQ 邮箱授权码），任一渠道成功即算这一条告警送出去了
  - 设置页新增「通知渠道」区：逐渠道开关与可用状态、MeoW 昵称与 SMTP 主机/端口/TLS/账号/收件地址、每渠道一个「测试投递」按钮，以及当日投递记录复盘
  - 新增后端 command `get_alert_channels` / `set_alert_channels` / `test_alert_channel`；配置读取失败只降级提示，不挡住凭据配置
  - SMTP 授权码按凭据对待：DPAPI 加密后与 Cookie 同机同用户绑定，界面只回显「是否已配」、留空表示保持原值、点「清除」才删除，失败原因写日志与落库前一律脱敏；MeoW 昵称只是收件路由名，按明文配置保存并原样回显
  - 邮件走 `lettre`（rustls + 系统根证书，阻塞发送放 `spawn_blocking`，超时 20 秒），MeoW 端点用 `url` 百分号编码昵称与标题
- 空缺日（应用当天没运行）在基准里整行剔除而不是记作 ¥0，避免把正常一天误判成突增、把快耗尽误判成还能撑；突增基准取中位数而非均值，大额那天不会把自己以后各天的门槛一起抬走
- **告警引擎对齐桌面端**（手机端 HarmonyOS）：`common/Alert.ets` / `common/Deliver.ets` / `model/Alerts.ets` / `common/AlertPanel.ets` 与桌面端同口径——三条规则（剩余额度阈值 / 耗尽天数 / 突增倍数）、按日去重账本（`alert_state` + `alert_delivery`）、配置界面在设置页「告警规则」区逐条开关与调参。投递渠道为系统通知 + MeoW 推送（无 SMTP），编排入口被 DashboardPage 前台刷新与 WorkScheduler 后台刷新共用。新增本地单元测试 19 条（`entry/src/test/Alert.test.ets`），涵盖参数夹取、基准构建、规则判定、消息文案、MeoW URL 编码、失败分类等。

### 变更

- **额度提示的去重语义改为「同规则同日一次」**（桌面端）：旧实现是进程内的单个布尔标志，余额回升到阈值以上即重置，因此同一天里来回震荡会多次通知，重启后也重新开始计。新实现按规则、按日持久化，超出当日额度后不再投递。当日额度的消耗时机：任一渠道成功、整轮全部永久失败、或该规则当日失败行数撞上上限（3 行）都算已投；只有可重试的失败（429、超时、DNS 失败）不消耗，下一轮照旧再试——失败行上限负责收口，否则限流或断网会每 10 分钟重投一整天

## [0.2.4] - 2026-09-21

本版无应用侧代码改动，改动全在发布链路上——v0.2.3 的 Release 构建是全绿的，但更新通道实际不可用（清单资产名 404、签名来自另一份构建、源不可匿名访问），三处都已修，这个版本用来证明修好的链路能由 CI 自己跑通，也给已装 0.2.3 的客户端一个真正能完成「下载 → 验签 → 空闲安装」的目标版本。

### 新增

- **发布 CI 两道更新通道门槛**：`release.yml` 末尾新增「Verify updater manifest matches the published assets」（拿线上 `browser_download_url` 与线上 `.sig` 内容反查清单的 url 与 signature 两项）与「Verify updater endpoint is anonymously reachable」（不带凭据探测 `tauri.conf.json` 里的端点原值，以及清单指向的更新包，任一处非 200/206 即失败）。此前 CI 只能证明"构建出来了"，证明不了"客户端拿得到"
- 更新清单生成前先把 MSI 产物名里的空格规范成点形式，使磁盘名、线上资产名、清单 url 三者恒等，不再依赖对平台侧改名规则的猜测

### 变更

- **更新源改为公开访问**：仓库由 private 改为 public。`tauri-plugin-updater` 的配置里没有凭据字段，运行时 `app.updater()` 发的是匿名请求，而 GitHub 对私有仓库的未认证 Release 下载返回 404，客户端只会报 `Could not fetch a valid release JSON from the remote`。仓库可见性由此成为更新契约的一部分（已写进 `CLAUDE.md` 与 `README.md`）：改回 private 等于关掉自动更新

## [0.2.3] - 2026-09-21

### 新增

- **桌面端官网 WebView 登录获取 Cookie**（获取方式对齐手机端）：配置页新增“使用官网登录获取”主按钮，点击后在应用内打开官网登录窗口，登录成功自动提取整串 Session Cookie（含 HTTP-only）并复用现有保存验证链路进入看板；关闭登录窗口视为取消，约 10 分钟未完成登录则超时提示
  - 新增后端 command `open_login_window` 与模块 `src-tauri/src/error.rs`、`src-tauri/src/login.rs`（基于 Tauri `WebviewWindow::cookies_for_url`，无新增依赖）
  - 新增事件：`login://success`（携带 Cookie 与服务端下发的到期时间）、`login://cancelled`、`login://timeout`
  - 手动粘贴保留为兜底路径，配置页文案相应降级
- **结构化错误契约**（桌面端）：所有 IPC command 的失败载荷由裸字符串改为 `{ code, message }`，`code` 为 `auth` / `network` / `data` / `input` / `storage` 五类；前端按 `code` 而非文案子串分支，网络故障不再被显示成“Cookie 失效”
- **认证失败一键重登**（两端）：凭据失效时统一落到配置页并直接指向登录按钮（桌面端聚焦“使用官网登录获取”，手机端提示“前往登录（推荐）”）；后台与启动定时刷新撞上失效时，桌面端广播 `auth://expired` 主动引导重登，不再让看板静默陈旧
- **凭据有效期展示**（两端，仅展示不拦截）：登录窗能读到官网下发的 `Expires` 时，配置页显示“凭据有效期至 …（官网下发，仅供展示）”，读不到则明示“官网未下发过期时间，失效由服务端判定”；手机端经 `WebCookieManager.fetchAllCookies`（API 23）读取到期属性
- 手机端登录页补齐 10 分钟等待看门狗（对齐桌面版），超时自动返回配置页并给出下一步提示；配置页补齐 `onPageShow` 重读凭据状态，从登录页手动返回后按钮状态即时正确
- **Test CI**：新增 `.github/workflows/test.yml`，push 到 master / PR / 手动触发时在 `windows-latest` 跑 fmt、`clippy -D warnings`、`cargo test`、前端语法检查与逻辑回归；`paths-ignore` 跳过纯文档与纯鸿蒙改动，同分支旧任务自动取消
- 新增共享检查步骤 `.github/actions/verify/action.yml`，Test CI 与 Release CI 调用同一份命令列表，避免“CI 拒绝什么”与“发布前检查什么”漂移
- **设置页「更新」区**（桌面端）：显示当前版本、「检查更新」按钮与状态行；更新下载完成后额外给出「现在重启并安装」，不想等空闲判定的用户可以立刻装
- **更新周期检查**：托盘驻留的应用可能几周不重启，原来只在启动 15 秒后检查一次；现在首查之后每 24 小时再查一次

### 变更

- **自动更新流程改为「立即下载、空闲安装」**（桌面端）：发现新版本后备胎式下载并验签，暂存在内存里等时机——主窗口隐藏/最小化，或窗口可见但 90 秒内没有用户活动上报，且后台刷新不在飞行中；安装成功后由 msiexec 拉起新版本，用户正在使用时不会被打断。之所以拆成两段：updater 的 `install()` 在 Windows 上拉起 msiexec 后立即 `exit(0)`，边用边装等于直接杀掉前台会话
- **Release CI 加固**：发布前先跑同一份检查；标签号与 `tauri.conf.json` 的 `version` 不一致时直接失败；`checkout` 改 `fetch-depth: 0`（原浅克隆下“上一标签以来的提交列表”回退取不到历史，只会输出空内容）；`CHANGELOG.md` 缺小节由静默回退改为显式告警；`tauri-cli` 固定版本并缓存 `cargo-tauri.exe`；手动运行改为上传 MSI artifact
- **标签构建缺签名私钥由静默跳过改为失败**：`TAURI_SIGNING_PRIVATE_KEY` 缺失时过去照样发版，只是产物没有 `.sig`、更新通道静默断掉；现在标签构建直接报错退出，手动构建仍保留告警放行。新增 `latest.json` 生成步骤（`cargo tauri build` 从不产出它），并校验 `.sig` 与配置公钥是同一对密钥，不一致即失败
- `crypto.rs::hex_decode` 由“先判偶数长度再 `chunks_exact(2)`”改为 `as_chunks::<2>()` + 余片判空，长度不变量与切分收敛到同一处表达，`clippy -D warnings` 基线随之转绿（CI 因此可以把它当真门槛）
- Cookie 有效期只由官网下发、只用于展示：手动粘贴路径保存时会清掉上一次登录留下的有效期，避免展示与当前凭据不匹配的时间
- 手机端跨页认证提示统一收进 `AppStorage` 的 `authNotice` 单通道（登录超时、看板失效、凭据无法解密共用），由配置页一次性消费

### 修复

- 修复自动更新源匿名不可达导致检查更新始终失败（`Could not fetch a valid release JSON from the remote`）：`tauri-plugin-updater` 的配置里没有凭据字段，运行时发的是匿名请求，而仓库是 private、GitHub 对未认证的 Release 下载请求返回 404——清单与签名都修好之后，坏的是"取不到清单"这一步。仓库已改为 public（**可见性属于更新契约**：改回 private 等于关掉自动更新），端点/清单/签名三者无需改动即通；发布 CI 末尾再加一步「Verify updater endpoint is anonymously reachable」，不带凭据地探测配置里的端点与清单指向的更新包，任一处非 200/206 就判失败，不再等用户点「检查更新」才发现
- 修复 v0.2.3 清单签名与线上安装包不匹配：第一次修上面的 404 时用本地重建的清单整份覆盖了线上清单，而 CI 构建的 MSI 与本地构建字节不同（6,877,184 / 6,860,800），签名自然也不同——url 通了，客户端下载完却会验签失败。现已改用线上那份 `.sig` 重建清单，并把发布末尾的反查从「只看 url 有没有资产」扩成 url + 签名两项（拿 `browser_download_url` 与线上 `.sig` 内容比对清单），手工覆盖、本地/线上任一份漂移都会当场失败
- 修复 v0.2.3 首发清单指向不存在的资产：bundler 按 `productName` 原样命名产物（`"AMAX Dashboard_…"` 带空格），而 GitHub 创建 Release 资产时把空格换成点，清单却按磁盘名转义成 `%20` 的下载地址，客户端取更新直接 404（Release 构建本身是绿的，坏在产物内容上）。现在生成清单前先把产物名规范成点形式，使磁盘名、线上资产名、清单 url 三者恒等
- 修复 0.2.2 的自动更新从未生效（三处同时缺失，任一处都足以让更新通道不可用）：`tauri.conf.json` 没有 `bundle.createUpdaterArtifacts`，打包根本不产 `.sig`；Release 工作流从未生成 `latest.json`，客户端请求的 `releases/latest/download/latest.json` 一直 404；配置的 `pubkey` 是 32 字节裸 Ed25519 公钥而非 minisign `.pub` 文本块的 base64，`tauri-cli` 无法解析、签名校验也不可能通过（v0.2.2 的 Release 资产确实只有两个 MSI，没有任何 `.sig`/清单）。本次三处一并修掉，并新签了一对更新密钥：配置里的 `pubkey` 取自新生成密钥对的 `.pub` 文件内容，私钥留在本机 `.tauri/`（gitignored）
  - **依赖动作**：把 `.tauri/amax.key` 的内容配到 GitHub 仓库 secret `TAURI_SIGNING_PRIVATE_KEY`，否则标签构建按新加的门槛直接失败（不再有可用产物，宁可不发）
- 修复检查更新全程静默：无论“已是最新”“下载失败”还是“无新增版本”，原实现只写日志，用户点托盘「检查更新」后没有任何反馈。现在检查结论经 `update://status` 事件驱动设置页状态行，并以系统通知兜底（应用藏在托盘时看得到）
- 修复统计页 Cookie 失效被静默降级：`/v1/logs/token-usage/by-model` 返回 401/403 时原实现被包成“用量查询失败: …”，不带认证语义，导致统计页只在本地估算上标注一句而不引导重登；现按状态码统一分级为认证错误
- 修复 429 与 5xx 被当成认证错误：原桌面端把所有非 2xx 都冠以“认证失败”，服务端限流或故障会把用户无端踢回配置页；现 `429`/`5xx` 归为可重试的网络错误

## [0.2.2] - 2026-08-14

### 新增

- **自动更新**：启动 15 秒后自动检查 + 托盘「检查更新」菜单，从 GitHub Releases 拉取更新清单，发现新版本即下载安装并自动重启（debug 构建跳过）；发布产物含签名文件（.sig）与更新清单（latest.json）
- **单实例保护**：二次启动唤醒已有实例窗口，不再重复创建托盘与后台定时器
- **日志落盘**：统一走 tauri-plugin-log（stdout + 应用日志目录 amax.log，5MB 轮转），替换原有 eprintln
- **看板加载提速**：缓存 user_id 后账户信息与当日用量并行拉取，省一个网络往返；Cookie 更换自动失效回退
- 启动时显式申请系统通知权限（Windows 下恒为已授权，防平台差异）

### 变更

- 后台刷新失败后 60 秒起快速重试（封顶 5 分钟，成功复位为 10 分钟间隔）
- 快照表新增 `day` 本地日期列并建索引，统计页按日查询改为索引范围扫描（旧库幂等迁移回填；不再使用 `date(...,'localtime')` 表达式——SQLite 视为非确定性函数禁止入索引）
- Chart.js / SheetJS 改为进入统计页 / 首次 XLSX 导出时按需注入，启动不再同步解析约 1.1MB 第三方脚本
- tokio 特性裁剪（`full` → `sync/time/macros`）、chrono 移除未使用的 serde 特性
- CI 缓存 tauri-cli 安装（约省 5–10 分钟），发布流程支持 updater 签名（secret 名称 `TAURI_SIGNING_PRIVATE_KEY`）
- 前端自定义区间补齐 1096 天跨度校验，与后端口径一致

### 修复

- 统计页快速切换区间时，过期响应覆盖新区间数据（加载序号丢弃过期结果，与 Harmony 版行为对齐）
- 看板当日请求数由占位文案改为真实值（by-model 各模型 request_count 求和）
- 启动重复刷新：窗口可见启动时前端已刷新，后端 3 秒兜底任务检测到近期成功刷新即跳过
- 修复日志汇总时间戳换算失败时仍发起无效查询的问题

## [0.2.1] - 2026-08-02

### 新增

- **统计分析页**（看板顶栏图表按钮进入）：
  - 消耗趋势：每日费用 / Token 曲线（官网 API 权威数据，逐日补零），可叠加本地快照对比数据集（默认隐藏，图例开关）
  - 请求数趋势：每日新增请求数（本地快照累计值差分，缺档日留空）
  - 模型分布：环图 + 列表，展示各模型费用 / Token 占比与区间请求数；计费 quota 全为 0 时占比自动切换 Token 口径并标注
  - 区间汇总：累计费用、日均费用、单日峰值（连带日期）、有使用天数、区间总请求数
  - 余额趋势：剩余额度历史曲线（本地快照）
- **区间选择器**：预设 7 / 14 / 30 天快捷按钮 + 自定义起止日期（跨度上限 1096 天）
- **数据导出**：当前区间数据导出为 CSV（UTF-8 BOM，Excel 兼容）/ JSON（结构化）/ XLSX（三工作表）
- 官方接口失败时趋势与汇总自动降级为本地估算并标注，模型分布独立显示错误提示
- Token 显示统一为百万单位（M）
- 新增后端 command：`get_local_stats`（本地快照每日查询 + 差分）、`fetch_usage_stats`（官网 by-model 区间聚合）

### 变更

- Session Cookie 不再设本地过期时间（原为保存后固定 15 天过期），实际失效改由服务端判定（API 返回认证错误时回退配置页）
- 刷新快照永久保留（原为清理 90 天前记录）；快照表新增 `request_count` 累计字段（旧库自动幂等迁移）
- 引入 Chart.js 4.4.7（MIT）与 SheetJS 0.20.3（Apache-2.0），以 UMD 单文件存放于 `dist/vendor/`，无构建步骤、CSP 不变

### 修复

- 修复快照按日查询的日期归属缺陷：SQLite `date()` 对带时区偏移的时间串先归一 UTC 再截取，导致 UTC+8 下凌晨 0–8 点的快照被计入前一天、本地估算系统性偏少；现统一使用 `date(saved_at, 'localtime')`，历史数据归属一并修正
