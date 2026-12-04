import assert from 'node:assert/strict'
import fs from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { EventEmitter, once } from 'node:events'
import { PassThrough } from 'node:stream'
import { createCloudflareTunnel } from '../lib/cloudflare-tunnel.mjs'

// cloudflared 退出后的重试策略：普通断开走指数退避（5s 起，封顶 2 分钟），
// 被 Cloudflare 限流（429）时固定等 5 分钟——越重试越被限流，不能沿用 10 秒硬编码。

async function freePort() {
  const server = net.createServer()
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const port = server.address().port
  server.close()
  await once(server, 'close')
  return port
}

function fakeSpawn(output) {
  const children = []
  const spawnProcess = () => {
    const child = new EventEmitter()
    child.stderr = new PassThrough()
    child.stdout = new PassThrough()
    child.killed = false
    child.kill = () => { child.killed = true; child.emit('exit', 0, 'SIGTERM') }
    children.push(child)
    setImmediate(() => {
      if (output) child.stderr.write(output)
      child.emit('exit', 1, null)
    })
    return child
  }
  return { children, spawnProcess }
}

async function waitForState(tunnel, predicate, label) {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const snapshot = tunnel.snapshot()
    if (predicate(snapshot)) return snapshot
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
  throw new Error('timed out waiting for ' + label + ': ' + JSON.stringify(tunnel.snapshot()))
}

async function boot(output) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-cloudflare-retry-'))
  const { children, spawnProcess } = fakeSpawn(output)
  const tunnel = createCloudflareTunnel({
    file: path.join(temp, 'cloudflare.json'),
    port: await freePort(),
    wsPath: '/ws/mobile',
    spawnProcess,
    prepareExecutable: async () => '/fake/cloudflared',
    probeEndpoint: async () => ({ state: 'reachable', message: 'mock route verified' }),
    isGatewayEnabled: () => true,
    onUpgrade: () => {},
  })
  return { tunnel, children, temp }
}

// 1) 429：进入 rate-limited，固定 5 分钟后再试，且不立即重拉进程
{
  const { tunnel, children, temp } = await boot('quick tunnel provisioning failed with status 429: [10000] Tunnelstore request failed\n')
  try {
    await tunnel.configure({ enabled: true, mode: 'quick' })
    const snapshot = await waitForState(tunnel, (s) => s.state === 'rate-limited', 'rate-limited')
    assert.match(snapshot.error, /限流/, 'error explains rate limiting in Chinese')
    assert.match(snapshot.error, /Quick Tunnel/, 'error points at quick tunnel mode')
    const delay = snapshot.retryAt - Date.now()
    assert.ok(delay > 280_000 && delay <= 300_000, 'waits ~5min before retrying, got ' + delay)
    assert.equal(snapshot.retryAttempt, 0, 'rate-limit path resets the backoff counter')
    // 限流窗口内不能重新 spawn
    await new Promise((resolve) => setTimeout(resolve, 120))
    assert.equal(children.length, 1, 'no immediate respawn while rate limited')
  } finally {
    tunnel.dispose()
    fs.rmSync(temp, { recursive: true, force: true })
  }
}

// 2) 普通断开：指数退避首次 5s（含 ≤20% 抖动），并累计 attempt
{
  const { tunnel, children, temp } = await boot('ERR failed to connect to edge, retrying\n')
  try {
    await tunnel.configure({ enabled: true, mode: 'quick' })
    const snapshot = await waitForState(tunnel, (s) => s.state === 'error', 'error state')
    const delay = snapshot.retryAt - Date.now()
    assert.ok(delay > 4_500 && delay <= 6_200, 'first retry is ~5s with jitter, got ' + delay)
    assert.equal(snapshot.retryAttempt, 1, 'attempt counter advances')
    await new Promise((resolve) => setTimeout(resolve, 120))
    assert.equal(children.length, 1, 'no immediate respawn before backoff elapses')
  } finally {
    tunnel.dispose()
    fs.rmSync(temp, { recursive: true, force: true })
  }
}

console.log('CLOUDFLARE RETRY TESTS PASSED')
