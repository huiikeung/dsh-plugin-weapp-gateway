// 设备显示名回退：手机 App 正常会通过 `X-DSH-Device-Name`（base64）或
// `dsh-device-name.<base64url>` 子协议上报真实名称；旧版本 App / 中继路径可能没有，
// 这时用客户端类型、UA、连接器上报的 platform 给出可读的占位名，避免「可信设备」
// 里一排「未命名设备」。

export const DEFAULT_DEVICE_NAME = '未命名设备'

/** 只有从未命名过的设备才接受自动回退名，避免覆盖用户/App 明确设置的名字。 */
export function isDefaultDeviceName(name) {
  return typeof name !== 'string' || name.trim() === '' || name.trim() === DEFAULT_DEVICE_NAME
}

/** 客户端类型（X-DSH-Client-Type）→ 显示名。 */
export function deviceNameFromClientType(value) {
  if (typeof value !== 'string') return undefined
  const kind = value.trim().toLowerCase()
  if (!kind) return undefined
  if (kind === 'ascf' || kind === 'harmonyos' || kind === 'harmony') return '鸿蒙设备'
  if (kind === 'wechat' || kind === 'miniprogram' || kind === 'mini-program') return '微信小程序'
  if (kind === 'ios') return 'iPhone'
  if (kind === 'android') return 'Android 手机'
  return undefined
}

/** User-Agent 兜底：原生 App 的默认 UA 通常只含平台家族，不含具体机型。 */
export function deviceNameFromUserAgent(value) {
  if (typeof value !== 'string' || !value.trim()) return undefined
  const ua = value.toLowerCase()
  if (ua.includes('ipad')) return 'iPad'
  if (ua.includes('iphone') || ua.includes('ipod')) return 'iPhone'
  if (ua.includes('harmonyos') || ua.includes('openharmony') || ua.includes('arkweb')) return '鸿蒙设备'
  if (ua.includes('android')) return 'Android 手机'
  if (ua.includes('micromessenger') || ua.includes('miniprogram')) return '微信小程序'
  return undefined
}

/** 手机连接器上报的 platform → 显示名。 */
export function deviceNameFromPlatform(value) {
  if (typeof value !== 'string') return undefined
  const platform = value.trim().toLowerCase()
  if (platform === 'ios') return 'iPhone'
  if (platform === 'android') return 'Android 手机'
  if (platform === 'harmonyos') return '鸿蒙设备'
  return undefined
}

/**
 * 按优先级选择一个回退显示名；App 明确上报的名称不走这里。
 * @param {{ clientType?: string, userAgent?: string, platform?: string }} input
 * @returns {string|undefined}
 */
export function fallbackDeviceName({ clientType, userAgent, platform } = {}) {
  return deviceNameFromClientType(clientType)
    || deviceNameFromUserAgent(userAgent)
    || deviceNameFromPlatform(platform)
}
