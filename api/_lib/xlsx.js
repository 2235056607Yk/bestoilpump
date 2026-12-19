'use strict'

// 极简 XLSX 读取（不依赖第三方库）：解析 zip -> sheet1.xml + sharedStrings.xml
const zlib = require('zlib')

function findEOCD(buf) {
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) return i
  }
  return -1
}

function readZipEntries(buf) {
  const eocd = findEOCD(buf)
  if (eocd < 0) throw new Error('不是有效的 xlsx/zip 文件')
  const count = buf.readUInt16LE(eocd + 10)
  let ptr = buf.readUInt32LE(eocd + 16)
  const entries = {}
  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(ptr) !== 0x02014b50) break
    const method = buf.readUInt16LE(ptr + 10)
    const compSize = buf.readUInt32LE(ptr + 20)
    const nameLen = buf.readUInt16LE(ptr + 28)
    const extraLen = buf.readUInt16LE(ptr + 30)
    const commentLen = buf.readUInt16LE(ptr + 32)
    const localOff = buf.readUInt32LE(ptr + 42)
    const name = buf.slice(ptr + 46, ptr + 46 + nameLen).toString('utf8')
    entries[name] = { method, compSize, localOff }
    ptr += 46 + nameLen + extraLen + commentLen
  }
  return entries
}

function extract(buf, entry) {
  if (!entry) return null
  const off = entry.localOff
  if (buf.readUInt32LE(off) !== 0x04034b50) throw new Error('zip 局部头损坏')
  const nameLen = buf.readUInt16LE(off + 26)
  const extraLen = buf.readUInt16LE(off + 28)
  const start = off + 30 + nameLen + extraLen
  const data = buf.slice(start, start + entry.compSize)
  if (entry.method === 0) return data
  if (entry.method === 8) return zlib.inflateRawSync(data,{maxOutputLength:12*1024*1024})
  throw new Error('不支持的压缩方式: ' + entry.method)
}

function unescapeXml(s) {
  return String(s || '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (m, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&amp;/g, '&')
}

function parseSharedStrings(xml) {
  const out = []
  if (!xml) return out
  const siRe = /<si\b[^>]*>([\s\S]*?)<\/si>/g
  let m
  while ((m = siRe.exec(xml))) {
    const inner = m[1]
    const texts = []
    const tRe = /<t\b[^>]*>([\s\S]*?)<\/t>/g
    let t
    while ((t = tRe.exec(inner))) texts.push(unescapeXml(t[1]))
    out.push(texts.join(''))
  }
  return out
}

function colToIndex(ref) {
  const letters = (ref.match(/^[A-Z]+/) || ['A'])[0]
  let n = 0
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64)
  return n - 1
}

function parseSheet(xml, shared) {
  const rows = []
  const rowRe = /<row\b[^>]*>([\s\S]*?)<\/row>/g
  let rm
  while ((rm = rowRe.exec(xml))) {
    if(rows.length>=2050)throw Error("行数过多，请拆分工作表")
    const cells = []
    cells.line=Number(rm[0].match(/^<row\b[^>]*\br="(\d+)"/)?.[1])||rows.length+1
    cells.numeric=[]
    const cellRe = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g
    let cm
    while ((cm = cellRe.exec(rm[1]))) {
      const attrs = cm[1] || ''
      const inner = cm[2] || ''
      const refM = attrs.match(/r="([A-Z]+\d+)"/)
      const typeM = attrs.match(/t="([^"]+)"/)
      const idx = refM ? colToIndex(refM[1]) : cells.length
      const type = typeM ? typeM[1] : 'n'
      if(idx<0||idx>255||!Number.isInteger(idx))throw Error("列数超出范围")
      if(/<f\b/.test(inner)||type==="e")cells.unsafe=true
      let val = ''
      if (type === 'inlineStr') {
        val=Array.from(inner.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g),m=>unescapeXml(m[1])).join("")
      } else {
        const v = inner.match(/<v\b[^>]*>([\s\S]*?)<\/v>/)
        if (v) {
          if (type === 's') val = shared[parseInt(v[1], 10)] || ''
          else val = unescapeXml(v[1])
        }
      }
      if(type==="n"&&val)cells.numeric.push(idx)
      while (cells.length < idx) cells.push('')
      cells[idx] = String(val)
    }
    rows.push(cells)
  }
  return rows
}

// 读取 xlsx buffer -> 二维数组
function readXlsx(buf) {
  const entries = readZipEntries(buf)
  const sheetName = Object.keys(entries).find((n) => /^xl\/worksheets\/sheet1\.xml$/.test(n))
    || Object.keys(entries).find((n) => /^xl\/worksheets\/.*\.xml$/.test(n))
  if (!sheetName) throw new Error('找不到工作表')
  const sharedXml = extract(buf, entries['xl/sharedStrings.xml'])
  const shared = parseSharedStrings(sharedXml ? sharedXml.toString('utf8') : '')
  const sheetXml = extract(buf, entries[sheetName])
  if (!sheetXml) throw new Error('工作表读取失败')
  return parseSheet(sheetXml.toString('utf8'), shared)
}

module.exports = { readXlsx }
