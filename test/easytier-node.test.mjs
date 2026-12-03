import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  createEasytierNode,
  easytierConfigToml,
  easytierNodeArgs,
  lanLoopbackReachable,
  normalizeEasytierIpv4,
  normalizeEasytierMode,
  parseEasytierNodeTable,
  parseEasytierPeerTable,
  parseEasytierPeers,
} from '../lib/easytier-node.mjs'

test('mode 只接受 off/auto/embedded，未知值退回 auto', () => {
  assert.equal(normalizeEasytierMode('off'), 'off')
  assert.equal(normalizeEasytierMode(' Embedded '), 'embedded')
  assert.equal(normalizeEasytierMode(''), 'auto')
  assert.equal(normalizeEasytierMode('nonsense'), 'auto')
})

test('虚拟 IPv4 归一化并拒绝不合法输入', () => {
  assert.equal(normalizeEasytierIpv4(' 10.126.126.1 '), '10.126.126.1')
  assert.equal(normalizeEasytierIpv4(''), '')
  assert.equal(normalizeEasytierIpv4('10.0.0.001'), '10.0.0.1')
  assert.throws(() => normalizeEasytierIpv4('10.126.126'), /virtual IPv4/)
  assert.throws(() => normalizeEasytierIpv4('10.126.126.256'), /virtual IPv4/)
})

test('对等节点地址支持逗号/空格/换行分隔并去重', () => {
  assert.deepEqual(
    parseEasytierPeers('tcp://public.easytier.top:11010, udp://1.2.3.4:11010\n ws://example.com:11010 tcp://public.easytier.top:11010'),
    ['tcp://public.easytier.top:11010', 'udp://1.2.3.4:11010', 'ws://example.com:11010'],
  )
  assert.deepEqual(parseEasytierPeers(''), [])
  assert.deepEqual(parseEasytierPeers('public.easytier.top:11010'), [], '缺少协议前缀的地址会被丢弃')
})

test('配置文件写入网络身份、虚拟 IP 与 no_tun，且默认用 DHCP', () => {
  const text = easytierConfigToml({
    hostname: 'dsh-gateway-win',
    ipv4: '10.126.126.1',
    listenPort: 11010,
    networkName: 'home',
    networkSecret: 'secret-"quoted"',
  })
  assert.match(text, /^hostname = "dsh-gateway-win"$/m)
  assert.match(text, /^instance_name = "dsh-weapp-gateway"$/m)
  assert.match(text, /^ipv4 = "10\.126\.126\.1"$/m)
  assert.match(text, /^listeners = \["tcp:\/\/0\.0\.0\.0:11010"\]$/m)
  assert.match(text, /^\[network_identity\]$/m)
  assert.match(text, /^network_name = "home"$/m)
  assert.match(text, /^network_secret = "secret-\\"quoted\\""$/m)
  assert.match(text, /^\[flags\]$/m)
  assert.match(text, /^no_tun = true$/m)
  const dhcp = easytierConfigToml({ ipv4: '' })
  assert.match(dhcp, /^dhcp = true$/m)
  assert.doesNotMatch(dhcp, /^ipv4 = /m)
})

test('manager 级参数带 config-file 与 rpc-portal，不把密钥放到命令行', () => {
  const args = easytierNodeArgs({ configFile: '/tmp/easytier.toml', rpcPort: 15878, fileLogDir: '/tmp/logs' })
  assert.deepEqual(args.slice(0, 4), ['--config-file', '/tmp/easytier.toml', '--rpc-portal', '127.0.0.1:15878'])
  assert.ok(args.includes('--file-log-dir'))
  assert.ok(!args.join(' ').includes('secret'))
})

test('easytier-cli node 表格解析出虚拟 IP、主机名与监听器', () => {
  const table = [
    '| Virtual IP     | 10.126.126.9/24     |',
    '|----------------|---------------------|',
    '| Hostname       | dsh-gateway-win     |',
    '| Interface IPv4 | 192.168.0.114       |',
    '| Listener 0     | tcp://0.0.0.0:11010 |',
  ].join('\n')
  assert.deepEqual(parseEasytierNodeTable(table), {
    ipv4: '10.126.126.9',
    hostname: 'dsh-gateway-win',
    listeners: ['tcp://0.0.0.0:11010'],
    interfaces: ['192.168.0.114'],
  })
  assert.equal(parseEasytierNodeTable('').ipv4, '')
})

test('easytier-cli peer 表格解析对等节点', () => {
  const table = [
    '| ipv4            | hostname | cost  | lat(ms) | loss | rx      | tx      | tunnel | NAT            | version        |',
    '|-----------------|----------|-------|---------|------|---------|---------|--------|----------------|----------------|',
    '| 10.126.126.1/24 | gw       | Local | -       | -    | -       | -       | -      | PortRestricted | 2.6.4-8428a89d |',
    '| 10.126.126.2/24 | phone    | p2p   | 0.76    | 0.0% | 1.47 kB | 1.87 kB | tcp    | PortRestricted | 2.6.4-8428a89d |',
  ].join('\n')
  const peers = parseEasytierPeerTable(table)
  // cost=Local 的那行是本机自己，不算「对端」：手机端只数真正连到的节点，
  // 网关若不排除本机就会永远比手机多 1，看起来像两端状态不一致。
  assert.equal(peers.length, 1)
  assert.deepEqual(peers[0], {
    ipv4: '10.126.126.2',
    hostname: 'phone',
    cost: 'p2p',
    latencyMs: 0.76,
    tunnel: 'tcp',
    nat: 'PortRestricted',
  })
  assert.deepEqual(parseEasytierPeerTable(''), [])
})

test('局域网监听必须包含回环地址，EasyTier 才能把入站流量交给网关', () => {
  for (const host of ['', '0.0.0.0', '::', '[::]', '127.0.0.1', 'localhost']) assert.equal(lanLoopbackReachable(host), true, host)
  for (const host of ['192.168.1.10', '::1', '10.0.0.1']) assert.equal(lanLoopbackReachable(host), false, host)
})

test('未配置网络名时不启动、也不下载二进制', async () => {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'et-node-unit-'))
  let ensured = 0
  const node = createEasytierNode({
    mode: 'auto',
    stateDir,
    ipv4: '10.126.126.1',
    wsPort: 3081,
    ensureBinary: async () => { ensured += 1; return { core: '/nonexistent', cli: '' } },
  })
  const snapshot = await node.start()
  assert.equal(snapshot.state, 'disabled')
  assert.equal(snapshot.enabled, false)
  assert.match(snapshot.error, /网络名/)
  assert.equal(ensured, 0)
  fs.rmSync(stateDir, { recursive: true, force: true })
})

test('缺少虚拟 IPv4 时明确报错而不是静默 DHCP', async () => {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'et-node-unit-'))
  const node = createEasytierNode({ mode: 'embedded', networkName: 'lab', stateDir, wsPort: 3081, ensureBinary: async () => ({ core: '', cli: '' }) })
  const snapshot = await node.start()
  assert.equal(snapshot.state, 'failed')
  assert.match(snapshot.error, /虚拟 IPv4/)
  fs.rmSync(stateDir, { recursive: true, force: true })
})

test('off 模式直接 disabled', async () => {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'et-node-unit-'))
  const node = createEasytierNode({ mode: 'off', networkName: 'lab', stateDir })
  const snapshot = await node.start()
  assert.equal(snapshot.state, 'disabled')
  assert.equal(snapshot.enabled, false)
  fs.rmSync(stateDir, { recursive: true, force: true })
})

test('二进制缺失时进入 failed 并保留可读原因', async () => {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'et-node-unit-'))
  const node = createEasytierNode({
    mode: 'embedded',
    networkName: 'lab',
    ipv4: '10.126.126.1',
    stateDir,
    wsPort: 3081,
    ensureBinary: async () => { throw new Error('EasyTier has no release build for plan9/ia32') },
  })
  const snapshot = await node.start()
  assert.equal(snapshot.state, 'failed')
  assert.match(snapshot.error, /no release build/)
  fs.rmSync(stateDir, { recursive: true, force: true })
})

test('自定义 corePath 优先于下载，且缺失时报错', async () => {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'et-node-unit-'))
  const node = createEasytierNode({
    mode: 'embedded',
    networkName: 'lab',
    ipv4: '10.126.126.1',
    stateDir,
    wsPort: 3081,
    corePath: path.join(stateDir, 'missing-core'),
    ensureBinary: async () => { throw new Error('must not download') },
  })
  const snapshot = await node.start()
  assert.equal(snapshot.state, 'failed')
  assert.match(snapshot.error, /easytierCorePath not found/)
  fs.rmSync(stateDir, { recursive: true, force: true })
})

test('面板保存的设置写进覆盖文件，并能在下个实例里读回', async () => {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'et-node-unit-'))
  const first = createEasytierNode({ mode: 'auto', stateDir, wsPort: 3081, ensureBinary: async () => ({ core: '', cli: '' }) })
  await first.configure({ networkName: 'home-net', networkSecret: 's3cret', ipv4: '10.126.126.1', peers: 'tcp://1.2.3.4:11010', listenPort: 11020 })
  const overrides = JSON.parse(fs.readFileSync(path.join(stateDir, 'easytier-overrides.json'), 'utf8'))
  assert.equal(overrides.networkName, 'home-net')
  assert.equal(overrides.ipv4, '10.126.126.1')
  assert.equal(overrides.listenPort, 11020)
  const second = createEasytierNode({ mode: 'auto', stateDir, wsPort: 3081, ensureBinary: async () => ({ core: '', cli: '' }) })
  const described = second.describe()
  assert.equal(described.networkName, 'home-net')
  assert.equal(described.ipv4, '10.126.126.1')
  assert.equal(described.listenPort, 11020)
  assert.equal(second.snapshot().networkName, 'home-net')
  assert.equal(second.snapshot().secretSet, true)
  // 非法 IPv4 必须被拒绝，不能静默写入
  await assert.rejects(first.configure({ ipv4: '10.126' }), /virtual IPv4/)
  fs.rmSync(stateDir, { recursive: true, force: true })
})