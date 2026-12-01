// EasyTier 核心二进制获取：固定版本 + sha256 校验 + 私有缓存。
//
// 与 cloudflared-binary.mjs 同一套路：插件不把 30MB 的 Rust 二进制打进 npm 包，
// 首次需要时从 GitHub Releases 下载固定版本，校验通过后放进 DSH 私有缓存目录。
// 用户可以填 easytierCorePath 指向自己安装的 easytier-core（离线 / 内网场景）。
import fs from 'node:fs/promises'
import path from 'node:path'
import crypto from 'node:crypto'
import { inflateRawSync } from 'node:zlib'

export const EASYTIER_VERSION = '2.7.1'
// 单个 release 压缩包上限：当前 windows 包约 32MB，留足余量。
const MAX_ASSET_BYTES = 80 * 1024 * 1024

// 版本说明：v2.7.1 在 GitHub 上标记为 pre-release（最新正式版仍是 v2.6.4），
// 这里跟着手机端 Rust 引擎一起用 2.7.1，保证两端内核版本一致。
// 摘要取自 v2.7.1 release 的 asset digest 字段。
// 摘要对不上就不落盘，避免拿到被篡改或被中间层替换的二进制。
const RELEASE_DIGESTS = Object.freeze({
  'easytier-windows-x86_64-v2.7.1.zip': '6279ce18906f345345780b2f0c507125fcae861a54c45cc62efe58d5312de46b',
  'easytier-windows-arm64-v2.7.1.zip': '5f6f72024df93c17fa98719569b769298cb72cf528e74378f343ac4d136a4003',
  'easytier-windows-i686-v2.7.1.zip': 'b393602e6ca268cf91b8f533c836a7c0eeec7b4a86e6968ddb3fb29f65de5157',
  'easytier-macos-aarch64-v2.7.1.zip': '3a1f660237de475cba4a9644b95e04469c4f78c617c9a68e9cd7f41d9706f94d',
  'easytier-macos-x86_64-v2.7.1.zip': '26693f4aa684b4420c04dccfe282120df670dcb1100ead4ad82fe09c1a93ce15',
  'easytier-linux-x86_64-v2.7.1.zip': '8dc4f8576c7a4978c1f000630014b75ec88d172f6cb10935e72092ddd5ec7a9a',
  'easytier-linux-aarch64-v2.7.1.zip': '7f4d78aefe7437d7f213089ac7184988665e9c4d1ff163b8ad08637c1c88bb0a',
  'easytier-linux-armv7-v2.7.1.zip': '84db12266f6256eecbf5274a298f8012cda07415226f65189292db82d6d7176b',
  'easytier-linux-riscv64-v2.7.1.zip': '65ae7eccfd19e368aaa1919c6e670763769981fb2a4a9e58f38ea2474eb6a392',
  'easytier-linux-ppc64le-v2.7.1.zip': '6d97c67ca35bdbcfe39efb3badfe64b9e1c76906417edbbcbb5bbdbc48e82dc6',
})

const ARCH_ALIASES = Object.freeze({ x64: 'x86_64', ia32: 'i686', arm64: 'aarch64' })

/** 平台/架构 → release 里的 zip 名称；不支持的组合返回空字符串。 */
export function easytierAsset(platform = process.platform, arch = process.arch) {
  const variant = ARCH_ALIASES[arch] || arch
  const table = {
    'win32/x86_64': 'easytier-windows-x86_64',
    'win32/aarch64': 'easytier-windows-arm64',
    'win32/i686': 'easytier-windows-i686',
    'darwin/aarch64': 'easytier-macos-aarch64',
    'darwin/x86_64': 'easytier-macos-x86_64',
    'linux/x86_64': 'easytier-linux-x86_64',
    'linux/aarch64': 'easytier-linux-aarch64',
    'linux/arm': 'easytier-linux-armv7',
    'linux/armv7': 'easytier-linux-armv7',
    'linux/riscv64': 'easytier-linux-riscv64',
    'linux/ppc64le': 'easytier-linux-ppc64le',
  }
  const base = table[`${platform}/${variant}`]
  return base ? `${base}-v${EASYTIER_VERSION}.zip` : ''
}

/** 压缩包内的可执行文件名（zip 里带 .exe 后缀，其它平台不带）。 */
export function easytierExecutables(platform = process.platform) {
  const suffix = platform === 'win32' ? '.exe' : ''
  return { core: `easytier-core${suffix}`, cli: `easytier-cli${suffix}` }
}

/** 从下载地址得到 easytier-core 的指纹（仅用于面板/诊断展示）。 */
export function easytierDownloadUrl(asset, { version = EASYTIER_VERSION, baseUrl = '' } = {}) {
  const base = String(baseUrl || '').trim().replace(/\/+$/, '')
  if (base) return `${base}/${asset}`
  return `https://github.com/EasyTier/EasyTier/releases/download/v${version}/${asset}`
}

function findEndOfCentralDirectory(archive) {
  const stop = Math.max(0, archive.length - 22 - 0xffff)
  for (let offset = archive.length - 22; offset >= stop; offset -= 1) {
    if (archive.readUInt32LE(offset) === 0x06054b50) return offset
  }
  return -1
}

/**
 * 极简 zip 读取：只支持 store(0) 与 deflate(8)，够用且无依赖。
 * onEntry(name, data, baseName) 拿到的是原始文件名（大小写保持）。
 */
function forEachZipEntry(archive, onEntry) {
  if (!Buffer.isBuffer(archive) || archive.length < 22) throw new Error('EasyTier archive is not a zip file')
  const eocd = findEndOfCentralDirectory(archive)
  if (eocd < 0) throw new Error('EasyTier archive is not a zip file')
  const total = archive.readUInt16LE(eocd + 10)
  let offset = archive.readUInt32LE(eocd + 16)
  for (let index = 0; index < total; index += 1) {
    if (offset + 46 > archive.length || archive.readUInt32LE(offset) !== 0x02014b50) {
      throw new Error('EasyTier archive has a corrupt central directory')
    }
    const method = archive.readUInt16LE(offset + 10)
    const compressedSize = archive.readUInt32LE(offset + 20)
    const nameLength = archive.readUInt16LE(offset + 28)
    const extraLength = archive.readUInt16LE(offset + 30)
    const commentLength = archive.readUInt16LE(offset + 32)
    const localOffset = archive.readUInt32LE(offset + 42)
    const name = archive.toString('utf8', offset + 46, offset + 46 + nameLength)
    offset += 46 + nameLength + extraLength + commentLength
    if (!name || name.endsWith('/')) continue
    if (localOffset + 30 > archive.length || archive.readUInt32LE(localOffset) !== 0x04034b50) {
      throw new Error('EasyTier archive has a corrupt local file header')
    }
    const localNameLength = archive.readUInt16LE(localOffset + 26)
    const localExtraLength = archive.readUInt16LE(localOffset + 28)
    const start = localOffset + 30 + localNameLength + localExtraLength
    const raw = archive.subarray(start, start + compressedSize)
    let data
    if (method === 0) data = Buffer.from(raw)
    else if (method === 8) data = inflateRawSync(raw)
    else throw new Error(`EasyTier archive uses an unsupported compression method (${method})`)
    onEntry(name, data, name.slice(name.lastIndexOf('/') + 1))
  }
}

/** 取全部文件条目（保留原始大小写），返回 [{ name, base, data }]。 */
export function extractZipFileList(archive) {
  const files = []
  forEachZipEntry(archive, (name, data, base) => { files.push({ name, base, data }) })
  return files
}

/**
 * 取出指定 basename 的条目（大小写不敏感，键为小写 basename）；
 * wantedNames 为 null 时取出全部条目。
 */
export function extractZipEntries(archive, wantedNames) {
  // wantedNames === null 表示取出压缩包里的全部文件条目（EasyTier 的 Windows 包把
  // wintun.dll / Packet.dll 放在可执行文件旁边，缺了它们 easytier-core 根本起不来）。
  const wanted = wantedNames === null ? null : new Set((wantedNames || []).map((name) => String(name).toLowerCase()))
  const found = new Map()
  forEachZipEntry(archive, (name, data, base) => {
    const key = base.toLowerCase()
    if (wanted !== null && !wanted.has(key)) return
    if (found.has(key)) return
    found.set(key, data)
  })
  return found
}

async function readBounded(response, limit) {
  if (!response.ok) throw new Error(`EasyTier download returned HTTP ${response.status}`)
  const length = Number(response.headers.get('content-length'))
  if (Number.isFinite(length) && length > limit) throw new Error('EasyTier download exceeds the size limit')
  const chunks = []
  let size = 0
  for await (const chunk of response.body) {
    size += chunk.length
    if (size > limit) throw new Error('EasyTier download exceeds the size limit')
    chunks.push(Buffer.from(chunk))
  }
  return Buffer.concat(chunks, size)
}

async function exists(file) {
  try {
    await fs.access(file)
    return true
  } catch {
    return false
  }
}

async function writeExecutable(file, data) {
  const tmp = `${file}.${process.pid}.tmp`
  await fs.writeFile(tmp, data, { mode: 0o700 })
  await fs.chmod(tmp, 0o700)
  await fs.rename(tmp, file)
}

/**
 * 保证本地有一份可执行的 easytier-core（以及可选的 easytier-cli）。
 * 返回 { core, cli, dir, downloaded }；cli 缺失时为空字符串。
 */
export async function ensureEasytierBinary({
  cacheDir,
  platform = process.platform,
  arch = process.arch,
  version = EASYTIER_VERSION,
  baseUrl = '',
  fetchImpl = fetch,
  digests = RELEASE_DIGESTS,
  log = () => {},
} = {}) {
  if (!cacheDir) throw new Error('ensureEasytierBinary requires a cache directory')
  const asset = easytierAsset(platform, arch)
  if (!asset) throw new Error(`EasyTier has no release build for ${platform}/${arch}; set easytierCorePath to a local easytier-core`)
  const expectedDigest = digests[asset]
  if (!/^[0-9a-f]{64}$/.test(String(expectedDigest || ''))) throw new Error('EasyTier release has no verifiable digest for this platform')
  const executables = easytierExecutables(platform)
  const dir = path.join(cacheDir, `v${version}-${platform}-${arch}`)
  const core = path.join(dir, executables.core)
  const cli = path.join(dir, executables.cli)
  await fs.mkdir(dir, { recursive: true, mode: 0o700 })
  // Windows 包必须连同 wintun.dll / Packet.dll 一起落盘：只拷 exe 会在启动时报
  // STATUS_DLL_NOT_FOUND（0xC0000135）。缓存也要按这条规则复核，旧缓存自动重下。
  const supportFiles = platform === 'win32' ? ['wintun.dll', 'Packet.dll'] : []
  const supportReady = async () => {
    for (const name of supportFiles) {
      if (!await exists(path.join(dir, name))) return false
    }
    return true
  }
  if (await exists(core) && await supportReady()) {
    return { core, cli: await exists(cli) ? cli : '', dir, downloaded: false, asset, digest: expectedDigest }
  }

  const url = easytierDownloadUrl(asset, { version, baseUrl })
  log(`easytier: downloading ${url}`)
  const response = await fetchImpl(url, {
    headers: { 'User-Agent': 'dsh-mobile-gateway' },
    signal: AbortSignal.timeout(300_000),
  })
  const archive = await readBounded(response, MAX_ASSET_BYTES)
  const actual = crypto.createHash('sha256').update(archive).digest('hex')
  if (actual !== expectedDigest) throw new Error('EasyTier archive checksum mismatch')
  const files = extractZipFileList(archive)
  const byBase = new Map(files.map((file) => [file.base.toLowerCase(), file]))
  const coreFile = byBase.get(executables.core.toLowerCase())
  if (!coreFile || coreFile.data.length === 0) throw new Error('EasyTier archive contains no easytier-core executable')
  await writeExecutable(core, coreFile.data)
  const cliFile = byBase.get(executables.cli.toLowerCase())
  if (cliFile && cliFile.data.length > 0) await writeExecutable(cli, cliFile.data)
  // 随包动态库/驱动（wintun.dll、Packet.dll、WinDivert64.sys）必须与 core 同目录，
  // 否则 easytier-core 启动即 STATUS_DLL_NOT_FOUND；文件名保持原样大小写。
  // easytier-web* 是配置服务器，与本插件无关，跳过以省磁盘。
  for (const file of files) {
    const base = file.base.toLowerCase()
    if (base === executables.core.toLowerCase() || base === executables.cli.toLowerCase()) continue
    if (base.startsWith('easytier-web')) continue
    await fs.writeFile(path.join(dir, file.base), file.data, { mode: 0o600 })
  }
  try {
    await fs.writeFile(path.join(dir, '.verified'), `${asset} sha256:${expectedDigest}\n`, { mode: 0o600 })
  } catch (error) { /* 指纹文件只是留痕，写不进去不影响使用 */ }
  log(`easytier: core ready at ${core}`)
  return {
    core,
    cli: cliFile && cliFile.data.length > 0 ? cli : '',
    dir,
    downloaded: true,
    asset,
    digest: expectedDigest,
  }
}