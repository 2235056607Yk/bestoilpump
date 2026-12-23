'use strict'
const db=require('./db')
const repo=require('./repo')
const catalog=require('./oedata')
const {codesOf}=require('./catalog')
const {readXlsx}=require('./xlsx')

const headers={
  model:['型号','缤元型号','产品型号','产品编号','产品货号','货号','本厂编号','bywop','by号','model','bywopmodel','sku','partno','partnumber'],
  oe:['主oe','主oe号','主oe码','oe','oe号','oe码','oe编号','oe编码','原厂号','配件编码','编码','oeno','oenumber','oem','oemno','oecode','primaryoe'],
  oes:['其它oe','其他oe','副oe','其他oe号','替换码','交叉码','互换号','参考号','替代号','交叉号','cross','crossreference','otheroe','references'],
  n:['配件名称','产品名称','名称','品名','partname','name','productname'],
  p:['安装位置','位置','position'],
  m:['适配车型','适用车型','适配','车型','适用车系','车型信息','fitment','applications','application','vehicle','vehicles'],
  brand:['品牌','汽车品牌','车系','品牌分类','brand','make']
}
const norm=x=>String(x||'').toUpperCase().replace(/[\s\-_/]/g,'')
function columns(row){
  const cols={}
  row.forEach((x,i)=>{
    const h=x.toLowerCase().replace(/[\s:：*＊._-]/g,'')
    const key=Object.keys(headers).find(k=>headers[k].includes(h))
    if(key)(cols[key] ||= []).push(i)
  })
  return cols
}
function parse(buf){
  const rows=readXlsx(buf)
  const index=rows.slice(0,10).findIndex(r=>{const c=columns(r);return (c.model||c.oe)&&Object.keys(c).length>1})
  if(index<0)throw Error('请提供产品型号或主 OE 列，以及至少一列产品资料。')
  const cols=columns(rows[index])
  for(const k of ['model','oe','n','p','brand'])if(cols[k]?.length>1)throw Error('检测到重复表头，请合并同名列。')
  const lines=[]
  for(const [i,row] of rows.entries()){
    if(i<=index||!row.some(x=>x.trim()))continue
    const values={}
    for(const [k,indices] of Object.entries(cols))values[k]=indices.map(j=>row[j]?.trim()).filter(Boolean).join('\n')
    lines.push({line:row.line||i+1,values,unsafe:row.unsafe,numbered:['model','oe','oes'].some(k=>cols[k]?.some(j=>row.numeric.includes(j)))})
  }
  if(!lines.length||lines.length>2000)throw Error('每次请导入 1 至 2000 条数据。')
  return lines
}

const list=x=>String(x||'').split(/[\n;；|、]+/).map(x=>x.trim()).filter(Boolean)
function plan(lines,data,deleted,prior) {
  const pending=new Map(),duplicates=new Set(),errors=[]
  let skipped=0
  const skip=(line,why)=>{skipped++;if(errors.length<30)errors.push('第 '+line+' 行 · '+why)}
  for(const {line,values:v,unsafe,numbered} of lines) {
    if(unsafe||numbered){skip(line,'请将编号设为文本，并移除公式或错误值');continue}
    if(Object.values(v).some(x=>x.length>4096||/[<>\u0000-\u0008]/.test(x))){skip(line,'单元格过长或包含非法字符');continue}
    const model=v.model||'',oe=v.oe||''
    if(model && !norm(model)){skip(line,'型号格式异常');continue}
    if(!model&&!oe){skip(line,'缺少型号和 OE');continue}
    const others=list(v.oes).flatMap(s=>s.split(/[,，]/)).map(x=>x.trim()).filter(Boolean)
    if([oe,...others].filter(Boolean).some(x=>!/^[0-9a-z][0-9a-z ._/-]{1,63}$/i.test(x)||/^\d+(\.\d+)?e[+-]?\d+$/i.test(x))){skip(line,'编号格式异常，请检查 OE 或交叉码');continue}
    const matches=data.filter(d=>model?norm(d.model)===norm(model):codesOf(d).some(c=>norm(c)===norm(oe)))
    if(matches.length>1){skip(line,'对应多个型号，请填写唯一产品型号');continue}
    const old=matches[0]
    if(!old&&(!/^BY-?\d{3,7}(?:[ -]?[a-z0-9]+)*$/i.test(model)||model.length>40||!oe||!v.n||!list(v.m).length)){
      skip(line,'新增需提供 BY 型号、主 OE、配件名称和适配车型');continue
    }
    const slug=old?.s||model.toLowerCase().replace(/\s+/g,'-')
    if(deleted.has(norm(slug))||deleted.has(norm(model))||(!old&&data.some(d=>d.s===slug))){skip(line,'型号已停用或地址冲突');continue}
    const id=norm(old?.model||model||slug)
    if(pending.has(id)||duplicates.has(id)){
      if(pending.has(id))skip(pending.get(id).line,'表格内型号重复，未写入')
      pending.delete(id);duplicates.add(id);skip(line,'表格内型号重复，未写入');continue
    }
    const record=structuredClone(old||{s:slug,model,n:'',p:'',m:[],tr:{}})
    if(!old||model&&oe&&oe!==old.oe){
      record.oe=oe
      record.oes=[oe,...(old?.oes||[]).filter(x=>x!==old?.oe&&x!==oe)]
    }
    if(others.length)record.oes=[...new Set([record.oe,...(record.oes||[]),...others].filter(Boolean))]
    for(const k of ['n','p','m','brand']){
      if(!v[k])continue
      const value=k==='m'?list(v.m):v[k]
      if(k==='m'&&!value.length)continue
      if(JSON.stringify(record[k])===JSON.stringify(value))continue
      record[k]=value
      for(const tr of Object.values(record.tr||{}))if(tr&&typeof tr==='object')delete tr[k]
    }
    pending.set(id,{line,record,old,previous:prior.get(slug)||null})
  }
  const changes=[]
  for(const p of pending.values()){
    if(JSON.stringify(p.old)===JSON.stringify(p.record))skipped++
    else changes.push(p)
  }
  return {changes,errors,skipped,skip}
}

async function save(changes){
  if(!changes.length)return new Set()
  // Both catalog stores change in one SQL statement. Reject a stale or deleted row.
  const result=await db.sql(`
    WITH input AS (
      SELECT elem->'record' AS rec, elem->'previous' AS prev FROM jsonb_array_elements($1::jsonb) elem
    ), written AS (
      INSERT INTO oe_overrides(slug,kind,payload)
        SELECT rec->>'s','added',rec FROM input
        WHERE NOT EXISTS (SELECT 1 FROM oe_records WHERE slug=rec->>'s' AND deleted)
        ORDER BY rec->>'s'
      ON CONFLICT(slug) DO UPDATE SET payload=EXCLUDED.payload, updated_at=now()
        WHERE oe_overrides.kind='added' AND oe_overrides.payload=(
          SELECT prev FROM input WHERE rec->>'s'=EXCLUDED.slug)
      RETURNING slug,payload
    )
    INSERT INTO oe_records(slug,oe,name,position,models,brand,tr,source)
      SELECT slug,payload->>'oe',payload->>'n',payload->>'p',payload->'m',payload->>'brand',payload->'tr','kv' FROM written
    ON CONFLICT(slug) DO UPDATE SET oe=EXCLUDED.oe,name=EXCLUDED.name,position=EXCLUDED.position,
      models=EXCLUDED.models,brand=EXCLUDED.brand,tr=EXCLUDED.tr,updated_at=now()
    RETURNING slug`,[JSON.stringify(changes.map(({record,previous})=>({record,previous})))])
  return new Set(result.rows.map(r=>r.slug))
}

async function upload(body){
  if(!/\.xlsx$/i.test(body?.filename||'')||typeof body.dataBase64!=='string'||!body.dataBase64)return [400,{error:'请上传 .xlsx 文件'}]
  if(body.dataBase64.length>4*1024*1024)return [413,{error:'请拆分为 3 MB 以内的文件'}]
  let lines
  try{lines=parse(Buffer.from(body.dataBase64,'base64'))}catch(e){return [400,{error:'表格读取失败，'+String(e.message).slice(0,100)}]}
  await repo.ensureSchema()
  const ov=await repo.loadOverrides()
  if(!ov.added.length&&!ov.deleted.length){
    const legacy=JSON.parse(await db.kvGet('zjl:oe:overrides')||'{}')
    if(legacy?.added?.length||legacy?.deleted?.length)return [409,{error:'旧版数据尚未迁移，已停止导入'}]
  }
  const {rows}=await db.sql('SELECT * FROM oe_records')
  const data=catalog.merge(rows,ov)
  const retired=new Set([...ov.deleted,...rows.filter(r=>r.deleted===true||r.deleted==='t').map(r=>r.slug)].map(norm))
  for(const d of catalog.snapshot())if(retired.has(norm(d.s)))retired.add(norm(d.model))
  const work=plan(lines,data,retired,new Map(ov.added.map(d=>[d.s,d])))
  const done=await save(work.changes)
  let added=0,updated=0
  for(const p of work.changes){
    if(!done.has(p.record.s))work.skip(p.line,'数据已变动，请重新核对')
    else if(p.old)updated++
    else added++
  }
  if(done.size)await catalog.invalidate()
  return [200,{total:lines.length,added,updated,skipped:work.skipped,errors:work.errors}]
}
module.exports={upload,plan,parse}

