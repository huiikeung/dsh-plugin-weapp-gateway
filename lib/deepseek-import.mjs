import crypto from 'node:crypto'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { Readable } from 'node:stream'

// 手机端「导入网页会话」：分块接收 deepseek_data-*.zip，再交给 Host 的
// @deepseek-ai/dsh-deepseek-chat-import 官方路由 /api/deepseek-chat-import/archive。
// 与 file-upload 一样先在私有临时目录落盘、按精确字节校验，宿主只在导入时读这份文件。
export const DEEPSEEK_IMPORT_REQUEST_TYPES = new Set([
  'deepseek-import-open', 'deepseek-import-chunk', 'deepseek-import-finish', 'deepseek-import-cancel',
])
export const DEEPSEEK_IMPORT_ROUTE = '/api/deepseek-chat-import/archive'
export const DEEPSEEK_IMPORT_DEFAULTS = Object.freeze({
  enabled: true,
  maxBytes: 512 * 1024 * 1024,
  chunkBytes: 48 * 1024,
  maxTransfers: 2,
  idleMs: 5 * 60 * 1000,
  timeoutMs: 15 * 60 * 1000,
})

const failure = (code, message) => Object.assign(new Error(message), { code })
const check = (condition, code, message) => { if (!condition) throw failure(code, message) }
const validRequestId = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 128
const validName = name => typeof name === 'string' && name.trim().length > 0 && name.length <= 255
  && name !== '.' && name !== '..' && !/[\x00-\x1f\x7f/\\]/.test(name)

function outcomeOf(lines) {
  for (const raw of lines) {
    const line = raw.trim()
    if (!line) continue
    let parsed
    try { parsed = JSON.parse(line) } catch { continue }
    if (parsed?.type === 'outcome') return parsed.outcome
  }
  return undefined
}

export function createDeepseekImportManager({ route, configuration = {} } = {}) {
  const options = { ...DEEPSEEK_IMPORT_DEFAULTS, ...configuration }
  const transfers = new Map()
  const closedClients = new WeakSet()
  let disposed = false

  const available = () => typeof route === 'function'

  const cleanup = async transfer => {
    if (transfer.handle) { await transfer.handle.close().catch(() => {}); transfer.handle = undefined }
    if (transfer.directory) await fsp.rm(transfer.directory, { recursive: true, force: true }).catch(() => {})
  }
  const release = async transfer => {
    try { await cleanup(transfer) } finally { transfers.delete(transfer.id) }
  }

  const open = async (client, msg) => {
    check(!disposed && !closedClients.has(client), 'deepseek-import-cancelled', 'Import connection closed')
    check(available(), 'deepseek-import-unavailable', 'Host 未启用 DeepSeek 会话导入插件')
    check(options.enabled, 'deepseek-import-disabled', 'DeepSeek 会话导入已关闭')
    check(validRequestId(msg.requestId), 'bad-request', 'requestId must contain 1..128 characters')
    check(typeof msg.workspaceId === 'string' && msg.workspaceId.trim().length > 0 && msg.workspaceId.length <= 256,
      'bad-request', 'workspaceId is required')
    check(validName(msg.name), 'bad-request', 'name must be a leaf filename')
    check(Number.isSafeInteger(msg.size) && msg.size >= 0, 'bad-request', 'size must be a nonnegative safe integer')
    check(msg.size <= options.maxBytes, 'deepseek-import-too-large', 'Export archive exceeds the configured limit')
    check(transfers.size < options.maxTransfers, 'deepseek-import-busy', 'Too many active imports')
    const transfer = {
      id: crypto.randomUUID(), client, workspaceId: msg.workspaceId.trim(), name: msg.name,
      size: msg.size, offset: 0, lastActiveAt: Date.now(),
    }
    transfer.directory = await fsp.mkdtemp(path.join(os.tmpdir(), 'dsh-mobile-import-'))
    transfer.path = path.join(transfer.directory, 'export.zip')
    transfer.handle = await fsp.open(transfer.path, 'wx', 0o600)
    transfers.set(transfer.id, transfer)
    return { kind: 'deepseek-import-opened', uploadId: transfer.id, name: transfer.name,
      size: transfer.size, chunkBytes: options.chunkBytes, maxBytes: options.maxBytes }
  }

  const findTransfer = msg => {
    check(typeof msg.uploadId === 'string' && msg.uploadId.length > 0, 'bad-request', 'uploadId is required')
    const transfer = transfers.get(msg.uploadId)
    check(transfer !== undefined, 'deepseek-import-not-found', 'No import transfer with this id')
    return transfer
  }
  const assertClient = (transfer, client) => {
    check(transfer.client === client && !closedClients.has(client) && !disposed,
      'deepseek-import-cancelled', 'Import connection closed')
  }

  const chunk = async (client, msg) => {
    const transfer = findTransfer(msg)
    assertClient(transfer, client)
    check(Number.isSafeInteger(msg.offset) && msg.offset === transfer.offset, 'deepseek-import-offset-mismatch',
      'Chunk offset does not continue the transfer')
    check(typeof msg.data === 'string' && msg.data.length > 0 && msg.data.length <= Math.ceil(options.chunkBytes * 4 / 3) + 8,
      'bad-request', 'Chunk data is missing or too large')
    const bytes = Buffer.from(msg.data, 'base64')
    check(bytes.length > 0 && transfer.offset + bytes.length <= transfer.size, 'deepseek-import-size-mismatch',
      'Chunk exceeds the declared archive size')
    await transfer.handle.write(bytes)
    transfer.offset += bytes.length
    transfer.lastActiveAt = Date.now()
    return { kind: 'deepseek-import-chunk-accepted', uploadId: transfer.id, received: transfer.offset }
  }

  const finish = async (client, msg) => {
    const transfer = findTransfer(msg)
    assertClient(transfer, client)
    check(transfer.offset === transfer.size, 'deepseek-import-size-mismatch',
      'Archive bytes are incomplete: ' + transfer.offset + '/' + transfer.size)
    if (transfer.handle) { await transfer.handle.close().catch(() => {}); transfer.handle = undefined }
    const url = new URL(DEEPSEEK_IMPORT_ROUTE, 'http://localhost')
    url.searchParams.set('workspaceId', transfer.workspaceId)
    let response
    try {
      response = await route(new Request(url, {
        method: 'POST', headers: { 'content-type': 'application/octet-stream' },
        body: Readable.toWeb(fs.createReadStream(transfer.path)), duplex: 'half',
      }))
    } catch (error) {
      await release(transfer)
      throw failure('deepseek-import-failed', error && error.message ? error.message : 'Host import request failed')
    }
    try {
      if (response.status === 404) {
        throw failure('deepseek-import-unavailable',
          '电脑端未启用「DeepSeek 会话记录导入」实验插件（/api/deepseek-chat-import/archive 404）')
      }
      if (!response.ok) {
        throw failure('deepseek-import-failed', 'Host import route returned HTTP ' + response.status)
      }
      const text = await response.text()
      const outcome = outcomeOf(text.split('\n'))
      if (outcome === undefined) throw failure('deepseek-import-invalid-response', 'Host returned no import outcome')
      if (outcome.ok !== true) {
        const reason = outcome.error?.reason || 'failed'
        const message = outcome.error?.message || 'Host refused the import'
        throw failure('deepseek-import-' + reason, reason + ': ' + message)
      }
      const value = outcome.value || {}
      return { kind: 'deepseek-imported', uploadId: transfer.id, value }
    } finally {
      await release(transfer)
    }
  }

  const cancel = async (client, msg) => {
    const transfer = transfers.get(msg.uploadId)
    if (transfer === undefined) return { kind: 'deepseek-import-cancelled', uploadId: msg.uploadId }
    if (transfer.client !== client) throw failure('deepseek-import-cancelled', 'Import belongs to another connection')
    await release(transfer)
    return { kind: 'deepseek-import-cancelled', uploadId: msg.uploadId }
  }

  return {
    available,
    async handle(client, msg) {
      const correlation = {
        ...(validRequestId(msg.requestId) ? { requestId: msg.requestId } : {}),
        ...(typeof msg.uploadId === 'string' ? { uploadId: msg.uploadId } : {}),
      }
      try {
        let frame
        if (msg.type === 'deepseek-import-open') frame = await open(client, msg)
        else if (msg.type === 'deepseek-import-chunk') frame = await chunk(client, msg)
        else if (msg.type === 'deepseek-import-finish') {
          msg.requestId = typeof msg.requestId === 'string' && msg.requestId.length > 0
            ? msg.requestId : crypto.randomUUID()
          frame = await finish(client, msg)
        } else if (msg.type === 'deepseek-import-cancel') frame = await cancel(client, msg)
        else throw failure('bad-request', 'Unknown import request')
        return { ...frame, ...correlation, requestId: msg.requestId }
      } catch (error) {
        return { kind: 'error', requestType: msg.type, ...correlation,
          code: typeof error.code === 'string' ? error.code : 'deepseek-import-failed',
          message: error.message || 'DeepSeek session import failed' }
      }
    },
    async closeClient(client) {
      closedClients.add(client)
      await Promise.all([...transfers.values()].filter(transfer => transfer.client === client).map(release))
    },
    async expire() {
      const cutoff = Date.now() - options.idleMs
      await Promise.all([...transfers.values()].filter(transfer => transfer.lastActiveAt < cutoff).map(release))
    },
    async dispose() {
      disposed = true
      await Promise.all([...transfers.values()].map(release))
    },
  }
}
