'use strict'

const { kvEnabled, kvGetUser, createUser, makePassword } = require('./_lib/store')
const { findUser, publicUser, createSession, setCookie, json, readJson } = require('./_lib/auth')

function page() {
  return `<!doctype html><html lang="zh-CN"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,follow"><title>注册账号 · BYWOP</title>
<link rel="icon" href="/favicon.ico"><link rel="stylesheet" href="/member.css">
</head><body>
<div id="bywop-nav"></div><script defer src="/bywop-nav.js"></script>
<main class="auth-shell">
  <section class="member-panel auth-panel">
    <div class="mark">BYWOP</div>
    <h1 data-ui="regTitle">注册账号</h1>
    <p data-ui="regSub">注册后可保存收藏与查询记录。</p>
    <p id="emailTip">找回密码需先在个人中心验证邮箱。</p>
    <form id="f" method="post" action="/api/register">
      <label for="u" data-ui="accLabel">账号（3–32 位，字母、数字或下划线）</label>
      <input id="u" name="username" autocomplete="username" autocapitalize="none" pattern="[A-Za-z0-9_]{3,32}" minlength="3" maxlength="32" required>
      <label for="p" data-ui="pwdLabel">密码（至少 8 位）</label>
      <input id="p" name="password" type="password" autocomplete="new-password" minlength="8" required>
      <label for="p2" data-ui="pwd2Label">确认密码</label>
      <input id="p2" name="password2" type="password" autocomplete="new-password" minlength="8" required>
      <button class="primary" type="submit" id="b" data-ui="regBtn">注册</button>
    </form>
    <div id="msg" role="alert"></div>
    <a id="switchAuth" class="switch" href="/login" data-ui="haveAccount">已有账号，去登录</a>
    <a class="search-link" href="/" data-ui="goSearch">先去查 OE 码</a>
  </section>
</main>
<script src="/member-auth.js"></script>
</body></html>`
}

module.exports = async function handler(req, res) {
  if (req.method === "GET" && require("./_lib/public-page").prepare(req,res)) return
  // 表单页
  if (req.method === 'GET') {
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    res.setHeader('Cache-Control', 'public, max-age=600')
    return res.status(200).send(page())
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST')
    return json(res, 405, { message: 'Method Not Allowed' })
  }

  if (!require('./_lib/account-limit').allow(req, res, 'register', 10)) return json(res, 429, { message: '请稍后重试' })
  const body = await readJson(req) || {}
  const username = String(body.username || '').trim()
  const password = String(body.password || '')

  if (!/^[A-Za-z0-9_]{3,32}$/.test(username)) {
    return json(res, 400, { message: '账号需 3–32 位，仅字母、数字、下划线' })
  }
  if (password.length < 8 || password.length > 128) {
    return json(res, 400, { message: '密码长度需为 8–128 位' })
  }
  if (!kvEnabled()) {
    return json(res, 503, {
      message: '注册服务暂时不可用，请稍后重试',
    })
  }

  // 不能与内置账号重名
  if (findUser(username)) {
    return json(res, 409, { message: '该账号已存在' })
  }
  const exist = await kvGetUser(username)
  if (exist) {
    return json(res, 409, { message: '该账号已存在' })
  }

  const p = makePassword(password)
  const user = {
    username,
    role: 'viewer',            // C1
    active: true,
    salt: p.salt,
    hash: p.hash,
    iterations: p.iterations,
    keylen: p.keylen,
    digest: p.digest,
    createdAt: new Date().toISOString(),
  }
  try {
    if (!await createUser(user)) return json(res, 409, { message: '该账号已存在' })
  } catch (e) {
    return json(res, 503, { message: '注册服务暂时不可用，请稍后重试' })
  }

  // 注册即登录
  setCookie(res, createSession(user, false), 0)
  return json(res, 200, { ok: true, user: publicUser(user) })
}



