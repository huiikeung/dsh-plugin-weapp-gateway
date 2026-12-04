// Browser half of dsh-plugin-mobile-gateway. The package manifest makes this
// bundle part of DSH's client-module graph; it contributes one Settings
// section that opens the management dialog, without replacing shipped UI seats.
window.__ModuleLoader__.load({
  id: 'dsh-plugin-weapp-gateway',
  factory: (require) => {
    const React = require('react')
    const module = { exports: {} }
    const exports = module.exports
    const UI_LANGUAGES = ['system', 'zh', 'en', 'ja']
    const languageListeners = new Set()
    let languagePreference = 'system'
    let hostLanguage
    try {
      const saved = window.localStorage.getItem('mobile-gateway-ui-locale')
      if (UI_LANGUAGES.includes(saved)) languagePreference = saved
    } catch { /* storage unavailable */ }

    function resolveUiLanguage() {
      if (languagePreference !== 'system') return languagePreference
      // DSH 的语言服务已解析宿主设置和浏览器偏好，其他语言使用英文译文。
      if (hostLanguage) {
        const primary = hostLanguage.toLowerCase().split('-')[0]
        return ['zh', 'en', 'ja'].includes(primary) ? primary : 'en'
      }
      if (['zh', 'en', 'ja'].includes(window.__MGW_UI_LOCALE__)) return window.__MGW_UI_LOCALE__
      const primary = String(navigator.language || '').toLowerCase().split('-')[0]
      return primary === 'en' || primary === 'ja' ? primary : 'zh'
    }

    let uiLanguage = { preference: languagePreference, locale: resolveUiLanguage() }
    const getUiLanguage = () => uiLanguage
    const subscribeUiLanguage = listener => {
      languageListeners.add(listener)
      return () => languageListeners.delete(listener)
    }
    function publishUiLanguage() {
      const locale = resolveUiLanguage()
      if (uiLanguage.preference === languagePreference && uiLanguage.locale === locale) return
      uiLanguage = { preference: languagePreference, locale }
      for (const listener of languageListeners) listener()
    }
    function setUiLanguage(preference) {
      if (!UI_LANGUAGES.includes(preference)) return
      languagePreference = preference
      try { window.localStorage.setItem('mobile-gateway-ui-locale', preference) } catch { /* keep in memory */ }
      publishUiLanguage()
    }
    function useUiLanguage() {
      return React.useSyncExternalStore(subscribeUiLanguage, getUiLanguage, getUiLanguage)
    }
    const EN_UI = {
  "界面语言": "Interface language",
  "跟随 DSH": "Follow DSH",
  "持久化后台运行": "Persistent background service",
  "由 systemd 托管整个 DSH Web，SSH 断开后继续运行，服务器重启后自动启动。开启时会短暂重连。": "Run DSH Web as a systemd service, survive SSH disconnects and start after reboot. Enabling briefly reconnects this page.",
  "关闭后取消自动启动，当前进程继续运行；需要时可通过工具菜单停止。": "Disabling cancels automatic startup. The current process keeps running; stop it from the tools menu when needed.",
  "正在切换到后台服务，连接会短暂中断，请等待自动重连…": "Switching to the background service. Please wait for automatic reconnection…",
  "后台接管超时，请在服务器使用 journalctl --user -u 查看服务日志。": "Background handoff timed out. Check the service logs with journalctl --user -u followed by the unit name.",
  "持久化后台运行已开启。": "Persistent background service enabled.",
  "已关闭自动启动；当前进程继续运行，可通过右上角工具停止 DSH Web。": "Automatic startup disabled. The current process keeps running; stop DSH Web from the tools menu.",
  "跟随 DSH 的语言设置，也可单独选择此插件的显示语言。": "Follow DSH’s language setting, or choose a display language for this plugin.",
  "正在自动保存…": "Saving automatically…",
  "手动修改地址后，生成二维码时会自动保存。": "Manual address changes are saved automatically when you generate a QR code.",
  "已检测到主机地址，正在自动填入并保存…": "Host address detected. Filling and saving automatically…",
  "检测或保存超时，请重试。": "Detection or saving timed out. Please retry.",
  "已检测并自动保存主机地址：\u0000": "Host address detected and saved automatically: \u0000",
  "检测到地址，但自动保存未完成，请重新检测。": "Address detected, but saving did not complete. Detect again to retry.",
  "连接方案已变化，本次检测已取消。": "Connection plan changed. Detection canceled.",
  "保存失败：\u0000": "Save failed: \u0000",
  "连接方案已保存，重新连接后生效。": "Connection plan saved. Applies on reconnect.",
  "已切换到 Tailscale，请检测或填写主机 IP。": "Switched to Tailscale. Detect or enter the host IP.",
  "Tailscale 地址已保存：\u0000": "Tailscale address saved: \u0000",
  "已填入主机地址": "Host address filled",
  "已填入主机地址：\u0000，请保存地址。": "Host address filled: \u0000. Save the address to continue.",
  "没有可填入的 Tailscale 地址，请重新检测或手动填写。": "No Tailscale address is available. Detect again or enter it manually.",
  "未检测到 Tailscale IP，请确认主机登录状态，或手动填写。": "No Tailscale IP detected. Check the host’s sign-in status or enter the address manually.",
  "检测到主机 IP：\u0000；网关尚未监听该接口。": "Host IP detected: \u0000. The gateway is not listening on that interface.",
  "检测到主机 IP：\u0000": "Host IP detected: \u0000",
  "检测失败，请检查网关连接后重试。": "Detection failed. Check the gateway connection and retry.",
  "检测超时，请重试。": "Detection timed out. Please retry.",
  "正在检测主机 Tailscale 地址…": "Detecting the host’s Tailscale address…",
  "等待填写主机的 Tailscale 地址": "Enter the host’s Tailscale address",
  "请填写运行网关这台主机的 Tailscale IP，不是手机 IP；例如 100.x.x.x，或完整的 ws://100.x.x.x:3081/ws/mobile。": "Enter the Tailscale IP of the host running this gateway, not the phone: for example 100.x.x.x or ws://100.x.x.x:3081/ws/mobile.",
  "公网或其他手动地址": "Public or other manual address",
  "主机的 Tailscale IP 或 ws:// 地址": "Host Tailscale IP or ws:// address",
  "这里填写运行 DSH 网关的电脑或服务器地址，不是手机的地址。两端需登录同一 tailnet，并允许访问网关端口。": "Enter the address of the computer or server running DSH, not the phone. Both ends must use the same tailnet and allow the gateway port.",
  "点击“重新检测”会自动填入并保存检测到的主机地址。": "Detect again to fill and save the host address automatically.",
  "未检测到可直接使用的 Tailscale 网卡入口。可从主机 Tailscale 应用复制 IP，或运行 tailscale ip -4，然后手动填写。": "No usable Tailscale interface entry found. Copy the IP from Tailscale on the host, or run tailscale ip -4, then enter it manually.",
  "已发现私有地址，但网关局域网服务尚未监听该接口；请检查基本设置中的监听地址与端口。": "A private address was found, but the gateway LAN listener does not cover it. Check the listen address and port in General.",
  "填入检测到的主机地址": "Fill detected host address",
  "重新检测": "Detect again",
  "保存 Tailscale 地址": "Save Tailscale address",

  "使用手动设置": "Use manual settings",
  "关闭连接方式向导": "Close connection guide",
  "手机与主机在同一可互访的 Wi-Fi，直接使用内网 WebSocket 即可。": "Use a direct LAN WebSocket when the phone and host share a network that allows device communication.",
  "允许手机访问网关端口，生成二维码并用 App 扫描。访客 Wi-Fi 或设备隔离可能阻止互访。": "Allow the phone to reach the gateway port, then generate a QR code and scan it in the app. Guest Wi-Fi or client isolation may block access.",
  "尚未找到可用的内网入口。请先在基本设置中开启局域网服务，并确认主机连接 Wi-Fi；不要填写 127.0.0.1。": "No LAN entry found. Enable the LAN service in General and check the host’s network connection. Do not use 127.0.0.1.",
  "两端已有 Tailscale，异地访问可使用主机的私有地址，无需开放公网入口。": "Both ends have Tailscale. Use the host’s private address for remote access without opening a public entry.",
  "已有一端使用 Tailscale，先完成另一端登录即可复用私有网络。": "One end already uses Tailscale. Finish signing in on the other end to use the private network.",
  "确认 App 与主机已登录同一 tailnet，允许访问网关端口；填写主机的 ws://100.x.x.x:端口/ws/mobile，再生成二维码。100.x 地址仅指 100.64–100.127 范围。": "Sign in to the same tailnet in the app and on the host, and allow the gateway port. Enter ws://100.x.x.x:port/ws/mobile for the host, then generate a QR code. Only 100.64–100.127 addresses are Tailscale addresses.",
  "使用已有公网入口": "Use the existing public entry",
  "当前网关已有加密公网地址，先复用现有入口，减少额外配置。": "The gateway already has a TLS public address. Reuse it to reduce setup.",
  "确认该地址属于这台主机、TLS 证书有效，并从手机网络实际连接验证；填写地址不代表已经验证可达。": "Check that the address belongs to this host and its TLS certificate is valid. Connect from the phone to verify reachability.",
  "通过 Tunnel 提供外网入口，适合没有现成公网地址的电脑，无需设置路由器端口映射。": "A Tunnel provides a public entry for a computer without an existing one, without router port forwarding.",
  "已有 Tunnel 入口，确认手机可达后生成二维码。Quick Tunnel 的临时地址变化后需要重新配对。": "A Tunnel entry exists. Verify access from the phone, then generate a QR code. Re-pair if the temporary Quick Tunnel address changes.",
  "应用推荐后，在下方完成 Cloudflare 配置与检测。临时使用可选 Quick Tunnel；需要固定地址可配置命名 Tunnel。": "After applying, complete Cloudflare setup and checks below. Use Quick Tunnel temporarily, or a named Tunnel for a fixed address.",
  "配置服务器公网入口": "Set up a public server entry",
  "服务器可使用固定域名或公网地址提供加密 WebSocket 入口。仅有公网 IP 还不够。": "A server can provide a TLS WebSocket entry through a fixed domain or public address. A public IP alone is not sufficient.",
  "先配置 TLS、反向代理和防火墙，取得手机可访问的 wss:// 地址后再配对；也可改用 Tailscale，避免配置公网入口。": "Set up TLS, a reverse proxy and the firewall, then pair using a wss:// address reachable from the phone. Alternatively, use Tailscale to avoid a public entry.",
  "安装并配置 Tailscale": "Install and set up Tailscale",
  "尚无可复用的公网入口，当前平台也未提供面板内 Tunnel 配置，可先建立私有网络。": "No public entry is available and this platform has no in-panel Tunnel setup. Start with a private network.",
  "在主机安装 Tailscale，并在 App 中启用、登录同一 tailnet；完成后填写主机的 100.64–100.127 私有地址。": "Install Tailscale on the host, enable it in the app and sign in to the same tailnet. Then enter the host’s private address in the 100.64–100.127 range.",
  "手机现在通过什么网络访问主机？": "How will the phone reach the host?",
  "同一 Wi-Fi / 局域网": "Same Wi-Fi / LAN",
  "手机与主机在同一网络，设备之间可以互访。": "The phone and host share a network that allows device communication.",
  "外网访问": "Remote access",
  "手机使用流量、其他 Wi-Fi，或与主机不在同一地点。": "The phone uses mobile data or another Wi-Fi network, or is away from the host.",
  "不确定，或经常切换网络": "Not sure, or often switching networks",
  "按需要异地访问来推荐，避免离开 Wi-Fi 后无法连接。": "Recommend remote access so the connection can work away from the host’s Wi-Fi.",
  "DSH 运行在哪种设备上？": "What device runs DSH?",
  "个人电脑": "Personal computer",
  "Windows、Mac 或 Linux 桌面电脑。": "A Windows, Mac or Linux desktop computer.",
  "服务器 / NAS": "Server / NAS",
  "家里的 NAS、远程服务器或云服务器；不一定已有公网入口。": "A home NAS, remote server or cloud server; it may not have a public entry.",
  "不确定设备类型": "Not sure about the device",
  "继续根据现有网络和可用入口推荐。": "Continue using the network and available entries to make a recommendation.",
  "手机和主机是否已使用 Tailscale？": "Do the phone and host use Tailscale?",
  "两端已登录同一 tailnet": "Both signed in to the same tailnet",
  "App 中的 Tailscale 和主机都已登录同一私有网络。": "Tailscale in the app and on the host are signed in to the same private network.",
  "只有一端，或尚未完成登录": "Only one end, or sign-in incomplete",
  "需要先完成安装、登录并确认同属一个 tailnet。": "Complete setup and sign-in, then confirm both belong to the same tailnet.",
  "未使用 / 不确定": "Not using it / not sure",
  "优先查看现有公网入口或其他可配置方案。": "Look for an existing public entry or another setup option.",
  "帮我选择合适的连接方式": "Help me choose a connection",
  "回答 3 个问题，查看适合当前主机的建议。": "Answer 3 questions for a recommendation for this host.",
  "回答问题不会修改配置；确认推荐后才会保存。": "Answers do not change settings. Save only after accepting a recommendation.",
  "根据你的选择推荐": "Recommended for your answers",
  "正在保存…": "Saving…",
  "已应用推荐方案": "Recommendation applied",
  "使用推荐方案": "Use this recommendation",
  "方案已保存。关闭向导后检查地址和配置，再生成二维码；手机端仍需完成连接。": "Plan saved. Close the guide to check the address and settings, then generate a QR code and connect from the phone.",
  "保存失败，当前地址已保留，请重试。": "Save failed. The current address was kept. Please retry.",
  "正在读取网关状态…": "Loading gateway status…",
  "上一步": "Back",
  "自行选择其他方案（高级）": "Choose another plan (advanced)",

  "按使用场景选择": "Choose for your situation",
  "此内网入口使用 WebSocket；尝试 P2P 需要手机可达的公网入口。": "This private entry uses WebSocket. P2P needs a public entry reachable from the phone.",
  "ws://主机IP:3081/ws/mobile 或 wss://域名/ws/mobile": "ws://host-IP:3081/ws/mobile or wss://domain/ws/mobile",
  "先确定手机如何访问这台主机，再确认连接后的传输偏好。": "Choose how the phone can reach this host, then review the transport preference.",
  "手机和电脑在同一 Wi-Fi": "Phone and computer on the same Wi-Fi",
  "使用局域网地址，连接后走 WebSocket。": "Use a LAN address with WebSocket.",
  "通过 Tailscale 访问": "Connect through Tailscale",
  "手动填写主机的 100.x 地址，App 中需先登录 Tailscale。": "Enter the host’s 100.x address and sign in to Tailscale in the app first.",
  "电脑没有公网入口": "Computer has no public entry",
  "配置 Cloudflare Tunnel 后，使用生成的外网地址。": "Configure Cloudflare Tunnel, then use its public address.",
  "当前平台未提供面板内 Cloudflare 配置，可使用其他可达入口。": "This platform has no in-panel Cloudflare setup. Use another reachable entry.",
  "已有公网域名或服务器": "Public domain or server already available",
  "手动填写已配置 TLS 的 wss:// 地址。": "Enter a wss:// address with TLS configured.",
  "已有可达入口，尝试 P2P": "Reachable entry available; try P2P",
  "先通过入口配对与协商，再尝试直连；失败回退 WebSocket。": "Pair and negotiate through the entry, then try direct transport; fall back to WebSocket if it fails.",
  "此处保存当前网关的连接方案。手机的 Tailscale 开关和多主机切换策略由 App 管理。": "This saves the current gateway’s connection plan. The app manages its Tailscale switch and host switching.",
  "当前连接方案": "Current connection plan",
  "配对入口": "Pairing entry",
  "传输偏好": "Transport preference",
  "等待填写有效的配对地址": "Enter a valid pairing address",
  "请输入手机能够访问的 ws:// 或 wss:// 地址。": "Enter a ws:// or wss:// address reachable from the phone.",
  "配对地址需要修改": "Update the pairing address",
  "公网地址必须使用 wss://；地址不能包含账号、查询参数或片段。": "Public addresses require wss://. Credentials, query parameters and fragments are not allowed.",
  "Tailscale 私有网络": "Tailscale private network",
  "本机回环地址": "Loopback address",
  "局域网或子网路由": "LAN or subnet route",
  "加密 WebSocket 入口": "TLS WebSocket entry",
  "优先 P2P，失败回退 WebSocket": "Prefer P2P; fall back to WebSocket",
  "WebSocket；P2P 组件尚未就绪": "WebSocket; P2P runtime not ready",
  "配对地址已填写，手机是否可达仍需实际连接确认。": "Address entered. Connect from the phone to verify reachability.",
  "iOS 内嵌 Tailscale 当前仅承载 ws://；使用此 wss:// 入口需要系统网络能够访问。": "Embedded Tailscale on iOS currently carries ws:// only. This wss:// entry must be reachable through system networking.",
  "先在 App 中启用并登录 Tailscale，主机加入同一 tailnet，并允许访问网关端口。": "Enable and sign in to Tailscale in the app, join the host to the same tailnet, and allow the gateway port.",
  "回环地址仅适用于本机模拟器；真机请填写电脑的局域网、Tailscale 或公网地址。": "Loopback is for a local simulator. On a phone, use the computer’s LAN, Tailscale or public address.",
  "同一局域网可直接访问；异地访问此地址需要手机已有可用的子网路由。": "Reachable on the same LAN. Remote access to this address requires a working subnet route on the phone.",
  "Cloudflare 公网入口尚未验证通过，请先完成下方配置和检测。": "The Cloudflare public entry has not passed verification. Complete setup and checks below.",
  "连接方案": "Connection plan",
  "自动选地址 · 优先局域网": "Auto address · prefer LAN",
  "自动选地址 · 优先公网": "Auto address · prefer public",
  "公网入口 + 优先 P2P（实验）": "Reachable entry + prefer P2P (experimental)",
  "手动地址 · 公网或 Tailscale": "Manual address · public or Tailscale",
  "配对入口地址（手机需能访问）": "Pairing entry address (must be reachable from the phone)",
  "高级设置 · STUN": "Advanced · STUN",
  "TURN 服务（可选）": "TURN servers (optional)",
  "每行一个 turn: 或 turns: 地址": "One turn: or turns: URL per line",
  "TURN 用户名": "TURN username",
  "TURN 凭据": "TURN credential",
  "TURN 用于蜂窝/对称 NAT 打洞失败时中继加密的数据通道；留空则仅用 STUN。账号由你自己的 TURN 服务提供。": "TURN relays the encrypted data channel when cellular or symmetric-NAT hole punching fails. Leave empty to use STUN only. Credentials come from your own TURN service.",
  "已保存。传输偏好在重新连接后生效；地址变更请重新生成二维码。": "Saved. Transport preferences apply on reconnect; generate a new QR code after changing the address.",
  "请先填写有效的连接地址": "Enter a valid connection address first",
  "P2P 仍需要一个手机可访问的配对入口，不保证比 WebSocket 更快。": "P2P still needs a pairing entry reachable from the phone and is not guaranteed to be faster than WebSocket.",
  "选择“Tailscale 私有网络”可检测本机地址，或填写主机的 100.x 私有地址。": "Choose Tailscale private network to detect this host’s address or enter its private 100.x address.",
  "WebSocket 经过 Tunnel 或代理时，协议 RTT 可能只反映代理链路；App 端到端延迟请查看手机网络检测。": "Over a Tunnel or proxy, WebSocket protocol RTT may reflect only the proxy path. Use mobile Network Diagnostics for app end-to-end latency.",
  "网络检测": "Network Diagnostics",
  "服务端网络检测": "Server Network Diagnostics",
  "正常": "Healthy",
  "探测超时": "Probe timed out",
  "已断开": "Disconnected",
  "检测失败": "Check failed",
  "暂无有效样本": "No valid samples yet",
  "已停止": "Stopped",
  "服务端最近一分钟 RTT": "Server RTT over the last minute",
  "自动检测已连接设备，每两秒刷新；离开此页或进入后台后停止。": "Checks connected devices every two seconds. Leaving this page or entering the background stops checks.",
  "后台已暂停检测": "Checks paused in the background",
  "WebSocket 使用协议 Ping/Pong；RTC 使用已选中 ICE 链路的最近 RTT，按运行库采样更新。两者均不是业务处理耗时或单向延迟。": "WebSocket uses protocol Ping/Pong. RTC reads the latest selected ICE path RTT, updated by the runtime. Neither measures application processing or one-way delay.",
  "正在检测…": "Checking\u2026",
  "当前没有已连接设备。": "No devices are connected.",
  "兼容通道": "Legacy channel",
  "路径待确认": "Path not confirmed",
  "ICE 链路统计": "ICE path statistics",
  "协议 Ping/Pong": "Protocol Ping/Pong",
  "连接平均": "Connection average",
  "最近一分钟平均": "Last-minute average",
  "服务端读取时间": "Server reading time",
  "曲线范围：最近一分钟": "Chart: last minute",
  "连接数量过多，仅检测前 256 条连接。": "Too many connections; checking the first 256 only.",
  "正在读取网关环境…": "Reading gateway environment...",
  "macOS 电脑": "macOS computer",
  "Windows 电脑": "Windows computer",
  "Linux 服务器": "Linux server",
  "当前设备": "this device",
  "当前检测：\u0000；局域网入口\u0000；\u0000。": "Detected: \u0000; LAN entry \u0000; \u0000.",
  "已就绪": "ready",
  "未就绪": "not ready",
  "公网服务器入口已配置": "public server entry configured",
  "\u0000 Tunnel 已连接": "\u0000 Tunnel connected",
  "命名": "named",
  "隧道已连接，公网入口未验证或检测失败": "tunnel connected, public entry not verified or check failed",
  "Cloudflare Tunnel 连接中": "Cloudflare Tunnel connecting",
  "外网入口未连接": "public entry not connected",
  "手机与 DSH 处于可互访的同一局域网时，建议选“局域网直连”。": "When the phone and DSH are on the same reachable LAN, choose \"LAN direct\".",
  "如果手机和 DSH 在同一局域网，先确认局域网入口已开启并监听成功。": "If the phone and DSH are on the same LAN, first confirm the LAN entry is enabled and listening.",
  "手机在外网时，建议使用已配置的公网服务器地址（“自动选择”）。": "When the phone is off-LAN, use the configured public server address (\"Auto\").",
  "手机在外网时，建议选“Cloudflare 外网”；当前命名 Tunnel 有固定域名。": "When the phone is off-LAN, choose \"Cloudflare\"; the named Tunnel has a fixed domain.",
  "手机在外网临时使用时，建议选“Cloudflare 外网”；Quick 地址变化后需要重新确认。": "For temporary off-LAN use, choose \"Cloudflare\"; a Quick address change requires re-confirmation.",
  "手机在外网时，无自有域名可开启 Quick Tunnel；有域名且需要固定地址可配置命名 Tunnel。": "Off-LAN without a domain, enable Quick Tunnel; with a domain and a fixed address, configure a named Tunnel.",
  "手机在外网时，若使用受支持的 Ubuntu/Debian 服务器且有固定公网 IPv4，可先配置“公网接入”，再选“自动选择”。": "Off-LAN on a supported Ubuntu/Debian server with a fixed public IPv4, configure \"Public access\" first, then choose \"Auto\".",
  "手机在外网时，需要一个可访问的 wss:// 地址；可在“手动输入地址”中填写。": "Off-LAN requires a reachable wss:// address; enter it under \"Manual address\".",
  "在线": "Online",
  "鸿蒙设备": "HarmonyOS device",
  "Android 手机": "Android phone",
  "未命名设备": "Unnamed device",
  "重命名": "Rename",
  "重命名这台设备": "Rename this device",
  "输入设备名称": "Device name",
  "已重命名设备": "Renamed device",
  "重命名失败": "Rename failed",
  "小程序": "Mini program",
  "设为小程序": "Set as mini program",
  "设为 App": "Set as App",
  "小程序设备：启用额度/上下文等扩展能力": "Mini-program device: enables quota/context extensions",
  "当前为小程序设备：启用额度/上下文等扩展能力；点击改为 DSH App": "Mini-program device with quota/context extensions; click to switch to DSH App",
  "当前为 DSH App：不启用扩展能力；点击改为小程序": "DSH App device without extensions; click to switch to mini program",
  "使用 DSH App 或鲸尾小程序扫码": "Scan with the DSH App or Whaleness mini program",
  "使用鲸尾小程序扫码（此二维码仅适用于小程序）": "Scan with the Whaleness mini program (this QR only works for the mini program)",
  "这是小程序专用二维码：扫它的设备会启用额度/上下文等扩展能力。DSH App 请使用主二维码。": "This QR is for the mini program: scanning it enables quota/context extensions. Use the main QR for the DSH App.",
  "自动选择（公网优先，局域网兜底）": "Automatic (public first, LAN fallback)",
  "Tailscale 内嵌公网（已连接）": "Tailscale embedded public (connected)",
  "Tailscale 内嵌公网 / 私有网络": "Tailscale embedded public / private network",
  "Tailscale 内嵌隧道（公网 wss）": "Tailscale embedded tunnel (public wss)",
  "手机通过内嵌节点的官方公网入口 wss://节点.ts.net 连接，无需在手机上登录 Tailscale。": "The phone connects through the embedded node public wss endpoint; no Tailscale login on the phone is required.",
  "请填写运行网关这台主机的 Tailscale IP，不是手机 IP；例如 100.x.x.x，或完整的 ws://100.x.x.x:3081/ws/mobile。也可启动内嵌节点后使用 wss://节点.ts.net 公网地址。": "Enter the gateway host Tailscale IP (not the phone one), e.g. 100.x.x.x or a full ws://100.x.x.x:3081/ws/mobile URL. After starting the embedded node you can also use its public wss://node.ts.net address.",
  "吊销所有当前离线的已配对设备": "Revoke every currently offline paired device",
  "一键清除离线设备": "Clear offline devices ",
  "清除中…": "Clearing...",
  "插件在线更新": "Plugin updates",
  "正在检查 npm 最新版本…": "Checking npm for the latest version...",
  "当前版本": "Current version",
  "npm 最新": "npm latest",
  "暂时无法获取版本信息": "Version information is unavailable",
  "发现新版本，可直接升级安装。": "A new version is available and can be installed now.",
  "当前已是最新版本。": "Already up to date.",
  "检查失败：": "Check failed: ",
  "正在升级…": "Upgrading...",
  "立即升级": "Upgrade now",
  "检查中…": "Checking...",
  "重新检查": "Check again",
  "离线": "Offline",
  "最近连接：\u0000": "Last seen: \u0000",
  "尚未连接": "Never connected",
  "吊销 \u0000": "Revoke \u0000",
  "吊销中…": "Revoking...",
  "吊销": "Revoke",
  "全选设备": "Select all devices",
  "选择 \u0000": "Select \u0000",
  "批量删除（\u0000）": "Delete selected (\u0000)",
  "删除中…": "Deleting...",
  "已删除 \u0000 台设备": "Deleted \u0000 devices",
  "已刷新 · \u0000": "Refreshed · \u0000",
  "DSH Web 已收到停止指令。需要时可在 Terminal 运行 dsh web 重新启动。": "DSH Web received the stop command. Run `dsh web` in a terminal to start it again.",
  "正在重启 DSH Web，当前连接会短暂中断…": "Restarting DSH Web; the current connection will briefly drop...",
  "DSH Web 重启超时，请检查系统临时目录中的 mobile-gateway.log": "DSH Web restart timed out; check mobile-gateway.log in the system temporary directory",
  "当前浏览器不允许直接写入剪贴板，请选中文本后手动复制": "This browser does not allow direct clipboard writes; select the text and copy it manually",
  "关闭设备鉴权后，任何能访问移动网关的人都可以控制 DSH。此选项仅限 Debug 阶段使用，确定继续吗？": "Disabling device authentication lets anyone who can reach the mobile gateway control DSH. This is for Debug only. Continue?",
  "已吊销 \u0000": "Revoked \u0000",
  "吊销失败：\u0000": "Revoke failed: \u0000",
  "设备配对二维码": "Device pairing QR code",
  "关闭配对窗口": "Close pairing window",
  "使用移动客户端扫码": "Scan with the mobile client",
  "一次性设备配对二维码": "One-time device pairing QR code",
  "Base64URL 配对字符串": "Base64URL pairing string",
  "✓ 已复制": "✓ Copied",
  "复制配对 Token": "Copy pairing token",
  "已复制到剪贴板": "Copied to clipboard",
  "有效期至 \u0000；扫码成功后此二维码立即失效。": "Valid until \u0000; this QR is invalidated immediately after a successful scan.",
  "移动设备管理": "Mobile device management",
  "鲸尾网关助手": "Whale Gateway Assistant",
  "移动设备": "Mobile devices",
  "正在加载网关状态…": "Loading gateway status...",
  "移动网关已开启 · \u0000": "Mobile gateway on · \u0000",
  "设备鉴权已开启": "device authentication on",
  "本机设备鉴权已关闭": "local device authentication off",
  "移动网关已关闭 · 普通 WebUI 模式": "Mobile gateway off · normal WebUI mode",
  "工具": "Tools",
  "网关工具": "Gateway tools",
  "重启当前网关": "Restart gateway",
  "结束当前进程并重新启动 DSH Web": "End the current process and restart DSH Web",
  "停止 DSH Web": "Stop DSH Web",
  "结束后台进程，所有连接将断开": "End the background process; all connections will drop",
  "关闭": "Off",
  "移动网关设置分组": "Mobile gateway settings group",
  "通用设置": "General",
  "向模型提供手机连接器": "Expose phone connectors to the model",
  "关闭后不再向后续模型请求提供连接器说明和 phone_* 工具，模型将无法调用手机连接器。聊天、配对和文件传输不受影响，设备授权保留。已发送的上下文不会自动删除。": "When off, future model requests omit connector instructions and phone_* tools, and the model cannot invoke phone connectors. Chat, pairing and file transfers remain available; device permissions are retained. Previously sent context is not removed.",
  "连接与配对": "Connection & pairing",
  "可信设备": "Trusted devices",
  "设备权限": "Device permissions",
  "日历": "Calendar",
  "提醒事项": "Reminders",
  "位置": "Location",
  "照片": "Photos",
  "音乐": "Music",
  "健康": "Health",
  "闹钟": "Alarms",
  "在线": "Online",
  "离线": "Offline",
  "手机已开启": "Enabled on phone",
  "手机未开启": "Disabled on phone",
  "设备离线或尚未提供此能力": "Device offline or capability unavailable",
  "连接器未就绪": "Connectors not ready",
  "手机在线，但连接器尚未注册，请更新网关并重新连接。": "Phone online, but connectors have not registered. Update the gateway and reconnect.",
  "按配对设备保存，默认关闭。在手机连接器中开启或关闭会自动同步到这里，也可在此撤销权限。开启即持续授权当前主机，关闭可随时撤销。通讯录不在接入范围内。": "Saved per paired device and off by default. Phone connector switches sync here automatically; you can revoke access here too. Enabling a connector grants ongoing access to this host; switch it off to revoke access. Contacts are excluded.",

  "关闭重启提醒": "Dismiss restart reminder",
  "关闭提醒": "Dismiss",
  "若安装或更新后连接异常，请重启应用": "If connections misbehave after install or update, restart the app",
  "完全退出并重启 APP／Desktop；Web UI 请重启 DSH Web 服务。": "Fully quit and restart the APP/Desktop; for the Web UI, restart the DSH Web service.",
  "端口仍被占用时，请关闭其他 Harness 实例。": "If the port is still in use, close other Harness instances.",
  "网关运行模式": "Gateway mode",
  "重启后保持开启": "Stay on after restart",
  "等待可信设备连接，约 \u0000 分钟后自动关闭": "Waiting for a trusted device; auto-off in ~\u0000 min",
  "设备已连接过，本次运行保持开启；重启后重新计时": "A device has connected; stays on for this run and the timer restarts after a restart",
  "不接受移动设备连接": "No mobile device connections",
  "临时开启": "Temporary",
  "常驻开启": "Persistent",
  "设备鉴权": "Device authentication",
  "已开启，仅允许可信设备连接": "On — only trusted devices may connect",
  "已关闭，仅影响本机 Debug 入口": "Off — affects only the local Debug entry",
  "关闭设备鉴权": "Disable device authentication",
  "开启设备鉴权": "Enable device authentication",
  "Debug 模式：本机 DSH 入口将跳过设备凭证校验；独立局域网入口仍强制鉴权。": "Debug mode: the local DSH entry skips device credential checks; the separate LAN entry still enforces authentication.",
  "配对连接方式": "Pairing route",
  "配对入口地址": "Pairing entry address",
  "P2P 外网直连": "P2P direct (off-LAN)",
  "已保存，App 断开后重新连接即可生效。": "Saved. Disconnect and reconnect the app to apply.",
  "优先点对点传输，无法直连时使用配对地址连接。配对与协商仍需可达入口；可复用已有公网地址或 Tunnel，局域网地址仅限同网使用。": "Prefer peer-to-peer traffic and fall back to the pairing address. Pairing and negotiation still need a reachable entry. Reuse a public address or Tunnel; a LAN address works only on the same network.",
  "STUN 服务": "STUN servers",
  "每行一个 stun: 地址": "One stun: address per line",
  "默认使用 Cloudflare STUN 自动发现公网地址和端口，无需填写。可自定义覆盖；清空后恢复默认。STUN 不转发业务数据。": "Cloudflare STUN discovers public addresses and ports automatically. No input is required. Customize to override; clear to restore the default. STUN does not relay application traffic.",
  "保存中…": "Saving…",
  "保存连接设置": "Save connection settings",
  "请先保存连接设置": "Save connection settings first",
  "P2P 优先（实验）": "Prefer P2P (experimental)",
  "WebRTC 直连（实验）": "WebRTC direct (experimental)",
  "已启用：先尝试 P2P 直连，失败时使用 WebSocket。需要支持此能力的客户端。": "Enabled: try P2P first, then fall back to WebSocket. Requires a compatible client.",
  "尚未开启，当前使用 WebSocket。": "Not enabled; using WebSocket.",
  "RTC 组件不可用，当前使用 WebSocket。": "RTC component unavailable; using WebSocket.",
  "正在准备直连组件…": "Preparing the direct connection component...",
  "正在尝试直连": "Trying a direct connection",
  "直连 LAN": "Direct LAN",
  "直连 P2P": "Direct P2P",
  "WebRTC，路径待确认": "WebRTC; path not confirmed",
  "TURN 中继": "TURN relay",
  "控制通道": "Control channel",
  "会话通道": "Conversation channel",
  "连接方式说明与场景建议": "Route descriptions and advice",
  "怎么选连接方式": "How to choose a route",
  "局域网直连": "LAN direct",
  "手机与 DSH 在同一个可互访的局域网，使用 ws:// 私有地址；离开该网络就无法直连。": "Phone and DSH on the same reachable LAN, using a private ws:// address; unreachable once off that network.",
  "Cloudflare Channel（命名 Tunnel）": "Cloudflare Channel (named Tunnel)",
  "PC 主动连接 Cloudflare，外网用固定域名的 wss://；需要 Cloudflare 账户和域名。": "The PC dials Cloudflare; off-LAN access uses a fixed-domain wss://; needs a Cloudflare account and domain.",
  "无需账户或域名，Cloudflare 分配临时 wss:// 地址；隧道重建后地址可能变化。": "No account or domain needed; Cloudflare assigns a temporary wss:// address that may change when the tunnel rebuilds.",
  "公网服务器连接": "Public server",
  "DSH 运行在有固定公网 IPv4 的 Linux 服务器上，配置公网入口后用 wss:// 公网 IP 连接。": "DSH runs on a Linux server with a fixed public IPv4; configure public access, then connect via wss:// to the public IP.",
  "结合当前环境": "Based on this environment",
  "面板无法判断手机当前网络；请按手机所在位置选择，提示不会替你修改选择。": "The panel cannot detect the phone’s network; choose based on where the phone is. Hints will not change the selection.",
  "自动选择 · 优先内网直连": "Auto · prefer LAN direct",
  "自动选择 · 优先外网": "Auto · prefer off-LAN",
  "公网入口 + 优先 P2P（实验）": "Public entry + prefer P2P (experimental)",
  "公网入口 + 优先 P2P（选择后开启 P2P）": "Public entry + prefer P2P (turns P2P on)",
  "公网入口 + 优先 P2P（正在加载组件）": "Public entry + prefer P2P (loading runtime)",
  "公网入口 + 优先 P2P（组件不可用）": "Public entry + prefer P2P (runtime unavailable)",
  "开启 P2P 传输": "Enable P2P transport",
  "关闭 P2P 传输": "Disable P2P transport",
  "已开启 P2P 传输（已保存，切换连接方式后仍保持开启）。": "P2P transport enabled (saved; stays on when you change the connection method).",
  "已关闭 P2P 传输，改用 WebSocket。": "P2P transport disabled; using WebSocket.",
  "已关闭，当前只使用 WebSocket。开关独立保存，切换连接方式不会改变它。": "Off; WebSocket only. This switch is saved separately and is not changed by the connection method.",
  "公网入口 + 优先 P2P（P2P 开关已关闭）": "Public entry + prefer P2P (P2P switch is off)",
  "P2P 传输开关": "P2P transport switch",
  "P2P 传输（WebRTC）": "P2P transport (WebRTC)",
  "局域网直连 · 当前不可用": "LAN direct · currently unavailable",
  "Cloudflare 外网": "Cloudflare (off-LAN)",
  "手动输入地址": "Manual address",
  "请先完成 Cloudflare 配置": "Set up Cloudflare first",
  "请在下方开启 Quick Tunnel，或配置命名 Tunnel。外网入口就绪后，再生成配对二维码。": "Enable Quick Tunnel or configure a named Tunnel below. Generate the pairing QR code once the off-LAN entry is ready.",
  "WebSocket 地址": "WebSocket address",
  "局域网监听失败：\u0000": "LAN listener failed: \u0000",
  "局域网入口已开启\u0000": "LAN entry on\u0000",
  "，端口 \u0000": ", port \u0000",
  "局域网入口启动中…": "LAN entry starting...",
  "正在生成…": "Generating...",
  "请先开启移动网关": "Enable the mobile gateway first",
  "等待连接地址": "Waiting for an address",
  "生成配对二维码": "Generate pairing QR",
  "配对码仅可使用一次，5 分钟内有效。": "The pairing code is single-use and valid for 5 minutes.",
  "Cloudflare Tunnel · 外网接入": "Cloudflare Tunnel · off-LAN access",
  "首次开启自动准备 Tunnel 组件。": "Enabling it prepares the Tunnel component automatically.",
  "接入方式": "Access method",
  "Cloudflare 接入方式": "Cloudflare access method",
  "Quick Tunnel · 无需域名": "Quick Tunnel · no domain",
  "命名 Tunnel · 固定域名": "Named Tunnel · fixed domain",
  "临时地址可能变化，变化后需重新扫码。": "The temporary address may change; re-scan after a change.",
  "先在 Cloudflare 创建命名 Tunnel，把公开域名的 Service URL 设为 ": "Create a named Tunnel in Cloudflare first, set the public hostname’s Service URL to ",
  "。Tunnel Token 仅授权连接，不能自动创建公开主机名或 DNS；还需确认域名存在指向 Tunnel UUID.cfargotunnel.com 的已代理 CNAME 记录。": ". The Tunnel Token only authorises the connection; it cannot create public hostnames or DNS. Also confirm a proxied CNAME for the domain points to <Tunnel UUID>.cfargotunnel.com.",
  "公开域名": "Public hostname",
  "已保存；留空则保持原 Token": "Saved; leave blank to keep the current token",
  "粘贴 eyJ… Token": "Paste eyJ... token",
  "正在处理…": "Working...",
  "保存并连接": "Save and connect",
  "一键开启 Quick Tunnel": "Enable Quick Tunnel",
  "开启命名 Tunnel": "Enable named Tunnel",
  "检测公网 DNS / TLS / WebSocket": "Check public DNS / TLS / WebSocket",
  "重启 Tunnel": "Restart Tunnel",
  "关闭 Cloudflare Tunnel": "Disable Cloudflare Tunnel",
  "重启会短暂断开连接。": "Restarting briefly drops connections.",
  "未开启": "Off",
  "正在启动本机入口…": "Starting local entry...",
  "正在准备 cloudflared（首次需下载）…": "Preparing cloudflared (downloads on first use)...",
  "正在连接 Cloudflare…": "Connecting to Cloudflare...",
  "隧道传输已连接（不等于公网入口可达）": "Tunnel transport connected (does not mean the public entry is reachable)",
  "等待移动网关开启": "Waiting for the mobile gateway",
  "（检测时间：\u0000）": "(checked at \u0000)",
  "公网接入": "Public access",
  "正在检查系统组件…": "Checking system components...",
  "端口需要更新：Nginx 当前为 \u0000，DSH 当前为 \u0000": "Port update needed: Nginx is \u0000, DSH is \u0000",
  "已配置\u0000": "Configured\u0000",
  "，Nginx 转发至 DSH 端口 \u0000": ", Nginx forwards to DSH port \u0000",
  "Helper 已就绪，将自动使用当前 DSH 端口\u0000": "Helper ready; will use the current DSH port automatically\u0000",
  "服务器公网 IPv4": "Server public IPv4",
  "正在配置 Nginx 与证书…": "Configuring Nginx and certificates...",
  "更新公网配置": "Update public config",
  "配置公网接入": "Configure public access",
  "尚未安装系统 Helper。请在服务器执行一次初始化：": "System Helper is not installed. Run the one-time init on the server:",
  "刷新中…": "Refreshing...",
  "刷新": "Refresh",
  "加载中…": "Loading...",
  "请求超时，请重试。": "Request timed out. Try again.",
  "设备列表响应无效，请重试。": "Invalid device-list response. Try again.",
  "网关状态响应无效，请重试。": "Invalid gateway-status response. Try again.",
  "设备列表加载超时，请重试。": "Device list timed out. Try again.",
  "网关状态加载超时，请重试。": "Gateway status timed out. Try again.",
  "网关状态暂不可用": "Gateway status unavailable",
  "设备列表加载失败，请重试。": "Could not load devices. Try again.",
  "暂无已配对设备。": "No paired devices yet.",
  "当前没有在线设备。": "No devices online.",
  "收起离线设备": "Hide offline devices",
  "展开其他已配对设备（\u0000）": "Show other paired devices (\u0000)",
  "插件版本 \u0000": "Plugin version \u0000",
  "安装应用": "Install app",
  "在手机上安装应用": "Install the app on your phone",
  "手机与这台 DSH 需要在同一局域网，或先连接 VPN。": "The phone and this DSH must be on the same LAN, or the phone must be connected to the VPN first.",
  "下载 Android 安装包 (APK)。": "Download the Android APK.",
  "在浏览器提示时允许“安装未知应用”，然后打开下载的文件完成安装。": "When the browser asks, allow installing unknown apps, then open the downloaded file to install.",
  "打开应用，连接 VPN 后，扫描本页“连接与配对”中的二维码。": "Open the app, connect to the VPN, then scan the QR code under Connection & pairing.",
  "下载 APK": "Download APK",
  "打开最新 Release": "Open latest release",
  "查看 Release": "View release",
  "需要 Android 7 或更高版本。": "Requires Android 7 or later.",
  "先在 App Store 安装 TestFlight。": "Install TestFlight from the App Store first.",
  "加入 Whaleness 公测并安装测试版。": "Join the Whaleness beta and install the test build.",
  "连接 VPN 后，扫描本页“连接与配对”中的二维码。": "Connect to the VPN, then scan the QR code under Connection & pairing.",
  "需要 iOS 17 或更高版本。": "Requires iOS 17 or later.",
  "打开 TestFlight": "Open TestFlight",
  "加入公测": "Join the beta",
  "鸿蒙": "HarmonyOS",
  "在 HarmonyOS NEXT 设备上用系统浏览器打开邀请测试链接。": "Open the invite-test link in the system browser on a HarmonyOS NEXT device.",
  "确认设备已安装华为应用市场客户端。": "Make sure the Huawei AppGallery client is installed on the device.",
  "点击“开始测试”进入测试详情页，安装测试版并参与测试。": "Tap “Start testing” to open the test details, install the test build and join the test.",
  "打开邀请测试": "Open invite test",
  "打开应用市场": "Open AppGallery",
  "需要 HarmonyOS NEXT，并在应用市场中登录华为账号。": "Requires HarmonyOS NEXT and a Huawei account signed in to AppGallery.",
  "若无法打开测试详情页，可能是该版本发布范围未包含当前设备，请联系开发者确认。": "If the test details won't open, this build may not include your device yet — ask the developer to confirm.",
  "正在获取最新版本…": "Fetching the latest version...",
  "最新版本": "Latest version",
  "最新版本：\u0000": "Latest version: \u0000"
}
    const JA_UI = {
  "鲸尾网关助手": "ホエールゲートウェイアシスタント",
  "界面语言": "表示言語",
  "跟随 DSH": "DSH に従う",
  "跟随 DSH 的语言设置，也可单独选择此插件的显示语言。": "DSH の言語設定に従うか、このプラグインの表示言語を選択できます。",
  "正在读取网关环境…": "ゲートウェイ環境を読み取り中…",
  "macOS 电脑": "macOS コンピュータ",
  "Windows 电脑": "Windows コンピュータ",
  "Linux 服务器": "Linux サーバー",
  "当前设备": "このデバイス",
  "当前检测：\u0000；局域网入口\u0000；\u0000。": "現在の検出結果：\u0000；LAN 入口\u0000；\u0000。",
  "已就绪": "準備完了",
  "未就绪": "未準備",
  "公网服务器入口已配置": "パブリックサーバーの入口が設定済みです",
  "\u0000 Tunnel 已连接": "\u0000 Tunnel が接続されています",
  "命名": "名前付き",
  "隧道已连接，公网入口未验证或检测失败": "トンネルは接続されていますが、パブリック入口は未検証か検出に失敗しました",
  "Cloudflare Tunnel 连接中": "Cloudflare Tunnel に接続中",
  "外网入口未连接": "外部入口が接続されていません",
  "手机与 DSH 处于可互访的同一局域网时，建议选“局域网直连”。": "スマホと DSH が互いに到達できる同じ LAN にある場合は、「LAN 直接接続」がおすすめです。",
  "如果手机和 DSH 在同一局域网，先确认局域网入口已开启并监听成功。": "スマホと DSH が同じ LAN にある場合は、まず LAN 入口が有効で待ち受けできていることを確認してください。",
  "手机在外网时，建议使用已配置的公网服务器地址（“自动选择”）。": "スマホが外部ネットワークにある場合は、設定済みのパブリックサーバーアドレスの使用がおすすめです（「自動選択」）。",
  "手机在外网时，建议选“Cloudflare 外网”；当前命名 Tunnel 有固定域名。": "スマホが外部ネットワークにある場合は、「Cloudflare 外部」がおすすめです。現在の名前付き Tunnel には固定ドメインがあります。",
  "手机在外网临时使用时，建议选“Cloudflare 外网”；Quick 地址变化后需要重新确认。": "スマホを外部ネットワークで一時的に使う場合は、「Cloudflare 外部」がおすすめです。Quick アドレスが変わったら再確認が必要です。",
  "手机在外网时，无自有域名可开启 Quick Tunnel；有域名且需要固定地址可配置命名 Tunnel。": "スマホが外部ネットワークにあり、独自ドメインがなければ Quick Tunnel を有効化できます。ドメインがあり固定アドレスが必要な場合は名前付き Tunnel を設定してください。",
  "手机在外网时，若使用受支持的 Ubuntu/Debian 服务器且有固定公网 IPv4，可先配置“公网接入”，再选“自动选择”。": "スマホが外部ネットワークにあり、対応している Ubuntu/Debian サーバーで固定のパブリック IPv4 を使う場合は、先に「パブリックアクセス」を設定してから「自動選択」を選んでください。",
  "手机在外网时，需要一个可访问的 wss:// 地址；可在“手动输入地址”中填写。": "スマホが外部ネットワークにある場合は、到達できる wss:// アドレスが必要です。「アドレスを手動入力」に記入できます。",
  "在线": "オンライン",
  "离线": "オフライン",
  "最近连接：\u0000": "最終接続：\u0000",
  "尚未连接": "まだ接続されていません",
  "吊销 \u0000": "\u0000 を取り消す",
  "吊销中…": "取り消し中…",
  "吊销": "取り消し",
  "全选设备": "デバイスをすべて選択",
  "选择 \u0000": "\u0000 を選択",
  "批量删除（\u0000）": "選択したデバイスを削除（\u0000）",
  "删除中…": "削除中…",
  "已删除 \u0000 台设备": "\u0000 台のデバイスを削除しました",
  "已刷新 · \u0000": "更新済み · \u0000",
  "DSH Web 已收到停止指令。需要时可在 Terminal 运行 dsh web 重新启动。": "DSH Web は停止命令を受け取りました。必要なら Terminal で dsh web を実行して再起動してください。",
  "正在重启 DSH Web，当前连接会短暂中断…": "DSH Web を再起動しています。現在の接続は短時間切断されます…",
  "DSH Web 重启超时，请检查 /tmp/mobile-gateway.log": "DSH Web の再起動がタイムアウトしました。/tmp/mobile-gateway.log を確認してください",
  "当前浏览器不允许直接写入剪贴板，请选中文本后手动复制": "このブラウザではクリップボードへの直接書き込みができません。テキストを選択して手動でコピーしてください",
  "关闭设备鉴权后，任何能访问移动网关的人都可以控制 DSH。此选项仅限 Debug 阶段使用，确定继续吗？": "デバイス認証を無効にすると、モバイルゲートウェイに到達できる人は誰でも DSH を制御できてしまいます。このオプションは Debug 段階専用です。続行しますか？",
  "已吊销 \u0000": "\u0000 を取り消しました",
  "吊销失败：\u0000": "取り消しに失敗しました：\u0000",
  "设备配对二维码": "デバイスペアリング用 QR コード",
  "关闭配对窗口": "ペアリングウィンドウを閉じる",
  "使用移动客户端扫码": "モバイルクライアントでスキャン",
  "一次性设备配对二维码": "ワンタイムのデバイスペアリング用 QR コード",
  "Base64URL 配对字符串": "Base64URL ペアリング文字列",
  "✓ 已复制": "✓ コピーしました",
  "复制配对 Token": "ペアリング Token をコピー",
  "已复制到剪贴板": "クリップボードにコピーしました",
  "有效期至 \u0000；扫码成功后此二维码立即失效。": "有効期限は \u0000 までです。スキャンが成功すると、この QR コードは直ちに無効になります。",
  "移动设备管理": "モバイルデバイス管理",
  "移动设备": "モバイルデバイス",
  "正在加载网关状态…": "ゲートウェイの状態を読み込み中…",
  "移动网关已开启 · \u0000": "モバイルゲートウェイはオンです · \u0000",
  "设备鉴权已开启": "デバイス認証はオンです",
  "本机设备鉴权已关闭": "このマシンのデバイス認証はオフです",
  "移动网关已关闭 · 普通 WebUI 模式": "モバイルゲートウェイはオフです · 通常の WebUI モード",
  "工具": "ツール",
  "网关工具": "ゲートウェイツール",
  "重启当前网关": "現在のゲートウェイを再起動",
  "结束当前进程并重新启动 DSH Web": "現在のプロセスを終了して DSH Web を再起動",
  "停止 DSH Web": "DSH Web を停止",
  "结束后台进程，所有连接将断开": "バックグラウンドプロセスを終了します。すべての接続が切断されます",
  "关闭": "オフ",
  "移动网关设置分组": "モバイルゲートウェイ設定グループ",
  "通用设置": "一般設定",
  "向模型提供手机连接器": "モデルにスマートフォン接続機能を提供",
  "关闭后不再向后续模型请求提供连接器说明和 phone_* 工具，模型将无法调用手机连接器。聊天、配对和文件传输不受影响，设备授权保留。已发送的上下文不会自动删除。": "オフにすると、以降のモデル要求から接続機能の説明と phone_* ツールを除外し、モデルから呼び出せなくなります。チャット、ペアリング、ファイル転送と端末の権限設定は維持されます。送信済みのコンテキストは削除されません。",
  "连接与配对": "接続とペアリング",
  "可信设备": "信頼済みデバイス",
  "闹钟": "アラーム",
  "关闭重启提醒": "再起動リマインダーを閉じる",
  "关闭提醒": "リマインダーを閉じる",
  "若安装或更新后连接异常，请重启应用": "インストールや更新の後に接続がおかしい場合は、アプリを再起動してください",
  "完全退出并重启 APP／Desktop；Web UI 请重启 DSH Web 服务。": "APP／Desktop は完全に終了して再起動してください。Web UI の場合は DSH Web サービスを再起動してください。",
  "端口仍被占用时，请关闭其他 Harness 实例。": "ポートがまだ使用中の場合は、他の Harness インスタンスを閉じてください。",
  "网关运行模式": "ゲートウェイの動作モード",
  "重启后保持开启": "再起動後もオンのままにする",
  "等待可信设备连接，约 \u0000 分钟后自动关闭": "信頼済みデバイスの接続を待っています。約 \u0000 分後に自動でオフになります",
  "设备已连接过，本次运行保持开启；重启后重新计时": "デバイスが接続したことがあるため、今回はオンのままです。再起動後にタイマーはリセットされます",
  "不接受移动设备连接": "モバイルデバイスの接続を受け付けません",
  "临时开启": "一時的にオン",
  "常驻开启": "常時オン",
  "设备鉴权": "デバイス認証",
  "已开启，仅允许可信设备连接": "オン — 信頼済みデバイスのみ接続できます",
  "已关闭，仅影响本机 Debug 入口": "オフ — このマシンの Debug 入口にのみ影響します",
  "关闭设备鉴权": "デバイス認証を無効化",
  "开启设备鉴权": "デバイス認証を有効化",
  "Debug 模式：本机 DSH 入口将跳过设备凭证校验；独立局域网入口仍强制鉴权。": "Debug モード：このマシンの DSH 入口ではデバイス資格情報の検証をスキップします。独立した LAN 入口では引き続き認証が必須です。",
  "配对连接方式": "ペアリングの接続方法",
  "连接方式说明与场景建议": "接続方法の説明とシナリオ別のおすすめ",
  "怎么选连接方式": "接続方法の選び方",
  "局域网直连": "LAN 直接接続",
  "手机与 DSH 在同一个可互访的局域网，使用 ws:// 私有地址；离开该网络就无法直连。": "スマホと DSH が互いに到達できる同じ LAN にあり、プライベートな ws:// アドレスを使います。そのネットワークを離れると直接接続はできません。",
  "Cloudflare Channel（命名 Tunnel）": "Cloudflare Channel（名前付き Tunnel）",
  "PC 主动连接 Cloudflare，外网用固定域名的 wss://；需要 Cloudflare 账户和域名。": "PC から Cloudflare へ接続し、外部からは固定ドメインの wss:// を使います。Cloudflare アカウントとドメインが必要です。",
  "无需账户或域名，Cloudflare 分配临时 wss:// 地址；隧道重建后地址可能变化。": "アカウントやドメインは不要です。Cloudflare が一時的な wss:// アドレスを割り当てます。トンネルが再構築されるとアドレスが変わることがあります。",
  "公网服务器连接": "パブリックサーバー接続",
  "DSH 运行在有固定公网 IPv4 的 Linux 服务器上，配置公网入口后用 wss:// 公网 IP 连接。": "DSH が固定のパブリック IPv4 を持つ Linux サーバーで動いています。パブリック入口を設定した後、wss:// のパブリック IP で接続します。",
  "结合当前环境": "現在の環境に基づいて",
  "面板无法判断手机当前网络；请按手机所在位置选择，提示不会替你修改选择。": "パネルはスマホの現在のネットワークを判定できません。スマホの場所に合わせて選んでください。ヒントが選択を勝手に変えることはありません。",
  "自动选择 · 优先外网": "自動選択 · 外部を優先",
  "局域网直连 · 当前不可用": "LAN 直接接続 · 現在は利用できません",
  "公网入口 + 优先 P2P（选择后开启 P2P）": "パブリック入口 + P2P 優先（選択すると P2P を有効化）",
  "公网入口 + 优先 P2P（正在加载组件）": "パブリック入口 + P2P 優先（コンポーネント読み込み中）",
  "公网入口 + 优先 P2P（组件不可用）": "パブリック入口 + P2P 優先（コンポーネント利用不可）",
  "开启 P2P 传输": "P2P 転送を有効化",
  "关闭 P2P 传输": "P2P 転送を無効化",
  "已开启 P2P 传输（已保存，切换连接方式后仍保持开启）。": "P2P 転送を有効にしました（保存済み。接続方法を変えても有効のままです）。",
  "已关闭 P2P 传输，改用 WebSocket。": "P2P 転送を無効にしました。WebSocket を使用します。",
  "已关闭，当前只使用 WebSocket。开关独立保存，切换连接方式不会改变它。": "無効です。WebSocket のみを使用します。このスイッチは個別に保存され、接続方法を変えても変わりません。",
  "公网入口 + 优先 P2P（P2P 开关已关闭）": "パブリック入口 + P2P 優先（P2P スイッチはオフ）",
  "P2P 传输开关": "P2P 転送スイッチ",
  "P2P 传输（WebRTC）": "P2P 転送（WebRTC）",
  "WebRTC 直连（实验）": "WebRTC 直接接続（実験）",
  "Cloudflare 外网": "Cloudflare 外部",
  "手动输入地址": "アドレスを手動入力",
  "外网使用 Cloudflare Tunnel 进行连接，请在下方进行设置。": "外部からは Cloudflare Tunnel で接続します。下で設定してください。",
  "WebSocket 地址": "WebSocket アドレス",
  "局域网监听失败：\u0000": "LAN の待ち受けに失敗しました：\u0000",
  "局域网入口已开启\u0000": "LAN 入口はオンです\u0000",
  "，端口 \u0000": "、ポート \u0000",
  "局域网入口启动中…": "LAN 入口を起動中…",
  "正在生成…": "生成中…",
  "请先开启移动网关": "先にモバイルゲートウェイをオンにしてください",
  "等待连接地址": "接続アドレスを待っています",
  "生成配对二维码": "ペアリング用 QR コードを生成",
  "配对码仅可使用一次，5 分钟内有效。": "ペアリングコードは 1 回のみ使用でき、有効期限は 5 分間です。",
  "Cloudflare Tunnel · 外网接入": "Cloudflare Tunnel · 外部アクセス",
  "首次开启自动准备 Tunnel 组件。": "有効にすると Tunnel コンポーネントが自動で準備されます。",
  "接入方式": "アクセス方法",
  "Cloudflare 接入方式": "Cloudflare のアクセス方法",
  "Quick Tunnel · 无需域名": "Quick Tunnel · ドメイン不要",
  "命名 Tunnel · 固定域名": "名前付き Tunnel · 固定ドメイン",
  "临时地址可能变化，变化后需重新扫码。": "一時アドレスは変わることがあります。変わった場合は再度スキャンしてください。",
  "先在 Cloudflare 创建命名 Tunnel，把公开域名的 Service URL 设为 ": "まず Cloudflare で名前付き Tunnel を作成し、公開ホスト名の Service URL を次に設定してください：",
  "。Tunnel Token 仅授权连接，不能自动创建公开主机名或 DNS；还需确认域名存在指向 Tunnel UUID.cfargotunnel.com 的已代理 CNAME 记录。": "。Tunnel Token は接続の認可にのみ使われ、公開ホスト名や DNS を自動で作成することはできません。ドメインに、Tunnel UUID.cfargotunnel.com を指すプロキシ済み CNAME レコードがあることも確認してください。",
  "公开域名": "公開ドメイン",
  "已保存；留空则保持原 Token": "保存済み。空欄にすると現在の Token のままになります",
  "粘贴 eyJ… Token": "eyJ… Token を貼り付け",
  "正在处理…": "処理中…",
  "保存并连接": "保存して接続",
  "一键开启 Quick Tunnel": "Quick Tunnel をワンクリックで有効化",
  "开启命名 Tunnel": "名前付き Tunnel を有効化",
  "检测公网 DNS / TLS / WebSocket": "パブリック DNS / TLS / WebSocket を検出",
  "重启 Tunnel": "Tunnel を再起動",
  "关闭 Cloudflare Tunnel": "Cloudflare Tunnel を無効化",
  "重启会短暂断开连接。": "再起動すると接続が短時間切断されます。",
  "未开启": "オフ",
  "正在启动本机入口…": "このマシンの入口を起動中…",
  "正在准备 cloudflared（首次需下载）…": "cloudflared を準備中（初回はダウンロードが必要です）…",
  "正在连接 Cloudflare…": "Cloudflare に接続中…",
  "隧道传输已连接（不等于公网入口可达）": "トンネルの転送は接続されています（パブリック入口に到達できることとは別です）",
  "等待移动网关开启": "モバイルゲートウェイがオンになるのを待っています",
  "（检测时间：\u0000）": "（検出時刻：\u0000）",
  "公网接入": "パブリックアクセス",
  "正在检查系统组件…": "システムコンポーネントを確認中…",
  "端口需要更新：Nginx 当前为 \u0000，DSH 当前为 \u0000": "ポートの更新が必要です：Nginx は現在 \u0000、DSH は現在 \u0000",
  "已配置\u0000": "設定済み\u0000",
  "，Nginx 转发至 DSH 端口 \u0000": "、Nginx は DSH のポート \u0000 へ転送します",
  "Helper 已就绪，将自动使用当前 DSH 端口\u0000": "Helper の準備ができています。現在の DSH ポートを自動で使います\u0000",
  "服务器公网 IPv4": "サーバーのパブリック IPv4",
  "正在配置 Nginx 与证书…": "Nginx と証明書を設定中…",
  "更新公网配置": "パブリック設定を更新",
  "配置公网接入": "パブリックアクセスを設定",
  "尚未安装系统 Helper。请在服务器执行一次初始化：": "システム Helper がまだインストールされていません。サーバーで初期化を 1 回実行してください：",
  "刷新中…": "更新中…",
  "刷新": "更新",
  "加载中…": "読み込み中…",
  "请求超时，请重试。": "リクエストがタイムアウトしました。再試行してください。",
  "设备列表响应无效，请重试。": "デバイス一覧の応答が無効です。再試行してください。",
  "网关状态响应无效，请重试。": "ゲートウェイ状態の応答が無効です。再試行してください。",
  "设备列表加载超时，请重试。": "デバイス一覧の読み込みがタイムアウトしました。再試行してください。",
  "网关状态加载超时，请重试。": "ゲートウェイ状態の読み込みがタイムアウトしました。再試行してください。",
  "网关状态暂不可用": "ゲートウェイ状態を取得できません",
  "设备列表加载失败，请重试。": "デバイス一覧を読み込めませんでした。再試行してください。",
  "暂无已配对设备。": "ペアリング済みのデバイスはまだありません。",
  "当前没有在线设备。": "現在オンラインのデバイスはありません。",
  "收起离线设备": "オフラインのデバイスを隠す",
  "展开其他已配对设备（\u0000）": "他のペアリング済みデバイスを表示（\u0000）",
  "插件版本 \u0000": "プラグインのバージョン \u0000",
  "安装应用": "アプリをインストール",
  "在手机上安装应用": "スマホにアプリをインストール",
  "手机与这台 DSH 需要在同一局域网，或先连接 VPN。": "スマホとこの DSH は同じ LAN にあるか、先に VPN に接続する必要があります。",
  "下载 Android 安装包 (APK)。": "Android インストールパッケージ（APK）をダウンロードします。",
  "在浏览器提示时允许“安装未知应用”，然后打开下载的文件完成安装。": "ブラウザで求められたら「不明なアプリのインストール」を許可し、ダウンロードしたファイルを開いてインストールを完了してください。",
  "打开应用，连接 VPN 后，扫描本页“连接与配对”中的二维码。": "アプリを開き、VPN に接続した後、本ページの「接続とペアリング」にある QR コードをスキャンしてください。",
  "下载 APK": "APK をダウンロード",
  "打开最新 Release": "最新の Release を開く",
  "查看 Release": "Release を表示",
  "需要 Android 7 或更高版本。": "Android 7 以降が必要です。",
  "先在 App Store 安装 TestFlight。": "まず App Store で TestFlight をインストールしてください。",
  "加入 Whaleness 公测并安装测试版。": "Whaleness のベータに参加してテスト版をインストールしてください。",
  "连接 VPN 后，扫描本页“连接与配对”中的二维码。": "VPN に接続した後、本ページの「接続とペアリング」にある QR コードをスキャンしてください。",
  "需要 iOS 17 或更高版本。": "iOS 17 以降が必要です。",
  "打开 TestFlight": "TestFlight を開く",
  "加入公测": "ベータに参加",
  "鸿蒙": "HarmonyOS",
  "在 HarmonyOS NEXT 设备上用系统浏览器打开邀请测试链接。": "HarmonyOS NEXT 端末のシステムブラウザで招待テストのリンクを開きます。",
  "确认设备已安装华为应用市场客户端。": "端末に Huawei AppGallery クライアントがインストールされていることを確認します。",
  "点击“开始测试”进入测试详情页，安装测试版并参与测试。": "「テストを開始」をタップしてテスト詳細を開き、テスト版をインストールして参加します。",
  "打开邀请测试": "招待テストを開く",
  "打开应用市场": "AppGallery を開く",
  "需要 HarmonyOS NEXT，并在应用市场中登录华为账号。": "HarmonyOS NEXT と、AppGallery にサインインした HUAWEI アカウントが必要です。",
  "若无法打开测试详情页，可能是该版本发布范围未包含当前设备，请联系开发者确认。": "テスト詳細が開けない場合、このビルドが端末の対象外の可能性があります。開発者にご確認ください。",
  "正在获取最新版本…": "最新バージョンを取得中…",
  "最新版本": "最新バージョン",
  "最新版本：\u0000": "最新バージョン：\u0000",
}
    function tr(strings, ...values) {
      const dict = uiLanguage.locale === 'en' ? EN_UI : uiLanguage.locale === 'ja' ? JA_UI : undefined
      if (typeof strings === 'string') return dict ? (dict[strings] ?? strings) : strings
      const key = strings.raw.join('\u0000')
      const translated = dict ? dict[key] : undefined
      if (translated === undefined) {
        return strings.reduce((acc, part, index) => acc + part + (index < values.length ? String(values[index]) : ''), '')
      }
      let next = 0
      return translated.replace(/\u0000/g, () => {
        const value = values[next++]
        return value === undefined ? '' : String(value)
      })
    }

    let open = false
    const listeners = new Set()
    const setOpen = (value) => {
      open = value
      for (const listener of listeners) listener()
    }
    const subscribe = (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    }
    const getOpen = () => open

    // 侧边栏入口开关：由管理接口 /mgw/ui 持久化；apply() 时读取一次，
    // 面板内切换后立即通知侧边栏按钮显示/隐藏。
    let sidebarEntry = true
    const sidebarListeners = new Set()
    const getSidebarEntry = () => sidebarEntry
    const setSidebarEntry = (value) => {
      const next = value !== false
      if (next === sidebarEntry) return
      sidebarEntry = next
      for (const listener of sidebarListeners) listener()
    }
    const subscribeSidebar = (listener) => {
      sidebarListeners.add(listener)
      return () => sidebarListeners.delete(listener)
    }

    // 左侧栏显示入口总开关：关闭时侧边栏底部与上方插件区两个入口全部隐藏
    // （子开关的各自状态保留，重新开启总开关后按原样恢复）。
    let entryMaster = true
    const entryMasterListeners = new Set()
    const getEntryMaster = () => entryMaster
    const setEntryMaster = (value) => {
      const next = value !== false
      if (next === entryMaster) return
      entryMaster = next
      for (const listener of entryMasterListeners) listener()
      // 插件区条目由已注册条目驱动，总开关变化也要重新注册/注销。
      syncPluginsAreaSlot()
    }
    const subscribeEntryMaster = (listener) => {
      entryMasterListeners.add(listener)
      return () => entryMasterListeners.delete(listener)
    }

    // 左侧栏上方插件区入口开关：同样由 /mgw/ui 持久化（默认隐藏）。面板列表
    // 由已注册的 sidebar.panellist 条目驱动，只渲染 null 会留下幽灵图标，
    // 因此切换时必须注册/注销条目本身——syncPluginsAreaSlot 在 apply()
    // 捕获 ctx.slots 后生效， inject 回调保证侧边栏声明存在后再安装。
    // 实际生效还要看总开关：entryMaster && pluginsEntry。
    let pluginsAreaEntry = true
    const pluginsAreaListeners = new Set()
    const getPluginsAreaEntry = () => pluginsAreaEntry
    const setPluginsAreaEntry = (value) => {
      const next = value === true
      if (next === pluginsAreaEntry) return
      pluginsAreaEntry = next
      for (const listener of pluginsAreaListeners) listener()
      syncPluginsAreaSlot()
    }
    const subscribePluginsArea = (listener) => {
      pluginsAreaListeners.add(listener)
      return () => pluginsAreaListeners.delete(listener)
    }
    let pluginsAreaSlots = null
    let pluginsAreaDispose = null
    let mainPanelDispose = null
    // apply 阶段只捕获宿主 ctx；layout 服务可能尚未部署，读取属性会抛
    // ServiceNotFound —— 所以点击时才惰性访问，绝不在 apply 阶段碰它。
    let sidebarHost = null
    function syncPluginsAreaSlot() {
      if (!pluginsAreaSlots) return
      const show = getEntryMaster() && getPluginsAreaEntry()
      // 图标：面板列表由已注册条目驱动，必须注册/注销条目本身。
      if (show && !pluginsAreaDispose) {
        pluginsAreaDispose = pluginsAreaSlots.register(
          { name: 'sidebar.panellist', id: 'mobile-gateway-panel', order: 90, label: '鲸尾网关助手' },
          PluginsAreaIcon,
        )
      } else if (!show && pluginsAreaDispose) {
        pluginsAreaDispose()
        pluginsAreaDispose = null
      }
      // 内容：宿主点击图标后按 main 槽的同名 key 路由中央面板；不注册的话
      // 图标点了没有反应。
      if (show && !mainPanelDispose) {
        mainPanelDispose = pluginsAreaSlots.register(
          { name: 'main', key: 'mobile-gateway-panel' },
          () => React.createElement(GatewayPanelPage),
        )
      } else if (!show && mainPanelDispose) {
        mainPanelDispose()
        mainPanelDispose = null
      }
    }
    // 连接与配对模块显示：配对总开关 + App/小程序两个子开关（/mgw/ui 持久化）。
    // 总开关关闭时两个配对模块整体隐藏；子开关状态保留，重开后按原样恢复。
    let pairingFlags = { appModule: true, miniModule: true }
    const pairingFlagListeners = new Set()
    const getPairingFlag = (name) => pairingFlags[name]
    const setPairingFlag = (name, truthyDefault, value) => {
      const next = truthyDefault ? value !== false : value === true
      if (next === pairingFlags[name]) return
      pairingFlags = { ...pairingFlags, [name]: next }
      for (const listener of pairingFlagListeners) listener()
    }
    const subscribePairingFlags = (listener) => {
      pairingFlagListeners.add(listener)
      return () => pairingFlagListeners.delete(listener)
    }

    // 插件区图标与底部入口共用手机字形；PanelIcon 传入 { size, active }。
    function PluginsAreaIcon({ size }) {
      const s = Number(size) || 18
      return React.createElement('svg', { width: s, height: s, viewBox: '0 0 24 24', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
        React.createElement('rect', { x: 6, y: 2, width: 12, height: 20, rx: 2.5 }),
        React.createElement('path', { d: 'M10 18h4' }))
    }

    // Shared Web UI / Desktop semantic tokens update with the host theme.
    const restartNoticeStorageKey = 'mobile-gateway-dismissed-restart-notice'
    let dismissedRestartInstance = null
    try { dismissedRestartInstance = window.localStorage.getItem(restartNoticeStorageKey) } catch { /* storage unavailable */ }

    const colors = {
      panel: 'var(--dsw-alias-bg-layer-2, var(--color-bg, Canvas))',
      card: 'var(--dsw-alias-bg-module-platform, var(--color-bg-elevated, Canvas))',
      text: 'var(--dsw-alias-label-primary, var(--color-text, CanvasText))',
      muted: 'var(--dsw-alias-label-secondary, var(--color-text-muted, GrayText))',
      border: 'var(--dsw-alias-border-l3, var(--color-border, rgba(127,127,127,.24)))',
      accent: 'var(--dsw-alias-button-primary-fill, var(--color-primary, #4f7cff))',
      accentText: 'var(--dsw-alias-label-primary-foreground, #fff)',
      danger: 'var(--dsw-alias-state-error-primary, #dc4c64)',
      success: 'var(--dsw-alias-state-success-primary, #2fb171)',
    }
    const RELEASES_LATEST = 'https://github.com/Clarklevis1995/dsh-mobile/releases/latest'
    const TESTFLIGHT_URL = 'https://testflight.apple.com/join/1Euwby6r'
    const TESTFLIGHT_APP_URL = 'https://apps.apple.com/app/testflight/id899247664'
    // 鸿蒙走华为应用市场的邀请测试（尝鲜应用）：链接带 taskId，需在 HarmonyOS 设备系统浏览器打开。
    const HARMONY_INVITE_URL = 'https://appgallery.huawei.com/link/invite-test-wap?taskId=ee5557eba35d439937ac9b78b1fda688'
    const HARMONY_APPGALLERY_URL = 'https://appgallery.huawei.com/'
    // 鸿蒙走华为应用市场的邀请测试，版本由发布侧决定，不跟 GitHub Release tag 走。
    const HARMONY_APP_VERSION = '1.3.0'
    const INSTALL_SHOTS = {
      android: 'data:image/webp;base64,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',
      ios: 'data:image/webp;base64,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',
      harmony: 'data:image/webp;base64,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',
    }
    const styles = {
      backdrop: {
        position: 'fixed', inset: 0, zIndex: 1200, pointerEvents: 'auto',
        background: 'var(--dsw-alias-bg-mask-1, rgba(0,0,0,.32))', display: 'flex',
        justifyContent: 'center', alignItems: 'center',
        padding: 'max(16px, var(--dsh-frame-overlay-top, 16px)) 16px', boxSizing: 'border-box',
      },
      panel: {
        width: 'clamp(640px, 84vw, 1120px)', maxWidth: '100%', maxHeight: '100%', minHeight: 0, height: 'min(780px, calc(100dvh - 48px))', overflow: 'hidden',
        scrollbarWidth: 'none', msOverflowStyle: 'none',
        display: 'flex', flexDirection: 'column',
        background: colors.panel, color: colors.text, border: `1px solid ${colors.border}`, borderRadius: 'var(--dsw-radius-panel, 16px)',
        boxShadow: 'var(--dsw-elevation-prominent, 0 20px 60px rgba(0,0,0,.22))', padding: 24,
        fontFamily: 'var(--dsw-font-family, system-ui, sans-serif)', fontSize: 13, boxSizing: 'border-box',
      },
      header: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18, flexShrink: 0 },
      title: { margin: 0, fontSize: 22, fontWeight: 650 },
      card: { background: 'transparent', border: 0, borderBottom: `1px solid ${colors.border}`, borderRadius: 0, padding: '16px 0', marginBottom: 0, flexShrink: 0 },
      label: { display: 'block', color: colors.muted, fontSize: 12, marginBottom: 6 },
      input: { width: '100%', boxSizing: 'border-box', border: `1px solid ${colors.border}`, borderRadius: 10, padding: '8px 12px', marginBottom: 8, background: colors.card, color: 'inherit', outline: 'none' },
      pairingText: { width: '100%', minHeight: 86, boxSizing: 'border-box', resize: 'vertical', border: `1px solid ${colors.border}`, borderRadius: 8, padding: '9px 10px', margin: '10px 0', background: 'transparent', color: 'inherit', outline: 'none', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: 11, lineHeight: 1.45, overflowWrap: 'anywhere' },
      button: { cursor: 'pointer', border: `1px solid ${colors.border}`, background: 'transparent', borderRadius: 8, padding: '7px 11px', color: 'inherit', font: 'inherit' },
      headerButton: { width: 34, height: 34, boxSizing: 'border-box', border: 0, padding: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
      primary: { background: colors.accent, color: colors.accentText, borderColor: colors.accent, width: '100%' },
      muted: { color: colors.muted, fontSize: 12, lineHeight: 1.45 },
      row: { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', columnGap: 12, alignItems: 'center', padding: '12px 0', borderBottom: `1px solid ${colors.border}` },
      badge: { display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, marginLeft: 8, color: colors.muted },
      dot: { width: 7, height: 7, borderRadius: 99, display: 'inline-block' },
      error: { color: colors.danger, background: 'rgba(220,76,100,.12)', borderRadius: 8, padding: 10, marginBottom: 12 },
      cloudflareNotice: { background: 'rgba(236,72,153,.12)', border: '1px solid rgba(236,72,153,.3)', borderRadius: 10, padding: '12px 14px', marginTop: 16, fontSize: 12, lineHeight: 1.6 },
      qr: { display: 'block', width: 220, height: 220, margin: '12px auto', background: '#fff', borderRadius: 10, padding: 8 },
      helpButton: { width: 20, height: 20, boxSizing: 'border-box', padding: 0, borderRadius: '50%', border: 0, background: 'var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.1))', color: 'var(--dsw-alias-label-tertiary, #888)', cursor: 'help', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, fontSize: 12, fontWeight: 600, lineHeight: 1 },
      helpBubble: { position: 'absolute', top: '100%', left: 0, zIndex: 20, width: 'min(300px, calc(100vw - 88px))', maxHeight: 'min(440px, calc(100vh - 160px))', overflowY: 'auto', boxSizing: 'border-box', padding: 12, borderRadius: 10, border: `1px solid ${colors.border}`, background: colors.panel, color: colors.text, boxShadow: '0 12px 28px rgba(0,0,0,.35)', fontSize: 12, lineHeight: 1.5 },
      toolsMenu: { position: 'absolute', top: 'calc(100% + 6px)', right: 0, zIndex: 30, width: 250, maxWidth: 'calc(100vw - 48px)', border: `1px solid ${colors.border}`, borderRadius: 10, padding: 5, background: colors.panel, boxShadow: '0 12px 28px rgba(0,0,0,.35)' },
      toolsItem: { display: 'block', width: '100%', padding: '9px 10px', textAlign: 'left', border: 0, borderRadius: 7, background: 'transparent', color: colors.text, font: 'inherit', cursor: 'pointer' },
      switch: { position: 'relative', display: 'inline-flex', width: 42, height: 24, flexShrink: 0 },
      switchInput: { position: 'absolute', opacity: 0, width: 1, height: 1 },
      switchTrack: { position: 'absolute', inset: 0, borderRadius: 99, transition: 'background .18s ease', cursor: 'pointer' },
      switchKnob: { position: 'absolute', top: 3, width: 18, height: 18, borderRadius: 99, background: '#fff', boxShadow: '0 1px 3px rgba(0,0,0,.35)', transition: 'left .18s ease', pointerEvents: 'none' },
      version: { flexShrink: 0, marginTop: 'auto', padding: '18px 2px 0', color: colors.muted, fontSize: 11, lineHeight: 1.4, textAlign: 'right', letterSpacing: '.02em' },
    }

    // page 变体的面板样式：填满中央面板，去掉模态的阴影/限高/边框。
    styles.panelPage = { ...styles.panel, width: '100%', maxWidth: 'none', height: '100%', maxHeight: 'none', boxShadow: 'none', border: 0, borderRadius: 0, background: 'transparent' }

    const panelCss = `
      /* The slot uses display: contents, so its parent lays out the buttons. */
      :has(> [data-slot="sidebar.footer.action"] .mgw-footer-button) {
        flex-wrap: wrap;
        max-inline-size: 100%;
      }
      .mgw-footer-label {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      @keyframes mgw-pairing-enter {
        from { opacity: 0; transform: scale(.82); }
        to { opacity: 1; transform: scale(1); }
      }
      .mgw-pairing-dialog {
        transform-origin: center;
        animation: mgw-pairing-enter 240ms cubic-bezier(.2, .8, .2, 1);
      }
      @keyframes mgw-pairing-exit {
        from { opacity: 1; transform: scale(1); }
        to { opacity: 0; transform: scale(.82); }
      }
      .mgw-pairing-dialog[data-closing="true"] {
        animation: mgw-pairing-exit 180ms ease-in forwards;
        pointer-events: none;
      }
      @media (prefers-reduced-motion: reduce) {
        .mgw-pairing-dialog { animation: none; }
      }
      .mobile-gateway-panel, .mobile-gateway-panel *, .mgw-pairing-dialog, .mgw-pairing-dialog *, .mgw-select-menu {
        scrollbar-width: none !important;
        -ms-overflow-style: none;
      }
      .mobile-gateway-panel::-webkit-scrollbar, .mobile-gateway-panel *::-webkit-scrollbar,
      .mgw-pairing-dialog::-webkit-scrollbar, .mgw-pairing-dialog *::-webkit-scrollbar, .mgw-select-menu::-webkit-scrollbar {
        display: none !important;
        width: 0;
        height: 0;
      }
      .mobile-gateway-panel .mgw-body { display: grid; grid-template-columns: 180px minmax(0, 1fr); gap: 28px; flex: 1; min-height: 0; }
      .mobile-gateway-panel .mgw-nav { display: flex; flex-direction: column; gap: 4px; }
      .mobile-gateway-panel .mgw-nav button { text-align: left; border: 0; padding: 12px 14px; border-radius: 10px; background: transparent; color: inherit; font: inherit; cursor: pointer; }
      .mobile-gateway-panel .mgw-nav button[aria-current="page"] { background: var(--dsw-alias-bg-overlay, rgba(127,127,127,.12)); font-weight: 500; }
      .mobile-gateway-panel .mgw-nav button:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.08)); }
      .mobile-gateway-panel .mgw-content { min-width: 0; overflow-y: auto; scrollbar-width: none; padding-right: 4px; }
      .mobile-gateway-panel .mgw-content::-webkit-scrollbar { display: none; }
      .mobile-gateway-panel .mgw-content p { margin: 6px 0 10px; }
      .mobile-gateway-panel strong { font-weight: 550; }
      .mobile-gateway-panel .mgw-device-permissions > summary::-webkit-details-marker { display: none; }
      .mobile-gateway-panel .mgw-device-permissions[open] > summary .mgw-permissions-chevron { transform: rotate(90deg); }
      .mobile-gateway-panel .mgw-section-title { margin: 0 0 10px; font-size: 17px; line-height: 1.4; font-weight: 650; color: inherit; }
      .mobile-gateway-panel .mgw-setting-row { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; margin-bottom: 12px; }
      .mobile-gateway-panel .mgw-setting-row select { width: auto !important; max-width: 100%; min-width: 150px; margin-bottom: 0 !important; flex-shrink: 1; }
      .mobile-gateway-panel .mgw-cloudflare-block input, .mobile-gateway-panel .mgw-cloudflare-block .mgw-select-trigger { background: var(--dsw-alias-bg-layer-2, Canvas) !important; }
      .mobile-gateway-panel .mgw-route-guide { margin-bottom: 18px; }
      .mobile-gateway-panel .mgw-route-scenes { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin: 12px 0; }
      .mobile-gateway-panel .mgw-route-scene { min-width: 0; text-align: left; font: inherit; color: inherit; padding: 12px; border: 1px solid var(--dsw-alias-border-l3, rgba(127,127,127,.24)); border-radius: 10px; background: var(--dsw-alias-bg-module-platform, Canvas); cursor: pointer; }
      .mobile-gateway-panel .mgw-route-scene strong, .mobile-gateway-panel .mgw-route-scene span { display: block; overflow-wrap: anywhere; }
      .mobile-gateway-panel .mgw-route-scene span { margin-top: 5px; }
      .mobile-gateway-panel .mgw-route-scene[aria-pressed="true"] { border-color: currentColor; }
      .mobile-gateway-panel .mgw-guide-launch { width: 100%; padding: 16px; border: 1px solid #bddcff; border-radius: 12px; color: #183b56; background: #edf6ff; text-align: left; font: inherit; cursor: pointer; }
      .mobile-gateway-panel .mgw-guide-launch:hover { background: #e0efff; }
      .mobile-gateway-panel .mgw-guide-launch strong, .mobile-gateway-panel .mgw-guide-launch span { display: block; overflow-wrap: anywhere; }
      .mobile-gateway-panel .mgw-guide-launch span { margin-top: 5px; }
      .mobile-gateway-panel .mgw-wizard-body { min-height: 0; overflow-y: auto; padding: 4px 0 0; }
      .mobile-gateway-panel .mgw-wizard-dialog .mgw-route-scenes { grid-template-columns: minmax(0, 1fr); }
      .mobile-gateway-panel .mgw-wizard-result { padding: 16px; margin: 12px 0; border-radius: 10px; background: var(--dsw-alias-bg-module-platform, Canvas); }
      .mobile-gateway-panel .mgw-action-label { display: inline-flex; align-items: center; gap: 8px; }
      .mobile-gateway-panel .mgw-action-spinner { width: 12px; height: 12px; flex: 0 0 12px; border: 2px solid currentColor; border-right-color: transparent; border-radius: 50%; animation: mgw-action-spin .8s linear infinite; }
      @keyframes mgw-action-spin { to { transform: rotate(360deg); } }
      .mobile-gateway-panel .mgw-action-toast { position: fixed; z-index: 1300; top: 50%; left: 50%; transform: translate(-50%, -50%); display: flex; align-items: center; justify-content: center; gap: 14px; width: max-content; max-width: min(560px, calc(100vw - 32px)); box-sizing: border-box; padding: 14px 20px; border: 0; border-radius: 12px; background: rgba(0,0,0,.9); color: #fff; font-size: 14px; line-height: 1.5; text-align: center; box-shadow: 0 0 20px 6px rgba(0,0,0,.22), 0 12px 32px rgba(0,0,0,.18); -webkit-backdrop-filter: blur(12px); backdrop-filter: blur(12px); }
      .mobile-gateway-panel .mgw-action-toast > span { min-width: 0; overflow-wrap: anywhere; }
      @media (prefers-reduced-motion: reduce) { .mobile-gateway-panel .mgw-action-spinner { animation: none; } }
      .mobile-gateway-panel .mgw-wizard-actions { display: flex; flex-wrap: wrap; gap: 8px; margin: 12px 0; }
      .mobile-gateway-panel .mgw-route-scene:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.08)); }
      .mobile-gateway-panel .mgw-route-scene:disabled { opacity: .5; cursor: default; }
      .mobile-gateway-panel .mgw-connection-summary { margin: 8px 0 14px; padding: 10px 12px; border-left: 2px solid var(--dsw-alias-border-l3, rgba(127,127,127,.24)); }
      .mobile-gateway-panel .mgw-connection-summary dl { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 6px 14px; margin: 0; font-size: 14px; }
      .mobile-gateway-panel .mgw-connection-summary dt { color: var(--dsw-alias-label-secondary, GrayText); }
      .mobile-gateway-panel .mgw-connection-summary dd { margin: 0; overflow-wrap: anywhere; }
      .mobile-gateway-panel .mgw-advanced-connection { margin: 10px 0 14px; }
      .mobile-gateway-panel .mgw-advanced-connection summary { cursor: pointer; margin-bottom: 10px; }
      .mobile-gateway-panel .mgw-setting-label { font-size: 14px; font-weight: 550; color: inherit; }

      .mobile-gateway-panel input:focus-visible, .mobile-gateway-panel select:focus-visible, .mobile-gateway-panel button:focus-visible { outline: 2px solid var(--dsw-alias-label-primary, currentColor); outline-offset: 2px; }
      @media (max-width: 640px) {
        .mobile-gateway-panel .mgw-route-scenes { grid-template-columns: minmax(0, 1fr); }
        .mobile-gateway-panel .mgw-body { grid-template-columns: minmax(0, 1fr); gap: 8px; }
        /* Fork: the dialog nav is not the settings rail — keep it a tab strip.
           dsh-settings-mobile-nav collapses the first <nav> of any settings
           dialog, which used to swallow ours and leave a lone expand button.
           A stable height plus the marker below opts out. */
        .mobile-gateway-panel .mgw-nav { flex-direction: row; flex-wrap: nowrap; }
        .mobile-gateway-panel .mgw-nav button {
          flex: 1 1 0; min-width: 0; min-height: 40px; height: 40px;
          padding: 8px 6px; text-align: center; white-space: nowrap;
          overflow: hidden; text-overflow: ellipsis;
        }
      }
    `

    function GatewaySelect({ style, children, value, onChange, disabled, ...props }) {
      const options = React.Children.toArray(children).filter((child) => React.isValidElement(child))
      const [menu, setMenu] = React.useState(null)
      const [active, setActive] = React.useState(0)
      const buttonRef = React.useRef(null)
      const menuRef = React.useRef(null)
      const menuId = React.useId()
      const selected = options.find((option) => option.props.value === value)
      const enabled = options.map((option, index) => option.props.disabled ? -1 : index).filter((index) => index >= 0)
      const close = (restoreFocus = false) => {
        setMenu(null)
        if (restoreFocus) buttonRef.current?.focus()
      }
      const openMenu = () => {
        if (disabled) return
        const rect = buttonRef.current.getBoundingClientRect()
        const computed = window.getComputedStyle(buttonRef.current)
        const fontSize = parseFloat(computed.fontSize) || 14
        const lineHeight = parseFloat(computed.lineHeight) || fontSize * 1.5
        const measure = document.createElement('canvas').getContext('2d')
        if (measure) measure.font = computed.font || `${fontSize}px sans-serif`
        const longest = Math.max(...options.map((option) => measure
          ? measure.measureText(String(option.props.children)).width : String(option.props.children).length * fontSize))
        const height = Math.min(options.length * Math.max(40, lineHeight + 16) + 14, window.innerHeight - 24)
        const width = Math.min(Math.max(rect.width, longest + 72, 200), window.innerWidth - 24)
        setActive(Math.max(0, options.findIndex((option) => option.props.value === value && !option.props.disabled)))
        setMenu({ left: Math.max(12, Math.min(rect.left, window.innerWidth - width - 12)),
          top: Math.max(12, rect.bottom + height + 6 <= window.innerHeight - 12 ? rect.bottom + 6 : rect.top - height - 6), width, maxHeight: window.innerHeight - 24 })
      }
      const choose = (index) => {
        const option = options[index]
        if (!option || option.props.disabled) return
        onChange?.({ target: { value: option.props.value } })
        close(true)
      }
      React.useEffect(() => {
        if (!menu) return
        menuRef.current?.focus()
        const outside = (event) => {
          if (!buttonRef.current?.contains(event.target) && !menuRef.current?.contains(event.target)) close()
        }
        const scrolled = (event) => { if (!menuRef.current?.contains(event.target)) close() }
        const resized = () => close()
        document.addEventListener('pointerdown', outside)
        document.addEventListener('scroll', scrolled, true)
        window.addEventListener('resize', resized)
        return () => {
          document.removeEventListener('pointerdown', outside)
          document.removeEventListener('scroll', scrolled, true)
          window.removeEventListener('resize', resized)
        }
      }, [menu])
      React.useEffect(() => {
        if (menu) document.getElementById(`${menuId}-${active}`)?.scrollIntoView({ block: 'nearest' })
      }, [active, menu])
      return React.createElement('span', { style: { display: 'inline-flex', maxWidth: '100%', minWidth: 0 } },
        React.createElement('button', { ...props, className: 'mgw-select-trigger', ref: buttonRef, type: 'button', disabled,
          'aria-haspopup': 'listbox', 'aria-expanded': !!menu, 'aria-controls': menu ? menuId : undefined,
          onClick: () => menu ? close() : openMenu(),
          onKeyDown: (event) => {
            if (['ArrowDown', 'ArrowUp'].includes(event.key)) { event.preventDefault(); openMenu() }
          },
          style: { ...style, width: 'auto', maxWidth: '100%', marginBottom: 0, border: 0, borderRadius: 12,
            padding: '10px 16px', background: colors.card, color: colors.text, font: 'inherit', cursor: disabled ? 'default' : 'pointer',
            display: 'inline-flex', alignItems: 'center', gap: 18, opacity: disabled ? .5 : 1 } },
          React.createElement('span', { style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, selected?.props.children || value),
          React.createElement('svg', { width: 14, height: 14, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
            strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, style: { flexShrink: 0 } },
            React.createElement('path', { d: 'M6 9l6 6 6-6' }))),
        menu ? React.createElement('div', { className: 'mgw-select-menu', ref: menuRef, id: menuId, role: 'listbox', tabIndex: -1,
          'aria-label': props['aria-label'], 'aria-activedescendant': `${menuId}-${active}`,
          style: { ...menu, position: 'fixed', zIndex: 1250, boxSizing: 'border-box', overflowY: 'auto', padding: 6,
            background: colors.panel, color: colors.text, border: `1px solid ${colors.border}`, borderRadius: 14,
            boxShadow: 'var(--dsw-elevation-prominent, 0 8px 28px rgba(0,0,0,.12))', outline: 'none' },
          onKeyDown: (event) => {
            if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(true) }
            else if (event.key === 'Tab') close()
            else if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); choose(active) }
            else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
              event.preventDefault()
              const index = enabled.indexOf(active)
              setActive(event.key === 'Home' ? enabled[0] : event.key === 'End' ? enabled[enabled.length - 1]
                : enabled[(index + (event.key === 'ArrowDown' ? 1 : -1) + enabled.length) % enabled.length])
            }
          } }, options.map((option, index) => React.createElement('div', { key: option.props.value,
            id: `${menuId}-${index}`, role: 'option', 'aria-selected': option.props.value === value, 'aria-disabled': !!option.props.disabled,
            onPointerMove: () => { if (!option.props.disabled) setActive(index) }, onClick: () => choose(index),
            style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, minHeight: 40, whiteSpace: 'nowrap',
              boxSizing: 'border-box', padding: '8px 12px', borderRadius: 8, cursor: option.props.disabled ? 'default' : 'pointer',
              opacity: option.props.disabled ? .4 : 1, background: active === index ? 'var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.08))' : 'transparent' } },
            React.createElement('span', { style: { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }, title: String(option.props.children) }, option.props.children), option.props.value === value ? React.createElement('svg', { width: 16, height: 16, viewBox: '0 0 24 24',
              fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, style: { flexShrink: 0 } },
              React.createElement('path', { d: 'M5 12l4 4L19 6' })) : null))) : null)
    }

    // --------------------------------------------------------------------------
    // Settings-nav glyph, pinned by the plugin itself.
    //
    // The `settings.section` contract carries no icon field — the core reads
    // only id/label/order and `navIcon(id)` falls back to the gear for every
    // unknown id. Patching that core bundle is not durable: a DSH runtime
    // re-extract, or any other plugin installing/removing its own patch, wipes
    // it. So this plugin pins its own glyph at runtime instead.
    // It finds its nav cell by label text and rewrites the existing <svg> in
    // place, keeping the shell's element, class and box — nothing here depends
    // on the shell's hashed class names, so a DSH upgrade cannot break it. A
    // MutationObserver re-applies the glyph whenever the shell re-renders the
    // nav and restores the gear.
    // `glyph()` is pure and returns the markup: it runs BEFORE any DOM mutation,
    // so a throwing glyph leaves the shell's own icon in place rather than
    // blanking the cell.
    const NAV_LABEL = '鲸尾网关助手'
    const NAV_ICON_MARK = 'data-mgw-nav-icon'

    function navGlyph() {
      return {
        viewBox: '0 0 24 24',
        stroke: 'currentColor',
        markup: '<rect x="6" y="2" width="12" height="20" rx="2.5"></rect><path d="M10 18h4"></path>',
      }
    }

    function pinNavGlyph(labels, mark, glyph) {
      if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return
      const apply = () => {
        // Cheap guard: the nav only exists while the settings panel is open.
        if (document.querySelector('[role="dialog"]') === null) return
        const cells = document.querySelectorAll('[role="dialog"] nav button')
        for (const cell of cells) {
          // An <svg> contributes no text, so this is exactly the nav label.
          if (labels.indexOf(cell.textContent.trim()) < 0) continue
          const svg = cell.querySelector('svg')
          if (svg === null || svg.getAttribute(mark) === '1') continue
          let spec
          try {
            spec = glyph()
          } catch (error) {
            console.warn('[dsh-plugin-weapp-gateway] nav glyph failed; keeping the shell icon', error)
            continue
          }
          svg.setAttribute('viewBox', spec.viewBox)
          svg.setAttribute('fill', 'none')
          if (spec.stroke) {
            svg.setAttribute('stroke', spec.stroke)
            svg.setAttribute('stroke-width', spec.strokeWidth || '1.8')
            svg.setAttribute('stroke-linecap', 'round')
            svg.setAttribute('stroke-linejoin', 'round')
          }
          svg.innerHTML = spec.markup
          svg.setAttribute('aria-hidden', 'true')
          svg.setAttribute(mark, '1')
        }
      }
      apply()
      // The shell re-renders the nav on ledger/locale changes; without this the
      // gear would come back on the next re-render.
      new MutationObserver(apply).observe(document.body, { childList: true, subtree: true })
    }

    // Fork: management RPC must resolve against the document base, not the
    // origin root. Behind the fnOS gateway the whole WebUI is served under
    // /app/deepseek-harness/fngateway/, where an absolute /mgw/... request
    // hits the gateway own router and 404s. DSH serves its own assets
    // document-relative for exactly this reason.
    function apiPath(path) {
      let base = '/'
      try { base = new URL('.', document.baseURI).pathname } catch { base = '/' }
      if (!base.endsWith('/')) base += '/'
      return base + String(path).replace(/^\/+/, '')
    }

    async function request(path, options = {}) {
      // 与 DSH 连接模块保持一致，保留反向代理和 <base> 声明的部署前缀。
      const target = path.startsWith('/mgw/') ? new URL(path.slice(1), document.baseURI).href : path
      const { timeoutMs = 0, ...fetchOptions } = options
      let timer, controller, relayAbort, timedOut = false
      if (timeoutMs > 0) {
        controller = new AbortController()
        relayAbort = () => controller.abort()
        if (options.signal?.aborted) controller.abort()
        else options.signal?.addEventListener('abort', relayAbort, { once: true })
        fetchOptions.signal = controller.signal
        timer = window.setTimeout(() => { timedOut = true; controller.abort() }, timeoutMs)
      }
      try {
        const response = await fetch(target, { credentials: 'same-origin', ...fetchOptions })
        const body = await response.json().catch(() => ({}))
        // json() may reject on abort too; never turn an aborted body into an empty success.
        if (fetchOptions.signal?.aborted) throw new Error('aborted')
        if (!response.ok) throw new Error(body.message || body.error || `HTTP ${response.status}`)
        return body
      } catch (cause) {
        if (timedOut) throw Object.assign(new Error(tr('请求超时，请重试。')), { code: 'request_timeout' })
        throw cause
      } finally {
        if (timer !== undefined) window.clearTimeout(timer)
        if (relayAbort) options.signal?.removeEventListener('abort', relayAbort)
      }
    }

    function inferredUrl(wsPath) {
      const scheme = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
      return `${scheme}//${window.location.host}${wsPath || '/ws/mobile'}`
    }

    function lanPairingUrl(status) {
      return localPairingUrl(status)
    }

    function tailscalePairingUrl(status, currentUrl = '') {
      return [currentUrl, status?.tailscaleUrl, ...(status?.tailscale?.urls || []), ...(status?.endpoints || []), ...(status?.lan?.urls || [])]
        .find(value => typeof value === 'string' && /^ws:\/\//i.test(value) && pairingConnectionPlan('custom', status, value).kind === 'tailscale') || ''
    }

    function tailscaleInputUrl(value, status) {
      const raw = value.trim()
      if (/^100\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(raw) || /^\[?fd7a:115c:a1e0:[0-9a-f:]+\]?$/i.test(raw)) {
        const host = raw.includes(':') ? `[${raw.replace(/^\[|\]$/g, '')}]` : raw
        return `ws://${host}:${status?.lan?.port || 3081}${status?.wsPath || '/ws/mobile'}`
      }
      return raw
    }

    const DEFAULT_PAIRING_ROUTE = 'lan'

    function publicPairingUrl(status, candidates) {
      return candidates.find(value => {
        if (typeof value !== 'string' || !value.trim()) return false
        const plan = pairingConnectionPlan('custom', status, value)
        return plan.valid && plan.rtcEligible
      }) || ''
    }

    // P2P 是否被用户/旧逻辑关掉：与「组件加载失败」是两件事，面板文案不能混为一谈。
    function webrtcSwitchedOff(status) {
      const rtc = status && status.webrtc
      return !!rtc && (!rtc.enabled || rtc.mode === 'ws-only')
    }
    function webrtcRuntimeReady(status) {
      return !!(status && status.webrtc && status.webrtc.runtime === 'available')
    }

    function pairingUrlFor(route, status) {
      const lanUrl = lanPairingUrl(status)
      const tunnelUrl = status.cloudflare?.enabled ? status.cloudflare.publicUrl || '' : ''
      const readyTunnelUrl = status.cloudflare?.enabled && status.cloudflare.publicReady === true ? tunnelUrl : ''
      if (route === 'relay') return status.relay?.relay || ''
      if (route === 'tailscale') return status.tailscale?.serveUrl || status.tailscaleUrl || tailscalePairingUrl(status) || status.tailscale?.urls?.[0] || ''
      if (route === 'easytier') return status.easytier?.wsUrl || status.easytierUrl || status.easytier?.urls?.[0] || ''
      if (route === 'lan') return lanUrl
      if (route === 'auto-lan' && lanUrl) return lanUrl
      if (route === 'p2p') return publicPairingUrl(status, [status.p2pUrl, tunnelUrl, status.publicUrl])
      if (route === 'cloudflare') return readyTunnelUrl || tunnelUrl
      const statusUrl = status.cloudflare?.enabled && status.cloudflare.publicReady !== true &&
        status.publicUrl === status.cloudflare.publicUrl ? '' : status.publicUrl
      return tunnelUrl || statusUrl || lanUrl || inferredUrl(status.wsPath)
    }

    // 从手动输入里取主机：支持 `100.x.x.x`、`ws://100.x.x.x:3081/ws/mobile`、
    // 以及带方括号的 IPv6。用于 Tailscale 路线的手动填写校验与补全。
    function tailscaleHostOf(value) {
      let raw = String(value || '').trim()
      if (!raw) return ''
      raw = raw.replace(/^(?:wss?|https?):\/\//i, '')
      raw = raw.split(/[/?#]/)[0]
      raw = raw.replace(/^\[|\]$/g, '')
      return raw.replace(/:\d+$/, '')
    }

    function isTailscaleInput(value) {
      const host = tailscaleHostOf(value)
      if (!host) return false
      if (/\.ts\.net$/i.test(host)) return true
      const octets = host.split('.').map(Number)
      if (octets.length === 4 && octets.every((part) => Number.isInteger(part) && part >= 0 && part <= 255)) {
        return octets[0] === 100 && octets[1] >= 64 && octets[1] <= 127
      }
      return /^fd7a:115c:a1e0:/i.test(host)
    }

    // 与上游一致的连接方案摘要：按所选入口给出「配对入口 + 提示」。
    function appConnectionPlan(route, status, rawUrl) {
      const lanUrl = lanPairingUrl(status)
      if (route === 'auto') {
        return {
          valid: !!lanUrl,
          entry: '自动选择（公网优先，局域网兜底）',
          note: lanUrl ? '手机会按实际连通情况在公网与局域网之间自动切换。' : '局域网入口不可用；自动选择需要一个手机可访问的局域网或公网入口。',
        }
      }
      if (route === 'lan') {
        return {
          valid: !!lanUrl,
          entry: '局域网直连',
          note: lanUrl ? '同一局域网可直接访问；离开该网络就无法直连。' : '局域网入口不可用，请先开启基本设置中的局域网入口。',
        }
      }
      if (route === 'cloudflare') {
        const ready = !!(status?.cloudflare?.enabled && status.cloudflare.publicReady === true && status.cloudflare.publicUrl)
        return {
          valid: ready,
          entry: 'Cloudflare Tunnel',
          note: ready ? '公网入口已验证可达；手机在任何网络都可尝试。' : '公网入口尚未验证通过，请先完成下方配置和检测。',
        }
      }
      if (route === 'tailscale') {
        const serveUrl = status?.tailscale?.serveUrl || ''
        const valid = !!((serveUrl && String(rawUrl || '').trim() === serveUrl) || (status?.lan?.listening && isTailscaleInput(rawUrl)))
        return {
          valid,
          entry: 'Tailscale 内嵌隧道',
          note: valid
            ? '手机经 App 内嵌隧道连接网关节点（不占用系统 VPN，局域网不可用时仍可用）。'
            : '可一键使用网关内置隧道地址；也可填写主机 Tailscale 100.x 地址。',
        }
      }
      // custom：按地址特征给提示（与上游 pairingConnectionPlan 同一判定思路）。
      const raw = String(rawUrl || '').trim()
      let endpoint
      try { endpoint = new URL(raw) } catch {
        return { valid: false, entry: '等待填写有效的配对地址', note: '请输入手机能够访问的 ws:// 或 wss:// 地址。' }
      }
      const scheme = endpoint.protocol === 'http:' ? 'ws:' : endpoint.protocol === 'https:' ? 'wss:' : endpoint.protocol
      const host = endpoint.hostname.replace(/^\[|\]$/g, '').toLowerCase()
      const parts = host.split('.').map(Number)
      const ipv4 = parts.length === 4 && parts.every((n) => Number.isInteger(n) && n >= 0 && n <= 255)
      const loopback = host === 'localhost' || host === '::1' || (ipv4 && parts[0] === 127)
      const privateHost = loopback || host.endsWith('.local') ||
        (ipv4 && (parts[0] === 10 || (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) ||
          (parts[0] === 192 && parts[1] === 168) || (parts[0] === 169 && parts[1] === 254))) ||
        (host.includes(':') && /^(fc|fd|fe80:)/.test(host))
      if (!['ws:', 'wss:'].includes(scheme) || endpoint.username || endpoint.password || endpoint.search || endpoint.hash ||
          raw.length > 2048 || ['0.0.0.0', '::'].includes(host) || (scheme === 'ws:' && !privateHost)) {
        return { valid: false, entry: '配对地址需要修改', note: '公网地址必须使用 wss://；地址不能包含账号、查询参数或片段。' }
      }
      const entry = loopback ? '本机回环地址' : privateHost ? '局域网或子网路由' : '加密 WebSocket 入口'
      let note = '配对地址已填写，手机是否可达仍需实际连接确认。'
      if (loopback) note = '回环地址仅适用于本机模拟器；真机请填写电脑的局域网、Tailscale 或公网地址。'
      else if (privateHost) note = '同一局域网可直接访问；异地访问此地址需要手机已有可用的子网路由。'
      return { valid: true, entry, note }
    }

    // 手动输入的裸 IP 补成 ws://<ip>:<lanPort><wsPath>；已是 URL 的原样返回。
    function tailscaleEndpointOf(value, status) {
      const raw = String(value || '').trim()
      if (!raw) return ''
      if (/^(?:wss?|https?):\/\//i.test(raw)) return raw
      const port = status?.lan?.port || 3081
      const wsPath = status?.wsPath || '/ws/mobile'
      const host = raw.includes(':') ? `[${raw.replace(/^\[|\]$/g, '')}]` : raw
      return `ws://${host}:${port}${wsPath}`
    }

    // Tailscale 内嵌隧道：地址自动填入，无需用户手填。
    function tailscaleServeUrl(status) {
      return status?.tailscale?.serveUrl || ''
    }

    function connectionAdvice(status, publicSetup) {
      if (!status) return { detected: tr('正在读取网关环境…'), local: '', remote: '' }
      const system = status.platform === 'darwin' ? tr('macOS 电脑') : status.platform === 'win32' ? tr('Windows 电脑') : status.platform === 'linux' ? tr('Linux 服务器') : tr('当前设备')
      const lanReady = !!lanPairingUrl(status)
      const tunnel = status.cloudflare
      const tunnelReady = !!(tunnel?.enabled && tunnel.publicReady === true && tunnel.publicUrl)
      const statusUrlIsUnreadyTunnel = !!(tunnel?.enabled && tunnel.publicReady !== true &&
        status.publicUrl === tunnel.publicUrl)
      const serverReady = status.platform === 'linux' && !!(
        (publicSetup?.configured && publicSetup.publicUrl) || /^wss:\/\//.test(status.publicUrl || ''))
      const detected = tr`当前检测：${system}；局域网入口${lanReady ? tr('已就绪') : tr('未就绪')}；${serverReady ? tr('公网服务器入口已配置') : tunnelReady ? tr`${tunnel.mode === 'quick' ? 'Quick' : tr('命名')} Tunnel 已连接` : tunnel?.enabled ? (tunnel.state === 'online' ? tr('隧道已连接，公网入口未验证或检测失败') : tr('Cloudflare Tunnel 连接中')) : tr('外网入口未连接')}。`
      const local = lanReady
        ? tr('手机与 DSH 处于可互访的同一局域网时，建议选“局域网直连”。')
        : tr('如果手机和 DSH 在同一局域网，先确认局域网入口已开启并监听成功。')
      let remote
      if (serverReady) remote = tr('手机在外网时，建议使用已配置的公网服务器地址（“自动选择”）。')
      else if (tunnelReady && tunnel.mode === 'named') remote = tr('手机在外网时，建议选“Cloudflare 外网”；当前命名 Tunnel 有固定域名。')
      else if (tunnelReady) remote = tr('手机在外网临时使用时，建议选“Cloudflare 外网”；Quick 地址变化后需要重新确认。')
      else if (tunnel?.supported) remote = tr('手机在外网时，无自有域名可开启 Quick Tunnel；有域名且需要固定地址可配置命名 Tunnel。')
      else if (status.platform === 'linux') remote = tr('手机在外网时，若使用受支持的 Ubuntu/Debian 服务器且有固定公网 IPv4，可先配置“公网接入”，再选“自动选择”。')
      else remote = tr('手机在外网时，需要一个可访问的 wss:// 地址；可在“手动输入地址”中填写。')
      return { detected, local, remote }
    }

    function pairingConnectionPlan(route, status, rawUrl) {
      const raw = rawUrl.trim()
      let endpoint
      try { endpoint = new URL(raw) } catch { return { valid: false, entry: tr('等待填写有效的配对地址'), transport: 'WebSocket', note: tr('请输入手机能够访问的 ws:// 或 wss:// 地址。') } }
      const scheme = ({ 'http:': 'ws:', 'https:': 'wss:' })[endpoint.protocol] || endpoint.protocol
      const host = endpoint.hostname.replace(/^\[|\]$/g, '').toLowerCase()
      const parts = host.split('.').map(Number)
      const ipv4 = parts.length === 4 && parts.every(n => Number.isInteger(n) && n >= 0 && n <= 255)
      const tailscaleIp = (ipv4 && parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) || host.startsWith('fd7a:115c:a1e0:')
      const tailscale = tailscaleIp || host.endsWith('.ts.net')
      const loopback = host === 'localhost' || host === '::1' || (ipv4 && parts[0] === 127)
      const privateHost = tailscaleIp || loopback || host.endsWith('.local') ||
        (ipv4 && (parts[0] === 10 || (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) ||
          (parts[0] === 192 && parts[1] === 168) || (parts[0] === 169 && parts[1] === 254))) ||
        (host.includes(':') && /^(fc|fd|fe80:)/.test(host))
      if (!['ws:', 'wss:'].includes(scheme) || endpoint.username || endpoint.password || endpoint.search || endpoint.hash ||
          raw.length > 2048 || ['0.0.0.0', '::'].includes(host) || (scheme === 'ws:' && !privateHost)) {
        return { valid: false, entry: tr('配对地址需要修改'), transport: 'WebSocket', note: tr('公网地址必须使用 wss://；地址不能包含账号、查询参数或片段。') }
      }
      const embeddedServe = scheme === 'wss:' && host.endsWith('.ts.net') && typeof status?.tailscale?.serveUrl === 'string' && status.tailscale.serveUrl !== '' && raw === status.tailscale.serveUrl
      if (route === 'tailscale' && !embeddedServe && (!tailscaleIp || scheme !== 'ws:')) return {
        valid: false, entry: tr('等待填写主机的 Tailscale 地址'), transport: 'WebSocket',
        note: tr('请填写运行网关这台主机的 Tailscale IP，不是手机 IP；例如 100.x.x.x，或完整的 ws://100.x.x.x:3081/ws/mobile。也可启动内嵌节点后使用 wss://<节点>.ts.net 公网地址。'),
      }
      if (route === 'easytier') {
        // EasyTier 线路只认虚拟网段内的 ws:// 地址：节点已知自己地址时要求同 /24。
        const known = String(status?.easytier?.ipv4 || '').split('/')[0]
        const knownParts = /^(?:\d{1,3}\.){3}\d{1,3}$/.test(known) ? known.split('.').map(Number) : null
        const sameSubnet = scheme === 'ws:' && ipv4 && (knownParts
          ? parts[0] === knownParts[0] && parts[1] === knownParts[1] && parts[2] === knownParts[2]
          : (parts[0] === 10 || (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) || (parts[0] === 192 && parts[1] === 168)))
        if (!sameSubnet) return {
          valid: false, entry: tr('等待填写 EasyTier 地址'), transport: 'WebSocket',
          note: tr('EasyTier 线路只接受 ws:// + EasyTier 虚拟网内的地址；启动节点后会自动填入。'),
        }
        return {
          valid: true, kind: 'lan', rtcEligible: false, entry: tr('EasyTier 私有网络'), transport: 'WebSocket',
          note: tr('手机需要加入同一个 EasyTier 网络（由 App 内嵌节点或系统客户端）才能访问这个地址。'),
        }
      }
      const cloudflare = !!status?.cloudflare?.enabled && raw === status.cloudflare.publicUrl
      const kind = tailscale ? 'tailscale' : loopback ? 'loopback' : cloudflare ? 'cloudflare' : privateHost ? 'lan' : 'public'
      const entry = embeddedServe ? tr('Tailscale 内嵌隧道（公网 wss）') : tailscale ? tr('Tailscale 私有网络') : loopback ? tr('本机回环地址') : cloudflare ? 'Cloudflare Tunnel' : privateHost ? tr('局域网或子网路由') : tr('加密 WebSocket 入口')
      const rtc = status?.webrtc
      let transport = 'WebSocket'
      if (!privateHost && rtc?.enabled && rtc.mode !== 'ws-only') {
        transport = rtc.runtime === 'available' ? tr('优先 P2P，失败回退 WebSocket') : tr('WebSocket；P2P 组件尚未就绪')
      }
      let note = tr('配对地址已填写，手机是否可达仍需实际连接确认。')
      if (embeddedServe) note = tr('手机通过内嵌节点的官方公网入口 wss://<节点>.ts.net 连接，无需在手机上登录 Tailscale。')
      else if (tailscale) note = scheme === 'wss:' ? tr('iOS 内嵌 Tailscale 当前仅承载 ws://；使用此 wss:// 入口需要系统网络能够访问。') : tr('先在 App 中启用并登录 Tailscale，主机加入同一 tailnet，并允许访问网关端口。')
      else if (loopback) note = tr('回环地址仅适用于本机模拟器；真机请填写电脑的局域网、Tailscale 或公网地址。')
      else if (privateHost) note = tr('同一局域网可直接访问；异地访问此地址需要手机已有可用的子网路由。')
      else if (cloudflare && status.cloudflare.publicReady !== true) note = tr('Cloudflare 公网入口尚未验证通过，请先完成下方配置和检测。')
      if (route === 'p2p' && privateHost) note += ' ' + tr('此内网入口使用 WebSocket；尝试 P2P 需要手机可达的公网入口。')
      return { valid: true, kind, rtcEligible: !privateHost, entry, transport, note }
    }

    function localPairingUrl(status) {
      return (status?.lan?.listening ? status.lan.urls || [] : []).find(url => {
        const plan = pairingConnectionPlan('lan', status, url)
        return plan.valid && plan.kind === 'lan' && !/^wss?:\/\/(169\.254\.|\[fe80:)/i.test(url)
      }) || ''
    }

    // Recommendations never change gateway settings until the user accepts one.
    function recommendConnection(answers, status, currentUrl = '') {
      if (!status || !['lan', 'remote', 'unknown'].includes(answers.network) ||
          !['pc', 'server', 'unknown'].includes(answers.host) || !['yes', 'partial', 'no'].includes(answers.tailscale)) return null
      const candidates = [currentUrl, status.tailscaleUrl, ...(status.tailscale?.urls || []), ...(status.endpoints || []), ...(status.lan?.listening ? status.lan.urls || [] : []), status.publicUrl, status.p2pUrl]
        .filter(url => typeof url === 'string' && url.trim()).map(url => url.trim())
      const matching = predicate => candidates.find(url => {
        const plan = pairingConnectionPlan('custom', status, url)
        return plan.valid && predicate(new URL(url), plan)
      }) || ''
      if (answers.network === 'lan') {
        const address = localPairingUrl(status)
        return { route: address ? 'lan' : 'custom', scene: 'lan', address, title: tr('局域网直连'),
          reason: tr('手机与主机在同一可互访的 Wi-Fi，直接使用内网 WebSocket 即可。'),
          next: address ? tr('允许手机访问网关端口，生成二维码并用 App 扫描。访客 Wi-Fi 或设备隔离可能阻止互访。') : tr('尚未找到可用的内网入口。请先在基本设置中开启局域网服务，并确认主机连接 Wi-Fi；不要填写 127.0.0.1。') }
      }
      if (answers.tailscale !== 'no') {
        const address = matching((url, plan) => url.protocol === 'ws:' && plan.kind === 'tailscale')
        return { route: 'tailscale', scene: 'tailscale', address, title: tr('通过 Tailscale 访问'),
          reason: answers.tailscale === 'yes' ? tr('两端已有 Tailscale，异地访问可使用主机的私有地址，无需开放公网入口。') : tr('已有一端使用 Tailscale，先完成另一端登录即可复用私有网络。'),
          next: tr('确认 App 与主机已登录同一 tailnet，允许访问网关端口；填写主机的 ws://100.x.x.x:端口/ws/mobile，再生成二维码。100.x 地址仅指 100.64–100.127 范围。') }
      }
      const address = matching((url, plan) => url.protocol === 'wss:' && plan.kind === 'public' && url.href !== status.cloudflare?.publicUrl)
      if (address) return { route: 'custom', scene: 'public', address, title: tr('使用已有公网入口'),
        reason: tr('当前网关已有加密公网地址，先复用现有入口，减少额外配置。'),
        next: tr('确认该地址属于这台主机、TLS 证书有效，并从手机网络实际连接验证；填写地址不代表已经验证可达。') }
      if (status.cloudflare?.supported) {
        return { route: 'cloudflare', scene: 'cloudflare', title: 'Cloudflare Tunnel',
          reason: tr('通过 Tunnel 提供外网入口，适合没有现成公网地址的电脑，无需设置路由器端口映射。'),
          next: status.cloudflare.enabled && status.cloudflare.publicReady
            ? tr('已有 Tunnel 入口，确认手机可达后生成二维码。Quick Tunnel 的临时地址变化后需要重新配对。')
            : tr('应用推荐后，在下方完成 Cloudflare 配置与检测。临时使用可选 Quick Tunnel；需要固定地址可配置命名 Tunnel。') }
      }
      if (answers.host === 'server') return { route: 'custom', scene: 'public', address: '', title: tr('配置服务器公网入口'),
        reason: tr('服务器可使用固定域名或公网地址提供加密 WebSocket 入口。仅有公网 IP 还不够。'),
        next: tr('先配置 TLS、反向代理和防火墙，取得手机可访问的 wss:// 地址后再配对；也可改用 Tailscale，避免配置公网入口。') }
      return { route: 'tailscale', scene: 'tailscale', address: '', title: tr('安装并配置 Tailscale'),
        reason: tr('尚无可复用的公网入口，当前平台也未提供面板内 Tunnel 配置，可先建立私有网络。'),
        next: tr('在主机安装 Tailscale，并在 App 中启用、登录同一 tailnet；完成后填写主机的 100.64–100.127 私有地址。') }
    }

    function ConnectionChoiceGuide({ status, currentUrl, disabled, onChoose, onManual }) {
      const [open, setOpen] = React.useState(false)
      const [step, setStep] = React.useState(0)
      const [answers, setAnswers] = React.useState({})
      const [applying, setApplying] = React.useState(false)
      const [appliedKey, setAppliedKey] = React.useState('')
      const [saveError, setSaveError] = React.useState(false)
      const saving = React.useRef(false)
      const launchRef = React.useRef(null)
      const dialogRef = React.useRef(null)
      const restoreFocusRef = React.useRef(true)
      const questions = [
        { key: 'network', title: tr('手机现在通过什么网络访问主机？'), options: [
          ['lan', tr('同一 Wi-Fi / 局域网'), tr('手机与主机在同一网络，设备之间可以互访。')],
          ['remote', tr('外网访问'), tr('手机使用流量、其他 Wi-Fi，或与主机不在同一地点。')],
          ['unknown', tr('不确定，或经常切换网络'), tr('按需要异地访问来推荐，避免离开 Wi-Fi 后无法连接。')],
        ] },
        { key: 'host', title: tr('DSH 运行在哪种设备上？'), options: [
          ['pc', tr('个人电脑'), tr('Windows、Mac 或 Linux 桌面电脑。')],
          ['server', tr('服务器 / NAS'), tr('家里的 NAS、远程服务器或云服务器；不一定已有公网入口。')],
          ['unknown', tr('不确定设备类型'), tr('继续根据现有网络和可用入口推荐。')],
        ] },
        { key: 'tailscale', title: tr('手机和主机是否已使用 Tailscale？'), options: [
          ['yes', tr('两端已登录同一 tailnet'), tr('App 中的 Tailscale 和主机都已登录同一私有网络。')],
          ['partial', tr('只有一端，或尚未完成登录'), tr('需要先完成安装、登录并确认同属一个 tailnet。')],
          ['no', tr('未使用 / 不确定'), tr('优先查看现有公网入口或其他可配置方案。')],
        ] },
      ]
      React.useEffect(() => {
        if (!open) return
        const previousFocus = document.activeElement || launchRef.current
        return () => { if (restoreFocusRef.current) previousFocus?.focus?.() }
      }, [open])
      React.useEffect(() => {
        if (open) document.getElementById('mgw-wizard-question')?.focus()
      }, [open, step])
      const closeGuide = () => { if (!saving.current) setOpen(false) }
      const recommendation = recommendConnection(answers, status, currentUrl)
      const key = recommendation ? JSON.stringify([recommendation.route, recommendation.scene, recommendation.address]) : ''
      const applied = !!key && appliedKey === key
      const locked = disabled || applying
      const chooseAnswer = (question, value) => {
        setAnswers(previous => ({ ...previous, [question]: value }))
        setAppliedKey('')
        setSaveError(false)
        setStep(previous => previous + 1)
      }
      const apply = async () => {
        if (!recommendation || saving.current || disabled) return
        saving.current = true
        setApplying(true)
        setSaveError(false)
        try {
          if (await onChoose(recommendation.route, recommendation.scene, recommendation.address)) setAppliedKey(key)
          else setSaveError(true)
        } catch { setSaveError(true) }
        finally { saving.current = false; setApplying(false) }
      }
      return React.createElement('section', { className: 'mgw-route-guide', 'aria-label': tr('帮我选择合适的连接方式') },
        React.createElement('button', { ref: launchRef, type: 'button', className: 'mgw-guide-launch', 'aria-haspopup': 'dialog', 'aria-expanded': open, 'aria-controls': 'mgw-connection-wizard',
          onClick: () => { restoreFocusRef.current = true; setOpen(true) }, disabled: applying },
          React.createElement('strong', null, tr('帮我选择合适的连接方式')),
          React.createElement('span', { style: { ...styles.muted, color: '#476784' } }, tr('回答 3 个问题，查看适合当前主机的建议。'))),
        open ? React.createElement('div', { className: 'mgw-wizard-backdrop', style: { ...styles.backdrop, zIndex: 1250 },
          onMouseDown: event => { event.stopPropagation(); if (event.target === event.currentTarget) closeGuide() } },
          React.createElement('div', { ref: dialogRef, id: 'mgw-connection-wizard', className: 'mgw-wizard-dialog', role: 'dialog', 'aria-modal': true,
            'aria-labelledby': 'mgw-wizard-title', tabIndex: -1,
            style: { ...styles.panel, width: 'min(600px, 100%)', height: 'auto', maxHeight: 'min(760px, calc(100dvh - 48px))' },
            onMouseDown: event => event.stopPropagation(),
            onKeyDown: event => {
              event.stopPropagation()
              if (event.key === 'Escape') { event.preventDefault(); closeGuide() }
              else if (event.key === 'Tab') {
                const items = [...event.currentTarget.querySelectorAll('button:not(:disabled), [href], input:not(:disabled), [tabindex="0"]')]
                const first = items[0], last = items[items.length - 1]
                if (!first) { event.preventDefault(); dialogRef.current?.focus() }
                else if (event.shiftKey && (document.activeElement === first || !items.includes(document.activeElement))) { event.preventDefault(); last.focus() }
                else if (!event.shiftKey && (document.activeElement === last || !items.includes(document.activeElement))) { event.preventDefault(); first.focus() }
              }
            } },
          React.createElement('div', { style: styles.header },
            React.createElement('h2', { id: 'mgw-wizard-title', style: { ...styles.title, fontSize: 20 } }, tr('帮我选择合适的连接方式')),
            React.createElement('button', { type: 'button', style: { ...styles.button, ...styles.headerButton }, 'aria-label': tr('关闭连接方式向导'), disabled: applying, onClick: closeGuide }, '✕')),
          React.createElement('div', { className: 'mgw-wizard-body' },
          React.createElement('p', { style: styles.muted }, tr('回答问题不会修改配置；确认推荐后才会保存。')),
          step < questions.length ? React.createElement('div', { key: questions[step].key },
            React.createElement('p', { style: styles.muted }, `${step + 1} / ${questions.length}`),
            React.createElement('h3', { className: 'mgw-section-title', id: 'mgw-wizard-question', tabIndex: -1 }, questions[step].title),
            React.createElement('div', { className: 'mgw-route-scenes', role: 'group', 'aria-labelledby': 'mgw-wizard-question' },
              questions[step].options.map(([value, title, description]) => React.createElement('button', {
                key: value, type: 'button', className: 'mgw-route-scene', 'data-answer': `${questions[step].key}:${value}`,
                'aria-pressed': answers[questions[step].key] === value, disabled: locked,
                onClick: () => chooseAnswer(questions[step].key, value),
              }, React.createElement('strong', null, title), React.createElement('span', { style: styles.muted }, description)))))
            : recommendation ? React.createElement('div', { className: 'mgw-wizard-result', 'aria-live': 'polite' },
              React.createElement('p', { style: styles.muted }, tr('根据你的选择推荐')),
              React.createElement('div', { style: styles.muted }, questions.map(question => question.options.find(option => option[0] === answers[question.key])?.[1]).join(' · ')),
              React.createElement('h3', { className: 'mgw-section-title', id: 'mgw-wizard-question', tabIndex: -1, style: { marginTop: 12 } }, recommendation.title),
              React.createElement('p', null, recommendation.reason),
              React.createElement('p', { style: styles.muted }, recommendation.next),
              React.createElement('button', { type: 'button', style: { ...styles.button, ...styles.primary, borderRadius: 10, padding: '10px 16px' }, 'data-wizard-apply': true, disabled: locked || applied, onClick: apply },
                applying ? tr('正在保存…') : applied ? tr('已应用推荐方案') : tr('使用推荐方案')),
              applied ? React.createElement('p', { style: styles.muted, role: 'status' }, tr('方案已保存。关闭向导后检查地址和配置，再生成二维码；手机端仍需完成连接。')) : null,
              saveError ? React.createElement('p', { style: styles.error, role: 'alert' }, tr('保存失败，当前地址已保留，请重试。')) : null)
            : React.createElement('p', { style: styles.muted, role: 'status' }, tr('正在读取网关状态…')),
          React.createElement('div', { className: 'mgw-wizard-actions' },
            step > 0 ? React.createElement('button', { type: 'button', style: styles.button, disabled: locked, 'data-wizard-back': true, onClick: () => { setStep(previous => previous - 1); setSaveError(false) } }, tr('上一步')) : null,
            React.createElement('button', { type: 'button', style: styles.button, disabled: locked, 'data-wizard-manual': true, onClick: () => { restoreFocusRef.current = false; setAppliedKey(''); setOpen(false); onManual() } }, tr('使用手动设置'))),
          React.createElement('p', { style: styles.muted }, tr('此处保存当前网关的连接方案。手机的 Tailscale 开关和多主机切换策略由 App 管理。'))))) : null)
    }

    function ConnectionPlanSummary({ plan }) {
      return React.createElement('div', { className: 'mgw-connection-summary', 'aria-label': tr('当前连接方案') },
        React.createElement('dl', null,
          React.createElement('dt', null, tr('配对入口')), React.createElement('dd', null, plan.entry),
          React.createElement('dt', null, tr('传输偏好')), React.createElement('dd', null, plan.transport)),
        React.createElement('p', { style: { ...styles.muted, ...(plan.valid ? {} : { color: colors.danger }) }, role: 'status' }, plan.note))
    }

    // 可信设备徽标：按手机当前连接入口标注 局域网 / 公网 / Cloudflare 外网。
    const ROUTE_BADGES = {
      lan: { label: tr('局域网'), color: colors.success, title: tr('手机当前通过局域网直连（同一 Wi-Fi 或 VPN）') },
      public: { label: tr('公网'), color: 'var(--dsw-alias-link, #4176e6)', title: tr('手机当前通过公网入口连接（公网服务器或鲸尾中继）') },
      cloudflare: { label: tr('Cloudflare 外网'), color: 'var(--dsw-alias-state-warning-primary, #d98324)', title: tr('手机当前通过 Cloudflare Tunnel 外网连接') },
    }
    const PLATFORM_LABELS = { ios: 'iPhone', android: 'Android 手机', harmonyos: '鸿蒙设备' }
    // 老设备库里名字可能是「未命名设备」；连接器上报了 platform 时先显示平台名，
    // 重命名/App 上报真实名称后自然覆盖。
    function deviceDisplayName(device) {
      const name = device.displayName || device.name
      if (name && name !== '未命名设备') return name
      if (typeof device.model === 'string' && device.model.trim()) return device.model.trim()
      const platformLabel = PLATFORM_LABELS[device.platform]
      if (platformLabel) return tr(platformLabel)
      return name || tr('未命名设备')
    }

    function routeBadges(device) {
      if (!device || !device.online || !Array.isArray(device.routes)) return []
      return device.routes.map((route) => ROUTE_BADGES[route]).filter(Boolean)
    }

    function DeviceRow({ device, onRevoke, revoking, selected, onSelect, selectionDisabled, onSetClientKind, onRename, isLast }) {
      const triggerRevoke = (event) => {
        event.preventDefault()
        event.stopPropagation()
        if (!selectionDisabled) onRevoke(device)
      }
      const compactButton = ({ style, ...rest }, children) => React.createElement('button', {
        type: 'button', disabled: selectionDisabled,
        style: { ...styles.button, flexShrink: 0, whiteSpace: 'nowrap', ...(style || {}) },
        ...rest,
      }, children)
      // 最后一行不再画自己的底边：外层 section 已经有一条底边，两条会挨在一起。
      return React.createElement('div', { style: isLast ? { ...styles.row, borderBottom: 0 } : styles.row, 'data-device-id': device.id },
        React.createElement('label', { style: { display: 'flex', alignItems: 'center', gap: 12, minWidth: 0, flex: 1, cursor: selectionDisabled ? 'default' : 'pointer' } },
          React.createElement('input', { type: 'checkbox', checked: selected, disabled: selectionDisabled,
            'aria-label': tr`选择 ${deviceDisplayName(device)}`, onChange: event => onSelect(device.id, event.target.checked),
            style: { width: 18, height: 18, flexShrink: 0, accentColor: colors.accent } }),
        React.createElement('div', { style: { minWidth: 0, overflow: 'hidden' } },
          React.createElement('div', { style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } },
            deviceDisplayName(device),
            React.createElement('span', { style: styles.badge },
              React.createElement('span', { style: { ...styles.dot, background: device.online ? colors.success : colors.muted } }),
              device.online ? tr('在线') : tr('离线')),
            routeBadges(device).map((badge) => React.createElement('span', { key: badge.label, style: styles.badge, title: badge.title },
              React.createElement('span', { style: { ...styles.dot, background: badge.color } }),
              badge.label)),
            device.clientKind === 'mini' ? React.createElement('span', { style: styles.badge, title: tr('小程序设备：启用额度/上下文等扩展能力') },
              React.createElement('span', { style: { ...styles.dot, background: 'var(--dsw-alias-link, #4176e6)' } }), tr('小程序')) : null),
          React.createElement('div', { style: { ...styles.muted, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginTop: 3 } },
            device.lastSeenAt ? tr`最近连接：${new Date(device.lastSeenAt).toLocaleString(uiLanguage.locale)}` : tr('尚未连接')))),
        // 操作按钮统一放在同一个 flex 容器里，三颗按钮保持一行；
        // 之前它们是 grid 的独立子项，会被挤到第二行。
        React.createElement('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 6, flexShrink: 0, flexWrap: 'nowrap' } },
          onRename ? compactButton({
            title: tr('重命名这台设备'),
            'aria-label': tr('重命名这台设备'),
            onClick: (event) => { event.preventDefault(); event.stopPropagation(); onRename(device) },
          }, tr('重命名')) : null,
          onSetClientKind ? compactButton({
            title: device.clientKind === 'mini'
              ? tr('当前为小程序设备：启用额度/上下文等扩展能力；点击改为 DSH App')
              : tr('当前为 DSH App：不启用扩展能力；点击改为小程序'),
            'aria-label': device.clientKind === 'mini' ? tr('设为 App') : tr('设为小程序'),
            onClick: (event) => { event.preventDefault(); event.stopPropagation(); onSetClientKind(device, device.clientKind === 'mini' ? 'app' : 'mini') },
          }, device.clientKind === 'mini' ? tr('设为 App') : tr('设为小程序')) : null,
          compactButton({
            style: { color: colors.danger, background: 'transparent', borderColor: 'rgba(220,76,100,.55)', minWidth: 54, opacity: revoking ? .6 : 1 },
            title: tr`吊销 ${deviceDisplayName(device)}`,
            // Pointer-up is more reliable than click inside the shell overlay on
            // touch devices. The click handler remains for keyboard activation.
            onPointerUp: triggerRevoke,
            onClick: (event) => { if (event.detail === 0) triggerRevoke(event) },
          }, revoking ? tr('吊销中…') : tr('吊销'))))
    }

    function InstallGuide({ release, loading, platform, onPlatform }) {
      const page = (release && release.page) || RELEASES_LATEST
      const version = (release && release.tag) || ''
      const link = (label, href, primary) => React.createElement('a', {
        href: href || RELEASES_LATEST,
        target: '_blank',
        rel: 'noopener noreferrer',
        style: {
          ...styles.button,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          textDecoration: 'none',
          ...(primary ? { background: colors.accent, color: colors.accentText, borderColor: colors.accent } : {}),
        },
      }, label)
      const tab = (id, label) => React.createElement('button', {
        type: 'button',
        'aria-pressed': platform === id,
        onClick: () => onPlatform(id),
        style: {
          ...styles.button,
          ...(platform === id ? { background: colors.accent, color: colors.accentText, borderColor: colors.accent } : {}),
        },
      }, label)
      const steps = (items) => React.createElement('ol', { style: { margin: '0 0 14px', paddingLeft: 20, lineHeight: 1.7 } },
        items.map((item, index) => React.createElement('li', { key: index, style: { marginBottom: 6 } }, item)))
      const image = (src) => React.createElement('img', {
        src,
        alt: '',
        style: { width: '100%', maxWidth: 380, display: 'block', margin: '10px auto 0', borderRadius: 12, border: `1px solid ${colors.border}`, background: '#fff' },
      })
      return React.createElement('section', { style: styles.card },
        React.createElement('h3', { className: 'mgw-section-title' }, tr('在手机上安装应用')),
        React.createElement('p', { style: styles.muted }, tr('手机与这台 DSH 需要在同一局域网，或先连接 VPN。')),
        React.createElement('div', { style: { display: 'flex', gap: 8, margin: '12px 0', flexWrap: 'wrap' } },
          tab('harmony', tr('鸿蒙')), tab('android', 'Android'), tab('ios', 'iOS')),
        platform === 'harmony'
          ? React.createElement(React.Fragment, null,
              steps([
                tr('在 HarmonyOS NEXT 设备上用系统浏览器打开邀请测试链接。'),
                tr('确认设备已安装华为应用市场客户端。'),
                tr('点击“开始测试”进入测试详情页，安装测试版并参与测试。'),
                tr('打开应用，连接 VPN 后，扫描本页“连接与配对”中的二维码。'),
              ]),
              React.createElement('div', { style: { display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 } },
                link(tr('打开邀请测试'), HARMONY_INVITE_URL, true),
                link(tr('打开应用市场'), HARMONY_APPGALLERY_URL, false)),
              React.createElement('p', { style: styles.muted }, tr('需要 HarmonyOS NEXT，并在应用市场中登录华为账号。')),
              React.createElement('p', { style: styles.muted }, tr('若无法打开测试详情页，可能是该版本发布范围未包含当前设备，请联系开发者确认。')),
              image(INSTALL_SHOTS.harmony))
          : platform === 'ios'
          ? React.createElement(React.Fragment, null,
              steps([
                tr('先在 App Store 安装 TestFlight。'),
                tr('加入 Whaleness 公测并安装测试版。'),
                tr('连接 VPN 后，扫描本页“连接与配对”中的二维码。'),
              ]),
              React.createElement('div', { style: { display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 } },
                link(tr('加入公测'), TESTFLIGHT_URL, true),
                link(tr('打开 TestFlight'), TESTFLIGHT_APP_URL, false)),
              React.createElement('p', { style: styles.muted }, tr('需要 iOS 17 或更高版本。')),
              image(INSTALL_SHOTS.ios))
          : React.createElement(React.Fragment, null,
              steps([
                tr('下载 Android 安装包 (APK)。'),
                tr('在浏览器提示时允许“安装未知应用”，然后打开下载的文件完成安装。'),
                tr('打开应用，连接 VPN 后，扫描本页“连接与配对”中的二维码。'),
              ]),
              React.createElement('div', { style: { display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 } },
                link(release && release.apk ? tr('下载 APK') : tr('打开最新 Release'), release && release.apk ? release.apk : page, true),
                link(tr('查看 Release'), page, false)),
              React.createElement('p', { style: styles.muted }, tr('需要 Android 7 或更高版本。')),
              image(INSTALL_SHOTS.android)),
        React.createElement('p', { style: { ...styles.muted, marginTop: 12 } },
          platform === 'harmony'
            ? tr`最新版本：${HARMONY_APP_VERSION}`
            : loading ? tr('正在获取最新版本…') : version ? tr`最新版本：${version}` : tr('最新版本'))
      )
    }

    function ServerNetworkDiagnostics() {
      const [snapshot, setSnapshot] = React.useState(null)
      const [failure, setFailure] = React.useState('')
      const [running, setRunning] = React.useState(!document.hidden)
      React.useEffect(() => {
        let mounted = true, timer, controller, generation = 0
        const stop = () => { generation++; window.clearTimeout(timer); controller?.abort() }
        const sample = async (lease) => {
          if (!mounted || document.hidden || generation !== lease) return
          controller = new AbortController()
          try {
            const data = await request('/mgw/network-test', { method: 'POST', signal: controller.signal })
            if (mounted && generation === lease) { setSnapshot(data); setFailure('') }
          } catch (cause) {
            if (mounted && generation === lease && cause.name !== 'AbortError') setFailure(cause.message)
          } finally {
            if (mounted && generation === lease && !document.hidden) timer = window.setTimeout(() => sample(lease), 2000)
          }
        }
        const visibility = () => {
          stop()
          setRunning(!document.hidden)
          if (!document.hidden) { setSnapshot(null); void sample(generation) }
        }
        document.addEventListener('visibilitychange', visibility)
        if (!document.hidden) void sample(generation)
        return () => { mounted = false; stop(); document.removeEventListener('visibilitychange', visibility) }
      }, [])
      const number = value => Number.isFinite(value) ? `${value.toFixed(1)} ms` : '—'
      const statusLabel = value => tr(({ ok: '正常', timeout: '探测超时', disconnected: '已断开', error: '检测失败', unavailable: '暂无有效样本', cancelled: '已停止' })[value] || '暂无有效样本')
      const chart = channel => {
        const points = channel.samples || []
        const end = snapshot.at
        const maximum = Math.max(1, ...points.map(point => point.rttMs || 0)) * 1.15
        const paths = []; let segment = []
        const flush = () => { if (segment.length) paths.push(segment.join(' ')); segment = [] }
        for (const point of points) {
          if (!Number.isFinite(point.rttMs)) { flush(); continue }
          segment.push(`${Math.max(0, (point.at - end + 60000) / 60000 * 300)},${70 - point.rttMs / maximum * 65}`)
        }
        flush()
        return React.createElement('svg', { viewBox: '0 0 300 78', preserveAspectRatio: 'none', role: 'img', 'aria-label': tr('服务端最近一分钟 RTT'), style: { width: '100%', height: 86, display: 'block' } },
          [5, 38, 70].map(y => React.createElement('line', { key: y, x1: 0, x2: 300, y1: y, y2: y, stroke: colors.border, strokeWidth: .6 })),
          paths.map((points, index) => React.createElement('polyline', { key: index, points, fill: 'none', stroke: 'var(--dsw-alias-link, #4176e6)', strokeWidth: 1.5 })),
          (points.filter(point => Number.isFinite(point.rttMs)).slice(-1)).map(point => React.createElement('circle', { key: point.at,
            cx: Math.max(0, (point.at - end + 60000) / 60000 * 300), cy: 70 - point.rttMs / maximum * 65, r: 2, fill: 'var(--dsw-alias-link, #4176e6)' })))
      }
      return React.createElement('section', { style: styles.card, 'aria-label': tr('服务端网络检测') },
        React.createElement('h3', { className: 'mgw-section-title' }, tr('服务端网络检测')),
        React.createElement('p', { style: styles.muted }, running ? tr('自动检测已连接设备，每两秒刷新；离开此页或进入后台后停止。') : tr('后台已暂停检测')),
        React.createElement('p', { style: styles.muted }, tr('WebSocket 使用协议 Ping/Pong；RTC 使用已选中 ICE 链路的最近 RTT，按运行库采样更新。两者均不是业务处理耗时或单向延迟。')),
        React.createElement('p', { style: styles.muted }, tr('WebSocket 经过 Tunnel 或代理时，协议 RTT 可能只反映代理链路；App 端到端延迟请查看手机网络检测。')),
        failure ? React.createElement('p', { role: 'alert', style: styles.error }, failure) : null,
        !snapshot ? React.createElement('p', { style: styles.muted }, tr('正在检测…')) : snapshot.devices.length === 0
          ? React.createElement('p', { style: styles.muted }, tr('当前没有已连接设备。'))
          : snapshot.devices.map(device => React.createElement('section', { key: device.deviceId, style: { marginTop: 18, paddingTop: 14, borderTop: `1px solid ${colors.border}` } },
            React.createElement('strong', null, device.name || tr('未命名设备')),
            device.channels.map(channel => React.createElement('div', { key: channel.connectionId, style: { marginTop: 12 } },
              React.createElement('div', { style: { display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 } },
                React.createElement('span', null, tr(({ control: '控制通道', conversation: '会话通道', legacy: '兼容通道' })[channel.channel] || '兼容通道'), ' · ',
                  channel.transport === 'webrtc' ? `WebRTC · ${tr(({ lan: '直连 LAN', p2p: '直连 P2P', turn: 'TURN 中继' })[channel.path] || '路径待确认')}` : 'WebSocket'),
                React.createElement('strong', null, 'RTT ', number(channel.rttMs))),
              React.createElement('p', { style: { ...styles.muted, margin: '6px 0' } }, statusLabel(channel.status), ' · ',
                tr(channel.measurement === 'rtc-ice' ? 'ICE 链路统计' : '协议 Ping/Pong'), ' · ',
                tr(channel.measurement === 'rtc-ice' ? '连接平均' : '最近一分钟平均'), ' ', number(channel.averageRttMs),
                channel.measurement !== 'rtc-ice' ? ` · P95 ${number(channel.p95RttMs)}` : ''),
              chart(channel))))),
        snapshot ? React.createElement('p', { style: styles.muted }, tr('服务端读取时间'), ' ', new Date(snapshot.at).toLocaleTimeString(uiLanguage.locale), ' · ', tr('曲线范围：最近一分钟')) : null,
        snapshot?.truncated ? React.createElement('p', { style: styles.muted }, tr('连接数量过多，仅检测前 256 条连接。')) : null)
    }

    function ActionLabel({ busy, children }) {
      return React.createElement('span', { className: 'mgw-action-label' },
        busy ? React.createElement('span', { className: 'mgw-action-spinner', 'aria-hidden': true }) : null, children)
    }

    function DevicePanel(props) {
      // page 变体：侧边栏入口在中央面板内嵌显示；设置入口仍是模态对话框。
      const isPage = props && props.variant === 'page'
      // 侧边栏入口开关：与侧边栏按钮共享同一状态（切换后立即生效）。
      const sidebarOn = React.useSyncExternalStore(subscribeSidebar, getSidebarEntry, () => true)
      const pluginsAreaOn = React.useSyncExternalStore(subscribePluginsArea, getPluginsAreaEntry, () => true)
      const entryMasterOn = React.useSyncExternalStore(subscribeEntryMaster, getEntryMaster, () => true)
      // 子设置的折叠态：默认折叠，点击总开关行展开；纯 UI 记忆，不持久化，
      // 总开关关闭时子设置整体隐藏。
      const [entrySubOpen, setEntrySubOpen] = React.useState(false)
      // 配对模块卡片：同样默认折叠；两个子开关控制连接与配对里的模块显隐。
      const [pairingSubOpen, setPairingSubOpen] = React.useState(false)
      const appModuleOn = React.useSyncExternalStore(subscribePairingFlags, () => getPairingFlag('appModule'), () => true)
      const miniModuleOn = React.useSyncExternalStore(subscribePairingFlags, () => getPairingFlag('miniModule'), () => true)
      const language = useUiLanguage()
      const [activeSection, setActiveSection] = React.useState('general')
      // 打开「安装应用」默认落在鸿蒙页；三个平台可自由切换。
      const [installPlatform, setInstallPlatform] = React.useState('harmony')
      const [installRelease, setInstallRelease] = React.useState(null)
      const [installLoading, setInstallLoading] = React.useState(false)
      const [devices, setDevices] = React.useState(null)
      const [deviceLoadError, setDeviceLoadError] = React.useState(null)
      const [statusLoadError, setStatusLoadError] = React.useState(null)
      const refreshRequests = React.useRef(new Map())
      const manualRefreshRef = React.useRef(false)
      // fork：离线设备折叠开关（上游整合时该状态丢失）。
      const [showAllDevices, setShowAllDevices] = React.useState(false)
      const [permissionSaving, setPermissionSaving] = React.useState(null)
      const permissionLock = React.useRef(false)
      const deviceRevision = React.useRef(0)
      const [selectedDeviceIds, setSelectedDeviceIds] = React.useState(() => new Set())
      React.useEffect(() => {
        const existing = new Set((devices || []).map(device => device.id))
        setSelectedDeviceIds(current => {
          const next = new Set([...current].filter(id => existing.has(id)))
          return next.size === current.size ? current : next
        })
      }, [devices])
      const [status, setStatus] = React.useState(null)
      const [dismissedNotice, setDismissedNotice] = React.useState(() => dismissedRestartInstance)
      const [publicUrl, setPublicUrl] = React.useState('')
      const [pairingRoute, setPairingRoute] = React.useState(DEFAULT_PAIRING_ROUTE)
      const [connectionBusy, setConnectionBusy] = React.useState(false)
      const [connectionNotice, setConnectionNotice] = React.useState('')
      const [actionToast, setActionToast] = React.useState(null)
      const toastTimerRef = React.useRef(null)
      const toastSequenceRef = React.useRef(0)
      const mountedRef = React.useRef(true)
      const [tailscaleDetecting, setTailscaleDetecting] = React.useState(false)
      const detectingRef = React.useRef(false)
      const detectionAbortRef = React.useRef(null)
      const [tailscaleDetectionNotice, setTailscaleDetectionNotice] = React.useState('')
      const [tailscaleSavingDetected, setTailscaleSavingDetected] = React.useState(false)
      React.useEffect(() => {
        mountedRef.current = true
        return () => {
          mountedRef.current = false
          window.clearTimeout(toastTimerRef.current)
          detectionAbortRef.current?.abort()
          for (const row of refreshRequests.current.values()) row.controller.abort()
          refreshRequests.current.clear()
        }
      }, [])
      const dismissActionToast = () => {
        window.clearTimeout(toastTimerRef.current)
        toastTimerRef.current = null
        setActionToast(null)
      }
      const notifyAction = (message, tone = 'success') => {
        if (!mountedRef.current) return
        window.clearTimeout(toastTimerRef.current)
        setActionToast({ id: ++toastSequenceRef.current, message, tone })
        toastTimerRef.current = window.setTimeout(() => {
          toastTimerRef.current = null
          if (mountedRef.current) setActionToast(null)
        }, 2000)
      }
      const [p2pStunText, setP2pStunText] = React.useState('')
      const [p2pTurnText, setP2pTurnText] = React.useState('')
      const [p2pTurnUser, setP2pTurnUser] = React.useState('')
      const [p2pTurnCred, setP2pTurnCred] = React.useState('')
      const tailscaleDirtyRef = React.useRef(false)
      const [p2pDirty, setP2pDirty] = React.useState(false)
      const p2pDirtyRef = React.useRef(false)
      const p2pAddressDirtyRef = React.useRef(false)
      const connectionBusyRef = React.useRef(false)
      const routeRevisionRef = React.useRef(0)
      const [connectionHelpOpen, setConnectionHelpOpen] = React.useState(false)
      const [toolsOpen, setToolsOpen] = React.useState(false)
      const [toolBusy, setToolBusy] = React.useState(false)
      const [backgroundBusy, setBackgroundBusy] = React.useState(false)
      const [toolNotice, setToolNotice] = React.useState('')
      const stoppedRef = React.useRef(false)
      const [publicIp, setPublicIp] = React.useState('')
      const [publicSetup, setPublicSetup] = React.useState(null)
      const [publicSetupBusy, setPublicSetupBusy] = React.useState(false)
      const [cloudflareHost, setCloudflareHost] = React.useState('')
      const [cloudflareToken, setCloudflareToken] = React.useState('')
      const [cloudflareMode, setCloudflareMode] = React.useState('quick')
      const [cloudflareBusy, setCloudflareBusy] = React.useState(false)
      const [qr, setQr] = React.useState(null)
      const pairingDialogRef = React.useRef(null)
      const navRef = React.useRef(null)
      // Fork: id of the pairing code currently shown as a QR. The panel polls
      // the server's pending list and closes the dialog as soon as this id is
      // gone — a successful scan consumes the code immediately.
      const pairingIdRef = React.useRef(null)
      const [pairingClosing, setPairingClosing] = React.useState(false)
      const pairingCloseTimer = React.useRef(null)
      const closePairingDialog = () => {
        pairingIdRef.current = null
        setCopyNotice(null)
        if (pairingCloseTimer.current !== null) return
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
          setQr(null)
          return
        }
        setPairingClosing(true)
        pairingCloseTimer.current = window.setTimeout(() => {
          pairingCloseTimer.current = null
          setQr(null)
          setPairingClosing(false)
        }, 180)
      }
      React.useEffect(() => {
        setPairingClosing(false)
        return () => {
          if (pairingCloseTimer.current !== null) {
            window.clearTimeout(pairingCloseTimer.current)
            pairingCloseTimer.current = null
          }
        }
      }, [qr])
      React.useEffect(() => {
        let alive = true
        const cacheKey = 'mobile-gateway-latest-release'
        const fallback = { tag: '', page: RELEASES_LATEST, apk: '', ipa: '' }
        const load = async () => {
          setInstallLoading(true)
          try {
            let data = null
            try {
              const raw = window.localStorage.getItem(cacheKey)
              if (raw !== null) {
                const cached = JSON.parse(raw)
                if (Date.now() - cached.at < 6 * 60 * 60 * 1000) data = cached.data
              }
            } catch { /* storage unavailable */ }
            if (data === null) {
              const response = await fetch('https://api.github.com/repos/Clarklevis1995/dsh-mobile/releases/latest', { headers: { Accept: 'application/vnd.github+json' } })
              if (!response.ok) throw new Error('HTTP ' + response.status)
              data = await response.json()
              try { window.localStorage.setItem(cacheKey, JSON.stringify({ at: Date.now(), data })) } catch { /* storage unavailable */ }
            }
            if (!alive) return
            const assets = Array.isArray(data.assets) ? data.assets : []
            setInstallRelease({
              tag: data.tag_name || '',
              page: data.html_url || fallback.page,
              apk: (assets.find((asset) => /\.apk$/i.test(asset.name || '')) || {}).browser_download_url || '',
              ipa: (assets.find((asset) => /\.ipa$/i.test(asset.name || '')) || {}).browser_download_url || '',
            })
          } catch {
            if (alive) setInstallRelease(fallback)
          } finally {
            if (alive) setInstallLoading(false)
          }
        }
        load()
        return () => { alive = false }
      }, [])
      const [error, setError] = React.useState(null)
      const [busy, setBusy] = React.useState(false)
      // EasyTier 表单：插件 Schema 是 DSH 启动时读的，面板这里改的是运行期覆盖（POST /mgw/easytier）
      const [etNetwork, setEtNetwork] = React.useState('')
      const [etSecret, setEtSecret] = React.useState('')
      const [etIpv4, setEtIpv4] = React.useState('')
      const [etPeers, setEtPeers] = React.useState('')
      // 密钥默认打码；给别人抄或贴到手机时需要能临时看见（Tailscale 卡的 Auth Key 也这么用）。
      const [etSecretVisible, setEtSecretVisible] = React.useState(false)
      const [updateInfo, setUpdateInfo] = React.useState(null)
      const [updateChecking, setUpdateChecking] = React.useState(true)
      const [updateBusy, setUpdateBusy] = React.useState(false)
      const [updateNotice, setUpdateNotice] = React.useState('')
      const [updateError, setUpdateError] = React.useState('')
      const [refreshing, setRefreshing] = React.useState(false)
      const [refreshNotice, setRefreshNotice] = React.useState(null)
      const [pairingTokenCopied, setPairingTokenCopied] = React.useState(false)
      // Copy feedback that must live inside the QR dialog: the panel's error
      // banner is behind the modal, so a clipboard failure looked like "the
      // button does nothing".
      const [copyNotice, setCopyNotice] = React.useState(null)
      const [deviceNotice, setDeviceNotice] = React.useState(null)
      const [deviceNoticeError, setDeviceNoticeError] = React.useState(false)
      const [revokingIds, setRevokingIds] = React.useState(() => new Set())
      const [sidebarBusy, setSidebarBusy] = React.useState(false)
      const [offlineClearing, setOfflineClearing] = React.useState(false)
      const [appLayerOpen, setAppLayerOpen] = React.useState(true)

      const revokingIdsRef = React.useRef(new Set())
      const automaticUrlRef = React.useRef('')
      const pairingRouteRef = React.useRef(DEFAULT_PAIRING_ROUTE)
      const cloudflareModeLoadedRef = React.useRef(false)

      const refreshRead = React.useCallback((key, { signal } = {}) => {
        const revision = key === 'devices' ? deviceRevision.current : routeRevisionRef.current
        const current = refreshRequests.current.get(key)
        if (current?.revision === revision && !current.controller.signal.aborted) return current.promise
        current?.controller.abort()
        const controller = new AbortController(), row = { revision, controller, promise: null }
        const relayAbort = () => controller.abort()
        if (signal?.aborted) controller.abort()
        else signal?.addEventListener('abort', relayAbort, { once: true })
        refreshRequests.current.set(key, row)
        row.promise = (async () => {
          try {
            const data = await request(`/mgw/${key}`, { signal: controller.signal, timeoutMs: 5000, cache: 'no-store' })
            if (!mountedRef.current || controller.signal.aborted || refreshRequests.current.get(key) !== row) return false
            if (key === 'devices') {
              if (!Array.isArray(data.devices)) throw new Error(tr('设备列表响应无效，请重试。'))
              if (revokingIdsRef.current.size || permissionLock.current || revision !== deviceRevision.current) return false
              const nextDevices = data.devices
              // Preserve DOM identity on identical polls and reject responses from before a mutation.
              setDevices(current => JSON.stringify(current) === JSON.stringify(nextDevices) ? current : nextDevices)
              setDeviceLoadError(null)
            } else {
              if (typeof data.gatewayEnabled !== 'boolean' || typeof data.requireAuth !== 'boolean') throw new Error(tr('网关状态响应无效，请重试。'))
              if (revision !== routeRevisionRef.current || connectionBusyRef.current) return false
              const statusData = data
              if (revision === routeRevisionRef.current && !connectionBusyRef.current) {
                setStatus((current) => JSON.stringify(current) === JSON.stringify(statusData) ? current : statusData)
              }
              // 扫码成功后自动关闭二维码弹窗（v0.12.4 合并时这段被丢了，用户看到
              // 的「弹窗不再自动关闭」就是它）：服务器把已消费的码从待处理列表里
              // 移除，轮询看不到自己的 id 即视为已扫码，带关闭动画收起弹窗。
              // relay 模式下手机用自带的长连 token、码不会被消费，这里不会有信号。
              if (pairingIdRef.current !== null && Array.isArray(statusData.pendingPairings)
                && !statusData.pendingPairings.includes(pairingIdRef.current)) {
                closePairingDialog()
              }
              if (statusData.cloudflare && statusData.cloudflare.hostname) {
                setCloudflareHost((current) => current || statusData.cloudflare.hostname)
              }
              if (statusData.cloudflare && !cloudflareModeLoadedRef.current) {
                cloudflareModeLoadedRef.current = true
                setCloudflareMode(statusData.cloudflare.mode || 'quick')
              }
              if (revision === routeRevisionRef.current && !connectionBusyRef.current) {
                const route = statusData.pairingRoute || DEFAULT_PAIRING_ROUTE
                if (route !== pairingRouteRef.current) {
                  tailscaleDirtyRef.current = false
                  p2pDirtyRef.current = false
                  p2pAddressDirtyRef.current = false
                  setP2pDirty(false)
                }
                pairingRouteRef.current = route
                setPairingRoute(route)
                if (!p2pDirtyRef.current) {
                  setP2pStunText((statusData.webrtc?.stunServers || []).join('\n'))
                  const turns = statusData.webrtc?.turnServers || []
                  setP2pTurnText(turns.flatMap(turn => Array.isArray(turn?.urls) ? turn.urls : [turn?.urls]).filter(Boolean).join('\n'))
                  setP2pTurnUser(turns[0]?.username || '')
                  setP2pTurnCred(turns[0]?.credential || '')
                }
                if (route !== 'custom' && !p2pDirtyRef.current && !tailscaleDirtyRef.current && !detectingRef.current) {
                  const preferredUrl = pairingUrlFor(route, statusData)
                  if (automaticUrlRef.current && preferredUrl !== automaticUrlRef.current) setQr(null)
                  automaticUrlRef.current = preferredUrl
                  setPublicUrl(preferredUrl)
                }
              }
              setStatusLoadError(null)
            }
            return data
          } catch (cause) {
            if (mountedRef.current && !controller.signal.aborted && refreshRequests.current.get(key) === row) {
              const message = cause.code === 'request_timeout'
                ? tr(key === 'devices' ? '设备列表加载超时，请重试。' : '网关状态加载超时，请重试。') : cause.message
              if (key === 'devices') setDeviceLoadError(message)
              else setStatusLoadError(message)
            }
            return false
          } finally {
            signal?.removeEventListener('abort', relayAbort)
            if (refreshRequests.current.get(key) === row) refreshRequests.current.delete(key)
          }
        })()
        return row.promise
      }, [])

      const refresh = React.useCallback(async options => {
        // Each request commits its own result immediately; one slow read cannot hide the other.
        const [, statusData] = await Promise.all([refreshRead('devices', options), refreshRead('status', options)])
        return statusData
      }, [refreshRead])

      const manualRefresh = async () => {
        if (manualRefreshRef.current) return
        manualRefreshRef.current = true
        setRefreshing(true)
        setRefreshNotice(null)
        try {
          if (await refreshRead('devices')) {
            if (!mountedRef.current) return
            setRefreshNotice(tr`已刷新 · ${new Date().toLocaleTimeString(uiLanguage.locale)}`)
            window.setTimeout(() => { if (mountedRef.current) setRefreshNotice(null) }, 2200)
          }
        } finally {
          manualRefreshRef.current = false
          if (mountedRef.current) setRefreshing(false)
        }
      }

      const detectTailscale = async () => {
        if (detectingRef.current || connectionBusyRef.current) return
        const revision = routeRevisionRef.current
        detectingRef.current = true
        setTailscaleDetecting(true)
        setTailscaleSavingDetected(false)
        setTailscaleDetectionNotice('')
        dismissActionToast()
        const abort = new AbortController()
        detectionAbortRef.current = abort
        const timeout = window.setTimeout(() => abort.abort(), 8000)
        try {
          const snapshot = await refreshRead('status', { signal: abort.signal })
          if (!mountedRef.current) return
          if (!snapshot) throw new Error(abort.signal.aborted ? tr('检测超时，请重试。') : tr('检测失败，请检查网关连接后重试。'))
          if (revision !== routeRevisionRef.current || pairingRouteRef.current !== 'tailscale') {
            notifyAction(tr('连接方案已变化，本次检测已取消。'), 'warning')
            return
          }
          const addresses = snapshot.tailscale?.addresses || []
          const address = snapshot.tailscale?.urls?.find(url => pairingConnectionPlan('tailscale', snapshot, url).valid)
          if (!address) {
            const message = addresses.length
              ? tr`检测到主机 IP：${addresses.join('、')}；网关尚未监听该接口。`
              : tr('未检测到 Tailscale IP，请确认主机登录状态，或手动填写。')
            setError(null)
            setTailscaleDetectionNotice(message)
            notifyAction(message, 'warning')
            return
          }
          setTailscaleSavingDetected(true)
          const saved = await choosePairingRoute('tailscale', { tailscaleUrl: address }, { signal: abort.signal, notify: false })
          if (!mountedRef.current) return
          if (!saved) {
            setTailscaleDetectionNotice(tr('检测到地址，但自动保存未完成，请重新检测。'))
            return
          }
          const message = tr`已检测并自动保存主机地址：${new URL(address).hostname}`
          setTailscaleDetectionNotice(message)
          notifyAction(message)
        } catch (cause) {
          if (!mountedRef.current) return
          setError(cause.message)
          setTailscaleDetectionNotice(cause.message)
          notifyAction(cause.message, 'error')
        } finally {
          window.clearTimeout(timeout)
          detectionAbortRef.current = null
          detectingRef.current = false
          if (mountedRef.current) {
            setTailscaleDetecting(false)
            setTailscaleSavingDetected(false)
          }
        }
      }

      const toggleBackgroundService = async (event) => {
        const enabled = event.target.checked
        if (backgroundBusy || toolBusy) return
        setBackgroundBusy(true)
        setError(null)
        try {
          const oldPid = status?.webPid
          const data = await request('/mgw/background-service', {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ enabled }),
          })
          setStatus(current => ({ ...current, backgroundService: data }))
          if (data.handoff) {
            setToolNotice(tr('正在切换到后台服务，连接会短暂中断，请等待自动重连…'))
            const deadline = Date.now() + 60_000
            while (Date.now() < deadline) {
              await new Promise(resolve => window.setTimeout(resolve, 700))
              try {
                const next = await request('/mgw/status')
                if (next.webPid !== oldPid && next.backgroundService?.managed) { window.location.reload(); return }
              } catch { /* foreground server is shutting down */ }
            }
            throw new Error(tr('后台接管超时，请在服务器使用 journalctl --user -u 查看服务日志。'))
          }
          setToolNotice(enabled ? tr('持久化后台运行已开启。') : tr('已关闭自动启动；当前进程继续运行，可通过右上角工具停止 DSH Web。'))
        } catch (cause) { setError(cause.message) }
        finally { setBackgroundBusy(false) }
      }

      const checkForPluginUpdate = async () => {
        setUpdateChecking(true)
        setUpdateError('')
        try {
          setUpdateInfo(await request('/mgw/update-check'))
        } catch (cause) {
          setUpdateError(cause.message)
        } finally {
          setUpdateChecking(false)
        }
      }

      const upgradePlugin = async () => {
        if (updateBusy || !updateInfo?.updateAvailable) return
        setUpdateBusy(true)
        setUpdateNotice('')
        setUpdateError('')
        try {
          const result = await request('/mgw/update', { method: 'POST' })
          if (result.reason === 'plugin-manager-unavailable') {
            setUpdateNotice(`当前 DSH 不支持面板内更新。请在 Terminal 执行：${result.command}`)
          } else if (result.reason === 'already-current') {
            setUpdateInfo(result)
            setUpdateNotice('插件已是最新版本。')
          } else if (result.installed) {
            const application = result.installation?.application
            const pendingBuilds = result.installation?.pendingBuilds
            if (Array.isArray(pendingBuilds) && pendingBuilds.length > 0) {
              setUpdateNotice(`更新等待构建脚本审核（${pendingBuilds.join('、')}）；未自动批准。请到 DSH 插件管理中审核。`)
            } else if (application === 'restart-required') {
              setUpdateInfo({ ...result, currentVersion: result.latestVersion, updateAvailable: false })
              setUpdateNotice(`已安装 v${result.latestVersion}，需要重启 DSH 后生效。`)
            } else if (application === 'failed' || application === 'cancelled' || application === 'refused') {
              const installError = result.installation?.error
              const detail = result.installation?.errorMessage
                || (typeof installError === 'string' ? installError : '')
                || (typeof installError?.message === 'string' ? installError.message : '')
                || (typeof installError?.code === 'string' ? installError.code : '')
                || '请在 DSH 插件管理中查看安装详情。'
              setUpdateNotice(`安装未完成：${application}（${detail}）`)
            } else {
              setUpdateInfo({ ...result, currentVersion: result.latestVersion, updateAvailable: false })
              setUpdateNotice(`已安装 v${result.latestVersion}。如界面尚未更新，请重启 DSH。`)
            }
          }
        } catch (cause) {
          setUpdateError(cause.message)
        } finally {
          setUpdateBusy(false)
        }
      }

      const runTool = async (tool) => {
        if (toolBusy || backgroundBusy) return
        setToolsOpen(false)
        setToolBusy(true)
        setToolNotice('')
        setError(null)
        try {
          const oldPid = status?.webPid
          await request(`/mgw/tools/${tool}`, { method: 'POST' })
          if (tool === 'stop-web') {
            stoppedRef.current = true
            setToolNotice(tr('DSH Web 已收到停止指令。需要时可在 Terminal 运行 dsh web 重新启动。'))
            return
          }
          if (tool === 'restart-web') {
            setToolNotice(tr('正在重启 DSH Web，当前连接会短暂中断…'))
            const deadline = Date.now() + 60_000
            while (Date.now() < deadline) {
              await new Promise((resolve) => window.setTimeout(resolve, 700))
              try {
                const next = await request('/mgw/status')
                if (next.webPid && next.webPid !== oldPid) {
                  window.location.reload()
                  return
                }
              } catch { /* old process is shutting down */ }
            }
            throw new Error(tr('DSH Web 重启超时，请检查系统临时目录中的 mobile-gateway.log'))
          }
        } catch (cause) {
          setError(cause.message)
          setToolNotice('')
        } finally {
          setToolBusy(false)
        }
      }

      // Fork: dsh-settings-mobile-nav collapses the first <nav> of any settings
      // dialog on narrow viewports (it assumes the settings rail). Our dialog nav
      // is that first nav, so tapping a section used to hide the whole strip and
      // leave a lone ☰ button. Never intercept the click itself — React delegates
      // onClick at the document root, so stopPropagation in the capture phase
      // would kill our own handler. Instead, make the nav un-collapsible: a
      // MutationObserver reverts the display/aria-hidden edits (and drops the
      // stray expand button) the moment they land.
      React.useEffect(() => {
        const nav = navRef.current
        if (nav === null || typeof MutationObserver === 'undefined') return undefined
        const restore = () => {
          if (nav.style.display === 'none') nav.style.display = ''
          if (nav.getAttribute('aria-hidden') === 'true') nav.removeAttribute('aria-hidden')
          const stray = nav.closest('[role="dialog"]')?.querySelector('[data-dsh-settings-nav-expand]')
          if (stray !== null && stray !== undefined) stray.remove()
        }
        const observer = new MutationObserver(restore)
        observer.observe(nav, { attributes: true, attributeFilter: ['style', 'aria-hidden'] })
        const dialog = nav.closest('[role="dialog"]')
        if (dialog !== null) observer.observe(dialog, { childList: true })
        return () => observer.disconnect()
      }, [])

      React.useEffect(() => {
        let active = true
        refresh()
        request('/mgw/update-check').then((data) => {
          if (active) setUpdateInfo(data)
        }).catch((cause) => {
          if (active) setUpdateError(cause.message)
        }).finally(() => {
          if (active) setUpdateChecking(false)
        })
        request('/mgw/public-setup').then((data) => {
          if (!active) return
          setPublicSetup(data)
          if (data.publicUrl) {
            const match = /^wss:\/\/([^/]+)\/ws\/mobile$/.exec(data.publicUrl)
            if (match) setPublicIp(match[1])
          }
        }).catch((cause) => active && setPublicSetup({ installed: false, configured: false, error: cause.message }))
        const timer = window.setInterval(() => { if (!stoppedRef.current) refresh() }, 3000)
        return () => { active = false; window.clearInterval(timer) }
      }, [refresh])


      React.useEffect(() => {
        if (!qr) return
        const previousFocus = document.activeElement
        pairingDialogRef.current?.querySelector('button')?.focus()
        return () => previousFocus?.focus()
      }, [qr])

      // EasyTier 表单首次拿到网关状态时回填一次（之后不再覆盖用户输入）
      const etFormSeededRef = React.useRef(false)
      // 密钥单独记「是否已回填」：状态接口可能先返回 secretSet 但没有 secret（旧版插件 /
      // 非本机打开），等后续某次状态带上 secret 时还要能补进去，否则输入框永远是空的。
      const etSecretSeededRef = React.useRef(false)
      React.useEffect(() => {
        if (!status || !status.easytier) return
        const et = status.easytier
        if (!etFormSeededRef.current) {
          etFormSeededRef.current = true
          setEtNetwork(et.networkName || '')
          setEtIpv4(et.ipv4 || '')
        }
        // 密钥只在面板来自本机时才会被状态接口返回；有值就回填，方便「显示」后复制到手机。
        // 已经回填过就不再覆盖，避免用户正在编辑时被轮询打断。
        if (!etSecretSeededRef.current && typeof et.secret === 'string' && et.secret.length > 0) {
          etSecretSeededRef.current = true
          setEtSecret(et.secret)
        }
      }, [status])

      const choosePairingRoute = async (route, extra = {}, options = {}) => {
        if (connectionBusyRef.current) return false
        const switching = route !== pairingRouteRef.current
        let addressSettings = {}
        if (route === 'p2p' && switching) {
          const tunnelUrl = status?.cloudflare?.enabled ? status.cloudflare.publicUrl : ''
          addressSettings.p2pUrl = publicPairingUrl(status, [tunnelUrl,
            pairingRouteRef.current === 'custom' ? publicUrl : '', status?.p2pUrl, status?.publicUrl])
        } else if (route === 'easytier') {
          addressSettings.easytierUrl = switching
            ? (status?.easytier?.wsUrl || status?.easytierUrl || '')
            : String(publicUrl || '').trim()
        } else if (route === 'tailscale') {
          // 优先内嵌节点的公网 wss 地址（Tailscale Serve），没有时才用 100.x 私有地址。
          const serveUrl = status?.tailscale?.serveUrl || ''
          addressSettings.tailscaleUrl = switching
            ? (serveUrl || tailscalePairingUrl({ ...status, tailscaleUrl: '' }) || tailscalePairingUrl(status))
            : (/^wss:\/\/[^\s]+\.ts\.net/i.test(publicUrl.trim()) ? publicUrl.trim() : tailscalePairingUrl(status, publicUrl))
        }
        connectionBusyRef.current = true
        routeRevisionRef.current++
        setConnectionBusy(true)
        setConnectionNotice('')
        dismissActionToast()
        setError(null)
        setQr(null)
        try {
          const data = await request('/mgw/connection', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ route, ...addressSettings, ...extra }),
            signal: options.signal,
          })
          const nextStatus = { ...status, ...data }
          tailscaleDirtyRef.current = false
          setStatus(current => ({ ...(current || {}), ...data }))
          pairingRouteRef.current = data.pairingRoute
          setPairingRoute(data.pairingRoute)
          p2pDirtyRef.current = false
          p2pAddressDirtyRef.current = false
          setP2pDirty(false)
          setP2pStunText((data.webrtc?.stunServers || []).join('\n'))
          {
            const turns = data.webrtc?.turnServers || []
            setP2pTurnText(turns.flatMap(turn => Array.isArray(turn?.urls) ? turn.urls : [turn?.urls]).filter(Boolean).join('\n'))
            setP2pTurnUser(turns[0]?.username || '')
            setP2pTurnCred(turns[0]?.credential || '')
          }
          if (route !== 'custom') {
            const nextUrl = pairingUrlFor(route, nextStatus)
            automaticUrlRef.current = nextUrl
            setPublicUrl(nextUrl)
          } else automaticUrlRef.current = ''
          setConnectionNotice(tr('已保存。传输偏好在重新连接后生效；地址变更请重新生成二维码。'))
          if (options.notify !== false) notifyAction(route === 'tailscale'
            ? data.tailscaleUrl ? tr`Tailscale 地址已保存：${data.tailscaleUrl}` : tr('已切换到 Tailscale，请检测或填写主机 IP。')
            : tr('连接方案已保存，重新连接后生效。'))
          return true
        } catch (cause) {
          const message = options.signal?.aborted ? tr('检测或保存超时，请重试。') : cause.message
          setError(message)
          notifyAction(tr`保存失败：${message}`, 'error')
          return false
        }
        finally { connectionBusyRef.current = false; setConnectionBusy(false) }
      }
      const markP2pDirty = () => {
        p2pDirtyRef.current = true
        setP2pDirty(true)
        setConnectionNotice('')
        setQr(null)
      }
      const saveP2pSettings = () => {
        const turnUrls = p2pTurnText.split(/[\s,]+/).filter(Boolean)
        return choosePairingRoute('p2p', {
          stunServers: p2pStunText.split(/[\s,]+/).filter(Boolean),
          turnServers: turnUrls.length > 0 ? [{ urls: turnUrls, username: p2pTurnUser, credential: p2pTurnCred }] : [],
          ...(p2pAddressDirtyRef.current ? { p2pUrl: publicUrl.trim() } : {}),
        })
      }

      const configurePublicAccess = async () => {
        if (publicSetupBusy) return
        setPublicSetupBusy(true)
        setError(null)
        try {
          const data = await request('/mgw/public-setup', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ publicIp }),
          })
          setPublicSetup(data)
          if (data.publicUrl && (pairingRouteRef.current === 'auto' ||
              (pairingRouteRef.current === 'auto-lan' && !lanPairingUrl(status)))) {
            automaticUrlRef.current = data.publicUrl
            setPublicUrl(data.publicUrl)
          }
        } catch (cause) {
          setError(cause.message)
        } finally {
          setPublicSetupBusy(false)
        }
      }

      const configureCloudflare = async (enabled, mode = cloudflareMode) => {
        if (cloudflareBusy) return
        setCloudflareBusy(true)
        setError(null)
        try {
          const data = await request('/mgw/cloudflare', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ enabled, ...(enabled ? {
              mode,
              ...(mode === 'named' ? { hostname: cloudflareHost, token: cloudflareToken } : {}),
            } : {}) }),
          })
          setCloudflareToken('')
          setStatus((current) => ({ ...(current || {}), cloudflare: data, gatewayEnabled: data.gatewayEnabled, gatewayMode: data.gatewayMode, publicUrl: data.publicUrl || null }))
          await refresh()
        } catch (cause) {
          setError(cause.message)
        } finally {
          setCloudflareBusy(false)
        }
      }

      const checkCloudflare = async () => {
        if (cloudflareBusy) return
        setCloudflareBusy(true)
        setError(null)
        try {
          const data = await request('/mgw/cloudflare/check', { method: 'POST' })
          setStatus((current) => ({ ...(current || {}), cloudflare: data }))
        } catch (cause) { setError(cause.message) }
        finally { setCloudflareBusy(false) }
      }

      // 独立开关：只改 WebRTC，不动连接方式与各隧道地址（POST /mgw/webrtc）。
      const setWebrtcEnabled = async (enabled) => {
        try {
          setError(null)
          await request('/mgw/webrtc', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ enabled, mode: enabled ? 'prefer-webrtc' : 'ws-only' }),
          })
          await refresh()
          setConnectionNotice(enabled
            ? tr('已开启 P2P 传输（已保存，切换连接方式后仍保持开启）。')
            : tr('已关闭 P2P 传输，改用 WebSocket。'))
        } catch (cause) { setError(cause.message) }
      }

      const restartCloudflare = async () => {
        if (cloudflareBusy) return
        setCloudflareBusy(true)
        setError(null)
        try {
          const data = await request('/mgw/cloudflare/restart', { method: 'POST' })
          if (data.mode === 'quick') setQr(null)
          setStatus((current) => ({ ...(current || {}), cloudflare: data }))
          await refresh()
        } catch (cause) {
          setError(cause.message)
        } finally {
          setCloudflareBusy(false)
        }
      }

      const requestPairing = async (body) => request('/mgw/pair', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lanUrl: lanPairingUrl(status), ...body }),
      })

      // 带上连接方案：后端据此把鸿蒙 App 需要的 Tailscale 地址排到候选第一位
      // （auto/lan/cloudflare/tailscale 走 v2 路线载荷；custom 仍用旧载荷）。
      const createPairing = async (endpoint, route) => request('/mgw/pair', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(route ? { publicUrl: endpoint, route } : { publicUrl: endpoint }),
      })

      const pair = async () => {
        if (busy || connectionBusyRef.current || detectingRef.current) return
        setBusy(true)
        setError(null)
        setPairingTokenCopied(false)
        try {
          const endpoint = pairingRouteRef.current === 'tailscale' ? tailscaleInputUrl(publicUrl, status) : publicUrl
          if (pairingRouteRef.current === 'tailscale' && tailscaleDirtyRef.current) {
            if (!await choosePairingRoute('tailscale', { tailscaleUrl: endpoint })) return
          }
          const routeForPairing = pairingRouteRef.current
          const routed = ['auto', 'lan', 'cloudflare', 'tailscale', 'easytier'].includes(routeForPairing) ? routeForPairing : undefined
          const data = await createPairing(endpoint, routed)
          // 记住这张二维码的 id：轮询 /mgw/status 发现它从 pendingPairings 消失
          // 即视为已扫码消费，自动关闭弹窗。之前只有 pairFor()（小程序）记了 id，
          // 标准 App 二维码走这条分支却没记，于是扫码后弹窗一直不消失。
          pairingIdRef.current = data.pairing?.id || null
          setQr(data)
        } catch (cause) {
          setError(cause.message)
        } finally {
          setBusy(false)
        }
      }

      // 小程序专用配对：route=mini 让后端打上 clientKind=mini 标记，
      // 该设备连接时才会获得额度/上下文看板等扩展能力；DSH App 二维码走标准能力。
      const pairFor = async (module) => {
        if (busy || connectionBusyRef.current) return
        setBusy(true)
        setError(null)
        setPairingTokenCopied(false)
        try {
          const data = await requestPairing(module === 'mini' ? { route: 'mini' } : { publicUrl })
          pairingIdRef.current = data.pairing?.id || null
          setQr(data)
        } catch (cause) {
          setError(cause.message)
        } finally {
          setBusy(false)
        }
      }

      // Fork: the pairing payload must be copyable wherever the WebUI is
      // opened. navigator.clipboard only exists in a secure context, and the
      // fnOS gateway embedding is plain http — there the async API is simply
      // missing. Fall back to the deprecated-but-universal execCommand path
      // before giving up, and report failures inside the QR dialog (the
      // panel's error banner sits behind the modal and is invisible).
      const writeClipboard = (text) => {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          return navigator.clipboard.writeText(text)
        }
        return new Promise((resolve, reject) => {
          const holder = document.createElement('textarea')
          holder.value = text
          holder.setAttribute('readonly', '')
          holder.style.position = 'fixed'
          holder.style.top = '-1000px'
          holder.style.opacity = '0'
          document.body.appendChild(holder)
          holder.select()
          holder.setSelectionRange(0, text.length)
          let copied = false
          try {
            copied = document.execCommand('copy')
          } catch (error) {
            copied = false
          }
          document.body.removeChild(holder)
          if (copied) resolve()
          else reject(new Error('浏览器拒绝写入剪贴板'))
        })
      }

      const copyPairingText = async () => {
        if (!qr || !qr.qrPayload) return
        try {
          if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
            throw new Error(tr('当前浏览器不允许直接写入剪贴板，请选中文本后手动复制'))
          }
          await navigator.clipboard.writeText(qr.qrPayload)
          setError(null)
          setCopyNotice(null)
          setPairingTokenCopied(true)
          window.setTimeout(() => setPairingTokenCopied(false), 2200)
        } catch (cause) {
          setPairingTokenCopied(false)
          setCopyNotice(`${cause.message || '复制失败'}，请选中上面文本后按 Ctrl/Cmd+C`)
          window.setTimeout(() => setCopyNotice(null), 6000)
          // Leave the payload selected so the manual copy is one keystroke away.
          const area = pairingDialogRef.current && pairingDialogRef.current.querySelector('textarea')
          if (area) { area.focus(); area.select() }
        }
      }

      const changeGatewayMode = async (mode) => {
        setBusy(true)
        setError(null)
        try {
          const data = await request('/mgw/gateway', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ mode }),
          })
          setStatus((current) => ({ ...(current || {}), ...data }))
          if (mode === 'disabled') setQr(null)
        } catch (cause) {
          setError(cause.message)
        } finally {
          setBusy(false)
        }
      }

      const togglePhoneContext = async () => {
        if (busy) return
        setBusy(true)
        setError(null)
        try {
          const data = await request('/mgw/phone-context', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ enabled: !status.phoneContextEnabled }),
          })
          if (typeof data.phoneContextEnabled !== 'boolean') throw new Error(tr('网关状态响应无效，请重试。'))
          setStatus(current => ({ ...(current || {}), phoneContextEnabled: data.phoneContextEnabled }))
        } catch (cause) { setError(cause.message) }
        finally { setBusy(false) }
      }

      const toggleAuth = async () => {
        const enabled = !(status && status.requireAuth)
        if (!enabled && !window.confirm(tr('关闭设备鉴权后，任何能访问移动网关的人都可以控制 DSH。此选项仅限 Debug 阶段使用，确定继续吗？'))) return
        setBusy(true)
        setError(null)
        try {
          const data = await request('/mgw/auth', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ enabled }),
          })
          setStatus((current) => ({ ...(current || {}), requireAuth: data.requireAuth }))
        } catch (cause) {
          setError(cause.message)
        } finally {
          setBusy(false)
        }
      }

      // 左侧栏入口开关：持久化到 /mgw/ui，并立即通知侧边栏按钮。
      const toggleSidebarEntry = async () => {
        if (sidebarBusy) return
        setSidebarBusy(true)
        setError(null)
        try {
          const data = await request('/mgw/ui', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ sidebarEntry: !sidebarOn }),
          })
          setSidebarEntry(data.sidebarEntry !== false)
        } catch (cause) {
          setError(cause.message)
        } finally {
          setSidebarBusy(false)
        }
      }

      // 左侧栏上方插件区入口开关：持久化到 /mgw/ui，并立即注册/注销面板条目。
      const togglePluginsAreaEntry = async () => {
        if (sidebarBusy) return
        setSidebarBusy(true)
        setError(null)
        try {
          const data = await request('/mgw/ui', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ pluginsEntry: !pluginsAreaOn }),
          })
          setPluginsAreaEntry(data.pluginsEntry !== false)
        } catch (cause) {
          setError(cause.message)
        } finally {
          setSidebarBusy(false)
        }
      }

      // 左侧栏显示入口总开关：只持久化自身；两个子入口的开关状态保留，
      // 重新开启后按各自状态恢复显示。
      const toggleEntryMaster = async () => {
        if (sidebarBusy) return
        setSidebarBusy(true)
        setError(null)
        try {
          const data = await request('/mgw/ui', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ entryMaster: !entryMasterOn }),
          })
          setEntryMaster(data.entryMaster !== false)
        } catch (cause) {
          setError(cause.message)
        } finally {
          setSidebarBusy(false)
        }
      }

      const toggleAppModule = async () => {
        if (sidebarBusy) return
        setSidebarBusy(true)
        setError(null)
        try {
          const data = await request('/mgw/ui', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ appModule: !appModuleOn }),
          })
          if (typeof data.appModule === 'boolean') setPairingFlag('appModule', false, data.appModule)
        } catch (cause) {
          setError(cause.message)
        } finally {
          setSidebarBusy(false)
        }
      }

      const toggleMiniModule = async () => {
        if (sidebarBusy) return
        setSidebarBusy(true)
        setError(null)
        try {
          const data = await request('/mgw/ui', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ miniModule: !miniModuleOn }),
          })
          if (typeof data.miniModule === 'boolean') setPairingFlag('miniModule', false, data.miniModule)
        } catch (cause) {
          setError(cause.message)
        } finally {
          setSidebarBusy(false)
        }
      }

      // 一键清除离线设备：吊销所有当前离线的已配对设备，在线设备不受影响。
      const clearOfflineDevices = async () => {
        const targets = Array.isArray(devices) ? devices.filter((device) => !device.online) : []
        if (targets.length === 0 || offlineClearing) return
        if (!window.confirm(`清除 ${targets.length} 台离线设备？清除后需要重新配对才能连接。`)) return
        setOfflineClearing(true)
        setDeviceNotice(null)
        setDeviceNoticeError(false)
        setError(null)
        try {
          const data = await request('/mgw/devices/revoke-offline', { method: 'POST' })
          const removedIds = new Set(Array.isArray(data.removed) ? data.removed : [])
          setDevices((current) => Array.isArray(current) ? current.filter((item) => !removedIds.has(item.id)) : current)
          setDeviceNotice(`已清除 ${data.count ?? removedIds.size} 台离线设备`)
          window.setTimeout(() => setDeviceNotice(null), 2200)
        } catch (cause) {
          setDeviceNoticeError(true)
          setDeviceNotice(`清除失败：${cause.message}`)
          setError(cause.message)
        } finally {
          setOfflineClearing(false)
        }
      }

      // 批量吊销：逐个调用单设备吊销接口（/mgw/devices/<id>/revoke）。
      const removeDevices = async (targets, bulk = false) => {
        if (!targets.length || revokingIdsRef.current.size || permissionLock.current) return
        const ids = new Set(targets.map(device => device.id))
        setDeviceNotice(null)
        setDeviceNoticeError(false)
        setError(null)
        deviceRevision.current += 1
        revokingIdsRef.current = ids
        setRevokingIds(ids)
        try {
          if (bulk) await request('/mgw/devices/revoke', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ deviceIds: [...ids] }),
          })
          else await request(`/mgw/devices/${encodeURIComponent(targets[0].id)}/revoke`, { method: 'POST' })
          setDevices(current => Array.isArray(current) ? current.filter(device => !ids.has(device.id)) : current)
          setSelectedDeviceIds(current => new Set([...current].filter(id => !ids.has(id))))
          setDeviceNotice(bulk ? tr`已删除 ${ids.size} 台设备` : tr`已吊销 ${targets[0].displayName || targets[0].name}`)
          window.setTimeout(() => setDeviceNotice(null), 2200)
        } catch (cause) {
          setDeviceNoticeError(true)
          setDeviceNotice(tr`吊销失败：${cause.message}`)
          setError(cause.message)
        } finally {
          // Reject poll responses started before or during the mutation.
          deviceRevision.current += 1
          revokingIdsRef.current = new Set()
          setRevokingIds(new Set())
          await refreshRead('devices')
        }
      }
      const revoke = device => removeDevices([device])
      const selectDevice = (id, selected) => setSelectedDeviceIds(current => {
        const next = new Set(current)
        if (selected) next.add(id); else next.delete(id)
        return next
      })

      const renameDevice = async (device) => {
        if (deviceActionsDisabled) return
        const current = device.displayName || device.name
        const input = window.prompt(tr('输入设备名称'), current)
        if (input === null) return
        const name = String(input).trim().slice(0, 80)
        if (!name || name === current) return
        setError(null)
        try {
          const data = await request(`/mgw/devices/${encodeURIComponent(device.id)}/rename`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name }),
          })
          if (data?.device) setDevices(currentRows => currentRows?.map(row => row.id === device.id ? { ...row, ...data.device } : row))
          setDeviceNotice(tr('已重命名设备') + '：' + name)
          window.setTimeout(() => setDeviceNotice(null), 2400)
        } catch (cause) {
          setDeviceNoticeError(true)
          setDeviceNotice(tr('重命名失败') + '：' + (cause && cause.message ? cause.message : String(cause)))
        }
      }

      const setDeviceClientKind = async (device, clientKind) => {
        if (deviceActionsDisabled || permissionLock.current) return
        deviceRevision.current += 1
        setError(null)
        try {
          const data = await request(`/mgw/devices/${encodeURIComponent(device.id)}/client-kind`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ clientKind }),
          })
          if (data?.device) setDevices(current => current?.map(row => row.id === device.id ? { ...row, ...data.device } : row))
          setDeviceNotice(clientKind === 'mini'
            ? tr`已设为小程序：${deviceDisplayName(device)}`
            : tr`已设为 App：${deviceDisplayName(device)}`)
          window.setTimeout(() => setDeviceNotice(null), 2400)
        } catch (cause) {
          setDeviceNoticeError(true)
          setDeviceNotice(tr`设置失败：${cause.message}`)
        } finally { deviceRevision.current += 1 }
      }

      const savePermission = async (device, module, value) => {
        if (permissionLock.current || revokingIdsRef.current.size) return
        permissionLock.current = true
        deviceRevision.current += 1
        setPermissionSaving(`${device.id}:${module}`)
        setError(null)
        try {
          const result = await request(`/mgw/devices/${encodeURIComponent(device.id)}/permissions`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ permissions: { [module]: value } }),
          })
          setDevices(current => current?.map(row => row.id === device.id ? { ...row, permissions: result.permissions } : row))
        } catch (cause) { setError(cause.message) }
        finally { deviceRevision.current += 1; permissionLock.current = false; setPermissionSaving(null) }
      }
      const restartNoticeInstance = status?.gatewayInstanceId || (status?.webPid ? String(status.webPid) : null)
      const dismissRestartNotice = () => {
        dismissedRestartInstance = restartNoticeInstance
        setDismissedNotice(restartNoticeInstance)
        try { window.localStorage.setItem(restartNoticeStorageKey, restartNoticeInstance) } catch { /* keep in-memory dismissal */ }
      }

      const onlineDevices = (devices || []).filter((device) => device.online)
      const offlineDevices = (devices || []).filter((device) => !device.online)
      const orderedDevices = [...onlineDevices, ...offlineDevices]
      // fork：默认只列在线设备，展开后列全部（上游整合时该派生值丢失）。
      const visibleDevices = showAllDevices ? orderedDevices : onlineDevices
      const selectedCount = orderedDevices.filter(device => selectedDeviceIds.has(device.id)).length
      const deletingDevices = revokingIds.size > 0
      const deviceActionsDisabled = deletingDevices || permissionSaving !== null

      // The same v2 QR is native-app compatible; mini-program-only public
      // routing is carried in an optional field that older apps ignore.
      const relayInfo = status && status.relay ? status.relay : null
      const relayConnector = status && status.relayConnector ? status.relayConnector : null

      const advice = connectionAdvice(status, publicSetup)
      const connectionPlan = pairingConnectionPlan(pairingRoute, status, pairingRoute === 'tailscale' ? tailscaleInputUrl(publicUrl, status) : publicUrl)
      const showCloudflareSettings = (pairingRoute === 'auto' || pairingRoute === 'cloudflare') && status?.cloudflare?.supported
      const cloudflareReady = status?.cloudflare?.enabled && status.cloudflare.publicReady === true && !!status.cloudflare.publicUrl
      const helpLine = (name, description) => React.createElement('div', { style: { marginTop: 7 } },
        React.createElement('strong', null, name), '：', description)

      return React.createElement('div', { style: isPage ? { height: '100%', minHeight: 0 } : styles.backdrop, onMouseDown: isPage ? undefined : () => setOpen(false) },
        qr ? React.createElement('div', { style: { ...styles.backdrop, zIndex: 1201 },
          onMouseDown: (event) => { event.stopPropagation(); closePairingDialog() } },
          React.createElement('div', { className: 'mgw-pairing-dialog', 'data-closing': pairingClosing, ref: pairingDialogRef, role: 'dialog', 'aria-modal': true, 'aria-label': tr('设备配对二维码'), tabIndex: -1,
            style: { ...styles.panel, width: 'min(520px, 100%)', height: 'auto', overflowY: 'auto', scrollbarWidth: 'none' },
            onMouseDown: (event) => event.stopPropagation(),
            onKeyDown: (event) => {
              if (event.key === 'Escape') { event.stopPropagation(); closePairingDialog() }
              if (event.key === 'Tab') {
                const items = [...event.currentTarget.querySelectorAll('button, textarea')]
                const first = items[0], last = items[items.length - 1]
                if (event.shiftKey && (document.activeElement === first || document.activeElement === event.currentTarget)) { event.preventDefault(); last?.focus() }
                else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
              }
            } },
            React.createElement('div', { style: { display: 'flex', justifyContent: 'flex-end' } },
              React.createElement('button', { type: 'button', style: { ...styles.button, ...styles.headerButton }, 'aria-label': tr('关闭配对窗口'), onClick: closePairingDialog }, '✕')),
          React.createElement('section', { style: { textAlign: 'center' } },
            React.createElement('strong', null, qr.payload?.clientKind === 'mini'
              ? tr('使用鲸尾小程序扫码（此二维码仅适用于小程序）')
              : tr('使用 DSH App 或鲸尾小程序扫码')),
            qr.payload?.clientKind === 'mini'
              ? React.createElement('p', { style: { ...styles.muted, textAlign: 'left' } },
                tr('这是小程序专用二维码：扫它的设备会启用额度/上下文等扩展能力。DSH App 请使用主二维码。'))
              : null,
            React.createElement('img', { style: styles.qr, src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(qr.svg)}`, alt: tr('一次性设备配对二维码') }),
            React.createElement('label', { style: { ...styles.label, textAlign: 'left' } }, tr('Base64URL 配对字符串')),
            React.createElement('textarea', { style: styles.pairingText, value: qr.qrPayload, readOnly: true, spellCheck: false, onFocus: (event) => event.target.select() }),
            React.createElement('button', { style: { ...styles.button, width: '100%', marginBottom: 8, borderColor: pairingTokenCopied ? colors.success : colors.border, color: pairingTokenCopied ? colors.success : colors.text }, onClick: copyPairingText }, pairingTokenCopied ? tr('✓ 已复制') : tr('复制配对 Token')),
            pairingTokenCopied ? React.createElement('div', { style: { ...styles.muted, color: colors.success, marginBottom: 8 } }, tr('已复制到剪贴板')) : null,
            React.createElement('div', { style: styles.muted }, tr`有效期至 ${new Date(qr.pairing.expiresAt).toLocaleTimeString(uiLanguage.locale)}；扫码成功后此二维码立即失效。`)))) : null,
        React.createElement('aside', { className: 'mobile-gateway-panel', inert: qr ? true : undefined, 'aria-hidden': qr ? true : undefined, style: isPage ? styles.panelPage : styles.panel, onMouseDown: (event) => { event.stopPropagation(); setToolsOpen(false) }, role: isPage ? undefined : 'dialog', 'aria-modal': isPage ? undefined : true, 'aria-label': tr('移动设备管理') },
          actionToast ? React.createElement('div', { key: actionToast.id, className: 'mgw-action-toast', 'data-tone': actionToast.tone, role: actionToast.tone === 'error' ? 'alert' : 'status', 'aria-atomic': true },
            React.createElement('span', null, actionToast.message)) : null,
          React.createElement('div', { style: styles.header },
            React.createElement('div', null,
              React.createElement('h2', { style: styles.title }, tr('移动设备')),
              React.createElement('div', { style: styles.muted }, !status ? tr(statusLoadError ? '网关状态暂不可用' : '正在加载网关状态…') : status.gatewayEnabled ? tr`移动网关已开启 · ${status.requireAuth ? tr('设备鉴权已开启') : tr('本机设备鉴权已关闭')}` : tr('移动网关已关闭 · 普通 WebUI 模式'))),
            React.createElement('div', { style: { display: 'flex', alignItems: 'center', gap: 6 } },
              React.createElement('div', { style: { position: 'relative' }, onMouseDown: (event) => event.stopPropagation() },
                React.createElement('button', {
                  type: 'button', style: { ...styles.button, ...styles.headerButton, borderRadius: '50%' }, title: tr('工具'), 'aria-label': tr('工具'),
                  'aria-haspopup': 'menu', 'aria-expanded': toolsOpen,
                  onClick: () => setToolsOpen((value) => !value),
                }, React.createElement('svg', { width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
                  React.createElement('path', { d: 'M10.3 2.8h3.4l.5 2.2a7.6 7.6 0 0 1 1.7.7l1.9-1.2 2.4 2.4L19 8.8c.3.5.5 1.1.7 1.7l2.2.5v3.4l-2.2.5a7.6 7.6 0 0 1-.7 1.7l1.2 1.9-2.4 2.4-1.9-1.2a7.6 7.6 0 0 1-1.7.7l-.5 2.2h-3.4l-.5-2.2a7.6 7.6 0 0 1-1.7-.7l-1.9 1.2-2.4-2.4L5 16.6a7.6 7.6 0 0 1-.7-1.7l-2.2-.5V11l2.2-.5A7.6 7.6 0 0 1 5 8.8L3.8 6.9l2.4-2.4 1.9 1.2a7.6 7.6 0 0 1 1.7-.7l.5-2.2Z' }),
                  React.createElement('circle', { cx: 12, cy: 12.7, r: 3.1 }))),
                toolsOpen ? React.createElement('div', { style: styles.toolsMenu, role: 'menu', 'aria-label': tr('网关工具') },
                  React.createElement('button', {
                    type: 'button', role: 'menuitem', disabled: toolBusy || stoppedRef.current || !status?.tools?.restartWeb,
                    style: { ...styles.toolsItem, opacity: status?.tools?.restartWeb ? 1 : .5 },
                    onClick: () => runTool('restart-web'),
                  }, tr('重启当前网关'),
                  React.createElement('span', { style: { ...styles.muted, display: 'block', marginTop: 2 } }, tr('结束当前进程并重新启动 DSH Web'))),
                  React.createElement('button', {
                    type: 'button', role: 'menuitem', disabled: toolBusy || stoppedRef.current || !status?.tools?.stopWeb,
                    style: { ...styles.toolsItem, color: colors.danger, opacity: status?.tools?.stopWeb ? 1 : .5 },
                    onClick: () => runTool('stop-web'),
                  }, tr('停止 DSH Web'),
                  React.createElement('span', { style: { ...styles.muted, display: 'block', marginTop: 2 } }, tr('结束后台进程，所有连接将断开'))))
                  : null),
              isPage ? null : React.createElement('button', { style: { ...styles.button, ...styles.headerButton }, onClick: () => setOpen(false), 'aria-label': tr('关闭') },
                React.createElement('svg', { width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2.2, strokeLinecap: 'round', 'aria-hidden': true },
                  React.createElement('path', { d: 'M6 6l12 12M18 6L6 18' }))))),
          React.createElement('div', { className: 'mgw-body' },
            React.createElement('nav', { className: 'mgw-nav', 'aria-label': tr('移动网关设置分组') },
              [['general', tr('通用设置')], ['pairing', tr('连接与配对')], ['devices', tr('可信设备')], ['network', tr('网络检测')], ['install', tr('安装应用')], ['permissions', tr('设备权限')]].map(([id, label]) =>
                React.createElement('button', { key: id, type: 'button', 'aria-current': activeSection === id ? 'page' : undefined,
                  onClick: () => { setActiveSection(id); setConnectionHelpOpen(false); setToolsOpen(false) } }, label))),
            React.createElement('div', { className: 'mgw-content', key: activeSection },
          React.createElement('div', { hidden: activeSection !== 'install' },
            React.createElement(InstallGuide, { release: installRelease, loading: installLoading, platform: installPlatform, onPlatform: setInstallPlatform })),
          restartNoticeInstance && dismissedNotice !== restartNoticeInstance ? React.createElement('section', { style: { ...styles.card, position: 'relative', padding: '10px 40px 10px 12px', border: '1px solid', borderRadius: 10, marginBottom: 8, background: 'var(--dsw-alias-state-warn-tertiary, #fff7df)', borderColor: 'color-mix(in srgb, #d99a16 35%, transparent)', fontSize: 12, lineHeight: 1.6 }, role: 'note' },
            React.createElement('button', { type: 'button', 'aria-label': tr('关闭重启提醒'), title: tr('关闭提醒'),
              style: { ...styles.button, position: 'absolute', right: 8, top: 8, border: 0, width: 24, height: 24, padding: 0, color: colors.muted },
              onClick: dismissRestartNotice }, '✕'),
            React.createElement('strong', null, tr('若安装或更新后连接异常，请重启应用')),
            React.createElement('div', { style: { color: colors.muted, marginTop: 4 } },
              tr('完全退出并重启 APP／Desktop；Web UI 请重启 DSH Web 服务。')),
            React.createElement('div', { style: { color: colors.muted, marginTop: 4 } },
              tr('端口仍被占用时，请关闭其他 Harness 实例。'))) : null,
          toolNotice ? React.createElement('div', { style: { ...styles.muted, marginBottom: 10 } }, toolNotice) : null,
          (error || deviceLoadError || statusLoadError) ? React.createElement('div', { style: styles.error, role: 'alert' }, error || deviceLoadError || statusLoadError) : null,
          React.createElement('div', { hidden: activeSection !== 'general' },
          status?.platform === 'linux' ? React.createElement('section', { style: styles.card },
            React.createElement('div', { style: { display: 'flex', justifyContent: 'space-between', gap: 14, alignItems: 'center' } },
              React.createElement('div', null,
                React.createElement('strong', null, tr('持久化后台运行')),
                React.createElement('p', { style: styles.muted }, tr('由 systemd 托管整个 DSH Web，SSH 断开后继续运行，服务器重启后自动启动。开启时会短暂重连。')),
                status.backgroundService?.reason ? React.createElement('p', { style: styles.muted }, status.backgroundService.reason) : null,
                React.createElement('p', { style: styles.muted }, tr('关闭后取消自动启动，当前进程继续运行；需要时可通过工具菜单停止。'))),
              React.createElement('label', { style: styles.switch },
                React.createElement('input', { type: 'checkbox', role: 'switch', 'aria-label': tr('持久化后台运行'),
                  style: styles.switchInput, checked: !!status.backgroundService?.enabled,
                  disabled: backgroundBusy || toolBusy || !status.backgroundService?.available,
                  onChange: toggleBackgroundService }),
                React.createElement('span', { style: { ...styles.switchTrack, background: status.backgroundService?.enabled ? colors.success : colors.muted } }),
                React.createElement('span', { style: { ...styles.switchKnob, left: status.backgroundService?.enabled ? 21 : 3 } }))),
            backgroundBusy ? React.createElement('p', { style: styles.muted }, tr('正在处理…')) : null) : null,
          React.createElement('section', { style: styles.card },
            React.createElement('div', { style: { display: 'flex', justifyContent: 'space-between', gap: 14, alignItems: 'center', flexWrap: 'wrap' } },
              React.createElement('div', null,
                React.createElement('strong', null, tr('界面语言')),
                React.createElement('div', { style: { ...styles.muted, marginTop: 4 } }, tr('跟随 DSH 的语言设置，也可单独选择此插件的显示语言。'))),
              React.createElement(GatewaySelect, {
                'data-ui-language': true, 'aria-label': tr('界面语言'),
                style: { ...styles.input, width: 'auto', marginBottom: 0 },
                value: language.preference,
                onChange: event => setUiLanguage(event.target.value),
              },
                React.createElement('option', { value: 'system' }, tr('跟随 DSH')),
                React.createElement('option', { value: 'zh' }, '简体中文'),
                React.createElement('option', { value: 'en' }, 'English'),
                React.createElement('option', { value: 'ja' }, '日本語')))),
          React.createElement('section', { style: styles.card },
            React.createElement('div', { style: { display: 'flex', justifyContent: 'space-between', gap: 14, alignItems: 'center' } },
              React.createElement('div', null,
                React.createElement('strong', null, tr('网关运行模式')),
                React.createElement('div', { style: { ...styles.muted, marginTop: 4 } }, status && status.gatewayEnabled
                  ? status.gatewayMode === 'persistent'
                    ? tr('重启后保持开启')
                    : status.waitExpiresAt
                      ? tr`等待可信设备连接，约 ${Math.max(1, Math.ceil((status.waitExpiresAt - Date.now()) / 60000))} 分钟后自动关闭`
                      : tr('设备已连接过，本次运行保持开启；重启后重新计时')
                  : tr('不接受移动设备连接'))),
              React.createElement('span', { style: { position: 'relative', display: 'inline-flex', flexShrink: 0 } },
                React.createElement(GatewaySelect, {
                  style: { ...styles.input, width: 'auto', marginBottom: 0, padding: '8px 40px 8px 12px', appearance: 'none', WebkitAppearance: 'none' },
                  'aria-label': tr('网关运行模式'),
                  value: status ? status.gatewayMode || (status.gatewayEnabled ? 'temporary' : 'disabled') : 'disabled',
                  disabled: busy || !status,
                  onChange: (event) => changeGatewayMode(event.target.value),
                },
                React.createElement('option', { value: 'disabled' }, tr('关闭')),
                React.createElement('option', { value: 'temporary' }, tr('临时开启')),
                React.createElement('option', { value: 'persistent' }, tr('常驻开启'))),
              )),
            status && status.gatewayId ? React.createElement('div', { style: { ...styles.muted, marginTop: 12, overflowWrap: 'anywhere' } },
              status.gatewayName) : null),
          React.createElement('section', { style: styles.card },
            React.createElement('div', { style: { display: 'flex', justifyContent: 'space-between', gap: 14, alignItems: 'center' } },
              React.createElement('div', null,
                React.createElement('strong', null, tr('向模型提供手机连接器')),
                React.createElement('div', { style: { ...styles.muted, marginTop: 4 } }, tr('关闭后不再向后续模型请求提供连接器说明和 phone_* 工具，模型将无法调用手机连接器。聊天、配对和文件传输不受影响，设备授权保留。已发送的上下文不会自动删除。'))),
              React.createElement('label', { style: { ...styles.switch, opacity: busy || !status ? .55 : 1 } },
                React.createElement('input', { type: 'checkbox', role: 'switch',
                  'aria-label': tr('向模型提供手机连接器'), 'aria-checked': !!status?.phoneContextEnabled,
                  checked: !!status?.phoneContextEnabled,
                  disabled: busy || typeof status?.phoneContextEnabled !== 'boolean',
                  onChange: togglePhoneContext, style: styles.switchInput }),
                React.createElement('span', { style: { ...styles.switchTrack, background: status?.phoneContextEnabled ? colors.success : colors.muted } }),
                React.createElement('span', { style: { ...styles.switchKnob, left: status?.phoneContextEnabled ? 21 : 3 } })))),
          React.createElement('section', { style: styles.card },
            React.createElement('div', { style: { display: 'flex', justifyContent: 'space-between', gap: 14, alignItems: 'center' } },
              React.createElement('div', null,
                React.createElement('strong', null, tr('设备鉴权')),
                React.createElement('div', { style: { ...styles.muted, marginTop: 4 } }, status && status.requireAuth ? tr('已开启，仅允许可信设备连接') : tr('已关闭，仅影响本机 Debug 入口'))),
              React.createElement('label', { style: { ...styles.switch, opacity: busy || !status ? .55 : 1 }, title: status && status.requireAuth ? tr('关闭设备鉴权') : tr('开启设备鉴权') },
                React.createElement('input', {
                  type: 'checkbox',
                  role: 'switch',
                  'aria-label': tr('设备鉴权'),
                  'aria-checked': !!(status && status.requireAuth),
                  checked: !!(status && status.requireAuth),
                  disabled: busy || !status,
                  onChange: toggleAuth,
                  style: styles.switchInput,
                }),
                React.createElement('span', { style: { ...styles.switchTrack, background: status && status.requireAuth ? colors.success : colors.danger } }),
                React.createElement('span', { style: { ...styles.switchKnob, left: status && status.requireAuth ? 21 : 3 } }))),
            status && !status.requireAuth
              ? React.createElement('p', { style: { ...styles.error, margin: '12px 0 0' } }, tr('Debug 模式：本机 DSH 入口将跳过设备凭证校验；独立局域网入口仍强制鉴权。'))
              : null),
          // 左侧栏入口：总开关 + 两个子开关（底部入口 / 上方插件区）。鲸尾定制，仅中文界面显示。
          uiLanguage.locale === 'zh' && (
          // 总开关关闭时子区块整体隐藏，两个入口一并隐藏；子开关状态保留。
          React.createElement('section', { style: styles.card },
            React.createElement('div', { style: { display: 'flex', justifyContent: 'space-between', gap: 14, alignItems: 'center', cursor: 'pointer' },
              onClick: () => setEntrySubOpen((value) => !value),
              role: 'button', tabIndex: 0, 'aria-expanded': entrySubOpen,
              onKeyDown: (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setEntrySubOpen((value) => !value) } } },
              React.createElement('div', null,
                React.createElement('strong', null, '左侧栏显示入口'),
                React.createElement('div', { style: { ...styles.muted, marginTop: 4 } }, entryMasterOn
                  ? '在 Harness 左侧栏显示鲸尾网关入口；点击本行可折叠下方子设置。'
                  : '侧边栏入口已全部隐藏；下方子开关的状态会保留，重新开启后按原样恢复。')),
              React.createElement('span', { style: { display: 'inline-flex', alignItems: 'center', gap: 10, flexShrink: 0 } },
                React.createElement('svg', { width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
                  strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true,
                  style: { color: colors.muted, transform: entrySubOpen ? 'rotate(180deg)' : 'none', transition: 'transform .18s ease' } },
                  React.createElement('path', { d: 'M6 9l6 6 6-6' })),
                React.createElement('label', { style: { ...styles.switch, opacity: sidebarBusy ? .55 : 1 }, title: entryMasterOn ? '隐藏全部侧边栏入口' : '显示侧边栏入口', onClick: (event) => event.stopPropagation() },
                  React.createElement('input', {
                    type: 'checkbox',
                    role: 'switch',
                    'aria-label': '左侧栏显示入口',
                    'aria-checked': entryMasterOn,
                    checked: entryMasterOn,
                    disabled: sidebarBusy,
                    onChange: toggleEntryMaster,
                    style: styles.switchInput,
                  }),
                  React.createElement('span', { style: { ...styles.switchTrack, background: entryMasterOn ? colors.success : colors.muted } }),
                  React.createElement('span', { style: { ...styles.switchKnob, left: entryMasterOn ? 21 : 3 } })))),
            entryMasterOn && entrySubOpen ? React.createElement('div', { role: 'group', 'aria-label': '侧边栏入口位置', style: { marginLeft: 2, paddingLeft: 14, borderLeft: `2px solid ${colors.border}`, marginTop: 14, display: 'flex', flexDirection: 'column', gap: 14 } },
              React.createElement('div', { style: { display: 'flex', justifyContent: 'space-between', gap: 14, alignItems: 'center' } },
                React.createElement('div', { style: { minWidth: 0 } },
                  React.createElement('div', { style: { fontSize: 13, fontWeight: 550 } }, '左侧栏上方插件区'),
                  React.createElement('div', { style: { ...styles.muted, marginTop: 2 } }, pluginsAreaOn
                    ? '侧边栏上方插件区显示「鲸尾网关助手」图标，点击打开同一个管理面板。'
                    : '已隐藏；开启后侧边栏上方插件区显示「鲸尾网关助手」图标。')),
                React.createElement('label', { style: { ...styles.switch, opacity: sidebarBusy ? .55 : 1 }, title: pluginsAreaOn ? '隐藏插件区入口' : '显示插件区入口' },
                  React.createElement('input', {
                    type: 'checkbox',
                    role: 'switch',
                    'aria-label': '左侧栏上方插件区',
                    'aria-checked': pluginsAreaOn,
                    checked: pluginsAreaOn,
                    disabled: sidebarBusy,
                    onChange: togglePluginsAreaEntry,
                    style: styles.switchInput,
                  }),
                  React.createElement('span', { style: { ...styles.switchTrack, background: pluginsAreaOn ? colors.success : colors.muted } }),
                  React.createElement('span', { style: { ...styles.switchKnob, left: pluginsAreaOn ? 21 : 3 } }))),
              React.createElement('div', { style: { display: 'flex', justifyContent: 'space-between', gap: 14, alignItems: 'center' } },
                React.createElement('div', { style: { minWidth: 0 } },
                  React.createElement('div', { style: { fontSize: 13, fontWeight: 550 } }, '侧边栏底部入口'),
                  React.createElement('div', { style: { ...styles.muted, marginTop: 2 } }, sidebarOn
                    ? '侧边栏底部显示「鲸尾网关助手」按钮。'
                    : '已隐藏；开启后侧边栏底部显示「鲸尾网关助手」按钮。')),
                React.createElement('label', { style: { ...styles.switch, opacity: sidebarBusy ? .55 : 1 }, title: sidebarOn ? '隐藏底部入口' : '显示底部入口' },
                  React.createElement('input', {
                    type: 'checkbox',
                    role: 'switch',
                    'aria-label': '侧边栏底部入口',
                    'aria-checked': sidebarOn,
                    checked: sidebarOn,
                    disabled: sidebarBusy,
                    onChange: toggleSidebarEntry,
                    style: styles.switchInput,
                  }),
                  React.createElement('span', { style: { ...styles.switchTrack, background: sidebarOn ? colors.success : colors.muted } }),
                  React.createElement('span', { style: { ...styles.switchKnob, left: sidebarOn ? 21 : 3 } })))) : null) || null),
          // 配对模块显示：折叠头 + App/小程序两个子开关（默认折叠）。鲸尾定制，仅中文界面显示。
          uiLanguage.locale === 'zh' && (
          React.createElement('section', { style: styles.card },
            React.createElement('div', { style: { display: 'flex', justifyContent: 'space-between', gap: 14, alignItems: 'center', cursor: 'pointer' },
              onClick: () => setPairingSubOpen((value) => !value),
              role: 'button', tabIndex: 0, 'aria-expanded': pairingSubOpen,
              onKeyDown: (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setPairingSubOpen((value) => !value) } } },
              React.createElement('div', null,
                React.createElement('strong', null, '配对模块显示'),
                React.createElement('div', { style: { ...styles.muted, marginTop: 4 } }, '连接与配对显示下方两个配对模块；点击本行可折叠子设置。')),
              React.createElement('svg', { width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
                strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true,
                style: { flexShrink: 0, color: colors.muted, transform: pairingSubOpen ? 'rotate(180deg)' : 'none', transition: 'transform .18s ease' } },
                React.createElement('path', { d: 'M6 9l6 6 6-6' }))),
            pairingSubOpen ? React.createElement('div', { role: 'group', 'aria-label': '配对模块', style: { marginLeft: 2, paddingLeft: 14, borderLeft: `2px solid ${colors.border}`, marginTop: 14, display: 'flex', flexDirection: 'column', gap: 14 } },
              React.createElement('div', { style: { display: 'flex', justifyContent: 'space-between', gap: 14, alignItems: 'center' } },
                React.createElement('div', { style: { minWidth: 0 } },
                  React.createElement('div', { style: { fontSize: 13, fontWeight: 550 } }, 'App 配对模块'),
                  React.createElement('div', { style: { ...styles.muted, marginTop: 2 } }, appModuleOn
                    ? '显示「DSH App（推荐）」直连模块与生成二维码入口。'
                    : '已隐藏；开启后恢复显示。')),
                React.createElement('label', { style: { ...styles.switch, opacity: sidebarBusy ? .55 : 1 }, title: appModuleOn ? '隐藏 App 模块' : '显示 App 模块' },
                  React.createElement('input', {
                    type: 'checkbox',
                    role: 'switch',
                    'aria-label': 'App 配对模块',
                    'aria-checked': appModuleOn,
                    checked: appModuleOn,
                    disabled: sidebarBusy,
                    onChange: toggleAppModule,
                    style: styles.switchInput,
                  }),
                  React.createElement('span', { style: { ...styles.switchTrack, background: appModuleOn ? colors.success : colors.muted } }),
                  React.createElement('span', { style: { ...styles.switchKnob, left: appModuleOn ? 21 : 3 } }))),
              React.createElement('div', { style: { display: 'flex', justifyContent: 'space-between', gap: 14, alignItems: 'center' } },
                React.createElement('div', { style: { minWidth: 0 } },
                  React.createElement('div', { style: { fontSize: 13, fontWeight: 550 } }, '小程序配对模块'),
                  React.createElement('div', { style: { ...styles.muted, marginTop: 2 } }, miniModuleOn
                    ? '显示「小程序连接（备用）」模块与生成二维码入口。'
                    : '已隐藏；开启后恢复显示。')),
                React.createElement('label', { style: { ...styles.switch, opacity: sidebarBusy ? .55 : 1 }, title: miniModuleOn ? '隐藏小程序模块' : '显示小程序模块' },
                  React.createElement('input', {
                    type: 'checkbox',
                    role: 'switch',
                    'aria-label': '小程序配对模块',
                    'aria-checked': miniModuleOn,
                    checked: miniModuleOn,
                    disabled: sidebarBusy,
                    onChange: toggleMiniModule,
                    style: styles.switchInput,
                  }),
                  React.createElement('span', { style: { ...styles.switchTrack, background: miniModuleOn ? colors.success : colors.muted } }),
                  React.createElement('span', { style: { ...styles.switchKnob, left: miniModuleOn ? 21 : 3 } })))) : null) || null),
          React.createElement('section', { style: styles.card },
            React.createElement('div', { style: { display: 'flex', justifyContent: 'space-between', gap: 14, alignItems: 'flex-start' } },
              React.createElement('div', null,
                React.createElement('strong', null, tr('插件在线更新')),
                React.createElement('div', { style: { ...styles.muted, marginTop: 4 } }, updateChecking
                  ? tr('正在检查 npm 最新版本…')
                  : updateInfo
                    ? tr('当前版本') + ` v${updateInfo.currentVersion} · ` + tr('npm 最新') + ` v${updateInfo.latestVersion}`
                    : tr('暂时无法获取版本信息')),
                updateInfo?.updateAvailable
                  ? React.createElement('div', { style: { marginTop: 6, color: colors.success, fontWeight: 600 } }, tr('发现新版本，可直接升级安装。'))
                  : null,
                updateInfo && !updateInfo.updateAvailable
                  ? React.createElement('div', { style: { marginTop: 6, color: colors.success } }, tr('当前已是最新版本。'))
                  : null,
                updateNotice
                  ? React.createElement('div', { style: { ...styles.muted, marginTop: 6, overflowWrap: 'anywhere' }, role: 'status' }, updateNotice)
                  : null,
                updateError
                  ? React.createElement('div', { style: { ...styles.muted, marginTop: 6, color: colors.danger, overflowWrap: 'anywhere' }, role: 'status' }, tr('检查失败：') + updateError)
                  : null),
              React.createElement('div', { style: { display: 'flex', flexDirection: 'column', gap: 8, minWidth: 100 } },
                React.createElement('button', {
                  type: 'button',
                  style: { ...styles.button, ...styles.primary, opacity: updateBusy || !updateInfo?.updateAvailable ? .55 : 1 },
                  disabled: updateBusy || updateChecking || !updateInfo?.updateAvailable,
                  onClick: upgradePlugin,
                }, updateBusy ? tr('正在升级…') : tr('立即升级')),
                React.createElement('button', {
                  type: 'button',
                  style: styles.button,
                  disabled: updateChecking || updateBusy,
                  onClick: checkForPluginUpdate,
                }, updateChecking ? tr('检查中…') : tr('重新检查'))))),
          ),
          React.createElement('div', { hidden: activeSection !== 'network' },
            React.createElement(ServerNetworkDiagnostics, null)),
          React.createElement('div', { hidden: activeSection !== 'pairing' },
          React.createElement(ConnectionChoiceGuide, { status, currentUrl: publicUrl, disabled: busy || connectionBusy,
            onManual: () => {
              const settings = document.getElementById('mgw-manual-route')
              settings?.focus()
              settings?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' })
            },
            onChoose: async (route, scene, address) => {
              if (!await choosePairingRoute(route, route === 'tailscale' ? { tailscaleUrl: address || '' } : {})) return false
              if (address !== undefined) setPublicUrl(address)
              return true
            } }),
          status?.webrtc ? React.createElement('section', { style: styles.card, 'aria-label': tr('WebRTC 直连（实验）') },
            React.createElement('strong', null, tr('P2P 优先（实验）')),
            React.createElement('p', { style: styles.muted }, webrtcSwitchedOff(status)
              ? tr('已关闭，当前只使用 WebSocket。开关独立保存，切换连接方式不会改变它。')
              : status.webrtc.runtime === 'loading' ? tr('正在准备直连组件…')
              : status.webrtc.runtime !== 'available' ? tr('RTC 组件不可用，当前使用 WebSocket。')
              : tr('已启用：先尝试 P2P 直连，失败时使用 WebSocket。需要支持此能力的客户端。')),
            // 持久化开关：独立于「连接方式」保存，切换线路不会把它关掉。
            React.createElement('label', { style: { display: 'flex', alignItems: 'center', gap: 10, marginTop: 10, cursor: busy ? 'default' : 'pointer' } },
              React.createElement('span', { style: { ...styles.switch, opacity: busy ? .55 : 1 } },
                React.createElement('input', {
                  type: 'checkbox', role: 'switch',
                  checked: !webrtcSwitchedOff(status),
                  disabled: busy,
                  'aria-label': tr('P2P 传输开关'),
                  style: styles.switchInput,
                  onChange: (event) => setWebrtcEnabled(event.target.checked),
                }),
                React.createElement('span', { style: { ...styles.switchTrack, background: webrtcSwitchedOff(status) ? colors.muted : colors.success } }),
                React.createElement('span', { style: { ...styles.switchKnob, left: webrtcSwitchedOff(status) ? 3 : 21 } })),
              React.createElement('span', null, tr('P2P 传输（WebRTC）'))),
            status.webrtc.pending > 0 ? React.createElement('div', { style: styles.muted, role: 'status' }, tr('正在尝试直连')) : null,
            (status.webrtc.paths || []).map(group => React.createElement('div', { key: group.traceId, style: { ...styles.muted, color: colors.success } },
              ['control', 'conversation'].map(channel => `${channel === 'control' ? tr('控制通道') : tr('会话通道')}：${
                ({ lan: tr('直连 LAN'), p2p: tr('直连 P2P'), turn: tr('TURN 中继') })[group.channels[channel]?.path] || tr('WebRTC，路径待确认')
              }`).join(' · ')))) : null,
          React.createElement('section', { style: styles.card },
            React.createElement('div', { id: 'mgw-manual-route', tabIndex: -1 },
            React.createElement('div', { className: 'mgw-setting-row' },
            React.createElement('div', { style: { position: 'relative', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }, onMouseLeave: () => setConnectionHelpOpen(false) },
              React.createElement('h3', { className: 'mgw-section-title', style: { marginBottom: 0 } }, tr('连接方案')),
              React.createElement('button', {
                type: 'button',
                style: styles.helpButton,
                'aria-label': tr('连接方式说明与场景建议'),
                'aria-expanded': connectionHelpOpen,
                'aria-describedby': connectionHelpOpen ? 'mgw-route-help' : undefined,
                onMouseEnter: () => setConnectionHelpOpen(true),
                onFocus: () => setConnectionHelpOpen(true),
                onBlur: () => setConnectionHelpOpen(false),
                onClick: () => setConnectionHelpOpen(true),
                onKeyDown: (event) => { if (event.key === 'Escape') setConnectionHelpOpen(false) },
              }, '?'),
              connectionHelpOpen ? React.createElement('div', { id: 'mgw-route-help', role: 'tooltip', style: styles.helpBubble },
                React.createElement('strong', null, tr('怎么选连接方式')),
                helpLine(tr('局域网直连'), tr('手机与 DSH 在同一个可互访的局域网，使用 ws:// 私有地址；离开该网络就无法直连。')),
                helpLine(tr('Cloudflare Channel（命名 Tunnel）'), tr('PC 主动连接 Cloudflare，外网用固定域名的 wss://；需要 Cloudflare 账户和域名。')),
                helpLine('Quick Channel（Quick Tunnel）', tr('无需账户或域名，Cloudflare 分配临时 wss:// 地址；隧道重建后地址可能变化。')),
                helpLine('Tailscale', tr('选择“Tailscale 私有网络”可检测本机地址，或填写主机的 100.x 私有地址。')),
                helpLine('P2P', tr('P2P 仍需要一个手机可访问的配对入口，不保证比 WebSocket 更快。')),
                helpLine(tr('公网服务器连接'), tr('DSH 运行在有固定公网 IPv4 的 Linux 服务器上，配置公网入口后用 wss:// 公网 IP 连接。')),
                React.createElement('div', { style: { borderTop: `1px solid ${colors.border}`, marginTop: 10, paddingTop: 8 } },
                  React.createElement('strong', null, tr('结合当前环境')),
                  React.createElement('div', { style: { color: colors.muted, marginTop: 4 } }, advice.detected),
                  React.createElement('div', { style: { marginTop: 6 } }, advice.local),
                  React.createElement('div', { style: { marginTop: 6 } }, advice.remote),
                  React.createElement('div', { style: { color: colors.muted, marginTop: 6 } }, tr('面板无法判断手机当前网络；请按手机所在位置选择，提示不会替你修改选择。'))))
                : null),
            React.createElement('div', { style: { display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px 14px', maxWidth: '100%' } },
            React.createElement(GatewaySelect, { style: styles.input, value: pairingRoute, onChange: (event) => choosePairingRoute(event.target.value), disabled: !status || busy || connectionBusy || tailscaleDetecting, 'aria-label': tr('连接方案') },
              React.createElement('option', { value: 'auto' }, tr('自动选择（公网优先，局域网兜底）')),
              lanPairingUrl(status) || pairingRoute === 'lan'
                ? React.createElement('option', { value: 'lan', disabled: !lanPairingUrl(status) }, lanPairingUrl(status)
                  ? tr('局域网直连')
                  : tr('局域网直连 · 当前不可用'))
                : null,
              React.createElement('option', {
                value: 'p2p',
                // 只看组件能力：传输开关是独立持久化的，不能因为开关关着就把选项灰掉。
                disabled: !webrtcRuntimeReady(status),
              }, !webrtcRuntimeReady(status)
                ? (status?.webrtc?.runtime === 'loading'
                    ? tr('公网入口 + 优先 P2P（正在加载组件）')
                    : tr('公网入口 + 优先 P2P（组件不可用）'))
                : webrtcSwitchedOff(status)
                  ? tr('公网入口 + 优先 P2P（P2P 开关已关闭）')
                  : tr('公网入口 + 优先 P2P（实验）')),
              status?.cloudflare?.supported ? React.createElement('option', { value: 'cloudflare' }, tr('Cloudflare 外网')) : null,
              React.createElement('option', { value: 'tailscale' }, status?.tailscale?.serveUrl ? tr('Tailscale 内嵌公网（已连接）') : tr('Tailscale 内嵌公网 / 私有网络')),
              React.createElement('option', { value: 'easytier' }, status?.easytier?.state === 'running' ? tr('EasyTier 私有网络（已连接）') : tr('EasyTier 私有网络')),
              React.createElement('option', { value: 'custom' }, tr('公网或其他手动地址')))))),
            React.createElement(ConnectionPlanSummary, { plan: connectionPlan }),
            connectionNotice ? React.createElement('p', { style: styles.muted, role: 'status' }, connectionNotice) : null,
            pairingRoute === 'p2p' ? React.createElement('p', { style: styles.muted },
              tr('优先点对点传输，无法直连时使用配对地址连接。配对与协商仍需可达入口；可复用已有公网地址或 Tunnel，局域网地址仅限同网使用。')) : null,
            pairingRoute === 'tailscale' && uiLanguage.locale === 'zh'
                    ? (() => {
                        const ts = status?.tailscale || {}
                        const node = ts.node || ts.serve || {}
                        const backend = String(node.backendState || 'disabled')
                        const running = backend === 'Running'
                        const needAuth = !running && !!node.loginUrl
                        const host = node.hostname || 'dsh-gateway'
                        const dot = running ? '#22c55e' : (needAuth ? '#f59e0b' : '#9ca3af')
                        const title = running ? '已连接' : (needAuth ? '等待授权' : (backend === 'Starting' ? '启动中' : '未启动'))
                        return React.createElement('div', { style: { margin: '0 0 12px', padding: 12, borderRadius: 12, border: '1px solid ' + colors.border, background: colors.card, display: 'flex', flexDirection: 'column', gap: 10 } },
                          React.createElement('div', { style: { display: 'flex', alignItems: 'center', gap: 8 } },
                            React.createElement('span', { style: { width: 8, height: 8, borderRadius: 4, background: dot, display: 'inline-block' } }),
                            React.createElement('strong', { style: { fontSize: 13 } }, 'Tailscale 内嵌隧道'),
                            React.createElement('span', { style: { marginLeft: 'auto', fontSize: 12, color: colors.muted } }, title)),
                          React.createElement('div', { style: { fontSize: 12, color: colors.muted, wordBreak: 'break-all', lineHeight: 1.6 } },
                            running ? (ts.serveUrl || node.dnsName || '已连接') : (needAuth ? '需要一次浏览器授权，或直接填写 Auth Key 免登录。' : (node.error || '点击「启动隧道」创建内嵌节点。'))),
                          React.createElement('div', { style: { display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' } },
                            needAuth ? React.createElement('button', { type: 'button', style: { ...styles.button, ...styles.primary, width: 'auto', flex: '0 0 auto', minWidth: 96 }, onClick: () => window.open(node.loginUrl || '/mgw/tailscale/login', '_blank', 'noopener') }, '去授权') : null,
                            React.createElement('button', { type: 'button', style: { ...styles.button, ...styles.primary, width: 'auto', flex: '0 0 auto', minWidth: 96 }, onClick: async () => { try { setBusy(true); await request('/mgw/tailscale', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'start' }) }); setStatus(await request('/mgw/status')) } catch (cause) { setError(cause.message) } finally { setBusy(false) } } }, running ? '重新连接' : '启动隧道'),
                            React.createElement('button', { type: 'button', style: { ...styles.button, width: 'auto', flex: '0 0 auto', minWidth: 96 }, onClick: async () => { try { setBusy(true); await request('/mgw/tailscale', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'stop' }) }); setStatus(await request('/mgw/status')) } catch (cause) { setError(cause.message) } finally { setBusy(false) } } }, '停止')),
                          React.createElement('div', { style: { display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' } },
                            React.createElement('span', { style: { fontSize: 12, color: colors.muted, minWidth: 52 } }, '节点名'),
                            React.createElement('input', { id: 'mgw-ts-hostname', style: { ...styles.input, flex: '1 1 0%', minWidth: 0, height: 34, margin: 0, marginBottom: 0, boxSizing: 'border-box', padding: '0 10px' }, defaultValue: host, placeholder: 'dsh-gateway-win' }),
                            React.createElement('button', { type: 'button', style: { ...styles.button, width: 110, flex: '0 0 110px', minWidth: 0, height: 34, padding: 0, lineHeight: '34px', textAlign: 'center', boxSizing: 'border-box', margin: 0 }, onClick: async () => { try { setBusy(true); const el = document.getElementById('mgw-ts-hostname'); const value = el && typeof el.value === 'string' ? el.value.trim() : ''; await request('/mgw/tailscale/hostname', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ hostname: value }) }); setStatus(await request('/mgw/status')) } catch (cause) { setError(cause.message) } finally { setBusy(false) } } }, '保存节点名')),
                          React.createElement('div', { style: { display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' } },
                            React.createElement('span', { style: { fontSize: 12, color: colors.muted, minWidth: 52 } }, 'Auth Key'),
                            React.createElement('input', { id: 'mgw-ts-authkey', style: { ...styles.input, flex: '1 1 0%', minWidth: 0, height: 34, margin: 0, marginBottom: 0, boxSizing: 'border-box', padding: '0 10px' }, placeholder: 'tskey-auth-…（可选）' }),
                            React.createElement('button', { type: 'button', style: { ...styles.button, width: 110, flex: '0 0 110px', minWidth: 0, height: 34, padding: 0, lineHeight: '34px', textAlign: 'center', boxSizing: 'border-box', margin: 0 }, onClick: async () => { try { setBusy(true); const el = document.getElementById('mgw-ts-authkey'); const authKey = el && typeof el.value === 'string' ? el.value.trim() : ''; if (!authKey) { setError('请先填写 Auth Key'); return } await request('/mgw/tailscale', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'start', authKey }) }); setStatus(await request('/mgw/status')) } catch (cause) { setError(cause.message) } finally { setBusy(false) } } }, '用 Key 连接')))
                      })()
                    : null,
            pairingRoute === 'easytier'
              ? (() => {
                  const et = status?.easytier || {}
                  const running = et.state === 'running'
                  const failed = et.state === 'failed'
                  const starting = et.state === 'starting'
                  const dot = running ? '#22c55e' : (failed ? '#ef4444' : (starting ? '#f59e0b' : '#9ca3af'))
                  const title = running ? '已连接' : failed ? '启动失败' : starting ? '启动中' : '未启动'
                  const detail = running
                    ? (et.wsUrl || et.ipv4 || '已连接')
                    : (et.error || tr('填好下面的网络名称与虚拟 IPv4 后点「保存并启动」。'))
                  const call = async (body) => {
                    try {
                      setBusy(true)
                      const data = await request('/mgw/easytier', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
                      setStatus(current => ({ ...(current || {}), easytier: data }))
                    } catch (cause) { setError(cause.message) } finally { setBusy(false) }
                  }
                  const field = (label, value, onChange, placeholder, type) => React.createElement('label', {
                    style: { display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: colors.muted },
                  }, label,
                    React.createElement('input', {
                      style: { ...styles.input, fontSize: 13, padding: '8px 10px' },
                      type: type || 'text',
                      value,
                      placeholder,
                      spellCheck: false,
                      disabled: busy,
                      onChange: (event) => onChange(event.target.value),
                    }))
                  const saveAndStart = () => call({
                    hostname: et.hostname || '',
                    networkName: etNetwork,
                    networkSecret: etSecret,
                    ipv4: etIpv4,
                    peers: etPeers,
                    action: 'start',
                  })
                  return React.createElement('div', { style: { margin: '0 0 12px', padding: 12, borderRadius: 12, border: '1px solid ' + colors.border, background: colors.card, display: 'flex', flexDirection: 'column', gap: 10 } },
                    React.createElement('div', { style: { display: 'flex', alignItems: 'center', gap: 8 } },
                      React.createElement('span', { style: { width: 8, height: 8, borderRadius: 4, background: dot, display: 'inline-block' } }),
                      React.createElement('strong', { style: { fontSize: 13 } }, tr('EasyTier 内嵌节点')),
                      React.createElement('span', { style: { marginLeft: 'auto', fontSize: 12, color: colors.muted } }, title)),
                    React.createElement('div', { style: { fontSize: 12, color: colors.muted, wordBreak: 'break-all', lineHeight: 1.6 } }, detail),
                    React.createElement('div', { style: { fontSize: 12, color: colors.muted } },
                      tr('网络') + '：' + (et.networkName || tr('（未设置）')) + '　' + tr('虚拟 IP') + '：' + (et.ipv4 || tr('（未分配）')) + '　' + tr('对端') + '：' + String(et.peerCount || 0)),
                    et.loopbackReady === false
                      ? React.createElement('div', { style: { fontSize: 12, color: colors.danger } }, tr('局域网监听地址不是 0.0.0.0/127.0.0.1，EasyTier 无法把入站连接转给网关，请先在基本设置里改回 0.0.0.0。'))
                      : null,
                    React.createElement('div', { style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' } },
                      React.createElement('button', {
                        type: 'button',
                        style: { ...styles.button, width: 'auto', flex: '0 0 auto', minWidth: 96 },
                        disabled: busy,
                        onClick: () => {
                          const suggestion = et.suggested || {}
                          if (suggestion.networkName) setEtNetwork(suggestion.networkName)
                          if (suggestion.ipv4) setEtIpv4(suggestion.ipv4)
                          // 已经有密钥就保留：随便换密钥会把已经配好的手机踢下线。
                          if (etSecret.length === 0 && !et.secretSet && suggestion.networkSecret) {
                            setEtSecret(suggestion.networkSecret)
                          }
                          setEtPeers(suggestion.peers || '')
                        },
                      }, tr('自动填写')),
                      React.createElement('span', { style: { fontSize: 12, color: colors.muted } },
                        tr('节点名') + '：' + (et.hostname || tr('（自动）')))),
                    // 同网络多主机提示：虚拟 IP 撞号不会报错，只会表现为「时通时不通」，
                    // 所以必须在填的时候就讲清楚（手机端固定 .2，主机各自用不同的值）。
                    React.createElement('div', { style: { fontSize: 11, color: colors.muted, marginBottom: 6 } },
                      tr('同一个 EasyTier 网络下，每台主机的虚拟 IPv4 必须不同（例如 .1 / .3 / .4…，避开手机用的 .2 和中继用的 .254）；' +
                        '网络名称与密钥保持完全一致，这些主机会出现在同一张虚拟网里，手机对端数随之累加。')),
                    React.createElement('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 } },
                      field(tr('网络名称'), etNetwork, setEtNetwork, 'dsh-easytier'),
                      field(tr('虚拟 IPv4'), etIpv4, setEtIpv4, '10.144.144.1'),
                      React.createElement('label', {
                        style: { display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: colors.muted },
                      }, tr('网络密钥'),
                        // 眼睛按钮嵌在输入框内部右侧（absolute 定位），不再单独占一列，
                        // 这样输入框宽度和上面的「网络名称 / 虚拟 IPv4」对齐。
                        React.createElement('div', { style: { position: 'relative', display: 'flex', alignItems: 'center' } },
                          React.createElement('input', {
                            style: { ...styles.input, fontSize: 13, padding: '8px 38px 8px 10px', width: '100%', minWidth: 0, boxSizing: 'border-box' },
                            type: etSecretVisible ? 'text' : 'password',
                            value: etSecret,
                            placeholder: et.secretSet && etSecret.length === 0
                              ? tr('已保存（在本机打开面板可查看）')
                              : tr('与手机端一致'),
                            spellCheck: false,
                            autoComplete: 'off',
                            disabled: busy,
                            onChange: (event) => setEtSecret(event.target.value),
                          }),
                          React.createElement('button', {
                            type: 'button',
                            'aria-label': etSecretVisible ? tr('隐藏网络密钥') : tr('显示网络密钥'),
                            title: etSecretVisible ? tr('隐藏网络密钥') : tr('显示网络密钥'),
                            // 密钥为空时（跨机器打开面板，接口不下发密钥）点击也看不到内容，
                            // 这里直接禁用并给出说明，避免「点了没反应」的错觉。
                            disabled: busy || etSecret.length === 0,
                            onClick: () => setEtSecretVisible((visible) => !visible),
                            style: {
                              position: 'absolute', right: 4, top: '50%', transform: 'translateY(-50%)',
                              display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                              width: 28, height: 28, padding: 0, margin: 0,
                              border: 'none', borderRadius: 6, background: 'transparent',
                              color: colors.muted, cursor: etSecret.length === 0 ? 'default' : 'pointer',
                              opacity: etSecret.length === 0 ? 0.4 : 1,
                            },
                          }, React.createElement('svg', {
                            width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none',
                            stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round',
                            'aria-hidden': true,
                          },
                            etSecretVisible
                              // 睁眼：能看见内容，点一下隐藏
                              ? React.createElement('g', null,
                                React.createElement('path', { d: 'M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z' }),
                                React.createElement('circle', { cx: 12, cy: 12, r: 2.8 }))
                              // 闭眼：内容已隐藏，点一下显示
                              : React.createElement('g', null,
                                React.createElement('path', { d: 'M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z' }),
                                React.createElement('circle', { cx: 12, cy: 12, r: 2.8 }),
                                React.createElement('path', { d: 'M4 20L20 4' })))))),
                      field(tr('对端节点'), etPeers, setEtPeers, tr('可留空：用默认公共节点'))),
                    React.createElement('div', { style: { display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' } },
                      React.createElement('button', { type: 'button', style: { ...styles.button, ...styles.primary, width: 'auto', flex: '0 0 auto', minWidth: 96 }, disabled: busy, onClick: saveAndStart }, running ? tr('保存并重连') : tr('保存并启动')),
                      React.createElement('button', { type: 'button', style: { ...styles.button, width: 'auto', flex: '0 0 auto', minWidth: 96 }, disabled: busy, onClick: () => call({ action: 'stop' }) }, tr('停止'))),
                    React.createElement('div', { style: { fontSize: 12, color: colors.muted, lineHeight: 1.6 } },
                      tr('EasyTier 以 --no-tun 内核节点运行，不需要管理员权限；手机需要加入同一个 EasyTier 网络才能连上这条线路。')))
                })()
              : null,
            React.createElement('label', { style: styles.label, htmlFor: 'mgw-pairing-url' }, pairingRoute === 'tailscale' ? tr('主机的 Tailscale IP 或 ws:// 地址')
              : pairingRoute === 'easytier' ? tr('主机的 EasyTier 地址（ws://虚拟IP:端口/ws/mobile）')
                : tr('配对入口地址（手机需能访问）')),
            React.createElement('input', { id: 'mgw-pairing-url', style: styles.input, value: publicUrl, disabled: connectionBusy || tailscaleDetecting || busy, onChange: (event) => {
              if (pairingRouteRef.current === 'tailscale') { tailscaleDirtyRef.current = true; setConnectionNotice(''); setQr(null) }
              else if (pairingRouteRef.current === 'p2p') { p2pAddressDirtyRef.current = true; markP2pDirty() }
              else if (pairingRouteRef.current !== 'custom') void choosePairingRoute('custom')
              setPublicUrl(event.target.value)
            }, placeholder: pairingRoute === 'tailscale' ? '100.x.x.x'
              : pairingRoute === 'easytier' ? 'ws://10.126.126.1:3081/ws/mobile'
                : tr('ws://主机IP:3081/ws/mobile 或 wss://域名/ws/mobile'), spellCheck: false }),
            pairingRoute === 'tailscale' ? React.createElement('div', { className: 'mgw-tailscale-guide' },
              React.createElement('p', { style: styles.muted }, tr('这里填写运行 DSH 网关的电脑或服务器地址，不是手机的地址。两端需登录同一 tailnet，并允许访问网关端口。')),
              React.createElement('p', { style: styles.muted, role: 'status' }, tailscaleDetecting ? (tailscaleSavingDetected ? tr('已检测到主机地址，正在自动填入并保存…') : tr('正在检测主机 Tailscale 地址…')) : tailscaleDetectionNotice || (status?.tailscale?.urls?.length
                ? tr('点击“重新检测”会自动填入并保存检测到的主机地址。')
                : tr('未检测到可直接使用的 Tailscale 网卡入口。可从主机 Tailscale 应用复制 IP，或运行 tailscale ip -4，然后手动填写。'))),
              status?.tailscale?.addresses?.length && !status?.tailscale?.urls?.length
                ? React.createElement('p', { style: styles.muted }, tr('已发现私有地址，但网关局域网服务尚未监听该接口；请检查基本设置中的监听地址与端口。')) : null,
              React.createElement('p', { style: styles.muted }, tr('手动修改地址后，生成二维码时会自动保存。')),
              React.createElement('div', { className: 'mgw-wizard-actions' },
                React.createElement('button', { type: 'button', style: styles.button, disabled: busy || connectionBusy || tailscaleDetecting, 'aria-busy': tailscaleDetecting, onClick: detectTailscale },
                  React.createElement(ActionLabel, { busy: tailscaleDetecting }, tailscaleSavingDetected ? tr('正在自动保存…') : tailscaleDetecting ? tr('正在检测…') : tr('重新检测'))))) : null,
                  pairingRoute === 'p2p' ? React.createElement(React.Fragment, null, React.createElement('details', { className: 'mgw-advanced-connection' },
              React.createElement('summary', null, tr('高级设置 · STUN')),
              React.createElement('label', { style: styles.label, htmlFor: 'mgw-p2p-stun' }, tr('STUN 服务')),
              React.createElement('textarea', { id: 'mgw-p2p-stun', style: { ...styles.input, minHeight: 70, resize: 'vertical' },
                value: p2pStunText, disabled: connectionBusy, placeholder: tr('每行一个 stun: 地址'), spellCheck: false,
                onChange: event => { setP2pStunText(event.target.value); markP2pDirty() } }),
              React.createElement('p', { style: styles.muted }, tr('默认使用 Cloudflare STUN 自动发现公网地址和端口，无需填写。可自定义覆盖；清空后恢复默认。STUN 不转发业务数据。')),
              React.createElement('label', { style: styles.label, htmlFor: 'mgw-p2p-turn' }, tr('TURN 服务（可选）')),
              React.createElement('textarea', { id: 'mgw-p2p-turn', style: { ...styles.input, minHeight: 54, resize: 'vertical' },
                value: p2pTurnText, disabled: connectionBusy, placeholder: tr('每行一个 turn: 或 turns: 地址'), spellCheck: false,
                onChange: event => { setP2pTurnText(event.target.value); markP2pDirty() } }),
              React.createElement('div', { style: { display: 'flex', gap: 8, flexWrap: 'wrap' } },
                React.createElement('input', { id: 'mgw-p2p-turn-user', style: { ...styles.input, flex: '1 1 160px' }, type: 'text',
                  value: p2pTurnUser, disabled: connectionBusy, placeholder: tr('TURN 用户名'), spellCheck: false,
                  onChange: event => { setP2pTurnUser(event.target.value); markP2pDirty() } }),
                React.createElement('input', { id: 'mgw-p2p-turn-cred', style: { ...styles.input, flex: '1 1 160px' }, type: 'password',
                  value: p2pTurnCred, disabled: connectionBusy, placeholder: tr('TURN 凭据'), spellCheck: false,
                  onChange: event => { setP2pTurnCred(event.target.value); markP2pDirty() } })),
              React.createElement('p', { style: styles.muted }, tr('TURN 用于蜂窝/对称 NAT 打洞失败时中继加密的数据通道；留空则仅用 STUN。账号由你自己的 TURN 服务提供。'))),
              React.createElement('button', { style: { ...styles.button, marginBottom: 12 }, disabled: connectionBusy || !p2pDirty,
                onClick: saveP2pSettings }, connectionBusy ? tr('保存中…') : tr('保存连接设置'))) : null,
            pairingRoute !== 'tailscale' && pairingRoute !== 'easytier' && status && status.lan && status.lan.enabled
              ? React.createElement('div', { style: { ...styles.muted, margin: '-7px 0 10px', fontWeight: 500, color: status.lan.error ? colors.danger : status.lan.listening ? colors.success : 'var(--dsw-alias-link, #4176e6)' } },
                  status.lan.error
                    ? tr`局域网监听失败：${status.lan.error}`
                    : status.lan.listening
                      ? tr`局域网入口已开启${status.lan.urls && status.lan.urls.length ? `：${status.lan.urls.join('、')}` : tr`，端口 ${status.lan.port}`}`
                      : tr('局域网入口启动中…'))
              : null,
            React.createElement('button', {
              style: { ...styles.button, ...styles.primary, opacity: busy || connectionBusy || tailscaleDetecting || p2pDirty || !(status && status.gatewayEnabled) || !connectionPlan.valid ? .65 : 1 },
              disabled: busy || connectionBusy || tailscaleDetecting || p2pDirty || !(status && status.gatewayEnabled) || !connectionPlan.valid,
              onClick: pair,
            }, connectionBusy ? tr('保存中…') : tailscaleDetecting ? tr('正在检测…') : p2pDirty ? tr('请先保存连接设置') : busy ? tr('正在生成…') : !(status && status.gatewayEnabled) ? tr('请先开启移动网关') : !connectionPlan.valid ? tr('请先填写有效的连接地址') : tr('生成配对二维码')),
            React.createElement('p', { style: { ...styles.muted, margin: '10px 0 0' } }, tr('配对码仅可使用一次，5 分钟内有效。'))),
          showCloudflareSettings && !cloudflareReady
            ? React.createElement('div', { className: 'mgw-cloudflare-notice', role: 'status', style: styles.cloudflareNotice },
                React.createElement('strong', null, tr('请先完成 Cloudflare 配置')),
                React.createElement('div', null, tr('请在下方开启 Quick Tunnel，或配置命名 Tunnel。外网入口就绪后，再生成配对二维码。')))
            : null,
          showCloudflareSettings
            ? React.createElement('section', { className: 'mgw-cloudflare-block', style: { ...styles.card, background: colors.card, border: 0, borderRadius: 16, padding: 18, marginTop: 16 } },
                React.createElement('h3', { className: 'mgw-section-title' }, tr('Cloudflare Tunnel · 外网接入')),
                React.createElement('p', { style: styles.muted }, tr('首次开启自动准备 Tunnel 组件。')),
                React.createElement('div', { className: 'mgw-setting-row' },
                React.createElement('span', { className: 'mgw-setting-label' }, tr('接入方式')),
                React.createElement(GatewaySelect, { style: styles.input, value: cloudflareMode, 'aria-label': tr('Cloudflare 接入方式'), onChange: (event) => {
                    const mode = event.target.value
                    setCloudflareMode(mode)
                    if (status.cloudflare.enabled && mode !== status.cloudflare.mode &&
                        (mode === 'quick' || (status.cloudflare.configured && cloudflareHost === status.cloudflare.hostname && !cloudflareToken))) {
                      void configureCloudflare(true, mode)
                    }
                  }, disabled: cloudflareBusy },
                  React.createElement('option', { value: 'quick' }, tr('Quick Tunnel · 无需域名')),
                  React.createElement('option', { value: 'named' }, tr('命名 Tunnel · 固定域名')))),
                cloudflareMode === 'quick'
                  ? React.createElement('p', { style: styles.muted }, tr('临时地址可能变化，变化后需重新扫码。'))
                  : React.createElement(React.Fragment, null,
                      React.createElement('p', { style: styles.muted }, tr('先在 Cloudflare 创建命名 Tunnel，把公开域名的 Service URL 设为 '), React.createElement('code', null, `http://127.0.0.1:${status.cloudflare.port}`), tr('。Tunnel Token 仅授权连接，不能自动创建公开主机名或 DNS；还需确认域名存在指向 Tunnel UUID.cfargotunnel.com 的已代理 CNAME 记录。')),
                      React.createElement('label', { style: styles.label }, tr('公开域名')),
                      React.createElement('input', { style: styles.input, value: cloudflareHost, onChange: (event) => setCloudflareHost(event.target.value.trim()), placeholder: 'gateway.example.com', spellCheck: false }),
                      React.createElement('label', { style: styles.label }, 'Tunnel Token'),
                      React.createElement('input', { style: styles.input, type: 'password', value: cloudflareToken, onChange: (event) => setCloudflareToken(event.target.value.trim()), placeholder: status.cloudflare.configured ? tr('已保存；留空则保持原 Token') : tr('粘贴 eyJ… Token'), autoComplete: 'off', spellCheck: false })),
                (!status.cloudflare.enabled || (cloudflareMode === 'named' &&
                  (status.cloudflare.mode !== 'named' || cloudflareHost !== status.cloudflare.hostname || !!cloudflareToken)))
                  ? React.createElement('button', {
                  style: { ...styles.button, ...styles.primary, opacity: cloudflareBusy || (cloudflareMode === 'named' && (!cloudflareHost || (!cloudflareToken && !status.cloudflare.configured))) ? .65 : 1 },
                  disabled: cloudflareBusy || (cloudflareMode === 'named' && (!cloudflareHost || (!cloudflareToken && !status.cloudflare.configured))),
                  onClick: () => configureCloudflare(true),
                }, cloudflareBusy ? tr('正在处理…') : status.cloudflare.enabled ? tr('保存并连接') : cloudflareMode === 'quick' ? tr('一键开启 Quick Tunnel') : tr('开启命名 Tunnel')) : null,
                status.cloudflare.enabled
                  ? React.createElement(React.Fragment, null,
                      React.createElement('button', { style: { ...styles.button, width: '100%', marginTop: 8 }, disabled: cloudflareBusy || status.cloudflare.state !== 'online', onClick: checkCloudflare }, tr('检测公网 DNS / TLS / WebSocket')),
                      React.createElement('button', { style: { ...styles.button, width: '100%', marginTop: 8 }, disabled: cloudflareBusy || !status.gatewayEnabled, onClick: restartCloudflare }, tr('重启 Tunnel')),
                      React.createElement('button', { style: { ...styles.button, width: '100%', marginTop: 8 }, disabled: cloudflareBusy, onClick: () => configureCloudflare(false) }, tr('关闭 Cloudflare Tunnel')),
                      React.createElement('p', { style: styles.muted }, tr('重启会短暂断开连接。')))
                  : null,
                React.createElement('div', { style: { ...styles.muted, marginTop: 9, overflowWrap: 'anywhere', fontWeight: 500, color: status.cloudflare.error ? colors.danger : status.cloudflare.state === 'online' ? colors.success : ['starting', 'preparing', 'connecting'].includes(status.cloudflare.state) ? 'var(--dsw-alias-link, #4176e6)' : colors.muted } },
                  status.cloudflare.error || ({ disabled: tr('未开启'), starting: tr('正在启动本机入口…'), preparing: tr('正在准备 cloudflared（首次需下载）…'), connecting: tr('正在连接 Cloudflare…'), online: tr('隧道传输已连接（不等于公网入口可达）'), 'rate-limited': tr('Cloudflare 限流中，稍后自动重试'), 'waiting-for-gateway': tr('等待移动网关开启') }[status.cloudflare.state] || status.cloudflare.state),
                  status.cloudflare.publicUrl ? ` · ${status.cloudflare.publicUrl}` : ''),
                 // 退避重试期间给出明确时间点，避免看起来像卡死。
                 status.cloudflare.enabled && status.cloudflare.retryAt
                   ? React.createElement('p', { style: { ...styles.muted, overflowWrap: 'anywhere' } },
                       tr`将于 ${new Date(status.cloudflare.retryAt).toLocaleTimeString(uiLanguage.locale)} 自动重试`,
                       status.cloudflare.retryAttempt > 1 ? tr`（第 ${status.cloudflare.retryAttempt} 次）` : '')
                   : null,
                 status.cloudflare.enabled && status.cloudflare.endpointHealth
                   ? React.createElement('p', { style: { ...styles.muted, overflowWrap: 'anywhere', fontWeight: 500, color: status.cloudflare.endpointHealth.state === 'reachable' ? colors.success : status.cloudflare.endpointHealth.state === 'checking' ? 'var(--dsw-alias-link, #4176e6)' : status.cloudflare.endpointHealth.state === 'unchecked' ? colors.muted : colors.danger } },
                       status.cloudflare.endpointHealth.message,
                       status.cloudflare.endpointHealth.checkedAt ? tr`（检测时间：${status.cloudflare.endpointHealth.checkedAt}）` : '')
                   : null)
              : null,
          status && status.platform === 'linux' ? React.createElement('section', { style: styles.card },
            React.createElement('h3', { className: 'mgw-section-title' }, tr('公网接入')),
            publicSetup === null
              ? React.createElement('p', { style: styles.muted }, tr('正在检查系统组件…'))
              : publicSetup.installed
                ? React.createElement(React.Fragment, null,
                    React.createElement('div', { style: { ...styles.muted, margin: '5px 0 12px' } }, publicSetup.configured
                      ? publicSetup.backendPort && status && status.webPort && publicSetup.backendPort !== status.webPort
                        ? tr`端口需要更新：Nginx 当前为 ${publicSetup.backendPort}，DSH 当前为 ${status.webPort}`
                        : tr`已配置${publicSetup.backendPort ? tr`，Nginx 转发至 DSH 端口 ${publicSetup.backendPort}` : ''}`
                      : tr`Helper 已就绪，将自动使用当前 DSH 端口${status && status.webPort ? ` ${status.webPort}` : ''}`),
                    React.createElement('label', { style: styles.label }, tr('服务器公网 IPv4')),
                    React.createElement('input', {
                      style: styles.input,
                      value: publicIp,
                      onChange: (event) => setPublicIp(event.target.value.trim()),
                      placeholder: '203.0.113.10',
                      inputMode: 'decimal',
                      spellCheck: false,
                    }),
                    React.createElement('button', {
                      style: { ...styles.button, ...styles.primary, opacity: publicSetupBusy || !publicIp ? .65 : 1 },
                      disabled: publicSetupBusy || !publicIp,
                      onClick: configurePublicAccess,
                    }, publicSetupBusy ? tr('正在配置 Nginx 与证书…') : publicSetup.configured ? tr('更新公网配置') : tr('配置公网接入')),
                    publicSetup.publicUrl
                      ? React.createElement('div', { style: { ...styles.muted, marginTop: 9, overflowWrap: 'anywhere' } }, publicSetup.publicUrl)
                      : null)
                : React.createElement(React.Fragment, null,
                    React.createElement('p', { style: { ...styles.muted, marginBottom: 8 } }, tr('尚未安装系统 Helper。请在服务器执行一次初始化：')),
                    React.createElement('code', { style: { display: 'block', fontSize: 10, lineHeight: 1.5, overflowWrap: 'anywhere', userSelect: 'all' } }, 'npx --yes dsh-plugin-mobile-gateway@latest init'))) : null,

          // ── 模块二：小程序连接（备用）────────────────────────────────────
          (miniModuleOn && uiLanguage.locale === 'zh') ? React.createElement('section', { style: styles.card },
            React.createElement('div', { style: { position: 'relative', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }, onMouseLeave: () => setConnectionHelpOpen(false) },
              React.createElement('h3', { className: 'mgw-section-title', style: { marginBottom: 0 } }, '小程序连接（备用）'),
              React.createElement('button', {
                type: 'button',
                style: styles.helpButton,
                'aria-label': '连接方式说明与场景建议',
                'aria-expanded': connectionHelpOpen,
                'aria-describedby': connectionHelpOpen ? 'mgw-route-help' : undefined,
                onMouseEnter: () => setConnectionHelpOpen(true),
                onFocus: () => setConnectionHelpOpen(true),
                onBlur: () => setConnectionHelpOpen(false),
                onClick: () => setConnectionHelpOpen(true),
                onKeyDown: (event) => { if (event.key === 'Escape') setConnectionHelpOpen(false) },
              }, '?'),
              connectionHelpOpen ? React.createElement('div', { id: 'mgw-route-help', role: 'tooltip', style: styles.helpBubble },
                React.createElement('strong', null, '怎么选连接方式'),
                helpLine('小程序连接（备用）', '鲸尾小程序在微信里通过鲸尾公网中继连接，不受 wss 域名限制；手机与网关在同一局域网时自动兜底直连。'),
                helpLine('鲸尾公网 · 小程序', '小程序专用二维码：中继优先、局域网兜底；无需公网域名。'),
                helpLine('DSH App（推荐）', 'DSH App 使用直连入口：自动选择、局域网直连、Cloudflare 外网、Tailscale 私有网络或公网/手动地址。'),
                helpLine('自动选择（App）', '优先已就绪的公网入口，同时保留局域网与 Tailscale 地址；没有公网入口时使用局域网。'),
                helpLine('局域网直连', '手机与 DSH 在同一个可互访的局域网，使用 ws:// 私有地址；离开该网络就无法直连。'),
                helpLine('Cloudflare 外网', 'PC 主动连接 Cloudflare，外网用固定域名的 wss://；需要 Cloudflare 账户和域名。'),
                helpLine('Tailscale 私有网络', '可检测本机地址，或填写主机的 100.x 私有地址；手机与电脑需登录同一 tailnet。'),
                helpLine('公网或其他手动地址', '已配置公网 WSS 反代或只想指定一个固定地址时使用；编辑下方地址即可。'),
                React.createElement('div', { style: { borderTop: `1px solid ${colors.border}`, marginTop: 10, paddingTop: 8 } },
                  React.createElement('strong', null, '结合当前环境'),
                  React.createElement('div', { style: { color: colors.muted, marginTop: 4 } }, advice.detected),
                  React.createElement('div', { style: { marginTop: 6 } }, advice.local),
                  React.createElement('div', { style: { marginTop: 6 } }, advice.remote),
                  React.createElement('div', { style: { color: colors.muted, marginTop: 6 } }, '面板无法判断手机当前网络；请按手机所在位置选择，提示不会替你修改选择。')))
                : null),
            React.createElement('p', { style: styles.muted }, '小程序默认通过鲸尾公网中继连接，不需要公网域名；手机与网关在同一局域网时自动兜底直连。'),

            // 中继信息块属于小程序模块（自动选择 / 鲸尾公网中继）。
            (relayInfo || relayConnector?.running || relayConnector?.delegatedTo || relayConnector?.lastError)
              ? (relayInfo
                  ? React.createElement('div', { style: { ...styles.muted, margin: '2px 0 0', fontWeight: 500 } },
                      '鲸尾公网服务 · 已注册', ' · ',
                      React.createElement('span', { style: { opacity: .8 } }, `设备 ID ${relayInfo.nodeId.slice(0, 8)}… · ${relayInfo.gatewayName}`),
                      React.createElement('div', { style: { marginTop: 4, color: relayConnector?.lastError ? colors.danger : relayConnector?.running || relayConnector?.delegatedTo ? colors.success : 'var(--dsw-alias-link, #4176e6)' } },
                        relayConnector?.running || relayConnector?.delegatedTo
                          ? '中继连接保持运行'
                          : relayConnector?.lastError ? `中继连接器异常：${relayConnector.lastError}`
                            : '中继连接器正在恢复…'))
                  : relayConnector && relayConnector.running
                    ? React.createElement('div', { style: { ...styles.muted, margin: '2px 0 0', fontWeight: 500,
                        color: 'var(--dsw-alias-link, #4176e6)' } }, '内置连接器已自动启动，正在连接中继并上报身份…')
                    : relayConnector && relayConnector.lastError
                      ? React.createElement('div', { style: { ...styles.muted, margin: '2px 0 0', fontWeight: 500, color: colors.danger } },
                          '公网连接器暂时不可用，请检查网络或重新开启公网连接。', ' ',
                          React.createElement('span', { style: { opacity: .8 } }, '如已自行部署连接器，请执行 systemctl restart dsh-connector。'))
                      : React.createElement('div', { style: { ...styles.muted, margin: '2px 0 0' } }, '正在启动内置连接器…（中继模式需要一个本地连接器把小程序流量桥接进来，插件会自动准备）'))
              : null,
            React.createElement('div', { style: { display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginTop: 10 } },
              React.createElement('button', {
                style: { ...styles.button, ...styles.primary, opacity: busy || !(status && status.gatewayEnabled) || !status?.relay || !lanPairingUrl(status) ? .65 : 1 },
                disabled: busy || !(status && status.gatewayEnabled) || !status?.relay || !lanPairingUrl(status),
                onClick: () => pairFor('mini'),
              }, busy ? '正在生成…' : !(status && status.gatewayEnabled) ? '请先开启移动网关'
                : !status?.relay ? '请先注册鲸尾公网中继'
                  : !lanPairingUrl(status) ? '请先开启局域网入口' : '生成小程序二维码'),
              React.createElement('span', { style: styles.muted }, '配对码仅可使用一次，5 分钟内有效。'))) : null),
          activeSection === 'permissions' ? React.createElement('section', { style: styles.card },
            React.createElement('h3', { className: 'mgw-section-title', 'data-device-count': devices?.length }, tr('设备权限'), devices === null ? '' : ` (${devices.length})`),
            React.createElement('p', { style: styles.muted }, tr('按配对设备保存，默认关闭。在手机连接器中开启或关闭会自动同步到这里，也可在此撤销权限。开启即持续授权当前主机，关闭可随时撤销。通讯录不在接入范围内。')),
            devices === null ? React.createElement('p', { style: styles.muted }, tr(deviceLoadError ? '设备列表加载失败，请重试。' : '加载中…')) :
              devices.length === 0 ? React.createElement('p', { style: styles.muted }, tr('暂无已配对设备。')) :
              orderedDevices.map(device => React.createElement('details', { key: device.id, 'data-device-id': device.id, className: 'mgw-device-permissions', style: { borderTop: `1px solid ${colors.border}`, paddingTop: 16, marginTop: 16 } },
                React.createElement('summary', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, cursor: 'pointer', listStyle: 'none', paddingBottom: 16 } },
                  React.createElement('span', { style: { minWidth: 0 } },
                    React.createElement('strong', { style: { display: 'inline-flex', alignItems: 'center', gap: 8 } },
                      React.createElement('span', { 'aria-hidden': true, style: { ...styles.dot, width: 8, height: 8, flexShrink: 0, background: device.online ? colors.success : colors.muted } }),
                      deviceDisplayName(device)),
                    React.createElement('span', { style: { ...styles.muted, display: 'block', marginTop: 6, overflowWrap: 'anywhere' } }, `${device.id} · ${device.online ? tr('在线') : tr('离线')}${device.connectorStatus === 'not-registered' ? ` · ${tr('连接器未就绪')}` : ''}`)),
                  React.createElement('svg', { className: 'mgw-permissions-chevron', width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, style: { flexShrink: 0, color: colors.muted } },
                    React.createElement('path', { d: 'm9 5 7 7-7 7' }))),
                [['calendar', tr('日历')], ['reminders', tr('提醒事项')], ['location', tr('位置')], ['photos', tr('照片')], ['music', tr('音乐')], ['health', tr('健康')], ['alarms', tr('闹钟')]].map(([module, label]) =>
                  React.createElement('label', { key: module, style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, padding: '12px 0' } },
                    React.createElement('span', null, label, React.createElement('small', { style: { ...styles.muted, display: 'block' } },
                      device.connectorStatus === 'not-registered' ? tr('手机在线，但连接器尚未注册，请更新网关并重新连接。') : device.modules?.[module]?.available ? (device.modules[module].enabled ? tr('手机已开启') : tr('手机未开启')) : tr('设备离线或尚未提供此能力'))),
                    React.createElement('span', { style: { ...styles.switch, opacity: permissionSaving !== null ? .55 : 1 } },
                      React.createElement('input', { type: 'checkbox', role: 'switch', checked: device.permissions?.[module] === true,
                        disabled: deviceActionsDisabled, 'aria-label': `${deviceDisplayName(device)} ${label}`, 'aria-checked': device.permissions?.[module] === true,
                        style: styles.switchInput, onChange: event => savePermission(device, module, event.target.checked) }),
                      React.createElement('span', { style: { ...styles.switchTrack, background: device.permissions?.[module] ? colors.success : colors.muted } }),
                      React.createElement('span', { style: { ...styles.switchKnob, left: device.permissions?.[module] ? 21 : 3 } }))))))) : null,
          React.createElement('div', { hidden: activeSection !== 'devices' },
          React.createElement('section', { style: styles.card },
            React.createElement('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' } },
              React.createElement('h3', { className: 'mgw-section-title', style: { marginBottom: 0 }, 'data-device-count': devices?.length }, tr('可信设备'), devices === null ? '' : ` (${devices.length})`),
              React.createElement('div', { style: { display: 'flex', alignItems: 'center', gap: 10 } },
                deviceNotice || refreshNotice ? React.createElement('span', {
                  style: { ...styles.muted, color: deviceNoticeError ? colors.danger : colors.success },
                }, deviceNotice || refreshNotice) : null,
                React.createElement('button', {
                  style: { ...styles.button, opacity: offlineDevices.length === 0 ? .55 : 1, color: colors.danger },
                  disabled: offlineDevices.length === 0 || offlineClearing,
                  title: tr('吊销所有当前离线的已配对设备'),
                  onClick: clearOfflineDevices,
                }, offlineClearing ? tr('清除中…') : tr('一键清除离线设备') + `（${offlineDevices.length}）`),
                React.createElement('button', {
                  style: { ...styles.button, opacity: refreshing ? .6 : 1 },
                  disabled: refreshing,
                  onClick: manualRefresh,
                }, refreshing ? tr('刷新中…') : tr('刷新')))),
            devices === null
              ? React.createElement('p', { style: styles.muted }, tr(deviceLoadError ? '设备列表加载失败，请重试。' : '加载中…'))
              : devices.length === 0
                ? React.createElement('p', { style: styles.muted }, tr('暂无已配对设备。'))
                : React.createElement(React.Fragment, null,
                  React.createElement('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginTop: 16 } },
                    React.createElement('label', { style: { display: 'inline-flex', alignItems: 'center', gap: 10, cursor: 'pointer' } },
                      React.createElement('input', { type: 'checkbox', 'aria-label': tr('全选设备'),
                        checked: selectedCount === orderedDevices.length, disabled: deviceActionsDisabled,
                        'aria-checked': selectedCount > 0 && selectedCount < orderedDevices.length ? 'mixed' : selectedCount === orderedDevices.length,
                        ref: node => { if (node) node.indeterminate = selectedCount > 0 && selectedCount < orderedDevices.length },
                        onChange: event => setSelectedDeviceIds(event.target.checked ? new Set(orderedDevices.map(device => device.id)) : new Set()),
                        style: { width: 18, height: 18, accentColor: colors.accent } }), tr('全选设备')),
                    React.createElement('button', { type: 'button', disabled: selectedCount === 0 || deviceActionsDisabled,
                      style: { ...styles.button, color: colors.danger, opacity: selectedCount === 0 || deviceActionsDisabled ? .55 : 1 },
                      onClick: () => removeDevices(orderedDevices.filter(device => selectedDeviceIds.has(device.id)), true),
                    }, deletingDevices ? tr('删除中…') : tr`批量删除（${selectedCount}）`)),
                  orderedDevices.map((device, index) => React.createElement(DeviceRow, {
                    key: device.id, device, onRevoke: revoke,
                    revoking: revokingIds.has(device.id), selected: selectedDeviceIds.has(device.id),
                    selectionDisabled: deviceActionsDisabled, onSelect: selectDevice,
                    onSetClientKind: setDeviceClientKind, onRename: renameDevice,
                    isLast: index === orderedDevices.length - 1,
                  })))),
          )),
          ),
          status && status.version
            ? React.createElement('div', { style: styles.version, 'aria-label': tr`插件版本 ${status.version}` }, `v${status.version}`)
            : null))
    }

    // Fork: the entry is a Settings section instead of a sidebar footer button.
    // Tapping the Settings nav item opens the management dialog directly — the
    // dialog itself is upstream's unchanged shell.
    function SettingsEntry() {
      const isOpen = React.useSyncExternalStore(subscribe, getOpen, () => false)
      React.useEffect(() => { setOpen(true) }, [])
      return isOpen ? React.createElement(DevicePanel) : null
    }

    // 中央面板承载：点击侧边栏上方插件区图标（或底部按钮）时，宿主按 main
    // 槽同名 key 渲染这里；管理界面内嵌显示在右侧页面里，不弹对话框。
    function GatewayPanelPage() {
      return React.createElement(DevicePanel, { variant: 'page' })
    }

    // 侧边栏入口：与上游一致，在 Harness WebUI 侧边栏底部放一个「鲸尾网关助手」
    // 按钮，点击打开同一个管理弹窗；设置页入口保留，两个入口共享同一 open 状态。
    function FooterButton(props) {
      useUiLanguage()
      const isOpen = React.useSyncExternalStore(subscribe, getOpen, () => false)
      const masterOn = React.useSyncExternalStore(subscribeEntryMaster, getEntryMaster, () => true)
      const visible = React.useSyncExternalStore(subscribeSidebar, getSidebarEntry, () => true)
      if (!masterOn || !visible) return null
      const wide = !!props.wide
      const iconSize = 18
      const icon = React.createElement('svg', { width: iconSize, height: iconSize, viewBox: '0 0 24 24', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, style: { flexShrink: 0 } },
        React.createElement('rect', { x: 6, y: 2, width: 12, height: 20, rx: 2.5 }),
        React.createElement('path', { d: 'M10 18h4' }))
      return React.createElement('button', {
        type: 'button', title: tr('鲸尾网关助手'), 'aria-label': tr('鲸尾网关助手'), 'aria-pressed': isOpen,
        // panelCss 用 .mgw-footer-button 定位父容器并让它 flex-wrap；类名缺失时
        // 那条规则匹配不到，侧边栏会把入口和别的按钮挤在同一行、文字被压成两行。
        className: wide ? 'mgw-footer-button mgw-footer-button-wide' : 'mgw-footer-button',
        onClick: () => {
          // 侧边栏入口内嵌打开中央面板；layout 服务未就绪时回退为对话框。
          try {
            const layout = sidebarHost && sidebarHost.layout
            if (layout && typeof layout.selectPanel === 'function') {
              layout.selectPanel('mobile-gateway-panel')
              return
            }
          } catch { /* 服务未部署：走对话框回退 */ }
          setOpen(!isOpen)
        },
        style: { cursor: 'pointer', background: 'transparent', border: 'none', color: 'inherit', font: 'inherit',
          display: 'flex', alignItems: 'center', justifyContent: wide ? 'flex-start' : 'center', gap: wide ? 8 : 0,
          boxSizing: 'border-box', width: wide ? '100%' : 36, height: wide ? 42 : 36,
          // 宽模式独占一整行：配合 panelCss 给父容器加的 flex-wrap，入口不会和
          // 其它侧边栏按钮挤在同一行。
          flex: wide ? '0 0 100%' : '0 0 auto',
          margin: wide ? '2px 0' : '3px 0', padding: wide ? '0 10px 0 8px' : 0, lineHeight: wide ? '22px' : 'normal' },
      }, icon, wide ? React.createElement('span', { className: 'mgw-footer-label' }, tr('鲸尾网关助手')) : null)
    }

    function OverlayEntry() {
      const isOpen = React.useSyncExternalStore(subscribe, getOpen, () => false)
      return isOpen ? React.createElement(DevicePanel, null) : null
    }

    const inject = ['slots', 'locale']
    function apply(ctx) {
      // Upstream 0.10.1: the panel stylesheet is injected once through an
      // effect instead of being re-rendered inside the component tree.
      ctx.effect(() => {
        const syncLanguage = () => {
          hostLanguage = ctx.locale.getSnapshot().active
          publishUiLanguage()
        }
        syncLanguage()
        const unsubscribe = ctx.locale.subscribe(syncLanguage)
        return () => {
          unsubscribe()
          hostLanguage = undefined
          publishUiLanguage()
        }
      }, 'mobile-gateway: host language')
      ctx.effect(() => {
        const style = document.createElement('style')
        style.textContent = panelCss
        document.head.appendChild(style)
        return () => style.remove()
      }, 'mobile-gateway: panel styles')
      pinNavGlyph([NAV_LABEL], NAV_ICON_MARK, navGlyph)
      // Fork: the entry is a Settings section, not the upstream sidebar footer
      // button. The id deliberately stays 'mobile-gateway' (not the package
      // name): it is a slot key that pinned-section state and the settings
      // plugin-hub map against, so renaming it would drop existing pins.
      ctx.slots.inject('settings.section', () => ctx.slots.register(
        { name: 'settings.section', id: 'mobile-gateway', order: 35, label: () => NAV_LABEL },
        () => React.createElement(SettingsEntry, null),
      ))
      // 左侧栏上方插件区：面板条目按 pluginsEntry 开关动态注册/注销。
      // inject 回调在每个声明生命周期同步执行——侧边栏重新声明时重装当前
      // 状态；折叠时注销条目，插件卸载由宿主一并回收。
      pluginsAreaSlots = ctx.slots
      // 只存 ctx 引用，不在这里访问 layout 服务。

      try {      ctx.slots.inject('sidebar.panellist', () => {
        syncPluginsAreaSlot()
        return () => {
          if (pluginsAreaDispose) {
            pluginsAreaDispose()
            pluginsAreaDispose = null
          }
        }
      })
      ctx.slots.inject('main', () => {
        syncPluginsAreaSlot()
        return () => {
          if (mainPanelDispose) {
            mainPanelDispose()
            mainPanelDispose = null
          }
        }
      })
      } catch (error) {
        console.warn('[dsh-plugin-weapp-gateway] plugins-area entry unavailable:', error)
      }
      // 侧边栏入口的显示开关来自管理接口；读取失败时保持默认显示。
      void request('/mgw/ui').then((data) => {
        setEntryMaster(data.entryMaster !== false)
        setSidebarEntry(data.sidebarEntry !== false)
        setPluginsAreaEntry(data.pluginsEntry !== false)
        if (typeof data.appModule === 'boolean') setPairingFlag('appModule', false, data.appModule)
        if (typeof data.miniModule === 'boolean') setPairingFlag('miniModule', false, data.miniModule)
      }).catch(() => {})
      // 与上游一致：侧边栏底部入口 + shell overlay，共享同一个 open 状态。
      ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register(
        { name: 'sidebar.footer.action', id: 'mobile-gateway-devices', order: 80, label: '鲸尾网关助手' },
        (props) => React.createElement(FooterButton, props),
      ))
      ctx.slots.inject('shell.overlay', () => ctx.slots.register(
        { name: 'shell.overlay', id: 'mobile-gateway-devices-panel', order: 100, label: '移动设备' },
        () => React.createElement(OverlayEntry, null),
      ))
    }

    exports.apply = apply
    exports.inject = inject
    exports.pinNavGlyph = pinNavGlyph
    // Exposed for tests: the Settings entry and the dialog body render separately.
    exports.SettingsEntry = SettingsEntry
    exports.DevicePanel = DevicePanel
    return module.exports
  },
})
