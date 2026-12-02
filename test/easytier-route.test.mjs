import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { once } from 'node:events'
import plugin from '../lib/index.mjs'
import { createTestConnection } from './helpers/peer.mjs'

// EasyTier 线路的网关侧契约：状态字段、/mgw/easytier 启停、route=easytier 的配对门槛，
// 以及 /mgw/connection 把地址连同 route 一起落盘。
async function boot(overrides = {}) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'et-route-'))
  let management
  let dispose
  const server = http.createServer((req, res) => {
    if (management) management.handler(req, res)
    else res.writeHead(404).end()
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const port = server.address().port
  const ctx = {
    connection: createTestConnection(),
    agentDefaultModel: {},
    inject() {},
    webServer: {
      port,
      register(route) { management = route; return () => { management = undefined } },
      registerUpgrade() { return () => {} },
    },
    typertGateway: {
      async invoke() { return { items: [] } },
      async stream() {
        return (async function* () {
          try { await new Promise((resolve) => setTimeout(resolve, 60_000)) } catch { /* cancelled */ }
        })()
      },
    },
    on() { return () => {} },
    effect(factory) { dispose = factory() },
  }
  plugin.apply(ctx, {
    requireAuth: false,
    gatewayEnabled: true,
    adminLoopbackOnly: true,
    pairingTtlMs: 60_000,
    deviceFile: path.join(temp, 'devices.json'),
    logFile: path.join(temp, 'gateway.log'),
    publicUrlFile: path.join(temp, 'missing-public-url'),
    tailscaleMode: 'off',
    lanEnabled: true,
    lanHost: '127.0.0.1',
    lanPort: 0,
    easytierStateDir: path.join(temp, 'easytier'),
    ...overrides,
  })
  const base = `http://127.0.0.1:${port}`
  const raw = async (route, body) => {
    const response = await fetch(`${base}/mgw/${route}`, body === undefined ? {} : {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    let json = null
    try { json = await response.json() } catch { /* empty body */ }
    return { status: response.status, body: json }
  }
  return {
    base,
    raw,
    stateDir: path.join(temp, 'easytier'),
    async status() { return (await raw('status')).body },
    async close() {
      try { if (typeof dispose === 'function') dispose() } catch { /* ignore */ }
      server.closeAllConnections()
      await new Promise((resolve) => server.close(resolve))
      fs.rmSync(temp, { recursive: true, force: true })
    },
  }
}

async function waitFor(hit, label) {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const value = await hit()
    if (value) return value
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
  throw new Error(`timed out waiting for ${label}`)
}

test('状态里带 easytier 快照，未配置网络名时不启动', async () => {
  const app = await boot()
  try {
    const easytier = await waitFor(async () => {
      const status = await app.status()
      return status.easytier && status.easytier.error ? status.easytier : null
    }, 'easytier disabled notice')
    assert.equal(easytier.state, 'disabled')
    assert.equal(easytier.enabled, false)
    assert.equal(easytier.mode, 'auto')
    assert.equal(easytier.networkName, '')
    assert.equal(easytier.secretSet, false)
    assert.deepEqual(easytier.urls, [])
    assert.equal(easytier.wsUrl, '')
    assert.equal(easytier.loopbackReady, true)
    assert.equal(easytier.listening, true)
    assert.match(easytier.error, /网络名/)
    assert.ok(Array.isArray(easytier.peers))
    assert.equal(typeof easytier.version, 'string')
    // 配对路线的落盘字段与 route 一起暴露，面板据此回填地址。
    const status = await app.status()
    assert.equal(typeof status.easytierUrl, 'string')
  } finally {
    await app.close()
  }
})

test('/mgw/easytier 提供快照，启停在未配置网络名时明确拒绝', async () => {
  const app = await boot()
  try {
    const snapshot = await app.raw('easytier')
    assert.equal(snapshot.status, 200)
    assert.equal(snapshot.body.state, 'disabled')
    assert.equal(typeof snapshot.body.rpcPort, 'number')
    const start = await app.raw('easytier', { action: 'start' })
    assert.equal(start.status, 400)
    assert.match(String(start.body && start.body.message), /网络名/)
  } finally {
    await app.close()
  }
})

test('easytierMode=off 时拒绝任何启动请求', async () => {
  const app = await boot({ easytierMode: 'off', easytierNetworkName: 'home', easytierIpv4: '10.126.126.1' })
  try {
    const snapshot = await app.raw('easytier')
    assert.equal(snapshot.status, 200)
    assert.equal(snapshot.body.state, 'disabled')
    const start = await app.raw('easytier', { action: 'start' })
    assert.equal(start.status, 400)
    assert.match(String(start.body && start.body.message), /disabled/)
  } finally {
    await app.close()
  }
})

test('route=easytier 在节点未运行时返回 409 而不是给出假地址', async () => {
  const app = await boot()
  try {
    const pairing = await app.raw('pair', { route: 'easytier' })
    assert.equal(pairing.status, 409)
    assert.match(String(pairing.body && pairing.body.message), /EasyTier/)
  } finally {
    await app.close()
  }
})

test('/mgw/connection 接受 route=easytier + 私有 ws 地址并落盘', async () => {
  const app = await boot()
  try {
    const saved = await app.raw('connection', { route: 'easytier', easytierUrl: 'ws://10.126.126.1:3081/ws/mobile' })
    assert.equal(saved.status, 200)
    assert.equal(saved.body.pairingRoute, 'easytier')
    assert.equal(saved.body.easytierUrl, 'ws://10.126.126.1:3081/ws/mobile')
    const status = await app.status()
    assert.equal(status.pairingRoute, 'easytier')
    assert.equal(status.easytierUrl, 'ws://10.126.126.1:3081/ws/mobile')
    // 公网 wss 与 Tailscale 网段都不属于 EasyTier 网络，必须拒绝且不覆盖已存地址。
    for (const bad of ['wss://gw.example.com/ws/mobile', 'ws://100.100.1.1:3081/ws/mobile']) {
      const rejected = await app.raw('connection', { route: 'easytier', easytierUrl: bad })
      assert.equal(rejected.status, 400, bad)
      const untouched = await app.status()
      assert.equal(untouched.easytierUrl, 'ws://10.126.126.1:3081/ws/mobile')
    }
    // 清空地址仍然保留路线选择，避免面板回填陈旧地址。
    const cleared = await app.raw('connection', { route: 'easytier', easytierUrl: '' })
    assert.equal(cleared.status, 200)
    assert.equal(cleared.body.easytierUrl, '')
  } finally {
    await app.close()
  }
})

test('配置齐全但二进制缺失时，启动请求返回 failed 而不是拒绝', async () => {
  const app = await boot({
    easytierMode: 'embedded',
    easytierNetworkName: 'home',
    easytierIpv4: '10.126.126.1',
    easytierCorePath: path.join(os.tmpdir(), 'definitely-missing-easytier-core'),
  })
  try {
    const started = await app.raw('easytier', { action: 'start' })
    assert.equal(started.status, 200)
    assert.equal(started.body.state, 'failed')
    assert.match(String(started.body.error), /easytierCorePath not found/)
    assert.equal(started.body.networkName, 'home')
    assert.equal(started.body.ipv4, '10.126.126.1')
    // 节点没进入 running，地址依然不外发。
    assert.deepEqual(started.body.urls, [])
    assert.equal(started.body.wsUrl, '')
  } finally {
    await app.close()
  }
})

test('缺虚拟 IPv4 时启动被拒绝，并说清去哪儿填', async () => {
  const app = await boot({ easytierMode: 'embedded', easytierNetworkName: 'home', easytierIpv4: '' })
  try {
    const started = await app.raw('easytier', { action: 'start' })
    assert.equal(started.status, 400)
    assert.match(String(started.body && started.body.message), /虚拟 IPv4/)
  } finally {
    await app.close()
  }
})

test('面板保存的网络设置写进覆盖文件并立刻生效', async () => {
  const app = await boot()
  try {
    const saved = await app.raw('easytier', {
      networkName: 'home-net',
      networkSecret: 'sec-271',
      ipv4: '10.126.126.1',
      peers: 'tcp://192.168.0.114:11020',
      listenPort: 11020,
      action: 'stop',
    })
    assert.equal(saved.status, 200)
    assert.equal(saved.body.networkName, 'home-net')
    assert.equal(saved.body.ipv4, '10.126.126.1')
    assert.equal(saved.body.secretSet, true)
    assert.equal(saved.body.listenPort, 11020)
    const overrides = JSON.parse(fs.readFileSync(path.join(app.stateDir, 'easytier-overrides.json'), 'utf8'))
    assert.equal(overrides.networkName, 'home-net')
    assert.equal(overrides.peers, 'tcp://192.168.0.114:11020')
    // 重新读一次快照：设置是持久的，重启 DSH 后由覆盖文件恢复
    const fresh = await app.raw('easytier')
    assert.equal(fresh.body.networkName, 'home-net')
    assert.equal(fresh.body.ipv4, '10.126.126.1')
  } finally {
    await app.close()
  }
})

test('GET /mgw/easytier 给出自动填写建议值，节点名按平台区分', async () => {
  const app = await boot()
  try {
    const status = await app.raw('easytier')
    const suggested = status.body.suggested
    assert.equal(suggested.networkName, 'dsh-easytier')
    assert.match(suggested.hostname, /^dsh-easytier-(win|mac|linux|freebsd)$/)
    assert.equal(suggested.ipv4, '10.144.144.1')
    assert.match(suggested.networkSecret, /^[A-Za-z0-9]{20}$/)
    // 面板可改节点名，改完状态里立刻反映
    const saved = await app.raw('easytier', { hostname: 'dsh-easytier-自定义', action: 'stop' })
    assert.equal(saved.body.hostname, 'dsh-easytier-自定义')
  } finally {
    await app.close()
  }
})

test('route=easytier 的配对载荷带上网络参数，供手机自动填写', async () => {
  const app = await boot({ easytierNetworkName: 'home-net', easytierIpv4: '10.126.126.1' })
  try {
    const pair = await app.raw('pair', { route: 'easytier', publicUrl: 'ws://10.126.126.1:3081/ws/mobile' })
    assert.equal(pair.status, 201)
    const info = pair.body.payload.easytier
    assert.ok(info, 'payload.easytier')
    assert.equal(info.network, 'home-net')
    assert.equal(info.gatewayIpv4, '10.126.126.1')
    assert.match(String(info.secret), /^[A-Za-z0-9]{20}$/)
    // 手机侧据此算出自己的虚拟 IP（网关 .1 → 手机 .2）与节点名
    assert.ok(info.listenPort > 0, 'lan port carried in payload')
    // 载荷里的对端必须同时含局域网直连与公共中继：换到蜂窝/外部 Wi-Fi 后靠后者自动重连
    assert.match(String(info.peers), /tcp:\/\//)
    assert.match(String(info.peers), /public\.easytier\.top:11010/)
    assert.match(String(info.peers), /udp:\/\/public\.easytier\.top:11010/)
  } finally {
    await app.close()
  }
})

// route=auto 只在 EasyTier 节点真的在跑、且回环就绪时才把虚拟网地址与网络参数带上；
// 否则只是给手机一个连不上的地址，每次连接多等一次超时。这里覆盖「未运行时不带」这一保守路径
// （运行态需要真实内核二进制，在 easytier-node.test.mjs 里覆盖）。
test('route=auto 的候选次序：局域网与 EasyTier 属于「在家」档，排在 Tailscale 与公网之前', async () => {
  const app = await boot({ easytierNetworkName: '', easytierMode: 'off' })
  try {
    const lan = 'ws://192.168.1.20:3081/ws/mobile'
    const publicWss = 'wss://203.0.113.10/ws/mobile'
    const pair = await app.raw('pair', { route: 'auto', publicUrl: publicWss, lanUrl: lan, appUrl: lan })
    assert.equal(pair.status, 201)
    const endpoints = pair.body.payload.endpoints || []
    assert.ok(endpoints.length > 0, 'endpoints present')
    // 局域网候选必须排在公网之前（手机在家先连本地链路）
    const lanIdx = endpoints.findIndex((url) => /192\.168\.1\.20/.test(String(url)))
    const publicIdx = endpoints.findIndex((url) => /203\.0\.113\.10|wss:/.test(String(url)))
    assert.ok(lanIdx >= 0, 'lan endpoint carried')
    if (publicIdx >= 0) assert.ok(lanIdx < publicIdx, 'lan before public')
    // 未运行的 EasyTier 不参与，避免每次连接多等一次超时
    assert.equal(pair.body.payload.easytier, undefined)
    for (const url of endpoints) assert.doesNotMatch(String(url), /10\.126\.126\./)
  } finally {
    await app.close()
  }
})

test('route=auto 在 EasyTier 未运行时不下发虚拟网地址与网络参数', async () => {
  const app = await boot({ easytierNetworkName: '', easytierMode: 'off' })
  try {
    const lan = 'ws://192.168.1.20:3081/ws/mobile'
    const pair = await app.raw('pair', { route: 'auto', publicUrl: lan, lanUrl: lan, appUrl: lan })
    assert.equal(pair.status, 201)
    assert.equal(pair.body.payload.easytier, undefined, 'idle node must not leak easytier params')
    const endpoints = pair.body.payload.endpoints || []
    // 自动路线的候选里不该出现 EasyTier 虚拟网段地址
    for (const url of endpoints) {
      assert.doesNotMatch(String(url), /10\.126\.126\./, 'idle node must not add easytier endpoint')
    }
  } finally {
    await app.close()
  }
})
