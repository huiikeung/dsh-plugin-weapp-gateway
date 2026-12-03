// 网关内嵌 EasyTier 节点管理。
//
// 设计要点（已在本机实测验证）：
//  1) EasyTier 用 --no-tun 跑，不创建 TUN 设备、不需要管理员/root；
//  2) 无 TUN 节点仍会被动接受发往其虚拟 IP 的 TCP 连接，并把它们转发到本机
//     127.0.0.1 的同一端口——所以网关不需要为 WebSocket 端口做任何额外映射，
//     只要它监听在同一端口上，手机/其它节点访问 ws://<虚拟IP>:<端口>/ws/mobile 即可；
//  3) 网络名、密钥等实例级配置写进 0600 的 TOML 配置文件，避免凭据出现在进程命令行里；
//  4) state 由 easytier-cli 的 node/peer 表格推断，进程存活不等于可连接。
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawn, execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { ensureEasytierBinary, EASYTIER_VERSION } from './easytier-bin.mjs'

const execFileAsync = promisify(execFile)
const MODES = new Set(['off', 'auto', 'embedded'])
const INSTANCE_NAME = 'dsh-weapp-gateway'
const SNAPSHOT_FILE = 'easytier-node.json'
const CONFIG_FILE = 'easytier.toml'
// 面板里保存的网络设置：插件 Schema 是启动时读取的，运行期改动落在状态目录的这个文件里。
const OVERRIDES_FILE = 'easytier-overrides.json'
const DEFAULT_RPC_PORT = 15878
const PEER_SCHEMES = /^(?:tcp|udp|ws|wss|quic|wg|ring|faketcp):\/\//i

export const EASYTIER_MODES = [...MODES]

export function normalizeEasytierMode(value) {
  const mode = String(value || 'auto').trim().toLowerCase()
  return MODES.has(mode) ? mode : 'auto'
}

export function normalizeEasytierIpv4(value) {
  const text = String(value || '').trim()
  if (!text) return ''
  const parts = text.split('.')
  if (parts.length !== 4) throw new Error('EasyTier virtual IPv4 must look like 10.126.126.1')
  const numbers = parts.map((part) => Number(part))
  if (numbers.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) {
    throw new Error('EasyTier virtual IPv4 must look like 10.126.126.1')
  }
  return numbers.join('.')
}

export const EASYTIER_DEFAULT_NETWORK = 'dsh-easytier'
// 公共中继兜底：离开家庭 Wi-Fi（蜂窝/陌生 Wi-Fi）时局域网对端不可达，
// 官方公共节点让两端在任何网络下都能见面（数据端到端加密，中继不解密）。
export const EASYTIER_PUBLIC_RELAYS = 'tcp://public.easytier.top:11010,udp://public.easytier.top:11010'
export const EASYTIER_DEFAULT_SUBNET = '10.144.144'

/** 平台后缀：节点名按客户端区分（网关 win/mac/linux，手机是 dsh-easytier-<机型>）。 */
export function easytierPlatformNickname(platform = process.platform) {
  const key = String(platform || '').toLowerCase()
  if (key === 'win32' || key === 'windows') return 'win'
  if (key === 'darwin' || key === 'macos' || key === 'mac') return 'mac'
  if (key === 'linux') return 'linux'
  if (key === 'freebsd') return 'freebsd'
  return key.replace(/[^a-z0-9]/g, '') || 'node'
}

/** 随机网络密钥：大小写字母 + 数字，20 位，够用又不难念。 */
export function randomEasytierSecret() {
  const alphabet = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const bytes = crypto.randomBytes(20)
  let out = ''
  for (const byte of bytes) out += alphabet[byte % alphabet.length]
  return out
}

/**
 * 面板「自动填写」用的建议值：
 *  - 网络名两端必须相同 → 统一 dsh-easytier（不按客户端区分）；
 *  - 节点名按客户端区分 → dsh-easytier-win / dsh-easytier-mac / 手机 dsh-easytier-<机型>；
 *  - 虚拟 IP 网关取 .1（手机取 .2，见 App 侧同名逻辑）；
 *  - 密钥随机生成，两端用同一个。
 */
export function suggestEasytierDefaults({ platform = process.platform, hostname = '' } = {}) {
  const nickname = easytierPlatformNickname(platform)
  return {
    networkName: EASYTIER_DEFAULT_NETWORK,
    networkSecret: randomEasytierSecret(),
    ipv4: EASYTIER_DEFAULT_SUBNET + '.1',
    hostname: String(hostname || '').trim() || EASYTIER_DEFAULT_NETWORK + '-' + nickname,
    peers: '',
    listenPort: 11010,
  }
}
/** 逗号/空格/换行分隔的对等节点地址列表；非法项直接丢弃。 */
export function parseEasytierPeers(value) {
  const text = Array.isArray(value) ? value.join(' ') : String(value || '')
  const seen = new Set()
  const peers = []
  for (const raw of text.split(/[\s,;]+/)) {
    const peer = raw.trim()
    if (!peer || !PEER_SCHEMES.test(peer)) continue
    if (seen.has(peer)) continue
    seen.add(peer)
    peers.push(peer)
  }
  return peers
}

function tomlString(value) {
  return '"' + String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"'
}

/** 实例级配置（manager 级参数走命令行，见 easytierNodeArgs）。 */
export function easytierConfigToml({
  hostname = 'dsh-gateway',
  ipv4 = '',
  listenPort = 11010,
  networkName = '',
  networkSecret = '',
  peers = [],
} = {}) {
  const lines = [
    `hostname = ${tomlString(hostname)}`,
    `instance_name = ${tomlString(INSTANCE_NAME)}`,
  ]
  const address = normalizeEasytierIpv4(ipv4)
  if (address) lines.push(`ipv4 = ${tomlString(address)}`)
  else lines.push('dhcp = true')
  lines.push(`listeners = [${tomlString(`tcp://0.0.0.0:${listenPort}`)}]`)
  lines.push('')
  lines.push('[network_identity]')
  lines.push(`network_name = ${tomlString(networkName || 'dsh-gateway')}`)
  if (networkSecret) lines.push(`network_secret = ${tomlString(networkSecret)}`)
  // 对端/公共中继（[[peer]]）必须写进配置：只保存在 overrides 里不会生效，
  // 蜂窝下两端都无法互相发现（之前只有局域网直连能通，就是这个原因）。
  for (const peer of Array.isArray(peers) ? peers : []) {
    const uri = String(peer || '').trim()
    if (!uri) continue
    lines.push('')
    lines.push('[[peer]]')
    lines.push(`uri = ${tomlString(uri)}`)
  }
  lines.push('')
  lines.push('[flags]')
  lines.push('no_tun = true')
  return lines.join('\n') + '\n'
}

/** manager 级命令行参数。 */
export function easytierNodeArgs({ configFile, rpcPort = DEFAULT_RPC_PORT, fileLogDir = '', consoleLogLevel = 'info' } = {}) {
  const args = ['--config-file', configFile, '--rpc-portal', `127.0.0.1:${rpcPort || DEFAULT_RPC_PORT}`]
  if (fileLogDir) args.push('--file-log-dir', fileLogDir, '--file-log-level', 'info', '--file-log-size', '20', '--file-log-count', '3')
  args.push('--console-log-level', consoleLogLevel)
  return args
}

function tableRows(text) {
  const rows = []
  for (const line of String(text || '').split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed.startsWith('|')) continue
    if (/^\|[-:|\s]+\|$/.test(trimmed)) continue
    rows.push(trimmed.slice(1, -1).split('|').map((cell) => cell.trim()))
  }
  return rows
}

/** easytier-cli node 的表格 → 关键状态。 */
export function parseEasytierNodeTable(text) {
  const result = { ipv4: '', hostname: '', listeners: [], interfaces: [] }
  for (const [label, value] of tableRows(text)) {
    if (!label || value === undefined) continue
    if (label === 'Virtual IP') result.ipv4 = String(value).split('/')[0].trim()
    else if (label === 'Hostname') result.hostname = String(value).trim()
    else if (/^Listener/i.test(label) && value) result.listeners.push(value)
    else if (label === 'Interface IPv4' && value) result.interfaces.push(value)
  }
  return result
}

/** easytier-cli peer 的表格 → 对等节点列表。 */
export function parseEasytierPeerTable(text) {
  const rows = tableRows(text)
  if (rows.length === 0) return []
  const header = rows[0].map((cell) => cell.toLowerCase())
  const indexOf = (name) => header.findIndex((cell) => cell === name || cell.startsWith(name))
  const columns = {
    ipv4: indexOf('ipv4'),
    hostname: indexOf('hostname'),
    cost: indexOf('cost'),
    latency: indexOf('lat'),
    tunnel: indexOf('tunnel'),
    nat: indexOf('nat'),
  }
  const peers = []
  for (const row of rows.slice(1)) {
    const cell = (index) => (index >= 0 && index < row.length ? row[index] : '')
    const ipv4 = cell(columns.ipv4).split('/')[0]
    if (!ipv4) continue
    // 第一行是本机自己（cost=Local），不是「对端」。以前不过滤，面板显示的对端数
    // 会比手机端多 1（手机只数真正连到的节点），看起来像两端不一致。
    if (cell(columns.cost).toLowerCase() === 'local') continue
    const latency = Number(cell(columns.latency))
    peers.push({
      ipv4,
      hostname: cell(columns.hostname),
      cost: cell(columns.cost),
      latencyMs: Number.isFinite(latency) ? latency : null,
      tunnel: cell(columns.tunnel),
      nat: cell(columns.nat),
    })
  }
  return peers
}

function platformDefaultHostname(platform = process.platform) {
  const name = platform === 'win32' ? 'win' : platform === 'darwin' ? 'mac' : platform === 'linux' ? 'linux' : 'os'
  return `dsh-gateway-${name}`
}

/** 局域网监听地址是否能让 EasyTier 从 127.0.0.1 转发进来。 */
export function lanLoopbackReachable(lanHost) {
  const host = String(lanHost || '').trim().replace(/^\[|\]$/g, '').toLowerCase()
  return host === '' || host === '0.0.0.0' || host === '::' || host === '127.0.0.1' || host === 'localhost'
}

export function createEasytierNode(options = {}) {
  const log = typeof options.log === 'function' ? options.log : () => {}
  const platform = options.platform || process.platform
  const mode = normalizeEasytierMode(options.mode)
  const stateDir = options.stateDir || path.join(os.homedir(), '.dsh', 'easytier')
  const cacheDir = options.cacheDir || path.join(stateDir, 'bin')
  const snapshotFile = options.snapshotFile || path.join(stateDir, SNAPSHOT_FILE)
  const configFile = options.configFile || path.join(stateDir, CONFIG_FILE)
  const logDir = options.logDir || path.join(stateDir, 'logs')
  // 设置可在面板里热改：先读插件设置，再用状态目录里的覆盖文件（面板保存的）盖一层。
  const overridesFile = options.overridesFile || path.join(stateDir, OVERRIDES_FILE)
  const readOverrides = () => {
    try {
      const raw = JSON.parse(fs.readFileSync(overridesFile, 'utf8'))
      return raw && typeof raw === 'object' ? raw : {}
    } catch (error) {
      return {}
    }
  }
  const saved = readOverrides()
  let networkName = String(saved.networkName !== undefined ? saved.networkName : (options.networkName || '')).trim()
  let networkSecret = String(saved.networkSecret !== undefined ? saved.networkSecret : (options.networkSecret || ''))
  let peers = parseEasytierPeers(saved.peers !== undefined ? saved.peers : options.peers)
  let listenPort = Number(saved.listenPort !== undefined ? saved.listenPort : options.listenPort) || 11010
  const rpcPort = Number(options.rpcPort) || DEFAULT_RPC_PORT
  // 节点名按客户端区分：默认 dsh-easytier-win / -mac / -linux，可在面板里改成 dsh-easytier-<自定义>。
  let hostname = String(saved.hostname !== undefined ? saved.hostname : (options.hostname || '')).trim() ||
    suggestEasytierDefaults({ platform, hostname: options.hostname }).hostname
  const wsPath = options.wsPath || '/ws/mobile'
  // wsPort 可能是数字，也可能是取值函数：网关真正监听的端口要等 listen 成功后才确定。
  const wsPortOption = options.wsPort
  const currentWsPort = () => Number(typeof wsPortOption === 'function' ? wsPortOption() : wsPortOption) || 0
  const lanHost = String(options.lanHost || '0.0.0.0')
  const ensureBinary = typeof options.ensureBinary === 'function' ? options.ensureBinary : ensureEasytierBinary
  const configuredCorePath = String(options.corePath || '').trim()
  const pollIntervalMs = Number(options.pollIntervalMs) || 2000

  let virtualIpv4 = ''
  try {
    virtualIpv4 = normalizeEasytierIpv4(saved.ipv4 !== undefined ? saved.ipv4 : options.ipv4)
  } catch (error) {
    log('easytier: ignoring invalid virtual IPv4: ' + error.message)
  }

  let child = null
  let adoptedPid = 0
  let timer = null
  let pollCount = 0
  let stopping = false
  let startPromise = null
  let binary = { core: '', cli: '' }
  let last = {
    enabled: false,
    mode,
    state: mode === 'off' ? 'disabled' : 'stopped',
    networkName,
    secretSet: networkSecret !== '',
    ipv4: virtualIpv4,
    hostname,
    listenPort,
    rpcPort,
    peers: [],
    peerCount: 0,
    urls: [],
    wsUrl: '',
    lanLoopback: lanLoopbackReachable(lanHost),
    corePath: '',
    coreSource: configuredCorePath ? 'custom' : '',
    version: EASYTIER_VERSION,
    error: '',
  }

  const snapshot = () => ({
    ...last,
    peers: last.peers.map((peer) => ({ ...peer })),
    urls: [...last.urls],
    // 当前保存的对端/中继 URI（与 peers 的"已连接节点列表"不同）：手机端据此同步 peers
    peerUris: [...peers],
  })

  function urlsFor(state) {
    const address = state.ipv4 || ''
    const port = currentWsPort()
    if (!address || !port) return []
    return [`ws://${address}:${port}${wsPath}`]
  }

  function persist() {
    try {
      fs.mkdirSync(path.dirname(snapshotFile), { recursive: true, mode: 0o700 })
      const payload = { ...snapshot(), pid: child && child.pid ? child.pid : adoptedPid }
      fs.writeFileSync(snapshotFile, JSON.stringify(payload, null, 2), { mode: 0o600 })
    } catch (error) {
      log('easytier: persist failed ' + (error && error.message ? error.message : String(error)))
    }
  }

  function readPersisted() {
    try {
      const raw = JSON.parse(fs.readFileSync(snapshotFile, 'utf8'))
      return raw && typeof raw === 'object' ? raw : null
    } catch (error) {
      return null
    }
  }

  function pidAlive(pid) {
    if (!Number.isInteger(pid) || pid <= 0) return false
    try {
      process.kill(pid, 0)
      return true
    } catch (error) {
      return false
    }
  }

  function applyState(patch) {
    last = { ...last, ...patch }
    last.urls = urlsFor(last)
    last.wsUrl = last.urls[0] || ''
    persist()
  }

  async function probeCli() {
    if (!binary.cli) return null
    try {
      const { stdout } = await execFileAsync(binary.cli, ['-p', `127.0.0.1:${rpcPort}`, 'node'], { timeout: 5000, maxBuffer: 1024 * 1024 })
      return parseEasytierNodeTable(stdout)
    } catch (error) {
      return null
    }
  }

  async function probePeers() {
    if (!binary.cli) return []
    try {
      const { stdout } = await execFileAsync(binary.cli, ['-p', `127.0.0.1:${rpcPort}`, 'peer'], { timeout: 5000, maxBuffer: 1024 * 1024 })
      return parseEasytierPeerTable(stdout)
    } catch (error) {
      return []
    }
  }

  async function tick() {
    if (stopping) return
    const alive = child !== null && child.exitCode === null
    if (!alive && !(adoptedPid > 0 && pidAlive(adoptedPid))) {
      if (last.state === 'running' || last.state === 'starting') {
        applyState({ state: 'failed', error: last.error || 'EasyTier 进程已退出', urls: [], wsUrl: '' })
      }
      return
    }
    pollCount += 1
    // 起来之后不必每轮都拉起 easytier-cli（每次是一次进程 + RPC 往返）：
    // 只在 start 阶段密集探测，running 后每 ~30 秒补一次快照，细节由 refresh() 负责。
    if (last.state === 'running' && pollCount % 15 !== 0) return
    const node = await probeCli()
    if (!node) {
      // 没有 cli（用户只提供 easytier-core）时退化为「进程存活即运行」。
      if (!binary.cli && last.state === 'starting') applyState({ state: 'running', error: '' })
      return
    }
    const reported = node.ipv4 || last.ipv4 || ''
    const patch = {
      state: 'running',
      error: '',
      ipv4: reported,
      hostname: node.hostname || last.hostname,
    }
    if (pollCount % 3 === 1) {
      const list = await probePeers()
      patch.peers = list
      patch.peerCount = list.length
    }
    applyState(patch)
  }

  function stopTimer() {
    if (timer) {
      clearInterval(timer)
      timer = null
    }
  }

  function startTimer() {
    stopTimer()
    timer = setInterval(() => {
      tick().catch((error) => log('easytier: poll failed ' + (error && error.message ? error.message : String(error))))
    }, pollIntervalMs)
    if (typeof timer.unref === 'function') timer.unref()
  }

  function writeConfig() {
    fs.mkdirSync(stateDir, { recursive: true, mode: 0o700 })
    const text = easytierConfigToml({ hostname, ipv4: virtualIpv4, listenPort, networkName, networkSecret, peers })
    fs.writeFileSync(configFile, text, { mode: 0o600 })
    try { fs.chmodSync(configFile, 0o600) } catch (error) { /* Windows 上 chmod 语义有限 */ }
  }

  function resolveCustomCore() {
    if (!configuredCorePath) return ''
    try {
      fs.accessSync(configuredCorePath)
      return configuredCorePath
    } catch (error) {
      throw new Error(`easytierCorePath not found: ${configuredCorePath}`)
    }
  }

  async function ensureCore() {
    const custom = resolveCustomCore()
    if (custom) {
      binary = { core: custom, cli: '', source: 'custom' }
      return
    }
    const resolved = await ensureBinary({
      cacheDir,
      platform,
      arch: options.arch || process.arch,
      baseUrl: options.downloadBase || '',
      fetchImpl: options.fetchImpl,
      log,
    })
    binary = { core: resolved.core, cli: resolved.cli || '', source: 'cache' }
  }

  function spawnNode() {
    writeConfig()
    const args = easytierNodeArgs({ configFile, rpcPort, fileLogDir: logDir })
    log('easytier: spawning ' + binary.core + ' ' + args.join(' '))
    child = spawn(binary.core, args, { stdio: ['ignore', 'pipe', 'pipe'], env: process.env })
    const forward = (chunk) => {
      for (const line of String(chunk).split(/\r?\n/)) {
        const trimmed = line.trim()
        if (!trimmed) continue
        if (!/(ERROR|WARN|panic|listener added|tcp_proxy)/i.test(trimmed)) continue
        // easytier-cli 每次探测都会新建/断开 RPC 连接，节点侧会刷「ConnectionReset」，
        // 这只是探测副作用，不是故障；OSPF 会话重建同理。
        // 2.6.x 用 easytier::proto::rpc_impl::bidirect，2.7.x 改名为 easytier_core::rpc::bidirect，两种都过滤。
        if (/(rpc_impl::bidirect|rpc::bidirect|recv from peer failed|peer_ospf_route|set_nodelay)/i.test(trimmed)) continue
        log('easytier: ' + trimmed.slice(0, 400))
      }
    }
    child.stdout.on('data', forward)
    child.stderr.on('data', forward)
    child.on('error', (error) => {
      child = null
      applyState({ state: 'failed', error: 'EasyTier 启动失败：' + error.message })
    })
    child.on('exit', (code) => {
      child = null
      if (stopping) return
      applyState({ state: 'failed', error: `EasyTier 进程退出（code=${code}）` })
      log('easytier: core exited code=' + code)
    })
  }

  // 配置被清空/关闭后，上一次启动的节点可能还活着（DSH 重启会接管它）。
  // 这种情况必须主动收掉，否则会留下一个看不见的 EasyTier 进程。
  function stopOrphan() {
    if (child !== null) return
    const persisted = readPersisted()
    const pid = Number(persisted && persisted.pid) || 0
    if (!(pid > 0) || pid === process.pid || !pidAlive(pid)) return
    try {
      process.kill(pid, 'SIGTERM')
      log('easytier: stopped orphan node pid=' + pid)
    } catch (error) { /* 可能刚好退出 */ }
  }

  function adoptExisting() {
    if (child !== null) return false
    const persisted = readPersisted()
    const pid = Number(persisted && persisted.pid) || 0
    if (!(pid > 0) || pid === process.pid || !pidAlive(pid)) return false
    adoptedPid = pid
    log('easytier: adopting running helper pid=' + pid)
    return true
  }

  async function startInternal(overrides = {}) {
    stopping = false
    if (mode === 'off') {
      stopOrphan()
      applyState({ enabled: false, state: 'disabled', error: '', urls: [], wsUrl: '' })
      return snapshot()
    }
    const forced = overrides.force === true
    if (!networkName) {
      stopOrphan()
      applyState({
        enabled: false,
        state: 'disabled',
        error: '还没配置 EasyTier 网络名：面板「连接方案 → EasyTier 私有网络」卡片里填写，或在 DSH 插件设置里填 easytierNetworkName',
        urls: [],
        wsUrl: '',
      })
      return snapshot()
    }
    if (!virtualIpv4) {
      applyState({
        state: 'failed',
        error: '还没配置虚拟 IPv4（例如 10.126.126.1）：DHCP 在单节点网络里分配不到地址，请在面板或插件设置里填写',
      })
      return snapshot()
    }
    if (!last.lanLoopback) {
      log('easytier: lanHost is not a loopback-inclusive address; EasyTier cannot forward into the gateway')
    }
    // 没有网络密钥时在这里生成并持久化：密钥是手机入场的唯一凭据，
    // 若只在配对时生成、重启后又丢失，手机就得反复重新扫码。
    if (!networkSecret) {
      networkSecret = randomEasytierSecret()
      writeOverrides()
      applyState({ secretSet: true })
      log('easytier: generated persistent network secret on start')
    }
    if (!forced && adoptExisting()) {
      startTimer()
      return snapshot()
    }
    applyState({ enabled: true, state: 'starting', error: '' })
    try {
      await ensureCore()
      applyState({ corePath: binary.core, coreSource: binary.source || '' })
    } catch (error) {
      applyState({ state: 'failed', error: error && error.message ? error.message : String(error) })
      return snapshot()
    }
    if (child !== null) {
      try { child.kill('SIGTERM') } catch (error) { /* ignore */ }
      child = null
    }
    try { fs.rmSync(snapshotFile, { force: true }) } catch (error) { /* ignore */ }
    spawnNode()
    startTimer()
    return snapshot()
  }

  function start(overrides = {}) {
    if (startPromise !== null) {
      log('easytier: start already in progress, joining')
      return startPromise
    }
    startPromise = startInternal(overrides).finally(() => { startPromise = null })
    return startPromise
  }

  async function stop() {
    stopping = true
    stopTimer()
    if (child) {
      try { child.kill('SIGTERM') } catch (error) { /* ignore */ }
      child = null
    }
    if (adoptedPid > 0 && pidAlive(adoptedPid)) {
      try { process.kill(adoptedPid, 'SIGTERM') } catch (error) { /* ignore */ }
    }
    adoptedPid = 0
    applyState({ enabled: false, state: 'stopped', urls: [], wsUrl: '', peers: [], peerCount: 0, error: '' })
    return snapshot()
  }

  async function refresh() {
    if (last.state === 'running' || last.state === 'starting') await tick()
    return snapshot()
  }

  /**
   * 面板里改网络设置：写入覆盖文件并（若节点在运行）按新配置重启。
   * 字段缺省表示保持原值；secret 传空串表示清空。
   */
  /** 把当前网络设置写进状态目录的覆盖文件（面板与自动生成共用）。 */
  function writeOverrides() {
    try {
      fs.mkdirSync(stateDir, { recursive: true, mode: 0o700 })
      fs.writeFileSync(overridesFile, JSON.stringify({
        hostname,
        networkName,
        networkSecret,
        ipv4: virtualIpv4,
        peers: peers.join(' '),
        listenPort,
      }, null, 2), { mode: 0o600 })
    } catch (error) {
      log('easytier: saving overrides failed ' + (error && error.message ? error.message : String(error)))
    }
  }

  async function configure(patch = {}) {
    const next = {
      hostname: patch.hostname === undefined ? hostname : String(patch.hostname).trim() || hostname,
      networkName: patch.networkName === undefined ? networkName : String(patch.networkName).trim(),
      networkSecret: patch.networkSecret === undefined ? networkSecret : String(patch.networkSecret),
      ipv4: patch.ipv4 === undefined ? virtualIpv4 : normalizeEasytierIpv4(patch.ipv4),
      peers: patch.peers === undefined ? peers.join(' ') : (patch.peers || ''),
      listenPort: patch.listenPort === undefined ? listenPort : (Number(patch.listenPort) || 11010),
    }
    hostname = next.hostname
    networkName = next.networkName
    networkSecret = next.networkSecret
    virtualIpv4 = next.ipv4
    peers = parseEasytierPeers(next.peers)
    listenPort = next.listenPort
    writeOverrides()
    applyState({
      hostname,
      networkName,
      secretSet: networkSecret !== '',
      ipv4: virtualIpv4,
      listenPort,
    })
    // 不在这里重启：调用方（POST /mgw/easytier）统一做一次 stop + start，避免连续两次拉起。
    return snapshot()
  }

  function describe() {
    return {
      core: binary.core,
      configFile,
      logDir,
      stateDir,
      peers: [...peers],
      mode,
      hostname,
      networkName,
      ipv4: virtualIpv4,
      secretSet: networkSecret !== '',
      peers: [...peers],
      listenPort,
    }
  }

  return {
    start,
    stop,
    refresh,
    snapshot,
    describe,
    configure,
    mode,
    get networkName() { return networkName },
    // 只给配对载荷用（扫码即授权）；状态接口里仍然只有 secretSet 布尔值。
    get networkSecret() { return networkSecret },
  }
}