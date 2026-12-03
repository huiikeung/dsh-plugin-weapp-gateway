# EasyTier 节点：不占 TUN、不需要管理员权限的第二条私有网络线路

插件里现在有两条「私有网络」线路：Tailscale（`docs/tailscale-node.md`）和 EasyTier（本文）。
两者目标相同——让手机/其它设备通过一层私有网络访问网关，不必暴露公网端口——但账号模型不同：

| | Tailscale | EasyTier |
|---|---|---|
| 账号 | 用户自己的 tailnet（官方或自建 Headscale） | 无账号，靠 **网络名 + 网络密钥** 组网 |
| 身份 | Auth Key / 浏览器授权 | 网络密钥本身就是入场券 |
| 发现/中继 | 官方控制面 | 用户自建节点，或公共共享节点 `public.easytier.top` |
| 运行方式 | tsnet 用户态节点 | `easytier-core --no-tun` 用户态内核节点 |
| 手机端 | App 内置 tsnet 引擎（`libtailscale_go.so`） | 需要 EasyTier 客户端；OpenHarmony 有官方贡献的 `easytier-ohrs` 绑定 |

## 工作原理（已实测）

网关以 `--no-tun` 运行 `easytier-core`：不创建 TUN 设备、不需要管理员/root。
关键行为是 **无 TUN 节点仍然可以被动接受发往自己虚拟 IP 的 TCP 连接，并把这些连接转发到本机
`127.0.0.1` 的同一端口**：

```
手机/其它节点  ──TCP──▶  10.126.126.1:3081      （EasyTier 虚拟网）
                              │  内核数据面（easytier::gateway::tcp_proxy）
                              ▼
                        127.0.0.1:3081           （网关自己的 WebSocket 监听）
```

所以网关**不需要**为 WebSocket 再做端口映射，也不需要 `--port-forward`；配对地址就是
`ws://<虚拟IP>:<局域网监听端口>/ws/mobile`。

由此得到两条硬性约束（状态里各自有字段）：

- **局域网入口必须开着**（`lanEnabled`）：它是唯一被转发的端口来源；
- **局域网监听必须包含回环地址**（`lanHost = 0.0.0.0` / `::` / `127.0.0.1`）。若把 `lanHost` 设成某个具体网卡地址，
  节点会显示 Running 但入站连不进来，状态里 `loopbackReady=false` 并在面板给出提示。

### 本机实测记录（v2.7.1 / Windows，无管理员权限）

| 项 | 结果 |
|---|---|
| `--no-tun` 启动 | 正常，无需 TUN 权限 |
| 与另一节点 peering | 正常（`peer` 表格显示 `p2p` / `tcp`） |
| 入站到虚拟 IP 的 TCP | 正常：`10.126.126.1:3081` → 本机 `127.0.0.1:3081`；换到任意端口 `3399` 同样成立，关闭的端口正常失败 |
| `-d`（DHCP）单节点 | **拿不到地址**：DHCP 需要网络里已有节点分配，所以插件要求显式填虚拟 IPv4 |
| 带 TUN 启动（不加 `--no-tun`） | 非管理员下失败：`Failed to create adapter`（wintun 需要管理员），因此默认走 `--no-tun` |
| 公共共享节点 peering | 本机网络下握手超时（`WaitRespError`）；只用 `easytierPeers` 直连或自建节点即可，不做依赖 |

## 插件设置

| 设置 | 默认 | 说明 |
|---|---|---|
| `easytierMode` | `auto` | `auto`：配好网络名就启动；`embedded`：强制启动；`off`：完全不动 |
| `easytierNetworkName` | 空 | **必填**。同一网络名 + 同一密钥的设备互通 |
| `easytierNetworkSecret` | 空 | 网络密钥，写进 `0600` 的 TOML 配置文件，不出现在进程命令行 |
| `easytierIpv4` | 空 | 本节点虚拟 IPv4，例如 `10.126.126.1`。空值会退化成 DHCP，单节点拿不到地址，所以不推荐 |
| `easytierPeers` | `tcp://public.easytier.top:11010` | 发现/中继节点，逗号或空格分隔，可换成自建节点；留空表示只监听直连 |
| `easytierListenPort` | `11010` | EasyTier 自己的隧道监听端口（不是 WebSocket 端口） |
| `easytierRpcPort` | `15878` | 管理 RPC 端口，只监听 `127.0.0.1`，`easytier-cli` 用它读状态 |
| `easytierHostname` | `dsh-gateway-<平台>` | 虚拟网内的主机名 |
| `easytierCorePath` | 空 | 指向自己安装的 `easytier-core`（离线/内网）；填了就完全不走下载 |
| `easytierDownloadBase` | 空 | 下载镜像前缀，例如 `https://mirror.example.com/easytier/v2.7.1` |

## 二进制获取

插件不在 npm 包里带 30MB 的 Rust 二进制：需要时按平台从 GitHub Releases 下载**固定版本 v2.7.1**，
并用 release 页面公布的 `sha256` 校验后才落盘：

- 缓存目录：`~/.dsh/easytier/bin/v2.7.1-<platform>-<arch>/`（`easytier-core` 与 `easytier-cli`）；
- 支持平台：`windows-x86_64/arm64/i686`、`macos-aarch64/x86_64`、`linux-x86_64/aarch64/armv7/riscv64`；
- 摘要不符、平台不支持、缺少可执行文件都会直接失败，不会带着半个二进制启动；
- 离线环境：把 `easytierCorePath` 指到现成的 `easytier-core` 即可（此时状态里 `coreSource=custom`）。

> 版本说明：v2.7.1 在 GitHub 上标记为 **pre-release**（最新正式版仍是 v2.6.4）。这里 pin 2.7.1 是为了与
> 鸿蒙 App 内嵌的 Rust 引擎（直接编 v2.7.1）版本一致，避免两端内核差异。2.7.1 的 CLI 参数、实例配置键
> （`[flags] no_tun`、`listeners`、`[network_identity]`）与 `easytier-cli node/peer` 表格结构都与 2.6.4 相同；
> 唯一可见差异是日志前缀从 `easytier::` 变成 `easytier_core::`（网关日志过滤已同时兼容两种）。

### 在哪里填这几项

两种入口，效果一样（面板入口会写进运行期覆盖文件，重启 DSH 后照样生效）：

1. **网关面板（推荐）**：DSH 侧栏「鲸尾网关助手」→「连接方案」选 **EasyTier 私有网络** → 卡片里直接填
   `网络名称` / `虚拟 IPv4` / `网络密钥` / `对端节点` → 点「保存并启动」。
   写入 `~/.dsh/easytier/easytier-overrides.json`（权限 0600），优先级高于插件设置。
2. **DSH 插件设置**：DSH 设置 → 插件 → `dsh-plugin-weapp-gateway` → 设置，改 `easytierNetworkName` 等字段；
   这类设置是插件启动时读取的，保存后需要重启 DSH。

没填网络名时节点不会启动，面板/状态里会直接提示「还没配置 EasyTier 网络名」，不会静默失败。

### 自动填写（网络名 / 虚拟 IP / 密钥）

面板和手机都能一键填好，规则如下（两端必须遵守同一条，否则组不起来）：

| 字段 | 网关 | 手机 | 自动规则 |
|---|---|---|---|
| 网络名称 | `dsh-easytier` | `dsh-easytier` | **两端必须相同**，所以不按客户端区分 |
| 节点名 | `dsh-easytier-win` / `-mac` / `-linux` | `dsh-easytier-<机型>`（如 `dsh-easytier-Mate60`） | 按客户端区分，对端列表里显示的就是它 |
| 虚拟 IPv4 | `10.144.144.1` | `10.144.144.2` | 同 `/24`，网关 .1、手机 .2 |
| 网络密钥 | 随机 20 位 | 从网关带入 | 扫码配对时随载荷下发；面板「自动填写」会生成一个 |

> 面板里的密钥默认打码，右侧「显示/隐藏」可临时看明文（抄给手机用）；`GET /mgw/status` 里始终只有 `secretSet`，
> 不返回密钥本身，密钥只出现在 `route=easytier` 的一次性配对载荷里。

`GET /mgw/easytier` 的 `suggested` 字段给出建议值；`POST /mgw/easytier` 的 `hostname` 可改节点名。
`POST /mgw/pair`（route=easytier）会把 `easytier: { network, secret, gatewayIpv4, listenPort }` 写进二维码载荷，
手机扫码后直接落库，不需要手抄密钥；网关侧没有密钥时会先补一个随机密钥再发码。

## 状态与接口

- `GET /mgw/status` 的 `easytier` 字段：`state`（disabled/starting/running/failed/stopped）、`ipv4`、`wsUrl`、`urls`、
  `networkName`、`secretSet`、`peerCount`、`peers[]`、`loopbackReady`、`listening`、`port`、`corePath`、`version`、`error`；
  只读快照，不触发探测。
- `GET /mgw/easytier`：刷新一次节点状态（内部调 `easytier-cli node/peer`）后返回同一结构。
- `POST /mgw/easytier`：`{"action":"start"}`（重启节点）或 `{"action":"stop"}`；也可带
  `networkName` / `networkSecret` / `ipv4` / `peers` / `listenPort` 一起提交（面板入口就是这么用的），
  写完覆盖文件后按新配置重启；
  `easytierMode=off` 或没填网络名时返回 400 并说明缺什么。
- `POST /mgw/pair` 的 `route` 支持 `easytier`：只接受 `ws://` + EasyTier 虚拟网段内的地址（节点已知自己地址时
  要求同 `/24`，`100.64/10` 这类 Tailscale 网段会被拒绝），局域网未监听或节点未运行返回 409；
  载荷与 `route=tailscale` 一样只带 `routes.lan`，不泄露公网/中继。
- `POST /mgw/connection` 支持 `easytierUrl`，与 `pairingRoute` 一起落盘。

## 安全提醒：入站连接看起来来自 `127.0.0.1`

EasyTier 的数据面把入站连接转成本机 `127.0.0.1` 的回环连接，所以网关的管理接口（`/mgw/*`，默认
`adminLoopbackOnly`）在虚拟网里看起来同样是「本机请求」。换句话说：**能加入这个 EasyTier 网络的人，
等于能以本机身份访问网关管理接口**（Tailscale/tsnet 线路也是同样的性质）。因此：

- 网络密钥要按管理密码的强度对待，不要外发、不要复用；
- 只在需要时开节点，用完在面板点「停止」；
- 不要让陌生节点加入同一个网络，公共共享节点只做发现，不要把密钥发到公开场合。

## 手机端：现在还需要一个 EasyTier 客户端

Tailscale 线路能直接用，是因为 App 内置了 tsnet 引擎。EasyTier 线路目前**只有网关侧**：
手机必须也加入同一个 EasyTier 网络（同一个网络名 + 密钥），网关给出的
`ws://10.126.126.1:3081/ws/mobile` 才可达。

OpenHarmony 侧可行的接入路径（尚未实现）：

1. 官方贡献目录 `easytier-contrib/easytier-ohrs` 提供了 ArkTS（napi）绑定与 ohpm 包
   （`package/index.ets`、`module.json5`、`oh-package.json5`），Rust 交叉编译到 `aarch64-linux-ohos`；
2. 该构建需要 Linux 主机上的 OpenHarmony SDK（< 5.1.0.58）与 `glib`、`libffi`、`pcre2`、`zlib` 四个交叉编译依赖，
   工作量与当年构建 `libtailscale_go.so` 同级；
3. App 侧拿到 `easytier-core` 实例后，用同一套 `--no-tun` + 虚拟 IPv4 配置即可直连上面的地址；
   若 App 侧不想做 TUN（HarmonyOS 的 VPN 权限），也可以用 RPC `PatchConfig` 加一条
   `tcp://127.0.0.1:3081/10.126.126.1:3081` 的端口转发，把网关地址映射到本机回环。

在 App 具备 EasyTier 引擎之前，这条路线适合「手机/电脑上已装 EasyTier 客户端」的场景；
否则请继续使用局域网 / Cloudflare / Tailscale 线路。

## 排错

| 现象 | 原因与处理 |
|---|---|
| 状态 `disabled`，错误提示先设置网络名称 | 没填 `easytierNetworkName`；`auto` 模式不会凭空起节点 |
| 状态 `failed`，错误 `EasyTier has no release build for …` | 当前平台没有官方包：设 `easytierCorePath` 或改用支持的平台 |
| 状态 `failed`，错误含 `checksum mismatch` | 下载被代理/镜像改写：换 `easytierDownloadBase` 或改用本地 `easytierCorePath` |
| `state=running`、`loopbackReady=false` | `lanHost` 不是 `0.0.0.0`/`127.0.0.1`，改回 `0.0.0.0` |
| `ipv4` 一直为空 | 用了 DHCP（`easytierIpv4` 留空）且网络里没有其它节点分配地址：显式填写虚拟 IPv4 |
| 手机连不上，节点却有对端 | 手机没加入同一网络（网络名/密钥不一致），或手机侧客户端没启用 |
| 插件日志刷 `peer rpc transport read aborted` | `easytier-cli` 探测连接的正常副作用，已从网关日志过滤 |

节点自己的日志在 `~/.dsh/easytier/logs/easytier.log`，需要细节时看那里。

## 多主机同网络（虚拟 IP 不能撞号）

EasyTier 用「网络名 + 网络密钥」标识一张虚拟网：**同名同密钥的主机会加入同一张网**，手机端跑一个引擎、
只属于这张网，所以「对端节点」显示的是这张网里**实际连上的节点数**——两台主机都开就会累加。

代价是虚拟 IPv4 必须全网络唯一。面板默认给主机填 `10.144.144.1`，两台主机都用默认值就会撞号：
EasyTier 不会报错，只会表现为「时通时不通」「对端数忽多忽少」「连到随机一台」。约定：

| 设备 | 虚拟 IPv4 |
| --- | --- |
| 主机 A（第一台网关） | `10.144.144.1` |
| 主机 B（第二台网关） | `10.144.144.3`（依次 .4、.5…） |
| 手机（内嵌节点） | `10.144.144.2`（固定，不随扫码变化） |
| 公共中继 | `10.144.144.254`（预留） |

手机端的虚拟 IP 只在第一次确定，之后沿用本地保存值；只有换了网段（前三段不同）或与网关撞号时才会重新推导。
