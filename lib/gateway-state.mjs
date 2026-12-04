import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { normalizeTransportConfig } from './transport-config.mjs'

export const PAIRING_ROUTES = ['p2p', 'auto-lan', 'auto', 'lan', 'cloudflare', 'custom', 'tailscale', 'easytier']

export const GATEWAY_MODES = ['disabled', 'temporary', 'persistent']

// A dedicated file keeps installation identity independent of device revocation.
// A malformed file must fail startup rather than silently replace that identity.
export function createGatewayState(file) {
  const validate = (value) => {
    if (!value || value.version !== 1 ||
        typeof value.gatewayId !== 'string' ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value.gatewayId) ||
        (value.mode !== null && !GATEWAY_MODES.includes(value.mode))) {
      throw new Error('invalid gateway identity or mode')
    }
    if (value.pairingRoute !== undefined && !PAIRING_ROUTES.includes(value.pairingRoute)) throw new Error('invalid pairing route')
    if (value.phoneContextEnabled !== undefined && typeof value.phoneContextEnabled !== 'boolean') throw new Error('invalid phone context setting')
    if (value.webrtc !== undefined) normalizeTransportConfig(value.webrtc)
    if (value.tailscaleUrl !== undefined && typeof value.tailscaleUrl !== 'string') throw new Error('invalid Tailscale address')
    if (value.easytierUrl !== undefined && typeof value.easytierUrl !== 'string') throw new Error('invalid EasyTier address')
    if (value.p2pUrl !== undefined && typeof value.p2pUrl !== 'string') throw new Error('invalid P2P address')
    return value
  }
  const read = () => validate(JSON.parse(fs.readFileSync(file, 'utf8')))
  const write = (value, initial = false) => {
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 })
    const tmp = `${file}.${process.pid}.${crypto.randomUUID()}.tmp`
    try {
      fs.writeFileSync(tmp, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600, flag: 'wx' })
      if (initial) fs.linkSync(tmp, file) // Never overwrite a concurrently created identity.
      else fs.renameSync(tmp, file)
    } finally {
      fs.rmSync(tmp, { force: true })
    }
  }
  let state
  try {
    try {
      state = read()
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
      state = { version: 1, gatewayId: crypto.randomUUID(), mode: null }
      try { write(state, true) } catch (cause) {
        if (cause.code !== 'EEXIST') throw cause
        state = read()
      }
    }
    fs.chmodSync(file, 0o600)
  } catch (error) {
    throw new Error(`failed to load gateway state ${file}: ${error.message}`, { cause: error })
  }
  return {
    get gatewayId() { return state.gatewayId },
    get mode() { return state.mode },
    get phoneContextEnabled() { return state.phoneContextEnabled },
    setPhoneContextEnabled(enabled) {
      if (typeof enabled !== 'boolean') throw new TypeError('phoneContextEnabled must be a boolean')
      const next = { ...state, phoneContextEnabled: enabled }
      write(next)
      state = next
    },
    get pairingRoute() { return state.pairingRoute },
    get webrtc() { return state.webrtc },
    get p2pUrl() { return state.p2pUrl || '' },
    get tailscaleUrl() { return state.tailscaleUrl || '' },
    get easytierUrl() { return state.easytierUrl || '' },
    setConnection(route, webrtc, p2pUrl = state.p2pUrl || '', tailscaleUrl = state.tailscaleUrl || '',
      easytierUrl = state.easytierUrl || '') {
      if (!PAIRING_ROUTES.includes(route)) throw new TypeError('invalid pairing route')
      const next = { ...state, pairingRoute: route, webrtc: normalizeTransportConfig(webrtc), p2pUrl, tailscaleUrl, easytierUrl }
      validate(next)
      write(next)
      state = next
    },
    /**
     * 单独持久化 WebRTC 开关（不动 pairingRoute / 各隧道地址）。
     * 以前 WebRTC 只能跟着「连接方式」一起改：/mgw/connection 里非 p2p/auto 的路由
     * 会被强制写成 ws-only，于是选了 Cloudflare/Tailscale 的用户就没法单独打开 WebRTC。
     */
    setWebrtc(settings) {
      const normalized = normalizeTransportConfig(settings)
      const next = { ...state, webrtc: normalized }
      validate(next)
      write(next)
      state = next
      return normalized
    },
    setMode(mode) {
      if (!GATEWAY_MODES.includes(mode)) throw new TypeError('invalid gateway mode')
      const next = { ...state, mode }
      write(next)
      state = next
    },
  }
}
