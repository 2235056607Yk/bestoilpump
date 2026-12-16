(function () {
  'use strict'
  const $ = id => document.getElementById(id)
  const form = document.querySelector('.auth-panel form')
  const login = form.id === 'loginForm'
  const submit = form.querySelector('button')
  const params = new URLSearchParams(location.search)
  const next = params.get('next') || ''
  let target = '/'
  if (/^\/(?![\/\\])/.test(next)) {
    try {
      const url = new URL(next, location.origin)
      if (url.origin === location.origin && !/^\/(api|login|register)([.\/]|$)/i.test(url.pathname)) target = url.href
    } catch (_) {}
  }
  const ui = key => ZJL_UI.t(key)
  const tr = key => ZJL_I18N.t(key)
  function refresh() {
    document.querySelectorAll('.auth-panel [data-ui]').forEach(el => { el.textContent = ui(el.dataset.ui) })
    const lang = ZJL_UI.lang()
    if(!login&&lang!=='zh')$('emailTip').textContent='Password recovery requires an email address verified in My account.'
    if(login){
      $('forgot').textContent=lang==='zh'?'忘记密码？':'Forgot password?'
      $('forgot').href='/recovery.html?lang='+lang
    }
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'
    document.title = (login ? ui('login') : ui('regTitle')) + ' · BYWOP'
    const url = new URL(login ? '/register' : '/login', location.origin)
    if (next) url.searchParams.set('next', next)
    url.searchParams.set('lang', lang)
    $('switchAuth').href = url.href
  }
  document.addEventListener('zjl:lang', refresh)
  refresh()
  if (login) {
    try {
      if (localStorage.getItem('zjl_remember') === '1') {
        $('username').value = localStorage.getItem('zjl_last_user') || ''
        $('remember').checked = true
      }
    } catch (_) {}
    fetch('/api/me', { cache: 'no-store' }).then(r => r.json()).then(d => {
      if (d.user && !submit.disabled) location.replace(target)
    }).catch(() => {})
  }
  form.addEventListener('submit', async event => {
    event.preventDefault()
    if (submit.disabled) return
    const username = form.elements.username.value.trim()
    const password = form.elements.password.value
    const remember = login && $('remember').checked
    const msg = $('msg')
    const zh = ZJL_UI.lang() === 'zh'
    if (!login && password !== form.elements.password2.value) {
      msg.textContent = ui('regPwdDiff')
      return
    }
    msg.textContent = ''
    submit.disabled = true
    submit.textContent = ui('loading')
    try {
      const response = await fetch(form.action, {
        method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password, remember })
      })
      const result = await response.json()
      if (!response.ok || !result.user) {
        if (response.status === 429) msg.textContent = zh ? '操作频繁，请稍后再试' : 'Please wait a minute and try again.'
        else if (response.status === 409) msg.textContent = zh ? '账号已存在，请登录或换一个账号' : 'This account exists. Log in or choose another name.'
        else if (login && response.status === 401) msg.textContent = tr('login.err.credentials')
        else msg.textContent = zh && result.message ? result.message : ui('loadFail')
        return
      }
      try {
        if (remember) {
          localStorage.setItem('zjl_last_user', username)
          localStorage.setItem('zjl_remember', '1')
        } else {
          localStorage.removeItem('zjl_last_user')
          localStorage.removeItem('zjl_remember')
        }
      } catch (_) {}
      location.replace(target)
    } catch (_) { msg.textContent = ui('loadFail') }
    finally { submit.disabled = false; submit.textContent = login ? tr('login.submit') : ui('regBtn') }
  })
})()
