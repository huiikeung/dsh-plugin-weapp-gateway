import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import crypto from 'node:crypto'
import { spawn } from 'node:child_process'
import { ensureCloudflared } from './cloudflared-binary.mjs'
import { checkPublicEndpoint } from './public-endpoint-check.mjs'

function hostnameOf(value) {
  if (typeof value !== 'string') throw new TypeError('Cloudflare hostname is required')
  const hostname = value.trim().toLowerCase()
  if (hostname.length > 253 || !/^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/.test(hostname) ||
      !hostname.includes('.') || hostname.includes('..') ||
      hostname.split('.').some((label) => label.length > 63 || label.startsWith('-') || label.endsWith('-'))) {
    throw new TypeError('Cloudflare hostname must be a domain name, for example gateway.example.com')
  }
  return hostname
}

function tokenOf(value) {
  if (typeof value !== 'string' || !value.trim() || value.length > 8192 || /\s/.test(value)) {
    throw new TypeError('Cloudflare Tunnel Token must be a nonempty token without whitespace')
  }
  return value
}

function readState(file) {
  try {
    const value = JSON.parse(fs.readFileSync(file, 'utf8'))
    if (value?.version !== 1 || typeof value.enabled !== 'boolean' ||
        typeof value.hostname !== 'string' || typeof value.token !== 'string') {
      throw new TypeError('invalid Cloudflare Tunnel settings')
    }
    if (value.hostname) hostnameOf(value.hostname)
    if (value.token) tokenOf(value.token)
    value.mode ??= 'named'
    if (!['named', 'quick'].includes(value.mode)) throw new TypeError('invalid Cloudflare Tunnel mode')
    if (value.enabled && value.mode === 'named' && (!value.hostname || !value.token)) {
      throw new TypeError('enabled named tunnel has no hostname or token')
    }
    fs.chmodSync(file, 0o600)
    return value
  } catch (error) {
    if (error.code === 'ENOENT') return { version: 1, enabled: false, mode: 'quick', hostname: '', token: '' }
    throw new Error(`failed to load Cloudflare Tunnel settings ${file}: ${error.message}`, { cause: error })
  }
}

function writeState(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 })
  const temporary = `${file}.${process.pid}.${crypto.randomUUID()}.tmp`
  try {
    fs.writeFileSync(temporary, `${JSON.stringify(value)}\n`, { mode: 0o600, flag: 'wx' })
    fs.renameSync(temporary, file)
    fs.chmodSync(file, 0o600)
  } finally {
    fs.rmSync(temporary, { force: true })
  }
}

export function isCloudflareTunnelSupported(platform = process.platform) {
  return ['darwin', 'win32', 'linux'].includes(platform)
}

// A separate loopback listener exposes only the mobile WebSocket. In particular,
// Cloudflare can never reach the DSH WebUI or the /mgw management API through it.
export function createCloudflareTunnel({ file, port = 3082, wsPath, executable = 'cloudflared',
  supported = isCloudflareTunnelSupported(), isGatewayEnabled, onUpgrade, log = () => {}, spawnProcess = spawn,
  prepareExecutable = ensureCloudflared, probeEndpoint = checkPublicEndpoint,
  protocol = 'http2' } = {}) {
  let settings = supported ? readState(file) : { version: 1, enabled: false, mode: 'quick', hostname: '', token: '' }
  let server = null
  let child = null
  let preparing = null
  let retryTimer = null
  let disposed = false
  let phase = 'disabled'
  let error = null
  let quickUrl = null
  // 重试退避状态：cloudflared 退出后不能每 10 秒无条件重拉。
  // quick tunnel 遇到 429 时越重试越被限流，必须拉长间隔。
  let retryAttempt = 0
  let retryAt = 0
  // Cloudflare 明确拒绝新建 quick tunnel（Tunnelstore 限流）。
  const RATE_LIMITED = /status 429|Tunnelstore request failed|too many requests/i
  // 指数退避：5s → 10s → 20s → 40s → 80s，封顶 2 分钟，加 20% 抖动避免多机同步重试。
  const nextRetryDelay = (baseMs, capMs = 120_000) => {
    const exp = Math.min(capMs, baseMs * Math.pow(2, Math.min(retryAttempt, 5)))
    retryAttempt += 1
    return exp + Math.floor(exp * 0.2 * Math.random())
  }
  const scheduleRetry = (baseMs, capMs) => {
    const delay = nextRetryDelay(baseMs, capMs)
    retryAt = Date.now() + delay
    retryTimer = setTimeout(() => { retryTimer = null; retryAt = 0; startChild() }, delay)
    retryTimer.unref?.()
    return delay
  }
  let queue = Promise.resolve()
  const sockets = new Set()
  let endpointHealth = { state: 'unchecked', message: '尚未检测公网 DNS、TLS 和 WebSocket 路由。' }
  let healthGeneration = 0
  let healthPending = null
  let healthTimer = null
  const checkEndpoint = () => {
    const endpoint = publicUrl()
    if (!shouldRun() || !endpoint || phase !== 'online') return Promise.resolve(snapshot())
    if (healthPending) return healthPending
    const generation = healthGeneration
    endpointHealth = { state: 'checking', message: '正在检测公网 DNS、TLS 和 WebSocket 路由…' }
    const pending = Promise.resolve().then(() => probeEndpoint(endpoint)).catch(() => ({ state: 'network-error', message: '公网检测失败，请稍后重试。', checkedAt: new Date().toISOString() })).then((health) => {
      if (generation === healthGeneration) endpointHealth = health
      return snapshot()
    }).finally(() => { if (healthPending === pending) healthPending = null })
    healthPending = pending
    return pending
  }

  const shouldRun = () => supported && !disposed && settings.enabled && isGatewayEnabled()
  const publicUrl = () => settings.mode === 'quick'
    ? quickUrl
    : settings.hostname ? `wss://${settings.hostname}${wsPath}` : null
  const snapshot = () => ({
    supported,
    enabled: settings.enabled,
    mode: settings.mode,
    configured: !!(settings.hostname && settings.token),
    hostname: settings.hostname || null,
    publicUrl: settings.enabled ? publicUrl() : null,
    port,
    state: !settings.enabled ? 'disabled' : !isGatewayEnabled() ? 'waiting-for-gateway' : phase,
    error,
    endpointHealth,
    // 重试倒计时：面板据此显示「N 秒后重试」，也让用户看明白不是在无限空转。
    retryAt: retryAt || null,
    retryAttempt,
    publicReady: phase === 'online' && shouldRun() && endpointHealth.state === 'reachable',
  })

  const stop = async () => {
    if (healthTimer) clearInterval(healthTimer)
    healthTimer = null
    healthGeneration += 1
    healthPending = null
    endpointHealth = { state: 'unchecked', message: '尚未检测公网 DNS、TLS 和 WebSocket 路由。' }
    if (retryTimer) clearTimeout(retryTimer)
    retryTimer = null
    // 停止后不能残留倒计时，否则面板会显示一个不会发生的重试时间。
    retryAt = 0
    retryAttempt = 0
    const previous = child
    child = null
    if (previous && !previous.killed) previous.kill()
    quickUrl = null
    for (const socket of sockets) socket.destroy()
    sockets.clear()
    const listener = server
    server = null
    phase = 'disabled'
    error = null
    if (listener) await new Promise((resolve) => listener.close(resolve))
  }

  const startChild = () => {
    if (!shouldRun() || !server || child || preparing) return
    phase = 'preparing'
    error = null
    preparing = prepareExecutable({ cacheDir: path.join(path.dirname(file), 'cloudflared-bin'), executable })
      .then((binary) => {
        preparing = null
        if (!shouldRun() || !server || child) return
        phase = 'connecting'
        const quick = settings.mode === 'quick'
        // Fork: force http2. cloudflared defaults to QUIC/UDP, and networks
        // that drop UDP to Cloudflare's edge (typical behind a NAS router)
        // leave the tunnel stuck at "connecting" forever — the edge dial times
        // out, no "Registered tunnel connection" ever arrives. TCP 443 works.
        const args = quick
          ? ['tunnel', '--no-autoupdate', '--loglevel', 'info', '--protocol', protocol, '--url', `http://127.0.0.1:${port}`]
          : ['tunnel', '--no-autoupdate', '--loglevel', 'info', '--protocol', protocol, 'run']
        const childEnv = { ...process.env }
        delete childEnv.TUNNEL_TOKEN
        if (!quick) childEnv.TUNNEL_TOKEN = settings.token
        const running = spawnProcess(binary, args, {
          env: childEnv,
          stdio: ['ignore', 'pipe', 'pipe'],
          windowsHide: true,
        })
        child = running
        let diagnostics = ''
        let outputTail = ''
        let registered = false
        // 429 那行真实日志是 "quick tunnel provisioning failed with status 429: ..."，
        // 不含 ERR/error 字样，靠 diagnostics 的 ERR 启发式抓不到，必须单独匹配。
        let rateLimited = false
        const onOutput = (chunk) => {
          if (child !== running) return
          const lines = chunk.toString().slice(0, 4096)
          outputTail = (outputTail + lines).slice(-4096)
          if (RATE_LIMITED.test(lines)) rateLimited = true
          if (quick) {
            const match = /https:\/\/([a-z0-9-]+)\.trycloudflare\.com\b/i.exec(outputTail)
            if (match) quickUrl = `wss://${match[1].toLowerCase()}.trycloudflare.com${wsPath}`
          }
          if (/Registered tunnel connection/i.test(outputTail)) {
            registered = true
            outputTail = ''
          } else if (/ERR|error/i.test(lines)) {
            diagnostics = (settings.token ? outputTail.replaceAll(settings.token, '[redacted]') : outputTail)
              .replace(/eyJ[A-Za-z0-9._=-]+/g, '[redacted]').trim().slice(-500)
          }
          if (registered && (!quick || quickUrl)) {
            const firstOnline = phase !== 'online'
            phase = 'online'
            error = null
            // 真正连上就重置退避，下一次断线从 5 秒重新开始。
            retryAttempt = 0
            retryAt = 0
            if (firstOnline) void checkEndpoint()
            // 定时健康检查：quick tunnel 的 URL 会随重启变化/失效，检测到不可达就重启隧道并刷新 URL
            if (!healthTimer) {
              healthTimer = setInterval(() => {
                if (phase !== 'online' || !shouldRun()) return
                const endpoint = publicUrl()
                if (!endpoint) return
                void probeEndpoint(endpoint).then((health) => {
                  endpointHealth = health
                  if (health.state !== 'reachable') {
                    log('Cloudflare endpoint unreachable, restarting tunnel: ' + endpoint)
                    try { running.kill() } catch { /* already gone */ }
                  }
                }).catch(() => {})
              }, 60_000)
              healthTimer.unref?.()
            }
          }
        }
        running.stderr?.on('data', onOutput)
        running.stdout?.on('data', onOutput)
        const exited = (reason) => {
          if (child !== running) return
          child = null
          // 隧道进程结束时要停掉健康检查，否则重启后会残留一个持有旧进程句柄的定时器，
          // 导致新隧道不可达时无法触发重启。
          if (healthTimer) clearInterval(healthTimer)
          healthTimer = null
          healthGeneration += 1
          healthPending = null
          endpointHealth = { state: 'unchecked', message: '隧道已断开，需重新检测公网入口。' }
          quickUrl = null
          const detail = reason || diagnostics || 'cloudflared exited unexpectedly'
          // 限流与普通断开要分开处理：429 是 Cloudflare 侧拒绝新建 quick tunnel，
          // 每 10 秒重试只会让限流窗口更长，这里固定等 5 分钟再试。
          const limited = rateLimited || RATE_LIMITED.test(String(detail))
          phase = limited ? 'rate-limited' : 'error'
          error = limited
            ? 'Cloudflare 暂时拒绝新建 Quick Tunnel（限流 429）。quick 模式没有可用性保证，建议改用命名 Tunnel；网关会等待 5 分钟后自动重试。'
            : detail
          log(`Cloudflare Tunnel stopped: ${detail}${limited ? ' (rate limited)' : ''}`)
          if (!shouldRun()) return
          if (limited) {
            retryAttempt = 0
            retryAt = Date.now() + 300_000
            retryTimer = setTimeout(() => { retryTimer = null; retryAt = 0; startChild() }, 300_000)
            retryTimer.unref?.()
          } else {
            scheduleRetry(5_000)
          }
        }
        running.once('error', (cause) => exited(cause.code === 'ENOENT'
          ? 'cloudflared is not installed or is not on PATH'
          : `cloudflared failed: ${cause.message}`))
        running.once('exit', (code, signal) => exited(diagnostics || `cloudflared exited (${signal || code})`))
      })
      .catch((cause) => {
        preparing = null
        if (!shouldRun()) return
        phase = 'error'
        error = `Cloudflare binary preparation failed: ${cause.message}`
        log(error)
        scheduleRetry(15_000)
      })
  }

  const start = async () => {
    if (server || !shouldRun()) return
    phase = 'starting'
    error = null
    const listener = http.createServer((_req, res) => {
      res.writeHead(404, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' })
      res.end('Not found')
    })
    listener.on('connection', (socket) => {
      sockets.add(socket)
      socket.on('close', () => sockets.delete(socket))
    })
    listener.on('upgrade', (req, socket, head) => {
      let pathname
      try { pathname = new URL(req.url || '/', 'http://localhost').pathname } catch { pathname = '' }
      if (pathname !== wsPath) {
        socket.end('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n')
        return
      }
      onUpgrade(req, socket, head, { lan: true, cloudflare: true, port })
    })
    try {
      await new Promise((resolve, reject) => {
        listener.once('error', reject)
        listener.listen(port, '127.0.0.1', () => {
          listener.off('error', reject)
          resolve()
        })
      })
      if (!shouldRun()) {
        listener.close()
        return
      }
      server = listener
      listener.on('error', (cause) => {
        const message = `Cloudflare origin listener failed: ${cause.message}`
        void stop().then(() => {
          if (!shouldRun()) return
          phase = 'error'
          error = message
          log(message)
          retryTimer = setTimeout(() => { retryTimer = null; void reconcile() }, 10_000)
        })
      })
      startChild()
    } catch (cause) {
      try { listener.close() } catch { /* The listener never opened. */ }
      if (shouldRun()) {
        phase = 'error'
        error = `Cloudflare origin listener failed: ${cause.message}`
        log(error)
        retryTimer = setTimeout(() => { retryTimer = null; void reconcile() }, 10_000)
      }
    }
  }

  const reconcile = () => {
    queue = queue.catch(() => {}).then(async () => {
      if (shouldRun()) await start()
      else await stop()
    })
    return queue
  }

  const configure = async ({ enabled, mode, hostname, token }) => {
    if (!supported) throw new TypeError('Cloudflare Tunnel is available on macOS, Windows and Linux only')
    if (typeof enabled !== 'boolean') throw new TypeError('enabled must be a boolean')
    const next = {
      version: 1,
      enabled,
      mode: mode === undefined ? settings.mode : mode,
      hostname: hostname === undefined ? settings.hostname : hostnameOf(hostname),
      token: token === undefined || token === '' ? settings.token : tokenOf(token),
    }
    if (!['named', 'quick'].includes(next.mode)) throw new TypeError('mode must be named or quick')
    if (enabled && next.mode === 'named' && (!next.hostname || !next.token)) {
      throw new TypeError('hostname and Tunnel Token are required')
    }
    const changed = next.mode !== settings.mode || next.hostname !== settings.hostname || next.token !== settings.token
    writeState(file, next)
    settings = next
    // 用户手动改配置/重开：清掉退避，当成一次全新的尝试。
    retryAttempt = 0
    retryAt = 0
    if (changed) await stop()
    await reconcile()
    return snapshot()
  }

  const restart = () => {
    queue = queue.catch(() => {}).then(async () => {
      if (!shouldRun()) {
        const cause = new Error('请先开启移动网关和 Cloudflare Tunnel')
        cause.status = 409
        throw cause
      }
      await stop()
      retryAttempt = 0
      retryAt = 0
      await start()
      return snapshot()
    })
    return queue
  }

  const dispose = () => { disposed = true; void stop() }
  return { snapshot, configure, reconcile, restart, checkEndpoint, dispose }
}
