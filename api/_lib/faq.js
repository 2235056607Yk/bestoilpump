'use strict'

// 常见问题（FAQ）与用户提问：B 级及以上可回答
const db = require('./db')

async function ensureTable() {
  await db.sql(`CREATE TABLE IF NOT EXISTS faq (
    id SERIAL PRIMARY KEY,
    question TEXT NOT NULL,
    answer TEXT NOT NULL,
    sort_order INT NOT NULL DEFAULT 100,
    visible BOOLEAN NOT NULL DEFAULT true,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`)
  await db.sql(`CREATE TABLE IF NOT EXISTS faq_questions (
    id SERIAL PRIMARY KEY,
    name TEXT,
    contact TEXT,
    question TEXT NOT NULL,
    answer TEXT,
    answered_by TEXT,
    answered_at TIMESTAMPTZ,
    visible BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`)
}

const SEED = [
  ['使用 OE 码订购机油泵是否准确？', '我们可按 OEM 编号或车架号信息匹配对应型号。提供 OE 码、车型年款与发动机排量后，我们会核对适配关系再确认订单。', 10],
  ['怎么确认机油泵适不适合我的车？', '下单前请提供 OE 码、车型、年款与发动机排量，我们核对安装位置与外形尺寸无误后即可下单。', 20],
  ['机油泵总成包含哪些零件？', '总成包含泵体、泵盖、齿轮或转子组件、限压阀与油封等；零件可单独供货，具体以对应型号清单为准。', 30],
  ['机油泵的检测项目有哪些？', '铸件入厂 100% 外观检查（无针孔、无裂纹、无缺料）；零件尺寸按图纸全检；半成品与总成 100% 检尺寸与外观；组装完成后在实验室测试油压、流量、吸油时间与容积效率。', 40],
  ['工厂通过什么质量体系认证？', '已通过 IATF 16949:2016 汽车行业质量管理体系认证。', 50],
  ['最小起订量是多少？', '已开发量产的型号最小起订量为 4 件；未开发型号需按新品开发流程评估。', 60],
  ['支持样品吗？', '支持样品与来样订制，样品交期视型号以及是否需要开模而定。', 70],
  ['交期多久？', '常规型号交期约 45～60 天；新品开模另计。', 80],
]

async function ensureSeed() {
  await ensureTable()
  const c = await db.sql('SELECT count(*)::int AS n FROM faq')
  if ((c.rows[0] && c.rows[0].n) > 0) return
  for (const [q, a, so] of SEED) {
    await db.sql('INSERT INTO faq (question, answer, sort_order) VALUES ($1,$2,$3)', [q, a, so])
  }
}

// 未配置数据库时的兜底：直接返回内置问答，保证 /service 可用
function seedRows() {
  return SEED.map((s, i) => ({ id: -(i + 1), question: s[0], answer: s[1], sort_order: s[2] }))
}

async function listFaq() {
  try {
    await ensureSeed()
    const j = await db.sql('SELECT id, question, answer, sort_order FROM faq WHERE visible = true ORDER BY sort_order, id')
    return j.rows || []
  } catch (e) {
    return seedRows()
  }
}

// 已回答且公开的用户提问
async function listAnswered() {
  try {
    await ensureTable()
    const j = await db.sql(`SELECT id, name, question, answer, answered_at FROM faq_questions
      WHERE visible = true AND answer IS NOT NULL AND length(answer) > 0
      ORDER BY answered_at DESC NULLS LAST LIMIT 100`)
    return j.rows || []
  } catch (e) {
    return []
  }
}

// B 级及以上可见的待回答列表
async function listPending(limit) {
  try {
    await ensureTable()
    const j = await db.sql(`SELECT id, name, contact, question, created_at FROM faq_questions
      WHERE (answer IS NULL OR length(answer) = 0) ORDER BY created_at DESC LIMIT $1`, [limit || 100])
    return j.rows || []
  } catch (e) {
    return []
  }
}

async function addQuestion(row) {
  await ensureTable()
  const q = String(row.question || '').trim().slice(0, 1000)
  if (!q) throw new Error('问题不能为空')
  const n = String(row.name || '').trim().slice(0, 60)
  const ct = String(row.contact || '').trim().slice(0, 120)
  const j = await db.sql(
    'INSERT INTO faq_questions (name, contact, question) VALUES ($1,$2,$3) RETURNING id',
    [n, ct, q]
  )
  return j.rows[0]
}

async function answerQuestion(id, answer, by) {
  await ensureTable()
  const a = String(answer || '').trim().slice(0, 2000)
  if (!a) throw new Error('回答不能为空')
  const j = await db.sql(
    `UPDATE faq_questions SET answer = $2, answered_by = $3, answered_at = now(), visible = true
      WHERE id = $1 RETURNING id`,
    [Number(id) || 0, a, String(by || '').slice(0, 60)]
  )
  return (j.rows && j.rows[0]) || null
}

async function addFaq(question, answer, sortOrder) {
  await ensureTable()
  const j = await db.sql(
    'INSERT INTO faq (question, answer, sort_order) VALUES ($1,$2,$3) RETURNING id',
    [String(question).trim(), String(answer).trim(), Number(sortOrder) || 100]
  )
  return j.rows[0]
}


async function deleteQuestion(id) {
  await ensureTable()
  const j = await db.sql('DELETE FROM faq_questions WHERE id = $1 RETURNING id', [Number(id) || 0])
  return (j.rows && j.rows[0]) || null
}

module.exports = { ensureSeed, listFaq, listAnswered, listPending, addQuestion, answerQuestion, addFaq, deleteQuestion }
