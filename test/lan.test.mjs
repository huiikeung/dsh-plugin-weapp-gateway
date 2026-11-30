import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const assert = require('node:assert/strict')
const fs = require('node:fs')
const http = require('node:http')
const net = require('node:net')
const os = require('node:os')
const path = require('node:path')
const { once } = require('node:events')
const { spawn } = require('node:child_process')
const WebSocket = require('ws')
const plugin = (await import('../lib/index.mjs')).default
const { createTestConnection } = await import('./helpers/peer.mjs')

function expectRejected(url, options = {}) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url, options)
    ws.once('open', () => reject(new Error('expected WebSocket rejection')))
    ws.once('unexpected-response', (_request, response) => resolve(response.statusCode))
    ws.once('error', () => {})
  })
}

function waitForMessage(ws, kind) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timed out waiting for ${kind}`)), 2000)
    const onMessage = (data) => {
      const frame = JSON.parse(data.toString())
      if (frame.kind !== kind) return
      clearTimeout(timer)
      ws.off('message', onMessage)
      resolve(frame)
    }
    ws.on('message', onMessage)
  })
}

async function waitForLanStatus(base) {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const status = await (await fetch(`${base}/mgw/status`)).json()
    if (status.lan && (status.lan.listening || status.lan.error)) return status
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
  throw new Error('LAN listener did not become ready')
}

;(async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-mobile-lan-'))
  const portProbe = net.createServer()
  portProbe.listen(0, '127.0.0.1')
  await once(portProbe, 'listening')
  const cloudflarePort = portProbe.address().port
  portProbe.close()
  await once(portProbe, 'close')
  const fakeCloudflared = path.join(temp, 'fake-cloudflared')
  const fakeCloudflaredScript = path.join(temp, 'fake-cloudflared.js')
  fs.writeFileSync(fakeCloudflaredScript, 'if (process.argv.includes("--url")) process.stderr.write("https://sample-quick.trycloudflare.com\\n")\nprocess.stderr.write("Registered tunnel connection\\n")\nsetInterval(() => {}, 1000)\n')
  // Windows 上假二进制没法直接 exec：shebang 脚本报 ENOENT，.cmd 在 Node 24 起报 EINVAL。
  // 经 spawnProcess 注入一层，把假二进制映射成 node <脚本>；POSIX 行为不变。
  const spawnProcess = (binary, args, options) => binary === fakeCloudflared
    ? spawn(process.execPath, [fakeCloudflaredScript, ...args], options)
    : spawn(binary, args, options)
  let managementRoute
  let upgradeRoute
  let disposePlugin
  const server = http.createServer((req, res) => {
    if (managementRoute && (req.url === managementRoute.path || req.url.startsWith(`${managementRoute.path}/`))) {
      managementRoute.handler(req, res)
      return
    }
    res.writeHead(404).end()
  })
  const webServer = {
    port: 0,
    register(route) { managementRoute = route; return () => { managementRoute = undefined } },
    registerUpgrade(route) { upgradeRoute = route; return () => { upgradeRoute = undefined } },
  }
  server.on('upgrade', (req, socket, head) => {
    if (upgradeRoute) upgradeRoute.handler(req, socket, head)
    else socket.destroy()
  })
  const ctx = {
    connection: createTestConnection(),
    inject(names) {
      if (names.length === 1 && names[0] === 'accountController') return
      assert.deepEqual(names, ['workspaceChanges'])
    },
    webServer,
    typertGateway: {
      async invoke() { throw new Error('unexpected Remote invocation') },
      async stream(request) {
        return (async function* () {
          if (request.namespace === 'workspace' && request.method === 'follow') {
            yield { type: 'baseline', value: { items: [], archivedSessionIds: [] } }
            while (!request.signal.aborted) await new Promise((resolve) => setTimeout(resolve, 5))
          }
          if (request.namespace === 'session' && request.method === 'control') {
            yield { type: 'baseline', value: { projections: {} } }
            while (!request.signal.aborted) await new Promise((resolve) => setTimeout(resolve, 5))
          }
        })()
      },
    },
    agentDefaultModel: {},
    on() { return () => {} },
    effect(factory) { disposePlugin = factory() },
  }

  plugin.apply(ctx, {
    requireAuth: false,
    gatewayEnabled: true,
    gatewayWaitTimeoutMs: 60_000,
    adminLoopbackOnly: true,
    pairingTtlMs: 60_000,
    deviceFile: path.join(temp, 'devices.json'),
    logFile: path.join(temp, 'gateway.log'),
    publicUrlFile: path.join(temp, 'missing-public-url'),
    tailscaleMode: 'off',
    lanEnabled: true,
    lanHost: '127.0.0.1',
    lanPort: 0,
    cloudflarePort,
    cloudflaredPath: fakeCloudflared,
    spawnProcess,
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  webServer.port = server.address().port
  const base = `http://127.0.0.1:${webServer.port}`

  const status = await waitForLanStatus(base)
  assert.equal(status.cloudflare.supported, ['darwin', 'win32', 'linux'].includes(process.platform))
  assert.equal(status.lan.enabled, true)
  assert.equal(status.lan.listening, true)
  assert.equal(status.lan.requireAuth, true)
  assert.equal(status.lan.error, null)
  assert.equal(status.lan.urls.length, 1)
  assert.deepEqual(status.tools, { restartWeb: false, stopWeb: false })
  // 后台服务能力：非 Linux 或非 dsh web 启动时 supported=false，且不可被任何调用开启。
  assert.equal(status.backgroundService.supported, false)
  for (const [origin, body, expected] of [
    [base, { enabled: true }, 409],
    [base, { enabled: 'true' }, 400],
    ['https://other.example', { enabled: true }, 403],
  ]) {
    const response = await fetch(`${base}/mgw/background-service`, {
      method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    })
    assert.equal(response.status, expected)
  }
  // Tailscale 地址由本机接口探测，只保证字段形状；本机没有 Tailscale 时为空数组。
  // 0.8.57 起内嵌 tailscale serve；0.8.62 起同时暴露节点来源与节点快照（node/nodeSource）。
  assert.deepEqual(Object.keys(status.tailscale).sort(), ['addresses', 'node', 'nodeSource', 'serve', 'serveUrl', 'urls'])
  assert.ok(Array.isArray(status.tailscale.addresses) && Array.isArray(status.tailscale.urls))
  assert.equal(typeof status.tailscale.serveUrl, 'string')
  assert.equal(typeof status.tailscale.serve, 'object')
  assert.equal(typeof status.tailscale.node, 'object')
  assert.ok(['system', 'embedded', 'none'].includes(status.tailscale.nodeSource))
  assert.ok(status.tailscale.urls.every((url) => url.startsWith('ws://') && url.endsWith('/ws/mobile')))
  for (const action of ['restart-web', 'stop-web']) {
    const unavailable = await fetch(`${base}/mgw/tools/${action}`, {
      method: 'POST', headers: { Origin: base },
    })
    assert.equal(unavailable.status, 409)
    const rejected = await fetch(`${base}/mgw/tools/${action}`, {
      method: 'POST', headers: { Origin: 'https://other.example' },
    })
    assert.equal(rejected.status, 403)
  }
  const lanUrl = status.lan.urls[0]
  assert.equal(lanUrl, `ws://127.0.0.1:${status.lan.port}/ws/mobile`)

  // Main loopback listener follows the debug switch, but LAN never does.
  assert.equal(await expectRejected(lanUrl), 401)

  const lanHttp = await fetch(`http://127.0.0.1:${status.lan.port}/mgw/status`)
  assert.equal(lanHttp.status, 404)

  const pairResponse = await fetch(`${base}/mgw/pair`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: base },
    body: JSON.stringify({ name: 'LAN iPhone', publicUrl: lanUrl }),
  })
  assert.equal(pairResponse.status, 201)
  const pair = await pairResponse.json()
  assert.equal(pair.payload.publicUrl, lanUrl)
  assert.equal(pair.payload.gatewayId, status.gatewayId)
  assert.ok(pair.payload.endpoints.includes(lanUrl))
  assert.ok(status.endpoints.includes(lanUrl))

  // Tailscale 专用路线：只使用 ws:// Tailscale 地址，不泄露公网/中继信息，
  // 也不生成小程序路线（线上小程序要求 wss 域名）。
  const tailscalePairResponse = await fetch(`${base}/mgw/pair`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: base },
    body: JSON.stringify({ route: 'tailscale', publicUrl: 'ws://100.101.102.103:3081/ws/mobile' }),
  })
  assert.equal(tailscalePairResponse.status, 201)
  const tailscalePair = await tailscalePairResponse.json()
  assert.equal(tailscalePair.payload.publicUrl, 'ws://100.101.102.103:3081/ws/mobile')
  assert.ok(tailscalePair.payload.endpoints.includes('ws://100.101.102.103:3081/ws/mobile'))
  assert.ok(tailscalePair.payload.endpoints.every((url) => /^ws:\/\/(100\.|\[fd7a:)/.test(url)),
    'Tailscale pairing advertises only ws:// Tailscale addresses')
  assert.deepEqual(tailscalePair.payload.routes, { lan: tailscalePair.payload.endpoints })
  assert.equal('miniProgramRoute' in tailscalePair.payload, false)

  const badTailscale = await fetch(`${base}/mgw/pair`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: base },
    body: JSON.stringify({ route: 'tailscale', publicUrl: 'ws://192.168.1.20:3081/ws/mobile' }),
  })
  assert.equal(badTailscale.status, 409, 'Tailscale pairing rejects non-Tailscale addresses')

  const deviceId = '7bb30e78-4a31-4478-aae1-00a41d280637'
  const ws = new WebSocket(
    lanUrl,
    ['dsh-mobile-v1', `dsh-pair.${pair.payload.pairingCode}`],
    { headers: { 'X-DSH-Device-ID': deviceId } },
  )
  const pairedPromise = waitForMessage(ws, 'paired')
  const helloPromise = waitForMessage(ws, 'hello')
  await once(ws, 'open')
  const paired = await pairedPromise
  const hello = await helloPromise
  assert.equal(hello.authenticated, true)
  assert.equal(hello.port, status.lan.port)
  assert.equal(typeof paired.token, 'string')
  assert.equal(paired.gatewayId, status.gatewayId)
  assert.equal(hello.gatewayId, status.gatewayId)

  // The LAN listener tags its sockets: the trusted-device row badges 局域网.
  const deviceById = async (id) => {
    const body = await (await fetch(`${base}/mgw/devices`)).json()
    return body.devices.find((row) => row.id === id)
  }
  // The server's close handler can trail the client's close event, so route
  // teardown is awaited by polling instead of a single snapshot.
  const waitForRoutes = async (id, expected) => {
    for (let attempt = 0; attempt < 50; attempt += 1) {
      const routes = (await deviceById(id)).routes
      if (JSON.stringify(routes) === JSON.stringify(expected)) return routes
      await new Promise((resolve) => setTimeout(resolve, 20))
    }
    throw new Error(`device ${id} routes did not become ${JSON.stringify(expected)}`)
  }
  const lanDevice = await deviceById(paired.device.id)
  assert.equal(lanDevice.online, true)
  assert.deepEqual(lanDevice.routes, ['lan'])

  // A token paired through LAN identifies the same gateway on the host listener.
  const main = new WebSocket(`ws://127.0.0.1:${webServer.port}/ws/mobile`, {
    headers: { Authorization: `Bearer ${paired.token}`, 'X-DSH-Device-ID': deviceId },
  })
  const mainHelloPromise = waitForMessage(main, 'hello')
  await once(main, 'open')
  assert.equal((await mainHelloPromise).gatewayId, hello.gatewayId)
  // The second channel arrives on the main listener, so the row now badges
  // 局域网 and 公网 at once; closing it leaves the LAN badge alone.
  const dualRouteDevice = await deviceById(paired.device.id)
  assert.equal(dualRouteDevice.connections, 2)
  assert.deepEqual(dualRouteDevice.routes, ['lan', 'public'])
  main.close()
  await once(main, 'close')
  assert.deepEqual(await waitForRoutes(paired.device.id, ['lan']), ['lan'])

  if (['darwin', 'win32', 'linux'].includes(process.platform)) {
    const configured = await fetch(`${base}/mgw/cloudflare`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: base },
      body: JSON.stringify({ enabled: true, mode: 'named', hostname: 'gateway.example.com', token: 'eyJ.test-token' }),
    })
    assert.equal(configured.status, 200)
    const tunnelStatus = await configured.json()
    assert.equal(tunnelStatus.publicUrl, 'wss://gateway.example.com/ws/mobile')
    assert.equal(tunnelStatus.gatewayMode, 'persistent')
    assert.equal(JSON.stringify(tunnelStatus).includes('eyJ.test-token'), false)
    const tunnelUrl = `ws://127.0.0.1:${cloudflarePort}/ws/mobile`
    assert.equal((await fetch(`http://127.0.0.1:${cloudflarePort}/mgw/status`)).status, 404)
    // The main listener's Debug switch is off, but the tunnel still requires a device.
    assert.equal(await expectRejected(tunnelUrl), 401)
    const nonce = 'a'.repeat(32)
    const probeHeaders = await new Promise((resolve, reject) => {
      const ws = new WebSocket(tunnelUrl, { headers: { 'X-DSH-Gateway-Probe': nonce } })
      ws.once('open', () => reject(new Error('probe must not authenticate')))
      ws.once('unexpected-response', (_request, response) => {
        assert.equal(response.statusCode, 401)
        resolve(response.headers)
        response.destroy()
      })
      ws.on('error', () => {})
    })
    assert.equal(probeHeaders['x-dsh-gateway-probe'], nonce)
    const checked = await fetch(`${base}/mgw/cloudflare/check`, { method: 'POST', headers: { Origin: base } })
    assert.equal(checked.status, 200)
    assert.equal(typeof (await checked.json()).publicReady, 'boolean')
    const forbiddenCheck = await fetch(`${base}/mgw/cloudflare/check`, { method: 'POST', headers: { Origin: 'https://other.example' } })
    assert.equal(forbiddenCheck.status, 403)
    const tunnelClient = new WebSocket(tunnelUrl, {
      headers: { Authorization: `Bearer ${paired.token}`, 'X-DSH-Device-ID': deviceId },
    })
    const tunnelHello = waitForMessage(tunnelClient, 'hello')
    await once(tunnelClient, 'open')
    assert.equal((await tunnelHello).authenticated, true)
    // The tunnel origin listener tags its sockets: the row badges
    // Cloudflare 外网 alongside the still-open LAN connection.
    const tunnelDevice = await deviceById(paired.device.id)
    assert.deepEqual(tunnelDevice.routes, ['lan', 'cloudflare'])
    tunnelClient.close()
    await once(tunnelClient, 'close')
    assert.deepEqual(await waitForRoutes(paired.device.id, ['lan']), ['lan'])
    let connected = false
    for (let attempt = 0; attempt < 50; attempt += 1) {
      const current = await (await fetch(`${base}/mgw/status`)).json()
      if (current.cloudflare.state === 'online') { connected = true; break }
      await new Promise((resolve) => setTimeout(resolve, 20))
    }
    assert.equal(connected, true)
    const live = await (await fetch(`${base}/mgw/status`)).json()
    assert.equal(live.endpoints.includes('wss://gateway.example.com/ws/mobile'), true)
    assert.equal(live.cloudflare.enabled, true)
    assert.equal(JSON.stringify(live).includes('eyJ.test-token'), false)
    // Windows 没有 POSIX 权限位（chmod 0o600 后仍是 0o666），只在 POSIX 上断言。
    if (process.platform !== 'win32') assert.equal(fs.statSync(`${path.join(temp, 'devices.json')}.cloudflare.json`).mode & 0o777, 0o600)
    const switched = await fetch(`${base}/mgw/cloudflare`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: base },
      body: JSON.stringify({ enabled: true, mode: 'quick' }),
    })
    assert.equal(switched.status, 200)
    let quickStatus
    for (let attempt = 0; attempt < 50; attempt += 1) {
      quickStatus = await (await fetch(`${base}/mgw/status`)).json()
      if (quickStatus.cloudflare.state === 'online') break
      await new Promise((resolve) => setTimeout(resolve, 20))
    }
    assert.equal(quickStatus.cloudflare.publicUrl, 'wss://sample-quick.trycloudflare.com/ws/mobile')
    assert.equal(quickStatus.publicUrl, quickStatus.cloudflare.publicUrl)
    assert.equal(quickStatus.endpoints.includes(quickStatus.cloudflare.publicUrl), true)
    const restarted = await fetch(`${base}/mgw/cloudflare/restart`, {
      method: 'POST', headers: { Origin: base },
    })
    assert.equal(restarted.status, 200)
    assert.equal((await restarted.json()).enabled, true)
    let reconnected = false
    for (let attempt = 0; attempt < 50; attempt += 1) {
      const current = await (await fetch(`${base}/mgw/status`)).json()
      if (current.cloudflare.state === 'online') { reconnected = true; break }
      await new Promise((resolve) => setTimeout(resolve, 20))
    }
    assert.equal(reconnected, true)
    const lanPairResponse = await fetch(`${base}/mgw/pair`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: base },
      body: JSON.stringify({ name: 'LAN preferred iPhone', publicUrl: lanUrl }),
    })
    assert.equal(lanPairResponse.status, 201)
    const lanPair = await lanPairResponse.json()
    assert.equal(lanPair.payload.publicUrl, lanUrl)
    assert.equal(lanPair.payload.endpoints[0], lanUrl)
    assert.equal(lanPair.payload.endpoints.includes(quickStatus.cloudflare.publicUrl), true)
    assert.equal(await expectRejected(tunnelUrl), 401)
    const disabled = await fetch(`${base}/mgw/cloudflare`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: base },
      body: JSON.stringify({ enabled: false }),
    })
    assert.equal(disabled.status, 200)
    assert.equal((await disabled.json()).enabled, false)
    const rejectedRestart = await fetch(`${base}/mgw/cloudflare/restart`, {
      method: 'POST', headers: { Origin: base },
    })
    assert.equal(rejectedRestart.status, 409)
  }

  ws.close()
  await once(ws, 'close')
  disposePlugin()
  server.close()
  await once(server, 'close')
  fs.rmSync(temp, { recursive: true })
  console.log('LAN LISTENER TESTS PASSED')
})().catch((error) => {
  console.error(error)
  process.exit(1)
})
