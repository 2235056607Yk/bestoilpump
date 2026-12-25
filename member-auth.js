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
  const {url:local,lang}=window.BYWOPLanguages
  const t=window.bywopLabel
  const labels={
    regPwdDiff:t('两次输入的密码不一致。','The new passwords do not match.'),
    loading:t('处理中…','Loading…'),loadFail:t('操作失败，请稍后重试。','Please try again later.'),
    'login.err.credentials':t('账号或密码错误。','Incorrect username or password.'),
    'login.submit':t('登录','Log in'),regBtn:t('注册','Sign up')
  }
  const ui=key=>labels[key],tr=ui
  const nextPage=new URL(target,location.origin)
  target=local(nextPage.pathname+nextPage.search+nextPage.hash)
  const portal=login && ['/admin','/admin/','/admin.html'].includes(nextPage.pathname)
  if(portal){
    document.querySelector('.auth-panel h1').textContent={zh:'管理员后台',en:'Admin Portal',es:'Administración',ru:'Панель администратора'}[lang]
    $('switchAuth').hidden=true
  }
  const switchUrl=new URL(local(login?'/register':'/login'), location.origin)
  if(next)switchUrl.searchParams.set('next',target)
  $('switchAuth').href=switchUrl.href
  if (login) {
    try {
      if (localStorage.getItem('zjl_remember') === '1') {
        $('username').value = localStorage.getItem('zjl_last_user') || ''
        $('remember').checked = true
      }
    } catch (_) {}
    fetch('/api/me', { cache: 'no-store' }).then(r => r.json()).then(d => {
      if (d.user && (!portal || d.user.admin) && !submit.disabled) location.replace(target)
    }).catch(() => {})
  }
  form.addEventListener('submit', async event => {
    event.preventDefault()
    if (submit.disabled) return
    const username = form.elements.username.value.trim()
    const password = form.elements.password.value
    const remember = login && $('remember').checked
    const msg = $('msg')
    const zh = lang === 'zh'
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
        body: JSON.stringify({ username, password, remember, portal })
      })
      const result = await response.json()
      if (!response.ok || !result.user) {
        if (response.status === 429) msg.textContent = t('操作频繁，请稍后再试','Please wait a minute and try again.')
        else if (response.status === 409) msg.textContent = t('账号已存在，请登录或换一个账号','This account exists. Log in or choose another name.')
        else if (portal && response.status===403) msg.textContent={zh:'请使用有后台权限的账号登录。',en:'Sign in with an administrator account.',es:'Inicia sesión con una cuenta de administrador.',ru:'Войдите с учётной записью администратора.'}[lang]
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
