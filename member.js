(function () {
  'use strict'
  const $ = id => document.getElementById(id)
  const url = new URL(location.href)
  const lang=window.bywopLang,zh=lang==='zh',t=window.bywopLabel
  const displayModel = value => lang==='ru' && value==='五十铃货车' ? t(value,'Isuzu truck') : value
  const unavailable = t('暂时无法读取数据，请刷新重试。', 'Cannot load your data. Please refresh and try again.')
  const status = {
    new: t('待处理','New'), processing: t('已联系','Contacted'), quoted: t('已报价','Quoted'),
    following: t('跟进中','In progress'), won: t('已成交','Ordered'), closed: t('已关闭','Closed')
  }
  function element(tag, text, className) {
    const el = document.createElement(tag)
    if (text != null) el.textContent = text
    if (className) el.className = className
    return el
  }
  function link(text, href) {
    const el = element('a', text)
    el.href = window.BYWOPLanguages.url(href)
    return el
  }
  function signIn() {
    location.replace(window.BYWOPLanguages.url('/login')+'?next=' + encodeURIComponent(location.pathname + location.search + location.hash))
  }
  function notice(text, success = false, id = 'accountNotice') {
    $(id).classList.toggle('ok', success)
    $(id).textContent = text
  }
  async function api(path, data) {
    const options = { cache: 'no-store' }
    if (data) Object.assign(options, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
    const response = await fetch(path, options)
    const body = await response.json()
    if (response.status === 401) signIn()
    if (!response.ok) throw Error(body.error || 'storage')
    return body
  }
  function buttonAction(button, fn, where = 'accountNotice') {
    button.addEventListener('click', async () => {
      button.disabled = true
      try { await fn() }
      catch (error) {
        notice(error.message === 'full' ? t('收藏已达 200 项，请先移除部分产品。','You can save 200 products. Remove a product to continue.') : unavailable, false, where)
      } finally { button.disabled = false }
    })
  }
  function renderFavorites(favorites) {
    const area = $('favorites')
    area.replaceChildren()
    if (!favorites.length) area.append(element('p', t('还没有收藏。打开产品详情页即可收藏。','Save a product from its detail page to see it here.')))
    favorites.forEach(model => {
      const row = element('div', null, 'list-row')
      const remove = element('button', t('移除','Remove'))
      buttonAction(remove, async () => {
        await api('/api/me', {action:'remove', model})
        await load()
        notice(t('已移除收藏。','Product removed.'), true)
      })
      const detail = (zh ? '/oe/' : '/en/oe/') + encodeURIComponent(model.toLowerCase()) + '/'
      row.append(link(displayModel(model), detail), link(t('询价','Get quote'), '/quote.html?model=' + encodeURIComponent(model)), remove)
      area.append(row)
    })
  }
  function renderHistory(items) {
    const area = $('history')
    area.replaceChildren()
    $('clear').hidden = !items.length
    if (!items.length) area.append(element('p', t('最近的 30 条查询会保存在这里。','Your last 30 searches will appear here.')))
    items.forEach(query => {
      const row = element('div', null, 'list-row')
      row.append(link(query, '/?q=' + encodeURIComponent(query)), element('span', '↗'))
      area.append(row)
    })
  }
  async function loadQuotes() {
    const area = $('inquiries')
    try {
      const data = await api('/api/admin/users?quotes=mine')
      area.replaceChildren()
      if (!data.quotes.length) area.append(element('p', t('登录后提交的询盘会出现在这里。','Inquiries submitted while signed in will appear here.')))
      data.quotes.forEach(quote => {
        const row = element('div', null, 'list-row')
        row.append(element('strong', quote.id), element('time', new Date(quote.createdAt).toLocaleDateString(document.documentElement.lang)),
          element('small', status[quote.status] || quote.status), element('p', quote.items.map(item => [displayModel(item.model),window.BYWOPQuote?.describe(item)||item.oe].filter(Boolean).join(' · ') + ' × ' + item.qty).join(' · ')))
        area.append(row)
      })
    } catch (_) { area.textContent = unavailable }
  }
  let account
  async function load() {
    const data = await api('/api/me?profile=1')
    if (!data.user) { signIn(); return }
    if (account && data.user.username !== account) { location.reload(); return }
    account = data.user.username
    const level = {console:'A1',owner:'A2',b1:'B1',executor:'B2',viewer:'C1'}
    $('identity').textContent = account + ' · ' + (zh ? data.user.roleLabel : level[data.user.role] || data.user.role)
    $('loginName').value = account
    $('consoleLink').hidden = !data.user.admin
    $('change').hidden = !data.canChangePassword
    $('bindMail').hidden = !data.canChangePassword
    $('boundMail').textContent = data.recoveryEmail || ''
    if(!data.mailReady) notice(t('暂未开通邮件发送，请联系销售。','Email delivery is not available. Please contact sales for assistance.'),false,'mailNotice')
    $('bindMail').querySelector('button').disabled=!data.mailReady
    $('builtinNote').hidden = data.canChangePassword
    $('dashboard').hidden = false
    notice('')
    renderFavorites(data.favorites)
    renderHistory(data.history)
    const model = (url.searchParams.get('favorite') || '').toUpperCase()
    if (model && /^[A-Z0-9][A-Z0-9_-]{1,63}$/.test(model)) {
      url.searchParams.delete('favorite')
      history.replaceState({}, '', url.href)
      if (data.favorites.includes(model)) return notice(t('该型号已收藏。','This product is already saved.'), true)
      const pending = $('pending')
      pending.querySelector('span').textContent = model
      pending.hidden = false
      buttonAction(pending.querySelector('button'), async () => {
        await api('/api/me', {action:'favorite', model})
        pending.hidden = true
        await load()
        notice(t('已收藏 ','Saved ') + model, true)
      })
    }
  }
  buttonAction($('clear'), async () => {
    if (!confirm((window.bywopText||String)(t('确认清空查询历史？','Clear your search history?')))) return
    await api('/api/me', {action:'clearHistory'})
    renderHistory([])
  })
  buttonAction($('refreshQuotes'), loadQuotes)
  buttonAction($('signout'), async () => {
    await api('/api/logout', {})
    location.replace(window.BYWOPLanguages.url('/'))
  })
  $('bindMail').addEventListener('submit',async event=>{
    event.preventDefault()
    const btn=event.target.querySelector('button')
    if(btn.disabled)return
    btn.disabled=true
    const show=(s,ok=false)=>notice(s,ok,'mailNotice')
    show(t('发送中…','Sending…'))
    try{
      const response=await fetch('/api/me?recovery=1',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({action:'bind',email:$('bindAddress').value,password:$('bindPwd').value,lang:window.bywopLang||lang})})
      if(response.ok)show(t('请在保持当前账号登录的浏览器内打开邮件中的链接。','Check your inbox. Open the link while signed in to this account.'),true)
      else if(response.status===403)show(t('当前密码不正确。','Incorrect current password.'))
      else if(response.status===429)show(t('操作频繁，请稍后再试。','Please wait a minute and try again.'))
      else if(response.status===400)show(t('邮箱地址无效。','Invalid email address.'))
      else throw Error()
    }catch{show(t('暂时不能发送邮件，请联系销售。','Email delivery is not available. Please contact sales for assistance.'))}
    finally{$('bindPwd').value='';btn.disabled=false}
  })
  $('change').addEventListener('submit', async event => {
    event.preventDefault()
    const button = $('change').querySelector('button')
    if (button.disabled) return
    const password = $('newPwd').value
    const message = (text, success) => notice(text, success, 'passwordNotice')
    if (password !== $('confirmPwd').value) return message(t('两次密码不一致。','The new passwords do not match.'))
    if (password.length > 128 || password === $('oldPwd').value) return message(t('请使用与当前密码不同的 8–128 位新密码。','Use 8–128 characters and a different password.'))
    button.disabled = true
    try {
      await api('/api/me', { action:'password', currentPassword:$('oldPwd').value, password })
      $('change').reset()
      message(t('密码已更新，其他设备需要重新登录。','Password changed. Other devices must sign in again.'), true)
    } catch (e) {
      message(e.message === 'credentials' ? t('当前密码错误。','Incorrect current password.') : t('修改失败，请稍后重试。','Unable to change password. Please try again later.'))
    } finally { button.disabled = false }
  })
  addEventListener('pageshow', event => { if (event.persisted) location.reload() })
  load().then(() => { if (account) loadQuotes() }).catch(() => notice(unavailable))
})()
