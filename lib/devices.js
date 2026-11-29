// Persistent paired-device registry for weapp-gateway authentication.
//
// Long-lived device tokens are generated with 256 bits of entropy and are
// never written to disk. Only their SHA-256 digests are persisted. Pairing
// codes are one-time, short-lived, and memory-only, so a restart invalidates
// every outstanding QR code without affecting already paired devices.
'use strict'

const fs = require('node:fs')
const crypto = require('node:crypto')
const path = require('node:path')

const STORE_VERSION = 5
const PHONE_MODULES = ['calendar', 'reminders', 'location', 'photos', 'music', 'health', 'alarms']
const permissionsOf = value => Object.fromEntries(PHONE_MODULES.map(id => [id, value?.[id] === true]))
const DEFAULT_PAIRING_TTL_MS = 5 * 60 * 1000

// How a device's live connections reach this gateway. The trusted-device list
// shows one badge per active route so the operator can see whether the phone
// currently sits on the LAN, a public entry point, or the Cloudflare tunnel.
//   lan        — the private-network-only LAN listener
//   public     — the main listener (public server, reverse proxy, or the
//                bundled relay connector dialling loopback on its behalf)
//   cloudflare — the tunnel's dedicated loopback origin listener
const CONNECTION_ROUTES = ['lan', 'public', 'cloudflare']

function normalizeRoute(route) {
  return CONNECTION_ROUTES.includes(route) ? route : 'public'
}

function digest(secret) {
  return crypto.createHash('sha256').update(secret, 'utf8').digest('hex')
}

function safeEqualHex(left, right) {
  if (typeof left !== 'string' || typeof right !== 'string') return false
  const a = Buffer.from(left, 'hex')
  const b = Buffer.from(right, 'hex')
  return a.length === 32 && b.length === 32 && crypto.timingSafeEqual(a, b)
}

// routes: Map<route, connectionCount> for the device's live sockets. Derived
// totals keep one source of truth for online/connections/routes.
function normalizeClientKind(value) {
  return value === 'mini' ? 'mini' : 'app'
}

function publicDevice(device, routes) {
  let connections = 0
  for (const count of routes.values()) connections += count
  return {
    id: device.id,
    name: device.name,
    createdAt: device.createdAt,
    lastSeenAt: device.lastSeenAt || null,
    clientKind: normalizeClientKind(device.clientKind),
    online: connections > 0,
    connections,
    routes: [...routes.keys()],
    permissions: permissionsOf(device.permissions),
  }
}

function normalizeClientDeviceId(value) {
  if (typeof value !== 'string') return undefined
  const normalized = value.trim()
  return /^[A-Za-z0-9._:-]{8,128}$/.test(normalized) ? normalized : undefined
}

function createRegistry(file, options = {}) {
  const pairingTtlMs = Number.isSafeInteger(options.pairingTtlMs) && options.pairingTtlMs > 0
    ? options.pairingTtlMs
    : DEFAULT_PAIRING_TTL_MS
  let devices = []
  const pairings = new Map()
  // deviceId -> Map<route, connectionCount>
  const online = new Map()

  const routesOf = (deviceId) => online.get(deviceId) || new Map()

  const save = () => {
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 })
    const tmp = `${file}.${process.pid}.tmp`
    fs.writeFileSync(tmp, JSON.stringify({ version: STORE_VERSION, devices }, null, 2), { mode: 0o600 })
    fs.chmodSync(tmp, 0o600)
    fs.renameSync(tmp, file)
  }

  const load = () => {
    try {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8'))
      if (!Array.isArray(parsed.devices)) return
      let migrated = false
      devices = parsed.devices.flatMap((row) => {
        if (!row || typeof row.id !== 'string' || typeof row.name !== 'string') return []
        let tokenHash = typeof row.tokenHash === 'string' ? row.tokenHash : undefined
        // Migrate the v1 development format without invalidating an existing
        // device. The plaintext is removed on the next atomic save.
        if (!tokenHash && typeof row.token === 'string' && row.token !== '') {
          tokenHash = digest(row.token)
          migrated = true
        }
        if (!tokenHash || !/^[a-f0-9]{64}$/.test(tokenHash)) return []
        return [{
          permissions: permissionsOf(row.permissions),
          id: row.id,
          name: row.name.slice(0, 80),
          clientDeviceId: normalizeClientDeviceId(row.clientDeviceId),
          ...(row.clientKind === 'mini' ? { clientKind: 'mini' } : {}),
          tokenHash,
          createdAt: Number.isFinite(row.createdAt) ? row.createdAt : Date.now(),
          lastSeenAt: Number.isFinite(row.lastSeenAt) ? row.lastSeenAt : null,
          revokedAt: Number.isFinite(row.revokedAt) ? row.revokedAt : (row.revoked ? Date.now() : null),
        }]
      })
      if (migrated || parsed.version !== STORE_VERSION) save()
      else fs.chmodSync(file, 0o600)
    } catch (error) {
      if (error && error.code !== 'ENOENT') throw new Error(`failed to load device registry: ${error.message}`, { cause: error })
    }
  }

  const prunePairings = (now = Date.now()) => {
    for (const [codeHash, pairing] of pairings) {
      if (pairing.expiresAt <= now) pairings.delete(codeHash)
    }
  }

  load()

  return {
    list() {
      const active = devices.filter((device) => !device.revokedAt)
      const counts = new Map()
      const indices = new Map()
      for (const device of active) counts.set(device.name, (counts.get(device.name) || 0) + 1)
      return active.map((device) => {
        const index = (indices.get(device.name) || 0) + 1
        indices.set(device.name, index)
        return {
          ...publicDevice(device, routesOf(device.id)),
          displayName: counts.get(device.name) > 1 ? `${device.name} (${index})` : device.name,
        }
      })
    },

    count() {
      return devices.filter((device) => !device.revokedAt).length
    },

    // Ids of pairing codes that are still redeemable. The management panel
    // polls this to close the QR dialog the moment its code is consumed (a
    // successful scan removes it) instead of waiting for the 5-minute TTL.
    pendingPairings() {
      prunePairings()
      return [...pairings.values()].map((pairing) => pairing.id)
    },

    createPairing(name, clientKind) {
      prunePairings()
      const code = crypto.randomBytes(32).toString('base64url')
      const pairing = {
        id: crypto.randomUUID(),
        name: typeof name === 'string' && name.trim() !== '' ? name.trim().slice(0, 80) : '未命名设备',
        clientKind: clientKind === 'mini' ? 'mini' : undefined,
        expiresAt: Date.now() + pairingTtlMs,
      }
      pairings.set(digest(code), pairing)
      return { ...pairing, code }
    },

    hasPairing(code) {
      prunePairings()
      return typeof code === 'string' && pairings.has(digest(code))
    },

    claimPairing(code, clientDeviceId, clientDeviceName) {
      prunePairings()
      if (typeof code !== 'string' || code === '') return undefined
      const codeHash = digest(code)
      const pairing = pairings.get(codeHash)
      if (!pairing) return undefined
      // Delete before doing any further work: claiming is single-use even if a
      // later socket upgrade fails.
      pairings.delete(codeHash)
      const token = crypto.randomBytes(32).toString('base64url')
      const normalizedClientDeviceId = normalizeClientDeviceId(clientDeviceId)
      let device = normalizedClientDeviceId
        ? devices.find((candidate) => !candidate.revokedAt && candidate.clientDeviceId === normalizedClientDeviceId)
        : undefined
      if (device) {
        // A valid one-time pairing code authorizes credential rotation. Keep
        // the stable server-side device record while replacing its token, so
        // re-pairing one iOS installation never creates duplicate rows.
        device.name = typeof clientDeviceName === 'string' && clientDeviceName.trim() ? clientDeviceName.trim().slice(0, 80) : '未命名设备'
        device.permissions = permissionsOf(null)
        device.tokenHash = digest(token)
        device.clientDeviceId = normalizedClientDeviceId
        if (pairing.clientKind === 'mini') device.clientKind = 'mini'
      } else {
        device = {
          id: pairing.id,
          name: typeof clientDeviceName === 'string' && clientDeviceName.trim() ? clientDeviceName.trim().slice(0, 80) : '未命名设备',
          clientDeviceId: normalizedClientDeviceId,
          ...(pairing.clientKind === 'mini' ? { clientKind: 'mini' } : {}),
          tokenHash: digest(token),
          createdAt: Date.now(),
          lastSeenAt: null,
          revokedAt: null,
        }
        devices.push(device)
      }
      save()
      return { device: publicDevice(device, new Map()), token }
    },

    authenticate(token, clientDeviceId, clientDeviceName) {
      if (typeof token !== 'string' || token === '') return undefined
      const tokenHash = digest(token)
      const device = devices.find((candidate) => !candidate.revokedAt && safeEqualHex(candidate.tokenHash, tokenHash))
      const normalizedClientDeviceId = normalizeClientDeviceId(clientDeviceId)
      if (device && normalizedClientDeviceId && !device.clientDeviceId) {
        // Migration path for devices paired before installation IDs existed:
        // a valid long-lived token proves ownership of this record, so it is
        // safe to bind the client's stable ID without creating a new device.
        const conflict = devices.some((candidate) => candidate !== device && !candidate.revokedAt && candidate.clientDeviceId === normalizedClientDeviceId)
        if (!conflict) {
          device.clientDeviceId = normalizedClientDeviceId
          save()
        }
      }
      if (device && typeof clientDeviceName === 'string' && clientDeviceName.trim()) {
        const name = clientDeviceName.trim().slice(0, 80)
        if (device.name !== name) {
          device.name = name
          save()
        }
      }
      return device ? publicDevice(device, routesOf(device.id)) : undefined
    },

    connected(deviceId, route) {
      const device = devices.find((candidate) => candidate.id === deviceId && !candidate.revokedAt)
      if (!device) return false
      const key = normalizeRoute(route)
      const routes = online.get(deviceId) || new Map()
      routes.set(key, (routes.get(key) || 0) + 1)
      online.set(deviceId, routes)
      device.lastSeenAt = Date.now()
      save()
      return true
    },

    disconnected(deviceId, route) {
      const routes = online.get(deviceId)
      if (!routes) return
      const key = normalizeRoute(route)
      const count = routes.get(key) || 0
      if (count <= 1) routes.delete(key)
      else routes.set(key, count - 1)
      if (routes.size === 0) online.delete(deviceId)
    },

    setPermissions(deviceId, patch) {
      const device = devices.find(row => row.id === deviceId && !row.revokedAt)
      if (!device) return undefined
      if (!patch || typeof patch !== 'object' || Array.isArray(patch) || Object.entries(patch).some(([id, value]) => !PHONE_MODULES.includes(id) || typeof value !== 'boolean')) throw new TypeError('invalid device permissions')
      const previous = device.permissions
      device.permissions = { ...permissionsOf(previous), ...patch }
      try { save() } catch (error) { device.permissions = previous; throw error }
      return permissionsOf(device.permissions)
    },

    revokeMany(deviceIds) {
      if (!Array.isArray(deviceIds) || !deviceIds.length || deviceIds.some(id => typeof id !== 'string' || !id.trim() || id.length > 128)) throw new TypeError('deviceIds must be a non-empty array of device IDs')
      const selected = new Set(deviceIds)
      const removed = devices.filter(device => !device.revokedAt && selected.has(device.id)).map(device => device.id)
      if (!removed.length) return []
      const removedSet = new Set(removed), previous = devices
      devices = devices.filter(device => !removedSet.has(device.id))
      try { save() } catch (error) { devices = previous; throw error }
      for (const id of removed) online.delete(id)
      return removed
    },

    revoke(deviceId) {
      return this.revokeMany([deviceId]).length > 0
    },

    // A paired device can be relabelled later: the relay connector renames its
    // entry once the phone reports its own model, so the trusted-device list
    // shows "Xiaomi 14 Ultra" instead of the host running the connector.
    setClientKind(deviceId, clientKind) {
      const device = devices.find((candidate) => candidate.id === deviceId && !candidate.revokedAt)
      if (!device) return undefined
      const kind = normalizeClientKind(clientKind)
      if (kind === 'mini') device.clientKind = 'mini'
      else delete device.clientKind
      save()
      return publicDevice(device, routesOf(device.id))
    },

    rename(deviceId, name) {
      const device = devices.find((candidate) => candidate.id === deviceId && !candidate.revokedAt)
      if (!device) return null
      if (typeof name !== 'string' || name.trim() === '') return null
      device.name = name.trim().slice(0, 80)
      save()
      return publicDevice(device, routesOf(device.id))
    },
  }
}

module.exports = { createRegistry, digest, CONNECTION_ROUTES }
