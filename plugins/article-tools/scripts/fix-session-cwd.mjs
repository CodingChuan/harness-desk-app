/**
 * 修复会话工作目录的尾随空格(治本"子代理未分组")。
 *
 * 背景:主会话的持久化 cwd 是历史遗留的带空格路径
 *   /Users/.../workshop/harness-plugin (注意结尾空格),
 * 子代理创建时原样继承该 cwd(childSessionMeta 复制 parentHeader.cwd),
 * 导致与修正后的工作区路径不匹配,在会话列表中显示为"未分组"。
 *
 * 本脚本(会话空闲时运行,例如刚跑完任务):
 *   1. 备份会话 JSONL 与 projcache;
 *   2. 逐 zstd 帧解压 JSONL,修正第一行 header.cwd(去掉尾随空格),
 *      按 DSH 格式重压(第一帧恰好一行 header、带校验和),原子替换文件;
 *   3. 同步修正 session_projcache.json 的 identity.cwd;
 *   4. 通过 launchctl kickstart -k 重启 dsh web 使新 header 生效。
 *
 * 用法(终端):
 *   "/Users/mengchuancao/Library/Application Support/DeepSeek Harness/node/bin/node" \
 *     /Users/mengchuancao/Documents/workshop/harness-plugin/scripts/fix-session-cwd.mjs [会话ID]
 * 默认会话: session-5133f409-2f9f-4202-b5a4-7b28d9da8cc9
 */
import { execFileSync } from 'node:child_process'
import { constants, zstdCompressSync, zstdDecompressSync } from 'node:zlib'
import { existsSync, readFileSync, writeFileSync, copyFileSync, renameSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'

const SESSION_ID = process.argv[2] ?? 'session-5133f409-2f9f-4202-b5a4-7b28d9da8cc9'
const CHECKSUM_OPTIONS = { params: { [constants.ZSTD_c_checksumFlag]: 1 } }

const dshHome = process.env.DSH_HOME ?? join(homedir(), '.dsh')
const projectDirName = '--Users-mengchuancao-Documents-workshop-harness-plugin~0020--'
const jsonlPath = join(dshHome, 'sessions', projectDirName, SESSION_ID, 'session.jsonl.zstd')
const projcachePath = join(dshHome, 'storages', 'session_projcache.json')

const log = (...args) => console.log('[fix-cwd]', ...args)
const fail = (msg) => { console.error('[fix-cwd][error]', msg); process.exit(1) }

// ── 最小 zstd 帧扫描(node:zlib 同步 API 一次只解一帧,需先定位帧边界)──────
const ZSTD_MAGIC = 0xFD2FB528
function scanFrames(buffer) {
  const frames = []
  let offset = 0
  while (offset < buffer.length) {
    const start = offset
    if (buffer.length - offset < 4) throw new Error('截断的帧头')
    if (buffer.readUInt32LE(offset) !== ZSTD_MAGIC) {
      throw new Error(`非 zstd 帧魔数 @${offset}`)
    }
    offset += 4
    const descriptor = buffer.readUInt8(offset)
    offset += 1
    if ((descriptor & 0x18) !== 0) throw new Error('保留位被置位')
    const contentSizeFlag = descriptor >>> 6
    const singleSegment = (descriptor & 0x20) !== 0
    const checksum = (descriptor & 0x04) !== 0
    const dictionaryFlag = descriptor & 0x03
    const dictionaryBytes = dictionaryFlag === 3 ? 4 : dictionaryFlag
    const contentSizeBytes = contentSizeFlag === 0
      ? (singleSegment ? 1 : 0)
      : 1 << contentSizeFlag
    offset += (singleSegment ? 0 : 1) + dictionaryBytes + contentSizeBytes
    for (;;) {
      if (buffer.length - offset < 3) throw new Error('截断的块头')
      const blockHeader = buffer.readUIntLE(offset, 3)
      offset += 3
      const lastBlock = (blockHeader & 1) !== 0
      const blockType = (blockHeader >>> 1) & 0x03
      const blockSize = blockHeader >>> 3
      if (blockType === 0x03) throw new Error('保留块类型')
      const payloadBytes = blockType === 0x01 ? 1 : blockSize
      if (buffer.length - offset < payloadBytes) throw new Error('截断的块负载')
      offset += payloadBytes
      if (lastBlock) break
    }
    if (checksum) offset += 4
    frames.push({ start, end: offset })
  }
  return frames
}

// ── 1. 备份 ────────────────────────────────────────────────────────────────
if (!existsSync(jsonlPath)) fail(`会话文件不存在: ${jsonlPath}`)
copyFileSync(jsonlPath, `${jsonlPath}.bak-${Date.now()}`)
log('已备份 JSONL')

// ── 2. 修正 JSONL header.cwd(原子替换)─────────────────────────────────────
const compressed = readFileSync(jsonlPath)
const frames = scanFrames(compressed)
log(`扫描到 ${frames.length} 个 zstd 帧`)
if (frames.length === 0) fail('文件中没有完整帧')

const plaintexts = frames.map(frame => zstdDecompressSync(compressed.subarray(frame.start, frame.end)))
let header
let rest
{
  const first = plaintexts[0].toString('utf8')
  const newline = first.indexOf('\n')
  if (newline < 0) fail('第一帧不是完整的 header 行')
  header = JSON.parse(first.slice(0, newline))
  // 其余帧内容原样拼接(第一帧通常恰好只有 header 一行,slice 后为空)
  rest = [first.slice(newline + 1), ...plaintexts.slice(1).map(b => b.toString('utf8'))].join('')
}
const oldCwd = header?.cwd
if (typeof oldCwd !== 'string') {
  fail(`header.cwd 缺失: ${JSON.stringify(header ?? null).slice(0, 300)}`)
}
const newCwd = oldCwd.replace(/[ \t]+$/u, '')
log(`header.cwd: ${JSON.stringify(oldCwd)} -> ${JSON.stringify(newCwd)}`)
if (newCwd !== oldCwd) {
  header.cwd = newCwd
} else {
  log('cwd 无尾随空格,无需修改(仍会重建文件)')
}

// 重建:第一帧 = 恰好一行 header;其余事件合并为第二帧(读取器逐帧解压,帧数不限)
const frame1 = zstdCompressSync(Buffer.from(JSON.stringify(header) + '\n', 'utf8'), CHECKSUM_OPTIONS)
const frame2 = zstdCompressSync(Buffer.from(rest, 'utf8'), CHECKSUM_OPTIONS)
const tmpPath = `${jsonlPath}.tmp-${Date.now()}`
writeFileSync(tmpPath, Buffer.concat([frame1, frame2]))
renameSync(tmpPath, jsonlPath) // 原子替换:进程只会读到旧或新的完整文件
log('JSONL 已原子替换(2 帧:header + events)')

// ── 3. 修正 projcache ──────────────────────────────────────────────────────
if (existsSync(projcachePath)) {
  copyFileSync(projcachePath, `${projcachePath}.bak-${Date.now()}`)
  const cache = JSON.parse(readFileSync(projcachePath, 'utf8'))
  const identity = cache?.tables?.sessions?.[SESSION_ID]?.identity
  if (identity && typeof identity.cwd === 'string') {
    identity.cwd = identity.cwd.replace(/[ \t]+$/u, '')
    writeFileSync(projcachePath, JSON.stringify(cache, null, 2) + '\n', 'utf8')
    log('session_projcache.json 的 identity.cwd 已修正')
  } else {
    log('projcache 中无该会话 identity,跳过')
  }
}

// ── 4. 重启 dsh web 使新 header 生效 ───────────────────────────────────────
const uid = process.getuid?.()
const LABEL = uid === undefined ? undefined : `gui/${uid}/ai.deepseek.harness.web`
if (LABEL !== undefined) {
  try {
    execFileSync('launchctl', ['print', LABEL], { stdio: 'pipe' })
    log(`重启 dsh web(${LABEL})…`)
    execFileSync('launchctl', ['kickstart', '-k', LABEL], { stdio: 'pipe' })
    log('已重启;浏览器刷新 http://127.0.0.1:3080 查看分组效果')
  } catch (error) {
    log(`自动重启失败: ${error.message}`)
    log('手动重启: launchctl kickstart -k gui/$(id -u)/ai.deepseek.harness.web')
  }
} else {
  log('非 macOS,请手动重启 dsh web 后刷新浏览器')
}

log('完成!之后新任务的子代理将继承无空格 cwd,自动归入 harness-plugin 工作区。')
