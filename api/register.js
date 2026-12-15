'use strict'

// 注册页 + 注册接口
// GET  /register   -> 注册表单
// POST /api/register { username, password }  -> 创建 C1 账号（viewer）

const {
  kvEnabled,
  kvGetUser,
  createUser,
  makePassword,
} = require('./_lib/store')
const { findUser, roleLabel, publicUser, createSession, setCookie, json, readJson } = require('./_lib/auth')

const SITE = '玉环缤元机械有限公司'
const BASE = 'https://www.bestoilpump.com'

const CSS = `body{font-family:-apple-system,"Microsoft YaHei",Arial,sans-serif;background:#f2f5fa;color:#18181b;margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center}
.card{width:400px;background:#fff;border:1px solid #e6e6ea;border-radius:14px;padding:28px 26px;box-shadow:0 18px 50px rgba(20,40,80,.08)}
h1{font-size:20px;margin:0 0 6px}
.sub{font-size:13px;color:#8b8b94;margin-bottom:20px}
label{display:block;font-size:13px;color:#8b8b94;margin:14px 0 6px}
input{width:100%;box-sizing:border-box;padding:11px 12px;border:1px solid #d5d5dd;border-radius:9px;font-size:15px;outline:none}
input:focus{border-color:#c8102e}
button{margin-top:20px;width:100%;padding:12px;border:0;border-radius:9px;background:#c8102e;color:#fff;font-size:16px;cursor:pointer}
button:disabled{opacity:.6;cursor:default}
.msg{margin-top:14px;font-size:13px;line-height:1.6}
.err{color:#c62828}.ok{color:#1b7a3d}
.links{margin-top:18px;font-size:13px;color:#8b8b94;display:flex;justify-content:space-between}
.links a{color:#c8102e;text-decoration:none}
.head-row{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:6px}
.head-row h1{margin:0}
.lang-sel{padding:7px 10px;border:1px solid #d5d5dd;border-radius:8px;background:#fff;color:#18181b;font-size:14px;outline:none;cursor:pointer}
.lang-sel:focus{border-color:#c8102e}

.top{position:fixed;top:16px;right:20px;display:flex;gap:10px;font-size:14px}
.top a{color:#c8102e;text-decoration:none}`

function page() {
  return `<!doctype html><html lang="zh-CN"><head>
<meta charset="utf-8"><link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48 64x64" /><link rel="icon" type="image/png" sizes="48x48" href="/favicon-48.png" /><link rel="icon" type="image/png" sizes="96x96" href="/favicon-96.png" /><link rel="icon" type="image/png" sizes="144x144" href="/favicon-144.png" /><link rel="icon" type="image/png" sizes="192x192" href="/favicon-192.png" /><link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png"><link rel="shortcut icon" href="/favicon.ico"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>注册账号 - ${SITE}</title>
<meta name="robots" content="noindex,follow">
<style>${CSS}</style></head><body>
<div class="top"><a href="/login" data-ui="login">登录</a><a href="/app.html" data-ui="goSearch">OE 查询</a></div>
<div class="card">
  <div class="head-row">
    <select id="langSel" class="lang-sel" aria-label="Language">
      <option value="zh">中文</option>
      <option value="en">English</option>
      <option value="es">Español</option>
      <option value="fr">Français</option>
      <option value="de">Deutsch</option>
      <option value="pt">Português</option>
      <option value="ru">Русский</option>
      <option value="ja">日本語</option>
      <option value="ko">한국어</option>
      <option value="ar">العربية</option>
      <option value="hi">हिन्दी</option>
      <option value="it">Italiano</option>
      <option value="tr">Türkçe</option>
      <option value="vi">Tiếng Việt</option>
      <option value="th">ไทย</option>
      <option value="id">Bahasa Indonesia</option>
    </select>
    <h1 data-ui="regTitle">注册账号</h1>
  </div>
  <div class="sub" data-ui="regSub">注册后为 C1 级，可免登录搜索 OE 码。</div>
  <form id="f">
    <label for="u" data-ui="accLabel">账号（3–32 位，字母/数字/下划线）</label>
    <input id="u" name="username" autocomplete="username" data-ui-ph="accPh" placeholder="例如 zhangsan2026">
    <label for="p" data-ui="pwdLabel">密码（至少 8 位）</label>
    <input id="p" name="password" type="password" autocomplete="new-password" data-ui-ph="regBadPwd" placeholder="至少 8 位">
    <label for="p2" data-ui="pwd2Label">确认密码</label>
    <input id="p2" name="password2" type="password" autocomplete="new-password" data-ui-ph="pwd2Label" placeholder="再输入一次">
    <button id="b" type="submit" data-ui="regBtn">注册</button>
  </form>
  <div class="msg" id="m"></div>
  <div class="links"><a href="/login" data-ui="haveAccount">已有账号，去登录</a><a href="/app.html" data-ui="goSearch">先去搜索 OE</a></div>
</div>
<script>
(function(){
  var f=document.getElementById('f'), b=document.getElementById('b'), m=document.getElementById('m');
  function show(t,cls){ m.className='msg '+(cls||''); m.textContent=t; }
  f.addEventListener('submit', function(e){
    e.preventDefault();
    var u=document.getElementById('u').value.trim();
    var p=document.getElementById('p').value;
    var p2=document.getElementById('p2').value;
    if(!/^[A-Za-z0-9_]{3,32}$/.test(u)){ show((window.ZJL_UI?ZJL_UI.t('regBadAcc'):'账号格式不正确'),'err'); return; }
    if(p.length<8){ show((window.ZJL_UI?ZJL_UI.t('regBadPwd'):'密码太短'),'err'); return; }
    if(p!==p2){ show((window.ZJL_UI?ZJL_UI.t('regPwdDiff'):'密码不一致'),'err'); return; }
    b.disabled=true; b.textContent=(window.ZJL_UI?ZJL_UI.t('loading'):'注册中…'); show('');
    fetch('/api/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:u,password:p})})
      .then(function(r){ return r.json().then(function(d){ return {ok:r.ok,d:d}; }); })
      .then(function(x){
        if(!x.ok){ show(x.d.message || (window.ZJL_UI?ZJL_UI.t('loadFail'):'注册失败'),'err'); b.disabled=false; b.textContent=(window.ZJL_UI?ZJL_UI.t('regBtn'):'注册'); return; }
        show((window.ZJL_UI?ZJL_UI.t('regSuccess'):'注册成功'),'ok');
        setTimeout(function(){ location.href='/app.html'; }, 800);
      })
      .catch(function(){ show((window.ZJL_UI?ZJL_UI.t('loadFail'):'网络异常'),'err'); b.disabled=false; b.textContent=(window.ZJL_UI?ZJL_UI.t('regBtn'):'注册'); });
  });
})();
</script>
<script src="/ui-i18n.js"></script>
<script>
(function () {
  try {
    var q = new URLSearchParams(location.search).get('lang');
    if (q) localStorage.setItem('zjl_lang', q);
  } catch (e) {}
  function apply() {
    if (!window.ZJL_UI) return;
    Array.prototype.forEach.call(document.querySelectorAll('[data-ui]'), function (el) {
      el.textContent = ZJL_UI.t(el.getAttribute('data-ui'));
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-ui-ph]'), function (el) {
      el.setAttribute('placeholder', ZJL_UI.t(el.getAttribute('data-ui-ph')));
    });
    document.documentElement.lang = (ZJL_UI.lang && ZJL_UI.lang()) || 'zh';
    var b = document.getElementById('b');
    if (b && !b.disabled) b.textContent = ZJL_UI.t('regBtn');
  }
  var sel = document.getElementById('langSel');
  if (sel) {
    var saved = 'zh';
    try { saved = localStorage.getItem('zjl_lang') || 'zh'; } catch (e) {}
    if (!Array.prototype.some.call(sel.options, function (o) { return o.value === saved; })) saved = 'zh';
    sel.value = saved;
    sel.addEventListener('change', function () {
      try { localStorage.setItem('zjl_lang', sel.value); } catch (e) {}
      apply();
      var b = document.getElementById('b');
      if (b && !b.disabled) b.textContent = ZJL_UI.t('regBtn');
      document.documentElement.lang = sel.value;
    });
  }
  apply();
  window.addEventListener('load', apply);
})();
</script>
</body></html>`
}

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
}

module.exports = async function handler(req, res) {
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

  const body = await readJson(req)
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
      message: '注册功能尚未启用：需要管理员先开通 Vercel KV / Upstash Redis（免费额度即可），配置 KV_REST_API_URL 与 KV_REST_API_TOKEN 后自动可用。',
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


