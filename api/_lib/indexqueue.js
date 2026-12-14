'use strict'

// 索引提交队列：每天中午 12 点后生成 10 条待提交 URL，记录 A 级勾选完成状态

const db = require('./db')

async function ensureTable() {
  await db.sql(`CREATE TABLE IF NOT EXISTS index_queue (
    id SERIAL PRIMARY KEY,
    batch_date DATE NOT NULL,
    slug TEXT NOT NULL,
    oe TEXT,
    name TEXT,
    position TEXT,
    done BOOLEAN NOT NULL DEFAULT false,
    done_at TIMESTAMPTZ,
    auto BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (batch_date, slug)
  )`)
  await db.sql('ALTER TABLE index_queue ADD COLUMN IF NOT EXISTS auto BOOLEAN NOT NULL DEFAULT false')
  await db.sql('CREATE INDEX IF NOT EXISTS idx_index_queue_date ON index_queue (batch_date DESC)')
  await db.sql(`CREATE TABLE IF NOT EXISTS bing_queue (
    id SERIAL PRIMARY KEY,
    batch_date DATE NOT NULL,
    slug TEXT NOT NULL,
    oe TEXT,
    name TEXT,
    position TEXT,
    done BOOLEAN NOT NULL DEFAULT false,
    done_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (batch_date, slug)
  )`)
  await db.sql('CREATE INDEX IF NOT EXISTS idx_bing_queue_date ON bing_queue (batch_date DESC)')
  await db.sql(`CREATE TABLE IF NOT EXISTS google_crawl_success (
    slug TEXT PRIMARY KEY,
    oe TEXT,
    name TEXT,
    position TEXT,
    crawl_time TIMESTAMPTZ,
    checked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    raw JSONB
  )`)
  // 每次 Inspection 都保存，不再只保留“有 lastCrawlTime”的极少数成功项。
  // 这样后台能明确区分已检查、Google 未发现、抓取失败与已编入索引。
  await db.sql(`CREATE TABLE IF NOT EXISTS google_inspection (
    slug TEXT PRIMARY KEY,
    oe TEXT,
    name TEXT,
    position TEXT,
    inspected_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    crawl_time TIMESTAMPTZ,
    coverage_state TEXT,
    verdict TEXT,
    fetch_state TEXT,
    robots_state TEXT,
    indexing_state TEXT,
    google_canonical TEXT,
    user_canonical TEXT,
    error TEXT,
    raw JSONB
  )`)
  await db.sql('CREATE INDEX IF NOT EXISTS idx_google_inspection_at ON google_inspection (inspected_at DESC)')
  await db.sql(`CREATE TABLE IF NOT EXISTS bing_index_success (
    slug TEXT PRIMARY KEY,
    oe TEXT,
    name TEXT,
    position TEXT,
    notified_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    raw JSONB
  )`)
  await db.sql("ALTER TABLE bing_index_success ADD COLUMN IF NOT EXISTS crawled BOOLEAN NOT NULL DEFAULT false")
  await db.sql('ALTER TABLE bing_index_success ADD COLUMN IF NOT EXISTS last_crawled TIMESTAMPTZ')
  await db.sql("ALTER TABLE bing_index_success ADD COLUMN IF NOT EXISTS source TEXT DEFAULT 'indexnow'")
  await db.sql(`CREATE TABLE IF NOT EXISTS page_index_log (
    url TEXT PRIMARY KEY,
    kind TEXT,
    submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    note TEXT
  )`)
}

function todaySql() {
  return `(now() AT TIME ZONE 'Asia/Shanghai')::date`
}
function hourSql() {
  return `extract(hour from now() AT TIME ZONE 'Asia/Shanghai')`
}

// 中午 12 点后自动生成当天批次（不足 10 条时补齐）
async function ensureDailyBatch(count) {
  await ensureTable()
  const n = count || 200
  const today = await db.sql(`SELECT ${todaySql()}::text AS d, ${hourSql()}::int AS h`)
  const dateStr = today.rows[0].d
  const hour = today.rows[0].h

  const exist = await db.sql('SELECT count(*)::int AS n FROM index_queue WHERE batch_date = $1', [dateStr])
  const have = exist.rows[0].n
  // 先保证历史失败条目已全部提交，才允许创建下一天的新批次。
  const oldPending = await db.sql('SELECT count(*)::int AS n FROM index_queue WHERE done = false AND batch_date < $1', [dateStr])
  const pendingHistory = oldPending.rows[0].n
  if (pendingHistory > 0) return { date: dateStr, created: 0, have, pending: 'history_pending', historyPending: pendingHistory }
  if (hour < 12) return { date: dateStr, created: 0, have, pending: 'before_noon' }
  if (have >= n) return { date: dateStr, created: 0, have }

  const need = n - have
  const rows = await db.sql(
    `SELECT r.slug, r.oe, r.name, r.position
       FROM oe_records r
      WHERE r.deleted = false
        AND NOT EXISTS (SELECT 1 FROM index_queue q WHERE q.slug = r.slug)
      ORDER BY r.created_at DESC NULLS LAST, r.slug
      LIMIT $1`,
    [need]
  )
  let created = 0
  for (const r of (rows.rows || [])) {
    await db.sql(
      `INSERT INTO index_queue (batch_date, slug, oe, name, position)
       VALUES ($1,$2,$3,$4,$5) ON CONFLICT (batch_date, slug) DO NOTHING`,
      [dateStr, r.slug, r.oe, r.name || '', r.position || '']
    )
    created++
  }
  return { date: dateStr, created, have: have + created }
}

async function listQueue(limitDays) {
  await ensureTable()
  const days = limitDays || 30
  const j = await db.sql(
    `SELECT id, batch_date::text AS batch_date, slug, oe, name, position, done, done_at
       FROM index_queue
      WHERE batch_date >= ((${todaySql()}) - ($1 || ' days')::interval)
      ORDER BY batch_date DESC, id ASC`,
    [String(days)]
  )
  const groups = new Map()
  for (const r of (j.rows || [])) {
    if (!groups.has(r.batch_date)) groups.set(r.batch_date, [])
    groups.get(r.batch_date).push({
      id: r.id,
      slug: r.slug,
      oe: r.oe,
      name: r.name,
      position: r.position,
      done: r.done === true,
      doneAt: r.done_at,
      auto: r.auto === true,
      url: 'https://www.bestoilpump.com/oe/' + r.slug + '/',
      gsc: 'https://search.google.com/search-console?resource_id=' +
        encodeURIComponent('https://www.bestoilpump.com/'),
    })
  }
  const batches = Array.from(groups.entries()).map(([date, items]) => ({
    date,
    total: items.length,
    done: items.filter((x) => x.done).length,
    items,
  }))
  return batches
}

async function markDone(slug, done, auto) {
  await ensureTable()
  const j = await db.sql(
    `UPDATE index_queue
        SET done = $2,
            done_at = CASE WHEN $2 THEN now() ELSE NULL END,
            auto = CASE WHEN $2 THEN $3 ELSE false END
      WHERE slug = $1 AND batch_date = (SELECT max(batch_date) FROM index_queue WHERE slug = $1)
      RETURNING id, slug, done, auto`,
    [slug, done === true, auto === true]
  )
  return (j.rows && j.rows[0]) || null
}

async function pendingToday() {
  await ensureTable()
  const j = await db.sql(
    `SELECT slug, oe, name, position FROM index_queue
      WHERE done = false AND batch_date = (now() AT TIME ZONE 'Asia/Shanghai')::date
      ORDER BY id`
  )
  return j.rows || []
}

// 重试所有历史未成功条目（旧批次网络失败时不会丢失）
async function pendingAll(limit) {
  await ensureTable()
  const j = await db.sql(
    `SELECT slug, oe, name, position FROM index_queue
      WHERE done = false
      ORDER BY batch_date ASC, id ASC
      LIMIT $1`,
    [limit || 200]
  )
  return j.rows || []
}

async function stats() {
  await ensureTable()
  const j = await db.sql(`SELECT count(*)::int AS total, count(*) FILTER (WHERE done)::int AS done FROM index_queue`)
  return j.rows[0]
}


// ---------- Bing / IndexNow 队列 ----------
async function ensureBingBatch(count) {
  await ensureTable()
  const n = count || 100
  const today = await db.sql(`SELECT ${todaySql()}::text AS d, ${hourSql()}::int AS h`)
  const dateStr = today.rows[0].d
  const hour = today.rows[0].h
  const old = await db.sql('SELECT count(*)::int AS n FROM bing_queue WHERE done = false AND batch_date < $1', [dateStr])
  if (old.rows[0].n > 0) return { date: dateStr, created: 0, pending: 'history_pending', historyPending: old.rows[0].n }
  if (hour < 12) return { date: dateStr, created: 0, pending: 'before_noon' }
  const exists = await db.sql('SELECT count(*)::int AS n FROM bing_queue WHERE batch_date = $1', [dateStr])
  const have = exists.rows[0].n
  if (have >= n) return { date: dateStr, created: 0, have }
  const rows = await db.sql(
    `SELECT slug, oe, name, position FROM oe_records r
      WHERE deleted = false
        AND NOT EXISTS (SELECT 1 FROM bing_queue q WHERE q.slug = r.slug)
      ORDER BY created_at DESC NULLS LAST, slug LIMIT $1`, [n - have])
  let created=0
  for (const r of (rows.rows||[])) {
    await db.sql(`INSERT INTO bing_queue (batch_date,slug,oe,name,position) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (batch_date,slug) DO NOTHING`,
      [dateStr,r.slug,r.oe,r.name||'',r.position||''])
    created++
  }
  return {date:dateStr,created,have:have+created}
}

async function pendingBingAll(limit) {
  await ensureTable()
  const j=await db.sql(`SELECT slug,oe,name,position FROM bing_queue WHERE done=false ORDER BY batch_date ASC,id ASC LIMIT $1`,[limit||100])
  return j.rows||[]
}

async function markBingDone(slug,done) {
  await ensureTable()
  const j=await db.sql(`UPDATE bing_queue SET done=$2,done_at=CASE WHEN $2 THEN now() ELSE NULL END
    WHERE slug=$1 AND batch_date=(SELECT max(batch_date) FROM bing_queue WHERE slug=$1) RETURNING id,slug,done`,[slug,done===true])
  return (j.rows&&j.rows[0])||null
}

async function listBingQueue(limitDays) {
  await ensureTable()
  const j=await db.sql(`SELECT id,batch_date::text AS batch_date,slug,oe,name,position,done,done_at FROM bing_queue
    WHERE batch_date >= ((${todaySql()}) - ($1 || ' days')::interval) ORDER BY batch_date DESC,id ASC`,[String(limitDays||30)])
  const groups=new Map()
  for(const r of (j.rows||[])) {
    if(!groups.has(r.batch_date)) groups.set(r.batch_date,[])
    groups.get(r.batch_date).push({id:r.id,slug:r.slug,oe:r.oe,name:r.name,position:r.position,done:r.done===true,doneAt:r.done_at,url:'https://www.bestoilpump.com/oe/'+r.slug+'/'})
  }
  return Array.from(groups.entries()).map(([date,items])=>({date,total:items.length,done:items.filter(x=>x.done).length,items}))
}

async function bingStats() {
  await ensureTable()
  const j=await db.sql(`SELECT count(*)::int AS total,count(*) FILTER (WHERE done)::int AS done FROM bing_queue`)
  return j.rows[0]
}

async function listGoogleCrawlSuccess(limit) {
  await ensureTable()
  const j=await db.sql(`SELECT slug,oe,name,position,crawl_time,checked_at FROM google_crawl_success ORDER BY checked_at DESC LIMIT $1`,[limit||500])
  return j.rows||[]
}

async function listBingSuccess(limit) {
  await ensureTable()
  const j=await db.sql(`SELECT slug,oe,name,position,notified_at,crawled,last_crawled,source FROM bing_index_success ORDER BY notified_at DESC LIMIT $1`,[limit||500])
  return j.rows||[]
}

async function recordBingSuccess(row) {
  await ensureTable()
  await db.sql(`INSERT INTO bing_index_success (slug,oe,name,position,notified_at,raw,source)
    VALUES ($1,$2,$3,$4,now(),$5::jsonb,$6)
    ON CONFLICT (slug) DO UPDATE SET oe=EXCLUDED.oe,name=EXCLUDED.name,position=EXCLUDED.position,notified_at=now(),raw=EXCLUDED.raw,source=EXCLUDED.source`,
    [row.slug,row.oe||'',row.name||'',row.position||'',JSON.stringify(row.raw||{}),row.source||'indexnow'])
}

// 记录 Bing 真实抓取状态（GetUrlInfo.LastCrawledDate）
async function markBingCrawled(slug, lastCrawled, raw) {
  await ensureTable()
  const j = await db.sql(`UPDATE bing_index_success
      SET crawled = true, last_crawled = $2, raw = COALESCE($3::jsonb, raw)
    WHERE slug = $1 RETURNING slug, crawled, last_crawled`,
    [slug, lastCrawled, raw ? JSON.stringify(raw) : null])
  return (j.rows && j.rows[0]) || null
}

// 只返回 Bing 已真实抓取的条目
async function listBingCrawled(limit) {
  await ensureTable()
  const j = await db.sql(`SELECT slug,oe,name,position,notified_at,last_crawled,source
      FROM bing_index_success WHERE crawled = true
      ORDER BY last_crawled DESC NULLS LAST LIMIT $1`, [limit || 500])
  return j.rows || []
}

async function bingCrawledStats() {
  await ensureTable()
  const j = await db.sql(`SELECT count(*)::int AS total,
      count(*) FILTER (WHERE crawled)::int AS crawled FROM bing_index_success`)
  return j.rows[0]
}

async function recordGoogleCrawlSuccess(row) {
  await ensureTable()
  await db.sql(`INSERT INTO google_crawl_success (slug,oe,name,position,crawl_time,checked_at,raw)
    VALUES ($1,$2,$3,$4,$5,now(),$6::jsonb)
    ON CONFLICT (slug) DO UPDATE SET oe=EXCLUDED.oe,name=EXCLUDED.name,position=EXCLUDED.position,crawl_time=EXCLUDED.crawl_time,checked_at=now(),raw=EXCLUDED.raw`,
    [row.slug,row.oe||'',row.name||'',row.position||'',row.crawlTime||null,JSON.stringify(row.raw||{})])
}

async function recordGoogleInspection(row) {
  await ensureTable()
  const raw = row.raw || {}
  await db.sql(`INSERT INTO google_inspection
    (slug,oe,name,position,inspected_at,crawl_time,coverage_state,verdict,fetch_state,robots_state,indexing_state,google_canonical,user_canonical,error,raw)
    VALUES ($1,$2,$3,$4,now(),$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::jsonb)
    ON CONFLICT (slug) DO UPDATE SET oe=EXCLUDED.oe,name=EXCLUDED.name,position=EXCLUDED.position,inspected_at=now(),crawl_time=EXCLUDED.crawl_time,coverage_state=EXCLUDED.coverage_state,verdict=EXCLUDED.verdict,fetch_state=EXCLUDED.fetch_state,robots_state=EXCLUDED.robots_state,indexing_state=EXCLUDED.indexing_state,google_canonical=EXCLUDED.google_canonical,user_canonical=EXCLUDED.user_canonical,error=EXCLUDED.error,raw=EXCLUDED.raw`,
    [row.slug,row.oe||'',row.name||'',row.position||'',row.crawlTime||null,raw.coverageState||null,raw.verdict||null,raw.pageFetchState||null,raw.robotsTxtState||null,raw.indexingState||null,raw.googleCanonical||null,raw.userCanonical||null,raw.error||null,JSON.stringify(raw)])
}

async function googleInspectionStats() {
  await ensureTable()
  const j = await db.sql(`SELECT count(*)::int AS checked,
    count(*) FILTER (WHERE crawl_time IS NOT NULL)::int AS crawled,
    count(*) FILTER (WHERE verdict = 'PASS')::int AS indexed,
    count(*) FILTER (WHERE coverage_state = 'URL is unknown to Google')::int AS unknown,
    count(*) FILTER (WHERE error IS NOT NULL)::int AS errors,
    max(inspected_at) AS latest_check
    FROM google_inspection`)
  return j.rows[0]
}

async function listGoogleInspections(limit) {
  await ensureTable()
  const j = await db.sql(`SELECT slug,oe,name,position,inspected_at,crawl_time,coverage_state,verdict,fetch_state,robots_state,indexing_state,google_canonical,user_canonical,error
    FROM google_inspection ORDER BY inspected_at DESC LIMIT $1`, [limit || 500])
  return j.rows || []
}

// 已提交给 Google 的条目（用于抓取状态检查）
async function submittedGoogle(limit) {
  await ensureTable()
  const j = await db.sql(
    `SELECT slug, oe, name, position, done_at FROM index_queue
      WHERE done = true ORDER BY done_at DESC NULLS LAST LIMIT $1`, [limit || 200])
  return j.rows || []
}


// 曾进入 Google 队列的所有条目（不限成功状态），用于抓取状态检查
async function queuedGoogle(limit) {
  await ensureTable()
  const j = await db.sql(
    `SELECT DISTINCT ON (slug) slug, oe, name, position
       FROM index_queue ORDER BY slug, batch_date DESC LIMIT $1`, [limit || 200])
  return j.rows || []
}


// 当天已有一批且都完成时，按剩余配额再建一批（用于当日追加提交）
async function createBingBatchExtra(count) {
  await ensureTable()
  const n = count || 50
  const today = await db.sql(`SELECT ${todaySql()}::text AS d`)
  const dateStr = today.rows[0].d
  const rows = await db.sql(
    `SELECT slug, oe, name, position FROM oe_records r
      WHERE deleted = false AND NOT EXISTS (SELECT 1 FROM bing_queue q WHERE q.slug = r.slug)
      ORDER BY created_at DESC NULLS LAST, slug LIMIT $1`, [n])
  let created = 0
  for (const r of (rows.rows || [])) {
    await db.sql(`INSERT INTO bing_queue (batch_date,slug,oe,name,position) VALUES ($1,$2,$3,$4,$5)
      ON CONFLICT (batch_date,slug) DO NOTHING`, [dateStr, r.slug, r.oe, r.name || '', r.position || ''])
    created++
  }
  return { date: dateStr, created, extra: true }
}


// 记录非 OE 页面（首页/品牌页等）的 Indexing API 提交
async function recordPageSubmit(url, kind, note) {
  await ensureTable()
  await db.sql(`INSERT INTO page_index_log (url, kind, note) VALUES ($1,$2,$3)
    ON CONFLICT (url) DO UPDATE SET submitted_at = now(), kind = EXCLUDED.kind, note = EXCLUDED.note`,
    [url, kind || 'page', note || null])
}

async function listPageSubmits(limit) {
  await ensureTable()
  const j = await db.sql(`SELECT url, kind, submitted_at FROM page_index_log ORDER BY submitted_at DESC LIMIT $1`, [limit || 200])
  return j.rows || []
}

module.exports = {
  ensureDailyBatch, listQueue, markDone, stats, pendingToday, pendingAll,
  ensureBingBatch, pendingBingAll, markBingDone, listBingQueue, bingStats,
  listGoogleCrawlSuccess, listGoogleInspections, googleInspectionStats, listBingSuccess, recordBingSuccess, recordGoogleCrawlSuccess, recordGoogleInspection, submittedGoogle, queuedGoogle, createBingBatchExtra, recordPageSubmit, listPageSubmits, markBingCrawled, listBingCrawled, bingCrawledStats,
}
