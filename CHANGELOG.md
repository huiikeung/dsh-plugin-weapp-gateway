# 版本记录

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
