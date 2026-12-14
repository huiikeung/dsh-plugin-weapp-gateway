# 版本记录

## 0.13.19（DeepSeek 朗读语音输出 + 测试与包元数据修复）

版本发布状态：已发布。

### 新增

- 同步上游 0.13.0 语音能力：hello capabilities 新增 `speech-output-v1`；新增 `speech-synthesize` /
  `speech-stop` 请求，经 Host 的 `textToSpeech` 服务用 DeepSeek 账号/API Key 合成 24 kHz PCM 朗读音频
  （1–160 字符；不向手机下发凭证；云服务错误仅回笼统错误码）。

### 修复

- 恢复 `package.json` 的 `engines.node` 要求（`>=24.9`），此前合并上游 v0.12.4 时丢失。
- 同步 `test/auth.test.mjs` 的能力断言：补 `speech-output-v1` 与 `device-tool-receipts-v2`。

## 0.13.18（连接器回执：代理提醒/日历降级、健康可用性）

版本发布状态：已发布。

### 新增

- hello capabilities 新增 `device-tool-receipts-v2`：手机端据此在 alarms / reminders 回执中追加
  `deliver`（`agent-reminder` = 系统代理提醒；`calendar-event` = 未获「代理提醒」权益时降级写入日历），
  模型可如实说明是系统提醒还是日历降级，避免谎报「系统闹钟已创建」。
- 工具结果校验放行 `deliver` 字段（alarms.create / alarms.list / reminders.create / reminders.list）。

### 修复

- `phone_alarm_create` / `phone_reminders_create` / `phone_alarms_list` / `phone_reminders_list` /
  `phone_health_daily_summary` 的工具描述补充鸿蒙限制语义：未获代理提醒权益时只能降级日历；
  健康未申请「运动健康服务」/未授权时 `availability` 非 ok，null 指标不能当作 0 或读取成功。

## 0.13.17（P2P 传输开关独立持久化 + Cloudflare 限流退避）

版本发布状态：已发布。

### 修复

- `/mgw/connection` 不再按 route 改写 WebRTC 设置。此前非 p2p/auto 的线路会被强制写成
  `enabled=false` + `ws-only`，用户切换过一次线路后「优先 P2P」永久变灰，面板误报「组件未就绪」。
- `transport-negotiation` 的 `runtime` 只表达组件加载情况，不再因开关关闭而报 `disabled`。
- Cloudflare quick tunnel 被限流（429）时不再每 10 秒重拉：改为指数退避，429 固定等 5 分钟；
  并修掉「429 日志不含 ERR 导致 diagnostics 抓不到」的识别缺陷。

### 新增

- `GET/POST /mgw/webrtc`：独立读写 P2P 传输设置并单独持久化（`gatewayState.setWebrtc`）。
- 面板 P2P 卡片新增持久化开关，切换连接方式不会改变它；WebRTC 默认开启（`prefer-webrtc`）。

## 0.13.4（EasyTier 对端计数与面板密钥显示修复）

版本发布状态：已发布。

### 修复

- `parseEasytierPeerTable()` 跳过 `cost=local` 行：`easytier-cli peer` 表格第一行是本机自己，
  之前被当成对端，导致网关面板的对端数总比手机端多 1。
- `/mgw/status` 里的 `easytier` 快照新增可选 `secret`，但**仅对回环请求**下发：
  面板读的是状态接口而不是 `/mgw/easytier`，此前点「显示」拿到的是空串。
  跨机器访问时保持留空，避免密钥随状态接口外泄。

## 0.13.3（EasyTier 网络密钥持久化 + 已配对手机自动同步参数）

版本发布状态：待发布。

### 修复

- EasyTier 网络密钥改为启动时生成并持久化到 `~/.dsh/easytier/easytier-overrides.json`：此前密钥只在需要时生成、重启后可能丢失，手机要反复重新扫码；现在重启沿用同一密钥。
- 面板/接口提交空密钥不再覆盖已有密钥，避免手机端已落库的密钥当场失效。

### 新增

- 新增 `gateway-easytier` 查询帧（仅已配对设备可用）：手机连上后自动拉取当前网络名、网络密钥、网关虚拟 IP 与节点状态；网关重启或更换密钥后手机自动校正，不必重新扫码。

## 0.13.1（route=auto 纳入 EasyTier + 扫码后自动关闭二维码弹窗）

版本发布状态：待发布。

### 新增

- `route=auto` 把内嵌 EasyTier 当作「在家」的一档：节点在运行且回环就绪时，候选地址按
  局域网 → EasyTier → Tailscale → 公网 排列；配对载荷同样带上 `easytier` 参数，手机扫码即可
  落库并拉起内嵌引擎，不必先手动选「EasyTier 线路」才拿到网络名/密钥。

### 修复

- 标准 App 二维码弹窗扫码后不消失：`createPairing` 分支没有记住 `pairing.id`，轮询
  `/mgw/status` 时无法判断该码已被消费；现在与 `pairFor()` 一致记录 id，扫码后自动关闭弹窗。

### 依赖与同步

- 同步上游 DS-Bot 头像引擎 vendor：`characters.mjs` 改为轮廓 + 眼睛挖孔口径、新增 `lru.mjs`
  缓存，`inks.mjs` 导出 `inkName`；`package.json` 补 `packageManager`。

## 0.13.0（同步上游 0.12.5：DS-Bot 事件流续订 + 生成图片同步）

版本发布状态：待发布。

### 同步上游

- 合并方式：上游历史与本 fork 无关（此前的 0.12.4 是手工导入文件树，不是真实 merge）。本次用本地 graft 把导入提交 `617bc68` 接到上游 `f018bd5`（v0.12.4 含 PR #48 的树）上做三方合并，合入上游 `7f1a983`（v0.12.5）；replace ref 只存在本地，不推送，后续可继续正常 `git merge upstream/main`。
- DS-Bot 事件流续订（`lib/bot-bridge.mjs`）：`readBotFeed` 解析 SSE `id:` 与 `: rotate` 注释；`followFeed` 在 DS-Bot 轮换 HTTP feed 时带 `last-event-id` 重新订阅，并跳过续订产生的重复 `hello.resumed`，手机端订阅不再因轮换中断。
- 生成图片同步（`lib/bot-images.mjs`）：失败回合向移动端输出脱敏、截断后的错误详情；群组/协作者会话按用户回合补 `error` 历史项，失败回合与生成图片不再错位。
- 文档与版本：README / README.zh-CN 增加 GenUI 交互回复安装说明；`package.json` 升至 0.13.0。
- 补齐 0.12.4 手工导入时遗漏的上游文档与 lockfile（`README.en.md`、`README.zh-CN.md`、`docs/*`、`pnpm-lock.yaml`），与上游 0.12.5 对齐。
- 上游 PR #48「记录配对设备活跃」的日志（配对设备非 `ping` 请求每 30 秒记一条 `device active (type=...) device=...`）此前已随 0.12.4 导入，本次合并保留。

### 保留的鲸尾定制

- DeepSeek 网页会话导入（`lib/deepseek-import.mjs`、Host 路由 `/api/deepseek-chat-import/archive`、capability `deepseek-chat-import-v1`）。
- EasyTier 内嵌节点（`lib/easytier-bin.mjs` / `lib/easytier-node.mjs`、`/mgw/easytier` 面板接口、配对 `route=easytier`）。
- 设备命名与可信设备（`lib/device-name.mjs`、`/mgw/devices` 的 platform / connectorStatus / modules / model、重命名接口）。
- 小程序 / App / 鸿蒙能力隔离（clientKind 打标、`pairFor`）。
- Tailscale 内嵌节点、配对候选排序、Windows 单实例锁修复。
- 投影瘦身（mobileContext / costMeter `summary: false`）、history / sessions 帧瘦身、查询短 TTL + stale-while-revalidate。
- 面板鲸尾定制（品牌、鸿蒙安装引导、中英日多语言、UI 测试）。

### 测试

- `npm test`：退出码 0，脚本 56 条命令全部通过；29 个 TAP 汇总均 `# fail 0`（357 个断言通过，webrtc 有 1 条按设计 skip）。
- `npm run test:official`：未运行 —— 本机没有可用的 `@deepseek-ai/dsh` 安装根目录（DSH 发行版为 asar 打包，`app.asar.unpacked/dsh` 只含原生模块），官方测试需要 `DSH_INSTALL_ROOT` 指向完整 DSH 安装。

## 0.9.5（EasyTier 内嵌节点 + 第二条私有网络线路）

版本发布状态：已发布。

### 新增

- 网关内嵌 EasyTier 节点 `lib/easytier-node.mjs`：以 `easytier-core --no-tun` 运行，不创建 TUN、不需要管理员/root；
  网络名与密钥写进 `0600` 的 TOML 配置文件（不出现在进程命令行），状态由 `easytier-cli node/peer` 表格推断，
  进程存活不等于可连接。
- 无 TUN 节点仍会接受发往自身虚拟 IP 的 TCP 并转发到本机 `127.0.0.1` 的同一端口（实测 3081/3399 均成立），
  因此网关不需要任何端口映射：配对地址就是 `ws://<虚拟IP>:<局域网监听端口>/ws/mobile`。
- 二进制获取 `lib/easytier-bin.mjs`：固定 v2.7.1（与手机端 Rust 引擎同版本；GitHub 上该标签为 pre-release）、按平台映射 release 资产、下载后用 release 摘要做 sha256 校验、
  解压出自带的最小 zip 读取器（无新依赖），缓存到 `~/.dsh/easytier/bin/`；`easytierCorePath` 可指向自装二进制，
  `easytierDownloadBase` 可换镜像。
- 新设置：`easytierMode`（auto/embedded/off）、`easytierNetworkName`、`easytierNetworkSecret`、`easytierIpv4`、
  `easytierPeers`（默认公共共享节点，可换自建）、`easytierListenPort`、`easytierRpcPort`、`easytierHostname`、
  `easytierCorePath`、`easytierDownloadBase`。
- 新接口：`GET /mgw/easytier`（刷新后返回节点快照）、`POST /mgw/easytier`（start/stop）；
  `/mgw/status` 增加 `easytier` 与 `easytierUrl` 字段；`POST /mgw/connection` 接受 `easytierUrl`。
- 配对路线 `route=easytier`：`POST /mgw/pair` 只接受 `ws://` + EasyTier 虚拟网段地址（节点已知自身地址时要求同 `/24`，
  `100.64/10` 等 Tailscale 网段拒绝），局域网未监听、`lanHost` 不含回环、节点未运行都返回 409；
  载荷与 `route=tailscale` 一致只带 `routes.lan`，不泄露公网与中继。
- 网关面板 EasyTier 卡片的「网络密钥」改成打码输入 + 右侧「显示/隐藏」按钮（抄给手机时临时可见），
  与手机端设置页的密码框一致；密钥本身仍然不会出现在状态接口里（状态只暴露 `secretSet`）。
- EasyTier 自动填写：`GET /mgw/easytier` 返回 `suggested`（网络名统一 `dsh-easytier`、虚拟 IP `10.144.144.1`、
  节点名按平台 `dsh-easytier-win|-mac|-linux`、随机密钥），面板加「自动填写」按钮；`POST /mgw/easytier` 支持改 `hostname`；
  `route=easytier` 的配对载荷新增 `easytier: { network, secret, gatewayIpv4, listenPort }`，网关没密钥时先补一个再发码，
  手机扫码即可自动填好网络名/密钥/虚拟 IP（网络名两端一致，节点名按客户端区分）。
- EasyTier 跨网络自动重连：`route=easytier` 的配对载荷 `easytier.peers` 现在同时带
  「局域网直连地址」+「公共中继 `tcp://public.easytier.top:11010`、`udp://...:11010`」，
  手机扫码后一次性拿到两条路：在家走局域网直连，切到蜂窝/外部 Wi-Fi 自动改走中继，不需要手动改对端。
- 面板直接配置 EasyTier：卡片里新增「网络名称 / 虚拟 IPv4 / 网络密钥 / 对端节点」四个输入 + 「保存并启动」，
  走 `POST /mgw/easytier`（新增字段提交）写入 `~/.dsh/easytier/easytier-overrides.json` 并按新配置重启，
  不再需要先去插件设置里填 `easytierNetworkName` 再回来启动；缺网络名/虚拟 IP 时的报错也改成说清去哪儿填。
- 面板：连接方案新增「EasyTier 私有网络」，选中后自动填入节点地址并展示 EasyTier 卡片（状态灯、网络名、虚拟 IP、
  对端数、启动/重新连接/停止），`lanHost` 不含回环时给出明确提示。
- 文档：新增 [`docs/easytier-node.md`](docs/easytier-node.md)（工作原理、实测记录、设置、状态、配对语义、
  鸿蒙端 `easytier-contrib/easytier-ohrs` 接入路径、排错表），README 增加 EasyTier 小节与配置总览行。

### 设计取舍

- 默认 `easytierMode=auto` 但没填网络名时**不启动、不下载**：避免凭空起一个等待组网的节点。
- 虚拟 IPv4 必填：`-d`（DHCP）需要网络里已有节点分配地址，实测单节点拿不到地址，静默空地址会让二维码失效。
- 局域网监听必须包含回环地址：EasyTier 把入站连接转发到 `127.0.0.1:<同端口>`，`lanHost` 填具体网卡地址时节点会是
  「Running 但连不进来」，状态里用 `loopbackReady` 明确表达这一条件。
- 自动选路加入 `easytier`（此前因「手机端还没有内嵌引擎」被排除，该前提已不成立）：手机端已有 `libeasytier_ohos.so` 与完整页面，`GatewayClient` 也实现了三档切换——Wi-Fi/在家走局域网与 EasyTier，蜂窝/在外面走 Tailscale，没有 Tailscale 再退到 Cloudflare/公网。网关只负责把三档按 `局域网 → EasyTier → Tailscale → 公网` 的次序放进候选，不下发连不上的地址（EasyTier 必须 `state=running` 且 `loopbackReady` 才带上）。

### 验证

- 新增 `test/easytier-node.test.mjs`（模式/IPv4/对端解析、TOML、命令行参数、cli 表格解析、未配置/缺地址/缺二进制/
  自定义路径四条启动分支）、`test/easytier-binary.test.mjs`（资产映射、zip store+deflate 解包、摘要校验、缓存复用、
  缺可执行文件与 404）、`test/easytier-route.test.mjs`（状态字段、`/mgw/easytier` 启停拒绝、`route=easytier` 409、
  `easytierUrl` 落盘与非法地址拒绝），`test/connection-choice-ui.test.cjs` 增加 2 条面板用例。
- v2.7.1 复核（2.6.4 → 2.7.1 升级）：`--check-config` 接受同一份实例配置；`--no-tun` / `--port-forward` / `--rpc-portal`
  参数与 `easytier-cli node/peer` 表格结构不变；无 TUN 入站仍转发到本机 `127.0.0.1` 同端口
  （实测 `10.126.126.1:3081` 命中本地 HTTP 服务）；两端均 2.7.1 时经 port-forward 的 `ws` 握手可完成配对。
  日志前缀由 `easytier::` 改为 `easytier_core::`，过滤已兼容两边。
- 真机验证（Windows、非管理员）：两节点 `--no-tun` peering 成功，从对端经数据面访问 `10.126.126.1:3081` 命中网关
  本地 HTTP 服务；带 TUN 启动失败（`Failed to create adapter`）；DHCP 单节点无地址；公共共享节点在本机网络握手超时。

## 0.9.4（可信设备命名与机型识别 + 面板布局修复）

版本发布状态：已发布。

### 新增

- 设备显示名回退模块 `lib/device-name.mjs`：App 未上报名称时按「客户端类型 > User-Agent > 连接器 platform」
  回退出「鸿蒙设备 / iPhone / Android 手机 / 微信小程序」等可读名称，只替换从未命名过的设备。
- 可信设备行新增「重命名」按钮，调用 `POST /mgw/devices/<id>/rename`；名称去除首尾空白后最长保留 80 字符。
- 手机连接器 `device-tools-register` 支持可选 `model`（真实机型，≤80 字符）：设备仍叫「未命名设备」时
  自动以其命名；`/mgw/devices` 额外返回 `platform`、`model`、`connectorStatus`、`modules`，
  面板优先显示具体机型（如 HUAWEI Mate 90 Pro Max），缺失时回退平台名。
- 中继连接器 stderr 转发到网关日志，便于排查设备名上报失败。

### 修复

- 可信设备三个操作按钮（重命名 / 设为小程序 / 吊销）收进同一行，不再被挤到第二行。
- 可信设备最后一行去掉自身底边，避免与外层 section 的底边并排成双线。

### 验证

- 全量 `npm test` 通过（WebRTC 用例因本机缺依赖跳过）；新增 `test/device-name.test.mjs`、
  `test/device-tools.test.mjs` 命名与机型用例；测试环境固定 `tailscaleMode=off`，避免本机内嵌
  Tailscale 节点干扰 auth/lan/multi-gateway 用例。

## 0.9.3（鸿蒙安装引导 + 侧边栏与配对体验修复 + Tailscale 单实例）

版本发布状态：已发布。

### 新增

- 「安装应用」新增鸿蒙入口，排在 Android/iOS 之前并默认选中；使用华为应用市场邀请测试（尝鲜应用）链接，
  附四步引导、发布范围提示与邀请测试页截图；鸿蒙版本号独立维护（`HARMONY_APP_VERSION`，当前 1.3.0）。

### 修复

- 网络检测页整块重复：删掉 `ServerNetworkDiagnostics` 的第二处（残留的 `activeSection === 'network'` 条件渲染）。
- 侧边栏底部入口：文案统一为「鲸尾网关助手」；补 `mgw-footer-button` 类名让 `panelCss` 的 `flex-wrap` 生效，
  宽模式入口独占一行，不再与其它按钮同行、文字折行。
- 恢复扫码成功后自动关闭二维码弹窗（合并上游 v0.12.4 时丢失的 `pendingPairings` 轮询检测）。
- Tailscale Duplicate node key：Windows helper 单实例锁改为命名互斥体；spawn 前接管同 state-dir 的存活实例，
  `start()` 加并发互斥，锁拒绝（exit 3）不再触发重拉。

## 0.9.1（iOS 卡顿修复 + 小程序 / App 能力隔离）

版本准备日期为 2026 年 11 月 29 日。

### 修复 iOS 连接本网关卡顿（连上游网关流畅）

- 根因：`mobileContext`（单会话实测 286KB）与 `costMeter` 两个本项目私有投影没有声明 `wire.summary: false`，而 DSH 会话列表默认把 summary 投影塞进每个列表项，导致每次 `session/list` 变成数 MB、宿主序列化 0.5–1 秒。两个投影已标记 `summary: false`（上下文看板/额度查询走投影全量读取，不受影响）。
- `history` / `session-snapshot` 帧同样剔除这两个 key：单帧 383KB → 约 100KB，iOS 打开会话/刷新时少解析约 300KB。
- `sessions` / `host` / `workspaces` 读查询增加短 TTL（1.5s / 5s / 3s）+ stale-while-revalidate 缓存，App 轮询不再反复打宿主。

### 连接稳定性

- 握手不再等待宿主 workspace-changes 探测（此前每条连接多等最多 4 秒，表现为“连接超时/一直加载”）。
- 所有异步请求异常都必须回 `error` 帧；普通查询加 15 秒上限并返回 `request-timeout`（安装/更新等长任务不设限）。
- 断线日志记录 close code / reason / route / channel / deviceId，便于区分网络断开、App 主动断开与网关侧关闭。

### 小程序与 DSH App / 鸿蒙能力隔离

- 小程序二维码配对会打 `clientKind=mini` 标记；只有小程序连接才宣告并允许调用额度、上下文看板、账号等重磅能力，App 调用返回 `capability-not-enabled`。
- ClawBot（`wechat-clawbot-control-v2`）与 `session-resume-v1` 为小程序与 App/鸿蒙共享能力。
- 「可信设备」列表可直接切换设备的小程序 / App 类型；恢复此前合并中丢失的小程序二维码 `pairFor`。

### Tailscale 与连接方案

- 恢复 Tailscale 优先：内嵌 tailnet 节点 Running 时，状态 `publicUrl` 与 App 配对候选把 Tailscale 地址排第一（鸿蒙 App 内嵌 tsnet 直接匹配）；局域网、Cloudflare 作为后续兜底。
- App 二维码携带连接方案（auto / lan / cloudflare / tailscale），后端按方案排序；显式选择 `lan` 时只下发局域网，兼容旧版 iOS。
- 内嵌 Tailscale 节点配置卡片（启动隧道 / 去授权 / 节点名 / Auth Key）前移到地址输入框上方。

### 面板

- 侧边栏插件区打开时使用内嵌页面样式：去掉边框/圆角/阴影与关闭按钮，透明背景填满右侧页面。
- 恢复「自动选择（公网优先，局域网兜底）」连接方案。
- 网络检测、设备权限移回右侧内容区（此前渲染在菜单栏下方）。
- 补充英文/日文文案；日志超过 8MiB 自动轮转，`query ok` 追踪改为 `DSH_WEAPP_VERBOSE=1` 开启。

### 验证

- 全量 `npm test` 通过（0 失败）。

## 0.8.72（插件设置字段级文案 + web 提供方列表）

版本发布状态：已发布。补齐 fork 与上游在插件设置文案与 web 提供方发现上的差距。

### 新增功能

- `plugin-settings` 下发字段级文案：`schemaFieldLabels()` / `pickLocaleText()` 从 schemastery refs 树读取
  `meta.description`（字符串或多语言对象均可），`role=secret` 字段跳过；单命名空间与全量视图都带 `labels`。
- `web` 能力新增 `listProviders` 转发（对齐桌面端 `ctx.remote.web.listProviders`），手机设置页动态列出
  已注册的搜索/获取提供方。

## 0.8.71（会话置顶协议对齐上游）

版本发布状态：已发布。对齐上游 `dsh-plugin-mobile-gateway` 的会话置顶协议，补齐 fork 缺口的 `session-pin-v1`。

### 新增功能

- 新请求 `session-pin`（`sessionId`、`pinned`、`requestId?`）：走 Host 与 WebUI 共用的
  `workspace.pinSession` / `workspace.unpinSession`，成功回 `session-pin-set`；`pinned` 非布尔值返回
  `bad-request`，不存在的会话返回 Host 的 `session/not-found`。
- 新帧 `session-pins`（`pinnedSessionIds`）：网关从 workspace baseline 缓存完整置顶集合，
  新设备连接（非 `conversation` 通道）先收到当前集合，之后 WebUI/App/其他客户端的置顶变化再推一份完整集合，
  最近置顶的排在前面。写入回执不携带集合，避免延迟响应覆盖别的客户端刚发布的顺序。
- hello 能力新增 `session-pin-v1`；宿主适配器新增 `workspace.pinSession` / `workspace.unpinSession` 透传。

### 文档与测试

- `PROTOCOL.md` 增加 `session-pin` 请求行、`Session 置顶` 小节与 `session-pins` 帧说明。
- `test/gateway.test.mjs` 新增置顶用例：能力声明、连接基线集合、置顶/取消置顶回执与广播、
  `bad-request` 与 `session/not-found` 错误路径。

## 0.8.70（Bot 模式网关侧接入）

版本发布状态：已发布。

### 新增功能

- 移植上游 Bot 桥：`lib/bot-bridge.mjs`、`lib/bot-images.mjs`、`lib/bot-avatars.mjs`（含 vendored DS-Bot 角色定义），
  经 `connection.createSharedFetchHandler('/api')` 桥接宿主 DS-Bot 的固定 `/api/bot` 与 `/api/bot/feed`，
  不新增监听端口、不代理任意 URL。
- 宿主适配器新增 `bot` 通道：`bot-call`（读/写端点白名单、30s 超时、4 MiB 帧上限）、`bot-subscribe` / `bot-unsubscribe`
  （每条设备连接一个订阅，断线释放上游 reader）、Bot 图片分块（384 KiB/块、单图 ≤16 MiB、SHA-256 rev）；
  `send-attachments` 复用官方会话提交入口与已配对设备的上传回执。
- hello 能力新增 `bot-v1`；Bot hello 追加 `agent-image-refs` / `image-chunks` / `markdown-image` 与 `imageBridge` 声明。
- 测试：新增上游 Bot 桥契约测试 26 项（`test/bot-bridge.test.mjs`、`test/bot-images.test.mjs`）与网关适配器接线测试 4 项
  （`test/bot-adapter-wiring.test.mjs`）。


## 0.9.0

版本准备日期为 2026 年 11 月 29 日。

### 同步上游 v0.12.4

- 合并上游 Clarklevis1995/dsh-plugin-mobile-gateway v0.12.4 的全部界面与功能：WebRTC/P2P 传输协商与 STUN、连接向导、传输偏好、界面语言、Tailscale 地址检测、安装引导、设备权限、手机连接器上下文开关、Bot 群/置顶、RC.5 兼容等。
- 保留本仓库自有特性：鲸尾小程序配对与中继、内嵌 Tailscale 节点、插件在线更新、侧边栏入口与配对模块开关、ClawBot、成本计量、上下文看板、DeepSeek 账号、会话恢复。
- 新增依赖 werift 0.25.2；新增 `device-tools-v1` 等能力；全量测试通过。

## 0.12.1

版本准备日期为 2026 年 11 月 14 日，当前状态为待发布。

### DSH 0.2.2-rc.3 兼容性

- Host 适配基线更新至 RC.3；修复新版团队投影不含 `members` 导致的 `internal: invalid team projection`。查询、历史/会话快照、控制基线、批量和旧式投影统一兼容，保留 `enabled/tasks/failure` 与严格类型校验。
- 适配新版子代理继续对话与 `interruptByUser` 中断接口；写入前验证直接父子地址，RC.1 宿主保留旧请求路径。
- 新增 `agent-team-mode-v1`，支持根会话开启/关闭 Team 模式，写入后读取宿主投影确认结果；保留历史任务和子代理，旧 RC.1 不提供此写能力。App 按 capability 接入。
- 更新团队 App 接入指南：成员目录、enabled 空团队、ownerId/name 匹配与多层身份路径。移动协议仍为 3，Session 格式仍为 4；详细升级评估、移动端工作项及验证边界见 [RC.3 兼容性说明](docs/dsh-0.2.2-rc.3-compatibility-audit.md)。

## 0.12.0

版本准备日期为 2026 年 11 月 5 日。

### 运行环境与兼容性

- Host 适配基线更新至 DSH 0.2.2-rc.1，最低 Node.js 版本提高至 24.9。
- 适配 Host 的 `changes[]` 批量投影，恢复任务、目标、轮次大纲、团队、子代理和待处理消息的实时同步。
- 适配新版图片读取参数，通过会话历史定位完整附件引用，支持用户图片、工具生图、PTC 图片及深历史读取，并保留会话范围校验。
- Session 持久格式为 V4，移动端通过新增 capability 发现对应能力。

### 新增功能

- `message-quotes-v1` 支持有序文字与引用片段。引用按 DSH Web 的 Markdown 规则保存，实时、历史和排队消息提供紧凑预览数据，排队消息支持引用编辑。
- 普通消息的显式 `requestId` 传递至 Host，用户实时消息提供对应 ID，便于移动端关联发送确认与历史回显。
- `schedule-management-v2` 提供宿主级分页、任务详情、创建、修改、暂停、恢复、立即执行和清理已结束任务，支持既有会话、首次新建并复用会话、每次新建会话三个投递目标。
- 定时任务编辑通过 `expectedUpdatedAt` 检测并发冲突，旧移动端的列表、编辑和删除请求通过适配层转换。
- `plugin-updates-v1` 提供可更新版本查询、插件更新、更新进度、旧版本恢复结果及 Markdown 详情读取。
- 插件“通用设置”新增界面语言选项，默认跟随 DSH 并即时更新。可手动选择简体中文、English 和日本語，偏好保存在当前浏览器。DSH 其他语言使用英文显示。

### 移动端接入

聊天引用、宿主级任务与插件更新页面按 `hello.capabilities` 接入。字段、请求与响应示例、冲突处理、断线恢复和双平台验收用例见 [DSH 0.2.2-rc.1 移动端适配说明](docs/dsh-0.2.2-rc.1-mobile-integration.md)。

### 验证

网关完整回归、官方 0.2.2-rc.1 发布包的隔离契约检查以及 npm/pnpm 安装检查已通过。语言功能通过 28 项界面检查，并验证了真实 DSH LocaleRuntime 的订阅与切换。真实 Android/iOS 页面、插件更新与任务触发需完成端到端联调。
