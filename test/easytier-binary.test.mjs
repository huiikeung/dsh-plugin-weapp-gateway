import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { deflateRawSync } from 'node:zlib'
import {
  EASYTIER_VERSION,
  easytierAsset,
  easytierExecutables,
  easytierDownloadUrl,
  extractZipEntries,
  ensureEasytierBinary,
} from '../lib/easytier-bin.mjs'

// 极简 zip 写入器：只覆盖本测试要验证的 store(0) 与 deflate(8) 两种条目。
function buildZip(entries) {
  const locals = []
  const centrals = []
  let offset = 0
  for (const { name, data, deflate = true } of entries) {
    const raw = Buffer.from(data)
    const stored = deflate ? deflateRawSync(raw) : raw
    const method = deflate ? 8 : 0
    const nameBytes = Buffer.from(name, 'utf8')
    const crc = (() => {
      let value = 0xffffffff
      for (const byte of raw) {
        value ^= byte
        for (let bit = 0; bit < 8; bit += 1) value = (value >>> 1) ^ (0xedb88320 & -(value & 1))
      }
      return (value ^ 0xffffffff) >>> 0
    })()
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(method, 8)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(stored.length, 18)
    local.writeUInt32LE(raw.length, 22)
    local.writeUInt16LE(nameBytes.length, 26)
    const localRecord = Buffer.concat([local, nameBytes, stored])
    locals.push(localRecord)
    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE(20, 4)
    central.writeUInt16LE(20, 6)
    central.writeUInt16LE(method, 10)
    central.writeUInt32LE(crc, 16)
    central.writeUInt32LE(stored.length, 20)
    central.writeUInt32LE(raw.length, 24)
    central.writeUInt16LE(nameBytes.length, 28)
    central.writeUInt32LE(offset, 42)
    centrals.push(Buffer.concat([central, nameBytes]))
    offset += localRecord.length
  }
  const centralSize = centrals.reduce((sum, entry) => sum + entry.length, 0)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(0x06054b50, 0)
  eocd.writeUInt16LE(entries.length, 8)
  eocd.writeUInt16LE(entries.length, 10)
  eocd.writeUInt32LE(centralSize, 12)
  eocd.writeUInt32LE(offset, 16)
  return Buffer.concat([...locals, ...centrals, eocd])
}

const CORE = Buffer.concat([Buffer.from([0x4d, 0x5a]), Buffer.from('easy tier core payload', 'utf8')])

test('release 资产名按平台/架构映射', () => {
  assert.equal(easytierAsset('win32', 'x64'), `easytier-windows-x86_64-v${EASYTIER_VERSION}.zip`)
  assert.equal(easytierAsset('win32', 'ia32'), `easytier-windows-i686-v${EASYTIER_VERSION}.zip`)
  assert.equal(easytierAsset('darwin', 'arm64'), `easytier-macos-aarch64-v${EASYTIER_VERSION}.zip`)
  assert.equal(easytierAsset('linux', 'arm64'), `easytier-linux-aarch64-v${EASYTIER_VERSION}.zip`)
  assert.equal(easytierAsset('linux', 'arm'), `easytier-linux-armv7-v${EASYTIER_VERSION}.zip`)
  assert.equal(easytierAsset('aix', 'ppc64'), '')
  assert.deepEqual(easytierExecutables('win32'), { core: 'easytier-core.exe', cli: 'easytier-cli.exe' })
  assert.deepEqual(easytierExecutables('linux'), { core: 'easytier-core', cli: 'easytier-cli' })
})

test('下载地址默认走 GitHub Releases，也可改成镜像前缀', () => {
  assert.equal(
    easytierDownloadUrl('easytier-windows-x86_64-v2.6.4.zip'),
    `https://github.com/EasyTier/EasyTier/releases/download/v${EASYTIER_VERSION}/easytier-windows-x86_64-v2.6.4.zip`,
  )
  assert.equal(
    easytierDownloadUrl('x.zip', { baseUrl: 'https://mirror.example.com/easytier/' }),
    'https://mirror.example.com/easytier/x.zip',
  )
})

test('zip 解包支持 store 与 deflate，可取指定条目或全部条目', () => {
  const archive = buildZip([
    { name: 'easytier-windows-x86_64/', data: '' },
    { name: 'easytier-windows-x86_64/easytier-core.exe', data: CORE },
    { name: 'easytier-windows-x86_64/easytier-cli.exe', data: Buffer.from('cli-binary'), deflate: false },
    { name: 'easytier-windows-x86_64/wintun.dll', data: Buffer.from('dll') },
  ])
  const selected = extractZipEntries(archive, ['easytier-core.exe', 'easytier-cli.exe'])
  assert.deepEqual([...selected.keys()].sort(), ['easytier-cli.exe', 'easytier-core.exe'])
  assert.deepEqual(selected.get('easytier-core.exe'), CORE)
  assert.equal(selected.get('easytier-cli.exe').toString('utf8'), 'cli-binary')
  const all = extractZipEntries(archive, null)
  assert.deepEqual([...all.keys()].sort(), ['easytier-cli.exe', 'easytier-core.exe', 'wintun.dll'])
  assert.equal(all.get('wintun.dll').toString('utf8'), 'dll')
  assert.throws(() => extractZipEntries(Buffer.from('not a zip at all, really'), ['x']), /not a zip/)
})

test('首次下载校验摘要并落盘，第二次直接复用缓存', async () => {
  const archive = buildZip([
    { name: 'easytier-linux-x86_64/easytier-core', data: CORE },
    { name: 'easytier-linux-x86_64/easytier-cli', data: Buffer.from('cli') },
  ])
  // Linux 包没有动态库；Windows 包的 wintun.dll / Packet.dll 由下面单独的用例覆盖。
  const digest = crypto.createHash('sha256').update(archive).digest('hex')
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'et-bin-test-'))
  let downloads = 0
  const fetchImpl = async () => {
    downloads += 1
    return new Response(archive, { status: 200, headers: { 'content-length': String(archive.length) } })
  }
  const first = await ensureEasytierBinary({
    cacheDir, platform: 'linux', arch: 'x64', fetchImpl,
    digests: { [`easytier-linux-x86_64-v${EASYTIER_VERSION}.zip`]: digest },
  })
  assert.equal(first.downloaded, true)
  assert.equal(fs.readFileSync(first.core).subarray(0, 2).toString('hex'), '4d5a')
  assert.equal(fs.readFileSync(first.cli, 'utf8'), 'cli')
  const second = await ensureEasytierBinary({
    cacheDir, platform: 'linux', arch: 'x64',
    fetchImpl: async () => { throw new Error('cache must be reused') },
    digests: { [`easytier-linux-x86_64-v${EASYTIER_VERSION}.zip`]: digest },
  })
  assert.equal(second.downloaded, false)
  assert.equal(downloads, 1)
  fs.rmSync(cacheDir, { recursive: true, force: true })
})

test('摘要不匹配时拒绝落盘', async () => {
  const archive = buildZip([{ name: 'pkg/easytier-core', data: CORE }])
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'et-bin-test-'))
  await assert.rejects(
    ensureEasytierBinary({
      cacheDir, platform: 'linux', arch: 'x64',
      fetchImpl: async () => new Response(archive, { status: 200 }),
      digests: { [`easytier-linux-x86_64-v${EASYTIER_VERSION}.zip`]: 'a'.repeat(64) },
    }),
    /checksum mismatch/,
  )
  assert.equal(fs.readdirSync(cacheDir).some((name) => name.endsWith('easytier-core')), false)
  fs.rmSync(cacheDir, { recursive: true, force: true })
})

test('下载失败与缺少可执行文件都给出可读错误', async () => {
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'et-bin-test-'))
  const digest = crypto.createHash('sha256').update(buildZip([{ name: 'pkg/readme.txt', data: Buffer.from('x') }])).digest('hex')
  const emptyArchive = buildZip([{ name: 'pkg/readme.txt', data: Buffer.from('x') }])
  await assert.rejects(
    ensureEasytierBinary({
      cacheDir, platform: 'linux', arch: 'x64',
      fetchImpl: async () => new Response(emptyArchive, { status: 200 }),
      digests: { [`easytier-linux-x86_64-v${EASYTIER_VERSION}.zip`]: digest },
    }),
    /no easytier-core/,
  )
  await assert.rejects(
    ensureEasytierBinary({
      cacheDir, platform: 'plan9', arch: 'x64',
      fetchImpl: async () => { throw new Error('must not download') },
      digests: {},
    }),
    /no release build/,
  )
  await assert.rejects(
    ensureEasytierBinary({
      cacheDir, platform: 'linux', arch: 'x64',
      fetchImpl: async () => new Response('nope', { status: 404 }),
      digests: { [`easytier-linux-x86_64-v${EASYTIER_VERSION}.zip`]: 'b'.repeat(64) },
    }),
    /HTTP 404/,
  )
  fs.rmSync(cacheDir, { recursive: true, force: true })
})

test('Windows 包把 wintun.dll / Packet.dll 一起解压，并跳过 easytier-web 二进制', async () => {
  const archive = buildZip([
    { name: 'easytier-windows-x86_64/easytier-core.exe', data: CORE },
    { name: 'easytier-windows-x86_64/easytier-cli.exe', data: Buffer.from('cli') },
    { name: 'easytier-windows-x86_64/wintun.dll', data: Buffer.from('wintun') },
    { name: 'easytier-windows-x86_64/Packet.dll', data: Buffer.from('packet') },
    { name: 'easytier-windows-x86_64/WinDivert64.sys', data: Buffer.from('driver') },
    { name: 'easytier-windows-x86_64/easytier-web.exe', data: Buffer.from('web') },
  ])
  const digest = crypto.createHash('sha256').update(archive).digest('hex')
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'et-bin-test-'))
  const result = await ensureEasytierBinary({
    cacheDir, platform: 'win32', arch: 'x64',
    fetchImpl: async () => new Response(archive, { status: 200 }),
    digests: { [`easytier-windows-x86_64-v${EASYTIER_VERSION}.zip`]: digest },
  })
  const dir = path.dirname(result.core)
  for (const name of ['wintun.dll', 'Packet.dll', 'WinDivert64.sys']) {
    assert.ok(fs.existsSync(path.join(dir, name)), name)
  }
  assert.equal(fs.existsSync(path.join(dir, 'easytier-web.exe')), false)
  // 缓存缺动态库时必须重新下载，否则 easytier-core 会 STATUS_DLL_NOT_FOUND。
  fs.rmSync(path.join(dir, 'wintun.dll'))
  let downloads = 0
  await ensureEasytierBinary({
    cacheDir, platform: 'win32', arch: 'x64',
    fetchImpl: async () => { downloads += 1; return new Response(archive, { status: 200 }) },
    digests: { [`easytier-windows-x86_64-v${EASYTIER_VERSION}.zip`]: digest },
  })
  assert.equal(downloads, 1)
  assert.ok(fs.existsSync(path.join(dir, 'wintun.dll')))
  fs.rmSync(cacheDir, { recursive: true, force: true })
})