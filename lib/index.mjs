import { parseWireImages } from './message-images.mjs'
import { BOT_REQUEST_TYPES, createBotChannel } from './bot-bridge.mjs'
import { WORKSPACE_CHANGES_REQUEST_TYPES, handleWorkspaceChangesQuery } from './workspace-changes.mjs'
import { beginPhoneMessage } from './phone-request-sources.mjs'
import { createDeviceTools, BROKERS } from './device-tools.mjs'
import { isTailscaleIp, tailscaleInterfaceStatus } from './tailscale-addresses.mjs'
import { isAllowedMobileSource, isLocalHostname, isPrivateNetworkHostname } from './network-addresses.mjs'
import { createNetworkDiagnostics } from './network-diagnostics.mjs'
import { stringifyWireFrame } from './wire-json.mjs'
import { toolImages } from './tool-images.mjs'
import { handleScheduleQuery, SCHEDULE_REQUEST_TYPES } from './schedule-management.mjs'
import { serializeMessageText, userMessageTextParts } from './message-text.mjs'
import { MobileConnection } from './mobile-connection.mjs'
import { WebSocketMobileTransport } from './ws-mobile-transport.mjs'
import { createTransportNegotiator } from './transport-negotiation.mjs'
import { TRANSPORT_CAPABILITY, TRANSPORT_DEFAULTS, normalizeTransportConfig, managedStunServers } from './transport-config.mjs'
import { assistantFinish, assistantUsage, failureDetails, toolResultDetails, turnReasonDetails } from './session-event-details.mjs'
// dsh-plugin-weapp-gateway — persistent Host plugin.
//
// Two directions:
//  1. Agent -> mobile: registers a WebSocket endpoint at /ws/mobile on the dsh
//     web server and forwards agent session output (the same `session/event`
//     feed the browser UI consumes) to connected mobile clients as curated
//     JSON text frames.
//  2. Mobile -> agent: clients send a message through the same socket; the
//     plugin admits it through the DSH Remote Gateway Host API.
//     so it enters the target session exactly like a browser-submitted prompt.
//
// Wire protocol (JSON text frames):
//   first pair:       Sec-WebSocket-Protocol: dsh-mobile-v1, dsh-pair.<one-time-code>
//                     X-DSH-Device-ID: <stable installation UUID>
//                     -> { "kind": "paired", "token", "device" } (exactly once)
//   later connects:   Authorization: Bearer <device-token>
//                     or Sec-WebSocket-Protocol: dsh-mobile-v1, dsh-auth.<device-token>
//   client -> server: { "type": "ping" }
//                     { "type": "subscribe", "sessionId": "..." }  (optional filter)
//                     { "type": "unsubscribe" }
//                     { "type": "message", "sessionId"?, "text"?, "images"?:
//                       [{ "mediaType", "data", "name"? }], "mode"?: "queue"|"steer",
//                       "workspaceId"?, "cwd"?, "clientTimeZone"? }
//                        sessionId omitted -> a new session is created first; the
//                        new session can be placed in a workspace via workspaceId
//                        (or cwd; at most one, workspaceId wins)
//                     { "type": "workspaces" }                     -> workspace list
//                     { "type": "sessions" }                       -> session list
//                     { "type": "history", "sessionId", "beforeSeq"?, "maxMessages"?,
//                       "maxBytes"?, "view"?: "conversation" }
//                        -> raw SessionEvent page (scheme A), capped at maxBytes
//                           (default 4 MiB); hasMore + nextBeforeSeq page backward;
//                           view:"conversation" trims chunk/header events and tool output
//                     { "type": "attachment", "sessionId", "attachmentId" }
//                        -> verified image metadata + canonical base64 bytes
//                     { "type": "file-list", "requestId"?, "sessionId", "path"? }
//                     { "type": "file-download-open", "requestId", "sessionId", "path" }
//                     { "type": "file-download-read", "transferId", "offset" }
//                     { "type": "file-download-cancel", "transferId" }
//                     { "type": "search", "query" }                -> session search
//                     { "type": "host" }                           -> host.describe snapshot (incl. default provider/model)
//                     { "type": "default-model" }                   -> agentDefaultModel.currentSelection()
//                     { "type": "save-default-model", "provider", "model", "reasoningEffort"? }
//                     { "type": "directories", "path"? }           -> server dir listing (fs-based)
//                     { "type": "directory-create", "path", "name" } -> create one child directory
//                     { "type": "workspace-create", "path" }       -> create workspace over a dir
//                     { "type": "fork", "sessionId", "atSeq"? }    -> branch a new session from a completed turn
//                     { "type": "session-cancel", "sessionId" }     -> stop the active turn and retain queued work
//                     { "type": "queue-update", "sessionId", "itemId",
//                       "action": "edit"|"remove"|"steer", "text"? }
//                        -> edit/remove one pending item or move it into the current turn
//                     { "type": "session-archive", "sessionId" }    -> hide a session from workspace surfaces
//                     { "type": "session-pin", "sessionId", "pinned", "requestId"? }
//                        -> pin/unpin a session through the Host workspace controller
//                     { "type": "session-rename", "sessionId", "title" } -> persist a user-owned session title
//                     { "type": "models", "sessionId"? }           -> per-session catalog (with sessionId) or global (without)
//                     { "type": "providers" }                       -> configurable provider list (live/dormant)
//                     { "type": "commands", "sessionId" }          -> slash-command catalog for this session
//                     { "type": "command-execute", "sessionId", "line", "images"? } -> execute a Host command
//                     { "type": "command-options", "sessionId", "command" } -> normalized submenu options
//                     { "type": "command-select", "sessionId", "command", "optionId" } -> apply submenu option
//                     { "type": "select-model", "sessionId", "provider", "model", "reasoningEffort"? }
//                     { "type": "permission-options", "sessionId"? } -> permission presets (+ session knobs)
//                     { "type": "permission", "sessionId", "name" }  -> switch preset via /permission command
//                     { "type": "context-usage", "sessionId" }       -> tokenUsage + contextPressure projections
//                     { "type": "session-stats", "sessionId" }       -> sessionStats + tokenUsage projections
//                     { "type": "session-queue", "sessionId" }       -> queued/steering inbox items (push-loss fallback)
//                        (the input-box stats strip source)
//                     { "type": "tasks", "sessionId" }               -> current todo-list projection
//                     { "type": "goal", "sessionId" }                -> current goal projection
//                     { "type": "goal-edit", "sessionId", "ref", "objective"?, "maxGoalRounds"? }
//                     { "type": "goal-pause"|"goal-resume"|"goal-clear", "sessionId", "ref" }
//                     { "type": "plugin-catalog"|"plugin-inspect"|"plugin-install"|"plugin-settings"|..., "requestId", ... }
//                        -> paired control connection; see PROTOCOL.md section 18
//                     { "type": "llm-discover-models", "requestId", "ns", "provider"?, "baseURL"?, "api"?, "apiKey"? }
//                     { "type": "model-credential-describe"|"model-credential-set", "requestId", "ref", ("value")? }
//                        -> paired control connection; see PROTOCOL.md section 8
//                     { "type": "agent-presets" }                     -> preset roster (+ isDefault)
//                     { "type": "defaults" }                          -> default agent preset + default permission
//                     { "type": "set-default", "target": "agent-preset"|"permission", "value" }
//                     { "type": "question-answer", "rpcId", "sessionId", "answers": [...] }
//                     { "type": "question-cancel", "rpcId", "sessionId" }
//                     { "type": "approval-response", "rpcId", "sessionId", "approvalId",
//                       "outcome": "allowed-once"|"rejected" }
//   server -> client: { "kind": "hello", "protocol": 3, "capabilities": ["images", "commands", "tasks", "goals", "plugin-management-v1", "llm-model-config-v1", "session-cancel", "queue-control", "session-archive", "session-pin-v1", "session-rename", "file-downloads"],
//                       "authenticated", "device"?, "port", "clients" }
//                     { "kind": "pong", "at" }
//                     { "kind": "subscribed", "sessionId" }
//                     { "kind": "sent", "sessionId", "mode", "command"? }
//                     { "kind": "workspaces" | "sessions" | "history" | "search", ...data }
//                     { "kind": "commands", "sessionId", "groups": [
//                       { "id", "title", "items": [{ "id", "name", "description", "ui" }] }
//                     ] }
//                     { "kind": "command-options", "sessionId", "command", "options": [
//                       { "id", "label", "detail"?, "description"?, "selected" }
//                     ] }
//                     { "kind": "command-executed", "sessionId", "line", "commandId", "result" }
//                     { "kind": "command-selected", "sessionId", "command", "selected" }
//                     { "kind": "attachment", "sessionId", "attachment", "data" }
//                     { "kind": "file-list", "requestId"?, "sessionId", "path", "entries" }
//                     { "kind": "file-download-opened", "requestId", "transferId", "sessionId",
//                       "path", "name", "mediaType", "size", "chunkBytes" }
//                     { "kind": "file-download-chunk", "transferId", "offset", "data", "eof", "sha256"? }
//                     { "kind": "file-download-cancelled", "transferId" }
//                     { "kind": "session-cancelled", "sessionId", "accepted": true }
//                     { "kind": "queue-item-updated", "sessionId", "itemId", "action", "accepted": true }
//                     { "kind": "session-queues", "queues": { "<sessionId>": [...] } }
//                     { "kind": "session-queue", "sessionId", "items": [...] }
//                     { "kind": "session-archived", "sessionId", "archivedSessionIds" }
//                     { "kind": "session-renamed", "sessionId", "title", "seq" }
//                     { "kind": "session-archives", "archivedSessionIds" }
//                     { "kind": "session-pin-set", "sessionId", "requestId"? }
//                     { "kind": "session-pins", "pinnedSessionIds" }
//                     { "kind": "session-title-changed", "sessionId", "title", "seq", "time", "source"? }
//                     { "kind": "error", "code", "message", "requestType"?, "sessionId"? }
//                     { "kind": "event", "sessionId", "seq", "time", "event": { ... } }
//                     { "kind": "tasks", "sessionId", "asOfSeq", "todos" }
//                     { "kind": "goal", "sessionId", "asOfSeq", "goal" }
//                     { "kind": "goal-edit"|"goal-pause"|"goal-resume", "sessionId", "ref" }
//                     { "kind": "goal-clear", "sessionId", "cleared": true }
//                     { "kind": "tasks-updated", "sessionId", "asOfSeq", "todos" }
//                     { "kind": "goal-updated", "sessionId", "asOfSeq", "goal" }
//                     { "kind": "question-requested", "rpcId", "sessionId", "questions", "replay"? }
//                     { "kind": "question-response", "rpcId", "sessionId", "action", "accepted", "reason"? }
//                     { "kind": "question-resolved", "rpcId", "sessionId", "outcome" }
//                     { "kind": "approval-requested", "rpcId", "sessionId", "approvalId",
//                       "toolName", "callId"?, "reason"?, "replay"? }
//                     { "kind": "approval-response", "rpcId", "sessionId", "approvalId",
//                       "outcome", "accepted", "reason"? }
//                     { "kind": "approval-resolved", "rpcId", "sessionId", "approvalId", "outcome" }
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import http from 'node:http'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import Schema from '@deepseek-ai/schemastery'
import { WebSocketServer } from 'ws'
import devicesModule from './devices.js'
import { createDshHostAdapter, DSH_VERSION, SESSION_FORMAT_VERSION } from './dsh-host-adapter.mjs'
import { resolveDshRuntimeVersion } from './dsh-runtime-version.mjs'

/** 真实运行的 DSH 版本（从宿主入口的 app-boot 包读取），供 hello / host-info 上报 */
const DSH_RUNTIME_VERSION = resolveDshRuntimeVersion() ?? '0.2.2-rc.3'
import { createSpeechInputManager, SPEECH_REQUEST_TYPES } from './speech-input.mjs'
import { handlePluginQuery, PLUGIN_REQUEST_TYPES } from './plugin-management.mjs'
import { handleModelConfigQuery, MODEL_CONFIG_REQUEST_TYPES } from './model-config.mjs'
import { handleWorkspaceChanges, WORKSPACE_CHANGES_TYPES } from './workspace-changes-bridge.mjs'
import { handleContextQuery, handleContextFleet, handleContextContent, handleContextInsights, handleContextComms, registerContextProjection, registerContextServices, CONTEXT_REQUEST_TYPES } from './context-bridge.mjs'
import { handleCostMeter, COST_METER_REQUEST_TYPES, registerCostMeterProjection, registerCostMeterServices } from './cost-meter-bridge.mjs'
import { handleCostMeterWithDashboard } from './cost-meter-dashboard-bridge.mjs'

import { handleAccount, ACCOUNT_REQUEST_TYPES } from './account-bridge.mjs'
import { createSessionFollower } from './session-follower.mjs'
import { createSessionReplay } from './session-resume-bridge.mjs'
import { fallbackDeviceName, deviceNameFromPlatform, isDefaultDeviceName } from './device-name.mjs'
import { createGatewayState, GATEWAY_MODES, PAIRING_ROUTES } from './gateway-state.mjs'
import { createRelayState, PAIRING_MODES, shouldRunRelayConnector } from './relay-state.mjs'
import { createRelayConnector, resolveStateDir } from './relay-connector.mjs'
import { parseSessionTarget, TEAM_PROJECTION_KINDS, normalizeTeamProjection } from './session-target.mjs'
import { createCloudflareTunnel } from './cloudflare-tunnel.mjs'
import { createCompletionNotifications } from './completion-notifications.mjs'
import { gatewayProbeHeader } from './gateway-probe.mjs'
import { checkPluginUpdate, installLatestPlugin } from './plugin-updates.mjs'
import { webRestartAvailable, prepareWebRestart } from './gateway-tools.mjs'
import { createBackgroundService } from './background-service.mjs'
import { createClawbotService } from './clawbot/service.mjs'
import QRCode from 'qrcode'
import { createHistoryCache, historyCacheKey } from './history-cache.mjs'
import { createFileUploadManager, FILE_UPLOAD_REQUEST_TYPES, FILE_UPLOAD_DEFAULTS } from './file-upload.mjs'
import { createDeepseekImportManager, DEEPSEEK_IMPORT_REQUEST_TYPES } from './deepseek-import.mjs'
import { createTailscaleNode } from './tailscale-node.mjs'
import { createEasytierNode, normalizeEasytierIpv4, randomEasytierSecret, suggestEasytierDefaults, EASYTIER_PUBLIC_RELAYS } from './easytier-node.mjs'
import { createUiState, UI_PREFERENCES } from './ui-state.mjs'

const { createRegistry } = devicesModule

// Which entry point an upgrade arrived on, from the listener's transport tag.
// The trusted-device list badges each live connection with this route so the
// operator sees LAN vs public vs Cloudflare at a glance.
function routeFromTransport(transport = {}) {
  if (transport.cloudflare === true) return 'cloudflare'
  if (transport.lan === true) return 'lan'
  return 'public'
}

// Immutable (`beforeSeq`) history pages; prefetch keeps the next few pages warm.
// sessionId -> 最近一次被订阅/读取的时间戳。DSH 的 session summary 不带
// 「已读」标记，桌面端点进会话时小程序无从得知；网关作为双方唯一的交汇点，
// 在这里记账并随 sessions 帧下发，小程序据此把「刚完成」绿点置灰。
const sessionOpenedAt = new Map()
const SESSION_OPENED_MAX_ENTRIES = 500
function noteSessionOpened(sessionId) {
  const id = typeof sessionId === 'string' ? sessionId.trim() : ''
  if (id === '') return
  sessionOpenedAt.delete(id)
  sessionOpenedAt.set(id, Date.now())
  while (sessionOpenedAt.size > SESSION_OPENED_MAX_ENTRIES) {
    for (const oldest of sessionOpenedAt.keys()) { sessionOpenedAt.delete(oldest); break }
  }
}
function sessionOpenedAtOf(sessionId) {
  const id = typeof sessionId === 'string' ? sessionId.trim() : ''
  return id === '' ? undefined : sessionOpenedAt.get(id)
}

const historyPageCache = createHistoryCache()
const historyPrefetching = new Set()

const PLUGIN_VERSION = (() => {
  try {
    return JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version
  } catch {
    return 'unknown'
  }
})()
const MAX_PREVIEW = 400
// Rename note: the package was renamed mobile-gateway -> weapp-gateway, but the
// on-disk paths below deliberately keep the old prefix. They hold a live
// deployment's state — the gateway identity and paired devices in
// `~/.dsh/mobile-gateway-devices.json`, the operator-written
// `/etc/dsh-mobile-gateway/public-url`, the helper socket and the log file — so
// renaming them would silently orphan an existing install and force re-pairing.
// Do not "clean these up" without a migration step.
// Windows 上没有 /tmp：写死 POSIX 路径会解析到「当前盘:\tmp」（一般不存在），
// appendFileSync 抛 ENOENT 又被 log() 的 catch 静默吞掉，运营者于是完全没有日志——
// 排查「手机为什么掉线」时什么都看不到。按平台取一个一定可写的目录。
// 只有鲸尾小程序会使用的功能请求；DSH App 连接（clientKind !== 'mini'）直接拒绝，
// 避免两端的界面/接口互相掺杂。
// 这些请求天然可能跑很久（安装/更新/取消），不能套 15s 的统一超时。
// App 首页/会话页会每秒轮询 sessions/host 等读接口；宿主忙时单次要 300~1200ms。
// 这里做短 TTL + stale-while-revalidate：TTL 内直接复用，过期后立即返回旧值并在后台刷新，
// 避免轮询把宿主打满、也让页面先出内容。
const READ_FRAME_TTL = { sessions: 1500, host: 5000, workspaces: 3000 }
const READ_FRAME_STALE_MAX = 15000
const readFrameCache = new Map()
const cachedReadFrame = async (key, type, load) => {
  const ttl = READ_FRAME_TTL[type] || 0
  if (!ttl) return load()
  const now = Date.now()
  const entry = readFrameCache.get(key)
  if (entry) {
    if (now - entry.at < ttl) return entry.frame
    if (now - entry.at < READ_FRAME_STALE_MAX && !entry.refreshing) {
      entry.refreshing = true
      Promise.resolve().then(load).then((frame) => {
        if (frame && frame.kind !== 'error') readFrameCache.set(key, { frame, at: Date.now(), refreshing: false })
        else entry.refreshing = false
      }, () => { entry.refreshing = false })
      return entry.frame
    }
  }
  const frame = await load()
  if (frame && frame.kind !== 'error') readFrameCache.set(key, { frame, at: Date.now(), refreshing: false })
  return frame
}

const LONG_QUERY_TYPES = new Set([
  'plugin-install', 'plugin-install-status', 'plugin-install-cancel', 'plugin-remove', 'plugin-update',
])

const MINI_ONLY_REQUEST_TYPES = new Set([
  ...ACCOUNT_REQUEST_TYPES,
  ...COST_METER_REQUEST_TYPES,
  ...CONTEXT_REQUEST_TYPES,
])

const DEFAULT_LOG_FILE = process.platform === 'win32'
  ? path.join(os.tmpdir(), 'mobile-gateway.log')
  : '/tmp/mobile-gateway.log'
// Overridable so tests and side-by-side installs never append to the shared log.
let logFile = DEFAULT_LOG_FILE
const HELPER_SOCKET = '/run/dsh-mobile-gateway/helper.sock'
const DEFAULT_WS_PATH = '/ws/mobile'
// 策略：EasyTier 只服务局域网直连（手机主动拨网关 LAN 监听 11010）；
// 蜂窝/跨网一律走 Tailscale，因此网关默认不配置任何公共中继对端。
const RELAY_PEERS = ''
const DEFAULT_PAIRING_TTL_MS = 5 * 60 * 1000
const DEFAULT_GATEWAY_WAIT_TIMEOUT_MS = 5 * 60 * 1000
const DEFAULT_FILE_DOWNLOAD_MAX_BYTES = 512 * 1024 * 1024
const DEFAULT_FILE_DOWNLOAD_CHUNK_BYTES = 512 * 1024
const DEFAULT_FILE_DOWNLOAD_IDLE_MS = 2 * 60 * 1000
const DEFAULT_FILE_DOWNLOAD_MAX_TRANSFERS = 4
const INTERACTION_PROTOCOL_REVISION = 'question-approval-v2'
// DSH 0.1.1 allows up to 100 MiB of decoded images in one prompt. Base64 plus
// the JSON envelope needs roughly 4/3 of that on the wire. Keep this separately
// configurable so deployments may choose a lower transport ceiling.
const DEFAULT_MAX_WS_PAYLOAD_BYTES = 144 * 1024 * 1024
const MAX_MANAGEMENT_BODY_BYTES = 16 * 1024
const COMMAND_UI_OVERRIDES = Object.freeze({
  permission: Object.freeze({
    kind: 'select',
    optionsRequest: 'command-options',
    selectionRequest: 'command-select',
  }),
  model: Object.freeze({
    kind: 'select',
    optionsRequest: 'command-options',
    selectionRequest: 'command-select',
  }),
})
const COMMAND_CATALOG_COPY = Object.freeze({
  zh: Object.freeze({
    locale: 'zh-CN',
    commandsTitle: '命令',
    skillsTitle: '技能',
    userOnly: '仅用户',
    modelDescription: '选择本会话使用的模型',
    hints: Object.freeze({
      plan: '描述你的任务以生成计划',
      goal: '输入目标，智能体将持续执行',
    }),
  }),
  en: Object.freeze({
    locale: 'en',
    commandsTitle: 'Commands',
    skillsTitle: 'Skills',
    userOnly: 'user-only',
    modelDescription: 'Select the model for this conversation',
    hints: Object.freeze({
      plan: 'describe your task to generate plan',
      goal: 'describe the objective for a long-running task',
    }),
  }),
})

// Cordis validates this schema at plugin load and fills these defaults. Keep
// the defaults conservative: installing the bundle must never create an
// unauthenticated network control plane.
const Config = Schema.object({
  path: Schema.string().default(DEFAULT_WS_PATH),
  requireAuth: Schema.boolean().default(true),
  gatewayEnabled: Schema.boolean().default(false),
  phoneContextEnabled: Schema.boolean().default(true),
  gatewayMode: Schema.union(GATEWAY_MODES),
  gatewayStateFile: Schema.string().default(''),
  relayStateFile: Schema.string().default(''),
  gatewayName: Schema.string().default(''),
  endpoints: Schema.array(Schema.string()).default([]),
  webrtc: Schema.object({
    enabled: Schema.boolean().default(true),
    mode: Schema.union(['prefer-webrtc', 'ws-only']).default('prefer-webrtc'),
    stunServers: Schema.array(Schema.string()).default([...TRANSPORT_DEFAULTS.stunServers]),
    turnServers: Schema.array(
      Schema.object({
        urls: Schema.array(Schema.string()),
        username: Schema.string(),
        credential: Schema.string(),
      }),
    ).default([]),
    negotiationTimeoutMs: Schema.natural().min(100).max(60000).default(12000),
    rtcConnectTimeoutMs: Schema.natural().min(100).max(60000).default(8000),
    bindTimeoutMs: Schema.natural().min(100).max(30000).default(5000),
    maxFrameBytes: Schema.natural().min(1024).max(16384).default(16384),
    maxLogicalMessageBytes: Schema.natural().min(1024).max(16777216).default(16777216),
    maxPendingNegotiations: Schema.natural().min(1).max(32).default(8),
    maxActiveGroups: Schema.natural().min(1).max(64).default(16),
  }).default({}),
  gatewayWaitTimeoutMs: Schema.natural().min(30_000).max(30 * 60 * 1000).default(DEFAULT_GATEWAY_WAIT_TIMEOUT_MS),
  maxPayloadBytes: Schema.natural().min(1024 * 1024).max(160 * 1024 * 1024).default(DEFAULT_MAX_WS_PAYLOAD_BYTES),
  fileDownloadsEnabled: Schema.boolean().default(true),
  fileDownloadMaxBytes: Schema.natural().min(1024 * 1024).max(2 * 1024 * 1024 * 1024).default(DEFAULT_FILE_DOWNLOAD_MAX_BYTES),
  fileDownloadChunkBytes: Schema.natural().min(64 * 1024).max(1024 * 1024).default(DEFAULT_FILE_DOWNLOAD_CHUNK_BYTES),
  fileDownloadIdleMs: Schema.natural().min(10_000).max(30 * 60 * 1000).default(DEFAULT_FILE_DOWNLOAD_IDLE_MS),
  fileDownloadMaxTransfers: Schema.natural().min(1).max(16).default(DEFAULT_FILE_DOWNLOAD_MAX_TRANSFERS),
  fileUploadsEnabled: Schema.boolean().default(FILE_UPLOAD_DEFAULTS.fileUploadsEnabled),
  fileUploadMaxBytes: Schema.natural().min(1024 * 1024).max(2 * 1024 * 1024 * 1024).default(FILE_UPLOAD_DEFAULTS.fileUploadMaxBytes),
  fileUploadChunkBytes: Schema.natural().min(64 * 1024).max(1024 * 1024).default(FILE_UPLOAD_DEFAULTS.fileUploadChunkBytes),
  fileUploadMaxTransfers: Schema.natural().min(1).max(16).default(FILE_UPLOAD_DEFAULTS.fileUploadMaxTransfers),
  fileUploadIdleMs: Schema.natural().min(10_000).max(30 * 60 * 1000).default(FILE_UPLOAD_DEFAULTS.fileUploadIdleMs),
  fileUploadCommitTimeoutMs: Schema.natural().min(10_000).max(30 * 60 * 1000).default(FILE_UPLOAD_DEFAULTS.fileUploadCommitTimeoutMs),
  adminLoopbackOnly: Schema.boolean().default(true),
  publicUrl: Schema.string().default(''),
  deviceFile: Schema.string().default(''),
  pairingTtlMs: Schema.natural().min(30_000).max(15 * 60 * 1000).default(DEFAULT_PAIRING_TTL_MS),
  allowQueryToken: Schema.boolean().default(false),
  publicUrlFile: Schema.string().default('/etc/dsh-mobile-gateway/public-url'),
  lanEnabled: Schema.boolean().default(false),
  lanHost: Schema.string().default('0.0.0.0'),
  lanPort: Schema.natural().min(1).max(65535).default(3081),
  lanAdvertiseHost: Schema.string().default(''),
  relayUrl: Schema.string().default(''),
  notificationServiceUrl: Schema.string().default('https://dsh.ahwe.top'),
  cloudflaredPath: Schema.string().default('cloudflared'),
  cloudflarePort: Schema.natural().min(1).max(65535).default(3082),
  cloudflareStateFile: Schema.string().default(''),
  tailscaleEnabled: Schema.boolean().default(false),
  tailscaleAuthKey: Schema.string().default(''),
  tailscaleHostname: Schema.string().default(''),
  tailscaleServePort: Schema.natural().min(1).max(65535).default(3081),
  tailscaleMode: Schema.string().default('auto'),
  tailscaleControlUrl: Schema.string().default('https://controlplane.tailscale.com'),
  tailscaleHelperPath: Schema.string().default(''),
  tailscaleProxy: Schema.string().default(''),
  tailscaleHttpsPort: Schema.natural().min(1).max(65535).default(443),
  tailscaleHttps: Schema.boolean().default(true),
  // EasyTier：与 Tailscale 并列的第二条私有网络线路。默认不启动，配好网络名后再开。
  easytierMode: Schema.string().default('auto'),
  easytierNetworkName: Schema.string().default(''),
  easytierNetworkSecret: Schema.string().default(''),
  easytierIpv4: Schema.string().default(''),
  easytierPeers: Schema.string().default(RELAY_PEERS),
  easytierListenPort: Schema.natural().min(1).max(65535).default(11010),
  easytierRpcPort: Schema.natural().min(1).max(65535).default(15878),
  easytierHostname: Schema.string().default(''),
  easytierCorePath: Schema.string().default(''),
  easytierDownloadBase: Schema.string().default(''),
  logFile: Schema.string().default(''),
})

// 单文件日志超过 8 MiB 就轮转一次，避免长时间运行后出现上百 MB 的日志文件。
const LOG_MAX_BYTES = 8 * 1024 * 1024
let logFileBytes = null
function log(line) {
  const msg = `[${new Date().toISOString()}] ${line}`
  console.log('weapp-gateway:', msg)
  try {
    if (logFileBytes === null) {
      try { logFileBytes = fs.statSync(logFile).size } catch { logFileBytes = 0 }
    }
    if (logFileBytes > LOG_MAX_BYTES) {
      try { fs.renameSync(logFile, `${logFile}.1`) } catch { /* best effort */ }
      logFileBytes = 0
    }
    fs.appendFileSync(logFile, msg + '\n')
    logFileBytes += Buffer.byteLength(msg) + 1
  } catch (error) {
    // never let logging break the gateway
  }
}

// Extract plain text from a ContentBlock[] (text blocks only).
function textOf(blocks) {
  let text = ''
  for (const block of blocks) {
    if (block && block.type === 'text' && typeof block.text === 'string') text += block.text
  }
  return text
}

function imagesOf(blocks) {
  const images = []
  for (const block of blocks) {
    if (!block || block.type !== 'image' || !block.attachment) continue
    const attachment = block.attachment
    images.push({
      attachmentId: attachment.attachmentId,
      mediaType: attachment.mediaType,
      bytes: attachment.bytes,
      width: attachment.width,
      height: attachment.height,
      ...(attachment.name ? { name: attachment.name } : {}),
    })
  }
  return images
}

function filesOf(blocks) {
  return (blocks || []).filter(block => block?.type === 'file' && block.attachment)
    .map(({ attachment }) => ({ attachmentId: attachment.attachmentId, name: attachment.name, bytes: attachment.bytes }))
}

function attachmentsOf(blocks) {
  const attachments = []
  for (const block of blocks || []) {
    if (!block || typeof block !== 'object') continue
    if (block.type === 'image' && block.attachment) {
      attachments.push({ kind: 'image', ...imagesOf([block])[0] })
    } else if (block.type === 'file') {
      const ref = block.attachment || block.file || block
      const item = {
        kind: 'file',
        ...(typeof block.receiptId === 'string' ? { receiptId: block.receiptId } : {}),
        ...(typeof ref?.attachmentId === 'string' ? { attachmentId: ref.attachmentId } : {}),
        ...(typeof ref?.name === 'string' ? { name: ref.name } : {}),
        ...(Number.isSafeInteger(ref?.bytes) ? { bytes: ref.bytes } : {}),
        ...(typeof ref?.mediaType === 'string' ? { mediaType: ref.mediaType } : {}),
      }
      if (item.receiptId || item.attachmentId || item.name) attachments.push(item)
    } else if (block.type === 'directory' || block.type === 'folder') {
      const path = block.path || block.name
      if (typeof path === 'string' && path) attachments.push({ kind: 'directory', path, name: block.name || path })
    }
  }
  return attachments
}

function workspaceAttachmentsOfText(text) {
  if (typeof text !== 'string') return []
  const attachments = []
  const pattern = /^\[工作区(文件|目录):\s*([^\]\n]+)\]$/gm
  let match
  while ((match = pattern.exec(text))) {
    const pathValue = match[2].trim()
    if (!pathValue) continue
    attachments.push({ kind: match[1] === '目录' ? 'directory' : 'file', path: pathValue, name: pathValue.split('/').pop() || pathValue })
  }
  return attachments
}

// Build the small, owned JSON wire record for one session event. Reads only
// leaf fields of the live SessionEvent — never serializes live objects.
function buildWireEvent(session, event) {
  const base = { kind: 'event', sessionId: String(session.id), seq: event.seq, time: event.time,
    ...(event.surfaceOp === undefined ? {} : { surfaceOp: event.surfaceOp }),
    ...(event.sourceEventSeqs === undefined ? {} : { sourceEventSeqs: event.sourceEventSeqs }),
  }
  const d = event.data || {}
  switch (event.type) {
    case 'user/message': {
      const images = imagesOf(d.content || [])
      const files = filesOf(d.content || [])
      const text = textOf(d.content || [])
      const textParts = userMessageTextParts(d.content)
      const attachments = [...attachmentsOf(d.content || []), ...workspaceAttachmentsOfText(text)]
      return Object.assign(base, {
        event: {
          type: 'user/message',
          text,
          ...(textParts ? { textParts } : {}),
          ...(typeof d.source?.rpcId === 'string' ? { requestId: d.source.rpcId } : {}),
          source: d.source && d.source.kind,
          ...(typeof d.id === 'string' && d.id ? { raw: { id: d.id } } : {}),
          ...(images.length ? { images } : {}),
          ...(files.length ? { files } : {}),
          ...(attachments.length ? { attachments } : {}),
        },
      })
    }
    case 'assistant/message': {
      const blocks = (d.message && d.message.content) || []
      let text = ''
      let reasoning = ''
      const toolCalls = []
      const images = imagesOf(blocks)
      const files = filesOf(blocks)
      const attachments = attachmentsOf(blocks)
      for (const block of blocks) {
        if (!block) continue
        if (block.type === 'text' && typeof block.text === 'string') text += block.text
        else if (block.type === 'reasoning' && typeof block.text === 'string') reasoning += block.text
        else if (block.type === 'tool-call') toolCalls.push({ id: block.id, name: block.name, arguments: block.arguments })
      }
      return Object.assign(base, {
        event: { type: 'assistant/message', turn: d.turn, step: d.step, text, reasoning, toolCalls,
          ...(assistantFinish(d) ? { finish: assistantFinish(d) } : {}),
          ...(d.interrupted === true ? { interrupted: true } : {}),
          ...(assistantUsage(d) === undefined ? {} : { usage: assistantUsage(d) }),
          ...(images.length ? { images } : {}),
          ...(files.length ? { files } : {}),
          ...(attachments.length ? { attachments } : {}),
        },
      })
    }
    case 'assistant/attempt':
      return Object.assign(base, { event: { type: event.type, turn: d.turn, step: d.step, stream: d.stream,
        ...(assistantUsage(d) === undefined ? {} : { usage: assistantUsage(d) }),
        ...(assistantFinish(d) ? { finish: assistantFinish(d) } : {}) } })
    case 'llm/retry':
    case 'llm/retry-started':
      return Object.assign(base, { event: { type: event.type, turn: d.turn, step: d.step,
        retryId: d.retryId, retry: d.retry,
        ...(event.type === 'llm/retry' ? { provider: d.provider, mode: d.mode,
          maxRetries: d.maxRetries, delayMs: d.delayMs, failure: failureDetails(d.failure) } : {}),
      } })
    case 'session/title':
      return Object.assign(base, {
        event: {
          type: 'session/title',
          title: d.title,
          ...(d.source ? { source: d.source } : {}),
        },
      })
    case 'agent-preset/selected':
      return Object.assign(base, { event: { type: event.type, agentPreset: d.agentPreset } })

    case 'tool/call':
      return Object.assign(base, {
        event: { type: 'tool/call', turn: d.turn, step: d.step, callId: d.callId, name: d.name, arguments: d.arguments },
      })
    case 'tool/result': {
      const images = toolImages(d)
      let preview = ''
      for (const block of (d.message && d.message.content) || []) {
        const content = block?.type === 'tool-result' ? block.content || [] : [block]
        for (const inner of content) {
          if (inner.type === 'text' && typeof inner.text === 'string') preview += inner.text
        }
      }
      if (preview.length > MAX_PREVIEW) preview = preview.slice(0, MAX_PREVIEW) + '…'
      return Object.assign(base, {
        event: {
          type: 'tool/result',
          turn: d.turn,
          step: d.step,
          callId: d.message?.toolCallId ?? d.message?.source?.callId,
          isError: d.message?.isError === true || !!d.error || ((d.message && d.message.content) || []).some(block => block?.type === 'tool-result' && block.isError === true),
          preview,
          ...toolResultDetails(d),
          ...(images.length ? { images } : {}),
          ...(d.error ? { error: d.error } : {}),
        },
      })
    }
    case 'tool/ptc-dispatch':
    case 'tool/code-dispatch': {
      const images = toolImages(d, event.type)
      return Object.assign(base, { event: { type: event.type, turn: d.turn, step: d.step,
        rootCallId: d.rootCallId, parentCallId: d.parentCallId, subCallId: d.subCallId,
        name: d.name, arguments: d.arguments, isError: d.isError === true,
        ...toolResultDetails({ message: { content: d.content } }),
        ...(images.length ? { images } : {}),
        ...(d.error ? { error: d.error } : {}),
      } })
    }
    case 'command/run':
      return Object.assign(base, {
        event: {
          type: 'command/run',
          commandId: d.commandId,
          name: d.name,
          ...(typeof d.args === 'string' ? { args: d.args } : {}),
          ...(d.source ? { source: d.source } : {}),
        },
      })
    case 'command/done':
      return Object.assign(base, {
        event: {
          type: 'command/done',
          commandId: d.commandId,
          outcome: d.kind,
          ...(typeof d.text === 'string' ? { text: d.text } : {}),
          ...(typeof d.sourceEventSeq === 'number' ? { sourceEventSeq: d.sourceEventSeq } : {}),
        },
      })
    case 'compaction/start':
      return Object.assign(base, {
        event: {
          type: 'compaction/start',
          compactionId: d.compactionId,
          ...(d.sourceCommandId ? { sourceCommandId: d.sourceCommandId } : {}),
          turn: d.turn ?? null,
        },
      })
    case 'compaction/summary':
      return Object.assign(base, {
        event: {
          type: 'compaction/summary',
          compactionId: d.compactionId,
          ...(d.sourceCommandId ? { sourceCommandId: d.sourceCommandId } : {}),
          shadowedItemCount: Array.isArray(d.shadowedSeqs) ? d.shadowedSeqs.length : null,
          shadowedTokenCount: typeof d.shadowedTokenCount === 'number' ? d.shadowedTokenCount : null,
        },
      })
    case 'compaction/end':
      return Object.assign(base, {
        event: {
          type: 'compaction/end',
          compactionId: d.compactionId,
          ...(d.sourceCommandId ? { sourceCommandId: d.sourceCommandId } : {}),
          turn: d.turn ?? null,
          ...(typeof d.error === 'string' ? { error: d.error } : {}),
        },
      })
    // Keep live file declarations equivalent to durable history.
    case 'workspace/changes':
      return Object.assign(base, { event: { type: event.type, turn: d.turn } })
    case 'deliverables/presented':
      return Object.assign(base, { event: { type: event.type, turn: d.turn, callId: d.callId,
        files: (Array.isArray(d.files) ? d.files : []).filter(file => file && typeof file.path === 'string').map(file => ({
          path: file.path, ...(typeof file.description === 'string' ? { description: file.description } : {}),
        })),
      } })
    case 'turn/start':
    case 'turn/end':
    case 'step/start':
    case 'step/end':
      return Object.assign(base, {
        event: { type: event.type, turn: d.turn, step: d.step, reason: wireTurnReason(d.reason),
          ...(turnReasonDetails(d.reason) ? { reasonDetails: turnReasonDetails(d.reason) } : {}) },
      })
    default:
      return Object.assign(base, { event: { type: event.type } })
  }
}

// DSH writes `turn/end` with `reason: {kind}` on success and
// `{kind:'error', error:{message,code,...}}` / `{kind:'aborted', reason}` on
// failure. The conversation view must show the real cause, so the payload rides
// the wire instead of only the kind.
const TURN_ERROR_MESSAGE_MAX = 600
function wireTurnReason(reason) {
  if (!reason || typeof reason !== 'object') return reason === undefined ? undefined : reason
  const kind = typeof reason.kind === 'string' ? reason.kind : undefined
  if (kind !== 'error' && kind !== 'aborted') return kind
  if (kind === 'aborted') return { kind, reason: wireText(reason.reason, 120) }
  const error = reason.error && typeof reason.error === 'object' ? reason.error : {}
  return {
    kind,
    error: {
      message: wireText(error.message, TURN_ERROR_MESSAGE_MAX),
      code: wireText(error.code, 60),
      ...(Number.isInteger(error.status) ? { status: error.status } : {}),
      ...(typeof error.requestId === 'string' && error.requestId ? { requestId: wireText(error.requestId, 80) } : {}),
    },
  }
}
function wireText(value, limit) {
  if (typeof value !== 'string') return undefined
  return value.length > limit ? value.slice(0, limit) + '…' : value
}


function parseWireFiles(rawFiles, requestType) {
  if (rawFiles === undefined) return { value: [] }
  if (!Array.isArray(rawFiles) || rawFiles.length > 20) {
    return { error: { kind: 'error', code: 'bad-request', message: 'files must be an array with at most 20 items', requestType } }
  }
  const seen = new Set()
  const files = []
  for (let index = 0; index < rawFiles.length; index++) {
    const receiptId = rawFiles[index]?.receiptId
    if (typeof receiptId !== 'string' || !receiptId.trim() || receiptId.trim() !== receiptId
      || receiptId.length > 256 || seen.has(receiptId)) {
      return { error: { kind: 'error', code: 'bad-request', message: `files[${index}].receiptId must be a unique non-empty upload receipt`, requestType } }
    }
    seen.add(receiptId)
    files.push({ receiptId })
  }
  return { value: files }
}

function parseWireAttachments(rawAttachments, requestType) {
  if (rawAttachments === undefined) return { value: [] }
  if (!Array.isArray(rawAttachments) || rawAttachments.length > 6) {
    return { error: { kind: 'error', code: 'bad-request', message: 'attachments must be an array with at most 6 items', requestType } }
  }
  const value = []
  for (let index = 0; index < rawAttachments.length; index++) {
    const item = rawAttachments[index]
    if (!item || typeof item !== 'object' || !['file', 'directory'].includes(item.kind)
      || typeof item.path !== 'string' || !item.path.trim() || item.path.includes('\0')
      || path.isAbsolute(item.path) || item.path.split(/[\\/]+/).includes('..')) {
      return { error: { kind: 'error', code: 'bad-request', message: `attachments[${index}] must be a workspace-relative file or directory path`, requestType } }
    }
    const cleanPath = item.path.trim().replace(/[\\]+/g, '/')
    value.push({ kind: item.kind, path: cleanPath, ...(typeof item.name === 'string' && item.name ? { name: item.name.slice(0, 255) } : {}) })
  }
  return { value }
}

function commandNameOf(line) {
  const trimmed = line.trim()
  if (!trimmed.startsWith('/')) return null
  const end = trimmed.search(/\s/)
  return (end === -1 ? trimmed.slice(1) : trimmed.slice(1, end)) || null
}

async function listHostCommands(host, sessionId) {
  const listed = await host.commands.list(sessionId, new AbortController().signal)
  if (!Array.isArray(listed)) throw new Error('commands/list returned an invalid catalog')
  return listed
}

async function executeHostCommand(host, sessionId, line, images, requestType) {
  try {
    const execution = await host.commands.execute(sessionId, line, images, new AbortController().signal)
    if (execution === undefined || execution === null) {
      return { kind: 'error', code: 'unknown-command', message: `unknown or malformed command: ${line}`, requestType, sessionId }
    }
    log(`command executed: session=${sessionId} line=${JSON.stringify(line)} commandId=${execution.commandId} outcome=${execution.result.kind}`)
    return {
      kind: 'command-executed',
      sessionId,
      line,
      commandId: execution.commandId,
      result: execution.result,
    }
  } catch (error) {
    const code = error && error.code ? error.code : 'internal'
    const message = error && error.message ? error.message : String(error)
    log(`command rejected: session=${sessionId} ${code}: ${message}`)
    return { kind: 'error', code, message, requestType, sessionId }
  }
}

async function admitCommand(host, msg) {
  const sessionId = requireSessionId(msg)
  if (sessionId.error) return sessionId.error
  const line = typeof msg.line === 'string' ? msg.line.trim() : ''
  const name = commandNameOf(line)
  if (!name) {
    return { kind: 'error', code: 'bad-request', message: 'command-execute requires a slash-prefixed line', requestType: 'command-execute', sessionId: sessionId.value }
  }
  const parsedImages = parseWireImages(msg.images, 'command-execute')
  if (parsedImages.error) return { ...parsedImages.error, sessionId: sessionId.value }
  try {
    const listed = await listHostCommands(host, sessionId.value)
    const descriptor = listed.find((command) => command && command.name === name)
    if (!descriptor) {
      return { kind: 'error', code: 'unknown-command', message: `command not found: /${name}`, requestType: 'command-execute', sessionId: sessionId.value }
    }
    if (parsedImages.value.length > 0 && !commandAcceptsAttachments(descriptor)) {
      return { kind: 'error', code: 'bad-request', message: `/${name} does not accept image attachments`, requestType: 'command-execute', sessionId: sessionId.value }
    }
    return executeHostCommand(host, sessionId.value, line, parsedImages.value, 'command-execute')
  } catch (error) {
    const code = error && error.code ? error.code : 'internal'
    const message = error && error.message ? error.message : String(error)
    return { kind: 'error', code, message, requestType: 'command-execute', sessionId: sessionId.value }
  }
}

// Handle one mobile -> agent message through the official host API. Returns
// the wire frame to send back, or null when nothing should be sent.
async function admitMessage(api, msg, notificationTracker, authenticatedSource = null) {
  // 兼容两种第三参：完成通知 tracker（带 register/discard），或手机请求来源
  // 对象（gatewayId/deviceId，上游 phone-connectors 契约）。
  const tracker = notificationTracker && typeof notificationTracker.register === 'function' ? notificationTracker : null
  const phoneSource = !tracker && notificationTracker && typeof notificationTracker === 'object' ? notificationTracker : (authenticatedSource || null)
  // Phone-source admission fills a server-side requestId when the client did not
  // send one, so this must stay reassignable (a const here made every un-requestId'd
  // mobile message throw "Assignment to constant variable." before reaching the host).
  let requestId = typeof msg.requestId === 'string' && msg.requestId.trim().length > 0
    && msg.requestId.length <= 128 ? msg.requestId.trim() : null
  const target = parseSessionTarget(msg, { optional: true })
  if (target.error) return { ...target.error, ...(requestId ? { requestId } : {}),
    ...(typeof msg.sessionId === 'string' ? { sessionId: msg.sessionId } : {}) }
  const preset = parseAgentPreset(msg, 'message')
  if (preset.error) return { ...preset.error, ...(requestId ? { requestId } : {}),
    ...(target.value.sessionId ? { sessionId: target.value.sessionId } : {}) }
  if (preset.value !== undefined && typeof msg.sessionId === 'string' && msg.sessionId.trim()) {
    return { kind: 'error', code: 'bad-request', requestType: 'message', ...(requestId ? { requestId } : {}),
      ...(target.value.sessionId ? { sessionId: target.value.sessionId } : {}),
      message: 'use select-agent-preset before sending a message to an existing session' }
  }
  const rejectMessage = frame => ({ ...frame, requestType: 'message', ...target.value,
    ...(requestId ? { requestId } : {}), ...(typeof msg.sessionId === 'string' ? { sessionId: msg.sessionId } : {}) })
  if (msg.requestId !== undefined && (typeof msg.requestId !== 'string' || !msg.requestId.trim() || msg.requestId.length > 128)) {
    return rejectMessage({ kind: 'error', code: 'bad-request', message: 'requestId must contain 1..128 characters' })
  }
  let text
  try { text = serializeMessageText(msg.text, msg.textParts) }
  catch (error) { return rejectMessage({ kind: 'error', code: 'bad-request', message: error.message }) }
  const parsedImages = parseWireImages(msg.images, 'message')
  if (parsedImages.error) return { ...parsedImages.error, ...(requestId ? { requestId } : {}),
    ...(target.value.sessionId ? { sessionId: target.value.sessionId } : {}) }
  const imageParts = parsedImages.value
  const parsedFiles = parseWireFiles(msg.files, 'message')
  if (parsedFiles.error) return { ...parsedFiles.error, ...(requestId ? { requestId } : {}),
    ...(target.value.sessionId ? { sessionId: target.value.sessionId } : {}) }
  const files = parsedFiles.value
  if (files.length > 0 && (!target.value.sessionId || target.value.parentSessionId !== undefined)) {
    return { kind: 'error', code: target.value.parentSessionId ? 'subagent/attachment-invalid' : 'bad-request',
      requestType: 'message', ...(requestId ? { requestId } : {}),
      ...(target.value.sessionId ? { sessionId: target.value.sessionId } : {}),
      message: 'uploaded files require an existing ordinary session' }
  }
  if (files.length > 0 && !requestId) {
    return { kind: 'error', code: 'bad-request', requestType: 'message', message: 'file messages require a requestId' }
  }
  const parsedAttachments = parseWireAttachments(msg.attachments, 'message')
  if (parsedAttachments.error) return { ...parsedAttachments.error, ...(requestId ? { requestId } : {}),
    ...(target.value.sessionId ? { sessionId: target.value.sessionId } : {}) }
  const attachmentRefs = parsedAttachments.value
  const attachmentText = attachmentRefs.map((item) => `[${item.kind === 'directory' ? '工作区目录' : '工作区文件'}: ${item.path}]`).join('\n')
  const promptText = [text, attachmentText].filter(Boolean).join('\n')
  if (!promptText && imageParts.length === 0 && files.length === 0) {
    return { kind: 'error', code: 'bad-request', requestType: 'message',
      ...(requestId ? { requestId } : {}), ...(target.value.sessionId ? { sessionId: target.value.sessionId } : {}),
      message: 'message requires text, an image, or an uploaded file' }
  }
  const mode = msg.mode === 'steer' ? 'steer' : 'queue'

  let sessionId = target.value.sessionId || undefined
  let notificationRegistration = null
  let endSourceAdmission = null
  try {
    if (sessionId === undefined) {
      // New session: optionally place it in a workspace (at most one of
      // workspaceId / cwd, per the host create contract; workspaceId wins).
      const createPayload = {}
      if (preset.value !== undefined) createPayload.agentPreset = preset.value
      if (typeof msg.workspaceId === 'string' && msg.workspaceId.trim() !== '') {
        createPayload.workspaceId = msg.workspaceId.trim()
      }
      if (typeof msg.cwd === 'string' && msg.cwd.trim() !== '') {
        if (createPayload.workspaceId) log('mobile message: both workspaceId and cwd given, using workspaceId')
        else createPayload.cwd = msg.cwd.trim()
      }
      const created = await api.sessions.create(createPayload)
      sessionId = created.sessionId
      log(`mobile message created new session ${sessionId} (${JSON.stringify(createPayload)})`)
    }

    // Bind an accepted one-time WeChat ticket before prompt(): turn/start may
    // arrive before the Host API returns for queued work.
    notificationRegistration = tracker?.register(sessionId, msg.notificationTicket, mode) || null;
    if (phoneSource) {
      const admissionRequestId = requestId || crypto.randomUUID()
      if (!requestId) { msg.requestId = admissionRequestId; requestId = admissionRequestId }
      endSourceAdmission = beginPhoneMessage(sessionId, admissionRequestId, phoneSource)
    }

    const resp = await api.sessions.prompt({
      sessionId,
      mode,
      ...(requestId ? { requestId } : {}),
      ...(target.value.parentSessionId === undefined ? {} : {
        parentSessionId: target.value.parentSessionId,
        subagentMode: target.value.subagentMode,
      }),
      // Match the official WebUI ordering: images first, optional text last.
      content: [...imageParts, ...files.map(file => ({ type: 'file', receiptId: file.receiptId })),
        ...(promptText ? [{ type: 'text', text: promptText }] : [])],
      ...(typeof msg.clientTimeZone === 'string' && msg.clientTimeZone.trim() ? { clientTimeZone: msg.clientTimeZone.trim() } : {}),
    })
    log(`mobile message accepted: session=${sessionId} mode=${mode} images=${imageParts.length} attachments=${attachmentRefs.length} text="${promptText.slice(0, 60)}"`)
    endSourceAdmission?.()
    return {
      kind: 'sent',
      sessionId,
      mode,
      ...(requestId ? { requestId } : {}),
      ...(target.value.parentSessionId === undefined ? {} : {
        parentSessionId: target.value.parentSessionId, subagentMode: target.value.subagentMode,
        ...(resp.messageId ? { messageId: resp.messageId } : {}),
      }),
      ...(resp.command ? { command: resp.command } : {}),
    }
  } catch (error) {
    endSourceAdmission?.()
    tracker?.discard(sessionId, notificationRegistration)
    const code = error && error.code ? error.code : 'internal'
    const message = error && error.message ? error.message : String(error)
    log(`mobile message failed: ${message}`)
    return { kind: 'error', code, message, requestType: 'message',
      ...(requestId ? { requestId } : {}), ...(sessionId ? { sessionId } : {}),
      ...(target.value.parentSessionId === undefined ? {} : {
        parentSessionId: target.value.parentSessionId, subagentMode: target.value.subagentMode,
      }) }
  }
}

// Proxy one read-only query to the official host API (the same surface the
// browser uses). Success returns `{ kind: <type>, ...value }`; failure returns
// the uniform `{ kind: 'error', code, message, requestType }` frame.
async function proxyQuery(api, type, method, payload, signal) {
  const startedAt = Date.now()
  try {
    const value = signal ? await method(payload, signal) : await method(payload)
    if (value === null || typeof value !== 'object' || Array.isArray(value)) {
      throw new Error(`${type} returned an invalid response`)
    }
    const elapsedMs = Date.now() - startedAt
    if (elapsedMs > 300) log(`query slow: ${type} ${elapsedMs}ms`)
    if (process.env.DSH_WEAPP_VERBOSE === '1') log(`query ok: ${type} ${elapsedMs}ms`)
    return { kind: type, ...value }
  } catch (error) {
    const code = error && error.code ? error.code : 'internal'
    const message = error && error.message ? error.message : String(error)
    log(`query failed: ${type} ${Date.now() - startedAt}ms -> ${code}: ${message}`)
    return { kind: 'error', code, message, requestType: type }
  }
}

// Projection queries must keep the caller's request identity on failure.
// They need the opening cut and projections, not the full conversation body.
//
// `maxMessages: 1` does NOT make this cheap: the host has to decompress and
// parse the whole session log (one zstd frame per append, no tail index) before
// it can slice one event. Every `session-stats` / `context-usage` /
// `permission-options` request therefore costs a full log re-read, and the
// projections they want were already delivered to the client inside the
// snapshot/history frames moments earlier. Remember those and serve from them.
const PROJECTION_CACHE_TTL_MS = 2000
const projectionCache = new Map()
function rememberProjections(sessionId, frame) {
  if (!sessionId || !frame || frame.kind !== 'history' || !frame.projections) return
  projectionCache.set(sessionId, { projections: frame.projections, at: Date.now() })
  if (projectionCache.size > 32) {
    for (const oldest of projectionCache.keys()) { projectionCache.delete(oldest); break }
  }
}
async function querySessionProjection(api, requestType, sessionId) {
  const cached = projectionCache.get(sessionId)
  if (cached && Date.now() - cached.at < PROJECTION_CACHE_TTL_MS) {
    return { kind: 'history', sessionId, projections: cached.projections }
  }
  const history = await proxyQuery(api, 'history', api.sessions.history.bind(api.sessions), { sessionId, maxMessages: 1 })
  if (history.kind === 'history') rememberProjections(sessionId, history)
  return history.kind === 'error' ? { ...history, requestType, sessionId } : history
}

function fileTransferError(code, message, requestType, sessionId) {
  return {
    kind: 'error',
    code,
    message,
    requestType,
    ...(sessionId ? { sessionId } : {}),
  }
}

function fileMediaType(filePath) {
  switch (path.extname(filePath).toLowerCase()) {
    case '.apk': return 'application/vnd.android.package-archive'
    case '.doc': return 'application/msword'
    case '.docx': return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    case '.ipa': return 'application/octet-stream'
    case '.json': return 'application/json'
    case '.pdf': return 'application/pdf'
    case '.ppt': return 'application/vnd.ms-powerpoint'
    case '.pptx': return 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
    case '.txt': return 'text/plain'
    case '.xls': return 'application/vnd.ms-excel'
    case '.xlsx': return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    case '.zip': return 'application/zip'
    default: return 'application/octet-stream'
  }
}

function workspaceRelativePath(root, target) {
  const relative = path.relative(root, target)
  return relative ? relative.split(path.sep).join('/') : '.'
}

function isInsideWorkspace(root, target) {
  const relative = path.relative(root, target)
  return relative === '' || (!relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative))
}

function normalizedWorkspaceInput(value, { allowEmpty = false } = {}) {
  if (value === undefined && allowEmpty) return '.'
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!trimmed && allowEmpty) return '.'
  if (!trimmed || trimmed.includes('\0') || path.isAbsolute(trimmed)) return null
  if (trimmed.split(/[\\/]+/).includes('..')) return null
  return trimmed
}

// Workspace directory browsing stays confined. External file reads use the
// authenticated DSH workspaceFiles API, never a direct node:fs fallback.
export function createFileTransferManager(api, options) {
  const transfers = new Map()

  const closeTransfer = async (transferId) => {
    const transfer = transfers.get(transferId)
    if (!transfer) return false
    transfers.delete(transferId)
    try {
      await transfer.handle.close()
    } catch {
      // A failed close cannot make a completed or cancelled transfer usable.
    }
    return true
  }

  const resolveSessionRoot = async (sessionId, requestType) => {
    const sessions = await proxyQuery(api, requestType, api.sessions.list.bind(api.sessions), {})
    if (sessions.kind === 'error') return sessions
    const item = Array.isArray(sessions.items)
      ? sessions.items.find((entry) => entry && String(entry.sessionId) === sessionId)
      : null
    if (!item) return fileTransferError('session-not-found', 'no such session', requestType, sessionId)
    if (typeof item.cwd !== 'string' || !item.cwd.trim()) {
      return fileTransferError('file-workspace-unavailable', 'the session has no working directory', requestType, sessionId)
    }
    try {
      const root = await fsp.realpath(item.cwd)
      const stat = await fsp.stat(root)
      if (!stat.isDirectory()) {
        return fileTransferError('file-workspace-unavailable', 'the session working directory is unavailable', requestType, sessionId)
      }
      return { root, inputRoot: path.resolve(item.cwd) }
    } catch {
      return fileTransferError('file-workspace-unavailable', 'the session working directory is unavailable', requestType, sessionId)
    }
  }

  const resolveWorkspaceTarget = async (sessionId, rawPath, requestType, inputOptions) => {
    // File references accept native absolute paths. Directory listing remains
    // workspace-relative; external files are delegated to the Host below.
    const absoluteInput = inputOptions?.allowAbsolute === true
      && typeof rawPath === 'string' && path.isAbsolute(rawPath.trim())
    const requested = absoluteInput
      ? (rawPath.includes('\0') || rawPath.trim().split(/[\\/]+/).includes('..') ? null : rawPath.trim())
      : normalizedWorkspaceInput(rawPath, inputOptions)
    if (!requested) {
      return fileTransferError('bad-request', `${requestType} requires a valid ${inputOptions?.allowAbsolute ? '' : 'relative '}workspace path`, requestType, sessionId)
    }
    const rootResult = await resolveSessionRoot(sessionId, requestType)
    if (rootResult.kind === 'error') return rootResult
    // macOS commonly exposes one workspace as both /var/... and /private/var/...
    // (and cwd itself may be a symlink). Map only the known cwd alias before
    // enforcing the canonical root, then still verify the target's realpath.
    const candidate = absoluteInput && isInsideWorkspace(rootResult.inputRoot, requested)
      ? path.resolve(rootResult.root, path.relative(rootResult.inputRoot, requested))
      : path.resolve(rootResult.root, requested)
    if (!isInsideWorkspace(rootResult.root, candidate)) {
      return fileTransferError('file-not-allowed', 'path must stay inside the session working directory', requestType, sessionId)
    }
    try {
      const target = await fsp.realpath(candidate)
      if (!isInsideWorkspace(rootResult.root, target)) {
        return fileTransferError('file-not-allowed', 'path must stay inside the session working directory', requestType, sessionId)
      }
      const stat = await fsp.stat(target)
      return { root: rootResult.root, target, stat }
    } catch (error) {
      if (error && error.code === 'ENOENT') {
        return fileTransferError('file-not-found', 'file does not exist', requestType, sessionId)
      }
      return fileTransferError('file-unreadable', 'file cannot be read', requestType, sessionId)
    }
  }

  const fileList = async (msg) => {
    const session = requireSessionId(msg)
    if (session.error) return session.error
    const resolved = await resolveWorkspaceTarget(session.value, msg.path, 'file-list', { allowEmpty: true })
    if (resolved.kind === 'error') return resolved
    if (!resolved.stat.isDirectory()) {
      return fileTransferError('file-not-directory', 'path is not a directory', 'file-list', session.value)
    }
    try {
      const dirents = await fsp.readdir(resolved.target, { withFileTypes: true })
      const entries = []
      for (const dirent of dirents) {
        if (dirent.isSymbolicLink()) continue
        const child = path.join(resolved.target, dirent.name)
        if (dirent.isDirectory()) {
          entries.push({ name: dirent.name, path: workspaceRelativePath(resolved.root, child), kind: 'directory' })
        } else if (dirent.isFile()) {
          const stat = await fsp.stat(child)
          entries.push({
            name: dirent.name,
            path: workspaceRelativePath(resolved.root, child),
            kind: 'file',
            bytes: stat.size,
            modifiedAt: stat.mtimeMs,
            mediaType: fileMediaType(child),
          })
        }
      }
      entries.sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind === 'directory' ? -1 : 1))
      const requestId = typeof msg.requestId === 'string' && msg.requestId.trim() ? msg.requestId.trim() : null
      return {
        kind: 'file-list',
        ...(requestId ? { requestId } : {}),
        sessionId: session.value,
        path: workspaceRelativePath(resolved.root, resolved.target),
        entries,
      }
    } catch {
      return fileTransferError('file-unreadable', 'directory cannot be read', 'file-list', session.value)
    }
  }

  // 文件卡片与正文文件引用：把工作目录相对路径或主机原生绝对路径解析成
  // 下载协议需要的相对路径与预览元数据。解析不需要先遍历目录，因此文件位于
  // build/ 等未加载过的子目录时也能直接打开。
  const hostFileError = (error, requestType, sessionId) => {
    const code = String(error?.code || '')
    const mapped = code === 'file-changed' ? 'file-changed'
      : /not-found|not_found|ENOENT/i.test(code) ? 'file-not-found'
      : /not-regular|not-file/i.test(code) ? 'file-not-regular'
      : /too-large|too_large/i.test(code) ? 'file-too-large'
      : /denied|forbidden|not-allowed|outside|EACCES|EPERM/i.test(code) ? 'file-not-allowed'
      : 'file-unreadable'
    return fileTransferError(mapped, mapped, requestType, sessionId)
  }

  // 工作区外的绝对路径：允许经 Host 只读 API 下载（上游 external-files）。
  const resolveDownloadTarget = async (sessionId, rawPath, requestType) => {
    const local = await resolveWorkspaceTarget(sessionId, rawPath, requestType, { allowAbsolute: true })
    if (local.kind !== 'error') return local
    const validAbsolute = typeof rawPath === 'string' && !rawPath.includes('\0') &&
      (path.isAbsolute(rawPath.trim()) || /^[a-z]:[\\/]/i.test(rawPath.trim()) || /^\\\\[^\\]+\\[^\\]+\\/.test(rawPath.trim())) &&
      !rawPath.trim().split(/[\\/]+/).includes('..')
    const hostEligible = api.files?.stat && api.files?.readBytes &&
      (local.code === 'file-not-allowed' || (validAbsolute &&
        ['bad-request', 'file-not-found', 'file-workspace-unavailable'].includes(local.code)))
    if (hostEligible) {
      try {
        const metadata = await api.files.stat({ sessionId, path: rawPath.trim() })
        if (typeof metadata?.absolutePath !== 'string' || !metadata.absolutePath ||
            typeof metadata.version !== 'string' || !metadata.version ||
            !Number.isSafeInteger(metadata.bytes) || metadata.bytes < 0) {
          return fileTransferError('file-unreadable', 'host file metadata is invalid', requestType, sessionId)
        }
        return {
          external: true, target: metadata.absolutePath, metadata,
          stat: { size: metadata.bytes, isFile: () => true },
        }
      } catch (error) {
        // 旧宿主没有外部文件读取：走下面的本地绝对路径后备。
        if (!['gateway/unknown-method', 'gateway/method-not-found', 'remote/not-found'].includes(error?.code)) {
          return hostFileError(error, requestType, sessionId)
        }
      }
    }
    // 本地 fork 后备：宿主未开放 external-files API 时，网关进程自己按绝对路径只读打开。
    // 限制：必须是绝对路径、不含 ..、且是普通文件；大小上限仍由调用方校验。
    if (validAbsolute) {
      try {
        const target = await fsp.realpath(rawPath.trim())
        const stat = await fsp.stat(target)
        if (!stat.isFile()) {
          return fileTransferError('file-not-regular', 'only regular files can be downloaded', requestType, sessionId)
        }
        return { localAbsolute: true, target, stat }
      } catch (error) {
        if (error && error.code === 'ENOENT') return local
        return fileTransferError('file-unreadable', 'file cannot be read', requestType, sessionId)
      }
    }
    return local
  }

  const downloadPath = (resolved) => (resolved.external || resolved.localAbsolute)
    ? resolved.target.replace(/\\/g, '/') : workspaceRelativePath(resolved.root, resolved.target)
  const downloadName = (resolved) => resolved.target.replace(/\\/g, '/').split('/').at(-1)

  const hostReadHandle = (sessionId, resolved) => ({
    async close() {},
    async read(buffer, offset, length, position) {
      const result = await api.files.readBytes({ sessionId, path: resolved.target, offset: position, length })
      const current = await api.files.stat({ sessionId, path: resolved.target })
      const expected = resolved.metadata
      if (result.absolutePath !== expected.absolutePath || result.version !== expected.version ||
          result.bytes !== expected.bytes || current.absolutePath !== expected.absolutePath ||
          current.version !== expected.version || current.bytes !== expected.bytes) {
        throw Object.assign(new Error('file changed during download'), { code: 'file-changed' })
      }
      if (!(result.data instanceof Uint8Array) || result.offset !== position || result.data.length > length) {
        throw Object.assign(new Error('invalid host byte window'), { code: 'file-unreadable' })
      }
      buffer.set(result.data, offset)
      return { bytesRead: result.data.length }
    },
  })

  const resolveFile = async (msg) => {
    const session = requireSessionId(msg)
    if (session.error) return session.error
    if (typeof msg.requestId !== 'string' || !msg.requestId.trim()) {
      return fileTransferError('bad-request', 'file-resolve requires a requestId', 'file-resolve', session.value)
    }
    const resolved = await resolveDownloadTarget(session.value, msg.path, 'file-resolve')
    if (resolved.kind === 'error') return resolved
    if (!resolved.stat.isFile()) {
      return fileTransferError('file-not-regular', 'only regular files can be previewed', 'file-resolve', session.value)
    }
    if (resolved.stat.size > options.fileDownloadMaxBytes) {
      return fileTransferError('file-too-large', 'file exceeds the configured download limit', 'file-resolve', session.value)
    }
    return {
      kind: 'file-resolved', requestId: msg.requestId, sessionId: session.value,
      path: downloadPath(resolved),
      name: downloadName(resolved), mediaType: fileMediaType(resolved.target),
      size: resolved.stat.size, modifiedAt: resolved.stat.mtimeMs,
    }
  }

  const open = async (client, msg) => {
    const requestId = typeof msg.requestId === 'string' && msg.requestId.trim() ? msg.requestId.trim() : null
    const session = requireSessionId(msg)
    if (!requestId) return { ...fileTransferError('bad-request', 'file-download-open requires a requestId', 'file-download-open'), ...(requestId ? { requestId } : {}) }
    if (session.error) return session.error
    if (transfers.size >= options.fileDownloadMaxTransfers) {
      return { ...fileTransferError('file-transfer-limit', 'too many active file downloads', 'file-download-open', session.value), ...(requestId ? { requestId } : {}) }
    }
    const resolved = await resolveDownloadTarget(session.value, msg.path, 'file-download-open')
    if (resolved.kind === 'error') return { ...resolved, ...(requestId ? { requestId } : {}) }
    if (!resolved.stat.isFile()) {
      return { ...fileTransferError('file-not-regular', 'only regular files can be downloaded', 'file-download-open', session.value), ...(requestId ? { requestId } : {}) }
    }
    if (resolved.stat.size > options.fileDownloadMaxBytes) {
      return { ...fileTransferError('file-too-large', 'file exceeds the configured download limit', 'file-download-open', session.value), ...(requestId ? { requestId } : {}) }
    }

    let handle
    if (resolved.external) {
      handle = hostReadHandle(session.value, resolved)
    } else try {
      // Reject a last-moment leaf symlink replacement after the realpath
      // containment check above. macOS and Linux both support O_NOFOLLOW.
      handle = await fsp.open(resolved.target, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW)
      const opened = await handle.stat()
      if (!opened.isFile() || opened.size !== resolved.stat.size) {
        await handle.close()
        return { ...fileTransferError('file-changed', 'file changed before download could start', 'file-download-open', session.value), ...(requestId ? { requestId } : {}) }
      }
    } catch {
      return { ...fileTransferError('file-unreadable', 'file cannot be opened', 'file-download-open', session.value), ...(requestId ? { requestId } : {}) }
    }

    const transferId = crypto.randomUUID()
    const transfer = {
      client,
      handle,
      sessionId: session.value,
      path: downloadPath(resolved),
      name: downloadName(resolved),
      mediaType: fileMediaType(resolved.target),
      size: resolved.stat.size,
      offset: 0,
      hash: crypto.createHash('sha256'),
      reading: false,
      lastActiveAt: Date.now(),
    }
    transfers.set(transferId, transfer)
    log(`file download opened: transfer=${transferId} session=${transfer.sessionId} bytes=${transfer.size}`)
    return {
      kind: 'file-download-opened',
      requestId,
      transferId,
      sessionId: transfer.sessionId,
      path: transfer.path,
      name: transfer.name,
      mediaType: transfer.mediaType,
      size: transfer.size,
      chunkBytes: options.fileDownloadChunkBytes,
    }
  }

  const read = async (client, msg) => {
    const transferId = typeof msg.transferId === 'string' && msg.transferId.trim() ? msg.transferId.trim() : null
    if (!transferId) return { ...fileTransferError('bad-request', 'file-download-read requires a transferId', 'file-download-read'), ...(typeof msg.requestId === 'string' ? { requestId: msg.requestId } : {}) }
    const transfer = transfers.get(transferId)
    if (!transfer || transfer.client !== client) {
      return { ...fileTransferError('file-transfer-not-found', 'file download is no longer active', 'file-download-read'), ...(typeof msg.requestId === 'string' ? { requestId: msg.requestId } : {}) }
    }
    if (!Number.isSafeInteger(msg.offset) || msg.offset !== transfer.offset) {
      return { ...fileTransferError('file-transfer-offset', 'offset must match the next unread byte', 'file-download-read', transfer.sessionId), ...(typeof msg.requestId === 'string' ? { requestId: msg.requestId } : {}) }
    }
    if (transfer.reading) {
      return { ...fileTransferError('file-transfer-busy', 'a chunk read is already in progress', 'file-download-read', transfer.sessionId), ...(typeof msg.requestId === 'string' ? { requestId: msg.requestId } : {}) }
    }

    transfer.reading = true
    try {
      const remaining = transfer.size - transfer.offset
      const bytesToRead = Math.min(options.fileDownloadChunkBytes, remaining)
      const chunk = Buffer.allocUnsafe(bytesToRead)
      const { bytesRead } = bytesToRead === 0
        ? { bytesRead: 0 }
        : await transfer.handle.read(chunk, 0, bytesToRead, transfer.offset)
      if (bytesRead !== bytesToRead) {
        await closeTransfer(transferId)
        return { ...fileTransferError('file-changed', 'file changed during download', 'file-download-read', transfer.sessionId), ...(typeof msg.requestId === 'string' ? { requestId: msg.requestId } : {}) }
      }
      const payload = bytesRead === chunk.length ? chunk : chunk.subarray(0, bytesRead)
      transfer.hash.update(payload)
      const offset = transfer.offset
      transfer.offset += bytesRead
      transfer.lastActiveAt = Date.now()
      const eof = transfer.offset === transfer.size
      const frame = {
        kind: 'file-download-chunk',
        transferId,
        offset,
        data: payload.toString('base64'),
        eof,
      }
      if (eof) {
        frame.sha256 = transfer.hash.digest('hex')
        await closeTransfer(transferId)
        log(`file download completed: transfer=${transferId} bytes=${transfer.size}`)
      }
      return frame
    } catch (error) {
      await closeTransfer(transferId)
      return hostFileError(error, 'file-download-read', transfer.sessionId)
    } finally {
      transfer.reading = false
    }
  }

  const cancel = async (client, msg) => {
    const transferId = typeof msg.transferId === 'string' && msg.transferId.trim() ? msg.transferId.trim() : null
    if (!transferId) return { ...fileTransferError('bad-request', 'file-download-cancel requires a transferId', 'file-download-cancel'), ...(requestId ? { requestId } : {}) }
    const transfer = transfers.get(transferId)
    if (!transfer || transfer.client !== client) {
      return { ...fileTransferError('file-transfer-not-found', 'file download is no longer active', 'file-download-cancel'), ...(requestId ? { requestId } : {}) }
    }
    await closeTransfer(transferId)
    log(`file download cancelled: transfer=${transferId}`)
    return { kind: 'file-download-cancelled', transferId }
  }

  const expire = async () => {
    const cutoff = Date.now() - options.fileDownloadIdleMs
    for (const [transferId, transfer] of transfers) {
      if (transfer.lastActiveAt < cutoff && !transfer.reading) {
        await closeTransfer(transferId)
        log(`file download expired: transfer=${transferId}`)
      }
    }
  }

  return {
    async handle(client, msg) {
      const correlation = typeof msg.requestId === 'string' ? { requestId: msg.requestId } : {}
      if (!options.fileDownloadsEnabled) {
        return { ...fileTransferError('file-download-disabled', 'file downloads are disabled by gateway configuration', msg.type), ...correlation }
      }
      if (msg.type === 'file-list') return fileList(msg)
      if (msg.type === 'file-resolve') return { ...await resolveFile(msg), ...correlation }
      if (msg.type === 'file-download-open') return { ...await open(client, msg), ...correlation }
      if (msg.type === 'file-download-read') return read(client, msg)
      if (msg.type === 'file-download-cancel') return cancel(client, msg)
      return null
    },
    async closeClient(client) {
      for (const [transferId, transfer] of transfers) {
        if (transfer.client === client) await closeTransfer(transferId)
      }
    },
    async dispose() {
      for (const transferId of [...transfers.keys()]) await closeTransfer(transferId)
    },
    expire,
  }
}

// List one directory level directly with node:fs, mirroring the official
// browse backend's semantics (crumbs + name-sorted child directories). Works
// on every deployment regardless of the composed picker capability, which
// `host.listDirectory` would otherwise gate behind the `browse` capability.
async function listServerDirectory(target) {
  try {
    const home = os.homedir()
    const requested = target ? path.resolve(target) : home
    const crumbs = []
    let cur = requested
    for (;;) {
      crumbs.unshift({ name: cur === path.parse(cur).root ? cur : path.basename(cur), path: cur, hidden: false })
      const parent = path.dirname(cur)
      if (parent === cur) break
      cur = parent
    }
    const entries = []
    const dirents = await fsp.readdir(requested, { withFileTypes: true })
    for (const dirent of dirents) {
      if (!dirent.isDirectory() && !dirent.isSymbolicLink()) continue
      entries.push({ name: dirent.name, path: path.join(requested, dirent.name), hidden: dirent.name.startsWith('.') })
    }
    entries.sort((a, b) => a.name.localeCompare(b.name))
    log(`query ok: directories (${requested}, ${entries.length} entries)`)
    return { kind: 'directories', path: requested, home, crumbs, entries, truncated: false }
  } catch (error) {
    const message = error && error.message ? error.message : String(error)
    log(`query failed: directories -> ${message}`)
    return { kind: 'error', code: 'directory-unreadable', message, requestType: 'directories' }
  }
}

function directoryCreateError(code, message) {
  return { kind: 'error', code, message, requestType: 'directory-create' }
}

// Create one child directory directly on the host filesystem. This deliberately
// shares the same backend as `directories`: macOS native Directory Picker only
// exposes its system dialog and does not implement remote createDirectory RPCs.
async function createServerDirectory(parentPath, directoryName) {
  if (typeof parentPath !== 'string' || parentPath.trim() === '') {
    return directoryCreateError('bad-request', 'directory-create requires an absolute parent path')
  }
  const parent = path.resolve(parentPath.trim())
  if (!path.isAbsolute(parentPath.trim())) {
    return directoryCreateError('bad-request', 'directory-create path must be absolute')
  }

  if (typeof directoryName !== 'string') {
    return directoryCreateError('bad-request', 'directory-create requires a folder name')
  }
  const name = directoryName.trim()
  if (!name || name === '.' || name === '..' || name.includes('/') || name.includes('\\')) {
    return directoryCreateError('bad-request', 'directory-create name must be a single non-empty folder name')
  }

  try {
    const stat = await fsp.stat(parent)
    if (!stat.isDirectory()) {
      return directoryCreateError('directory-create-failed', 'parent path is not a directory')
    }
  } catch (error) {
    const message = error && error.message ? error.message : String(error)
    log(`query failed: directory-create -> ${message}`)
    return directoryCreateError('directory-create-failed', message)
  }

  const target = path.join(parent, name)
  try {
    await fsp.mkdir(target)
    log(`query ok: directory-create (${target})`)
    return { kind: 'directory-create', path: target }
  } catch (error) {
    if (error && error.code === 'EEXIST') {
      return directoryCreateError('directory-exists', 'directory already exists')
    }
    const message = error && error.message ? error.message : String(error)
    log(`query failed: directory-create -> ${message}`)
    return directoryCreateError('directory-create-failed', message)
  }
}

// Validate one sessionId field; returns { value } or { error }.
function requireSessionId(msg) {
  const sessionId = typeof msg.sessionId === 'string' && msg.sessionId.trim() !== '' ? msg.sessionId.trim() : null
  if (!sessionId) {
    return { error: { kind: 'error', code: 'bad-request', message: 'this request requires a sessionId', requestType: typeof msg.type === 'string' ? msg.type : 'query' } }
  }
  return { value: sessionId }
}

// DSH rc.1 carries pending messages in the durable inbox projection.
// session/control no longer emits a separate queues baseline or queue frames.
function inboxQueueItems(value, endpoint) {
  if (value == null) return []
  if (typeof value !== 'object' || Array.isArray(value)
    || !Array.isArray(value['next-turn']) || !Array.isArray(value['next-step'])) {
    throw new Error(endpoint + ' returned an invalid inbox projection')
  }
  const convert = (messages, target) => messages.map((message) => {
    if (!message || typeof message !== 'object' || Array.isArray(message)
      || typeof message.id !== 'string' || !message.id
      || !Array.isArray(message.content)
      || !message.source || typeof message.source.kind !== 'string'
      || (message.source.rpcId !== undefined && typeof message.source.rpcId !== 'string')) {
      throw new Error(endpoint + ' returned an invalid inbox message')
    }
    return {
      id: message.id,
      placement: target === 'next-turn' ? 'queued' : message.source.kind === 'user' ? 'steering' : 'context',
      ...(message.source.rpcId === undefined ? {} : { rpcId: message.source.rpcId }),
      message: { id: message.id, content: message.content },
    }
  })
  return [...convert(value['next-turn'], 'next-turn'), ...convert(value['next-step'], 'next-step')]
}

// Goal mutations use DSH's compare-and-set reference. Returning a stale
// revision is intentionally rejected by DSH instead of overwriting a newer
// WebUI/mobile update.
function requireGoalRef(msg, sessionId) {
  const ref = msg.ref
  const id = ref && typeof ref.id === 'string' && ref.id.trim() !== '' ? ref.id.trim() : null
  const revision = ref && typeof ref.revision === 'number' && Number.isSafeInteger(ref.revision) && ref.revision > 0
    ? ref.revision
    : null
  if (!id || revision === null) {
    return {
      error: {
        kind: 'error',
        code: 'bad-request',
        message: `${typeof msg.type === 'string' ? msg.type : 'goal mutation'} requires ref.id and a positive integer ref.revision`,
        requestType: typeof msg.type === 'string' ? msg.type : 'goal',
        sessionId,
      },
    }
  }
  return { value: { id, revision } }
}

async function readSessionProjection(api, type, target, key) {
  const history = await proxyQuery(api, 'history', api.sessions.history.bind(api.sessions), target)
  if (history.kind !== 'history') return history
  const values = (history.projections && history.projections.values) || {}
  return {
    kind: type,
    sessionId: target.sessionId,
    ...(target.parentSessionId === undefined ? {} : {
      parentSessionId: target.parentSessionId, subagentMode: target.subagentMode,
    }),
    asOfSeq: history.projections ? history.projections.asOfSeq : undefined,
    [key]: Object.prototype.hasOwnProperty.call(values, key) ? values[key] : null,
  }
}

async function mutateGoal(api, type, method, payload) {
  if (!api.goals || typeof api.goals[method] !== 'function') {
    return {
      kind: 'error',
      code: 'unsupported',
      message: 'goal management is unavailable in this DSH host',
      requestType: type,
      sessionId: payload.sessionId,
    }
  }
  return proxyQuery(api, type, api.goals[method].bind(api.goals), payload)
}

// ---------------------------------------------------------------------------
// History frame sizing: raw session logs can be huge (trajectory, tool output,
// context), so a single history response must never blow the client's
// WebSocket frame limit. We cap the serialized size per frame, keep the NEWEST
// suffix within the budget, and hand the client `hasMore` + `nextBeforeSeq` so
// it can page backward. An optional `view: "conversation"` trims events that
// are not needed for a chat page (token-level chunks, system-prompt headers)
// and truncates oversized tool-result text.
// ---------------------------------------------------------------------------
const HISTORY_DEFAULT_MAX_BYTES = 4 * 1024 * 1024 // 4 MiB per frame
// Opening snapshots should be readable before older history is requested.
// Keep the newest indivisible message even when it alone exceeds this budget.
// The client renders straight from this frame (it no longer fires a second
// `history` read on open), so it has to fill a phone screen on its own: ~170
// trimmed events, roughly 27 messages.
const HISTORY_OPENING_MAX_BYTES = 256 * 1024
const HISTORY_TOOL_RESULT_MAX_CHARS = 2000 // per text block in conversation view

function eventBytes(event) {
  return Buffer.byteLength(JSON.stringify(event), 'utf8')
}

// Trim one event for the conversation page: null drops it, otherwise a shallow
// copy with oversized payloads truncated. The events come from the host RPC as
// plain JSON, so copying is safe.
function trimConversationEvent(event) {
  switch (event.type) {
    case 'assistant/chunk':
    case 'request/header':
    case 'request/context':
    case 'system/message':
      // token-level replay / system-prompt header: not rendered on the chat page
      return null
    case 'assistant/message':
    case 'assistant/attempt': {
      const { stream, ...data } = event.data || {}
      const finish = assistantFinish(event.data || {})
      const usage = assistantUsage(event.data || {})
      return { ...event, data: { ...data, ...(finish ? { finish } : {}), ...(usage === undefined ? {} : { usage }) } }
    }
    case 'tool/result': {
      const d = event.data || {}
      const message = d.message
      const images = toolImages(d)
      const details = { ...toolResultDetails(d), ...(images.length ? { images } : {}) }
      if (!message || !Array.isArray(message.content)) return { ...event, data: { ...d, ...details } }
      let changed = false
      const truncateBlock = (block) => {
        if (!block || typeof block !== 'object') return block
        if (block.type === 'text' && typeof block.text === 'string' && block.text.length > HISTORY_TOOL_RESULT_MAX_CHARS) {
          changed = true
          return { ...block, text: block.text.slice(0, HISTORY_TOOL_RESULT_MAX_CHARS) + '…' }
        }
        if (Array.isArray(block.content)) {
          return { ...block, content: block.content.map(truncateBlock) }
        }
        return block
      }
      const content = message.content.map(truncateBlock)
      if (!changed) return { ...event, data: { ...d, ...details } }
      return { ...event, data: { ...d, ...details, message: { ...message, content } } }
    }
    case 'tool/ptc-dispatch':
    case 'tool/code-dispatch': {
      const d = event.data || {}
      const images = toolImages(d, event.type)
      return { ...event, data: { ...d, ...(images.length ? { images } : {}) } }
    }
    case 'tool/ptc-dispatch':
    case 'tool/code-dispatch': {
      const d = event.data || {}
      const images = toolImages(d, event.type)
      return { ...event, data: { ...d, ...(images.length ? { images } : {}) } }
    }
    default:
      return event
  }
}

// Keep the newest suffix of `events` (ascending seq) within `maxBytes`.
// Always keeps the newest event even if it alone exceeds the budget (an event
// cannot be split); drops older events beyond the budget. Returns the kept
// events, their total serialized bytes, and whether anything was dropped.
function capHistoryEvents(events, maxBytes, trim) {
  const processed = trim ? events.map(trimConversationEvent).filter(Boolean) : events
  if (processed.length === 0) return { events: [], bytes: 0, dropped: 0 }
  let total = 0
  let keptStart = processed.length
  for (let i = processed.length - 1; i >= 0; i--) {
    const size = eventBytes(processed[i])
    if (keptStart === processed.length) {
      // always keep the newest event
      total = size
      keptStart = i
      continue
    }
    if (total + size > maxBytes) break
    total += size
    keptStart = i
  }
  return { events: processed.slice(keptStart), bytes: total, dropped: keptStart }
}

function validateHistoryCursor(msg, sessionId, field) {
  if (msg[field] === undefined && msg.historyFormatVersion === undefined) return null
  if (msg.historyFormatVersion !== SESSION_FORMAT_VERSION) {
    return { kind: 'error', code: 'history-format-mismatch', requestType: msg.type, sessionId,
      historyFormatVersion: SESSION_FORMAT_VERSION, resetRequired: true,
      message: `Reload the Session baseline before using a history or fork cursor; historyFormatVersion must be ${SESSION_FORMAT_VERSION}` }
  }
  if (msg[field] !== undefined && (!Number.isSafeInteger(msg[field]) || msg[field] < 0)) {
    return { kind: 'error', code: 'bad-request', requestType: msg.type, sessionId,
      message: `${field} must be a non-negative safe integer` }
  }
  return null
}

// 本仓库额外注册的投影（mobileContext ~286KB、costMeter）不参与 App/小程序的历史帧：
// 小程序与鸿蒙 App 都通过 context-dashboard / cost-meter 专用查询取数，
// iOS App 完全不认识这两个 key。把它们留在每帧 history/session-snapshot 里
// 会让 iOS 每次开/刷新会话都多解析几百 KB JSON，表现为明显卡顿。
const WIRE_OMIT_PROJECTIONS = new Set(['mobileContext', 'costMeter'])
function trimWireProjections(projections) {
  if (!projections || typeof projections !== 'object') return projections
  const values = projections.values
  if (!values || typeof values !== 'object' || Array.isArray(values)) return projections
  if (!Object.keys(values).some((key) => WIRE_OMIT_PROJECTIONS.has(key))) return projections
  const next = {}
  for (const [key, value] of Object.entries(values)) {
    if (!WIRE_OMIT_PROJECTIONS.has(key)) next[key] = value
  }
  return { ...projections, values: next }
}

function historyPage(value, msg) {
  const rawEvents = value.events.map(entry => entry.event)
  const maxBytes = Number.isSafeInteger(msg.maxBytes) && msg.maxBytes > 0 ? msg.maxBytes : HISTORY_DEFAULT_MAX_BYTES
  const trim = msg.view === 'conversation'
  const capped = capHistoryEvents(rawEvents, maxBytes, trim)
  const hasMore = value.hasMore === true || capped.dropped > 0
  // An all-hidden page still needs a cursor so callers can reach older text.
  const oldest = capped.events[0]?.seq ?? rawEvents[0]?.seq
  return { ...value, kind: 'history', sessionId: msg.sessionId,
    projections: trimWireProjections(value.projections),
    ...(Number.isSafeInteger(msg.beforeSeq) ? { beforeSeq: msg.beforeSeq } : {}),
    events: capped.events, bytes: capped.bytes, hasMore,
    ...(trim ? { view: 'conversation' } : {}),
    ...(hasMore && oldest !== undefined ? { nextBeforeSeq: oldest } : {}),
  }
}

function resolveCommandCatalogCopy(locale) {
  return typeof locale === 'string' && !locale.toLowerCase().startsWith('zh')
    ? COMMAND_CATALOG_COPY.en
    : COMMAND_CATALOG_COPY.zh
}

// DSH 0.1.5-rc.2 command descriptors use input.attachments.
function commandAcceptsAttachments(command) {
  return command?.input?.attachments === true
}

function commandUiDescriptor(command, copy) {
  const override = COMMAND_UI_OVERRIDES[command.name]
  if (override) return { ...override, insertText: `/${command.name}` }
  if (command.input && typeof command.input.hint === 'string') {
    const displayHint = copy.hints[command.name]
    return {
      kind: 'input',
      insertText: `/${command.name} `,
      hint: command.input.hint,
      ...(displayHint ? { displayHint } : {}),
      images: commandAcceptsAttachments(command),
      submitRequest: 'command-execute',
    }
  }
  return { kind: 'immediate', submitRequest: 'command-execute', submitText: `/${command.name}` }
}

function skillUiDescriptor(skill) {
  return {
    kind: 'input',
    insertText: `/${skill.name} `,
    images: true,
    submitRequest: 'message',
  }
}

function modelCommandOptionId(provider, model) {
  return Buffer.from(JSON.stringify([provider, model]), 'utf8').toString('base64url')
}

function decodeModelCommandOptionId(optionId) {
  try {
    const value = JSON.parse(Buffer.from(optionId, 'base64url').toString('utf8'))
    if (!Array.isArray(value) || value.length !== 2 || value.some((part) => typeof part !== 'string' || part === '')) return null
    return { provider: value[0], model: value[1] }
  } catch {
    return null
  }
}

async function loadCommandOptions(api, command, sessionId) {
  if (command === 'model') {
    const frame = await proxyQuery(api, 'models', api.sessions.models.bind(api.sessions), { sessionId })
    if (frame.kind !== 'models') return frame
    const options = []
    for (const group of frame.groups || []) {
      for (const model of group.models || []) {
        options.push({
          id: modelCommandOptionId(String(group.id), String(model.id)),
          label: String(model.name || model.id),
          detail: String(group.name || group.id),
          ...(model.description ? { description: String(model.description) } : {}),
          selected: frame.current && frame.current.provider === group.id && frame.current.model === model.id,
        })
      }
    }
    return { kind: 'command-options', sessionId, command, options }
  }

  if (command === 'permission') {
    const history = await proxyQuery(api, 'history', api.sessions.history.bind(api.sessions), { sessionId })
    if (history.kind !== 'history') return history
    const permissions = history.projections && history.projections.values && history.projections.values.permissions
    const catalog = await proxyQuery(api, 'permission-catalog', api.permissionPresets.catalog.bind(api.permissionPresets), {})
    if (catalog.kind === 'error') return catalog
    if (!permissions || typeof permissions.currentValue !== 'string' || !Array.isArray(catalog.options)) {
      return {
        kind: 'error',
        code: 'command-options-unavailable',
        message: 'permission options are unavailable for this session',
        requestType: 'command-options',
        sessionId,
      }
    }
    return {
      kind: 'command-options',
      sessionId,
      command,
      options: catalog.options.map((option) => ({
        id: String(option.value),
        label: String(option.name || option.value),
        ...(option.description ? { description: String(option.description) } : {}),
        selected: option.value === permissions.currentValue,
      })),
    }
  }

  return {
    kind: 'error',
    code: 'bad-request',
    message: `command does not provide selectable options: ${command}`,
    requestType: 'command-options',
    sessionId,
  }
}

async function selectCommandOption(api, host, command, sessionId, optionId) {
  const catalog = await loadCommandOptions(api, command, sessionId)
  if (catalog.kind !== 'command-options') return catalog
  const option = catalog.options.find((candidate) => candidate.id === optionId)
  if (!option) {
    return {
      kind: 'error',
      code: 'bad-request',
      message: `unknown option for ${command}: ${optionId}`,
      requestType: 'command-select',
      sessionId,
    }
  }

  if (command === 'permission') {
    try {
      const execution = await host.commands.execute(
        sessionId,
        '/permission ' + optionId,
        [],
        new AbortController().signal,
      )
      if (!execution || !execution.result) throw new Error('permission command returned an invalid result')
      if (execution.result.kind === 'error') {
        return { kind: 'error', code: 'command-error', message: execution.result.text, requestType: 'command-select', sessionId }
      }
      return { kind: 'command-selected', sessionId, command, selected: { ...option, selected: true } }
    } catch (error) {
      const code = error && error.code ? error.code : 'internal'
      const message = error && error.message ? error.message : String(error)
      return { kind: 'error', code, message, requestType: 'command-select', sessionId }
    }
  }

  if (command === 'model') {
    const selection = decodeModelCommandOptionId(optionId)
    if (!selection) {
      return { kind: 'error', code: 'bad-request', message: 'invalid model option id', requestType: 'command-select', sessionId }
    }
    const models = await proxyQuery(api, 'models', api.sessions.models.bind(api.sessions), { sessionId })
    if (models.kind !== 'models') return models
    const group = (models.groups || []).find((candidate) => candidate.id === selection.provider)
    const model = group && (group.models || []).find((candidate) => candidate.id === selection.model)
    if (!model) {
      return { kind: 'error', code: 'bad-request', message: 'model option is no longer available', requestType: 'command-select', sessionId }
    }
    const payload = { sessionId, ...selection }
    const reasoningEffort = models.current && models.current.provider === selection.provider && models.current.model === selection.model
      ? models.current.reasoningEffort
      : model.reasoning && model.reasoning.defaultEffort
    if (reasoningEffort) payload.reasoningEffort = reasoningEffort
    const selected = await proxyQuery(api, 'select-model', api.sessions.selectModel.bind(api.sessions), payload)
    if (selected.kind !== 'select-model') return selected
    return {
      kind: 'command-selected',
      sessionId,
      command,
      selected: { ...option, selected: true },
      value: selected.selected,
    }
  }

  return { kind: 'error', code: 'bad-request', message: `command is not selectable: ${command}`, requestType: 'command-select', sessionId }
}

function parseAgentPreset(msg, requestType, required = false) {
  if (msg.agentPreset === undefined && !required) return {}
  if (typeof msg.agentPreset !== 'string' || !msg.agentPreset.trim()) {
    return { error: { kind: 'error', code: 'bad-request', requestType,
      message: 'agentPreset must be a non-empty preset ID' } }
  }
  return { value: msg.agentPreset.trim() }
}

function sessionTargetFromMessage(msg, options) {
  const legacyMode = msg?.parentSessionId && !msg.subagentMode
    && ['continuable', 'one-shot', 'unknown'].includes(msg.mode) ? msg.mode : undefined
  return parseSessionTarget(legacyMode ? { ...msg, subagentMode: legacyMode } : msg, options)
}

const CLAWBOT_ACTIONS = new Set([
  'status', 'sessions', 'route', 'enabled', 'login.start', 'login.poll', 'login.cancel', 'disconnect',
])

function validClawbotId(value) {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= 256
    && !/[\u0000-\u001f]/.test(value)
}

async function handleClawbotControl(clawbotService, msg) {
  const type = 'clawbot-control'
  const requestId = typeof msg.requestId === 'string' && msg.requestId.trim().length > 0
    && msg.requestId.length <= 128 ? msg.requestId.trim() : null
  const error = (code, message) => ({ kind: 'error', code, message, requestType: type, ...(requestId ? { requestId } : {}) })
  if (!requestId) return error('bad-request', 'ClawBot control requires a requestId')
  if (!CLAWBOT_ACTIONS.has(msg.action)) return error('bad-request', 'Unsupported ClawBot action')
  if (typeof clawbotService?.control !== 'function') {
    return error('clawbot-unavailable', '网关内置的 ClawBot 服务尚未就绪，请检查网关状态后重试。')
  }

  const request = { action: msg.action }
  if (msg.expectedRevision !== undefined) {
    if (!Number.isSafeInteger(msg.expectedRevision) || msg.expectedRevision < 0) {
      return error('bad-request', 'expectedRevision must be a non-negative integer')
    }
    request.expectedRevision = msg.expectedRevision
  }
  if (msg.sessionId !== undefined) {
    if (!validClawbotId(msg.sessionId)) return error('bad-request', 'sessionId is invalid')
    request.sessionId = msg.sessionId.trim()
  }
  if (msg.loginId !== undefined) {
    if (!validClawbotId(msg.loginId)) return error('bad-request', 'loginId is invalid')
    request.loginId = msg.loginId.trim()
  }
  if (msg.enabled !== undefined) {
    if (typeof msg.enabled !== 'boolean') return error('bad-request', 'enabled must be a boolean')
    request.enabled = msg.enabled
  }
  if (msg.verifyCode !== undefined) {
    if (typeof msg.verifyCode !== 'string' || msg.verifyCode.length > 128 || /[\u0000-\u001f]/.test(msg.verifyCode)) {
      return error('bad-request', 'verifyCode is invalid')
    }
    request.verifyCode = msg.verifyCode
  }
  if (msg.abandonPending !== undefined) {
    if (typeof msg.abandonPending !== 'boolean') return error('bad-request', 'abandonPending must be a boolean')
    request.abandonPending = msg.abandonPending
  }
  if (['route', 'enabled'].includes(request.action) && !Number.isSafeInteger(request.expectedRevision)) {
    return error('bad-request', 'This ClawBot action requires expectedRevision')
  }
  if (request.action === 'route' && !request.sessionId) return error('bad-request', 'route requires sessionId')
  if (request.action === 'enabled' && typeof request.enabled !== 'boolean') return error('bad-request', 'enabled requires a boolean')
  if (request.action === 'login.poll' && !request.loginId) return error('bad-request', 'login.poll requires loginId')
  if (request.action === 'login.cancel' && !request.loginId) return error('bad-request', 'login.cancel requires loginId')
  if (request.action === 'disconnect' && !Number.isSafeInteger(request.expectedRevision)) {
    return error('bad-request', 'disconnect requires expectedRevision')
  }

  try {
    const result = await clawbotService.control(request)
    if (!result || typeof result !== 'object' || Array.isArray(result)) {
      return error('clawbot-unavailable', 'ClawBot returned an invalid response')
    }
    if (result.ok !== true) {
      const failure = result.error
      const code = typeof failure?.code === 'string' && /^[a-z0-9./_-]{1,80}$/i.test(failure.code)
        ? failure.code : 'clawbot-operation-failed'
      const message = typeof failure?.message === 'string' && failure.message.length <= 500
        ? failure.message : 'ClawBot operation failed; refresh status before retrying.'
      return error(code, message)
    }
    if (!result.value || typeof result.value !== 'object' || Array.isArray(result.value)) {
      return error('clawbot-unavailable', 'ClawBot returned an invalid response')
    }
    return { kind: type, requestId, value: result.value }
  } catch (cause) {
    // Do not expose arbitrary host/plugin exception details over the mobile API.
    log(`ClawBot control unavailable: ${cause?.code || 'unknown error'}`)
    return error('clawbot-unavailable', 'ClawBot 接入暂不可用，请检查网关本地服务状态并刷新重试。')
  }
}

// Warm the previous history pages so a user scrolling up does not wait on the
// host's session re-read for every page. Bounded to a couple of pages per request.
function prefetchHistoryAhead(api, sessionId, msg, page) {
  if (!page || page.hasMore !== true || typeof page.nextBeforeSeq !== 'number') return
  const nextMsg = { ...msg, sessionId, beforeSeq: page.nextBeforeSeq }
  const key = historyCacheKey(sessionId, nextMsg)
  if (historyPageCache.get(key) || historyPrefetching.has(key) || historyPrefetching.size >= 2) return
  historyPrefetching.add(key)
  const payload = { sessionId, beforeSeq: nextMsg.beforeSeq,
    ...(nextMsg.parentSessionId ? { parentSessionId: nextMsg.parentSessionId } : {}),
    ...(nextMsg.subagentMode ? { subagentMode: nextMsg.subagentMode } : {}) }
  if (typeof nextMsg.maxMessages === 'number') payload.maxMessages = nextMsg.maxMessages
  Promise.resolve()
    .then(() => api.sessions.history(payload))
    .then((value) => {
      if (!value || !Array.isArray(value.events)) return
      const warm = historyPage({ kind: 'history', ...value }, nextMsg)
      historyPageCache.set(key, warm)
    })
    .catch(() => {})
    .finally(() => historyPrefetching.delete(key))
}

// Dispatch one mobile query frame; returns the wire frame to send back.
async function handleQuery(api, host, agentDefaultModel, msg, pluginContext) {
  if (msg.type === 'clawbot-control') return handleClawbotControl(pluginContext?.clawbotService, msg)
  if (COST_METER_REQUEST_TYPES.has(msg.type)) return handleCostMeterWithDashboard(api, msg, { hostContext: pluginContext?.hostContext })
  // 上游 workspace-changes 模块走 api.workspaceChanges（RC.2+ 宿主）；旧宿主退回 bridge。
  // 本仓库 bridge 协议优先：宿主注入的 workspace-changes 投影服务提供 summary/diff；
  // 未注入时退回 adapter 的官方 /api/workspace/changes 路由。
  if (WORKSPACE_CHANGES_TYPES.has(msg.type)) return handleWorkspaceChanges(api, msg)
  if (api.workspaceChanges?.read && WORKSPACE_CHANGES_REQUEST_TYPES.has(msg.type)) { return handleWorkspaceChangesQuery(api, msg, pluginContext?.signal) }
  if (msg.type === 'context-fleet') return handleContextFleet(msg)
  if (msg.type === 'context-insights') return handleContextInsights(msg)
  if (msg.type === 'context-comms') return handleContextComms(api, msg)
  if (msg.type === 'context-content') return handleContextContent(api, msg)
  if (CONTEXT_REQUEST_TYPES.has(msg.type)) return handleContextQuery(api, msg)
  if (ACCOUNT_REQUEST_TYPES.has(msg.type)) return handleAccount(api, msg)
  if (PLUGIN_REQUEST_TYPES.has(msg.type)) return handlePluginQuery(api, msg, pluginContext)
  if (MODEL_CONFIG_REQUEST_TYPES.has(msg.type)) return handleModelConfigQuery(api, msg, { log })
  if (msg.type === 'session-queue') {
    // The mini program asks for the queue when it opens a session / sends a queued
    // message: answer from the durable inbox projection so a dropped control-stream
    // push can never leave the queue panel permanently empty.
    const session = requireSessionId(msg)
    const requestId = typeof msg.requestId === 'string' ? { requestId: msg.requestId } : {}
    if (session.error) return { ...session.error, ...requestId }
    if (typeof api.sessions.projections !== 'function') {
      return { kind: 'session-queue', sessionId: session.value, items: [], ...requestId }
    }
    try {
      const snapshot = await api.sessions.projections({ sessionId: session.value })
      if (snapshot === null) throw Object.assign(new Error('session not found'), { code: 'session/not-found' })
      if (!['sequenced', 'migration-required'].includes(snapshot && snapshot.kind) || !snapshot.values) {
        throw new Error('invalid session projections')
      }
      const items = inboxQueueItems(snapshot.values.inbox, 'session-queue request')
      return { kind: 'session-queue', sessionId: session.value, items, ...requestId }
    } catch (error) {
      return { kind: 'error', code: (error && error.code) || 'internal',
        message: error && error.message ? error.message : String(error),
        requestType: 'session-queue', sessionId: session.value, ...requestId }
    }
  }
  if (msg.type === 'agent-team-set-enabled') {
    const session = requireSessionId(msg)
    const identity = { ...(typeof msg.sessionId === 'string' ? { sessionId: msg.sessionId } : {}),
      ...(typeof msg.requestId === 'string' ? { requestId: msg.requestId } : {}) }
    if (session.error || typeof msg.enabled !== 'boolean' || typeof msg.requestId !== 'string' || !msg.requestId.trim()
      || Object.keys(msg).some(key => !['type', 'sessionId', 'requestId', 'enabled'].includes(key))) {
      return { kind: 'error', code: 'bad-request', message: 'agent-team-set-enabled requires a root sessionId, requestId and boolean enabled',
        requestType: msg.type, ...identity }
    }
    if (!api.agentTeams?.available()) return { kind: 'error', code: 'unsupported',
      message: 'This Host does not support mobile Team mode control', requestType: msg.type, ...identity }
    const frame = await proxyQuery(api, 'agent-team-mode-set', api.agentTeams.setEnabled.bind(api.agentTeams), {
      sessionId: session.value, enabled: msg.enabled,
    })
    return { ...frame, sessionId: session.value, requestId: msg.requestId,
      ...(frame.kind === 'error' ? { requestType: msg.type } : {}) }
  }
  if (msg.type === 'agent-team' || msg.type === 'subagents') {
    const target = sessionTargetFromMessage(msg)
    const requestIdentity = typeof msg.requestId === 'string' ? { requestId: msg.requestId } : {}
    if (target.error) return { ...target.error, ...requestIdentity }
    try {
      const snapshot = await api.sessions.projections({ sessionId: target.value.sessionId })
      if (snapshot === null) throw Object.assign(new Error('session not found'), { code: 'session/not-found' })
      if (!['sequenced', 'migration-required'].includes(snapshot?.kind)
        || !snapshot.values || (snapshot.kind === 'sequenced' && !Number.isSafeInteger(snapshot.asOfSeq))) {
        throw new Error('invalid session projections')
      }
      const key = msg.type === 'agent-team' ? 'agentTeam' : 'subagentCatalog'
      // RC.3 起 agentTeam 可无 members；统一经 normalizeTeamProjection 校验并补全。
      const value = snapshot.values[key] ?? null
      if (value !== null && key === 'subagentCatalog' ? !Array.isArray(value) : false) throw new Error('invalid subagent catalog')
      let normalized = value
      if (value !== null && key === 'agentTeam') { try { normalized = normalizeTeamProjection(value) } catch { throw new Error('invalid team projection') } }
      return { kind: msg.type, sessionId: target.value.sessionId, ...requestIdentity,
        projectionState: snapshot.kind === 'migration-required' ? 'migration-required'
          : value === null ? 'unavailable' : 'ready',
        ...(snapshot.kind === 'sequenced' ? { asOfSeq: snapshot.asOfSeq } : {}),
        ...(target.value.parentSessionId === undefined ? {} : {
          parentSessionId: target.value.parentSessionId, subagentMode: target.value.subagentMode,
        }),
        [key]: normalized }
    } catch (error) {
      return { kind: 'error', code: error.code || 'internal', message: error.message,
        requestType: msg.type, sessionId: target.value.sessionId, ...requestIdentity }
    }
  }
  if (msg.type === 'session-agent-preset' || msg.type === 'select-agent-preset') {
    const session = requireSessionId(msg)
    const preset = parseAgentPreset(msg, msg.type, msg.type === 'select-agent-preset')
    const requestId = typeof msg.requestId === 'string' ? { requestId: msg.requestId } : {}
    if (session.error || preset.error) return { ...(session.error || preset.error), ...requestId }
    const method = msg.type === 'session-agent-preset' ? 'session' : 'select'
    const frame = await proxyQuery(api, msg.type, api.agentPresets[method].bind(api.agentPresets), {
      sessionId: session.value, ...(preset.value === undefined ? {} : { agentPreset: preset.value }),
    })
    return { ...frame, sessionId: session.value, ...requestId }
  }
  if (msg.type === 'session-create') {
    if (typeof msg.requestId !== 'string' || !msg.requestId.trim()) {
      return { kind: 'error', code: 'bad-request', message: 'session-create requires a requestId', requestType: 'session-create' }
    }
    const payload = {}
    const preset = parseAgentPreset(msg, msg.type)
    if (preset.error) return { ...preset.error, requestId: msg.requestId }
    if (preset.value !== undefined) payload.agentPreset = preset.value
    if (typeof msg.workspaceId === 'string' && msg.workspaceId.trim()) {
      payload.workspaceId = msg.workspaceId.trim()
    } else if (typeof msg.cwd === 'string' && msg.cwd.trim()) {
      payload.cwd = msg.cwd.trim()
    }
    const frame = await proxyQuery(api, 'session-created', api.sessions.create.bind(api.sessions), payload)
    return { ...frame, ...(frame.kind === 'error' ? { requestType: 'session-create' } : {}), requestId: msg.requestId }
  }
  if (msg.type === 'workspaces') {
    return cachedReadFrame('workspaces', 'workspaces', () => proxyQuery(api, 'workspaces', api.workspace.list.bind(api.workspace), {}))
  }
  if (msg.type === 'sessions') {
    return cachedReadFrame(`sessions:${msg.view === 'summary' ? 'summary' : 'full'}`, 'sessions', async () => {
    const frame = await proxyQuery(api, 'sessions', api.sessions.list.bind(api.sessions), {})
    // view=summary：只保留列表需要的字段。完整 projections（每会话的 tokenUsage 等）
    // 在这帧里占 ~92% 体积，中继线路上是一帧 2.7MB，首页要等它才能出列表。
    if (msg.view !== 'summary' || frame.kind === 'error') return frame
    const items = Array.isArray(frame.items) ? frame.items : Array.isArray(frame.sessions) ? frame.sessions : null
    if (!items) return frame
    const slim = items.map((item) => {
      if (!item || typeof item !== 'object') return item
      const projections = item.projections && typeof item.projections === 'object' ? item.projections : null
      const values = projections && projections.values && typeof projections.values === 'object' ? projections.values : null
      const next = { ...item }
      const openedAt = sessionOpenedAtOf(typeof item.sessionId === 'string' ? item.sessionId
        : (typeof item.session_id === 'string' ? item.session_id
          : (typeof item.id === 'string' ? item.id : '')))
      if (openedAt !== undefined) next.lastOpenedAt = openedAt
      if (projections) {
        // 只留 title：其余投影由 context-dashboard / cost-meter 单独按需拉取。
        next.projections = values && values.title !== undefined
          ? { kind: projections.kind, asOfSeq: projections.asOfSeq, values: { title: values.title } }
          : null
        if (next.projections === null) delete next.projections
      }
      return next
    })
    return { ...frame, ...(frame.items ? { items: slim } : { sessions: slim }) }
    })
  }
  if (msg.type === 'history') {
    const parsedTarget = sessionTargetFromMessage(msg)
    if (parsedTarget.error) return parsedTarget.error
    const target = parsedTarget.value
    const sessionId = target.sessionId
    const cursorError = validateHistoryCursor(msg, sessionId, 'beforeSeq')
    if (cursorError) return { ...cursorError, ...target,
      ...(typeof msg.requestId === 'string' ? { requestId: msg.requestId } : {}) }
    noteSessionOpened(sessionId)
    const payload = { sessionId,
      ...(target.parentSessionId === undefined ? {} : {
        parentSessionId: target.parentSessionId, mode: target.subagentMode,
      }) }
    if (typeof msg.beforeSeq === 'number' && Number.isFinite(msg.beforeSeq)) payload.beforeSeq = msg.beforeSeq
    if (Number.isSafeInteger(msg.throughSeq)) payload.throughSeq = msg.throughSeq
    if (typeof msg.maxMessages === 'number' && Number.isFinite(msg.maxMessages)) payload.maxMessages = msg.maxMessages
    const cacheKey = historyCacheKey(sessionId, { ...msg, ...target })
    if (typeof msg.beforeSeq === 'number') {
      // Older pages are immutable: serve repeat scrolls (and the background prefetch) instantly.
      const cached = historyPageCache.get(cacheKey)
      if (cached) return cached
    }
    const frame = await proxyQuery(api, 'history', api.sessions.history.bind(api.sessions), payload)
    if (frame.kind === 'history') {
      const page = { ...historyPage(frame, { ...msg, sessionId }), ...target,
        ...(typeof msg.requestId === 'string' ? { requestId: msg.requestId } : {}) }
      if (typeof msg.beforeSeq === 'number') historyPageCache.set(cacheKey, page)
      // This frame already carries the projections the projection queries want.
      rememberProjections(sessionId, page)
      // Only the mobile conversation view asks for bounded pages; prefetching
      // other query shapes (tests/admin) would add surprise host reads.
      // And only an explicit older-page request prefetches: the tail request is
      // the client's "am I behind?" poll, which fires every few seconds during a
      // run. Prefetching from it doubles the host session re-read per poll.
      if (typeof msg.beforeSeq === 'number' && msg.view === 'conversation' && Number.isSafeInteger(msg.maxBytes)) {
        prefetchHistoryAhead(api, sessionId, { ...msg, ...target }, page)
      }
      return page
    }
    // History errors must keep the requested sessionId so a mobile inspector
    // can attribute them to its outstanding request instead of waiting for a
    // timeout. The host itself never echoes the id on proxyQuery failures.
    if (frame.kind === 'error') return { ...frame, sessionId, ...target,
      ...(typeof msg.requestId === 'string' ? { requestId: msg.requestId } : {}) }
    return frame
  }
  if (msg.type === 'attachment') {
    const sessionId = requireSessionId(msg)
    if (sessionId.error) return sessionId.error
    const attachmentId = typeof msg.attachmentId === 'string' && msg.attachmentId.trim() !== '' ? msg.attachmentId.trim() : null
    if (!attachmentId) {
      return { kind: 'error', code: 'bad-request', message: 'attachment requires an attachmentId', requestType: 'attachment', sessionId: sessionId.value }
    }
    const frame = await proxyQuery(api, 'attachment', api.sessions.attachment.bind(api.sessions), {
      sessionId: sessionId.value,
      attachmentId,
    })
    if (frame.kind === 'attachment') frame.sessionId = sessionId.value
    return frame
  }
  if (msg.type === 'search') {
    const query = typeof msg.query === 'string' ? msg.query.trim() : ''
    if (!query) {
      return { kind: 'error', code: 'bad-request', message: 'search requires a query', requestType: 'search' }
    }
    return proxyQuery(api, 'search', api.sessions.search.bind(api.sessions), { query }, new AbortController().signal)
  }
  if (msg.type === 'host') {
    return cachedReadFrame('host', 'host', () => proxyQuery(api, 'host', api.host.describe.bind(api.host), {}))
  }
  if (msg.type === 'default-model') {
    try {
      const selection = agentDefaultModel.currentSelection()
      log(`default-model queried: ${selection.provider}/${selection.model}`)
      return { kind: 'default-model', selection }
    } catch (error) {
      const message = error && error.message ? error.message : String(error)
      return { kind: 'error', code: 'internal', message, requestType: 'default-model' }
    }
  }
  if (msg.type === 'save-default-model') {
    const provider = typeof msg.provider === 'string' && msg.provider.trim() !== '' ? msg.provider.trim() : null
    const model = typeof msg.model === 'string' && msg.model.trim() !== '' ? msg.model.trim() : null
    if (!provider || !model) {
      return { kind: 'error', code: 'bad-request', message: 'save-default-model requires provider and model', requestType: 'save-default-model' }
    }
    const selection = { provider, model }
    if (typeof msg.reasoningEffort === 'string' && msg.reasoningEffort.trim() !== '') selection.reasoningEffort = msg.reasoningEffort.trim()
    try {
      await agentDefaultModel.saveSelection(selection)
      log(`default model saved: ${provider}/${model}${selection.reasoningEffort ? ' (effort=' + selection.reasoningEffort + ')' : ''}`)
      return { kind: 'save-default-model', saved: selection }
    } catch (error) {
      const message = error && error.message ? error.message : String(error)
      log(`save-default-model failed: ${message}`)
      return { kind: 'error', code: 'internal', message, requestType: 'save-default-model' }
    }
  }
  if (msg.type === 'fork') {
    const sessionId = requireSessionId(msg)
    if (sessionId.error) return sessionId.error
    const cursorError = validateHistoryCursor(msg, sessionId.value, 'atSeq')
    if (cursorError) return cursorError
    const payload = { sessionId: sessionId.value }
    if (typeof msg.atSeq === 'number' && Number.isFinite(msg.atSeq)) payload.atSeq = Math.floor(msg.atSeq)
    const frame = await proxyQuery(api, 'fork', api.sessions.fork.bind(api.sessions), payload)
    if (frame.kind === 'fork') {
      log(`forked session ${sessionId.value} -> ${frame.sessionId}${payload.atSeq !== undefined ? ' at seq ' + payload.atSeq : ''}`)
    }
    return frame
  }
  if (msg.type === 'session-cancel') {
    const sessionTarget = sessionTargetFromMessage(msg)
    const identity = typeof msg.requestId === 'string' ? { requestId: msg.requestId } : {}
    if (sessionTarget.error) return { ...sessionTarget.error, ...identity }
    const target = sessionTarget.value
    const frame = await proxyQuery(
      api,
      'session-cancel',
      api.sessions.cancel.bind(api.sessions),
      target,
    )
    if (frame.kind === 'error') return { ...frame, ...target, ...identity }
    return { ...frame, kind: 'session-cancelled', ...target, ...identity }
  }
  if (msg.type === 'queue-update') {
    const sessionId = requireSessionId(msg)
    if (sessionId.error) return sessionId.error
    const itemId = typeof msg.itemId === 'string' && msg.itemId.trim() ? msg.itemId.trim() : null
    const actionKind = typeof msg.action === 'string' ? msg.action.trim() : ''
    if (!itemId || !['edit', 'remove', 'steer'].includes(actionKind)) {
      return {
        kind: 'error',
        code: 'bad-request',
        message: 'queue-update requires itemId and action edit, remove, or steer',
        requestType: 'queue-update',
        sessionId: sessionId.value,
      }
    }
    let action
    if (actionKind === 'edit') {
      let text = msg.text
      try {
        if (msg.textParts !== undefined) text = serializeMessageText(msg.text, msg.textParts)
        if (typeof text !== 'string' || !text.trim()) throw new Error('queue-update edit requires non-empty text')
      } catch (error) {
        return {
          kind: 'error',
          code: 'bad-request',
          message: error.message,
          requestType: 'queue-update',
          sessionId: sessionId.value,
          itemId,
        }
      }
      action = { kind: 'edit', content: [{ type: 'text', text }] }
    } else {
      action = { kind: actionKind }
    }
    const frame = await proxyQuery(
      api,
      'queue-update',
      api.sessions.updateQueue.bind(api.sessions),
      { sessionId: sessionId.value, itemId, action },
    )
    if (frame.kind === 'error') return { ...frame, sessionId: sessionId.value, itemId }
    return {
      ...frame,
      kind: 'queue-item-updated',
      sessionId: sessionId.value,
      itemId,
      action: actionKind,
    }
  }
  if (msg.type === 'session-archive') {
    const sessionId = requireSessionId(msg)
    if (sessionId.error) return sessionId.error
    const frame = await proxyQuery(
      api,
      'session-archive',
      api.workspace.archiveSession.bind(api.workspace),
      { sessionId: sessionId.value },
    )
    if (frame.kind === 'error') return { ...frame, sessionId: sessionId.value }
    return { ...frame, kind: 'session-archived', sessionId: sessionId.value }
  }
  if (msg.type === 'session-pin') {
    const sessionId = requireSessionId(msg)
    if (sessionId.error) return sessionId.error
    const identity = { sessionId: sessionId.value,
      ...(typeof msg.requestId === 'string' ? { requestId: msg.requestId } : {}) }
    if (typeof msg.pinned !== 'boolean') {
      return { kind: 'error', code: 'bad-request', requestType: 'session-pin', ...identity,
        message: 'session-pin requires a boolean pinned value' }
    }
    const method = msg.pinned ? api.workspace.pinSession : api.workspace.unpinSession
    const frame = await proxyQuery(api, 'session-pin', method.bind(api.workspace),
      { sessionId: sessionId.value }, pluginContext?.signal)
    if (frame.kind === 'error') return { ...frame, ...identity }
    // The ordered workspace feed owns the list. A delayed mutation response
    // must never replace a newer pin set published by another client.
    return { kind: 'session-pin-set', ...identity }
  }
  if (msg.type === 'session-rename') {
    const sessionId = requireSessionId(msg)
    if (sessionId.error) return sessionId.error
    if (typeof msg.title !== 'string' || !msg.title.trim()) {
      return {
        kind: 'error',
        code: 'bad-request',
        message: 'session-rename requires a non-empty title',
        requestType: 'session-rename',
        sessionId: sessionId.value,
      }
    }
    const frame = await proxyQuery(
      api,
      'session-rename',
      api.sessions.rename.bind(api.sessions),
      { sessionId: sessionId.value, title: msg.title },
    )
    if (frame.kind === 'error') return { ...frame, sessionId: sessionId.value }
    return { ...frame, kind: 'session-renamed', sessionId: sessionId.value }
  }
  if (msg.type === 'workspace-create') {
    const wsPath = typeof msg.path === 'string' && msg.path.trim() !== '' ? msg.path.trim() : null
    if (!wsPath) {
      return { kind: 'error', code: 'bad-request', message: 'workspace-create requires a path', requestType: 'workspace-create' }
    }
    return proxyQuery(api, 'workspace-create', api.workspace.create.bind(api.workspace), { path: wsPath })
  }
  if (msg.type === 'directories') {
    return listServerDirectory(typeof msg.path === 'string' && msg.path.trim() !== '' ? msg.path.trim() : undefined)
  }
  if (msg.type === 'directory-create') {
    return createServerDirectory(msg.path, msg.name)
  }
  if (msg.type === 'models') {
    const sessionId = typeof msg.sessionId === 'string' && msg.sessionId.trim() !== '' ? msg.sessionId.trim() : null
    if (sessionId) {
      // per-session catalog: current selection + routable + full groups
      return proxyQuery(api, 'models', api.sessions.models.bind(api.sessions), { sessionId })
    }
    // global catalog: every provider route, no session needed
    return proxyQuery(api, 'models', api.llm.models.bind(api.llm), {})
  }
  if (msg.type === 'providers') {
    return proxyQuery(api, 'providers', api.llm.providers.bind(api.llm), {})
  }
  if (msg.type === 'web-providers') {
    // 网页搜索/获取的已注册提供方：桌面端设置页通过 ctx.remote.web 读同一份列表，
    // 手机端设置页缺了它就只能硬编码 id，和主机实际注册的提供方越差越远。
    return proxyQuery(api, 'web-providers', api.web.listProviders.bind(api.web), {})
  }
  if (msg.type === 'command-execute') {
    return admitCommand(host, msg)
  }
  if (msg.type === 'commands') {
    const sessionId = requireSessionId(msg)
    if (sessionId.error) return sessionId.error
    const copy = resolveCommandCatalogCopy(msg.locale)
    try {
      // This is the same session-scoped catalog used by the official Web UI.
      // Copy only the stable descriptor fields so no live Typert object crosses
      // the mobile wire. The Web UI also contributes /model client-side; expose
      // the equivalent action here so mobile clients can render the same menu.
      const [listed, skillFrame] = await Promise.all([
        listHostCommands(host, sessionId.value),
        api.skills && typeof api.skills.list === 'function'
          ? proxyQuery(api, 'skills', api.skills.list.bind(api.skills), { sessionId: sessionId.value })
          : Promise.resolve({ kind: 'error', code: 'unsupported', message: 'skill catalog is unavailable', requestType: 'skills' }),
      ])
      if (!Array.isArray(listed)) throw new Error('commands/list returned an invalid catalog')
      const commands = listed
        .filter((command) => command && typeof command.name === 'string' && typeof command.description === 'string')
        .map((command) => ({
          id: `command:${command.name}`,
          name: command.name,
          description: command.description,
          source: 'host',
          action: 'execute',
          ui: commandUiDescriptor(command, copy),
          ...(command.input && typeof command.input.hint === 'string'
            ? { input: { hint: command.input.hint, ...(commandAcceptsAttachments(command) ? { images: true } : {}) } }
            : {}),
        }))
      if (!commands.some((command) => command.name === 'model')) {
        commands.push({
          id: 'command:model',
          name: 'model',
          description: copy.modelDescription,
          source: 'client',
          action: 'select-model',
          ui: commandUiDescriptor({ name: 'model' }, copy),
        })
      }
      const skills = skillFrame.kind === 'skills' && Array.isArray(skillFrame.skills)
        ? skillFrame.skills
          .filter((skill) => skill && typeof skill.name === 'string' && typeof skill.description === 'string')
          .map((skill) => ({
            id: `skill:${skill.name}`,
            name: skill.name,
            description: skill.modelInvocable === true ? skill.description : `${copy.userOnly} · ${skill.description}`,
            source: 'skill',
            action: 'insert',
            modelInvocable: skill.modelInvocable === true,
            ...(typeof skill.whenToUse === 'string' && skill.whenToUse !== '' ? { whenToUse: skill.whenToUse } : {}),
            ui: skillUiDescriptor(skill),
          }))
        : []
      const groups = [
        { id: 'commands', title: copy.commandsTitle, items: commands },
        ...(skills.length > 0 ? [{ id: 'skills', title: copy.skillsTitle, items: skills }] : []),
      ]
      const warnings = skillFrame.kind === 'error'
        ? [{ source: 'skills', code: skillFrame.code, message: skillFrame.message }]
        : []
      log(`command catalog queried: session=${sessionId.value} commands=${commands.length} skills=${skills.length}`)
      return {
        kind: 'commands',
        sessionId: sessionId.value,
        locale: copy.locale,
        groups,
        ...(warnings.length > 0 ? { warnings } : {}),
      }
    } catch (error) {
      const code = error && error.code ? error.code : 'internal'
      const message = error && error.message ? error.message : String(error)
      log(`command catalog failed: session=${sessionId.value} ${code}: ${message}`)
      return { kind: 'error', code, message, requestType: 'commands', sessionId: sessionId.value }
    }
  }
  if (msg.type === 'command-options') {
    const sessionId = requireSessionId(msg)
    if (sessionId.error) return sessionId.error
    const command = typeof msg.command === 'string' && msg.command.trim() !== '' ? msg.command.trim() : null
    if (!command) return { kind: 'error', code: 'bad-request', message: 'command-options requires a command', requestType: 'command-options', sessionId: sessionId.value }
    return loadCommandOptions(api, command, sessionId.value)
  }
  if (msg.type === 'command-select') {
    const sessionId = requireSessionId(msg)
    if (sessionId.error) return sessionId.error
    const command = typeof msg.command === 'string' && msg.command.trim() !== '' ? msg.command.trim() : null
    const optionId = typeof msg.optionId === 'string' && msg.optionId !== '' ? msg.optionId : null
    if (!command || !optionId) return { kind: 'error', code: 'bad-request', message: 'command-select requires command and optionId', requestType: 'command-select', sessionId: sessionId.value }
    return selectCommandOption(api, host, command, sessionId.value, optionId)
  }
  if (msg.type === 'select-model') {
    const sessionId = requireSessionId(msg)
    if (sessionId.error) return sessionId.error
    const provider = typeof msg.provider === 'string' && msg.provider.trim() !== '' ? msg.provider.trim() : null
    const model = typeof msg.model === 'string' && msg.model.trim() !== '' ? msg.model.trim() : null
    if (!provider || !model) {
      return { kind: 'error', code: 'bad-request', message: 'select-model requires provider and model', requestType: 'select-model' }
    }
    const payload = { sessionId: sessionId.value, provider, model }
    if (typeof msg.reasoningEffort === 'string' && msg.reasoningEffort.trim() !== '') payload.reasoningEffort = msg.reasoningEffort.trim()
    return proxyQuery(api, 'select-model', api.sessions.selectModel.bind(api.sessions), payload)
  }
  if (msg.type === 'permission-options') {
    const [frame, catalog] = await Promise.all([
      proxyQuery(api, 'permission-options', api.settings.describe.bind(api.settings), {}),
      proxyQuery(api, 'permission-catalog', api.permissionPresets.catalog.bind(api.permissionPresets), {}),
    ])
    if (frame.kind !== 'permission-options') return frame
    if (catalog.kind === 'error') return catalog
    const out = {
      kind: 'permission-options',
      namespace: (frame.namespaces || []).find((n) => n.ns === 'permission') || null,
      options: catalog.options,
      defaultOptions: catalog.defaultOptions,
      defaultPreset: catalog.defaultPreset,
    }
    const sessionId = typeof msg.sessionId === 'string' && msg.sessionId.trim() !== '' ? msg.sessionId.trim() : null
    if (sessionId) {
      out.sessionId = sessionId
      const hist = await querySessionProjection(api, msg.type, sessionId)
      if (hist.kind === 'error') return hist
      if (hist.kind === 'history' && hist.projections && hist.projections.values) {
        const current = hist.projections.values.permissions
        out.sessionPermissions = current ? { ...current, options: catalog.options } : null
      }
    }
    return out
  }
  if (msg.type === 'permission') {
    const sessionId = requireSessionId(msg)
    if (sessionId.error) return sessionId.error
    const name = typeof msg.name === 'string' && msg.name.trim() !== '' ? msg.name.trim() : null
    if (!name) {
      return { kind: 'error', code: 'bad-request', message: 'permission requires a name', requestType: 'permission' }
    }
    // Execute the /permission command through the Typert Remote gateway — the
    // same endpoint the browser calls (remote.commands.execute). This runs the
    // command registry handler WITHOUT sending anything to the model, and the
    // api-remotes agent lookup resumes cold sessions just like prompt does.
    try {
      // commands/execute 的当前 Typert descriptor 要求 images 字段始终存在；
      // 权限斜杠命令没有附件，因此显式传空数组。
      const execution = await host.commands.execute(
        sessionId.value,
        '/permission ' + name,
        [],
        new AbortController().signal,
      )
      if (execution === undefined || execution === null) {
        return { kind: 'error', code: 'unknown-command', message: 'command not found: /permission', requestType: 'permission', sessionId: sessionId.value }
      }
      log(`permission switched: session=${sessionId.value} preset=${name} (commandId=${execution.commandId})`)
      return {
        kind: 'permission',
        sessionId: sessionId.value,
        set: name,
        commandId: execution.commandId,
        result: execution.result,
      }
    } catch (error) {
      const code = error && error.code ? error.code : 'internal'
      const message = error && error.message ? error.message : String(error)
      log(`permission rejected: ${code}: ${message}`)
      return { kind: 'error', code, message, requestType: 'permission', sessionId: sessionId.value }
    }
  }
  if (msg.type === 'context-usage') {
    const sessionId = requireSessionId(msg)
    if (sessionId.error) return sessionId.error
    const hist = await querySessionProjection(api, msg.type, sessionId.value)
    if (hist.kind !== 'history') return hist
    const values = (hist.projections && hist.projections.values) || {}
    return {
      kind: 'context-usage',
      sessionId: sessionId.value,
      asOfSeq: hist.projections ? hist.projections.asOfSeq : undefined,
      tokenUsage: values.tokenUsage || null,
      contextPressure: values.contextPressure || null,
    }
  }
  if (msg.type === 'session-stats') {
    const sessionId = requireSessionId(msg)
    if (sessionId.error) return sessionId.error
    const hist = await querySessionProjection(api, msg.type, sessionId.value)
    if (hist.kind !== 'history') return hist
    const values = (hist.projections && hist.projections.values) || {}
    return {
      kind: 'session-stats',
      sessionId: sessionId.value,
      asOfSeq: hist.projections ? hist.projections.asOfSeq : undefined,
      sessionStats: values.sessionStats || null,
      tokenUsage: values.tokenUsage || null,
      contextPressure: values.contextPressure || null,
    }
  }
  if (msg.type === 'tasks') {
    const target = sessionTargetFromMessage(msg)
    const identity = typeof msg.requestId === 'string' ? { requestId: msg.requestId } : {}
    if (target.error) return { ...target.error, ...identity }
    return { ...await readSessionProjection(api, 'tasks', target.value, 'todos'), ...identity }
  }
  if (msg.type === 'goal') {
    const target = sessionTargetFromMessage(msg)
    const identity = typeof msg.requestId === 'string' ? { requestId: msg.requestId } : {}
    if (target.error) return { ...target.error, ...identity }
    return { ...await readSessionProjection(api, 'goal', target.value, 'goal'), ...identity }
  }
  if (msg.type === 'goal-edit') {
    const sessionId = requireSessionId(msg)
    if (sessionId.error) return sessionId.error
    const ref = requireGoalRef(msg, sessionId.value)
    if (ref.error) return ref.error
    const payload = { sessionId: sessionId.value, ref: ref.value }
    if (typeof msg.objective === 'string' && msg.objective.trim() !== '') payload.objective = msg.objective.trim()
    if (typeof msg.maxGoalRounds === 'number' && Number.isSafeInteger(msg.maxGoalRounds) && msg.maxGoalRounds > 0) {
      payload.maxGoalRounds = msg.maxGoalRounds
    }
    if (payload.objective === undefined && payload.maxGoalRounds === undefined) {
      return { kind: 'error', code: 'bad-request', message: 'goal-edit requires a non-empty objective or a positive maxGoalRounds', requestType: 'goal-edit', sessionId: sessionId.value }
    }
    return mutateGoal(api, 'goal-edit', 'edit', payload)
  }
  if (msg.type === 'goal-pause' || msg.type === 'goal-resume' || msg.type === 'goal-clear') {
    const sessionId = requireSessionId(msg)
    if (sessionId.error) return sessionId.error
    const ref = requireGoalRef(msg, sessionId.value)
    if (ref.error) return ref.error
    const method = msg.type === 'goal-pause' ? 'pause' : msg.type === 'goal-resume' ? 'resume' : 'clear'
    return mutateGoal(api, msg.type, method, { sessionId: sessionId.value, ref: ref.value })
  }
  if (SCHEDULE_REQUEST_TYPES.has(msg.type)) return handleScheduleQuery(api, msg)
  if (msg.type === 'agent-presets') {
    return proxyQuery(api, 'agent-presets', api.agentPresets.list.bind(api.agentPresets), {})
  }
  if (msg.type === 'defaults') {
    const [presets, catalog] = await Promise.all([
      proxyQuery(api, 'agent-presets', api.agentPresets.list.bind(api.agentPresets), {}),
      proxyQuery(api, 'permission-catalog', api.permissionPresets.catalog.bind(api.permissionPresets), {}),
    ])
    if (presets.kind === 'error') return presets
    if (catalog.kind === 'error') return catalog
    return {
      kind: 'defaults',
      agentPresetDefault: presets.presets?.find((preset) => preset.isDefault)?.id ?? null,
      permissionDefault: catalog.defaultPreset ?? null,
      permissionDefaultOptions: catalog.defaultOptions ?? [],
      // rc.2 removed this roster flag; only an explicit older-host false disables selection.
      modeSelectionEnabled: presets.modeSelectionEnabled !== false,
    }
  }
  if (msg.type === 'gateway-easytier') {
    // 手机端在连上后自动拉取当前 EasyTier 网络参数（网络名/密钥/网关虚拟 IP）。
    // 密钥以网关为准：网关重启或换密钥后手机自动校正，不需要重新扫码。
    const snapshotFactory = pluginContext && pluginContext.easytierSnapshot
    const info = typeof snapshotFactory === 'function' ? snapshotFactory() : null
    if (!info || !info.snapshot) {
      return { kind: 'easytier-config', available: false, easytierNetwork: '', easytierSecret: '', easytierGatewayIpv4: '' }
    }
    return {
      kind: 'easytier-config',
      available: true,
      easytierNetwork: info.snapshot.networkName || '',
      easytierSecret: info.secret || '',
      easytierGatewayIpv4: info.snapshot.ipv4 || '',
      easytierPeers: Array.isArray(info.snapshot.peerUris) ? info.snapshot.peerUris.join(',') : '',
      easytierState: info.snapshot.state || '',
    }
  }
  if (msg.type === 'set-default') {
    const target = typeof msg.target === 'string' && msg.target.trim() !== '' ? msg.target.trim() : null
    const value = typeof msg.value === 'string' && msg.value.trim() !== '' ? msg.value.trim() : null
    if (target !== 'agent-preset' && target !== 'permission') {
      return { kind: 'error', code: 'bad-request', message: 'set-default target must be "agent-preset" or "permission"', requestType: 'set-default' }
    }
    if (!value) {
      return { kind: 'error', code: 'bad-request', message: 'set-default requires a value', requestType: 'set-default' }
    }
    const catalog = target === 'agent-preset'
      ? await proxyQuery(api, 'agent-presets', api.agentPresets.list.bind(api.agentPresets), {})
      : await proxyQuery(api, 'permission-catalog', api.permissionPresets.catalog.bind(api.permissionPresets), {})
    if (catalog.kind === 'error') return catalog
    if (target === 'agent-preset' && catalog.modeSelectionEnabled === false) {
      return { kind: 'error', code: 'mode-selection-disabled', message: 'Agent mode selection is disabled', requestType: 'set-default' }
    }
    const choices = target === 'agent-preset'
      ? catalog.presets?.filter((preset) => !preset.broken).map((preset) => preset.id)
      : catalog.defaultOptions?.map((option) => option.value)
    if (!choices?.includes(value)) {
      return { kind: 'error', code: 'bad-request', message: 'default value is not available', requestType: 'set-default' }
    }
    const ns = target === 'agent-preset' ? 'agent-preset-registry' : 'permission'
    const patch = target === 'agent-preset' ? { selectedDefault: value } : { defaultPreset: value }
    const updated = await proxyQuery(api, 'set-default', api.settings.update.bind(api.settings), { ns, patch })
    if (updated.kind !== 'set-default') return updated
    log(`default updated: ${ns}.${Object.keys(patch)[0]} = ${value}`)
    return { kind: 'set-default', target, value, applied: true, namespace: updated }
  }
  return null
}

// ---------------------------------------------------------------------------
// Device auth: a QR carries a short-lived one-time pairing code. Claiming it
// over WebSocket yields a long-lived bearer token exactly once. The registry
// stores only the token digest. Management endpoints are local-machine only by
// default and mutating requests also require a same-origin browser context.
// ---------------------------------------------------------------------------
function isLoopback(req) {
  const addr = req.socket && req.socket.remoteAddress
  return addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1'
}

function parseProtocols(req) {
  const value = req.headers['sec-websocket-protocol']
  if (typeof value !== 'string') return []
  return value.split(',').map((entry) => entry.trim()).filter(Boolean)
}

function extractCredential(req, allowQueryToken) {
  const authorization = req.headers.authorization
  if (typeof authorization === 'string') {
    const match = /^Bearer\s+([A-Za-z0-9_-]{43})$/i.exec(authorization.trim())
    if (match) return { kind: 'token', value: match[1] }
  }

  for (const protocol of parseProtocols(req)) {
    if (protocol.startsWith('dsh-auth.')) return { kind: 'token', value: protocol.slice('dsh-auth.'.length) }
    if (protocol.startsWith('dsh-pair.')) return { kind: 'pairing', value: protocol.slice('dsh-pair.'.length) }
  }

  try {
    const query = new URL(req.url || '/', 'http://localhost').searchParams
    const pairing = query.get('pairingCode')
    if (pairing) return { kind: 'pairing', value: pairing }
    const token = allowQueryToken && query.get('token')
    if (token) return { kind: 'token', value: token }
  } catch (error) { /* ignore */ }
  return undefined
}

const CLIENT_DEVICE_ID_PATTERN = /^[A-Za-z0-9._:-]{8,128}$/
// A raw subprotocol must also be a valid RFC 6455 token. In particular, ':'
// is valid in the header form but cannot be constructed by browser clients.
const CLIENT_DEVICE_ID_SUBPROTOCOL_PATTERN = /^[A-Za-z0-9._-]{8,128}$/
const MAX_ENCODED_DEVICE_NAME_LENGTH = 512

function extractClientDeviceId(req) {
  const header = req.headers['x-dsh-device-id']
  if (typeof header === 'string') {
    const normalized = header.trim()
    if (CLIENT_DEVICE_ID_PATTERN.test(normalized)) return normalized
  }
  // 浏览器等客户端无法设置自定义握手头，而子协议是浏览器唯一能自定义的握手元数据。
  // 让这类客户端把同一安装级设备 ID 放进 `dsh-device.<id>` 子协议即可完成配对。
  // 设备 ID 不是凭证：配对仍需要一次性配对码，长期 token 仍由 claimPairing() 签发。
  for (const protocol of parseProtocols(req)) {
    if (!protocol.startsWith('dsh-device.')) continue
    const normalized = protocol.slice('dsh-device.'.length).trim()
    if (CLIENT_DEVICE_ID_SUBPROTOCOL_PATTERN.test(normalized)) return normalized
  }
  return undefined
}

function extractClientDeviceName(req) {
  const value = req.headers['x-dsh-device-name']
  if (typeof value === 'string' && value.length <= MAX_ENCODED_DEVICE_NAME_LENGTH
    && /^[A-Za-z0-9+/]*={0,2}$/.test(value)) {
    const name = Buffer.from(value, 'base64').toString('utf8').trim()
    if (name && !/[\u0000-\u001f\u007f\ufffd]/.test(name)) return name.slice(0, 80)
  }
  // 同理，浏览器把设备名放进 `dsh-device-name.<base64url>`；设备名只用于展示，
  // 不参与鉴权。
  for (const protocol of parseProtocols(req)) {
    if (!protocol.startsWith('dsh-device-name.')) continue
    const encoded = protocol.slice('dsh-device-name.'.length)
    if (encoded.length > MAX_ENCODED_DEVICE_NAME_LENGTH || !/^[A-Za-z0-9_-]+$/.test(encoded)) continue
    const name = Buffer.from(encoded, 'base64url').toString('utf8').trim()
    if (name && !/[\u0000-\u001f\u007f\ufffd]/.test(name)) return name.slice(0, 80)
  }
  return undefined
}

function rejectUpgrade(socket, status, message, probe) {
  const reason = status === 401 ? 'Unauthorized' : status === 403 ? 'Forbidden' : status === 404 ? 'Not Found' : status === 503 ? 'Service Unavailable' : 'Bad Request'
  socket.end(`HTTP/1.1 ${status} ${reason}\r\n${gatewayProbeHeader(probe)}Connection: close\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: ${Buffer.byteLength(message)}\r\n\r\n${message}`)
}

function isRoutablePrivateEndpoint(value) {
  try {
    const url = new URL(value)
    let hostname = url.hostname.replace(/^\[|\]$/g, '').split('%')[0].toLowerCase()
    if (hostname.startsWith('::ffff:')) hostname = hostname.slice('::ffff:'.length)
    return (url.protocol === 'ws:' || url.protocol === 'wss:') &&
      isPrivateNetworkHostname(hostname) && !isLocalHostname(hostname) &&
      !/^127(?:\.\d{1,3}){3}$/.test(hostname) && !hostname.startsWith('169.254.')
  } catch {
    return false
  }
}

function isTailscaleEndpoint(value) {
  try {
    const url = new URL(value)
    const host = url.hostname.replace(/^\[|\]$/g, '').split('%')[0]
    return isTailscaleIp(host) || /\.ts\.net$/i.test(host)
  } catch {
    return false
  }
}

// EasyTier 线路地址：必须是 ws:// + EasyTier 虚拟网里的私有 IPv4。100.64/10 虽然也被
// 当作「私有」，但那是 Tailscale 的网段，不能当成 EasyTier 入口；节点已知自己地址时
// 进一步要求同 /24，避免把别的私有网段误认成这条线路。
function isEasyTierEndpoint(value, snapshot = null) {
  try {
    const url = new URL(value)
    if (url.protocol !== 'ws:') return false
    const host = url.hostname.replace(/^\[|\]$/g, '')
    if (!/^(?:\d{1,3}\.){3}\d{1,3}$/.test(host)) return false
    const parts = host.split('.').map(Number)
    if (parts.some((part) => part > 255)) return false
    const privateV4 = parts[0] === 10 ||
      (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) ||
      (parts[0] === 192 && parts[1] === 168)
    if (!privateV4) return false
    const nodeIp = String((snapshot && snapshot.ipv4) || '').split('/')[0]
    if (!/^(?:\d{1,3}\.){3}\d{1,3}$/.test(nodeIp)) return true
    const nodeParts = nodeIp.split('.').map(Number)
    return parts[0] === nodeParts[0] && parts[1] === nodeParts[1] && parts[2] === nodeParts[2]
  } catch {
    return false
  }
}

function isPublicSecureEndpoint(value) {
  try {
    const url = new URL(value)
    return url.protocol === 'wss:' && !isPrivateNetworkHostname(url.hostname)
  } catch {
    return false
  }
}

function privateLanAddresses() {
  const physical = []
  const fallback = []
  const virtualInterface = /^(?:docker|br-|veth|utun|awdl|llw|vmnet|vbox|virbr|tailscale|wg)/i
  for (const [name, records] of Object.entries(os.networkInterfaces())) {
    for (const record of records || []) {
      if (!record || record.internal || record.family !== 'IPv4' || !isPrivateNetworkHostname(record.address)) continue
      const target = virtualInterface.test(name) ? fallback : physical
      if (!target.includes(record.address)) target.push(record.address)
    }
  }
  return physical.length ? physical : fallback
}

function lanWebSocketUrls(options, wsPath, boundPort) {
  if (!options.lanEnabled) return []
  const advertised = typeof options.lanAdvertiseHost === 'string' ? options.lanAdvertiseHost.trim() : ''
  const hosts = advertised
    ? [advertised]
    : options.lanHost && options.lanHost !== '0.0.0.0' && options.lanHost !== '::'
      ? [options.lanHost]
      : privateLanAddresses()
  return hosts
    .filter((host) => isPrivateNetworkHostname(host))
    .map((host) => `ws://${host.includes(':') ? `[${host}]` : host}:${boundPort}${wsPath}`)
}

function badRequest(message) {
  const error = new Error(message)
  error.status = 400
  return error
}

function normalizePublicUrl(value, req, wsPath) {
  let raw = typeof value === 'string' ? value.trim() : ''
  if (!raw) {
    const host = req.headers.host || `127.0.0.1`
    raw = `${req.socket && req.socket.encrypted ? 'wss' : 'ws'}://${host}${wsPath}`
  }
  let url
  try { url = new URL(raw) } catch { throw badRequest('invalid WebSocket endpoint URL') }
  if (url.protocol === 'https:') url.protocol = 'wss:'
  if (url.protocol === 'http:') url.protocol = 'ws:'
  if (url.protocol !== 'ws:' && url.protocol !== 'wss:') throw badRequest('publicUrl must use wss:// (ws:// is allowed only for localhost, private LAN and Tailscale addresses)')
  if (url.username || url.password || url.search || url.hash) throw badRequest('publicUrl must not contain credentials, query parameters, or a fragment')
  if (['0.0.0.0', '[::]', '::'].includes(url.hostname)) throw badRequest('endpoint must not use an unspecified listen address')
  if (url.protocol === 'ws:' && !isPrivateNetworkHostname(url.hostname)) throw badRequest('publicUrl must use wss:// outside localhost, a private LAN or Tailscale')
  return url.toString()
}

function isSameOrigin(req) {
  const origin = req.headers.origin
  if (origin === undefined) return true
  if (typeof origin !== 'string' || typeof req.headers.host !== 'string') return false
  try {
    return new URL(origin).host === req.headers.host
  } catch (error) {
    return false
  }
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = ''
    let bytes = 0
    let oversized = false
    req.on('data', (chunk) => {
      bytes += chunk.length
      if (bytes > MAX_MANAGEMENT_BODY_BYTES) oversized = true
      else data += chunk
    })
    req.on('end', () => {
      if (oversized) {
        const error = new Error('request body is too large')
        error.status = 413
        reject(error)
        return
      }
      try {
        const body = data === '' ? {} : JSON.parse(data)
        if (!body || typeof body !== 'object' || Array.isArray(body)) throw new TypeError('expected an object')
        resolve(body)
      } catch (cause) {
        const error = new Error('request body must be a JSON object', { cause })
        error.status = 400
        reject(error)
      }
    })
    req.on('error', reject)
  })
}

function securityHeaders(contentType) {
  return {
    'Content-Type': contentType,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  }
}

function sendJson(res, status, value) {
  const body = JSON.stringify(value)
  res.writeHead(status, { ...securityHeaders('application/json; charset=utf-8'), 'Content-Length': Buffer.byteLength(body) })
  res.end(body)
}

function callSystemHelper(message, timeoutMs = 2_000) {
  return new Promise((resolve, reject) => {
    let settled = false
    let body = ''
    const finish = (error, value) => {
      if (settled) return
      settled = true
      socket.destroy()
      if (error) reject(error)
      else resolve(value)
    }
    const socket = net.createConnection(HELPER_SOCKET)
    socket.setEncoding('utf8')
    socket.setTimeout(timeoutMs)
    socket.on('connect', () => socket.write(`${JSON.stringify(message)}\n`))
    socket.on('data', (chunk) => {
      body += chunk
      if (body.length > 1024 * 1024) return finish(new Error('system helper response is too large'))
      const newline = body.indexOf('\n')
      if (newline < 0) return
      try {
        const response = JSON.parse(body.slice(0, newline))
        if (!response || response.ok !== true) throw new Error(response && response.error ? response.error : 'system helper request failed')
        finish(null, response.result)
      } catch (error) {
        finish(error)
      }
    })
    socket.on('timeout', () => finish(new Error('system helper request timed out')))
    socket.on('error', (error) => finish(error))
    socket.on('end', () => {
      if (!settled) finish(new Error('system helper closed without a response'))
    })
  })
}

async function systemHelperStatus() {
  try {
    return await callSystemHelper({ action: 'status' })
  } catch (error) {
    return {
      installed: false,
      configured: false,
      error: error && error.message ? error.message : String(error),
    }
  }
}

const plugin = {
  name: 'weapp-gateway',
  Config,
  // Hard dependencies: the gateway registers on the host web server and
  // admits mobile messages through the Host Remote Gateway. Cordis must not
  // activate this row before either service exists.
  inject: ['webServer', 'typertGateway', 'connection', 'agentDefaultModel'],
  // exported for local tests; Cordis ignores unknown plugin fields
  admitMessage,
  handleQuery,
  apply(ctx, config) {
    // 每次插件重新加载都清空读缓存，避免跨实例复用旧宿主的数据。
    readFrameCache.clear()
    const webServer = ctx.webServer
    if (typeof ctx.connection?.createPeer !== 'function') {
      throw new Error('weapp-gateway requires DSH 0.2.1-rc.2 or later with Connection.createPeer')
    }
    const peer = ctx.connection.createPeer({ principal: { kind: 'owner' }, interactions: 'none' })
    const api = createDshHostAdapter(ctx.typertGateway, peer, ctx.connection, {
      runtimeVersion: DSH_RUNTIME_VERSION, parseWireImages,
      // 朗读 DeepSeek TTS 是可选 Bundle：仅在设备请求时读取当前 host 服务，不在手机端保存账号/Key。
      textToSpeech: () => ctx.get?.('textToSpeech'),
    })
    // Bot 桥是否可用只取决于宿主是否提供 /api 共享路由；启动时打一行便于线上确认能力已接入。
    if (api.bot) log('bot bridge enabled (bot-v1: /api/bot, /api/bot/feed)')
    // 手机端「导入网页会话」：把分块收到的 ZIP 交给 Host 官方导入路由。
    const deepseekImports = createDeepseekImportManager({ route: api.sharedFetchRoute })
    ctx.effect(() => () => { deepseekImports.dispose() })
    // Optional lifecycle-bound services: hosts without session projections keep working.
    registerContextProjection(ctx)
    registerContextServices(ctx)
    // Cost meter is standalone: it registers its own `costMeter` session
    // projection (so the host folds usage into the projection cache) and reads
    // that back in-process — no `dsh-cost-meter` plugin required.
    registerCostMeterProjection(ctx)
    registerCostMeterServices(ctx)
    // Optional lifecycle-bound service: hosts without the DeepSeek account bundle keep working.
    ctx.inject(['accountController'], accountCtx => {
      api.account = accountCtx.accountController
      accountCtx.effect(() => () => { api.account = undefined })
    })
    const clawbotService = createClawbotService(ctx)
    ctx.effect(() => () => clawbotService.dispose())
    // Optional lifecycle-bound service: old hosts retain all existing gateway features.
    ctx.inject(['workspaceChanges'], changesCtx => {
      // 宿主 workspace-changes 投影服务（bridge 协议）；官方 HTTP 路由由 adapter 的
      // workspaceChanges（available/refresh/read）单独提供，两者不能互相覆盖。
      api.hostWorkspaceChanges = changesCtx.workspaceChanges
      changesCtx.effect(() => () => { api.hostWorkspaceChanges = undefined })
    })
    const host = api
    const agentDefaultModel = ctx.agentDefaultModel
    const options = {
      path: DEFAULT_WS_PATH,
      requireAuth: true,
      gatewayEnabled: false,
      gatewayStateFile: '',
      relayStateFile: '',
      gatewayName: '',
      endpoints: [],
      gatewayWaitTimeoutMs: DEFAULT_GATEWAY_WAIT_TIMEOUT_MS,
      maxPayloadBytes: DEFAULT_MAX_WS_PAYLOAD_BYTES,
      fileDownloadsEnabled: true,
      fileDownloadMaxBytes: DEFAULT_FILE_DOWNLOAD_MAX_BYTES,
      fileDownloadChunkBytes: DEFAULT_FILE_DOWNLOAD_CHUNK_BYTES,
      fileDownloadIdleMs: DEFAULT_FILE_DOWNLOAD_IDLE_MS,
      fileDownloadMaxTransfers: DEFAULT_FILE_DOWNLOAD_MAX_TRANSFERS,
      ...FILE_UPLOAD_DEFAULTS,
      adminLoopbackOnly: true,
      publicUrl: '',
      deviceFile: '',
      pairingTtlMs: DEFAULT_PAIRING_TTL_MS,
      allowQueryToken: false,
      publicUrlFile: '/etc/dsh-mobile-gateway/public-url',
      lanEnabled: false,
      lanHost: '0.0.0.0',
      lanPort: 3081,
      lanAdvertiseHost: '',
      relayUrl: '',
      notificationServiceUrl: 'https://dsh.ahwe.top',
      cloudflaredPath: 'cloudflared',
      cloudflarePort: 3082,
      cloudflareStateFile: '',
      tailscaleEnabled: false,
      tailscaleAuthKey: '',
      tailscaleHostname: '',
      tailscaleServePort: 3081,
      tailscaleMode: 'auto',
      tailscaleControlUrl: 'https://controlplane.tailscale.com',
      tailscaleHelperPath: '',
      easytierMode: 'auto',
      easytierNetworkName: '',
      easytierNetworkSecret: '',
      easytierIpv4: '',
      // LAN-only：默认不给任何公共中继对端，手机端按当前网关 LAN 入口动态补直连对端。
      easytierPeers: RELAY_PEERS,
      easytierListenPort: 11010,
      easytierRpcPort: 15878,
      easytierHostname: '',
      easytierCorePath: '',
      easytierDownloadBase: '',
      // 仅供测试注入：默认落在 ~/.dsh/easytier。
      easytierStateDir: '',
      logFile: '',
      ...(config || {}),
    }
    const wsPath = options.path
    if (typeof wsPath !== 'string' || !wsPath.startsWith('/') || wsPath.endsWith('/') || wsPath.includes('?') || wsPath.includes('#')) {
      throw new Error('weapp-gateway: path must be an absolute pathname without a trailing slash, query, or fragment')
    }
    if (options.lanEnabled === true && (typeof options.lanHost !== 'string' || !options.lanHost.trim())) {
      throw new Error('weapp-gateway: lanHost must be a non-empty listen address')
    }
    if (options.lanEnabled === true && options.lanAdvertiseHost && !isPrivateNetworkHostname(options.lanAdvertiseHost)) {
      throw new Error('weapp-gateway: lanAdvertiseHost must be localhost or a private LAN address')
    }
    if (typeof options.cloudflaredPath !== 'string' || !options.cloudflaredPath.trim()) {
      throw new Error('weapp-gateway: cloudflaredPath must be a nonempty executable path')
    }
    // An explicit logFile keeps test runs out of the operator's shared log.
    if (typeof options.logFile !== 'string') {
      throw new Error('weapp-gateway: logFile must be a string')
    }
    if (options.logFile.trim()) {
      const requested = options.logFile.trim()
      if (!path.isAbsolute(requested)) {
        throw new Error('weapp-gateway: logFile must be an absolute path')
      }
      logFile = requested
      logFileBytes = null
    }
    const completionNotifications = createCompletionNotifications({
      serviceUrl: options.notificationServiceUrl,
      log,
    })
    let requireAuth = options.requireAuth !== false
    const adminLoopbackOnly = options.adminLoopbackOnly !== false
    const deviceFile = options.deviceFile || path.join(os.homedir(), '.dsh', 'mobile-gateway-devices.json')
    if (options.gatewayMode !== undefined && !GATEWAY_MODES.includes(options.gatewayMode)) throw new Error('invalid gatewayMode')
    if (typeof options.gatewayName !== 'string' || options.gatewayName.trim().length > 80) throw new Error('gatewayName must be at most 80 characters')
    const normalizeEndpoints = (values) => {
      if (!Array.isArray(values) || values.length > 16 || values.some((value) => typeof value !== 'string' || !value.trim() || value.length > 2048)) {
        throw badRequest('endpoints must be an array of at most 16 nonempty URLs (2048 characters each)')
      }
      return [...new Set(values.map((value) => normalizePublicUrl(value, { headers: {} }, wsPath)))]
    }
    const configuredEndpoints = normalizeEndpoints(options.endpoints)
    const gatewayState = createGatewayState(options.gatewayStateFile || `${deviceFile}.gateway.json`)
    const relayState = createRelayState(options.relayStateFile || `${deviceFile}.relay.json`)
    // 也支持用环境变量配置 TURN（不写状态文件）：DSH_WEBRTC_TURN_URL / _USERNAME / _CREDENTIAL
    const envTurnUrls = String(process.env.DSH_WEBRTC_TURN_URL || '')
      .split(',').map((one) => one.trim()).filter((one) => one.length > 0)
    const envTurn = envTurnUrls.length > 0
      ? [{ urls: envTurnUrls, username: process.env.DSH_WEBRTC_TURN_USERNAME || '', credential: process.env.DSH_WEBRTC_TURN_CREDENTIAL || '' }]
      : null
    let transportSettings = normalizeTransportConfig({ ...TRANSPORT_DEFAULTS, ...options.webrtc, ...gatewayState.webrtc,
      ...(envTurn && gatewayState.webrtc?.turnServers === undefined && options.webrtc?.turnServers === undefined ? { turnServers: envTurn } : {}),
      ...(gatewayState.webrtc?.stunServers !== undefined ? { stunServers: managedStunServers(gatewayState.webrtc.stunServers) } : {}),
    })
    let pairingRoute = gatewayState.pairingRoute ??
      (transportSettings.enabled && transportSettings.mode !== 'ws-only' ? 'p2p' : 'lan')
    // 「自动选择」在未显式保存过传输偏好时也默认优先 P2P（失败自动回退 WebSocket）
    if (gatewayState.webrtc === undefined && pairingRoute === 'auto' && !transportSettings.enabled) {
      transportSettings = normalizeTransportConfig({ ...transportSettings, enabled: true, mode: 'prefer-webrtc' })
    }
    const gatewayIdentity = { gatewayId: gatewayState.gatewayId, gatewayName: options.gatewayName.trim() || os.hostname().slice(0, 80) }

    // Relay pairing needs a local bridge process. Once registered, keep it
    // alive independently of the selected route so direct App clients and
    // existing relay-backed mini-program clients can stay connected together.
    const relayConnector = createRelayConnector({
      relay: options.relayUrl || relayState.relay?.relay || '',
      gatewayUrl: `ws://127.0.0.1:${webServer.port}${wsPath}`,
      gatewayName: gatewayIdentity.gatewayName,
      mgmtUrl: `http://127.0.0.1:${webServer.port}`,
      stateDir: resolveStateDir(),
      // 注入缝：与 cloudflared 一致。测试用它包住真正的 spawn，
      // 既拿到连接器的环境变量（GATEWAY_URL 等）又不妨碍它真的跑起来。
      spawnProcess: options.spawnProcess,
      log,
    })
    let relayEnsureTimer = null
    const clearRelayEnsure = () => {
      if (relayEnsureTimer === null) return
      clearTimeout(relayEnsureTimer)
      relayEnsureTimer = null
    }
    // A registration in the state file is not proof that a bridge is alive:
    // our bundled child dies with the plugin while the registration persists.
    // Ensure it for relay pairing or any previously registered relay; the
    // supervisor's pid lock defers to an installed connector when present.
    const ensureRelayConnector = (delayMs = 1500) => {
      clearRelayEnsure()
      if (!shouldRunRelayConnector(relayState)) return
      relayEnsureTimer = setTimeout(() => {
        relayEnsureTimer = null
        if (!shouldRunRelayConnector(relayState)) return
        relayConnector.start()
      }, delayMs)
      relayEnsureTimer.unref?.()
    }
    const registry = createRegistry(deviceFile, { pairingTtlMs: options.pairingTtlMs })
    const uiState = createUiState(`${deviceFile}.ui.json`)
    const wss = new WebSocketServer({
      noServer: true,
      maxPayload: options.maxPayloadBytes,
      // Authentication data may ride in requested subprotocols, but a secret
      // must never be echoed as the negotiated protocol.
      handleProtocols(protocols) {
        return protocols.has('dsh-mobile-v1') ? 'dsh-mobile-v1' : false
      },
    })
    const clients = new Set()
    let phoneContextEnabled = gatewayState.phoneContextEnabled ?? options.phoneContextEnabled ?? true
    const deviceTools = createDeviceTools({ registry, enabled: () => gatewayEnabled, contextEnabled: () => phoneContextEnabled, log })
    const brokers = globalThis[BROKERS] ??= new Map()
    brokers.set(gatewayIdentity.gatewayId, deviceTools)
    ctx.effect(() => () => { deviceTools.dispose(); if (brokers.get(gatewayIdentity.gatewayId) === deviceTools) brokers.delete(gatewayIdentity.gatewayId) })
    const networkDiagnostics = createNetworkDiagnostics({ clients, devices: () => registry.list() })
    const sessionReplay = createSessionReplay()
    const pluginInstallOwners = new Map()
    const pendingQuestions = new Map()
    const pendingApprovals = new Map()
    const fileTransfers = createFileTransferManager(api, options)
    const fileUploads = createFileUploadManager(api, options)
    const speechInput = createSpeechInputManager(api, options)
    const fileTransferExpiryTimer = setInterval(() => {
      fileTransfers.expire().catch((error) => {
        log(`file download expiry failed: ${error && error.message ? error.message : String(error)}`)
      })
    }, Math.min(options.fileDownloadIdleMs, options.fileUploadIdleMs, 30_000))
    const backgroundStreamAbort = new AbortController()
    let archivedSessionIds = null
    let pinnedSessionIds = null
    let sessionQueues = null
    let sessionProjectionBaselines = {}
    let counter = 0
    let gatewayMode = gatewayState.mode ?? options.gatewayMode ?? (options.gatewayEnabled === true ? 'persistent' : 'disabled')
    const gatewayInstanceId = crypto.randomUUID()
    let gatewayEnabled = gatewayMode !== 'disabled'
    let waitExpiresAt = null
    let waitTimer = null
    let connectedSinceEnabled = false
    let lastAuthRejectLogAt = 0
    let suppressedAuthRejects = 0
    let lanServer = null
    let lanListening = false
    let lanListenError = null
    let lanBoundPort = options.lanPort
    let lanDisposeLanRetry = null
    let tunnel = null
    let tailscaleServe = null
    let easytierNode = null
    let rtc = null
    const configuredPublicUrl = () => {
      if (typeof options.publicUrl === 'string' && options.publicUrl.trim()) return options.publicUrl.trim()
      if (typeof options.publicUrlFile !== 'string' || !options.publicUrlFile.trim()) return ''
      try {
        return fs.readFileSync(options.publicUrlFile, 'utf8')
          .split(/\r?\n/)
          .map((line) => line.trim())
          .find((line) => line && !line.startsWith('#')) || ''
      } catch (error) {
        if (!error || error.code !== 'ENOENT') log(`unable to read publicUrlFile: ${error && error.message ? error.message : String(error)}`)
        return ''
      }
    }

    const tailscaleStatus = () => {
      const base = tailscaleInterfaceStatus({ listening: lanListening, host: options.lanHost, port: lanBoundPort, wsPath })
      const serveState = tailscaleServe ? tailscaleServe.snapshot() : { enabled: false, backendState: 'disabled', loginUrl: '', error: '' }
      // 只有节点真的 Running 才暴露 serveUrl，避免状态在「等待授权/已授权」之间闪
      const serveUrl = serveState.backendState === 'Running' ? (serveState.publicUrl || '') : ''
      return {
        ...base,
        serveUrl,
        urls: serveUrl ? [serveUrl, ...(base.urls || [])] : (base.urls || []),
        nodeSource: serveState.nodeSource || 'none',
        node: serveState,
        serve: serveState,
      }
    }

    // EasyTier 私有网络线路：状态快照 + 两条可由网关自己判断的可用性条件。
    // 入站流量由 EasyTier 的数据面转发到本机 127.0.0.1 的同一端口，因此局域网监听
    // 必须包含回环地址；节点 Running 但局域网没监听时，地址一律不外发。
    // includeSecret：仅当请求来自本机回环时才把密钥带出去（面板要能「显示/复制」）。
    // 以前只有 /mgw/easytier 单独接口会回密钥，而面板读的是 /mgw/status，
    // 那里从来不带 secret，所以点「显示」看到的是空框。
    const easytierStatus = (includeSecret = false) => {
      const snapshot = easytierNode ? easytierNode.snapshot() : {
        enabled: false,
        mode: 'off',
        state: 'disabled',
        networkName: '',
        secretSet: false,
        ipv4: '',
        hostname: '',
        peers: [],
        peerCount: 0,
        urls: [],
        wsUrl: '',
        lanLoopback: true,
        corePath: '',
        coreSource: '',
        version: '',
        error: '',
      }
      const loopbackReady = lanListening && snapshot.lanLoopback !== false
      const urls = loopbackReady && snapshot.state === 'running' ? (snapshot.urls || []) : []
      return {
        ...snapshot,
        urls,
        wsUrl: urls[0] || '',
        listening: lanListening,
        loopbackReady,
        port: lanBoundPort,
        // 面板「自动填写」用：网络名两端必须一致，节点名按客户端区分（网关 dsh-easytier-win）。
        suggested: suggestEasytierDefaults({ hostname: options.easytierHostname || '' }),
        // 只有本机面板才下发密钥：跨机器打开时留空，避免密钥随状态接口外泄。
        ...(includeSecret ? { secret: easytierNode ? (easytierNode.networkSecret || '') : '' } : {}),
      }
    }

    const advertisedEndpoints = (primary, extra = []) => {
      const publicUrl = configuredPublicUrl()
      return normalizeEndpoints([...new Set([
        ...(primary ? [primary] : []),
        ...extra,
        ...configuredEndpoints,
        ...(publicUrl ? [publicUrl] : []),
        // 只有隧道进程真的在线时才宣告地址：以前只看 publicUrl（enabled 就返回），
        // cloudflared 挂掉后仍会把旧 quick tunnel URL 下发给手机，
        // 客户端据此显示「Cloudflare」线路，点了永远连不上。
        ...(tunnel?.snapshot().state === 'online' ? [tunnel.snapshot().publicUrl] : []),
        ...(tailscaleServe?.snapshot().publicUrl ? [tailscaleServe.snapshot().publicUrl] : []),
        // 内嵌 Tailscale 节点的直连地址（ws://100.x:3081）：手机切 Tailscale 时直接拨这个，
        // 不依赖历史配对记录里可能已失效的 wss://<node>.ts.net 域名。
        ...(tailscaleServe ? (tailscaleServe.snapshot().urls || []) : []),
        ...(lanListening ? lanWebSocketUrls(options, wsPath, lanBoundPort) : []),
        // Tailscale 直连地址与局域网同等作为候选：手机在同一 tailnet 时可直连，
        // 不在 tailnet 的客户端会自然失败并回退到其他候选。
        ...(lanListening ? tailscaleInterfaceStatus({ listening: true, host: options.lanHost, port: lanBoundPort, wsPath }).urls : []),
      ])])
    }

    const setGatewayMode = (mode, reason, persist = true) => {
      if (!GATEWAY_MODES.includes(mode)) throw badRequest('mode must be disabled, temporary, or persistent')
      // Commit before changing the live service, so a failed save never reports success.
      if (persist) gatewayState.setMode(mode)
      if (waitTimer) clearTimeout(waitTimer)
      waitTimer = null
      gatewayMode = mode
      gatewayEnabled = mode !== 'disabled'
      waitExpiresAt = null
      connectedSinceEnabled = [...clients].some((client) => client.readyState === 1)
      if (mode === 'temporary' && !connectedSinceEnabled) {
        waitExpiresAt = Date.now() + options.gatewayWaitTimeoutMs
        waitTimer = setTimeout(() => {
          waitTimer = null
          if (!gatewayEnabled || connectedSinceEnabled || [...clients].some((client) => client.readyState === 1)) return
          gatewayEnabled = false
          gatewayMode = 'disabled'
          waitExpiresAt = null
          // Deliberately NOT persisted: the operator's saved choice is
          // 'temporary', and the panel documents that a restart re-counts
          // the window. Writing 'disabled' here would silently turn their
          // choice into a permanent off switch, so every phone reconnect
          // after the next restart would be rejected with 503 until
          // somebody noticed and re-enabled the gateway by hand.
          log('mobile gateway automatically disabled: no device connected before timeout')
          void tunnel?.reconcile()
        }, options.gatewayWaitTimeoutMs)
      } else if (mode === 'disabled') {
        rtc?.closeAll()
        deviceTools.dispose()
        for (const client of clients) client.close(4004, 'mobile gateway disabled')
      }
      log(`mobile gateway mode=${mode}${reason ? `: ${reason}` : ''}`)
      void tunnel?.reconcile()
    }

    const logAuthRejected = (req) => {
      const now = Date.now()
      if (now - lastAuthRejectLogAt >= 30_000) {
        const suffix = suppressedAuthRejects ? ` (${suppressedAuthRejects} repeated attempts suppressed)` : ''
        const remote = (req.socket && req.socket.remoteAddress) || 'unknown'
        const origin = typeof req.headers.origin === 'string' ? req.headers.origin.slice(0, 160) : '-'
        const userAgent = typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'].slice(0, 160) : '-'
        log(`auth rejected: missing or invalid device credential; remote=${remote}; origin=${origin}; user-agent=${userAgent}${suffix}`)
        lastAuthRejectLogAt = now
        suppressedAuthRejects = 0
      } else {
        suppressedAuthRejects += 1
      }
    }

    const questionFrameFor = (rpcId, payload, replay = false) => ({
      kind: 'question-requested',
      rpcId: String(rpcId),
      sessionId: String(payload.sessionId),
      questions: payload.questions,
      ...(replay ? { replay: true } : {}),
    })

    const approvalFrameFor = (rpcId, payload, replay = false) => ({
      kind: 'approval-requested',
      rpcId: String(rpcId),
      sessionId: String(payload.sessionId),
      approvalId: String(payload.approvalId),
      toolName: payload.toolName,
      ...(payload.callId !== undefined ? { callId: payload.callId } : {}),
      ...(payload.reason !== undefined ? { reason: payload.reason } : {}),
      ...(payload.displayReason !== undefined ? { displayReason: payload.displayReason } : {}),
      ...(replay ? { replay: true } : {}),
    })

    const broadcastInteractionFrame = (frame) => {
      const wire = stringifyWireFrame(frame)
      for (const client of clients) {
        if (client.mobileChannel === 'conversation') continue
        if (client.filterSessionId && client.filterSessionId !== frame.sessionId) continue
        if (client.readyState === 1) client.send(wire)
      }
    }

    // Session-list metadata must reach every connected client even when it is
    // subscribed to one conversation. Subscriptions only scope the heavier
    // conversation and interaction streams.
    const broadcastSessionMetadataFrame = (frame) => {
      const wire = stringifyWireFrame(frame)
      for (const client of clients) {
        if (client.mobileChannel === 'conversation') continue
        if (client.readyState === 1) client.send(wire)
      }
    }

    const replayPendingInteractions = (ws, trigger) => {
      // In split-channel mode `subscribe` belongs to the conversation socket,
      // while interaction frames belong to the control socket. Bridge a
      // conversation subscription to every live control/legacy socket so
      // reopening a Session restores its still-pending cards. Reducers dedupe
      // by rpcId, so replaying to another trusted device is harmless and keeps
      // all active clients in sync.
      // The companion control socket already receives a full replay when it
      // connects, so a bare conversation connect must not duplicate it again.
      if (ws.mobileChannel === 'conversation' && trigger !== 'subscribe') {
        return { questionCount: 0, approvalCount: 0 }
      }
      const recipients = ws.mobileChannel === 'conversation'
        ? [...clients].filter((client) => client.readyState === 1 && client.mobileChannel !== 'conversation')
        : [ws]
      if (recipients.length === 0) return { questionCount: 0, approvalCount: 0 }
      const sessionId = ws.filterSessionId
      let questionCount = 0
      let approvalCount = 0
      for (const pending of pendingQuestions.values()) {
        if (sessionId && sessionId !== pending.sessionId) continue
        const wire = stringifyWireFrame(questionFrameFor(pending.rpcId, pending, true))
        for (const recipient of recipients) {
          if (recipient.filterSessionId && recipient.filterSessionId !== pending.sessionId) continue
          recipient.send(wire)
        }
        questionCount += 1
      }
      for (const pending of pendingApprovals.values()) {
        if (sessionId && sessionId !== pending.sessionId) continue
        const wire = stringifyWireFrame(approvalFrameFor(pending.rpcId, pending, true))
        for (const recipient of recipients) {
          if (recipient.filterSessionId && recipient.filterSessionId !== pending.sessionId) continue
          recipient.send(wire)
        }
        approvalCount += 1
      }
      log(`interaction replay: trigger=${trigger} channel=${ws.mobileChannel} filtered=${Boolean(sessionId)} recipients=${recipients.length} questions=${questionCount} approvals=${approvalCount}`)
      return { questionCount, approvalCount }
    }

    const hasInteractionClient = (sessionId) => [...clients].some((client) => (
      client.readyState === 1
      && client.mobileChannel !== 'conversation'
      && (!client.filterSessionId || client.filterSessionId === sessionId)
    ))

    const abortDownstreamInteraction = (pending, kind) => {
      if (pending.downstreamAbort.signal.aborted) return
      // The Host API gateway fans this abort out to every WebUI delivery of
      // the same Remote event. Its existing cancel handling removes each
      // pending BottomSheet; Mobile peers receive the resolved frame below.
      pending.downstreamAbort.abort(new Error(`${kind} completed outside WebUI`))
    }

    const completeQuestion = (pending, action, answer, cancellationCode = 'ASK_CANCELLED', cancellationError, source = 'mobile') => {
      if (pendingQuestions.get(pending.rpcId) !== pending) return false
      pendingQuestions.delete(pending.rpcId)
      pending.cleanup()
      if (source !== 'downstream') abortDownstreamInteraction(pending, 'question')
      if (action === 'answer') pending.resolve(answer)
      else {
        const error = cancellationError ?? new Error('question cancelled by mobile user')
        if (!error.name || error.name === 'Error') error.name = 'UserQuestionError'
        if (!error.code) error.code = cancellationCode
        pending.reject(error)
      }
      broadcastInteractionFrame({
        kind: 'question-resolved',
        rpcId: pending.rpcId,
        sessionId: pending.sessionId,
        outcome: action === 'answer' ? 'answered' : 'cancelled',
      })
      return true
    }

    const normalizeQuestionAnswers = (pending, answers) => {
      if (answers.length !== pending.questions.length) return { error: 'answers must cover every question exactly once' }
      const normalized = []
      for (let index = 0; index < pending.questions.length; index += 1) {
        const question = pending.questions[index]
        const answer = answers[index]
        if (!answer || typeof answer !== 'object' || answer.id !== question.id || !Array.isArray(answer.selected)) {
          return { error: 'answers must preserve question order, ids, and selected arrays' }
        }
        if (answer.selected.some((label) => typeof label !== 'string')) return { error: 'selected values must be strings' }
        if (new Set(answer.selected).size !== answer.selected.length) return { error: 'selected values must not repeat' }
        const offered = new Set((question.options || []).map((option) => option.label))
        if (answer.selected.some((label) => !offered.has(label))) return { error: 'selected values must match offered option labels' }
        if (question.multiSelect !== true && answer.selected.length > 1) return { error: 'single-select questions accept at most one selection' }
        let custom
        if (answer.custom !== undefined) {
          if (typeof answer.custom !== 'string' || !answer.custom.trim()) return { error: 'custom answers must be non-empty strings' }
          custom = answer.custom.trim()
        }
        if (question.multiSelect !== true && custom !== undefined && answer.selected.length > 0) {
          return { error: 'single-select custom answers cannot accompany a selection' }
        }
        normalized.push({ id: answer.id, selected: [...answer.selected], ...(custom === undefined ? {} : { custom }) })
      }
      return { value: { answers: normalized } }
    }

    const completeApproval = (pending, outcome, source = 'mobile') => {
      if (pendingApprovals.get(pending.rpcId) !== pending) return false
      pendingApprovals.delete(pending.rpcId)
      pending.cleanup()
      if (source !== 'downstream') abortDownstreamInteraction(pending, 'approval')
      pending.resolve(outcome)
      broadcastInteractionFrame({
        kind: 'approval-resolved',
        rpcId: pending.rpcId,
        sessionId: pending.sessionId,
        approvalId: pending.approvalId,
        outcome,
      })
      return true
    }

    const startDownstreamQuestion = (pending) => {
      let downstream
      try {
        downstream = pending.next()
      } catch (error) {
        pending.downstream = { kind: 'rejected', error }
        return
      }
      pending.downstream = { kind: 'pending' }
      Promise.resolve(downstream).then((answer) => {
        if (pendingQuestions.get(pending.rpcId) !== pending) return
        if (answer && Array.isArray(answer.answers)) {
          completeQuestion(pending, 'answer', answer, undefined, undefined, 'downstream')
          log(`question resolved by downstream answerer: rpcId=${pending.rpcId} session=${pending.sessionId}`)
        } else {
          // A downstream answerer may report that no WebUI currently owns the
          // request. Keep Mobile active; the value is used only if every Mobile
          // client later disconnects.
          pending.downstream = { kind: 'unavailable', value: answer }
          if (!hasInteractionClient(pending.sessionId)) fallbackQuestion(pending)
        }
      }, (error) => {
        if (pendingQuestions.get(pending.rpcId) !== pending) return
        if (error?.code === 'ASK_CANCELLED' || error?.code === 'ASK_ABORTED') {
          completeQuestion(pending, 'cancel', undefined, error.code, error, 'downstream')
          log(`question cancelled by downstream answerer: rpcId=${pending.rpcId} session=${pending.sessionId}`)
        } else {
          pending.downstream = { kind: 'rejected', error }
          if (!hasInteractionClient(pending.sessionId)) fallbackQuestion(pending)
        }
      })
    }

    const startDownstreamApproval = (pending) => {
      let downstream
      try {
        downstream = pending.next()
      } catch (error) {
        pending.downstream = { kind: 'rejected', error }
        return
      }
      pending.downstream = { kind: 'pending' }
      Promise.resolve(downstream).then((outcome) => {
        if (pendingApprovals.get(pending.rpcId) !== pending) return
        if (outcome === 'allowed-once' || outcome === 'rejected') {
          completeApproval(pending, outcome, 'downstream')
          log(`approval resolved by downstream answerer: rpcId=${pending.rpcId} session=${pending.sessionId} outcome=${outcome}`)
        } else {
          pending.downstream = { kind: 'unavailable', value: outcome }
          if (!hasInteractionClient(pending.sessionId)) fallbackApproval(pending)
        }
      }, (error) => {
        if (pendingApprovals.get(pending.rpcId) !== pending) return
        pending.downstream = { kind: 'rejected', error }
        if (!hasInteractionClient(pending.sessionId)) fallbackApproval(pending)
      })
    }

    const fallbackQuestion = (pending) => {
      if (pendingQuestions.get(pending.rpcId) !== pending) return
      if (pending.downstream?.kind === 'pending') return
      pendingQuestions.delete(pending.rpcId)
      pending.cleanup()
      if (pending.downstream?.kind === 'rejected') pending.reject(pending.downstream.error)
      else pending.resolve(pending.downstream?.value)
    }

    const fallbackApproval = (pending) => {
      if (pendingApprovals.get(pending.rpcId) !== pending) return
      if (pending.downstream?.kind === 'pending') return
      pendingApprovals.delete(pending.rpcId)
      pending.cleanup()
      if (pending.downstream?.kind === 'rejected') pending.reject(pending.downstream.error)
      else pending.resolve(pending.downstream?.value)
    }

    const releaseUnclaimedInteractions = () => {
      for (const pending of [...pendingQuestions.values()]) {
        if (!hasInteractionClient(pending.sessionId)) fallbackQuestion(pending)
      }
      for (const pending of [...pendingApprovals.values()]) {
        if (!hasInteractionClient(pending.sessionId)) fallbackApproval(pending)
      }
    }

    const respondToQuestion = async (msg, cancel = false) => {
      const rpcId = typeof msg.rpcId === 'string' && msg.rpcId.trim() ? msg.rpcId.trim() : null
      const sessionId = typeof msg.sessionId === 'string' && msg.sessionId.trim() ? msg.sessionId.trim() : null
      if (!rpcId || !sessionId) {
        return { kind: 'error', code: 'bad-request', message: `${msg.type} requires rpcId and sessionId`, requestType: msg.type }
      }

      const pending = pendingQuestions.get(rpcId)
      if (!pending) {
        return { kind: 'question-response', rpcId, sessionId, action: cancel ? 'cancel' : 'answer', accepted: false, reason: 'not-pending' }
      }
      if (pending.sessionId !== sessionId) {
        return { kind: 'error', code: 'bad-request', message: 'sessionId does not match the pending question', requestType: msg.type, sessionId }
      }
      if (!cancel && !Array.isArray(msg.answers)) {
        return { kind: 'error', code: 'bad-request', message: 'question-answer requires an answers array', requestType: msg.type, sessionId }
      }
      const normalized = cancel ? null : normalizeQuestionAnswers(pending, msg.answers)
      if (normalized?.error) {
        return { kind: 'error', code: 'bad-response', message: normalized.error, requestType: msg.type, sessionId }
      }
      const answer = normalized?.value
      const accepted = completeQuestion(pending, cancel ? 'cancel' : 'answer', answer)
      log(`question response: rpcId=${rpcId} session=${sessionId} action=${cancel ? 'cancel' : 'answer'} accepted=${accepted}`)
      return {
        kind: 'question-response',
        rpcId,
        sessionId,
        action: cancel ? 'cancel' : 'answer',
        accepted,
        ...(!accepted ? { reason: 'not-pending' } : {}),
      }
    }

    const respondToApproval = async (msg) => {
      const rpcId = typeof msg.rpcId === 'string' && msg.rpcId.trim() ? msg.rpcId.trim() : null
      const sessionId = typeof msg.sessionId === 'string' && msg.sessionId.trim() ? msg.sessionId.trim() : null
      const approvalId = typeof msg.approvalId === 'string' && msg.approvalId.trim() ? msg.approvalId.trim() : null
      const outcome = msg.outcome
      if (!rpcId || !sessionId || !approvalId) {
        return { kind: 'error', code: 'bad-request', message: 'approval-response requires rpcId, sessionId, and approvalId', requestType: msg.type }
      }
      if (outcome !== 'allowed-once' && outcome !== 'rejected') {
        return { kind: 'error', code: 'bad-request', message: 'approval-response outcome must be "allowed-once" or "rejected"', requestType: msg.type, sessionId }
      }

      const pending = pendingApprovals.get(rpcId)
      if (!pending) {
        return { kind: 'approval-response', rpcId, sessionId, approvalId, outcome, accepted: false, reason: 'not-pending' }
      }
      if (pending.sessionId !== sessionId || pending.approvalId !== approvalId) {
        return { kind: 'error', code: 'bad-request', message: 'approval-response does not match the pending approval', requestType: msg.type, sessionId }
      }
      const accepted = completeApproval(pending, outcome)
      log(`approval response: rpcId=${rpcId} approvalId=${approvalId} session=${sessionId} outcome=${outcome} accepted=${accepted}`)
      return {
        kind: 'approval-response',
        rpcId,
        sessionId,
        approvalId,
        outcome,
        accepted,
        ...(!accepted ? { reason: 'not-pending' } : {}),
      }
    }

    // Saved user choice wins; a temporary startup gets a fresh first-connection window.
    setGatewayMode(gatewayMode, 'startup', false)

    log(`applying: version=${PLUGIN_VERSION} interactionProtocol=${INTERACTION_PROTOCOL_REVISION} path=${wsPath}, webServer.port=${webServer.port}, gatewayEnabled=${gatewayEnabled}, requireAuth=${requireAuth}, devices=${registry.count()}`)
    if (shouldRunRelayConnector(relayState)) ensureRelayConnector()

    // ---- device management routes (loopback-gated admin surface) ----
    let restartPending = false
    let pluginUpdatePending = false
    // Linux 持久化后台运行：systemd 用户服务托管整个 DSH Web。
    const backgroundService = createBackgroundService({ profile: () => ctx.get?.('profileContext') })
    const disposeMgmt = webServer.register({
      kind: 'prefix',
      path: '/mgw',
      handler: async (req, res) => {
        try {
          if (adminLoopbackOnly && !isLoopback(req)) {
            sendJson(res, 403, { error: 'forbidden', message: 'management API is loopback-only' })
            return
          }
          if (req.method !== 'GET' && req.method !== 'HEAD' && !isSameOrigin(req)) {
            sendJson(res, 403, { error: 'forbidden', message: 'cross-origin management request rejected' })
            return
          }
          const url = new URL(req.url || '/', 'http://x')
          const p = url.pathname
          if (req.method === 'GET' && p === '/mgw/update-check') {
            sendJson(res, 200, await checkPluginUpdate({ currentVersion: PLUGIN_VERSION }))
          } else if (req.method === 'POST' && p === '/mgw/update') {
            if (pluginUpdatePending) {
              sendJson(res, 409, { error: 'update-pending', message: '插件更新正在进行' })
              return
            }
            pluginUpdatePending = true
            try {
              const result = await installLatestPlugin({
                api,
                currentVersion: PLUGIN_VERSION,
                requestId: crypto.randomUUID(),
                profileName: ctx.get?.('profileContext')?.name,
              })
              sendJson(res, 200, result)
            } finally {
              pluginUpdatePending = false
            }
          } else if (req.method === 'GET' && p === '/mgw/status') {
            const profile = ctx.get?.('profileContext')
            sendJson(res, 200, {
              version: PLUGIN_VERSION,
              requireAuth,
              gatewayEnabled,
              phoneContextEnabled,
              gatewayMode,
              pairingMode: relayState.pairingMode,
              relay: relayState.relay,
              ...gatewayIdentity,
              endpoints: advertisedEndpoints(),
              waitExpiresAt,
              connectedClients: clients.size,
              pendingPairings: registry.pendingPairings(),
              webPort: webServer.port,
              webPid: process.pid,
              gatewayInstanceId,
              wsPath,
              // 鸿蒙 App 优先用内嵌 tailnet 连接：Tailscale 地址排在第一位。
              publicUrl: tailscaleServe?.snapshot().publicUrl || tunnel?.snapshot().publicUrl ||
                configuredPublicUrl() || null,
              platform: process.platform,
              backgroundService: await backgroundService.status(),
              cloudflare: tunnel?.snapshot() || null,
              // 本机 Tailscale 接口地址（100.64/10 或 fd7a:115c:a1e0::/48）。
              // 只用于面板展示与可选配对地址；检测到接口不等于已登录 tailnet。
              tailscale: tailscaleStatus(),
              // EasyTier 只走显式路线（route=easytier）：手机端还没有内嵌 EasyTier 时
              // 自动选路不该把它当成候选，否则每次连接都要先等一次失败。
              easytier: easytierStatus(isLoopback(req)),
              webrtc: rtc.snapshot(),
              pairingRoute,
              p2pUrl: gatewayState.p2pUrl,
              tailscaleUrl: gatewayState.tailscaleUrl,
              easytierUrl: gatewayState.easytierUrl,
              lan: {
                enabled: options.lanEnabled === true,
                listening: lanListening,
                host: options.lanHost,
                port: lanBoundPort,
                urls: lanWebSocketUrls(options, wsPath, lanBoundPort),
                requireAuth: true,
                error: lanListenError,
              },
              pairingTtlMs: options.pairingTtlMs,
              queryTokenAllowed: !!options.allowQueryToken,
              tools: {
                restartWeb: webRestartAvailable(profile),
                stopWeb: webRestartAvailable(profile),
              },
              relayConnector: relayConnector.snapshot(),
            })
          } else if (req.method === 'POST' && p === '/mgw/background-service') {
            // 开启/关闭 systemd 后台托管。仅本机管理面可用。
            if (!isLoopback(req)) {
              sendJson(res, 403, { error: 'forbidden', message: '后台服务设置仅允许本机访问' })
              return
            }
            const body = await readBody(req)
            if (typeof body.enabled !== 'boolean') throw badRequest('boolean enabled is required')
            const backgroundStatus = await backgroundService.status()
            if (!backgroundStatus.available) {
              sendJson(res, 409, { error: 'unavailable', message: backgroundStatus.reason })
              return
            }
            if (restartPending) {
              sendJson(res, 409, { error: 'restart-pending', message: 'DSH Web 正在重启或切换后台服务' })
              return
            }
            restartPending = true
            let result
            try { result = await backgroundService.configure(body.enabled) } catch (error) {
              restartPending = false
              throw error
            }
            if (result.handoff) res.once('finish', () => setTimeout(() => process.kill(process.pid, 'SIGTERM'), 100))
            else restartPending = false
            sendJson(res, result.handoff ? 202 : 200, result)
          } else if (req.method === 'POST' && p === '/mgw/tools/restart-web') {
            if (!isLoopback(req)) {
              sendJson(res, 403, { error: 'forbidden', message: 'Web restart is loopback-only' })
              return
            }
            if (!webRestartAvailable(ctx.get?.('profileContext'))) {
              sendJson(res, 409, { error: 'unavailable', message: '只能在通过 dsh web 启动的 Web profile 中重启' })
              return
            }
            if (restartPending) {
              sendJson(res, 409, { error: 'restart-pending', message: 'DSH Web 正在重启' })
              return
            }
            restartPending = true
            if (backgroundService.managed) {
              // 后台托管时重启交给 systemd，避免退出后不再自动拉起。
              res.once('finish', () => backgroundService.control('restart').catch(error => {
                restartPending = false
                log(`background restart failed: ${error.message}`)
              }))
              sendJson(res, 202, { restarting: true })
              return
            }
            try {
              await prepareWebRestart()
            } catch (error) {
              restartPending = false
              throw error
            }
            res.once('finish', () => setTimeout(() => process.kill(process.pid, 'SIGTERM'), 100))
            sendJson(res, 202, { restarting: true })
          } else if (req.method === 'POST' && p === '/mgw/tools/stop-web') {
            if (!isLoopback(req)) {
              sendJson(res, 403, { error: 'forbidden', message: 'Web shutdown is loopback-only' })
              return
            }
            if (!webRestartAvailable(ctx.get?.('profileContext'))) {
              sendJson(res, 409, { error: 'unavailable', message: '只能停止通过 dsh web 启动的 Web profile' })
              return
            }
            if (restartPending) {
              sendJson(res, 409, { error: 'restart-pending', message: 'DSH Web 正在重启或停止' })
              return
            }
            restartPending = true
            if (backgroundService.managed) {
              res.once('finish', () => backgroundService.control('stop').catch(error => {
                restartPending = false
                log(`background stop failed: ${error.message}`)
              }))
              sendJson(res, 202, { stopping: true })
              return
            }
            res.once('finish', () => setTimeout(() => process.kill(process.pid, 'SIGTERM'), 100))
            sendJson(res, 202, { stopping: true })
          } else if (req.method === 'GET' && p === '/mgw/tailscale') {
            let snapshot = tailscaleServe ? tailscaleServe.snapshot() : { enabled: false }
            if (tailscaleServe) {
              try {
                snapshot = await tailscaleServe.refresh()
              } catch (error) {
                log('tailscale refresh failed: ' + (error && error.message ? error.message : String(error)))
              }
            }
            sendJson(res, 200, snapshot)
          } else if (req.method === 'GET' && p === '/mgw/tailscale/login') {
            const url = tailscaleServe ? await tailscaleServe.loginUrl() : ''
            if (!url) throw badRequest('tailscale login url unavailable')
            res.writeHead(302, { Location: url })
            res.end()
          } else if (req.method === 'POST' && p === '/mgw/tailscale/hostname') {
            if (!tailscaleServe) throw badRequest('tailscale is not available')
            const body = await readBody(req)
            tailscaleServe.setHostname(body && body.hostname ? String(body.hostname) : '')
            await tailscaleServe.stop()
            await tailscaleServe.start({ forceEmbedded: true })
            sendJson(res, 200, tailscaleServe.snapshot())
          } else if (req.method === 'POST' && p === '/mgw/tailscale') {
            if (!tailscaleServe) throw badRequest('tailscale is not available')
            const body = await readBody(req)
            if (body && typeof body.authKey === 'string' && body.authKey.trim() !== '') {
              tailscaleServe.setAuthKey(body.authKey.trim())
            }
            await tailscaleServe.stop()
            if (body && body.action === 'stop') {
              sendJson(res, 200, tailscaleServe.snapshot())
            } else {
              // 面板点「启动隧道/重新连接」时强制走内嵌节点，这样没装系统 Tailscale
              // 也没有 Auth Key 的用户也能拿到登录链接（去授权）。
              sendJson(res, 200, await tailscaleServe.start({ forceEmbedded: true }))
            }
          } else if (req.method === 'GET' && p === '/mgw/easytier') {
            if (easytierNode) {
              try {
                await easytierNode.refresh()
              } catch (error) {
                log('easytier refresh failed: ' + (error && error.message ? error.message : String(error)))
              }
            }
            const payload = easytierStatus()
            // 密钥只回给本机（面板就在本机打开）：跨机器打开面板时看不到，只能扫码下发。
            if (easytierNode && isLoopback(req)) {
              payload.secret = easytierNode.networkSecret || ''
            }
            sendJson(res, 200, payload)
          } else if (req.method === 'POST' && p === '/mgw/easytier') {
            if (!easytierNode) throw badRequest('easytier is not available')
            const body = await readBody(req)
            const config = easytierNode.describe()
            if (!config.mode || config.mode === 'off') {
              throw badRequest('EasyTier is disabled (easytierMode=off)')
            }
            // 面板可以直接改网络设置（网络名/密钥/虚拟 IP/对端/监听端口），
            // 写进 ~/.dsh/easytier 的覆盖文件并在运行中按新配置重启，不需要改插件 Schema。
            const patch = {}
            for (const key of ['hostname', 'networkName', 'networkSecret', 'ipv4', 'peers']) {
              if (body && typeof body[key] === 'string') {
                // 空密钥不允许覆盖已有密钥：否则手机端落库的密钥当场失效，
                // 只能重新扫码才能恢复（这就是「每次都要重新扫码」的根因之一）。
                if (key === 'networkSecret' && body[key].trim() === '') continue
                patch[key] = body[key]
              }
            }
            if (body && body.listenPort !== undefined) {
              const port = Number(body.listenPort)
              if (!Number.isInteger(port) || port < 1 || port > 65535) throw badRequest('listenPort must be 1..65535')
              patch.listenPort = port
            }
            if (Object.keys(patch).length > 0) {
              if (patch.ipv4 !== undefined && String(patch.ipv4).trim() !== '') {
                try {
                  normalizeEasytierIpv4(patch.ipv4)
                } catch (error) {
                  throw badRequest('easytierIpv4 must look like 10.126.126.1')
                }
              }
              try {
                await easytierNode.configure(patch)
              } catch (error) {
                throw badRequest('failed to apply EasyTier settings: ' + (error && error.message ? error.message : String(error)))
              }
            }
            const updated = easytierNode.describe()
            if (body && body.action !== 'stop') {
              if (!updated.networkName) {
                throw badRequest('还没配置 EasyTier 网络名：在面板「EasyTier 私有网络」卡片里填写网络名称后再启动')
              }
              if (!updated.ipv4) {
                // DHCP 在单节点网络里分配不到地址，静默启动只会得到一个没有可用地址的节点。
                throw badRequest('还没配置虚拟 IPv4（例如 10.126.126.1）：面板卡片里填写后再启动')
              }
            }
            const action = body && typeof body.action === 'string' ? body.action : (Object.keys(patch).length > 0 ? 'restart' : 'start')
            if (action === 'stop') {
              await easytierNode.stop()
            } else {
              // 「连接/重新连接」总是重启：模式、IPv4 之类的设置只在启动时读取。
              if (easytierNode.snapshot().state !== 'stopped') await easytierNode.stop()
              await easytierNode.start({ force: true })
            }
            sendJson(res, 200, easytierStatus())
          } else if (req.method === 'GET' && p === '/mgw/public-setup') {
            sendJson(res, 200, await systemHelperStatus())
          } else if (req.method === 'POST' && p === '/mgw/public-setup') {
            const body = await readBody(req)
            if (typeof body.publicIp !== 'string' || !body.publicIp.trim()) throw badRequest('publicIp is required')
            const result = await callSystemHelper({
              action: 'configure',
              publicIp: body.publicIp.trim(),
              backendPort: webServer.port,
            }, 15 * 60 * 1000)
            log(`public endpoint configured: ${result.publicUrl} -> 127.0.0.1:${result.backendPort}`)
            sendJson(res, 200, result)
          } else if (req.method === 'POST' && p === '/mgw/phone-context') {
            const body = await readBody(req)
            if (!body || typeof body !== 'object' || Array.isArray(body) || typeof body.enabled !== 'boolean' ||
                Object.keys(body).some(key => key !== 'enabled')) throw badRequest('boolean enabled is required')
            gatewayState.setPhoneContextEnabled(body.enabled)
            phoneContextEnabled = body.enabled
            deviceTools.contextChanged()
            sendJson(res, 200, { phoneContextEnabled })
          } else if (req.method === 'POST' && p === '/mgw/gateway') {
            const body = await readBody(req)
            if (body.mode !== undefined && body.enabled !== undefined) throw badRequest('provide mode or enabled, not both')
            if (body.mode === undefined && typeof body.enabled !== 'boolean') throw badRequest('mode or boolean enabled is required')
            setGatewayMode(body.mode !== undefined ? body.mode : (body.enabled ? 'temporary' : 'disabled'), 'changed from management UI')
            sendJson(res, 200, { gatewayEnabled, gatewayMode, waitExpiresAt, connectedClients: clients.size })
          } else if (req.method === 'GET' && p === '/mgw/webrtc') {
            sendJson(res, 200, {
              capability: TRANSPORT_CAPABILITY,
              settings: transportSettings,
              activeGroups: rtc.snapshot().activeGroups,
            })
          } else if (req.method === 'POST' && p === '/mgw/webrtc') {
            // 独立开关：只改 WebRTC，不动连接方式与各隧道地址。
            // enabled=true 立即对现有和后续连接生效（rtc.configure 会广播新配置）。
            const body = await readBody(req)
            if (!body || typeof body !== 'object' || Array.isArray(body)) throw badRequest('a JSON object is required')
            if (body.enabled === undefined && body.mode === undefined)
              throw badRequest('boolean enabled or mode is required')
            if (body.enabled !== undefined && typeof body.enabled !== 'boolean')
              throw badRequest('enabled must be a boolean')
            if (body.mode !== undefined && !['prefer-webrtc', 'ws-only'].includes(body.mode))
              throw badRequest('mode must be prefer-webrtc or ws-only')
            const allowed = ['enabled', 'mode', 'stunServers', 'turnServers']
            if (Object.keys(body).some(key => !allowed.includes(key))) throw badRequest('unsupported webrtc setting')
            let nextSettings
            try {
              nextSettings = normalizeTransportConfig({ ...transportSettings,
                enabled: body.enabled === undefined ? transportSettings.enabled : body.enabled,
                mode: body.mode === undefined ? transportSettings.mode : body.mode,
                stunServers: managedStunServers(body.stunServers === undefined ? transportSettings.stunServers : body.stunServers),
                turnServers: body.turnServers === undefined ? transportSettings.turnServers : body.turnServers,
              })
            } catch (error) { throw badRequest(error.message) }
            gatewayState.setWebrtc(nextSettings)
            transportSettings = nextSettings
            rtc.configure(transportSettings)
            log(`webrtc ${transportSettings.enabled ? 'enabled' : 'disabled'} (mode=${transportSettings.mode}); applied to existing connections`)
            sendJson(res, 200, { settings: transportSettings })
          } else if (req.method === 'GET' && p === '/mgw/ui') {
            sendJson(res, 200, uiState.all())
          } else if (req.method === 'POST' && p === '/mgw/ui') {
            // UI 偏好独立提交：三个侧边栏入口开关 + 配对模块总/子开关，
            // 每个都是布尔，至少传一个；非法值或未知字段名返回 400。
            const body = await readBody(req)
            const provided = UI_PREFERENCES.filter(name => typeof body[name] === 'boolean')
            if (!provided.length) throw badRequest(`one of ${UI_PREFERENCES.join(', ')} must be a boolean`)
            for (const name of provided) {
              uiState.set(name, body[name])
              log(`ui ${name} ${body[name] ? 'enabled' : 'disabled'} from management UI`)
            }
            sendJson(res, 200, uiState.all())
          } else if (req.method === 'POST' && p === '/mgw/network-test') {
            const abort = new AbortController()
            const cancel = () => abort.abort()
            res.once('close', cancel)
            try {
              const result = await networkDiagnostics.measure({ signal: abort.signal })
              if (!abort.signal.aborted) sendJson(res, 200, result)
            } finally { res.off('close', cancel) }
          } else if (req.method === 'POST' && p === '/mgw/connection') {
            const body = await readBody(req)
            if (!body || typeof body !== 'object' || Array.isArray(body) || !PAIRING_ROUTES.includes(body.route))
              throw badRequest('a supported connection route is required')
            if (Object.keys(body).some(key => !['route', 'stunServers', 'turnServers', 'p2pUrl', 'tailscaleUrl', 'easytierUrl'].includes(key)))
              throw badRequest('unsupported connection setting')
            // 连接方式只管「手机从哪个地址进来」，与 P2P 传输开关完全解耦。
            // 以前这里会按 route 强行改 enabled/mode：选 p2p/auto 时打开、
            // 选其它时强制 enabled=false + ws-only，导致用户切换过一次线路后
            // P2P 就被悄悄关掉，面板还把它显示成「组件未就绪」。
            // 现在 WebRTC 只由 POST /mgw/webrtc 修改并独立持久化。
            let nextSettings
            try {
              nextSettings = normalizeTransportConfig({ ...transportSettings,
                stunServers: managedStunServers(body.stunServers === undefined ? transportSettings.stunServers : body.stunServers),
                turnServers: body.turnServers === undefined ? transportSettings.turnServers : body.turnServers,
              })
            } catch (error) { throw badRequest(error.message) }
            if (body.p2pUrl !== undefined && typeof body.p2pUrl !== 'string') throw badRequest('P2P address must be a string')
            const nextUrl = body.p2pUrl === undefined ? gatewayState.p2pUrl :
              body.p2pUrl.trim() ? normalizePublicUrl(body.p2pUrl.trim(), req, wsPath) : ''
            if (body.tailscaleUrl !== undefined && typeof body.tailscaleUrl !== 'string') throw badRequest('Tailscale address must be a string')
            const nextTailscaleUrl = body.tailscaleUrl === undefined ? gatewayState.tailscaleUrl :
              body.tailscaleUrl.trim() ? normalizePublicUrl(body.tailscaleUrl.trim(), req, wsPath) : ''
            if (nextTailscaleUrl) {
              const parsed = new URL(nextTailscaleUrl)
              const tsHost = parsed.hostname.replace(/^\[|\]$/g, '')
              const embeddedServe = parsed.protocol === 'wss:' && /\.ts\.net$/i.test(tsHost)
              if (!embeddedServe && (parsed.protocol !== 'ws:' || !isTailscaleIp(tsHost)))
                throw badRequest('Tailscale address must use ws:// with a Tailscale IPv4/IPv6 address, or the embedded wss://<node>.ts.net address')
            }
            if (body.easytierUrl !== undefined && typeof body.easytierUrl !== 'string') throw badRequest('EasyTier address must be a string')
            const nextEasytierUrl = body.easytierUrl === undefined ? gatewayState.easytierUrl :
              body.easytierUrl.trim() ? normalizePublicUrl(body.easytierUrl.trim(), req, wsPath) : ''
            if (nextEasytierUrl && !isEasyTierEndpoint(nextEasytierUrl, easytierStatus()))
              throw badRequest('EasyTier address must use ws:// with a private address inside the EasyTier network')
            gatewayState.setConnection(body.route, nextSettings, nextUrl, nextTailscaleUrl, nextEasytierUrl)
            transportSettings = nextSettings
            pairingRoute = body.route
            rtc.configure(transportSettings)
            log(`connection preference saved: route=${pairingRoute}; existing connections retained`)
            sendJson(res, 200, {
              pairingRoute,
              p2pUrl: gatewayState.p2pUrl,
              tailscaleUrl: gatewayState.tailscaleUrl,
              easytierUrl: gatewayState.easytierUrl,
              webrtc: rtc.snapshot(),
            })
          } else if (req.method === 'POST' && p === '/mgw/cloudflare') {
            const body = await readBody(req)
            await tunnel.configure(body)
            if (body.enabled && gatewayMode !== 'persistent') setGatewayMode('persistent', 'Cloudflare Tunnel enabled from management UI')
            await tunnel.reconcile()
            sendJson(res, 200, { ...tunnel.snapshot(), gatewayEnabled, gatewayMode })
          } else if (req.method === 'POST' && p === '/mgw/cloudflare/check') {
            await tunnel.checkEndpoint()
            sendJson(res, 200, { ...tunnel.snapshot(), gatewayEnabled, gatewayMode })
          } else if (req.method === 'POST' && p === '/mgw/cloudflare/restart') {
            await tunnel.restart()
            sendJson(res, 200, { ...tunnel.snapshot(), gatewayEnabled, gatewayMode })
          } else if (req.method === 'POST' && p === '/mgw/auth') {
            const body = await readBody(req)
            if (typeof body.enabled !== 'boolean') throw badRequest('enabled must be a boolean')
            requireAuth = body.enabled
            let disconnected = 0
            if (requireAuth) {
              for (const client of clients) {
                if (!client.deviceId) {
                  disconnected += 1
                  client.close(4003, 'authentication enabled')
                }
              }
            }
            log(`device authentication ${requireAuth ? 'enabled' : 'disabled'} from management UI`)
            sendJson(res, 200, { requireAuth, disconnected })
          } else if (req.method === 'GET' && p === '/mgw/devices') {
            // 带 platform/connectorStatus/modules：面板据此显示平台名与连接器状态。
            sendJson(res, 200, { devices: deviceTools.list(), pendingPairings: registry.pendingPairings() })
          } else if (req.method === 'GET' && p === '/mgw/relay') {
            sendJson(res, 200, { pairingMode: relayState.pairingMode, relay: relayState.relay })
          } else if (req.method === 'POST' && p === '/mgw/relay') {
            // The fnOS connector registers its outbound-relay identity here so
            // the operator never copies a node id or public key by hand.
            const body = await readBody(req)
            try {
              relayState.setRelay({
                relay: String(body.relay || ''),
                nodeId: String(body.nodeId || ''),
                agentPubKey: String(body.agentPubKey || ''),
                gatewayName: String(body.gatewayName || gatewayIdentity.gatewayName).slice(0, 80),
              })
            } catch (error) {
              throw badRequest(`invalid relay registration: ${error.message}`)
            }
            log(`relay registered: nodeId=${relayState.relay.nodeId} via ${relayState.relay.relay}`)
            sendJson(res, 200, { pairingMode: relayState.pairingMode, relay: relayState.relay })
          } else if (req.method === 'POST' && p === '/mgw/mode') {
            const body = await readBody(req)
            if (!PAIRING_MODES.includes(body.mode)) throw badRequest(`mode must be one of ${PAIRING_MODES.join(', ')}`)
            relayState.setPairingMode(body.mode)
            log(`pairing mode changed to ${body.mode} from management UI`)
            if (shouldRunRelayConnector(relayState)) ensureRelayConnector()
            else { clearRelayEnsure(); relayConnector.stop() }
            sendJson(res, 200, { pairingMode: relayState.pairingMode, relay: relayState.relay })
          } else if (req.method === 'POST' && p.startsWith('/mgw/devices/') && p.endsWith('/permissions')) {
            const id = decodeURIComponent(p.slice('/mgw/devices/'.length, -'/permissions'.length))
            const body = await readBody(req)
            if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(key => key !== 'permissions')) throw badRequest('permissions object required')
            let permissions
            try { permissions = registry.setPermissions(id, body.permissions) } catch (error) { if (error instanceof TypeError) throw badRequest('invalid device permissions'); throw error }
            if (permissions) deviceTools.changed(id)
            sendJson(res, permissions ? 200 : 404, permissions ? { permissions } : { error: 'device-not-found' })
          } else if (req.method === 'POST' && p === '/mgw/pair') {
            if (!gatewayEnabled) {
              const error = new Error('enable the mobile gateway before creating a pairing code')
              error.status = 409
              throw error
            }
            const body = await readBody(req)
            const clientRoute = ['auto', 'mini', 'lan', 'cloudflare', 'custom', 'tailscale', 'easytier'].includes(body.route) ? body.route : null
            const cloudflareStatus = tunnel?.snapshot() || null
            const configuredUrl = configuredPublicUrl()
            const autoUrl = cloudflareStatus?.enabled && cloudflareStatus.publicReady === true
              ? cloudflareStatus.publicUrl
              : cloudflareStatus?.enabled && cloudflareStatus.publicUrl === configuredUrl && cloudflareStatus.publicReady !== true
                ? '' : configuredUrl
            // Tailscale 专用路线：只接受 ws:// + Tailscale IP。未显式给出地址时使用
            // 本机探测到的第一个地址；探测不到时明确报错，而不是退化成其他路线。
            const serveTailscaleUrl = tailscaleServe?.snapshot().publicUrl || ''
            const tailscaleUrls = [
              ...(serveTailscaleUrl ? [serveTailscaleUrl] : []),
              ...(tailscaleServe ? (tailscaleServe.snapshot().urls || []) : []),
              ...(lanListening
                ? tailscaleInterfaceStatus({ listening: true, host: options.lanHost, port: lanBoundPort, wsPath }).urls
                : []),
            ]
            const requestedTailscaleUrl = clientRoute === 'tailscale'
              ? (() => {
                  if (!lanListening && !serveTailscaleUrl) {
                    const error = new Error('enable the LAN listener before generating a Tailscale pairing code')
                    error.status = 409
                    throw error
                  }
                  // 面板允许直接填主机 Tailscale IP；这里补成 ws://<ip>:<lanPort><wsPath>。
                  const rawCandidate = typeof body.publicUrl === 'string' ? body.publicUrl.trim() : ''
                  const bareTailscale = /^(?:\d{1,3}\.){3}\d{1,3}$/.test(rawCandidate)
                    || (/^[0-9a-f:]+$/i.test(rawCandidate) && rawCandidate.includes(':'))
                  const candidate = rawCandidate
                    ? normalizePublicUrl(bareTailscale
                        ? `ws://${rawCandidate.includes(':') ? `[${rawCandidate}]` : rawCandidate}:${lanBoundPort}${wsPath}`
                        : rawCandidate, req, wsPath)
                    : tailscaleUrls[0] || ''
                  if (!candidate) {
                    const error = new Error('no Tailscale address detected; connect this host to a tailnet and keep the LAN listener enabled')
                    error.status = 409
                    throw error
                  }
                  const parsed = new URL(candidate)
                  const candidateHost = parsed.hostname.replace(/^\[|\]$/g, '')
                  const isServeUrl = candidate === serveTailscaleUrl ||
                    (parsed.protocol === 'wss:' && /\.ts\.net$/i.test(candidateHost))
                  if (!isServeUrl && (parsed.protocol !== 'ws:' || !isTailscaleIp(candidateHost))) {
                    const error = new Error('Tailscale pairing requires a ws:// Tailscale IP address, or the embedded wss://<node>.ts.net address')
                    error.status = 409
                    throw error
                  }
                  return parsed.toString()
                })()
              : ''
            // EasyTier 专用路线：只接受 ws:// + 私有地址（EasyTier 虚拟网段）。
            // 面板留空时用当前内核节点上报的地址；节点没跑就明确报错，不退化到别的线路。
            const easytierSnapshot = easytierStatus()
            const easytierUrls = easytierSnapshot.urls || []
            const requestedEasytierUrl = clientRoute === 'easytier'
              ? (() => {
                  if (!lanListening) {
                    const error = new Error('enable the LAN listener before generating an EasyTier pairing code')
                    error.status = 409
                    throw error
                  }
                  if (!easytierSnapshot.loopbackReady) {
                    const error = new Error('EasyTier forwards inbound traffic to 127.0.0.1; set lanHost to 0.0.0.0 before pairing')
                    error.status = 409
                    throw error
                  }
                  const rawCandidate = typeof body.publicUrl === 'string' ? body.publicUrl.trim() : ''
                  const candidate = rawCandidate ? normalizePublicUrl(rawCandidate, req, wsPath) : (easytierUrls[0] || '')
                  if (!candidate) {
                    const error = new Error('no EasyTier address available; start the EasyTier node and set easytierIpv4')
                    error.status = 409
                    throw error
                  }
                  const parsed = new URL(candidate)
                  if (!isEasyTierEndpoint(parsed.toString(), easytierSnapshot)) {
                    const error = new Error('EasyTier pairing requires a ws:// address inside the EasyTier network')
                    error.status = 409
                    throw error
                  }
                  return parsed.toString()
                })()
              : ''
            // route=mini 是小程序专用路线：不带公网入口，载荷只含局域网兜底 +
            // 中继路由表（客户端中继优先、局域网兜底），也不生成 miniProgramRoute。
            const publicUrl = clientRoute === 'tailscale'
              ? requestedTailscaleUrl
              : clientRoute === 'easytier'
                ? requestedEasytierUrl
                : clientRoute === 'auto'
                ? (autoUrl ? normalizePublicUrl(autoUrl, req, wsPath) : '')
                : clientRoute === 'mini'
                  ? ''
                  : normalizePublicUrl(body.publicUrl || configuredUrl || tunnel?.snapshot().publicUrl || '', req, wsPath)
            if (clientRoute) {
              const discoveredLan = lanListening
                ? lanWebSocketUrls(options, wsPath, lanBoundPort).find(isRoutablePrivateEndpoint)
                : ''
              const configuredLan = configuredEndpoints.find(isRoutablePrivateEndpoint) || ''
              const appUrl = clientRoute === 'tailscale'
                ? requestedTailscaleUrl
                : clientRoute === 'easytier'
                  ? requestedEasytierUrl
                  : normalizePublicUrl(
                    body.lanUrl || body.appUrl || discoveredLan || configuredLan || (isRoutablePrivateEndpoint(publicUrl) ? publicUrl : ''),
                    req,
                    wsPath,
                  )
              const tailscaleServeAppUrl = clientRoute === 'tailscale' && (() => {
                try {
                  const parsed = new URL(appUrl)
                  return parsed.protocol === 'wss:' && /\.ts\.net$/i.test(parsed.hostname)
                } catch { return false }
              })()
              if (!tailscaleServeAppUrl && !isRoutablePrivateEndpoint(appUrl)) {
                const error = new Error('enable or configure a reachable LAN WebSocket address before generating a multi-client QR code')
                error.status = 409
                throw error
              }
              const isUnreadyTunnelUrl = cloudflareStatus?.enabled &&
                cloudflareStatus.publicUrl === publicUrl && cloudflareStatus.publicReady !== true
              const hasPublicRoute = isPublicSecureEndpoint(publicUrl) && !isUnreadyTunnelUrl
              if (clientRoute === 'cloudflare' && (!hasPublicRoute ||
                  cloudflareStatus?.publicReady !== true || cloudflareStatus.publicUrl !== publicUrl)) {
                const error = new Error('Cloudflare does not have a reachable public WSS address yet')
                error.status = 409
                throw error
              }
              const lanEndpoints = clientRoute === 'easytier'
                ? [...new Set([
                    appUrl,
                    ...easytierUrls.map((url) => normalizePublicUrl(url, req, wsPath)),
                    // 同一局域网时仍然可以直接走 LAN 秒连，不必等 EasyTier 打通。
                    ...(lanListening ? lanWebSocketUrls(options, wsPath, lanBoundPort) : []),
                  ])]
                    .filter((url) => {
                      try {
                        const parsed = new URL(url)
                        const host = parsed.hostname.replace(/^\[|\]$/g, '')
                        return parsed.protocol === 'ws:' && isPrivateNetworkHostname(host)
                      } catch { return false }
                    })
                    .slice(0, 16)
                : clientRoute === 'tailscale'
                ? [...new Set([
                    appUrl,
                    ...tailscaleUrls.map((url) => normalizePublicUrl(url, req, wsPath)),
                    // 附带局域网候选：同网段启动时可直接秒连，不必等内嵌隧道就绪
                    ...(lanListening ? lanWebSocketUrls(options, wsPath, lanBoundPort) : []),
                  ])]
                    .filter((url) => {
                      try {
                        const parsed = new URL(url)
                        const host = parsed.hostname.replace(/^\[|\]$/g, '')
                        return (parsed.protocol === 'ws:' && isTailscaleIp(host)) ||
                          (parsed.protocol === 'wss:' && /\.ts\.net$/i.test(host)) ||
                          isRoutablePrivateEndpoint(url)
                      } catch { return false }
                    })
                    .slice(0, 16)
                : advertisedEndpoints(appUrl).filter((url) => isRoutablePrivateEndpoint(url) && !isTailscaleEndpoint(url))
              // App/小程序候选顺序：鸿蒙 App 优先走内嵌 Tailscale（100.x / ts.net），
              // 其次局域网，最后公网 wss 入口。显式选择 cloudflare/custom（旧 iOS 场景）
              // 时把运营者选择的地址放在第一位。
              const publicEndpoints = [...new Set([
                // lan / tailscale / easytier 都是运营者明确选择的单一线路：不夹带公网入口。
                ...(clientRoute !== 'lan' && clientRoute !== 'tailscale' && clientRoute !== 'easytier' && hasPublicRoute ? [publicUrl] : []),
                // 运营者配置的固定入口（例如手动 tailscaled 的 ts.net serve 地址）。
                ...configuredEndpoints,
              ])]
              const explicitPublicFirst = clientRoute === 'cloudflare' || clientRoute === 'custom'
              // route=auto 把内嵌 EasyTier 当作「在家」这一档，和局域网同组、排在 Tailscale 与公网之前。
              // 实际切换由手机端按网络类型完成（它已经实现了这套语义）：
              //   Wi-Fi/家里 → 局域网与 EasyTier 优先（本地链路最短，不用绕公网）；
              //   蜂窝/外面   → 局域网地址被丢弃，走 Tailscale，没有 Tailscale 时再用 Cloudflare/公网。
              // 网关这边的责任只是把三档都放进候选并给出正确次序，不替手机做决定。
              // EasyTier 只有节点在跑、且回环就绪（EasyTier 把入站转发到 127.0.0.1:<同端口>）时才带上，
              // 否则只是给手机一个连不上的地址。
              const autoEasyTierEndpoints = clientRoute === 'auto' &&
                easytierSnapshot.state === 'running' && easytierSnapshot.loopbackReady
                ? easytierUrls.map((url) => normalizePublicUrl(url, req, wsPath))
                : []
              const appEndpoints = [...new Set(clientRoute === 'easytier'
                ? [...lanEndpoints]
                : clientRoute === 'tailscale'
                ? [...lanEndpoints, ...publicEndpoints]
                : explicitPublicFirst
                  ? [...publicEndpoints.slice(0, 1), ...lanEndpoints, ...publicEndpoints.slice(1)]
                  // 次序：局域网 → EasyTier（同属「在家」档）→ Tailscale → 公网/Cloudflare
                  : [...lanEndpoints, ...autoEasyTierEndpoints,
                     ...(serveTailscaleUrl ? [normalizePublicUrl(serveTailscaleUrl, req, wsPath)] : []),
                     ...publicEndpoints])].slice(0, 16)
              // 全网络自动选路路由表：客户端按自身能力从 lan/public/relay 中挑选，
              // 一个二维码同时覆盖外网与局域网（契约见 dsh-weapp/docs/auto-route-selection.md）。
              // route=lan / route=tailscale 是运营者明确选择的单一线路：不泄露公网、
              // 中继或其他局域网地址。
              const routeTable = clientRoute === 'lan' ? null
                // tailscale / easytier 都是单一私有网络线路：只给该线路地址，不带公网与中继。
                : clientRoute === 'tailscale' || clientRoute === 'easytier' ? { lan: lanEndpoints }
                  : {
                    lan: lanEndpoints,
                    public: hasPublicRoute ? [publicUrl] : [],
                    ...(relayState.relay ? { relay: {
                      relay: relayState.relay.relay,
                      nodeId: relayState.relay.nodeId,
                      agentPubKey: relayState.relay.agentPubKey,
                      gatewayName: relayState.relay.gatewayName,
                      authMode: 'gateway'
                    } } : {})
                  }
              const primaryUrl = appEndpoints[0] || appUrl
              let miniProgramRoute = null
              if (clientRoute !== 'lan' && hasPublicRoute) {
                miniProgramRoute = { mode: 'direct', publicUrl, endpoints: appEndpoints }
              } else if (clientRoute === 'auto' && relayState.relay) {
                miniProgramRoute = {
                  mode: 'relay',
                  relay: relayState.relay.relay,
                  nodeId: relayState.relay.nodeId,
                  agentPubKey: relayState.relay.agentPubKey,
                  gatewayName: relayState.relay.gatewayName,
                }
              }
              // EasyTier 线路还没有密钥时补一个：二维码要带得走，否则手机只能手抄一个不存在的密钥。
              if (clientRoute === 'easytier' && easytierNode && !easytierNode.snapshot().secretSet) {
                try {
                  await easytierNode.configure({ networkSecret: randomEasytierSecret() })
                  log('easytier: generated network secret for pairing')
                } catch (secretError) {
                  log('easytier: generating network secret failed ' + (secretError && secretError.message ? secretError.message : String(secretError)))
                }
              }
              const pairing = registry.createPairing(undefined, clientRoute === 'mini' ? 'mini' : undefined)
              const payload = {
                version: 2,
                publicUrl: primaryUrl,
                pairingCode: pairing.code,
                expiresAt: pairing.expiresAt,
                ...gatewayIdentity,
                endpoints: appEndpoints,
                ...(routeTable ? { routes: routeTable } : {}),
                ...(miniProgramRoute ? { miniProgramRoute } : {}),
                ...(clientRoute === 'mini' ? { clientKind: 'mini' } : {}),
                // 手机端「自动填写」：把网络名/密钥/网关虚拟 IP 一起带过去，扫码后
                // 只需要点一下启用，不用手抄密钥。密钥等同于入场凭证，载荷本身已是一次性配对码。
                // route=auto 也带一份（仅节点在跑且回环就绪时）：手机扫码即可把网络名/密钥
                // 落库并拉起内嵌引擎，否则用户只能先手动选 EasyTier 线路才拿到这些参数。
                ...((clientRoute === 'easytier' || (clientRoute === 'auto' &&
                  easytierSnapshot.state === 'running' && easytierSnapshot.loopbackReady)) &&
                  easytierSnapshot.networkName
                  ? {
                      easytier: {
                        network: easytierSnapshot.networkName,
                        secret: easytierNode ? easytierNode.networkSecret || '' : '',
                        gatewayIpv4: easytierSnapshot.ipv4 || '',
                        listenPort: easytierSnapshot.port || 0,
                        // 同局域网时手机可以直接 tcp 打到网关的 EasyTier 监听端口，不用依赖公共节点。
                        // 直连（局域网地址，在家最快）+ 公共中继兜底（蜂窝/外部 Wi-Fi 时两端靠它见面），
                        // 手机拿到整串后自动应用，切网络无需手动改配置。
                        peers: (() => {
                          const parts = new Set()
                          try {
                            const port = Number(easytierSnapshot.listenPort) || 0
                            for (const lanUrl of lanWebSocketUrls(options, wsPath, lanBoundPort)) {
                              try {
                                const host = new URL(lanUrl).hostname
                                if (host && port > 0 && host !== '127.0.0.1' && host !== '[::1]' && host !== '::1') {
                                  parts.add('tcp://' + host + ':' + port)
                                }
                              } catch (urlErr) { continue }
                            }
                          } catch (lanErr) { /* LAN 未监听时只剩中继兜底 */ }
                          for (const relay of EASYTIER_PUBLIC_RELAYS.split(',')) parts.add(relay)
                          return [...parts].join(',')
                        })(),
                      },
                    }
                  : {}),
              }
              const qrPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')
              const svg = await QRCode.toString(qrPayload, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' })
              log(`pairing created: ${pairing.name} (${pairing.id}), route=${clientRoute}, expires=${new Date(pairing.expiresAt).toISOString()}`)
              sendJson(res, 201, {
                pairing: { id: pairing.id, name: pairing.name, expiresAt: pairing.expiresAt },
                payload,
                qrPayload,
                svg,
              })
              return
            }
            const advertised = advertisedEndpoints(publicUrl, normalizeEndpoints(body.endpoints ?? []))
            // 显式传入的 publicUrl 永远排第一（即使它是 Tailscale 地址：运营者选了就说明手机已入 tailnet）；
            // 其余自动探测到的 Tailscale 候选被剔除，避免没入 tailnet 的手机卡 15s 超时。
            const explicitPrimary = typeof body.publicUrl === "string" && body.publicUrl.trim() ? publicUrl : ""
            const keepCandidate = () => true
            const legacyLan = advertised.filter((url) => isRoutablePrivateEndpoint(url) && keepCandidate(url))
            const legacyPublic = advertised.filter((url) => !legacyLan.includes(url) && keepCandidate(url))
            const legacyTailscale = advertised.filter((url) => isTailscaleEndpoint(url) && !legacyLan.includes(url) && keepCandidate(url))
            const endpoints = [...new Set([...(explicitPrimary ? [explicitPrimary] : []), ...legacyTailscale, ...legacyLan, ...legacyPublic])]
            // 全网络自动选路路由表（v2 直连载荷）：即使配对模式是 direct，也把已注册的
            // 中继作为保底线路带给客户端——手机在外网、且公网域名未列入微信 socket
            // 合法域名时，小程序还能经中继连上（契约见 docs/auto-route-selection.md）。
            const directRoutes = {
              lan: endpoints.filter(endpoint => !isPublicSecureEndpoint(endpoint)),
              public: endpoints.filter(isPublicSecureEndpoint),
              ...(relayState.relay ? { relay: {
                relay: relayState.relay.relay,
                nodeId: relayState.relay.nodeId,
                agentPubKey: relayState.relay.agentPubKey,
                gatewayName: relayState.relay.gatewayName,
                authMode: 'gateway'
              } } : {})
            }
            const pairing = registry.createPairing()
            // In relay mode the phone must never be handed a direct gateway
            // address: the QR points at the relay and the connector dials the
            // gateway itself. Deriving gatewayUrl from the request would let the
            // editable "WebSocket 地址" field — which the fnOS runbook tells
            // operators to fill with a LAN address — leak into the payload and
            // send the mini-program straight at an endpoint it cannot
            // authenticate against.
            const advertisedGatewayUrl = normalizePublicUrl(configuredPublicUrl(), req, wsPath)
            // Two payload shapes behind one QR route: `direct` is the historical
            // one advertising this gateway's own endpoints; `relay` points the
            // mini-program at the outbound relay the fnOS connector holds open.
            const relay = relayState.relay
            const payload = relayState.pairingMode === 'relay' && relay
              ? {
                version: 3,
                mode: 'relay',
                relay: relay.relay,
                nodeId: relay.nodeId,
                agentPubKey: relay.agentPubKey,
                pairingCode: pairing.code,
                expiresAt: pairing.expiresAt,
                ...gatewayIdentity,
                gatewayUrl: advertisedGatewayUrl,
              }
              : {
                version: 2,
                publicUrl: endpoints[0] || publicUrl,
                pairingCode: pairing.code,
                expiresAt: pairing.expiresAt,
                ...gatewayIdentity,
                endpoints,
                routes: directRoutes,
              }
            // QR/manual pairing has one canonical wire representation: the
            // UTF-8 JSON payload encoded as unpadded Base64URL. Base64URL is
            // copy-safe and QR-safe (`+`, `/`, and `=` never appear), but is
            // encoding rather than encryption; secrecy still comes from the
            // short TTL and single-use pairing code.
            const qrPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')
            const svg = await QRCode.toString(qrPayload, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' })
            log(`pairing created: ${pairing.name} (${pairing.id}), expires=${new Date(pairing.expiresAt).toISOString()}`)
            sendJson(res, 201, {
              pairing: { id: pairing.id, name: pairing.name, expiresAt: pairing.expiresAt },
              payload,
              qrPayload,
              svg,
            })
          } else if (req.method === 'GET' && p === '/mgw/devices/permissions') {
            sendJson(res, 200, { devices: deviceTools.list() })
          } else if (req.method === 'POST' && p.startsWith('/mgw/devices/') && p.endsWith('/permissions')) {
            const id = decodeURIComponent(p.slice('/mgw/devices/'.length, -'/permissions'.length))
            const body = await readBody(req)
            if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(key => key !== 'permissions')) throw badRequest('permissions object required')
            let permissions
            try { permissions = registry.setPermissions(id, body.permissions) } catch (error) { if (error instanceof TypeError) throw badRequest('invalid device permissions'); throw error }
            if (permissions) deviceTools.changed(id)
            sendJson(res, permissions ? 200 : 404, permissions ? { permissions } : { error: 'device-not-found' })
          } else if (req.method === 'POST' && p === '/mgw/devices/revoke') {
            const body = await readBody(req)
            if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(key => key !== 'deviceIds')
              || !Array.isArray(body.deviceIds) || body.deviceIds.length === 0 || body.deviceIds.length > 200
              || body.deviceIds.some(id => typeof id !== 'string')) throw badRequest('deviceIds array required')
            let revokedIds
            try { revokedIds = registry.revokeMany(body.deviceIds) } catch (error) { if (error instanceof TypeError) throw badRequest(error.message); throw error }
            const revoked = new Set(revokedIds)
            for (const id of revokedIds) {
              deviceTools.changed(id)
              rtc?.closeDevice?.(id)
              log(`device revoked: ${id}`)
            }
            for (const client of clients) if (revoked.has(client.deviceId)) client.close(4003, 'device revoked')
            sendJson(res, revokedIds.length ? 200 : 404, { revokedIds, devices: deviceTools.list() })
          } else if (req.method === 'POST' && p === '/mgw/devices/revoke-offline') {
            // 一键清除离线设备：只吊销当前没有活跃连接的设备，在线设备不受影响。
            const offline = registry.list().filter((device) => !device.online || device.connections === 0)
            const removed = []
            for (const device of offline) {
              if (!registry.revoke(device.id)) continue
              removed.push(device.id)
              for (const client of clients) {
                if (client.deviceId === device.id) client.close(4003, 'device revoked')
              }
            }
            if (removed.length > 0) log(`offline devices revoked: ${removed.length}`)
            sendJson(res, 200, { removed, count: removed.length })
          } else if (req.method === 'POST' && p.startsWith('/mgw/devices/') && p.endsWith('/revoke')) {
            const id = decodeURIComponent(p.slice('/mgw/devices/'.length, -'/revoke'.length))
            const revoked = registry.revoke(id)
            if (revoked) {
              for (const client of clients) {
                if (client.deviceId === id) client.close(4003, 'device revoked')
              }
              log(`device revoked: ${id}`)
            }
            sendJson(res, revoked ? 200 : 404, { revoked })
          } else if (req.method === 'POST' && p.startsWith('/mgw/devices/') && p.endsWith('/rename')) {
            // Used by the relay connector: after pairing, the phone reports its
            // own model and the device is relabelled accordingly. Renaming is
            // cosmetic and scoped to one device, so an unknown id is a 404.
            const id = decodeURIComponent(p.slice('/mgw/devices/'.length, -'/rename'.length))
            const body = await readBody(req)
            const renamed = registry.rename(id, body.name)
            if (renamed) log(`device renamed: ${id} -> ${renamed.name}`)
            sendJson(res, renamed ? 200 : 404, { device: renamed })
          } else if (req.method === 'POST' && p.startsWith('/mgw/devices/') && p.endsWith('/client-kind')) {
            const id = decodeURIComponent(p.slice('/mgw/devices/'.length, -'/client-kind'.length))
            const body = await readBody(req)
            if (!body || (body.clientKind !== 'mini' && body.clientKind !== 'app'))
              throw badRequest('clientKind must be mini or app')
            const updated = registry.setClientKind(id, body.clientKind)
            if (updated) log(`device client kind updated: ${id} -> ${body.clientKind}`)
            sendJson(res, updated ? 200 : 404, { device: updated })
          } else if (req.method === 'GET' && p === '/mgw') {
            res.writeHead(302, { ...securityHeaders('text/plain; charset=utf-8'), Location: '/' })
            res.end('Open the device manager from the DSH sidebar.')
          } else {
            sendJson(res, 404, { error: 'not-found' })
          }
        } catch (error) {
          log(`mgmt route failed: ${error && error.message ? error.message : String(error)}`)
          const status = Number.isInteger(error && error.status) ? error.status : (error instanceof TypeError ? 400 : 500)
          sendJson(res, status, { error: status < 500 ? 'bad-request' : 'internal', message: error && error.message ? error.message : String(error) })
        }
      },
    })
    log(`management routes registered: /mgw (loopbackOnly=${adminLoopbackOnly})`)

    const markDeviceConnected = () => {
      if (!connectedSinceEnabled) {
        connectedSinceEnabled = true
        waitExpiresAt = null
        if (waitTimer) clearTimeout(waitTimer)
        waitTimer = null
        log('mobile gateway wait completed: device connected')
      }
    }
    const resolveClientKind = (req, device) => {
      if (device && device.clientKind === 'mini') return 'mini'
      const channel = String(req.headers['x-dsh-channel'] || '').toLowerCase()
      const clientType = String(req.headers['x-dsh-client-type'] || '').toLowerCase()
      if (channel === 'miniprogram' || channel === 'mini-program' || clientType === 'wechat-miniprogram') return 'mini'
      return 'app'
    }
    // 仅小程序使用的能力：额度/上下文看板/账号等重面板。DSH App 只拿上游标准能力，
    // 避免 App 打开页面时请求这些聚合接口造成卡顿。
    const miniOnlyCapabilities = () => [
      ...(api.account ? ['account-v1'] : []),
      'cost-meter-v1',
      'context-dashboard-v1',
      'context-fleet-v1',
      'context-insights-v1',
      'context-comms-v1',
      'context-content-v1',
    ]
    const helloFrame = (device, transport = {}, clientKind = 'app') => ({
      kind: 'hello',
      ...gatewayIdentity,
      // Cloudflare 固定域名（named tunnel）从域名上看不出来，显式告诉客户端，
      // 让 App 能把「公网」正确标成 Cloudflare，并给出只走 Cloudflare 的选项。
      ...(tunnel?.snapshot().state === 'online' && tunnel.snapshot().publicUrl
        ? { cloudflarePublicUrl: tunnel.snapshot().publicUrl } : {}),
      protocol: 3,
      dshVersion: api.dshVersion,
      historyFormatVersion: SESSION_FORMAT_VERSION,
      capabilities: [
        'split-channels',
        ...(api.bot ? ['bot-v1'] : []),
        'network-diagnostics-v1',
        'assistant-stream-v1',
        'session-resume-v1',
        'wechat-clawbot-control-v2',
        'history-format-version',
        'projection-baseline',
        'turn-outline-v1',
        'images',
        'session-create',
        'session-agent-preset',
        'agent-team-v1',
        'subagent-conversations-v1',
        'message-quotes-v1',
        'tool-result-images-v1',
        ...(api.agentTeams?.available() ? ['agent-team-mode-v1'] : []),
        'commands',
        'tasks',
        'goals',
        'schedule-management',
        'schedule-management-v2',
        'plugin-management-v1',
        'plugin-updates-v1',
        'llm-model-config-v1',
        ...(device ? ['speech-input-v1', 'speech-output-v1', 'device-tools-v1', 'device-tool-receipts-v2'] : []),
        ...(device && options.fileUploadsEnabled && api.files?.available() ? ['file-upload-v1'] : []),
        ...(device && api.sharedFetchRoute ? ['deepseek-chat-import-v1'] : []),
        'session-cancel',
        'queue-control',
        'session-archive',
        'session-pin-v1',
        'session-rename',
        ...(options.fileDownloadsEnabled ? ['file-downloads', 'file-references-v1'] : []),
        ...(api.workspaceChanges ? ['workspace-changes-v1'] : []),
        ...(clientKind === 'mini' ? miniOnlyCapabilities() : []),
        // 网关开启 WebRTC 时在业务 hello 里也宣告，手机端可据此避免盲试（老网关不宣告，手机仍会尝试一次）
        ...(rtc.available ? [TRANSPORT_CAPABILITY] : []),
      ],
      port: transport.port || webServer.port,
      // 当前可达入口（局域网/Cloudflare/Tailscale）：手机每次连上都同步一次，
      // 蜂窝切换时才能选到真正可用的公网入口（此前只在下发配对码时给过，之后会过期）。
      endpoints: advertisedEndpoints(),
      clients: clients.size,
      authenticated: !!device,
      ...(device ? { device: { id: device.id, name: device.name } } : {}),
    })
    // Apps stay connected in the background, so a connection says nothing about whether the device is in use. Log, at
    // most every 30 s per paired device, that it sent a request, so local tools can tell which device the user is on.
    const deviceActivityLoggedAt = new Map()
    const noteDeviceActivity = (device, type) => {
      const now = Date.now()
      if (now - (deviceActivityLoggedAt.get(device.id) ?? 0) < 30_000) return
      deviceActivityLoggedAt.set(device.id, now)
      log(`device active (type=${type}) device=${device.name}`)
    }
    const activateBusinessConnection = (adapter, device, channel, transport = {}, paired = null, clientKind = 'app', clientMeta = {}) => {
      const ws = new MobileConnection(adapter, { deviceId: device?.id, channel })
      ws.clientKind = clientKind
      const id = ++counter
      const connectionAbort = new AbortController()
      ws.filterSessionId = undefined
      ws.deviceRoute = routeFromTransport(transport)
      clients.add(ws)
      if (device) registry.connected(device.id, ws.deviceRoute)
      markDeviceConnected()

      const sendFrame = frame => {
        if (ws.readyState === 1) ws.send(stringifyWireFrame(frame))
      }
      // 任何异步处理抛错都必须回一个 error 帧：否则手机会一直转圈等不到响应，
      // 表现为“一直加载/请求超时”，随后 App 反复重连。
      const reply = (promise, requestType, requestId) => promise.then((frame) => {
        if (frame) sendFrame(frame)
      }).catch((error) => {
        const message = error && error.message ? error.message : String(error)
        log(`query crashed: ${requestType} -> ${message}`)
        sendFrame({ kind: 'error', code: error && error.code ? String(error.code) : 'internal', requestType,
          ...(typeof requestId === 'string' ? { requestId } : {}), message })
      })
      const botChannel = api.bot ? createBotChannel(api.bot, { send: sendFrame, signal: connectionAbort.signal }) : null
      ws.sessionFollower = createSessionFollower(api, {
        onFrame(frame, context) {
          if (frame.type === 'snapshot') {
            const page = historyPage(frame.history, { sessionId: context.sessionId, view: 'conversation',
              maxBytes: ws.snapshotMaxBytes || HISTORY_OPENING_MAX_BYTES })
            rememberProjections(context.sessionId, page)
            const recovery = context.afterSeq === undefined
              ? { status: 'snapshot', events: [] }
              : sessionReplay.recover(context.sessionId, context.afterSeq, frame.history.cursor)
            const resumed = context.afterSeq !== undefined && recovery.status === 'replayed'
            if (resumed) recovery.events.forEach(event => sendFrame({ ...event, ...context, resumed: true }))
            sendFrame(resumed
              ? { ...page, events: [], bytes: 0, kind: 'session-snapshot', ...context,
                assistantStream: frame.assistantStream, recovery: 'replayed', resumeFromSeq: context.afterSeq,
                resumeToSeq: frame.history.cursor, replace: false }
              : { ...page, kind: 'session-snapshot', ...context, assistantStream: frame.assistantStream,
                recovery: recovery.status, ...(context.afterSeq === undefined ? {} : { resumeFromSeq: context.afterSeq }),
                resumeToSeq: frame.history.cursor, replace: true })
          } else if (frame.type === 'event') {
            sendFrame({ ...buildWireEvent({ id: context.sessionId }, frame.event), ...context })
          } else {
            sendFrame({ kind: 'assistant-stream', ...context, frame: frame.frame })
          }
        },
        onError(error, context) {
          sendFrame({ kind: 'session-stream-reset', ...context,
            code: error.code || 'stream-interrupted', message: error.message })
        },
      })

      ws.on('message', (data) => {
        let msg
        try {
          msg = JSON.parse(data.toString())
        } catch (error) {
          ws.send(stringifyWireFrame({ kind: 'error', message: 'invalid json' }))
          return
        }
        if (!msg || typeof msg.type !== 'string') return
        if (device && msg.type !== 'ping') noteDeviceActivity(device, msg.type)
        const conversationRequest = ['message', 'history', 'subscribe', 'unsubscribe'].includes(msg.type)
        if ((ws.mobileChannel === 'control' && conversationRequest) ||
            (ws.mobileChannel === 'conversation' && !conversationRequest && msg.type !== 'ping')) {
          ws.send(stringifyWireFrame({ kind: 'error', code: 'wrong-channel', requestType: msg.type,
            ...(typeof msg.requestId === 'string' ? { requestId: msg.requestId } : {}), message: 'Request belongs to the other mobile channel' }))
          return
        }

        if (BOT_REQUEST_TYPES.has(msg.type)) {
          if (!ws.deviceId) {
            sendFrame({ kind: 'error', code: 'authentication-required', requestType: msg.type, requestId: msg.requestId,
              message: 'Bot access requires a paired device' })
          } else if (msg.type === 'bot-call' && msg.endpoint === 'send-attachments' &&
              Array.isArray(msg.payload?.receipts) && msg.payload.receipts.length > 0 && !options.fileUploadsEnabled) {
            sendFrame({ kind: 'error', code: 'file-upload-disabled', requestType: msg.type, requestId: msg.requestId,
              message: 'File attachments require paired-device file upload access' })
          } else if (!botChannel) {
            sendFrame({ kind: 'error', code: 'bot-unavailable', requestType: msg.type, requestId: msg.requestId,
              message: 'Bot bridge is unavailable on this host' })
          } else void botChannel.handle(msg).then(frame => { if (frame) sendFrame(frame) })
        } else if (msg.type.startsWith('device-tool')) {
          try {
            deviceTools.handle(ws, msg)
            if (msg.type === 'device-tools-register') {
              log(`phone-connectors registered deviceId=${ws.deviceId} revision=${msg.capabilityRevision} channel=${ws.mobileChannel}`)
              // 连接器上报了 platform（ios/android/harmonyos）：仍叫「未命名设备」时
              // 用它给出可读名称，旧版 App 也能在可信设备里显示个能认的名字。
              const platformName = deviceNameFromPlatform(msg.platform)
              if (platformName && ws.deviceId) {
                const current = registry.list().find((row) => row.id === ws.deviceId)
                if (current && isDefaultDeviceName(current.name)) {
                  const renamed = registry.rename(ws.deviceId, platformName)
                  if (renamed) log(`device auto-named from platform: ${ws.deviceId} -> ${renamed.name}`)
                }
              }
            }
          } catch (error) {
            log(`phone-connectors rejected deviceId=${ws.deviceId} requestType=${msg.type} code=${error.code || 'device-tools-error'}`)
            sendFrame({ kind: 'error', requestType: msg.type, requestId: msg.requestId, code: error.code || 'device-tools-error' })
          }
        } else if (msg.type === 'ping') {
          const requestId = typeof msg.requestId === 'string' && msg.requestId.length > 0 && msg.requestId.length <= 128
            ? { requestId: msg.requestId } : {}
          ws.send(stringifyWireFrame({ kind: 'pong', at: Date.now(), ...requestId }))
        } else if (msg.type === 'device-forget') {
          if (typeof msg.requestId !== 'string' || !msg.requestId || msg.requestId.length > 128) {
            sendFrame({ kind: 'error', code: 'bad-request', requestType: 'device-forget',
              message: 'device-forget requires a requestId' })
            return
          }
          // A mobile client may revoke only the device authenticated on this
          // socket; no caller-supplied device id is accepted.
          if (!ws.deviceId) {
            sendFrame({ kind: 'error', code: 'authentication-required', requestType: 'device-forget',
              requestId: msg.requestId, message: 'Device removal requires an authenticated paired device' })
            return
          }
          const forgetDeviceId = ws.deviceId
          if (!registry.revoke(forgetDeviceId)) {
            sendFrame({ kind: 'error', code: 'device-not-found', requestType: 'device-forget',
              requestId: msg.requestId, message: 'The authenticated device is no longer registered' })
            return
          }
          sendFrame({ kind: 'device-forgotten', requestId: msg.requestId })
          for (const connectedClient of clients) {
            if (connectedClient.deviceId === forgetDeviceId) connectedClient.close(4003, 'device revoked')
          }
          log(`device self-revoked: ${forgetDeviceId}`)
        } else if (DEEPSEEK_IMPORT_REQUEST_TYPES.has(msg.type)) {
          if (!ws.deviceId) {
            sendFrame({ kind: 'error', code: 'authentication-required', requestType: msg.type,
              ...(typeof msg.requestId === 'string' ? { requestId: msg.requestId } : {}),
              message: 'DeepSeek session import requires a paired device' })
            return
          }
          void deepseekImports.handle(ws, msg).then(frame => { if (frame) sendFrame(frame) })
        } else if (FILE_UPLOAD_REQUEST_TYPES.has(msg.type)) {
          if (!ws.deviceId || !options.fileUploadsEnabled || !api.files?.available()) {
            sendFrame({ kind: 'error', code: 'authentication-required', requestType: msg.type,
              ...(typeof msg.requestId === 'string' ? { requestId: msg.requestId } : {}), message: 'File uploads require a paired device' })
            return
          }
          void fileUploads.handle(ws, msg).then(sendFrame)
        } else if (SPEECH_REQUEST_TYPES.has(msg.type)) {
          if (!ws.deviceId) {
            sendFrame({ kind: 'error', code: 'authentication-required', requestType: msg.type,
              ...(typeof msg.requestId === 'string' ? { requestId: msg.requestId } : {}),
              message: 'Speech input requires a paired device' })
            return
          }
          void speechInput.handle(ws, msg, sendFrame).then(sendFrame)
        } else if (msg.type === 'subscribe') {
          const target = parseSessionTarget(msg, { optional: true })
          if (target.error) { sendFrame(target.error); return }
          if (msg.assistantStream !== undefined && typeof msg.assistantStream !== 'boolean') {
            sendFrame({ kind: 'error', code: 'bad-request', requestType: 'subscribe', message: 'assistantStream must be a boolean' })
            return
          }
          const sessionId = typeof msg.sessionId === 'string' && msg.sessionId.trim() ? msg.sessionId.trim() : undefined
          if (msg.assistantStream === true && !sessionId) {
            sendFrame({ kind: 'error', code: 'bad-request', requestType: 'subscribe', message: 'assistantStream requires a sessionId' })
            return
          }
          if (msg.afterSeq !== undefined && (!Number.isSafeInteger(msg.afterSeq) || msg.afterSeq < 0)) {
            sendFrame({ kind: 'error', code: 'bad-request', requestType: 'subscribe', message: 'afterSeq must be a non-negative safe integer' })
            return
          }
          if (msg.afterSeq !== undefined && !sessionId) {
            sendFrame({ kind: 'error', code: 'bad-request', requestType: 'subscribe', message: 'afterSeq requires a sessionId' })
            return
          }
          // 客户端可声明订阅快照的字节预算：中继线路上整包要 E2EE 加密后单帧
          // 转发，1 MiB 的快照在移动网络下要好几秒。默认仍用 1 MiB（局域网）。
          ws.snapshotMaxBytes = Number.isSafeInteger(msg.snapshotMaxBytes) && msg.snapshotMaxBytes > 0
            ? Math.min(msg.snapshotMaxBytes, HISTORY_OPENING_MAX_BYTES)
            : undefined
          ws.sessionFollower.stop()
          ws.filterSessionId = sessionId
          ws.sessionTarget = target.value
          ws.sessionFollowerActive = msg.assistantStream === true
          // 订阅即「看过这个会话」：桌面端与手机端都走这条路。
          if (ws.sessionFollowerActive) noteSessionOpened(sessionId)
          const subscriptionId = crypto.randomUUID()
          sendFrame({ kind: 'subscribed', ...target.value, sessionId: sessionId || null, subscriptionId, assistantStream: ws.sessionFollowerActive })
          if (ws.sessionFollowerActive) {
            void ws.sessionFollower.start(target.value, subscriptionId, msg.afterSeq).catch(error => {
              log(`session follower failed: ${error.message}`)
              if (ws.readyState === 1) ws.close(1011, 'session follower failed')
            })
          }
          replayPendingInteractions(ws, 'subscribe')
        } else if (msg.type === 'unsubscribe') {
          ws.sessionFollower.stop()
          ws.sessionFollowerActive = false
          ws.filterSessionId = undefined
          ws.sessionTarget = undefined
          sendFrame({ kind: 'subscribed', sessionId: null, assistantStream: false })
        } else if (msg.type === 'question-answer' || msg.type === 'question-cancel') {
          reply(respondToQuestion(msg, msg.type === 'question-cancel'), msg.type, msg.requestId)
        } else if (msg.type === 'approval-response') {
          reply(respondToApproval(msg), msg.type, msg.requestId)
        } else if (msg.type === 'file-list' || msg.type === 'file-resolve' || msg.type === 'file-download-open' ||
                   msg.type === 'file-download-read' || msg.type === 'file-download-cancel') {
          reply(fileTransfers.handle(ws, msg), msg.type, msg.requestId)
        } else if (msg.type === 'message') {
          if (Array.isArray(msg.files) && msg.files.length > 0 && (!ws.deviceId || !options.fileUploadsEnabled)) {
            sendFrame({ kind: 'error', code: !ws.deviceId ? 'authentication-required' : 'file-upload-disabled',
              requestType: 'message', ...(typeof msg.requestId === 'string' ? { requestId: msg.requestId } : {}),
              message: 'File attachments require paired-device file upload access' })
            return
          }
          reply(admitMessage(api, msg, completionNotifications, ws.deviceId ? { gatewayId: gatewayIdentity.gatewayId, deviceId: ws.deviceId } : null), 'message', msg.requestId)
        } else if (msg.type === 'agent-team-set-enabled' || msg.type === 'agent-team' || msg.type === 'subagents' ||
                   msg.type === 'workspaces' || msg.type === 'sessions' || msg.type === 'history' || msg.type === 'attachment' ||
                   msg.type === 'search' || msg.type === 'host' || msg.type === 'directories' || msg.type === 'directory-create' ||
                   msg.type === 'workspace-create' || msg.type === 'session-create' || msg.type === 'models' || msg.type === 'commands' || msg.type === 'command-execute' ||
                   msg.type === 'command-options' || msg.type === 'command-select' || msg.type === 'select-model' ||
                   msg.type === 'permission-options' || msg.type === 'permission' || msg.type === 'context-usage' ||
                   msg.type === 'agent-presets' || msg.type === 'session-agent-preset' || msg.type === 'select-agent-preset' ||
                   msg.type === 'defaults' || msg.type === 'set-default' || msg.type === 'gateway-easytier' ||
                   msg.type === 'session-stats' || msg.type === 'default-model' ||
                   msg.type === 'save-default-model' || msg.type === 'fork' || msg.type === 'session-cancel' || msg.type === 'queue-update' ||
                   msg.type === 'session-archive' || msg.type === 'session-pin' || msg.type === 'session-rename' || msg.type === 'providers' || msg.type === 'web-providers' ||
                   msg.type === 'clawbot-control' || msg.type === 'session-queue' ||
                   msg.type === 'tasks' || msg.type === 'goal' || msg.type === 'goal-edit' ||
                   msg.type === 'goal-pause' || msg.type === 'goal-resume' || msg.type === 'goal-clear' ||
                   msg.type === 'schedule-catalog' || msg.type === 'schedule-list' || msg.type === 'schedule-history' ||
                   msg.type === 'schedule-update' || msg.type === 'schedule-delete' ||
                   WORKSPACE_CHANGES_REQUEST_TYPES.has(msg.type) || WORKSPACE_CHANGES_TYPES.has(msg.type) ||
                   SCHEDULE_REQUEST_TYPES.has(msg.type) ||
                   ACCOUNT_REQUEST_TYPES.has(msg.type) || COST_METER_REQUEST_TYPES.has(msg.type) ||
                   CONTEXT_REQUEST_TYPES.has(msg.type) || MODEL_CONFIG_REQUEST_TYPES.has(msg.type) ||
                   PLUGIN_REQUEST_TYPES.has(msg.type)) {
          const pairedOnly = msg.type === 'gateway-easytier' || PLUGIN_REQUEST_TYPES.has(msg.type) || ACCOUNT_REQUEST_TYPES.has(msg.type) || WORKSPACE_CHANGES_TYPES.has(msg.type) || WORKSPACE_CHANGES_REQUEST_TYPES.has(msg.type) ||
            COST_METER_REQUEST_TYPES.has(msg.type) || CONTEXT_REQUEST_TYPES.has(msg.type) ||
            MODEL_CONFIG_REQUEST_TYPES.has(msg.type) || msg.type === 'clawbot-control'
          if (pairedOnly && !ws.deviceId) {
            sendFrame({ kind: 'error', code: 'authentication-required', requestType: msg.type,
              ...(typeof msg.requestId === 'string' ? { requestId: msg.requestId } : {}),
              message: msg.type === 'clawbot-control'
                ? 'ClawBot control requires a paired device'
                : MODEL_CONFIG_REQUEST_TYPES.has(msg.type)
                  ? 'Model configuration requires a paired device'
                  : 'Plugin management requires a paired device' })
            return
          }
          if (MINI_ONLY_REQUEST_TYPES.has(msg.type) && ws.clientKind !== 'mini') {
            sendFrame({ kind: 'error', code: 'capability-not-enabled', requestType: msg.type,
              ...(typeof msg.requestId === 'string' ? { requestId: msg.requestId } : {}),
              message: 'This capability is only available to the mini program client' })
            return
          }
          if (msg.type === 'plugin-install' && pluginInstallOwners.has(msg.requestId)) {
            sendFrame({ kind: 'error', code: 'plugin-install/in-progress', requestType: msg.type,
              requestId: msg.requestId, message: 'An installation already uses this requestId' })
            return
          }
          const querySignal = LONG_QUERY_TYPES.has(msg.type)
            ? connectionAbort.signal
            : AbortSignal.any([connectionAbort.signal, AbortSignal.timeout(15_000)])
          reply(handleQuery(api, host, agentDefaultModel, msg, {
            signal: querySignal,
            onInstallStart: (requestId) => pluginInstallOwners.set(requestId, ws),
            onInstallEnd: (requestId) => pluginInstallOwners.delete(requestId),
            clawbotService,
            hostContext: ctx,
            // 手机端自动同步 EasyTier 参数用（含网络密钥，只回给已配对设备）
            easytierSnapshot: () => (easytierNode
              ? { snapshot: easytierNode.snapshot(), secret: easytierNode.networkSecret }
              : null),
          }), msg.type, msg.requestId)
        } else {
          ws.send(stringifyWireFrame({ kind: 'error', message: 'unknown message type: ' + msg.type }))
        }
      })

      ws.on('close', (closeCode, closeReason) => {
        connectionAbort.abort()
        deviceTools.close(ws)
        speechInput.closeClient(ws)
        ws.sessionFollower.stop()
        clients.delete(ws)
        if (ws.deviceId) registry.disconnected(ws.deviceId, ws.deviceRoute)
        releaseUnclaimedInteractions()
        fileTransfers.closeClient(ws).catch((error) => {
          log(`file download cleanup failed: ${error && error.message ? error.message : String(error)}`)
        })
        fileUploads.closeClient(ws).catch(error => log(`file upload cleanup failed: ${error.message}`))
        deepseekImports.closeClient(ws).catch(error => log(`import cleanup failed: ${error.message}`))
        log(`client disconnected (id=${id}, remaining=${clients.size}, code=${closeCode === undefined ? '-' : closeCode}, reason=${closeReason ? String(closeReason).slice(0, 120) : '-'}, route=${ws.deviceRoute || '-'}, channel=${ws.mobileChannel}, deviceId=${ws.deviceId || '-'})`)
      })

      log(`client connected (id=${id}, total=${clients.size})${device ? ' device=' + device.name : ''} route=${ws.deviceRoute || '-'} channel=${ws.mobileChannel} transport=${ws.transport} clientKind=${clientKind} nameSource=${clientMeta.nameSource || '-'} ua=${String(clientMeta.userAgent || '-').slice(0, 80)}`)
      if (paired) {
        ws.send(stringifyWireFrame({
          kind: 'paired',
          token: paired.token,
          device: paired.device,
          ...gatewayIdentity,
        }))
      }
      sendFrame(helloFrame(device, transport, clientKind))
      if (ws.mobileChannel !== 'conversation' && archivedSessionIds !== null) {
        ws.send(stringifyWireFrame({ kind: 'session-archives', archivedSessionIds }))
      }
      if (ws.mobileChannel !== 'conversation' && pinnedSessionIds !== null) {
        sendFrame({ kind: 'session-pins', pinnedSessionIds })
      }
      if (ws.mobileChannel !== 'conversation' && sessionQueues !== null) {
        ws.send(stringifyWireFrame({ kind: 'session-queues', queues: Object.fromEntries(sessionQueues) }))
      }
      if (ws.mobileChannel !== 'conversation') {
        sendFrame({ kind: 'projection-baseline', projections: sessionProjectionBaselines })
      }
      replayPendingInteractions(ws, 'connect')
      return ws
    }
    rtc = createTransportNegotiator({
      config: transportSettings, identity: gatewayIdentity,
      isAuthorized: deviceId => gatewayEnabled && registry.list().some(device => device.id === deviceId),
      onBootstrapPresence(deviceId, online) {
        if (online) { registry.connected(deviceId); markDeviceConnected() }
        else registry.disconnected(deviceId)
      },
      log,
    })

    const handleMobileUpgrade = (req, socket, head, transport = {}) => {
        if (!gatewayEnabled) {
          rejectUpgrade(socket, 503, 'mobile gateway is disabled')
          return
        }
        const route = routeFromTransport(transport)
        let device
        let paired
        // App 明确上报的名称优先；旧版 App/中继路径没有名称时用客户端类型、UA 兜底。
        // 兜底名只替换从未命名过的设备，不会覆盖用户手动修改的名字。
        const providedDeviceName = extractClientDeviceName(req)
        const fallbackName = providedDeviceName ? undefined
          : fallbackDeviceName({ clientType: req.headers['x-dsh-client-type'], userAgent: req.headers['user-agent'] })
        const nameSource = providedDeviceName ? 'app' : fallbackName ? 'fallback' : 'default'
        const credential = extractCredential(req, !!options.allowQueryToken)
        if (credential && credential.kind === 'pairing') {
          const clientDeviceId = extractClientDeviceId(req)
          if (!clientDeviceId) {
            log('pairing rejected: missing or invalid stable device ID')
            rejectUpgrade(socket, 400, 'pairing requires a stable device ID via X-DSH-Device-ID or dsh-device.<id>')
            return
          }
          paired = registry.claimPairing(credential.value, clientDeviceId, providedDeviceName)
          device = paired && paired.device
          if (!device) {
            log('pairing rejected: invalid, expired, or already-used code')
            rejectUpgrade(socket, 401, 'invalid or expired pairing code')
            return
          }
        } else if (credential && credential.kind === 'token') {
          device = registry.authenticate(credential.value, extractClientDeviceId(req), providedDeviceName)
        }

        // The separately exposed LAN listener is always authenticated. The
        // management UI's debug auth switch only affects the loopback DSH
        // listener and can never turn a LAN endpoint into an open control
        // plane.
        if ((requireAuth || transport.lan === true) && !device) {
          logAuthRejected(req)
          rejectUpgrade(socket, 401, 'missing or invalid device credential', req.headers['x-dsh-gateway-probe'])
          return
        }
        if (device && !providedDeviceName && fallbackName && isDefaultDeviceName(device.name)) {
          const renamed = registry.rename(device.id, fallbackName)
          if (renamed) {
            device = renamed
            if (paired) paired = { ...paired, device }
            log(`device auto-named: ${device.id} -> ${device.name} (${nameSource})`)
          }
        }

        wss.handleUpgrade(req, socket, head, socketClient => {
          // The transport is attached after the bounded capability probe.
          socketClient.on('error', () => {})
          // 握手不再等待宿主 workspace-changes 探测（最多 2s×2 次宿主 HTTP 往返，
          // 宿主忙时手机端会表现为“连接超时/一直加载”）。能力是否可用由查询路径
          // 自行惰性探测，探测同时在后台预热。
          if (peer.signal.aborted || !gatewayEnabled ||
              (device && !registry.authenticate(paired?.token ?? credential?.value)) ||
              ((requireAuth || transport.lan === true) && !device)) {
            socketClient.close(4003, 'connection authorization changed')
            return
          }
          void api.workspaceChanges.refresh().catch(error => log(`workspace change capability probe failed: ${error.message}`))
          const requestedChannel = req.headers['x-dsh-channel']
          const channel = ['control', 'conversation'].includes(requestedChannel) ? requestedChannel : 'legacy'
          if (!paired && device && channel === 'control' && req.headers['x-dsh-transport-intent'] === 'negotiate-v1' && rtc.available) {
            rtc.attach({ socket: socketClient, device, hello: helloFrame(device, transport, resolveClientKind(req, device)),
              activate: (adapter, selectedChannel) => activateBusinessConnection(adapter, device, selectedChannel, transport, null, resolveClientKind(req, device), { nameSource, userAgent: req.headers['user-agent'] }) })
          } else {
            activateBusinessConnection(new WebSocketMobileTransport(socketClient), device, channel, transport, paired, resolveClientKind(req, device), { nameSource, userAgent: req.headers['user-agent'] })
          }
        })
    }

    const disposeUpgrade = webServer.registerUpgrade({
      path: wsPath,
      handler(req, socket, head) {
        handleMobileUpgrade(req, socket, head, { port: webServer.port })
      },
    })
    log(`upgrade route registered: ${wsPath}`)

    // DSH intentionally keeps its own WebUI listener on loopback. When LAN
    // mode is enabled, expose a second, narrowly scoped listener that accepts
    // only the authenticated mobile WebSocket path. It does not serve the
    // WebUI or any /mgw management route.
    if (options.lanEnabled === true) {
      lanServer = http.createServer((req, res) => {
        sendJson(res, 404, { error: 'not-found' })
      })
      lanServer.on('upgrade', (req, socket, head) => {
        let pathname
        try {
          pathname = new URL(req.url || '/', 'http://lan.invalid').pathname
        } catch (error) {
          rejectUpgrade(socket, 400, 'invalid WebSocket path')
          return
        }
        if (pathname !== wsPath) {
          rejectUpgrade(socket, 404, 'not found')
          return
        }
        if (!req.socket || !req.socket.remoteAddress || !isAllowedMobileSource(req.socket.remoteAddress)) {
          rejectUpgrade(socket, 403, 'LAN listener accepts private-network clients only')
          return
        }
        handleMobileUpgrade(req, socket, head, { lan: true, port: lanBoundPort })
      })
      // A restart can overlap the previous process still holding the LAN
      // port (app relaunch handoff, lingering socket). Giving up on the
      // first EADDRINUSE leaves every LAN phone with ECONNREFUSED until
      // somebody restarts again, so retry with backoff for about a minute.
      let lanRetryTimer = null
      let lanRetries = 0
      const clearLanRetry = () => {
        if (lanRetryTimer === null) return
        clearTimeout(lanRetryTimer)
        lanRetryTimer = null
      }
      const listenLan = () => {
        clearLanRetry()
        lanServer.listen(options.lanPort, options.lanHost, () => {
          lanRetries = 0
          lanListening = true
          lanListenError = null
          const address = lanServer.address()
          if (address && typeof address === 'object') lanBoundPort = address.port
          const urls = lanWebSocketUrls(options, wsPath, lanBoundPort)
          log(`LAN listener ready: ${options.lanHost}:${lanBoundPort}${wsPath}${urls.length ? ` (${urls.join(', ')})` : ''}; authentication forced`)
        })
      }
      lanServer.on('error', (error) => {
        lanListening = false
        lanListenError = error && error.message ? error.message : String(error)
        log(`LAN listener failed: ${lanListenError}`)
        lanRetries += 1
        if (lanRetries > 30 || lanRetryTimer !== null) return
        lanRetryTimer = setTimeout(listenLan, 2_000)
        lanRetryTimer.unref?.()
      })
      lanDisposeLanRetry = clearLanRetry
      listenLan()
    }

    tunnel = createCloudflareTunnel({
      file: options.cloudflareStateFile || `${deviceFile}.cloudflare.json`,
      port: options.cloudflarePort,
      wsPath,
      executable: options.cloudflaredPath,
      isGatewayEnabled: () => gatewayEnabled,
      onUpgrade: handleMobileUpgrade,
      log,
      // 注入缝：测试用它把假 cloudflared 映射到 node 脚本——Windows 既不能 exec
      // 带 shebang 的脚本（ENOENT），也不能 exec .cmd（Node 24 起 EINVAL）。
      spawnProcess: options.spawnProcess,
      // 支持 Linux 服务器（上游 0.12）：darwin/win32/linux 三端可用。
      supported: process.platform === 'linux' || process.platform === 'darwin' || process.platform === 'win32',
    })
    void tunnel.reconcile()

    tailscaleServe = createTailscaleNode({
      mode: options.tailscaleMode,
      stateDir: path.join(os.homedir(), '.dsh', 'tailscale', 'embedded'),
      wsPath,
      listenPort: options.tailscaleServePort,
      hostname: options.tailscaleHostname,
      authKey: options.tailscaleAuthKey,
      controlUrl: options.tailscaleControlUrl,
      helperPath: options.tailscaleHelperPath,
      httpsPort: options.tailscaleHttps === false ? 0 : options.tailscaleHttpsPort,
      proxy: options.tailscaleProxy,
      forceEmbedded: options.tailscaleEnabled === true,
      log,
    })
    if (options.tailscaleEnabled === true || String(options.tailscaleMode || 'auto') !== 'off') {
      void tailscaleServe.start().then((snap) => log('tailscale node: ' + JSON.stringify(snap)))
    }

    // EasyTier：与 Tailscale 并列的私有网络线路。--no-tun 运行，不需要管理员权限；
    // 入站由数据面转发到 127.0.0.1:<lanBoundPort>，所以监听端口就是局域网监听端口。
    try {
      easytierNode = createEasytierNode({
        mode: options.easytierMode,
        stateDir: options.easytierStateDir || path.join(os.homedir(), '.dsh', 'easytier'),
        networkName: options.easytierNetworkName,
        networkSecret: options.easytierNetworkSecret,
        ipv4: options.easytierIpv4,
        peers: options.easytierPeers,
        listenPort: options.easytierListenPort,
        rpcPort: options.easytierRpcPort,
        hostname: options.easytierHostname,
        corePath: options.easytierCorePath,
        downloadBase: options.easytierDownloadBase,
        wsPort: () => lanBoundPort,
        wsPath,
        lanHost: options.lanHost,
        log,
      })
      if (String(options.easytierMode || 'auto') !== 'off') {
        void easytierNode.start().then((snap) => log('easytier node: ' + JSON.stringify({
          state: snap.state,
          wsUrl: snap.wsUrl,
          error: snap.error,
        })))
      }
    } catch (error) {
      log('easytier node init failed: ' + (error && error.message ? error.message : String(error)))
    }

    const disposeEvents = ctx.on('session/event', (session, event) => {
      api.observeSessionEvent(String(session.id), event)
      completionNotifications.onSessionEvent(String(session.id), event)
      const wire = buildWireEvent(session, event)
      if (wire) sessionReplay.append(String(session.id), wire)
      if (clients.size === 0 || !wire) return
      if (event.type === 'session/title' && typeof event.data?.title === 'string') {
        broadcastSessionMetadataFrame({
          kind: 'session-title-changed',
          sessionId: String(session.id),
          title: event.data.title,
          seq: event.seq,
          time: event.time,
          ...(event.data.source ? { source: event.data.source } : {}),
        })
      }
      if (event.type === 'agent-preset/selected' || event.type === 'turn/start') {
        broadcastSessionMetadataFrame({
          kind: 'session-agent-preset-updated', sessionId: String(session.id), seq: event.seq, time: event.time,
          ...(event.type === 'turn/start' ? { locked: true } : { agentPreset: event.data.agentPreset }),
        })
      }
      const payload = stringifyWireFrame(wire)
      for (const client of clients) {
        if (client.mobileChannel === 'control' || client.sessionFollowerActive) continue
        if (client.filterSessionId && client.filterSessionId !== String(session.id)) continue
        if (client.readyState === 1) client.send(payload)
      }
    })
    log('session/event listener attached')

    // The Host notification has no payload: readers refetch the task catalog.
    const disposeScheduleChanged = ctx.on('schedule/changed', () => {
      if (clients.size > 0) broadcastSessionMetadataFrame({ kind: 'schedule-changed' })
    })
    const disposeSessionStatus = ctx.on('api-session/status', (sessionId, running) => {
      broadcastSessionMetadataFrame({ kind: 'session-status', sessionId: String(sessionId), running: running === true })
    })
    const disposeSessionAdded = ctx.on('api-session/added', summary => {
      if (summary?.sessionId !== undefined) {
        broadcastSessionMetadataFrame({ kind: 'session-status', sessionId: String(summary.sessionId), running: summary.running === true })
      }
    })
    const disposeSessionRemoved = ctx.on('api-session/removed', sessionId => {
      broadcastSessionMetadataFrame({ kind: 'session-status', sessionId: String(sessionId), running: false })
    })

    const disposePluginsChanged = ctx.on('plugin-manager/changed', (change) => {
      if (clients.size > 0) broadcastSessionMetadataFrame({ kind: 'plugins-changed', reason: change?.reason })
    })
    const disposePluginSettingsChanged = ctx.on('settings/document-updated', (ns, revision) => {
      if (clients.size > 0) broadcastSessionMetadataFrame({ kind: 'plugin-settings-changed', ns, revision })
    })
    const sendPluginInstallEvent = (kind, event) => {
      const owner = pluginInstallOwners.get(event?.requestId)
      if (owner?.readyState === 1) owner.send(stringifyWireFrame({ kind, ...event }))
    }
    const disposePluginInstallState = ctx.on('plugin-manager/install-state', (progress) => {
      sendPluginInstallEvent('plugin-install-state', progress)
    })
    const disposePluginUpdateState = ctx.on('plugin-manager/update-state', progress => sendPluginInstallEvent('plugin-update-state', progress))
    const disposePluginInstallLog = ctx.on('plugin-manager/install-log', (chunk) => {
      if (!chunk?.requestId) return
      const { requestId, jobId, stream, text, exitCode } = chunk
      sendPluginInstallEvent('plugin-install-log', { requestId, jobId, stream, text,
        ...(exitCode === undefined ? {} : { exitCode }) })
    })

    const disposeQuestions = ctx.on('user-questions/request', (request, next) => {
      const sessionId = request?.agent?.id === undefined ? null : String(request.agent.id)
      // 与审批一致：网关开启时登记所有待答提问，让稍后连接或切换会话的设备也能接收重放。
      // 是否向某个连接实时广播仍由 broadcastInteractionFrame 的 sessionId 过滤器决定；
      // startDownstreamQuestion 里保留「没有移动客户端时回退给 WebUI」的语义。
      if (!sessionId || !Array.isArray(request.questions) || !gatewayEnabled) return next()
      const rpcId = crypto.randomUUID()
      return new Promise((resolve, reject) => {
        const requestSignal = request.signal
        const downstreamAbort = new AbortController()
        request.signal = requestSignal
          ? AbortSignal.any([requestSignal, downstreamAbort.signal])
          : downstreamAbort.signal
        const onAbort = () => {
          const pending = pendingQuestions.get(rpcId)
          if (pending) completeQuestion(pending, 'cancel', undefined, 'ASK_ABORTED')
        }
        requestSignal?.addEventListener('abort', onAbort, { once: true })
        const pending = {
          rpcId,
          sessionId,
          questions: request.questions,
          next,
          downstreamAbort,
          resolve,
          reject,
          cleanup: () => requestSignal?.removeEventListener('abort', onAbort),
        }
        pendingQuestions.set(rpcId, pending)
        broadcastInteractionFrame(questionFrameFor(rpcId, pending))
        startDownstreamQuestion(pending)
        log(`question requested: rpcId=${rpcId} session=${sessionId} questions=${request.questions.length}`)
      })
    }, { prepend: true })

    const disposeApprovals = ctx.on('approval/request', (request, next) => {
      const sessionId = request?.agent?.id === undefined ? null : String(request.agent.id)
      // 控制连接重连期间仍登记待审批，桌面端继续处理同一个请求；
      // 若桌面端仍在等待，稍后连接的设备可以重放；无可用答复时保持原有回退行为。
      if (!sessionId || typeof request.toolName !== 'string' || !gatewayEnabled) return next()
      const rpcId = crypto.randomUUID()
      const approvalId = crypto.randomUUID()
      return new Promise((resolve, reject) => {
        const requestSignal = request.signal
        const downstreamAbort = new AbortController()
        request.signal = requestSignal
          ? AbortSignal.any([requestSignal, downstreamAbort.signal])
          : downstreamAbort.signal
        const onAbort = () => {
          const pending = pendingApprovals.get(rpcId)
          if (pending) completeApproval(pending, 'cancelled')
        }
        requestSignal?.addEventListener('abort', onAbort, { once: true })
        const pending = {
          rpcId,
          sessionId,
          approvalId,
          toolName: request.toolName,
          ...(request.callId !== undefined ? { callId: request.callId } : {}),
          ...(request.reason !== undefined ? { reason: request.reason } : {}),
          ...(request.displayReason !== undefined ? { displayReason: request.displayReason } : {}),
          next,
          downstreamAbort,
          resolve,
          reject,
          cleanup: () => requestSignal?.removeEventListener('abort', onAbort),
        }
        pendingApprovals.set(rpcId, pending)
        broadcastInteractionFrame(approvalFrameFor(rpcId, pending))
        startDownstreamApproval(pending)
        // 登记时没有移动客户端：立刻交回 WebUI，避免挂住工具调用。
        if (!hasInteractionClient(sessionId)) fallbackApproval(pending)
        log(`approval requested: rpcId=${rpcId} approvalId=${approvalId} session=${sessionId} tool=${request.toolName}`)
      })
    }, { prepend: true })

    const waitForBackgroundRetry = () => new Promise((resolve) => {
      if (backgroundStreamAbort.signal.aborted) {
        resolve()
        return
      }
      const finish = () => {
        clearTimeout(timer)
        backgroundStreamAbort.signal.removeEventListener('abort', finish)
        resolve()
      }
      const timer = setTimeout(finish, 1_000)
      backgroundStreamAbort.signal.addEventListener('abort', finish, { once: true })
    })

    const installArchivedSessionIds = (value) => {
      if (!Array.isArray(value)) throw new Error('workspace/follow returned invalid archivedSessionIds')
      const next = value.map((sessionId) => String(sessionId))
      if (archivedSessionIds !== null
        && archivedSessionIds.length === next.length
        && archivedSessionIds.every((sessionId, index) => sessionId === next[index])) return
      archivedSessionIds = next
      broadcastSessionMetadataFrame({ kind: 'session-archives', archivedSessionIds: next })
      log(`session archive state forwarded: count=${next.length}`)
    }

    const installPinnedSessionIds = (value) => {
      if (!Array.isArray(value)) throw new Error('workspace/follow returned invalid pinnedSessionIds')
      const next = value.map(String)
      if (pinnedSessionIds?.length === next.length
        && pinnedSessionIds.every((sessionId, index) => sessionId === next[index])) return
      pinnedSessionIds = next
      broadcastSessionMetadataFrame({ kind: 'session-pins', pinnedSessionIds: next })
      log(`session pin state forwarded: count=${next.length}`)
    }

    // DSH rc.1 carries pending messages in the durable inbox projection.
    // session/control no longer emits a separate queues baseline or queue frames.
    const queueItemsFromInbox = (value, endpoint) => {
      if (value == null) return []
      if (typeof value !== 'object' || Array.isArray(value)
        || !Array.isArray(value['next-turn']) || !Array.isArray(value['next-step'])) {
        throw new Error(`${endpoint} returned an invalid inbox projection`)
      }
      const convert = (messages, target) => messages.map((message) => {
        if (!message || typeof message !== 'object' || Array.isArray(message)
          || typeof message.id !== 'string' || !message.id
          || !Array.isArray(message.content)
          || !message.source || typeof message.source.kind !== 'string'
          || (message.source.rpcId !== undefined && typeof message.source.rpcId !== 'string')) {
          throw new Error(`${endpoint} returned an invalid inbox message`)
        }
        const textParts = userMessageTextParts(message.content)
        return {
          id: message.id,
          placement: target === 'next-turn' ? 'queued' : message.source.kind === 'user' ? 'steering' : 'context',
          ...(message.source.rpcId === undefined ? {} : { rpcId: message.source.rpcId }),
          message: { id: message.id, content: message.content, ...(textParts ? { textParts } : {}) },
        }
      })
      return [...convert(value['next-turn'], 'next-turn'), ...convert(value['next-step'], 'next-step')]
    }

    const installSessionQueueBaseline = (projections) => {
      if (!projections || typeof projections !== 'object' || Array.isArray(projections)) {
        throw new Error('session/control baseline returned invalid projections')
      }
      const next = new Map()
      for (const [sessionId, baseline] of Object.entries(projections)) {
        const items = queueItemsFromInbox(baseline?.values?.inbox, 'session/control baseline')
        if (items.length > 0) next.set(sessionId, items)
      }
      sessionQueues = next
      broadcastSessionMetadataFrame({ kind: 'session-queues', queues: Object.fromEntries(next) })
      log(`session queue baseline forwarded: sessions=${next.size}`)
    }

    const installSessionQueue = (sessionIdValue, inboxValue) => {
      const sessionId = typeof sessionIdValue === 'string' && sessionIdValue ? sessionIdValue : null
      if (!sessionId) throw new Error('session/control returned an invalid queue sessionId')
      const items = queueItemsFromInbox(inboxValue, 'session/control inbox')
      if (sessionQueues === null) sessionQueues = new Map()
      if (items.length > 0) sessionQueues.set(sessionId, items)
      else sessionQueues.delete(sessionId)
      broadcastSessionMetadataFrame({ kind: 'session-queue', sessionId, items })
      log(`session queue forwarded: session=${sessionId} items=${items.length}`)
    }

    const projectionKinds = {
      todos: 'tasks-updated', goal: 'goal-updated', turnOutline: 'turn-outline-updated',
      ...TEAM_PROJECTION_KINDS,
    }
    const projectionValues = (values = {}) => Object.fromEntries(
      Object.keys(projectionKinds).map(key => [key, values[key] ?? null]),
    )
    const projectionFrame = (sessionId, key, value, seq) => ({
      kind: projectionKinds[key], sessionId, asOfSeq: seq, [key]: value,
    })
    const broadcastProjection = (sessionId, key, value, seq) => {
      const broadcast = key === 'turnOutline' || Object.hasOwn(TEAM_PROJECTION_KINDS, key)
        ? broadcastSessionMetadataFrame : broadcastInteractionFrame
      broadcast(projectionFrame(sessionId, key, value, seq))
    }

    const installProjectionBaseline = value => {
      if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('invalid projection baseline')
      const next = {}
      for (const [sessionId, baseline] of Object.entries(value)) {
        if (!Number.isSafeInteger(baseline?.asOfSeq) || !baseline.values || typeof baseline.values !== 'object' || Array.isArray(baseline.values)) {
          throw new Error('invalid session projection baseline')
        }
        Object.defineProperty(next, sessionId, { enumerable: true, configurable: true, writable: true,
          value: { asOfSeq: baseline.asOfSeq, values: projectionValues(baseline.values) } })
      }
      const previous = sessionProjectionBaselines
      sessionProjectionBaselines = next
      broadcastSessionMetadataFrame({ kind: 'projection-baseline', projections: next })
      for (const sessionId of new Set([...Object.keys(previous), ...Object.keys(next)])) {
        const baseline = Object.hasOwn(next, sessionId) ? next[sessionId] : null
        for (const key of Object.keys(projectionKinds)) {
          broadcastProjection(sessionId, key, baseline?.values[key] ?? null,
            baseline?.asOfSeq ?? previous[sessionId].asOfSeq)
        }
      }
    }

    const workspaceTask = (async () => {
      while (!backgroundStreamAbort.signal.aborted) {
        try {
          const stream = await api.openWorkspaceStream(backgroundStreamAbort.signal)
          for await (const frame of stream) {
            if (frame?.type === 'baseline' || frame?.type === 'replace') {
              installArchivedSessionIds(frame.value?.archivedSessionIds)
              if (frame.value?.pinnedSessionIds !== undefined) installPinnedSessionIds(frame.value.pinnedSessionIds)
            } else if (frame?.type === 'archived') {
              installArchivedSessionIds(frame.archivedSessionIds)
            } else if (frame?.type === 'pinned') {
              installPinnedSessionIds(frame.pinnedSessionIds)
            }
          }
          if (!backgroundStreamAbort.signal.aborted) log('workspace stream ended; retrying')
        } catch (error) {
          if (!backgroundStreamAbort.signal.aborted) {
            log(`workspace stream failed; retrying: ${error && error.message ? error.message : String(error)}`)
          }
        }
        if (!backgroundStreamAbort.signal.aborted) await waitForBackgroundRetry()
      }
    })()
    void workspaceTask

    const controlTask = (async () => {
      while (!backgroundStreamAbort.signal.aborted) {
        try {
          const stream = await api.openControlStream(backgroundStreamAbort.signal)
          for await (const frame of stream) {
            if (frame?.type === 'baseline') {
              installProjectionBaseline(frame.value?.projections)
              installSessionQueueBaseline(frame.value?.projections)
            } else if (frame?.type === 'projection' && frame.key === 'inbox') {
              installSessionQueue(frame.sessionId, frame.value)
            } else if (frame?.type === 'projection' && Object.hasOwn(projectionKinds, frame.key)) {
              const sessionId = String(frame.sessionId)
              const previous = Object.hasOwn(sessionProjectionBaselines, sessionId) ? sessionProjectionBaselines[sessionId] : null
              const value = frame.value ?? null
              Object.defineProperty(sessionProjectionBaselines, sessionId, { enumerable: true, configurable: true, writable: true,
                value: { asOfSeq: frame.seq, values: { ...projectionValues(previous?.values), [frame.key]: value } } })
              broadcastProjection(sessionId, frame.key, value, frame.seq)
              log(`projection forwarded: key=${frame.key} session=${sessionId} seq=${frame.seq}`)
            }
          }
          if (!backgroundStreamAbort.signal.aborted) log('session control stream ended; retrying')
        } catch (error) {
          if (!backgroundStreamAbort.signal.aborted) {
            log(`session control stream failed; retrying: ${error && error.message ? error.message : String(error)}`)
          }
        }
        if (!backgroundStreamAbort.signal.aborted) await waitForBackgroundRetry()
      }
    })()
    void controlTask
    log('Host waterfall interaction listeners, workspace stream, and session control stream attached')

    ctx.effect(() => () => {
      networkDiagnostics.dispose()
      if (waitTimer) clearTimeout(waitTimer)
      clearInterval(fileTransferExpiryTimer)
      backgroundStreamAbort.abort()

      peer.dispose().catch((error) => {
        log(`Host peer disposal failed: ${error && error.message ? error.message : String(error)}`)
      })
      void rtc.dispose()
      speechInput.dispose()
      networkDiagnostics.dispose()
      // Aborts the host Peer every Remote call speaks for, so 0.2.1 hosts end
      // the plugin's streams immediately instead of at Peer GC.
      api.dispose()
      for (const pending of [...pendingQuestions.values()]) fallbackQuestion(pending)
      for (const pending of [...pendingApprovals.values()]) fallbackApproval(pending)
      fileTransfers.dispose().catch((error) => {
        log(`file download disposal failed: ${error && error.message ? error.message : String(error)}`)
      })
      fileUploads.dispose().catch(error => log(`file upload disposal failed: ${error.message}`))
      disposeUpgrade()
      disposeMgmt()
      disposeEvents()
      disposeScheduleChanged()
      disposeSessionStatus()
      disposeSessionAdded()
      disposeSessionRemoved()
      disposePluginsChanged()
      disposePluginSettingsChanged()
      disposePluginInstallState()
      disposePluginUpdateState()
      disposePluginInstallLog()
      disposeQuestions()
      disposeApprovals()
      if (lanServer) lanServer.close()
      if (lanDisposeLanRetry) lanDisposeLanRetry()
      clearRelayEnsure()
      relayConnector.dispose()
      tunnel.dispose()
      for (const client of clients) {
        client.sessionFollower?.stop()
        client.terminate()
      }
      clients.clear()
      pluginInstallOwners.clear()
      wss.close()
      log('plugin stopped, all sockets closed')
    })
  },
}

/**
 * Redirect the gateway log. The plugin applies `options.logFile` on boot; this
 * setter exists for callers that import `handleQuery` directly (unit tests)
 * and never construct the plugin, so they cannot inherit the shared log path.
 */
function setLogFile(file) {
  if (typeof file !== 'string' || !file.trim()) throw new Error('setLogFile requires a nonempty path')
  if (!path.isAbsolute(file.trim())) throw new Error('setLogFile requires an absolute path')
  logFile = file.trim()
}

export { Config, admitMessage, handleQuery, setLogFile }
export default plugin
