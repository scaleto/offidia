// ---- ZIP: 직접 만든 가벼운 읽기·쓰기 (내보내기·가져오기용) -----------------------------------
// 쓰기: 저장(store) 또는 CompressionStream('deflate-raw'), CRC32 직접 계산, 이름은 UTF-8.
// 읽기: 중앙 디렉터리 파싱(ZIP64 포함), DecompressionStream('deflate-raw'), zip 안의 zip(노션의 Part 분할).
const CRC_TABLE = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0 }
  return t
})()
function crc32(u8) {
  let c = 0xffffffff
  for (let i = 0; i < u8.length; i++) c = CRC_TABLE[(c ^ u8[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
const utf8 = (s) => new TextEncoder().encode(s)
const streamOk = (name) => { try { return typeof window[name] === 'function' && !!new window[name]('deflate-raw') } catch { return false } }
async function pipeBytes(u8, stream, maxBytes = 128 * 1024 * 1024) {
  const rd = new Blob([u8]).stream().pipeThrough(stream).getReader()
  const chunks = []
  let total = 0
  try {
    for (;;) {
      const { done, value } = await rd.read()
      if (done) break
      total += value.byteLength
      if (total > maxBytes) { await rd.cancel(); throw new Error(tt('압축 파일 크기가 허용 한도를 넘었습니다')) }
      chunks.push(value)
    }
  } finally { try { rd.releaseLock() } catch {} }
  const out = new Uint8Array(total)
  let off = 0
  for (const c of chunks) { out.set(c, off); off += c.byteLength }
  return out
}
/** files: [{ name: 'a/b.md', data: 문자열 | Uint8Array }] → zip Blob */
async function zipBuild(files) {
  const parts = [], central = []
  const now = new Date(), deflate = streamOk('CompressionStream')
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)
  const date = ((Math.max(1980, now.getFullYear()) - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()
  let offset = 0
  for (const f of files) {
    const name = utf8(f.name), raw = typeof f.data === 'string' ? utf8(f.data) : f.data
    let body = raw, method = 0
    if (deflate && raw.length > 64 && !/\.(png|jpe?g|gif|webp|avif|zip)$/i.test(f.name)) {
      try { const z = await pipeBytes(raw, new CompressionStream('deflate-raw')); if (z.length < raw.length) { body = z; method = 8 } } catch { /* 저장 방식으로 */ }
    }
    const crc = crc32(raw)
    const lh = new DataView(new ArrayBuffer(30))
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, method, true)
    lh.setUint16(10, time, true); lh.setUint16(12, date, true); lh.setUint32(14, crc, true)
    lh.setUint32(18, body.length, true); lh.setUint32(22, raw.length, true); lh.setUint16(26, name.length, true)
    const ch = new DataView(new ArrayBuffer(46))
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, method, true)
    ch.setUint16(12, time, true); ch.setUint16(14, date, true); ch.setUint32(16, crc, true)
    ch.setUint32(20, body.length, true); ch.setUint32(24, raw.length, true); ch.setUint16(28, name.length, true); ch.setUint32(42, offset, true)
    parts.push(lh.buffer, name, body)
    central.push(ch.buffer, name)
    offset += 30 + name.length + body.length
  }
  const cdSize = central.reduce((n, x) => n + x.byteLength, 0)
  const end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true)
  end.setUint32(12, cdSize, true); end.setUint32(16, offset, true)
  return new Blob([...parts, ...central, end.buffer], { type: 'application/zip' })
}
/** zip 바이트 → [{ name, size, bytes(): Promise<Uint8Array> }] (폴더 항목은 뺀다) */
function zipCleanPath(raw) {
  return str(raw).replace(/[\u0000-\u001f\u007f]/g, '').replace(/\\/g, '/').split('/').filter((s) => s && s !== '.' && s !== '..' && !/^[a-z]:$/i.test(s)).join('/')
}
function zipRead(u8, maxBytes = 128 * 1024 * 1024) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength)
  let e = -1
  for (let i = u8.length - 22, stop = Math.max(0, u8.length - 22 - 65535); i >= stop; i--) if (dv.getUint32(i, true) === 0x06054b50) { e = i; break }
  if (e < 0) throw new Error(tt('zip 파일이 아닙니다'))
  let count = dv.getUint16(e + 10, true), cd = dv.getUint32(e + 16, true)
  const big = (at) => Number(dv.getBigUint64(at, true))
  if ((count === 0xffff || cd === 0xffffffff) && e >= 20 && dv.getUint32(e - 20, true) === 0x07064b50) {
    const z = big(e - 12)
    if (Number.isSafeInteger(z) && z >= 0 && z + 56 <= u8.length && dv.getUint32(z, true) === 0x06064b50) { count = big(z + 32); cd = big(z + 48) }
  }
  if (!Number.isSafeInteger(count) || count < 0 || count > 50000 || !Number.isSafeInteger(cd) || cd < 0 || cd > u8.length) throw new Error(tt('zip 파일이 올바르지 않습니다'))
  const out = []
  let p = cd
  for (let n = 0; n < count && p + 46 <= u8.length && dv.getUint32(p, true) === 0x02014b50; n++) {
    const flags = dv.getUint16(p + 8, true), method = dv.getUint16(p + 10, true)
    let csize = dv.getUint32(p + 20, true), usize = dv.getUint32(p + 24, true), off = dv.getUint32(p + 42, true)
    const nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true)
    if (p + 46 + nl + xl + cl > u8.length) break
    const nameBytes = u8.subarray(p + 46, p + 46 + nl)
    let rawName
    try { rawName = new TextDecoder('utf-8', { fatal: true }).decode(nameBytes) } catch {
      try { rawName = new TextDecoder('euc-kr').decode(nameBytes) } catch { rawName = new TextDecoder().decode(nameBytes) }
    }
    const dt = dv.getUint16(p + 12, true), dd = dv.getUint16(p + 14, true)
    let mtime = dd ? new Date(1980 + (dd >> 9), ((dd >> 5) & 15) - 1, dd & 31, dt >> 11, (dt >> 5) & 63, (dt & 31) * 2).getTime() : 0
    for (let x = p + 46 + nl, stop = x + xl; x + 4 <= stop;) {
      const id = dv.getUint16(x, true), sz = dv.getUint16(x + 2, true), endX = x + 4 + sz
      if (endX > stop) break
      if (id === 0x5455 && sz >= 5 && x + 9 <= endX && (u8[x + 4] & 1)) mtime = dv.getUint32(x + 5, true) * 1000
      if (id === 1) {
        let q = x + 4
        if (usize === 0xffffffff && q + 8 <= endX) { usize = big(q); q += 8 }
        if (csize === 0xffffffff && q + 8 <= endX) { csize = big(q); q += 8 }
        if (off === 0xffffffff && q + 8 <= endX) off = big(q)
      }
      x = endX
    }
    p += 46 + nl + xl + cl
    if (rawName.endsWith('/')) continue
    const name = zipCleanPath(rawName)
    if (!name) continue
    out.push({ name, size: Number.isSafeInteger(usize) && usize >= 0 ? usize : 0, mtime: Number.isFinite(mtime) ? mtime : 0, bytes: async () => {
      if (flags & 1) throw new Error(tt('암호가 걸린 항목입니다'))
      if (!Number.isSafeInteger(off) || off < 0 || off + 30 > u8.length || dv.getUint32(off, true) !== 0x04034b50) throw new Error(tt('zip 항목 헤더가 손상되었습니다'))
      const start = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true)
      if (!Number.isSafeInteger(csize) || csize < 0 || start < off + 30 || start + csize > u8.length) throw new Error(tt('zip 항목 범위가 올바르지 않습니다'))
      if (usize > maxBytes) throw new Error(tt('압축 파일 크기가 허용 한도를 넘었습니다'))
      const data = u8.subarray(start, start + csize)
      if (method === 0) return data
      if (method === 8 && streamOk('DecompressionStream')) return pipeBytes(data, new DecompressionStream('deflate-raw'), maxBytes)
      throw new Error(method === 8 ? tt('이 브라우저는 압축을 풀 수 없습니다') : tt('지원하지 않는 압축 방식({method})입니다', { method }))
    } })
  }
  return out
}
async function zipReadDeep(u8, dir = '', depth = 0, budget = { entries: 0, zips: 0, totalBytes: 0 }) {
  const out = [], MAX_TOTAL = 512 * 1024 * 1024
  for (const en of zipRead(u8)) {
    if (++budget.entries > 50000) throw new Error(tt('압축 파일 항목이 너무 많습니다'))
    const name = (dir ? dir + '/' : '') + en.name
    const readBounded = async () => {
      const b = await en.bytes()
      budget.totalBytes += b.byteLength
      if (budget.totalBytes > MAX_TOTAL) throw new Error(tt('압축 파일 전체 크기가 허용 한도를 넘었습니다'))
      return b
    }
    if (/\.zip$/i.test(name) && depth < 3 && budget.zips < 64) {
      budget.zips++
      const at = name.lastIndexOf('/')
      try { out.push(...await zipReadDeep(await readBounded(), at < 0 ? '' : name.slice(0, at), depth + 1, budget)); continue } catch { /* zip이 아니면 그냥 파일로 */ }
    }
    out.push({ name, size: en.size, mtime: en.mtime, bytes: readBounded })
  }
  return out
}

