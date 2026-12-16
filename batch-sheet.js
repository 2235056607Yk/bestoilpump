'use strict'
// Minimal text-only OOXML. No formulas, macros, embedded objects or external links are executed.
window.BatchSheet = (() => {
  const ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
  const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
  function xml(text) {
    if (!text || /<!DOCTYPE/i.test(text)) throw Error()
    const doc = new DOMParser().parseFromString(text,'application/xml')
    if (doc.querySelector('parsererror')) throw Error()
    return doc
  }
  function read(bytes) {
    let size = 0
    const files = fflate.unzipSync(bytes, {filter(f) {
      if (!/^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/sheet\d+\.xml)$/.test(f.name)) return false
      size += f.originalSize
      if (size > 4000000) throw Error()
      return true
    }})
    const load = name => xml(fflate.strFromU8(files['xl/'+name]))
    const first = load('workbook.xml').querySelector('sheet').getAttributeNS(rel,'id')
    const target = Array.from(load('_rels/workbook.xml.rels').querySelectorAll('Relationship')).find(r=>r.getAttribute('Id')===first).getAttribute('Target').replace(/^\/xl\//,'')
    if (!/^worksheets\/sheet\d+\.xml$/.test(target)) throw Error()
    const strings = files['xl/sharedStrings.xml'] ? Array.from(load('sharedStrings.xml').querySelectorAll('si'), s=>s.textContent) : []
    return Array.from(load(target).querySelectorAll('row'), row => {
      const cells = ['', '']
      for (const c of row.querySelectorAll('c')) {
        const col = (c.getAttribute('r') || '').replace(/\d/g,'')
        if (col !== 'A' && col !== 'B') continue
        if (c.querySelector('f')) throw Error()
        const value = c.querySelector('v')?.textContent || ''
        const text = c.getAttribute('t')==='s' ? strings[Number(value)] : c.querySelector('is')?.textContent || value
        if (/[\r\n,;\t]/.test(text)) throw Error()
        cells[col==='A' ? 0 : 1] = text
      }
      return cells.join('\t')
    }).join('\n')
  }
  const escape = s => String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
  function write(rows) {
    const relationships = (type,target) => '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="'+rel+'/'+type+'" Target="'+target+'"/></Relationships>'
    const body = rows.map((row,i)=>'<row r="'+(i+1)+'">'+row.map((cell,j)=>'<c r="'+String.fromCharCode(65+j)+(i+1)+'" t="inlineStr"><is><t>'+escape(cell)+'</t></is></c>').join('')+'</row>').join('')
    const parts = {
      '[Content_Types].xml':'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
      '_rels/.rels':relationships('officeDocument','xl/workbook.xml'),
      'xl/workbook.xml':'<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><sheets><sheet name="BYWOP" sheetId="1" r:id="rId1"/></sheets></workbook>',
      'xl/_rels/workbook.xml.rels':relationships('worksheet','worksheets/sheet1.xml'),
      'xl/worksheets/sheet1.xml':'<worksheet xmlns="'+ns+'"><cols><col min="1" max="6" width="25" customWidth="1"/></cols><sheetData>'+body+'</sheetData></worksheet>'
    }
    return fflate.zipSync(Object.fromEntries(Object.entries(parts).map(([k,v])=>[k,fflate.strToU8(v)])))
  }
  return {read,write}
})()

