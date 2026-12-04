<p align="center">
  <img src="docs/assets/whale-girl-ios-app-promo-16x9.png" alt="DeepSeek Harness Mobile 与移动网关" width="100%">
</p>

# 鲸尾网关助手

`dsh-plugin-weapp-gateway` · DeepSeek Harness 移动客户端连接插件

### v0.13.17 · P2P 传输开关独立持久化 + Cloudflare 限流退避

- **P2P 开关与「连接方式」彻底解耦**：以前 `/mgw/connection` 会按线路强行改写 WebRTC——选 p2p/auto 时打开，选局域网/Tailscale/EasyTier/Cloudflare 时强制 `enabled=false` + `ws-only`。结果是**切换过一次线路后「优先 P2P」就永久变灰**，面板还把它显示成「组件未就绪」，实际是自己把开关关了。现在连接方式只管地址，WebRTC 只由 `POST /mgw/webrtc` 修改并独立持久化。
- **面板加持久化开关**：P2P 卡片新增「P2P 传输（WebRTC）」开关，切换连接方式不会把它关掉；选项文案区分「P2P 开关已关闭 / 正在加载组件 / 组件不可用」，只有组件真的不可用时才禁用。WebRTC 默认开启。
- **组件能力与开关分离**：`runtime` 只表达 werift 加载情况（loading/available/unavailable），不再因为开关关闭就报 `disabled`，面板才能区分「关掉」和「坏了」。
- **Cloudflare 遇到 429 不再空转**：重试从固定 10 秒改为指数退避（5s→10s→20s→40s→80s，封顶 2 分钟，≤20% 抖动）；429 单独识别、固定等 5 分钟并给出中文原因（quick 模式无可用性保证，建议改用命名 Tunnel）。同时修掉一个识别缺陷：429 那行日志不含 `ERR`，靠 `diagnostics` 的 ERR 启发式永远抓不到。
- 面板显示「Cloudflare 限流中，稍后自动重试」与「将于 HH:MM:SS 自动重试（第 N 次）」。


### v0.13.4 · EasyTier 对端计数与面板密钥显示修复

- **对端数不再多算自己**：`easytier-cli peer` 表格第一行是 `cost=Local` 的本机自己，之前不过滤，网关面板显示的对端数永远比手机端多 1，看起来像两端状态不一致；现跳过 `cost=local` 行。
- **面板「显示」密钥不再是空框**：`/mgw/status` 里的 `easytier` 快照从未带 `secret`（只有单独的 `/mgw/easytier` 接口带），而面板读的是 `/mgw/status`，所以密码框点「显示」一直是空的。现在 `easytierStatus(includeSecret)` 按请求来源决定：**仅本机回环请求**才下发密钥，跨机器打开时留空，避免密钥随状态接口外泄。


### v0.13.0 · 同步上游 0.12.5（DS-Bot 事件流续订 + 生成图片同步）

- **同步上游 v0.12.5**（`7f1a983`）：此前的 0.12.4 是手工导入文件树，本次用本地 graft 把导入提交接回上游历史（base = `f018bd5`）做真实三方合并，之后可以继续正常 `git merge upstream/main`。
- **DS-Bot 事件流续订**：解析 SSE `id:` 与 `: rotate`，DS-Bot 轮换 HTTP feed 时带 `last-event-id` 自动续订并去重 `hello.resumed`，手机端订阅不再中断。
- **生成图片同步**：失败回合输出脱敏错误详情，群组/协作者会话补齐 `error` 历史项，图片列表与失败回合不再错位。
- **GenUI 交互回复**：README 增加在 DSH Web profile 中安装 GenUI 的说明。
- 全部鲸尾定制（DeepSeek 导入 / EasyTier / 设备命名 / 小程序隔离 / Tailscale 节点 / 投影瘦身 / 面板多语言）保留，`npm test` 全量通过。

### v0.9.5 · EasyTier 内嵌节点与第二条私有网络线路

- **网关内嵌 EasyTier 节点**（`lib/easytier-node.mjs`）：以 `easytier-core --no-tun` 运行，不建 TUN、不需要管理员/root；网络名与密钥写进 `0600` TOML（不出现在进程命令行），状态由 `easytier-cli node/peer` 表格推断，进程存活不等于可连接。
- **免端口映射**：无 TUN 节点仍会把发往自身虚拟 IP 的 TCP 转发到本机 `127.0.0.1` 同端口（实测 3081/3399 成立），配对地址即 `ws://<虚拟IP>:<监听端口>/ws/mobile`。
- **二进制自取**（`lib/easytier-bin.mjs`）：固定 v2.7.1（与手机端 Rust 引擎同版本；GitHub 上该标签为 pre-release），按平台映射资产、用 release 摘要做 sha256 校验、自带最小 zip 读取器（无新依赖），缓存到 `~/.dsh/easytier/bin/`；`easytierCorePath` 可指向自装二进制，`easytierDownloadBase` 可换镜像。
- **面板直接配置**：EasyTier 卡片新增「网络名称 / 虚拟 IPv4 / 网络密钥 / 对端节点」四个输入 +「自动填写」+「保存并启动」，`POST /mgw/easytier` 写入 `~/.dsh/easytier/easytier-overrides.json`（0600）并按新配置热重启，不必先去插件设置填网络名。密钥输入打码 + 显示/隐藏，状态接口只暴露 `secretSet`。
- **配对即填好**：`route=easytier` 载荷新增 `easytier: { network, secret, gatewayIpv4, listenPort, peers }`；网关无密钥时先补随机密钥再发码，手机扫码自动填好，节点名按客户端区分（`dsh-easytier-win` / `dsh-easytier-<机型>`）。
- **新增设置**：`easytierMode`（auto/embedded/off）、`easytierNetworkName` / `Secret` / `Ipv4` / `Peers` / `ListenPort` / `RpcPort` / `Hostname` / `CorePath` / `DownloadBase`；`/mgw/status` 增加 `easytier` 与 `easytierUrl`。
- **内核升级 v2.7.1**：更新全平台 sha256、补 ppc64le 资产映射、日志过滤兼容 `easytier_core::` 新前缀；`--check-config` / `--no-tun` 入站转发 / cli 表格与 2.6.4 兼容，两端 2.7.1 经 port-forward 可完成配对。
- **设计取舍**：默认 `auto` 但没填网络名时不启动、不下载；虚拟 IPv4 必填（DHCP 单节点拿不到地址）；局域网监听必须含回环（EasyTier 转发到 `127.0.0.1`），状态用 `loopbackReady` 表达；`easytier` 不进入自动选路候选。
- 文档新增 [`docs/easytier-node.md`](docs/easytier-node.md)；测试 +37 项（binary / node / route / UI）。

### v0.9.4 · 可信设备命名与机型识别 + 面板布局修复

- **可信设备不再一律「未命名设备」**：App 未上报名称时，按「连接器上报机型 > 客户端类型 > User-Agent > 连接器 platform」回退出「鸿蒙设备 / iPhone / Android 手机 / 微信小程序」等可读名称；只替换从未命名过的设备，不覆盖用户或 App 已设置的名字。
- **面板支持重命名**：可信设备行新增「重命名」按钮（`POST /mgw/devices/<id>/rename`，名称最长 80 字符）；重命名 / 设为小程序 / 吊销三个按钮收进同一行，最后一行不再重复画底边。
- **连接器上报真实机型**：`device-tools-register` 新增可选 `model`（≤80 字符），仍叫「未命名设备」时自动以其命名；`/mgw/devices` 返回 `platform`、`model`、`connectorStatus`、`modules`，面板优先显示具体机型（如 HUAWEI Mate 90 Pro Max），缺失时回退平台名。
- 中继连接器 stderr 转发到网关日志，便于排查设备名上报失败。

### v0.9.3 · 鸿蒙安装引导 + 侧边栏与配对体验修复 + Tailscale 单实例

- **安装应用新增鸿蒙（HarmonyOS）**：入口排在 Android/iOS 之前且默认选中；走华为应用市场**邀请测试**（尝鲜应用）链接，附四步图文引导与邀请测试页截图；鸿蒙页的版本号单独维护（当前 `1.3.0`），不跟随 GitHub Release。新增英文/日文文案。
- **修复网络检测整块重复显示**：`ServerNetworkDiagnostics` 同时被分组容器和一处残留的条件渲染挂载，切到「网络检测」会出现两份；现只保留分组容器。
- **侧边栏底部入口**：文案统一回「鲸尾网关助手」（此前被上游合并带回 `whaleness移动设备`，与插槽 label、面板标题不一致）；宽模式补齐 `mgw-footer-button` 类名，`panelCss` 里的 `flex-wrap` 规则才真正生效，入口独占一行，不再和其它按钮挤在一起、文字折成两行。
- **恢复「扫码成功后自动关闭二维码弹窗」**：面板记录所展示的 pairing id，轮询 `/mgw/status` 的 `pendingPairings` 发现该 id 消失（= 已被扫码消费）即带 180ms 动画收起弹窗。该逻辑在合并上游 v0.12.4 时丢失，只剩记录 id 的一半。中继（relay）模式仍不适用——小程序走自带长期 token，网关看不到扫码信号。
- **修复 Tailscale「Duplicate node key」**：Windows 版 helper 单实例锁用 `os.Process.Signal(nil)` 探测存活，而 Windows 上该调用对非 Kill 信号恒返回 `EWINDOWS`，于是「进程还活着」被误判成「已退出」→ 删锁重开，同一 state-dir 会并存多个 helper 共用一份 `tailscaled.state`（同一个 node key）连 control plane。现改用命名互斥体 `CreateMutexW`（内核持有，进程崩溃/被强杀自动释放）。
- **helper 生命周期**：spawn 前若发现同 state-dir 已有存活 helper 则**直接接管**（DSH 重启不再累积孤儿进程），只有显式重启节点才结束旧实例；`start()` 增加并发互斥；helper 因锁被拒（exit 3）时不再判失败、也不再触发重拉风暴。

### v0.9.0 · 同步上游 v0.12.4：传输协商、连接向导与全部界面

- **传输层升级**：接入上游 WebRTC/P2P 传输协商（`transport-v1`）、WebSocket/WebRTC 双通道、ICE/STUN 配置与故障回退；网关可优先 P2P，失败自动回退 WebSocket。新增 `werift` 依赖。
- **界面补齐**：连接方式向导（按网络/设备/Tailscale 三个问题推荐方案）、传输偏好与 STUN 高级设置、界面语言（跟随 DSH / 简体中文 / English / 日本語）、Tailscale 地址检测与自动保存、App 安装引导、设备权限页、设备在线优先排序与批量删除、手机连接器上下文开关、DS-Bot 群与置顶等上游全部界面。
- **兼容性**：适配 DSH 0.2.2-rc.5（RC.5 拒绝/用量/搜索），移动协议 3、Session 格式 4 不变；新增 `device-tools-v1`、`bot-v1`、`agent-team-mode-v1` 等能力判定。
- **保留鲸尾定制**：鲸尾小程序配对与公网中继、内嵌 Tailscale 节点（启动隧道/Auth Key/节点名）、插件在线更新、侧边栏入口总开关与配对模块开关、ClawBot、成本计量、上下文看板、DeepSeek 账号、会话恢复等。
- 说明：本仓库自有中文界面卡片在非中文界面下按中文专属功能处理（隐藏），并新增 `test:webrtc`、`test:webrtc:real` 脚本。

### v0.8.72 · 插件设置字段级文案 + web 提供方列表转发

- 新增 `schemaFieldLabels()` / `pickLocaleText()`：从 schemastery 的 refs 树读取 `meta.description`（支持字符串或多语言对象），`role=secret` 的字段跳过；`plugin-settings` 的单命名空间视图与全量视图都带上 `labels`，手机端可优先用主机文案渲染字段标签，不再只显示原始 key。
- 新增 `web` 能力 `listProviders` 转发（对齐 DSH 桌面端 `ctx.remote.web.listProviders`）：手机设置页据此动态列出已注册的搜索/获取提供方，不再硬编码 id。
- 改动集中在 `lib/plugin-management.mjs`、`lib/dsh-host-adapter.mjs`、`lib/index.mjs`；全量测试通过。
### v0.8.71 · 会话置顶协议对齐上游（session-pin-v1）

- 对齐上游 `dsh-plugin-mobile-gateway` 的会话置顶协议：新增 `session-pin` 请求（`sessionId`、`pinned`、`requestId?`），走 Host 与 WebUI 共用的 `workspace.pinSession` / `workspace.unpinSession`，成功回 `session-pin-set`（不带集合）。
- 新帧 `session-pins`（`pinnedSessionIds`）：网关缓存 workspace baseline 的完整置顶集合，新设备连接先收当前集合，之后任意客户端（含 WebUI）的置顶变化再推完整集合，最近置顶的排在前面；客户端应整体替换本地集合。
- hello 能力新增 `session-pin-v1`；`pinned` 非布尔值返回 `bad-request`，不存在的会话透传 Host 的 `session/not-found`。
- `PROTOCOL.md` 补充请求行、`Session 置顶` 小节与帧说明；`test/gateway.test.mjs` 增加基线/回执/广播/错误路径用例（置顶 1 项交互断言），全量分发测试 159 项通过。

### v0.8.70 · DS-Bot 桥接入（bot-v1）

- 移植上游 Bot 桥（`lib/bot-bridge.mjs` / `lib/bot-images.mjs` / `lib/bot-avatars.mjs`，含 vendored DS-Bot 角色定义）：经 `connection.createSharedFetchHandler('/api')` 固定桥接宿主 `/api/bot` 与 `/api/bot/feed`，不新增监听端口、不代理任意 URL。
- 宿主适配器新增 `bot` 通道：`bot-call`（读/写端点白名单、30s 超时、4 MiB 帧上限）、`bot-subscribe` / `bot-unsubscribe`（每条设备连接一个订阅，断线释放上游 reader）、Bot 图片分块（384 KiB/块、单图 ≤16 MiB、SHA-256 rev）；`send-attachments` 复用官方会话提交入口与上传回执。
- hello 能力新增 `bot-v1`（仅当宿主提供 `/api` 共享路由；旧宿主不声明、调用返回 `bot-unavailable`），Bot 请求要求已配对设备，未鉴权返回 `authentication-required`。
- 测试：Bot 桥契约 26 项、适配器接线 4 项，gateway 分发补充 bot 能力与鉴权断言；全量测试通过。

### v0.8.69 · 面板标签嵌套修复与真实运行时版本

- 修复「连接与配对」「网络检测」标签页整块空白：v0.8.68 的「插件在线更新」区块少闭合一层，导致这两组面板被错误嵌套进「通用设置」，切换标签后父容器隐藏、内容随之不可见；现恢复四个分组平级，配对模块与网络诊断正常显示。
- 版本上报更准确：桌面端优先从启动包解析 DSH 版本，解析不到时回退读取 `runtime.json` 的 `desktopVersion`；`hello.dshVersion`、host-info 与客户端版本门控上报真实运行的 DSH 版本（如 0.2.2-rc.5），不再总是适配基线。

### v0.8.68 · 侧边栏入口总开关 + 插件区入口 + 内嵌页面

- 通用设置新增「左侧栏显示入口」总开关；底部与插件区入口统一显示为「鲸尾网关助手」：关闭时侧边栏底部与上方插件区两个入口全部隐藏；子开关状态保留，重新开启后按原样恢复。点击总开关行可折叠/展开子设置（chevron 旋转，纯 UI 记忆，默认折叠）。
- 通用设置新增「配对模块显示」折叠卡片（默认折叠）：控制「连接与配对」里 **App 配对模块**（DSH App（推荐））与**小程序配对模块**（小程序连接（备用））的显隐（持久化字段 appModule / miniModule，均默认显示）。卡片行只作折叠头，不带总开关；隐藏 App 模块时其 Cloudflare 配置块一并隐藏。
- 总开关下挂两个子开关（树形缩进分组，role="group"）：
  - **左侧栏上方插件区**：新增。开启后 DSH 侧边栏上方插件区显示「鲸尾网关助手」图标（持久化字段 pluginsEntry，默认开）。
  - **侧边栏底部入口**：即原有按钮（持久化字段 sidebarEntry，默认开）。底部图标缩小到 18px。
- **侧边栏入口内嵌显示**：点击底部按钮或上方插件区图标，管理界面直接内嵌在右侧中央面板（main 槽按同 key 路由），不再弹模态对话框；面板内二维码仍为弹窗。设置页入口保持原弹窗行为不变。
- 实现说明：插件区面板列表由已注册的 sidebar.panellist 条目驱动，只渲染 null 会留下幽灵图标，因此客户端按「总开关 ∧ 子开关」动态注册/注销条目与 main 面板内容；侧边栏重新声明时自动重装当前状态。DevicePanel 增加 page 变体（无遮罩、无关闭按钮、填满面板），dialog 变体保持原样。
- 服务端 /mgw/ui：entryMaster / sidebarEntry / pluginsEntry 三个布尔偏好独立提交、互不覆盖，非法值 400。
- 测试：ui-state 覆盖三开关持久化、互不覆盖与旧文件兼容；auth 覆盖 /mgw/ui 独立读写与非法值；渲染测试种子对齐当前 hook 顺序并按现 UI 重写断言（144 项全过）；background-service 权限断言加 win32 守卫、runtime-version 符号链接用例在 Windows 跳过。全量测试通过。
### v0.8.67 · ClawBot 提交即时回执

- 微信 ClawBot 命令通过准入检查、提交到会话后，先回一条「已收到，正在执行；完成后把结果发给你」，避免长任务期间用户误以为微信没有反应；最终结果仍在整轮结束后发送。
- 回执复用既有 receipt 机制并受上限约束，发送失败不影响主流程。

### v0.8.66 · 内嵌节点代理、HTTPS 与单实例稳定性

- **内嵌节点支持 HTTP 代理**：`tailscaleProxy` 可显式指定本机代理，设为 `off` 可彻底关闭探测；未配置时自动探测本机 24 个常见 HTTP CONNECT / SOCKS5 端口，适配 fake-ip 代理环境（如 Clash）。配置说明见 [docs/tailscale-node.md](docs/tailscale-node.md)。
- **443/wss 与 TLS 重试**：新增 `tailscaleHttps` 开关（默认开），关闭后只提供 tailnet 内的 ws 地址；TLS(443) 监听失败会重试，并在状态中暴露 `httpsError`，避免证书签发滞后时静默不可用。
- **单实例与自动重拉**：helper 改用 flock 单实例锁（进程被 SIGKILL 自动释放），并复核 pid 存活、异常退出自动重拉，修复同 key 双进程触发 Duplicate node key 的问题；内嵌节点使用独立状态目录，配对载荷纳入配置入口。
- **依赖升级**：内嵌 tsnet 升级到 tailscale.com v1.104.7。
- 新增「首次使用（安装 → 授权 → 扫码）」章节与内嵌节点安装/授权指引。

### v0.8.65 · 版本号与远端 tag 对齐

- 远端已有 v0.8.62/63/64 三个 tag（Tailscale 迭代），但 `package.json` 仍停在 0.8.61；本版把版本号推进到 0.8.65 并补发 npm，避免 tag 与包版本错位。内容与 v0.8.62 发布说明一致（Tailscale 内嵌节点 + 面板重排 + lan 测试修正）。

### v0.8.62 · Tailscale 内嵌节点（tsnet）与面板重排

- **系统 Tailscale 优先 + 自研轻量节点兜底**：`tailscaleMode` 支持 `auto`（默认）/ `system` / `embedded` / `off`。检测到本机 Tailscale 地址就用系统节点、不启动任何进程；否则在配置了 Auth Key 或显式 `embedded` 时启动 `helper/tsnet-node`（Go + tsnet 1.104.5）轻量节点——不占系统 VPN/TUN、不需要管理员权限，支持自填 Auth Key 或登录链接授权，控制平面可指向自建 Headscale。
- 面板「Tailscale」区域重排：直接显示「等待授权 / 去授权」并支持在面板填写 Auth Key 连接；「启动隧道」强制走内嵌节点并暴露登录链接；节点名默认带平台（win/mac/linux）、AuthKey 输入框自动补 `-ak` 且可自定义；三个操作按钮同一行、输入框与按钮统一 34px 高度右对齐；状态不再在「等待授权 / 已授权」之间闪烁（只有节点 Running 才暴露 `serveUrl`）。
- `GET /mgw/status` 的 `tailscale` 新增 `node`（节点快照）与 `nodeSource`（system/embedded/none），`serveUrl` 仅在节点 Running 时返回；新增 `GET /mgw/tailscale/login`（302 到登录链接）。
- 修复 `test/lan.test.mjs` 对 `tailscale` 字段形状的过期断言（补齐 `node`/`nodeSource`），全量测试恢复全绿（20 个 node:test 文件 + 15 个测试链）。
- 新增文档 `docs/tailscale-node.md` 与 `helper/tsnet-node/`（Go 源码 + 构建脚本，产物目录已忽略）。
### v0.8.61 · Quick Tunnel 自愈与 Tailscale Serve 进自动候选

- **Cloudflare Quick Tunnel 定时自愈**：隧道在线后每 60 秒探测一次公网入口；`trycloudflare.com` 地址失效或不可达时自动重启 cloudflared，重新取得可用地址，避免手机拿着过期 URL 一直连不上。隧道进程退出时会清除定时器，重启后不会残留持有旧进程句柄的检查（否则新隧道不可达时无法触发重启）。
- **auto 配对路线纳入 Tailscale Serve**：`tailscale serve` 已就绪时，其 `wss://<node>.<tailnet>.ts.net/ws/mobile` 会作为公网候选一并写进配对载荷（与 Cloudflare 并存），客户端按自身优先级选路；两条公网通道可同时开启，互不影响。
- 全量测试通过（20 个 node:test 文件 + 15 个测试链）。
### v0.8.60 · 同步上游 0.12.2（Linux 后台服务 + 健康摘要 v2）

- **Linux 持久化后台运行**：通用设置新增开关（仅 Linux 且通过 `dsh web` 启动时显示）。开启后由 systemd 用户服务托管整个 DSH Web：SSH 断开继续运行、开机自启、异常退出自动重启（60 秒内最多 5 次）；写入 `0600` 启动快照与服务单元，服务名 `dsh-weapp-gateway-<id>.service`。关闭只取消自启，当前进程继续运行。后台托管时工具菜单的重启/停止改由 systemd 执行。
- 管理接口：`GET /mgw/status` 增加 `backgroundService`；新增 `POST /mgw/background-service`（仅本机，交接时返回 202 并在短暂重连后由服务接管）；不支持环境返回 409 并说明原因（含 `sudo loginctl enable-linger <uid>` 提示）。
- **健康摘要 v2**：`health.daily-summary` / `phone_health_daily_summary` 支持 `schemaVersion: 2` 的 13 项固定指标（步数、睡眠、步行跑步距离、楼层、活动/静息能量、运动时间、心率、静息心率、心率变异性 SDNN、血氧、呼吸频率、体重），逐项校验单位、聚合方式、数值范围、时间窗口与旧字段一致性；继续兼容旧版手机仅返回步数与睡眠。
- **旧会话空预设修复**：`agentPreset: null`（未记录预设的历史会话）不再被判为状态不可用——查询成功、允许续聊、已开始会话仍拒绝切换；缺失字段与损坏值仍拒绝。
- 新增 `test/background-service.test.mjs`，并补充 lan（状态形状 + 路由鉴权）、gateway（双通道空预设）、device-tools（健康 v2 正反例）、session-preset（空预设语义）测试；文档新增 `docs/linux-background-service.md`、`docs/health-summary.md`。全量测试通过。
### v0.8.59 · 修复 Tailscale 状态形状测试（套件回归）

- v0.8.57 内嵌 `tailscale serve` 后，`GET /mgw/status` 的 `tailscale` 字段新增 `serveUrl` 与 `serve` 快照，但 `test/lan.test.mjs` 仍按旧的 `{addresses, urls}` 形状断言，导致全量测试变红（产品行为正确，测试过期）。
- 测试改为校验新形状，并补断言 `serveUrl` 为字符串、`serve` 为对象；`npm test` 恢复全绿（19 个 node:test 文件 + 15 个测试链）。

### v0.8.52 · 兼容 App 下拉与方案摘要之间留出间距

- 「兼容 App（备用）」的连接方式下拉与下方「配对入口」摘要卡片之间增加间距（16px），下拉不再紧贴提示卡片。
- 摘要卡片的内边距、下方「配对入口地址」输入框与其余配对布局保持不变。
- 全量测试通过。
### v0.8.56 · 修复「点击插件弹窗空白」

- 修复 v0.8.54 整合时丢失的两个 fork 派生值：`visibleDevices` 与 `showAllDevices` 状态。有已配对设备时，设备列表渲染直接抛 `ReferenceError: visibleDevices is not defined`，整块弹窗白屏（设备为 0 时走另一分支才没暴露）。
- 已用真实 `/mgw/status` + 23 台已配对设备的真实数据跑通完整面板渲染（97 节点），并核对全部 onClick/onChange 处理器与组件辅助函数均已定义。
- 全量测试通过。
### v0.8.55 · 修复设置页无法加载（locale 注入缺失）

- 修复 v0.8.54 引入的客户端加载失败：上游的语言同步 effect 引用了 `ctx.locale`，但 fork 未在 `inject` 里声明该服务，DSH 直接抛出 `cannot get property "locale" without inject`，整个客户端模块加载失败，设置页空白。
- fork 未引入上游的界面语言/多语言系统，遂整块移除语言同步 effect 与「界面语言」选择卡片（该卡片还引用了不存在的 `language`/`setUiLanguage`/`tr`），面板保持中文默认。
- `inject` 恢复为 `['slots']`；设置页四个分组与配对模块渲染恢复正常。
### v0.8.54 · 同步上游 0.12.1 新功能

- **生图工具图片转发**（tool-result-images-v1）：`tool/result`、`tool/ptc-dispatch`、`tool/code-dispatch` 与会话历史快照携带生成图片附件元数据（PNG/JPEG/WebP/GIF，按附件 ID 去重），App 可直接展示生图结果；手机经控制连接 `attachment` 请求图片。
- **DSH 0.2.2-rc.1/rc.3 协议支持**：宿主运行时版本探测、`session/control` 投影变更展平、`message-text` 文本段（textParts）、团队投影规范化（RC.3 无 members）、统一子代理控制接口（interruptByUser）。
- **排程管理 v2**（schedule-management-v2）：schedule-create/edit/run/view/delete-inactive 完整模块，带严格参数校验、乐观并发（expectedUpdatedAt）与旧客户端兼容桥。
- **手机连接器**（device-tools-v1）：日历/提醒/位置/照片/音乐/健康/闹钟七类原生能力。网关侧含设备权限持久化（devices 存储 v5）、`/mgw/devices/<id>/permissions` 路由、批量吊销 `POST /mgw/devices/revoke`、请求来源绑定（防伪造/串线）；Agent 侧经 `dsh-plugin-weapp-gateway/phone-tools` 插件行注入 phone_* 工具（需 App 实现「连接器」页）。
- **Linux cloudflared 支持**：自动下载校验 Linux amd64/arm64 资产；原「Linux 不自动下载」的 fork 测试已被上游行为取代并移除。
- **文件改动查询**（workspace-changes）：上游模块走宿主 `/api/changes.*` 只读路由；旧宿主退回原 bridge。
- **管理页可靠性**：设备列表/状态读取去重与 5 秒超时、批量删除（勾选/全选）、设备权限页。
- 可信设备行新增 `permissions` 字段；`agent-team-set-enabled` 开关；hello 能力新增 message-quotes-v1 / tool-result-images-v1 / agent-team-mode-v1 / schedule-management-v2 / plugin-updates-v1 / device-tools-v1。
- 官方集成测试（test/*-official.test.mjs）需 DSH_INSTALL_ROOT，放 `npm run test:official`；React UI 测试放 `npm run test:ui`。
### v0.8.51 · 配对面板细节打磨

- 小程序模块去掉「鲸尾公网 · 小程序 / 中继优先，局域网兜底」说明行（上方描述文案已含同样信息）。
- 「鲸尾公网服务 · 已注册」下的提示大卡片移除，精简为一行连接器状态（运行中 / 异常 / 恢复中，带颜色标识）。
- 「兼容 App（备用）」层新增上游样式的**连接方案摘要**：按所选入口显示「配对入口」与提示——局域网 / Cloudflare / Tailscale / 手动地址各自判定（公网必须 wss、内网可 ws，含回环地址与子网路由提示），与上游 `pairingConnectionPlan` 同一判定思路。
- 「兼容 App」右侧箭头改为与下拉一致的 SVG chevron（展开时旋转 180°，带过渡动画），替换原来的文字箭头。
- 全量测试通过。
### v0.8.50 · 小程序固定中继优先、局域网兜底；自动选择移到 App 层

- 小程序模块不再提供「自动选择」，固定为**鲸尾公网 · 小程序**：二维码改为小程序专用 v2 载荷（`routes` 同时包含中继与局域网端点，不生成 `miniProgramRoute`），因此小程序**先连中继、连不上再回落局域网**（旧的 v3 中继专用码不会回落局域网）。
- 服务端新增 `route: "mini"`：只带局域网兜底地址 + 中继路由表，不泄露公网入口，也不生成 `miniProgramRoute`。
- 「自动选择」移到「兼容 App（备用）」层，作为 App 直连的默认方案（公网优先、局域网兜底）；上游插件的直连选项（局域网 / Cloudflare / Tailscale / 手动地址）保持完整。
- 说明：上游插件的连接方案下拉里并没有「自动选择」（其内部状态有 auto/auto-lan，但 UI 未暴露，靠场景向导推荐）；我们的自动选择保留在 App 层。
- 测试：auth 覆盖 `route=mini`（中继 + 局域网路由表、无 `miniProgramRoute`）；全量测试通过。
### v0.8.49 · 配对区改为两层：鲸尾公网主用，兼容 App 折叠备用

- 第一层常显：**鲸尾公网（小程序 · 主用）** —— 自动选择 / 鲸尾公网 · 小程序、中继状态与「生成小程序二维码」。
- 第二层折叠：**兼容 App（备用）** —— 点击展开上游插件的直连方式（局域网直连 / Cloudflare 外网 / Tailscale 私有网络 / 公网或其他手动地址），独立地址输入与「生成 App 二维码」；默认收起，与鲸尾公网内容完全分开。
- App 连接排查：协议层实测正常（LAN 入口 `dsh-pair` 握手 → `paired`/`hello` v3、token 重连；LAN / 自定义 / Tailscale / Cloudflare 四种 App 路线均 201）；此前失败最可能是扫了中继专用 v3 码。现在 App 走第二层生成的直连码。
- 帮助气泡、面板文案与渲染测试同步；全量测试通过。
### v0.8.48 · 配对界面拆分为两个模块（App 连接修复）

- 「连接与配对」拆成两个独立模块，避免把小程序中继码当 App 码用：
  - **小程序连接（推荐）**：自动选择 / 鲸尾公网 · 小程序，独立的中继状态与「生成小程序二维码」按钮；
  - **App 直连（备用）**：局域网直连 / Cloudflare 外网 / Tailscale 私有网络 / 公网或其他手动地址，统一的配对入口地址与「生成 App 二维码」按钮（上游插件的直连方式）。
- 两个模块各自生成二维码、各自维护地址与按钮状态，互不影响；中继信息块只出现在小程序模块，App 模块不再出现鲸尾公网内容。
- 协议层排查：本机复现 App 配对（LAN 入口 `dsh-pair` 握手 → `paired`/`hello` v3 → token 重连）正常；LAN / 自定义地址 / Tailscale / Cloudflare 四种 App 路线均返回 201 的 v2 直连载荷。此前 App 连不上最可能的原因是扫了「鲸尾公网 · 小程序」的中继专用码（v3，App 无法使用）。
- 渲染测试与帮助文案同步；全量测试通过。
### v0.8.47 · 手动地址方案不再显示鲸尾公网内容

- 中继信息块（「鲸尾公网服务 · 已注册」、中继连接器状态、单独中继二维码提示）只在「自动选择」和「鲸尾公网 · 小程序」方案下显示；「公网或其他手动地址」「局域网直连」「Cloudflare 外网」「Tailscale 私有网络」方案不再出现鲸尾公网相关内容。
- 切换到「公网或其他手动地址」时不再继承中继地址：有已配置的公网 WSS 入口则预填该地址，否则留空等待填写。
- 「鲸尾公网 · 小程序」方案下配对入口地址只读（地址由注册信息决定）；需要自定义地址时改选「公网或其他手动地址」。自动选择的载荷与行为不变。
### v0.8.46 · 一键清除离线设备

- 「可信设备」新增 **一键清除离线设备（N）**：一次性吊销当前所有离线设备（确认后执行），在线设备不受影响；清除后这些设备需要重新配对才能连接。
- 新增仅回环管理接口 `POST /mgw/devices/revoke-offline`，返回 `{ removed, count }`；在线连接断开后的设备会被计入离线集合。
- 测试：auth 集成测试覆盖「关闭连接 → 标记离线 → 一键吊销 → 设备列表无残留」全流程；渲染测试断言按钮与离线数量。全量测试通过。
### v0.8.45 · 恢复「鲸尾公网 · 小程序」方案

- 去掉 v0.8.44 加入的「公网入口 + 优先 P2P（建设中）」占位项。
- 恢复「鲸尾公网 · 小程序」独立方案（未注册时禁用）：选中即切换服务端配对模式并生成中继专用二维码；帮助气泡、注册提示与文档同步恢复，保存的 relay 配对模式重新作为默认方案（与整合前一致）。
- 「连接方案」其余选项保持 v0.8.44 的整合结果：自动选择 / 局域网直连 / Cloudflare 外网 / Tailscale 私有网络 / 公网或其他手动地址，统一地址输入框不变。全量测试通过。
### v0.8.44 · 配对选项整合（对齐上游「连接方案」）

- 「配对连接方式」更名为「连接方案」，选项按上游整合：**自动选择 / 局域网直连 / 公网入口 + 优先 P2P（建设中，禁用）/ Cloudflare 外网 / Tailscale 私有网络 / 公网或其他手动地址**。
- 去掉独立的「鲸尾公网 · 小程序」选项：已注册的中继由「自动选择」自动带上（小程序仍优先使用中继）；旧保存的 relay 配对模式在面板打开时自动迁回 direct，保证自动选择继续生成含公网/局域网/中继的多路载荷。
- 所有方案共用统一的「配对入口地址」输入框（与上游一致）：编辑即切到「公网或其他手动地址」；Tailscale 方案下该输入框变为主机 Tailscale 地址，保留裸 IP 自动补全与校验。
- 帮助气泡按上游重写；Tailscale 方案下隐藏局域网状态行（上游样式）。自动选择、局域网、Cloudflare、Tailscale 的配对载荷与鉴权逻辑均未改动。
### v0.8.43 · 安装页移除与侧边栏开关

- 暂时移除「安装应用」分组：左侧栏保留 4 个分组（通用设置 / 连接与配对 / 可信设备 / 网络检测）。
- 「通用设置」新增「在左侧栏显示入口」开关：控制 Harness 侧边栏底部「鲸尾移动设备」按钮是否显示；偏好持久化到独立的 `0600` UI 状态文件，关闭后仍可从设置页打开并重新开启。
- 配对方式中的 **Tailscale 直连** 改为常显：检测到本机 Tailscale 地址时自动填入；没有检测到时可直接填写运行网关这台主机的 Tailscale IP（`100.x.x.x`，IPv6 用方括号），提交时自动补成 `ws://<ip>:3081/ws/mobile`；局域网入口未监听时选项禁用。
- 管理接口新增 `GET/POST /mgw/ui`（仅回环，`sidebarEntry` 布尔值）；新增 `test/ui-state.test.mjs` 与 auth 集成断言。全量测试通过。
### v0.8.42 · 同步上游面板结构

- 左侧栏分组补齐为上游的 5 项：**通用设置 / 连接与配对 / 可信设备 / 网络检测 / 安装应用**；「服务端网络检测」从通用设置移到独立的「网络检测」分组。
- 新增「安装应用」分组：iOS（TestFlight 公测 + App Store 安装 TestFlight）与 Android（APK 下载 / Release 页）分页引导，自动读取官方 Release 最新版本（GitHub API + 本地 6 小时缓存）；不内置上游的大体积截图，保留步骤、按钮与版本信息。
- 新增上游的**侧边栏入口**：Harness WebUI 侧边栏底部「鲸尾移动设备」按钮 + `shell.overlay` 弹窗，与设置页入口共享同一 open 状态；设置页入口保留。
- 配对方式中的 Tailscale 直连选项沿用 v0.8.41（检测到地址且局域网入口监听时可用）。
- 渲染测试同步更新（三个 slot 注册、5 个分组、安装引导内容），全量测试保持通过。
### v0.8.41 · Tailscale 参与配对选路

- 「配对连接方式」新增 **Tailscale 直连**：只使用本机 Tailscale 地址（`ws://100.x` / IPv6），二维码只包含 Tailscale 端点，不泄露公网或中继；检测不到地址或局域网入口未监听时该选项禁用。
- **自动选择**与默认配对载荷现在会把 Tailscale 地址作为局域网类候选一并下发（物理局域网地址在前、Tailscale 在后），手机在同一 tailnet 时自动选中。
- 管理接口 `POST /mgw/pair` 支持 `route: "tailscale"`：校验 `ws://` + Tailscale IP，局域网入口未开启或地址不是 Tailscale 时返回 409；载荷只带 `routes.lan`，不生成 `miniProgramRoute`（小程序线上环境要求 wss 域名，该二维码主要供 DSH App 使用）。
- 面板帮助文案补充 Tailscale 说明；协议文档更新 `routes.lan` 的 Tailscale 语义。
- 测试：`test/lan.test.mjs` 覆盖 Tailscale 配对路线（201、端点只含 Tailscale、非 Tailscale 地址 409），全量 36 个测试文件通过。
### v0.8.40 · Tailscale 直连支持

- 新增 [`lib/tailscale-addresses.mjs`](lib/tailscale-addresses.mjs)：识别本机 Tailscale 地址（`100.64.0.0/10` 与 `fd7a:115c:a1e0::/48`），并在 `/mgw/status` 新增 `tailscale: { addresses, urls }`（只读本机接口，不推断手机 IP；检测到地址不等于已登录 tailnet）。
- 局域网监听与配对地址校验对 Tailscale 来源放行：同一 tailnet 的手机可直接使用 `ws://100.x.x.x:3081/ws/mobile` 配对，无需 `tailscale serve`；`tailscale serve` 仍可用于 HTTPS/浏览器场景。
- 「连接与配对」页展示检测到的 Tailscale 直连地址（未监听时提示先开启局域网入口）。
- 新增 `test/tailscale-addresses.test.mjs`（地址识别、接口探测、IPv6 括号、无接口不编造），并在 `test/lan.test.mjs`、`test/auth.test.mjs` 补充状态形状与 Tailscale 配对地址断言。
### v0.8.39 · 同步上游移动网关新功能

- **文件引用解析 `file-resolve`**（app 文件卡片预览依赖）：把工作目录相对路径或主机原生绝对路径解析成下载协议需要的相对路径与预览元数据（`file-resolved`：`path`/`name`/`mediaType`/`size`/`modifiedAt`），不再需要先遍历目录；绝对路径只在这里接受且必须落在 Session 工作目录内（含 macOS `/var` 与 `/private/var` 别名映射），越界、目录、超限分别返回 `file-not-allowed`/`file-not-regular`/`file-too-large`。属 `file-references-v1` 能力。
- **服务端网络检测 `network-diagnostics-v1`**：管理接口 `POST /mgw/network-test` 向每条已鉴权移动连接发 WebSocket Ping/Pong，按设备与通道返回协议 RTT、最近一分钟样本、平均值与 P95；面板「通用设置」新增「服务端网络检测」卡片（页面可见时每两秒刷新）。仅本机回环管理接口，移动端没有新增帧。
- **浏览器设备元数据子协议**：无法设置自定义握手头的浏览器客户端可用 `dsh-device.<id>` 传设备 ID、`dsh-device-name.<base64url>` 传设备名；设备 ID 仍不是凭证，配对码与长期 token 要求不变。
- **问题/审批重放对齐上游**：网关开启时登记所有待答提问与审批（不再要求当前已有匹配移动连接），设备首次连接或之后打开对应会话时以 `replay: true` 补发；实时广播仍按订阅 Session 过滤，登记时没有移动客户端则立刻回退给 WebUI，不挂住工具调用。
- **事件详情对齐上游**：`assistant/message`/`assistant/attempt` 增加 `finish`（结束原因与失败摘要），`tool/result` 增加 `output`（≤16KB 首尾摘要）与 `outputTruncated`，新增 `llm/retry`/`llm/retry-started` 实时帧，`turn/*` 增加增量字段 `reasonDetails`；`reason` 保持既有形态，小程序兼容路径不变。
- 新增 `test/question-replay.test.mjs`、`test/network-diagnostics.test.mjs`，并在 `test/gateway.test.mjs`（`file-resolve` 与事件详情）与 `test/auth.test.mjs`（子协议配对、网络诊断接口、能力列表）补充回归；35 个测试文件全部通过。小程序配对、选路与中继路径未改动。
### v0.8.37 · 模型发现与模型凭据写入

- 新增三个控制连接请求，供小程序「模型 / Provider」页面在配对设备上发现自定义 Provider 的模型、查询并写入模型凭据：`llm-discover-models`（转发 Host `llm/discoverModels`，一次性 `apiKey` 只用于本次探测）、`model-credential-describe`、`model-credential-set`（转发 Host `credentials/describe|set`）。
- `hello.capabilities` 新增 `llm-model-config-v1`；三个请求都必须来自已配对设备且带 `requestId`，未配对连接返回 `authentication-required`。
- 凭据引用只接受当前 `llm-pi-ai` settings namespace 的 `providers[*].apiKeyEnv` 白名单（`^[A-Za-z_][A-Za-z0-9_]{0,255}$`）；凭据值必须是 1–8192 个可打印 ASCII 字符（HTTP header 可安全携带）。
- 安全：响应帧、错误 message（截断 500 字符）与网关日志都不会出现 `apiKey` 或凭据值；Host 若在错误里回显密钥，网关先替换为 `[redacted]` 再下发。协议细节见 [PROTOCOL.md](PROTOCOL.md#模型发现与模型凭据llm-model-config-v1)。
- 新增 `test/model-config.test.mjs`，并在 `test/host-adapter.test.mjs`、`test/auth.test.mjs` 补充适配层参数、配对鉴权与端到端断言。33 个测试文件全部通过。

### v0.8.36 · 更名为鲸尾网关助手

- 设置入口、管理面板标题及中文插件元数据统一更名为「鲸尾网关助手」；同步更新导航图标和设置页渲染测试、README 与 FnOS 使用指南。协议标识和「移动网关」功能描述保持不变。

### v0.8.35 · 修复 Windows 上的连接器测试

- 插件把 `spawnProcess` 选项转发给内置中继连接器，与 Cloudflare 隧道已有的注入缝一致；默认仍是真实 `spawn`，生产行为不变。测试可用它包住真实子进程并记录启动环境，无需依赖平台专有的进程检查工具。
- 修复 `relay-connector` 测试用 `URL.pathname` 生成连接器脚本路径：Windows 上会得到 `/D:/…`，交给 `spawn` 后变成 `D:\D:\…`，连接器无法启动。改用与生产代码一致的 `fileURLToPath`。
- 修复 `restart-reconnect` 测试用 POSIX 的 `ps eww` 读取连接器环境变量：改为通过注入缝记录真实的 `GATEWAY_URL`，在 Windows 与 POSIX 上都能验证重启后连接器拨向新端口。32 个测试文件全部通过。

### v0.8.32 · 修复 Windows 上网关完全没有日志

- 修复默认日志路径写死成 POSIX 的 `/tmp/mobile-gateway.log`：Windows 上它会解析到「当前盘:\tmp」（一般不存在），`appendFileSync` 抛 ENOENT 又被 `log()` 的 catch 静默吞掉，运营者于是**完全看不到任何日志**——排查「手机为什么掉线」时没有任何线索。现在按平台取 `os.tmpdir()`，Windows 上落到 `%TEMP%\mobile-gateway.log`；Linux/macOS 行为不变。
- 日志内容本身不变：连接/断开、配对、鉴权拒绝、设备撤销照旧记录。`logFile` 选项仍可覆盖，测试与并行安装仍写各自的文件。

### v0.8.34 · 修复 DSH 重启后手机重连不上

- 内置中继连接器新增父进程守护：DSH 崩溃或强退后连接器不再继续存活占锁。此前幸存者会一直拨已死亡的 Web 端口，之后每次 DSH 重启都只会委派给它，走中继的手机永久重连不上（连接器随插件进程在 5 秒内退出并释放 pid 锁；手动运行的 systemd/nohup 连接器不注入该变量，行为不变）。
- 监督者在委派给其他连接器后会复查锁状态：持有者消失时自动接管并拉起新连接器，无需再重启一次 DSH。
- 「临时开启」的等待超时不再把「已关闭」写回状态文件：超时只是运行时保险，运营者保存的是临时开启；落盘 disabled 会让下次重启直接关闭并拒绝所有手机重连，直到有人手动重新开启。现在重启后按保存的模式重新计时。
- 局域网监听在绑定失败（EADDRINUSE，重启时旧进程尚未释放 3081）后自动重试约一分钟，而不是永久放弃导致局域网手机 ECONNREFUSED。
- 新增 `test/restart-reconnect.test.mjs`：完整模拟 DSH 重启（dispose + 更换端口重新 apply），覆盖持久模式恢复、长期 token 重连、连接器用新端口重拉、临时模式语义与局域网端口竞态；连接器生命周期回归进入 `test/relay-connector.test.mjs`。

### v0.8.33 · 可信设备连接线路徽标

- 「设置 → 鲸尾网关助手 → 可信设备」为每台在线设备添加连接线路徽标：**局域网**（手机与 DSH 同网直连）、**公网**（公网服务器、反向代理或鲸尾中继）、**Cloudflare 外网**（命名 / Quick Tunnel）。徽标跟随手机当前实际连接实时变化，面板 3 秒轮询自动刷新，手机从 Wi-Fi 切到蜂窝即换线路。
- 线路由网关按连接入口判定并记账：独立局域网监听、Cloudflare 隧道专属回环监听、主监听分别打上 `lan` / `cloudflare` / `public` 标签；`GET /mgw/devices` 的每个设备新增 `routes` 字段（当前活跃线路数组）。
- 徽标为纯展示：不改变配对、鉴权与自动选路逻辑；离线设备不显示线路徽标，旧版本网关返回的设备记录没有 `routes` 时同样不显示。

### v0.8.31 · 测试套件可在 Windows 上跑通

### v0.8.31 · 测试套件可在 Windows 上跑通
- 新增 `spawnProcess` 插件选项：把 `createCloudflareTunnel` 本来就支持的注入缝从插件选项转发下去，默认仍是真实 `spawn`，不影响生产行为。
- 修复 `setup-ip` 测试在 Windows 上必失败：测试原先直接调 `python3`，而 Windows 上 `python3`/`python` 往往只是 App Execution Alias 占位桩——能以 0 退出却什么都不做（"Python was not found; ..."）。改为依次探测 `PYTHON`/`python3`/`python`，用版本号开头判断是不是真解释器；找不到可用解释器时明确打印跳过原因，而不是抛断言。
- 修复 `lan` 测试在 Windows 上必失败：假 cloudflared 是带 shebang 的脚本，Windows 上 spawn 直接 ENOENT；改成 `.cmd` 更糟——Node 24 起（CVE-2024-27980 修复）spawn `.cmd` 会抛 EINVAL。现在假二进制写成普通 node 脚本，经 `spawnProcess` 映射成 `node <脚本>`，POSIX 行为不变。
- 修复 `lan` 与 `multi-gateway` 测试在 Windows 上断言 POSIX 文件权限（`0o600`）失败：Windows 不支持权限位，chmod 后 stat 仍是 `0o666`。与仓库里 `auth.test.mjs`、`cloudflare-tunnel.test.mjs` 已有的做法对齐，按 `process.platform !== 'win32'` 守卫这条断言。
- 修复 `cloudflare-tunnel` 测试偶发挂住：两个探测用的 WebSocket 从来没有被关闭，`response` 也没有 destroy，泄漏的 socket 会让进程在打印 `CLOUDFLARE TUNNEL TESTS PASSED` 之后退不掉。表现为整套测试跑到第 26 个时约三分之一概率超时（单独跑反而正常，因此长期被掩盖）。现在探测结束就 `response.destroy()` + `ws.terminate()`。
- 以上修完，31 个测试文件在 Windows 上全部通过（此前固定 3 个失败，外加 1 个偶发挂住）。

### v0.8.27 · 移动端 App 新协议适配

- 新增 `turn-outline-v1`：会话快照与控制流同步完整轮次大纲，支持客户端按 seq 懒分页定位历史。
- 新增 `agent-team-v1` / `subagent-conversations-v1`：读取编队与子会话投影；子会话的历史、实时订阅、继续对话、中断和独立待办走带父地址的官方 Host 路由。
- 新增 `file-upload-v1`：配对设备通过 control 通道分块上传文件，校验长度与 SHA-256 后进入 DSH 官方附件存储；仅 Host 提供流式上传服务时公布能力。
- 新增 `file-references-v1`：实时/历史消息保留原生文件引用元数据；保留已有工作区文件下载协议，不把附件 ID 当成本机路径。
- Host Adapter 基线更新为 DSH 0.2.1-rc.2 / Session format 4；移动端 `dsh-mobile-v1` 与 `hello.protocol: 3` 不变。客户端需要按能力单独接入 UI，指南见 [轮次导航](docs/turn-outline-app-integration.md)、[编队与子会话](docs/agent-team-app-integration.md)、[文件上传](docs/file-upload-app-integration.md)。

### v0.8.23 · 额度设置读取提速

- 修复小程序额度卡片页偶发「读取失败 / 未连接」：`config` 动作改为**只读缓存**，不再在打开设置页时同步请求官方余额/OpenCode Go；慢速账户接口被 8 秒上限兜底，避免整个配置请求超时。
- 首次打开额度页仍会自动触发一次 `refresh` 拉取实时数据；之后由各来源的刷新间隔控制。
- 小修复复：从设置页返回首页、连接状态变化时，小程序会立即重读网关的侧栏显示开关，不再显示过期卡片。

### v0.8.22 · 额度卡片对齐插件额度页

- 网关内置 `dsh-cost-meter` 插件额度页的额度来源：官方余额、OpenCode Go、15 家 Coding Plan（OpenDesign / Factory / Anthropic / Z.ai / MiniMax / Kimi / OpenRouter / SiliconFlow / CommandCode / Cline Pass / SCNet / 火山方舟 / 千问 / 小米 MiMo / WorkBuddy）、CLIProxyAPI 网关额度与自定义 Provider 余额（最多 8 条）。
- `cost-meter` 新增 `refresh-source`、`source-config`、`set-source-key` / `clear-source-key` 等动作；`update` 支持 `display`（四种左侧栏样式与显示位置）、预算显示、Coding Plan 与网关来源配置。小程序不再需要安装 `dsh-cost-meter`。
- 厂商适配复用 `dsh-cost-meter` 的 MIT 代码（`lib/vendor/cost-meter/`，见 `THIRD-PARTY-NOTICES/dsh-cost-meter.txt`）；SCNet / 千问按本地逐模型会话用量估算，其余厂商走官方额度端点。
- 所有凭据只写入 DSH 凭据库；额度设置写入 `$DSH_HOME/storages/weapp-cost-dashboard.json`（0600）。自定义余额端点只允许 https（本机回环可用 http），拒绝重定向并在外发凭据前校验主机白名单。
- 协议细节见 [PROTOCOL.md](PROTOCOL.md#额度卡片cost-meter-v1)。

### v0.8.21 · 额度卡片原生数据

- `cost-meter` 在原 `summary` / `config` / `update` / `refresh` 基础上直接返回 `dashboard`：官方账号余额、OpenCode Go 滚动/周/月额度、峰谷时段与自定义余额；首页左侧栏额度卡片与「设置 → 侧栏 → 额度卡片」共用这一路数据，不依赖 `dsh-cost-meter` 插件。
- 新增 `set-go-key` / `clear-go-key` / `set-balance-key` / `clear-balance-key`：密钥仅写入 DSH 凭据库，不回传移动端；显示与峰谷设置写入 `$DSH_HOME/storages/weapp-cost-dashboard.json`（权限 0600），余额与 Go 额度各缓存 60 秒，`refresh` 强制刷新。
- `hello.capabilities` 声明 `cost-meter-v1`；协议细节见 [PROTOCOL.md](PROTOCOL.md#额度卡片cost-meter-v1)。

### v0.8.18 · 上下文仪表盘 v2

- `mobileContext` 投影升级到 `stateVersion: 2`（旧缓存自动 refold），新增 additive 字段：
  `activity`（用户输入/读取/写入/搜索/图片）、`timing` 六段拆分（等待/思考/回复/工具参数/工具执行/其他）+ 输出速度、`spans` 时间轴（≤600 段）、`requests[].items/prompt/output`（请求明细，上限 200）、`lastAnswer`（最近回答预览）。
- `context-fleet` 增加 `team`（Host `agentTeam` 投影的成员/任务，各 20 条）与每个 Agent 的 `lastAnswer/phase`；微信小程序上下文/编队 v2 卡片与运行中动态刷新依赖这些字段，旧字段语义不变。
- 协议细节见 PROTOCOL.md「上下文仪表盘与 Agent 编队」。

### v0.8.17 · 修复上下文仪表盘读取

- 修复 `context-dashboard`：Host adapter 的 `sessions.history` 返回原始 `session/follow` 快照（没有 `kind` 字段），旧实现误判为读取失败并返回 `context-unavailable`；现在同时接受快照形状与网关 `proxyQuery` 的 `kind: 'history'` 形状，并补充回归测试。
- `mobileContext` / `context-fleet` 数据与协议不变，无需客户端或配对变更。

### v0.8.16 · 上下文仪表盘与 Agent 编队

- 新增纯函数会话投影 `mobileContext`：把会话事件流折叠为上下文构成（system / tools / user / inject / skill / assistant / tool）、累积 token、请求趋势、工具调用、压缩/剪枝事件与真实工作时长（剔除提问与审批等待）。token 估算与 DSH token meter 的固定密度启发式一致，折叠状态有界并可被投影缓存检查点。
- 配对设备可通过 `context-dashboard` 读取当前会话的仪表盘数据，并附带 Host 的 `contextBreakdown` / `tokenUsage` / `sessionStats` 官方投影；Host 未注册投影时返回 `context-unavailable`。
- `context-fleet` 返回当前 Agent 的会话家族（祖先链 + subagent 子树，最多 40 个成员），每个成员带上下文构成、token、轮次/步骤、运行状态与耗时；fork 不作为 subagent 子节点，只在祖先链中显示。
- `hello.capabilities` 新增 `context-dashboard-v1` 与 `context-fleet-v1`；请求必须来自已配对设备，旧 Host 或未提供服务的 Host 返回 `context-unavailable`，网关其余功能不受影响。
- 协议细节见 [PROTOCOL.md](PROTOCOL.md#上下文仪表盘与-agent-编队context-dashboard-v1--context-fleet-v1)。

### v0.8.15 · 工作区附件与 DeepSeek 账号

- 移动端发送消息时可附带工作区文件或目录引用：最多 6 项、只接受工作区相对路径，网关拒绝绝对路径、`..` 和空项；引用会作为受校验的上下文发送给 Agent，并不伪造文件 receipt。
- 实时与历史 `user/message`、`assistant/message` 事件新增 `attachments` 元数据；历史消息中的 `[工作区文件: …]` / `[工作区目录: …]` 文本也会被解析为同结构，客户端不必自行解析正文。
- 配对设备可通过 `account-v1` 能力读取当前 DeepSeek 账号的登录状态、资料与余额；Host 未提供账号服务时能力不出现，请求返回 `account-unavailable`，旧 Host 自动降级。
- 协议细节见 [PROTOCOL.md](PROTOCOL.md#deepseek-账号account-v1)。

### v0.8.13 · 网关内置微信 ClawBot

- 将 ClawBot 控制、iLink 收发和目标会话接入直接放进网关；不再调用 `dsh-wechat-remote` 的控制 RPC，也不要求安装该插件。
- 小程序「设置 → 实验性功能」管理微信绑定、接入会话和启停。微信凭据及消息收件状态留在电脑本地，移动端只通过配对网关发出控制请求。
- 复用本机已有 ClawBot 状态目录并加单实例锁；若旧服务仍占用状态，先停止旧的私聊接线服务并重启 DSH，再由网关接管，避免同一账号被两个轮询器同时处理。
- 新增 `wechat-clawbot-control-v2` 能力标记；升级网关后重新连接小程序。

### v0.8.12 · 显示插件升级失败详情

- 安装器返回结构化错误时提取可读信息，不再显示 `[object Object]`；错误序列化会省略凭据、令牌和堆栈字段。

### v0.8.11 · 小程序 ClawBot 私聊接线控制（旧版代理，已由 v0.8.13 取代）

- 在已配对的小程序控制通道中增加受限的 ClawBot 控制 RPC，复用 `dsh-wechat-remote` 自身的访问授权、状态冲突检查和本地凭据存储。
- 支持读取状态、绑定流程、选择普通 DSH 会话、启停与移除本地绑定；微信凭据不传回小程序。
- 新增 `wechat-clawbot-control-v1` 能力标记，客户端可对旧版网关明确降级。

### v0.8.9 · 插件在线更新

- 打开「设置 → 鲸尾网关助手」时自动检查 npm 最新版本，并可在面板中一键安装更新。
- DSH 宿主支持插件管理时直接升级；旧版宿主会给出 Terminal 安装命令。构建脚本审批不会自动批准，要求重启时需手动重启 DSH。
- 接入小程序订阅通知：通过一次性通知票据，在对应会话轮次结束后回调通知服务，不发送任务正文。

### v0.8.8 · 实时文件事件同步

- 补齐实时事件中的 `workspace/changes` 与 `deliverables/presented` 转换，使实时帧与持久历史使用相同的会话、轮次和文件声明结构。
- 修复小程序已连接时无法实时收到文件变更摘要和交付文件声明的问题。
- 升级无需重新配对或迁移数据；更新插件后重新加载插件或重启 DSH 即可。

协议与客户端处理约定见 [文件变更接入说明](docs/workspace-changes-mobile-integration.md)。

DeepSeek Harness 的设备鉴权移动连接插件，支持会话与实时事件、排队消息同步及编辑/删除/Steer、Session 归档和重命名的双向同步、停止当前生成并稍后继续、任务列表和当前 Goal 同步及管理、服务端驱动的命令和技能菜单、Human-in-the-loop、图片及文件传输。本 fork 不占用侧边栏：全部管理能力集中在 Harness WebUI 的「设置 → 鲸尾网关助手」页面，可直接开启连接服务、生成配对二维码和管理可信设备；离开该页面即停止轮询，不再有任何悬浮层。

> 当前源码以 **DSH 0.2.0-rc.2** 为适配基线，使用 Session format 4；旧版历史游标需重新取得基线。
>
> 实时流已改为独立 `assistant-stream` 帧，移动端需要按 [rc.2 接入说明](docs/dsh-rc2-mobile-integration.md) 更新订阅、缓存与分页处理。当前修改尚未发布。
>
> v0.7.7：同步上游 v0.8.0（DSH 0.1.7-rc.2 / Session format 4、inbox 排队消息同步、Schedule 与 Permission Presets、审批 `displayReason`），管理界面仅保留在「设置 → 鲸尾网关助手」，不再提供侧边栏入口。
>
> v0.8.6（续）：修复 DSH 0.2.1 宿主上所有 Remote 请求崩溃——`Cannot read properties of undefined (reading 'signal')`。0.2.1-alpha 起 `InvokeRemoteRequest.peer` 改为必填（`assertPeerLive` 与 `methodSignal` 都会读 `peer.signal`，流式方法还会并入它），而适配器此前只传 `{namespace, method, args, signal}`；工作区/会话/历史全部不可用，只剩 `default-model`（不走 Remote Gateway）正常。现在适配器以自己的 owner Peer 发言（随插件 dispose 中止），0.1.7/0.2.0 宿主忽略该字段，因此新旧宿主通吃。附 0.2.1 宿主形状的回归测试。
>
> v0.8.6：同步上游 v0.10.1——新增官方语音输入接入（`speech-input-v1`）：移动端可查询识别器、订阅模型准备进度、准备模型、设置识别偏好、提交录音取文字、取消转写，连接关闭时自动清理任务。识别走 DSH 0.2.0-rc.2 官方 speech Remote（本机 runtime 0.2.1-alpha.2 已自带 `dsh-experimental-voice-input-bundle` 与 SenseVoice 模型目录），网关不打包 ASR 模型；面板样式表改由插件 effect 一次性注入 document.head。注意：手机端录音按钮、权限申请与音频转换仍须客户端接入，服务端到此为止。
>
> v0.7.15：按上游 v0.10.0 重新设计面板
>
> v0.7.16：连接与配对页重组
>
> v0.7.17：修正中继未注册提示
>
> v0.7.18：连接与配对页大幅简化
>
> v0.7.19：内置连接器自动安装
>
> v0.7.20：修复两个真实故障
>
> v0.7.21：按上游重做管理界面
>
> v0.8.0：管理界面以上游 v0.10.0 的 client.js 为基底重写（弹窗外壳、左导航、GatewaySelect、帮助气泡、动画、手机端导航置顶全部为上游原样），fork 只保留四项增量：① 入口改为 settings.section（点击设置项直接开弹窗，无侧边栏按钮、无中间卡片）；② 中继 · 小程序进入「配对连接方式」下拉，选中即切换服务端配对模式；③ apiPath 网关前缀修复；④ 设置项导航图标自绘、Cloudflare 手动安装说明与控制台跳转链接。
>
> v0.8.1：修正模块 ID
>
> v0.8.2：移动端三个修复
>
> v0.8.3：修复上一版把弹窗导航按钮点失效的问题
>
> v0.8.4：修复中继模式下打开面板地址栏仍显示 Cloudflare 地址
>
> v0.8.5：扫码成功后二维码弹窗自动关闭——服务端暴露待用配对码 ID，面板轮询发现自己的码被消费即关闭，不用等 5 分钟过期或手动关。——refresh() 原先只看本地路由 ref（初始 auto），现在先采纳服务端的 pairingMode 再推导地址，打开即显示中继地址。——原先用在捕获阶段 stopPropagation 阻止设置页插件折叠导航，但 React 的 onClick 委托在 document 根，捕获阶段拦截会连自己的 handler 一起掐死。改为 MutationObserver 监听并即时还原折叠，不碰事件。——弹窗导航按钮固定 40px 高度（不再塌成文字高度）；点导航不再被设置页插件折叠成汉堡按钮（捕获阶段拦截 + 自我恢复）；中继设备自动命名（连接器每次连接都上报手机型号 header，网关据此更新设备名）。——换用上游 client.js 时把 id: 'dsh-plugin-mobile-gateway' 一并带入，加载器按包名找不到注册项，整个插件条目被剔除（设置页消失）。现改回 dsh-plugin-weapp-gateway 并加防回归守卫。
> v0.7.8：同步上游 v0.8.1（PC 端可开启 Cloudflare Quick / 命名 Tunnel、配对面板增加局域网与外网入口选择指引、工具菜单可重启网关或停止 DSH Web），管理界面仅保留在「设置 → 鲸尾网关助手」。
>
> v0.7.9：Cloudflare Tunnel 扩展到 Linux 服务器（本 fork 定制）：上游仅支持 Windows/macOS 自动下载校验 `cloudflared`，本 fork 允许在 Linux 上使用 Cloudflare 官方 apt 源安装的 `cloudflared`（或配置 `cloudflaredPath` 指向任意可执行文件），隧道机制不变。
>
> v0.7.10：下拉选择框改为主题感知的自绘箭头
>
> v0.7.11：下拉改为完全自绘的列表框
>
> v0.7.12：命名 Tunnel 的表单里内置
>
> v0.7.13：跳转链接改为主题链接蓝（`--dsw-alias-link`，不加下划线，hover 仅轻微变淡），与 DSH 自身的链接样式一致。「Cloudflare 控制台 → 隧道」与「官方创建教程」两个跳转链接，并说明 Token（安装命令里 eyJ… 那段）与 Service URL 的获取位置；README 同步改写为五步流程。（触发器 + 弹出面板 + 键盘导航，支持 Escape / 点击外部关闭），展开样式跟随宿主明暗主题；「配对连接方式」与「Cloudflare 接入方式」两个下拉均换用该组件。（appearance 重置 + hover/禁用态 + 跟随明暗的 chevron），不再用浏览器原生样式；「配对连接方式」在 Cloudflare Tunnel 受支持时始终列出该项（未开启时标注「未开启」并引导先去开启），修复关着隧道时该选项直接消失、看起来像没接入的问题。
> v0.7.3：优化移动网关运行模式下拉框的箭头间距。
>
> v0.7.2：新增独立对话/控制连接、空 Session 创建、停止生成与稍后继续、排队消息同步及编辑/删除/Steer，以及 Session 归档和重命名的双向同步。


## GenUI 交互回复

需要交互式 `dsh-ui` 回复时，在 DSH 的 Web profile 中单独安装 GenUI，再重启 DSH Web。已经在该 profile 安装过的用户可继续使用现有安装。

```bash
dsh plugin --profile web add @changfenhuang/dsh-genui
```

[GenUI 安装说明与示例](https://github.com/omdsh-dev/dsh-genui)

## 首次使用（安装 → 授权 → 扫码）

1. **安装/升级插件后重启 DSH**（插件在 DSH 启动时加载，否则面板里看不到 Tailscale 卡片）。
2. 面板 → Tailscale → 点「启动隧道」：
   - 有系统 Tailscale 会直接复用；
   - 没有则自动启动内嵌轻量节点（无需管理员权限、不占系统 VPN），10–20 秒后变成「需要授权」；
   - 点「去授权」在浏览器登录自己的 Tailscale 账号；无头机器可改填 Auth Key。
3. 节点 Running 后重新生成配对二维码 → 手机扫一次即可。二维码会同时带上
   `wss://<节点>.<tailnet>.ts.net`、Cloudflare、局域网等候选地址，客户端按网关下发的顺序选路。

> 只有第一次需要授权，之后重启 DSH / 升级插件都不用再来一遍。详见 [docs/tailscale-node.md](docs/tailscale-node.md)。


## 协议与 DSH 兼容层

移动端连接的是本项目维护的 `dsh-mobile-v1`，不是 DSH 的内部 Remote 协议。当前 Host Adapter 基线为 DSH 0.2.1-rc.2 / Session format 4；Session、Workspace、Settings、Commands、Goals、Schedule、Permission Presets 与新增上传/子会话路由的 Remote 参数只存在于适配层。旧 Host 不满足本版硬依赖时不能加载此版插件；移动端新增功能仍需按 `hello.capabilities` 判定是否启用。Plugin Manager 系列请求帧经配对设备连接管理插件目录、安装、启停、设置与版本豁免，方案见 [DSH 0.2.0 插件管理对接方案](docs/dsh-0.2.0-rc.2-plugin-management-mobile-integration.md)。模型配置请求（`llm-discover-models`、`model-credential-describe`、`model-credential-set`）同样走配对设备控制连接，转发 Host `llm/discoverModels` 与 `credentials/describe|set`；凭据值只上行，响应与日志都不回显，见 [PROTOCOL.md 第 8 节](PROTOCOL.md#模型发现与模型凭据llm-model-config-v1)。

配对鉴权和 `dsh-mobile-v1` / `hello.protocol = 3` 保持不变。新版实时 token 不占用持久事件的 `seq`：客户端显式订阅 `assistantStream: true`，接收原子的 `session-snapshot` 和独立增量；普通 `event` 只携带持久事件。未接入新订阅的客户端只能收到持久消息。

历史响应包含 `historyFormatVersion` 和 `cursor`。客户端格式变化时应清理历史缓存、重新安装基线；携带 `beforeSeq` 的分页或携带 `atSeq` 的 fork 必须同时发送 `historyFormatVersion: 4`。
当前协议接入与验收见 [rc.2 移动端接入说明](docs/dsh-rc2-mobile-integration.md)；早期迁移记录见 [Remote Gateway 重构实施计划](docs/remote-gateway-refactor-plan.md)。

- WebSocket：`/ws/mobile`
- 局域网：`ws://<局域网 IP>:3081/ws/mobile`
- Linux 服务器公网：`wss://<公网 IP>/ws/mobile`
- 协议文档：[PROTOCOL.md](PROTOCOL.md)

当前源码新增会话模式选择：App 创建空白 Session 后，可查询并修改该 Session 的 Agent preset；首次对话后锁定。通过 `session-agent-preset` 能力发现接入，详见 [App 接入说明](docs/session-agent-preset-app-integration.md)。App 界面需按此说明接入，本次源码尚未发布。

## 多网关第一阶段（当前源码）

插件提供稳定 `gatewayId`、可配置 `gatewayName`、配对候选地址列表，以及可持久化的“关闭 / 临时开启 / 常驻开启”运行模式。一个 App 可以分别配对不同机器上的网关；客户端多网关管理仍需按 [App 对接说明](docs/multi-gateway-app-integration.md) 实现。本次源码尚未发布新的 npm 版本。

在“鲸尾网关助手”面板选择“常驻开启”，网关会持续接受已授权设备连接，重启后保持。常驻需要 DSH 进程运行、机器未休眠且网络可达，不提供自动发现或网络中转。

部署配置示例（对应 mobile-gateway 插件的 `config`）：

```yaml
gatewayMode: persistent
gatewayName: 家里电脑
requireAuth: true
endpoints:
  - wss://gateway.example.com/ws/mobile
  - ws://192.168.1.10:3081/ws/mobile
notificationServiceUrl: https://dsh.ahwe.top
```

小程序的「订阅通知」偏好开启后，网关会在对应的 `turn/end` 回调已授权的一次性通知票据，并附上可用的会话标题、回合耗时、Token 用量和缓存命中率。Token 用量来自本回合 Assistant usage 的输入与输出总量；缓存命中率使用 `cacheReadTokens / (uncachedInputTokens + cacheReadTokens)`，缺少未缓存输入时回退到 `inputTokens`。通知不包含任务正文或模型回复。若希望 Token 显示为 `12.3K`，微信模板对应字段须为 `character_string`；`number` 类型只能显示纯数字。自托管公网服务时，将 `notificationServiceUrl` 改为小程序 `access-config.js` 中相同的 HTTPS 服务根地址。

运行模式的优先级：**已保存的界面选择 > `gatewayMode` > 旧 `gatewayEnabled`**。没有保存选择时，旧配置 `gatewayEnabled: true` 对应常驻，false 对应关闭。

- 关闭：立即断开移动连接，重启后仍关闭。
- 临时开启：默认 5 分钟没有设备成功连接则关闭并保存关闭状态；成功连接后本次运行保持开启。若以临时模式重启，则重新开始等待首次连接。`gatewayWaitTimeoutMs` 可配置 30 秒至 30 分钟。
- 常驻开启：没有无人连接关闭计时器。配对码仍默认 5 分钟过期，文件传输超时等独立规则不变。

状态默认保存到 `<deviceFile>.gateway.json`，通常为 `~/.dsh/mobile-gateway-devices.json.gateway.json`；可通过 `gatewayStateFile` 单独配置。文件包含随机 UUID v4 身份及用户选择，权限为 `0600`，使用同目录临时文件原子替换；损坏时启动报错，不能静默生成新身份。每个运行实例必须使用独立的设备注册文件和状态文件。

升级和迁移机器时应一并保留这两个文件。克隆为新的独立网关时，不复制原实例的状态文件和设备注册文件，让新实例生成新身份并重新配对。不要在运行中删除身份文件来恢复默认模式；如需重新使用启动配置，应停止该实例、备份状态文件、仅将其 `mode` 改为 `null`，保留 `version` 和 `gatewayId` 后重启。

`gatewayName` 最多 80 字符，未设置时使用主机名。`endpoints` 是额外候选地址，最多 16 项，每项最多 2048 字符；配对时还会合并首选地址、公网配置与已监听的 LAN 地址，合并超过 16 项会报错。所有地址必须指向同一网关；不得填写 `0.0.0.0` / `::`。地址需要手机实际可达，公网使用 WSS。

测试结果与人工步骤见 [验收报告](docs/multi-gateway-phase1-acceptance.md)，完成范围见 [多网关待办](docs/multi-gateway-todo.md)。

## 配套 iOS 客户端

[DeepSeek Harness Mobile](https://github.com/Clarklevis1995/dsh-mobile) 是本仓库的兄弟项目。它是面向 iOS 17+ 的 SwiftUI 原生客户端，支持工作区与会话、工作区内创建文件夹、历史和实时对话、图片、Agent 执行轨迹、Human-in-the-loop，以及由网关配置驱动的命令、技能、模型与权限菜单。

<table>
  <tr>
    <td width="33.33%" align="center"><img src="https://raw.githubusercontent.com/Clarklevis1995/dsh-mobile/main/Docs/images/screenshots/home.png" alt="iOS 工作区首页" width="100%"></td>
    <td width="33.33%" align="center"><img src="https://raw.githubusercontent.com/Clarklevis1995/dsh-mobile/main/Docs/images/screenshots/conversation-dark.png" alt="iOS 深色对话界面" width="100%"></td>
    <td width="33.33%" align="center"><img src="https://raw.githubusercontent.com/Clarklevis1995/dsh-mobile/main/Docs/images/screenshots/pairing-dark.png" alt="iOS 设备配对界面" width="100%"></td>
  </tr>
  <tr>
    <td align="center"><strong>工作区首页</strong></td>
    <td align="center"><strong>实时对话</strong></td>
    <td align="center"><strong>设备配对</strong></td>
  </tr>
</table>

## 安装插件

前提：已经安装 `dsh` CLI 和 `pnpm`，并能正常启动 `dsh web`。可先执行 `pnpm --version` 确认当前用户的环境能够找到 `pnpm`。

局域网使用只需安装插件：

```bash
dsh plugin --profile web add dsh-plugin-weapp-gateway@latest
```

需要在 Linux 服务器通过公网 IP 接入时，推荐执行统一初始化命令。它会安装/更新插件，并请求一次 sudo 权限安装系统 Helper：

```bash
npx --yes dsh-plugin-weapp-gateway@latest init
```

`init` 会把当前正在执行的 npm 包精确版本安装到 DSH profile，并仅对该版本跳过 pnpm 的新版本等待期，确保插件与 Helper 版本一致。

安装后停止并重新启动 WebUI：

```bash
dsh web
```

打开 WebUI，进入「设置」确认出现「鲸尾网关助手」页面（侧边栏不会新增入口）。

## 局域网配对

适用于 DSH 电脑与 DSH App 或鲸尾小程序位于同一个可互访的局域网。

1. 在 WebUI 的「设置」中打开“鲸尾网关助手”。
2. 将“网关运行模式”设为“常驻开启”（短期配对也可选“临时开启”）。
3. 保持“设备鉴权”开启。
4. 在「连接方案」选择「局域网直连」，确认配对入口地址为 `ws://<电脑局域网 IP>:3081/ws/mobile`。即使 Cloudflare Tunnel 已开启，也无需关闭它。选择框旁的问号会按当前网关环境解释各入口并给出场景建议，不会自动更改选择。
5. 填写设备名称并点击“生成配对二维码”。
6. 在 DSH App 或鲸尾小程序扫描二维码。
7. WebUI 的可信设备显示“在线”后即完成。

如果系统防火墙拦截连接，只允许私有网络访问 TCP `3081`。不要把 3081 开放到公网。

## Linux 服务器公网 IP 配对

> [!NOTE]
> 本文所说的“公网 IP 配对”特指 Linux 服务器。一键公网安装从 `v0.6.4` 开始提供，适用于带固定公网 IPv4 的 Ubuntu/Debian 服务器。服务器需要已经安装 Node.js、`pnpm` 和 `dsh` CLI；当前尚不支持 CentOS。

### 1. 准备公网端口

在云厂商控制台复制服务器的公网 IPv4，并在安全组中放行入站 TCP `80` 和 `443`。不要将 DSH WebUI 端口或 TCP `3081` 开放到公网。

### 2. 一键初始化

先确认普通 DSH 用户可以直接调用 `pnpm`：

```bash
pnpm --version
```

然后使用同一个普通用户执行（不要使用 `root` 或 `sudo npx`）：

```bash
npm_config_registry=https://registry.npmjs.org \
npx --yes dsh-plugin-weapp-gateway@latest init
```

该命令会安装或更新插件，并请求一次 sudo 权限安装 Nginx、Certbot、系统 Helper 和证书续期定时器。`init` 会确保 DSH profile 与 Helper 使用同一个精确版本。

完成后启动或重新启动 WebUI：

```bash
dsh web
```

### 3. 打开远程 WebUI

优先使用 VS Code、Cursor 等 IDE 自带的端口转发。也可以在自己的电脑执行：

```bash
ssh -N -L <本地端口>:127.0.0.1:<DSH 实际端口> <服务器用户名>@<服务器公网 IP>
```

然后在本地浏览器打开：

```text
http://127.0.0.1:<本地端口>
```

### 4. 在 UI 配置公网入口

在 WebUI「设置 → 鲸尾网关助手」中打开面板，在“公网接入”填写云厂商控制台提供的公网 IPv4，然后点击“配置公网接入”或“更新公网配置”。Helper 会自动读取当前 `dsh web` 端口并配置 Nginx、TLS 证书和 `wss://<公网 IP>/ws/mobile`。

<p align="center">
  <img src="docs/assets/public-access-ui.png" alt="在移动设备面板配置公网接入" width="420">
</p>

### 5. 配对移动设备

1. 开启“允许移动设备连接”，保持“设备鉴权”开启。
2. 填写设备名称并点击“生成配对二维码”。
3. DSH App 或鲸尾小程序扫描二维码后，会按候选地址尝试公网 WSS 与局域网连接；局域网地址仍可在同网或 VPN 时使用。
4. WebUI 的可信设备显示“在线”后即完成。

二维码只能使用一次，并会在 5 分钟后过期；超时后在 WebUI 重新生成即可。
“自动选择”会生成带 `routes` 分类路由表的二维码，客户端按自身能力自动选路：DSH App 依次尝试上次连通地址、公网 WSS、局域网；小程序依次尝试上次连通地址、已注册的鲸尾中继（小程序的公网）、局域网——小程序不拨 Cloudflare/反代公网直连，因为这些域名不在小程序 socket 合法域名里。
原有「鲸尾公网 · 小程序」专用中继配对选项也保留：需要强制使用鲸尾中继、且二维码只给小程序使用时选择它；想用同一张码配对 App 和小程序时选择「自动选择」。

## Windows / macOS 家用电脑远程连接

家用电脑通常没有固定公网 IP，不建议配置路由器端口转发。Windows / macOS 面板提供两种可选入口：无需账户或域名的 Quick Tunnel，以及使用固定域名的命名 Tunnel。插件会在首次开启时自动下载并校验 Cloudflare 官方 `cloudflared`，保存在当前用户的缓存目录；无需手动安装系统服务。

使用前先启动 `dsh web`。电脑必须保持开机、联网且 DSH 进程运行；休眠或进程退出后外网连接会中断。

### Cloudflare Quick Tunnel（一键临时接入）

在「鲸尾网关助手 → 连接与配对」展开 Cloudflare 外网设置，选择「Quick Tunnel · 无需域名」并点击「一键开启」。面板连接后会取得随机的 `wss://<名称>.trycloudflare.com/ws/mobile`。生成“自动选择”二维码后，DSH App 会自动尝试公网 WSS 与局域网候选地址；小程序则走鲸尾中继或局域网。原有「鲸尾公网 · 小程序」专用中继选项仍可单独使用。关闭开关会停止隧道；DSH 再次启动时会恢复已开启的 Quick 模式并取得**新的随机地址**。

Quick Tunnel 无需 Cloudflare 账户、Token 或自己的公网域名，但地址在 DSH 重启或隧道重连后可能变化。若隧道地址变化，重新生成二维码供 DSH App 或小程序配对；**仅凭 PC 在线不能保证旧地址继续可用**。Cloudflare 将 Quick Tunnel 定位于测试和开发，当前有并发请求上限且不提供可用性保证。参见 [Cloudflare Quick Tunnel 文档](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/do-more-with-tunnels/trycloudflare/)。

面板中的“更新 Tunnel 配置”保存所选模式及命名 Tunnel 参数；配置不变时不会重新连接。“重启 Tunnel”会断开当前移动连接并重建 Cloudflare 隧道，不会重启 DSH Web；Quick Tunnel 重启后可能取得新地址，旧二维码会清除，需按新地址重新扫码。此操作不会自动升级 `cloudflared` 到最新版本。

### Cloudflare 命名 Tunnel（固定地址）

面板（「鲸尾网关助手 → Cloudflare Tunnel」选「命名 Tunnel」）里内置了两个跳转链接：
[Cloudflare 控制台 → 隧道](https://dash.cloudflare.com/?to=/:account/tunnels) 和
[官方创建教程](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/get-started/create-remote-tunnel/)。

1. 打开控制台 → **Networking > Tunnels** → **Create a tunnel** → 选 `Cloudflared` → 填一个 Tunnel 名字（如 `dsh-nas`）。
2. 控制台随后给出安装命令（`cloudflared service install <Token>` 的形式）。**Token 就是这条命令里 `eyJ…` 开头的那一段**——插件会用自己的 cloudflared 运行，你不需要在 NAS 上执行这条命令，只需复制 Token。
3. 在 Tunnel 的 **Routes / Public Hostname** 里添加一条路由：子域名 + 域名（例如 `gw.example.com`，域名需托管在 Cloudflare），**Service URL 设为 `http://127.0.0.1:3082`**（与面板里显示的本机端口一致；自定义 `cloudflarePort` 时同步修改）。
4. 回到面板填入公开域名和 Token，点「开启命名 Tunnel」。插件会将网关设为常驻模式，启动本机专用入口和 `cloudflared`。面板确认公网入口可达后，生成“自动选择”二维码；DSH App 可使用公网 WSS 并保留局域网候选地址，小程序走鲸尾中继或局域网。
5. 以后启动 `dsh web` 会自动恢复已开启的 Tunnel；在面板点击「关闭 Cloudflare Tunnel」会停止插件管理的 `cloudflared` 并关闭本机专用入口。若手动关闭网关，Tunnel 会暂停，重新开启网关后恢复。

两种 Cloudflare 入口都只接受 `/ws/mobile` WebSocket，其他 HTTP 路径（包括 DSH WebUI 和 `/mgw` 管理接口）返回 404；设备凭证始终必需，即使本机 Debug 鉴权被关闭也一样。命名 Tunnel 的 Token 保存在 `<deviceFile>.cloudflare.json`（默认 `~/.dsh/mobile-gateway-devices.json.cloudflare.json`），权限为 `0600`，不会返回给浏览器。默认使用 DSH 私有的 `cloudflared-bin` 缓存，不读取系统或其他 App 的 `cloudflared`；每次启动 Tunnel 都校验缓存文件，只有缓存缺失或损坏时才下载固定版本并核对 Cloudflare 官方发布资产的 SHA-256。仅在显式配置 `cloudflaredPath` 时使用外部程序。使用自定义 `cloudflarePort` 时，命名 Tunnel 路由的 Service URL 端口也要相应修改。

### Linux 服务器（本 fork 定制）

上游把 Cloudflare Tunnel 限定在 Windows / macOS：自动下载只覆盖这两个平台的发布资产。本 fork 放开了 Linux：Cloudflare 官方为 Debian/Ubuntu 提供 GPG 签名的 `cloudflared` 包（[pkg.cloudflare.com](https://pkg.cloudflare.com/)），由系统包管理器负责来源可信，插件直接使用已安装的程序，不再自行下载。

安装（Debian / Ubuntu 源，以 root 执行一次）：

```bash
mkdir -p --mode=0755 /usr/share/keyrings
curl -fsSL https://pkg.cloudflare.com/cloudflare-main.gpg -o /usr/share/keyrings/cloudflare-main.gpg
echo 'deb [signed-by=/usr/share/keyrings/cloudflare-main.gpg] https://pkg.cloudflare.com/cloudflared any main' \
  > /etc/apt/sources.list.d/cloudflared.list
apt-get update && apt-get install -y cloudflared
```

安装后「鲸尾网关助手 → Cloudflare Tunnel」分组即出现在面板（与 Windows/macOS 相同）。插件按以下顺序定位程序：profile 配置里的 `cloudflaredPath`（绝对路径优先），否则在 PATH 中查找 `cloudflared`；都不存在时面板会提示上面的安装命令。其余行为（Quick / 命名模式、配对地址自动填入、Token 保存、`/ws/mobile` 之外一律 404）与 PC 完全一致；Linux 同样不会监听 DSH WebUI 或 `/mgw` 的对外路径。

#### 公网入口检测与状态含义

`state: online` 只表示 cloudflared 已注册隧道连接，不保证公开域名、TLS 或源站路由可用。状态 API 另外提供 `endpointHealth`（状态、提示、检测时间及错误码）和 `publicReady`。面板在连接后自动检测一次，也可点击「检测公网 DNS / TLS / WebSocket」重试；该按钮调用受现有管理鉴权保护的 `POST /mgw/cloudflare/check`，不会重启隧道。

检测使用本机系统 DNS 和严格证书校验的 HTTPS WebSocket 请求，不携带配对码或设备 Token，不跟随重定向。只有 HTTP 401 且移动网关回显本次随机探测标记时，才确认受鉴权保护的网关路由可达；代理或 Cloudflare Access 的普通 401 不会被当作成功。该标记只在缺少有效设备凭证的拒绝响应中回显，不授予任何访问权限。结果是一次本机网络快照，不保证手机网络、设备鉴权或会话同步成功。

本机解析失败不代表公共 DNS 记录必然不存在：刚创建记录时可能仍有 NXDOMAIN 缓存，也可能受本机 DNS、VPN 或代理影响。核对公开主机名和已代理 CNAME，再稍后重试，不要关闭 TLS 校验。插件目前使用 Tunnel Token 运行远程管理的隧道，该 Token 不会自动创建域名路由或 DNS；具备额外账户授权的 cloudflared CLI / Cloudflare API 可以配置这些资源，但不属于本检测功能。

### Tailscale（推荐长期使用）

1. 在电脑和 iPhone 安装 [Tailscale](https://tailscale.com/download)，并登录同一个 Tailnet。
2. 插件会自动探测本机 Tailscale 接口地址（`100.64.0.0/10` 或 `fd7a:115c:a1e0::/48`）并显示在「连接与配对」页。开启局域网入口后，同一 Tailnet 的手机可以直接使用 `ws://100.x.x.x:3081/ws/mobile` 配对，无需任何转发。
3. 需要 HTTPS / 浏览器访问时再执行 `tailscale serve --bg 3081`，用 `tailscale serve status` 查看 `https://<设备名>.<tailnet>.ts.net` 地址，把 `wss://<设备名>.<tailnet>.ts.net/ws/mobile` 填入「手动输入地址」后生成二维码。

局域网监听对 `100.64.0.0/10` 与 Tailscale IPv6 来源放行，鉴权规则与其他私有网络一致。Tailscale Serve 只允许同一 Tailnet 中符合访问规则的设备连接，并自动提供 HTTPS；可用 `tailscale serve reset` 停止转发。参见 [Tailscale Serve 文档](https://tailscale.com/docs/reference/tailscale-cli/serve)。

### EasyTier（无账号、免管理员的私有网络）

Tailscale 需要账号与 tailnet；EasyTier 只要「网络名 + 网络密钥」就能组网，适合不想注册账号、或已经用
EasyTier 把家里几台机器连起来的人。

1. 在插件设置里填 `easytierNetworkName`、`easytierNetworkSecret`（两端必须一致）和本节点的
   `easytierIpv4`（例如 `10.126.126.1`；留空会退化成 DHCP，单节点拿不到地址）。
2. 面板 →「连接方案」选择 **EasyTier 私有网络** → 点「启动节点」。插件会以 `--no-tun` 启动
   `easytier-core`（不装 TUN、不需要管理员权限），首次启动自动下载并校验 v2.7.1 二进制。
3. 节点 Running 后地址自动填入 `ws://10.126.126.1:3081/ws/mobile`，直接生成二维码。

无 TUN 节点仍会接受发往自身虚拟 IP 的 TCP，并转发到本机 `127.0.0.1` 的同一端口，所以
**局域网入口必须开启、`lanHost` 必须是 `0.0.0.0`**（默认值），否则入站连不进来。

注意：手机端也需要 EasyTier 客户端（同一网络名与密钥）才能访问这个地址。鸿蒙 App 目前还没有内嵌
EasyTier 引擎——OpenHarmony 官方贡献目录里的 `easytier-contrib/easytier-ohrs` 是后续接入路径，
详见 [docs/easytier-node.md](docs/easytier-node.md)。

## 网关配置方式总览

| 使用场景 | 推荐入口 | iOS WebSocket 地址 | 需要的额外配置 | 端口与鉴权 |
|---|---|---|---|---|
| 同一局域网 | 插件局域网入口 | `ws://<电脑局域网 IP>:3081/ws/mobile` | 无需 Helper 或 Nginx；电脑与 iPhone 位于可互访的局域网 | 仅对私有网络放行 TCP `3081`；保持鉴权开启 |
| 本机 iOS 模拟器 | DSH WebUI 本地入口 | `ws://127.0.0.1:<DSH WebUI 端口>/ws/mobile` | 无需 Helper、Nginx 或独立的 `3081` 端口 | 不开放任何外部端口；仅 Debug 时可关闭鉴权 |
| Linux 公网服务器 | 插件 Helper + Nginx + TLS | `wss://<服务器公网 IPv4>/ws/mobile` | 执行 `init`，再从 WebUI 填写公网 IPv4 | 云安全组放行 TCP `80/443`；不要公开 DSH 端口和 `3081`；必须鉴权 |
| 家用 Windows / macOS | Cloudflare 命名 Tunnel | `wss://<公开域名>/ws/mobile` | 在 Cloudflare 建立公开域名到 `127.0.0.1:3082` 的路由；面板填写域名与 Token 并开启 | 无需路由器端口转发；独立入口强制设备鉴权 |
| Linux 服务器（本 fork） | Cloudflare 命名 / Quick Tunnel | `wss://<公开域名或随机域>/ws/mobile` | apt 源安装 `cloudflared`（见上文），面板操作与 PC 相同 | 无需路由器端口转发；独立入口强制设备鉴权 |
| 家用 Windows / macOS | Cloudflare Quick Tunnel | `wss://<随机名称>.trycloudflare.com/ws/mobile` | 面板一键开启；重启或重连后地址变化需重新扫码 | 无需域名、账户或端口转发；独立入口强制设备鉴权 |
| 家用 Windows / macOS | Tailscale Serve | `wss://<Tailscale 域名>/ws/mobile` | 手动转发到 `127.0.0.1:3081`，将生成的地址填入 WebUI | 无需路由器端口转发；保持鉴权开启 |
| 任意平台（客户端需装 EasyTier） | 内嵌 EasyTier 节点 | `ws://10.126.126.1:3081/ws/mobile` | 填网络名 + 密钥 + 虚拟 IPv4，面板点「启动节点」 | 无需管理员权限；保持局域网入口与 `lanHost=0.0.0.0`；保持鉴权开启 |

## Linux 服务器公网入口管理

查看状态：

```bash
sudo env "PATH=$PATH" npx --yes dsh-plugin-weapp-gateway@latest status
```

移除公网入口：

```bash
sudo env "PATH=$PATH" npx --yes dsh-plugin-weapp-gateway@latest remove
```

## 更新插件

重新运行初始化命令会同时更新插件和系统 Helper：

```bash
npx --yes dsh-plugin-weapp-gateway@latest init
```

随后停止并重新启动 `dsh web`。

## 卸载插件

```bash
dsh plugin --profile web remove dsh-plugin-weapp-gateway
```

如需同时移除系统 Helper（不会删除现有 Nginx 公网配置）：

```bash
sudo env "PATH=$PATH" npx --yes dsh-plugin-weapp-gateway@latest remove-helper
```

## 常见问题

| 现象 | 处理方式 |
|---|---|
| 「设置」里没有“鲸尾网关助手” | 确认安装在 `web` profile，并完整重启 `dsh web` |
| iOS 收到 `503` | 回到 WebUI 开启“允许移动设备连接” |
| iOS 收到 `401` | 在 WebUI 重新生成二维码并配对 |
| Linux 服务器公网连接超时 | 检查云安全组、服务器防火墙和 TCP `80/443` |
| Linux 服务器公网地址没有显示 | 在“鲸尾网关助手 → 公网接入”填写公网 IPv4 并点击更新 |
| Cloudflare 下载失败 | 检查 PC 到 GitHub Releases 的连接；也可自行安装 cloudflared，并把 `cloudflaredPath` 设为可执行文件的绝对路径 |
| Quick Tunnel 重启后 App 无法连接 | Quick 地址可能已变化，在面板重新生成二维码并让 App 扫码更新配对；需要固定地址时改用命名 Tunnel |
| 面板提示未找到 cloudflared（Linux） | 按上文 apt 命令安装 Cloudflare 官方 `cloudflared`，或把 `cloudflaredPath` 指向已有可执行文件后重启 |
| Quick Tunnel 未能启动且 PC 已有 Cloudflare 配置 | Cloudflare 当前不支持 Quick Tunnel 与 `~/.cloudflared/config.yaml` 共用该配置目录；检查面板错误并按 [官方说明](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/do-more-with-tunnels/trycloudflare/) 处理 |
| Cloudflare 已连接但 App 无法访问 | 确认公开域名路由的 Service URL 是面板显示的 `http://127.0.0.1:<端口>`，并检查 DNS 与设备配对凭证 |
| 需要查看服务端日志 | 执行 `tail -f /tmp/mobile-gateway.log` |

## 源码开发

```bash
dsh plugin --profile web add file:/absolute/path/to/dsh-plugin-weapp-gateway
npm test
```

面板右上角“工具”菜单提供“重启当前网关”和“停止 DSH Web”。重启只在通过 `dsh web` 启动时可用，会结束当前 Web 进程并沿用原启动参数重新运行；重启时自动加入 `--no-open`，不会再打开新的浏览器标签页，当前标签页会等待恢复并刷新。重启后的进程在后台运行，不再由原 Terminal 前台任务管理；需要关闭时可在同一菜单点击“停止 DSH Web”，或在 Terminal 找到监听 Web 端口的 DSH 进程并发送 `SIGTERM`。重启期间连接会短暂中断，Quick Tunnel 的外网地址可能随之改变。源码修改后需重新安装插件并重启 `dsh web`。


## 官方语音输入

网关已接入 DSH 0.2.0-rc.2 官方实验性语音输入插件。移动端可以查询识别器、订阅模型准备进度、准备模型、设置识别偏好，以及提交录音取得文字。取消和断线会中止转写，结果不会自动发送给 Agent。

1. 在 DSH 插件管理中启用“语音输入”（`@deepseek-ai/dsh-experimental-voice-input-bundle`），下载并准备模型。
2. 客户端通过已配对的 control WebSocket 查询 `speech-catalog`，确认插件可用及模型 `ready`/`standby`。
3. 长按录音、松手后，将完整音频转换为 16 kHz 单声道 PCM16 WAV，通过 `speech-transcribe` 上传 Base64。
4. 收到 `speech-transcript` 后将文字填入输入框，用户确认后使用现有 `message` 发送。

模型运行在 DSH 电脑上，手机无需携带识别权重。当前只提供完整录音转写；客户端的录音按钮、权限申请和音频转换仍须接入。接口、准备流程和错误处理见 [协议说明](PROTOCOL.md#官方语音输入speech-input-v1)。

可用已安装的官方插件核对真实 WAV 校验（识别 Provider 使用测试替身，不下载模型）：

```bash
DSH_INSTALL_ROOT=/absolute/path/to/@deepseek-ai/dsh node test/speech-official.test.mjs
```
