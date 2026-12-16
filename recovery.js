(()=>{
 const $=id=>document.getElementById(id),u=new URL(location.href)
 const lang=window.bywopLang||u.searchParams.get('lang')||'zh'
 const t=(z,e)=>lang==='zh'?z:e
 const token=u.hash.slice(1),mode=u.searchParams.get('mode')
 const bind=mode==='bind',reset=mode==='reset',link=bind||reset
 document.documentElement.lang=lang
 const invalid=t('链接无效或已过期，请重新申请。','This link is invalid or expired. Request a new one.')
 const unavailable=t('暂时不能发送邮件，请联系销售。','Email delivery is not available. Please contact sales for assistance.')
 $('title').textContent=bind?t('验证邮箱','Verify your email'):reset?t('重置密码','Reset password'):t('找回密码','Password recovery')
 document.title=$('title').textContent+' · BYWOP'
 $('login').textContent=t('返回登录','Back to login')
 $('login').href='/login?lang='+lang
 $('intro').textContent=bind?t('请先登录发起申请的账号。','You must sign in to the account that requested this link.'):reset?'':t('输入账号和已验证的邮箱地址。','Enter your account name and verified email address.')
 const labels=[t('账号','Username'),t('邮箱地址','Email address'),t('新密码（8–128 位）','New password (8–128 characters)'),t('确认新密码','Confirm new password')]
 document.querySelectorAll('fieldset label').forEach((el,i)=>el.textContent=labels[i])
 if(!bind){const box=$(reset?'passwords':'ask');box.hidden=box.disabled=false}
 const btn=$('submit')
 if(!link)fetch('/api/me?recovery=1',{cache:'no-store'}).then(r=>r.json()).then(d=>{
   if(d.ready===false){btn.disabled=true;$('ask').disabled=true;$('msg').textContent=unavailable}
 }).catch(()=>{})
 btn.textContent=bind?t('确认绑定','Confirm email'):reset?t('重置密码','Reset password'):t('发送重置链接','Send reset link')
 if(link&&!/^[a-f0-9]{64}$/.test(token)){$('recover').hidden=true;$('msg').textContent=invalid}
 $('recover').onsubmit=async e=>{
   e.preventDefault()
   if(btn.disabled)return
   if(reset&&$('pwd').value!==$('again').value){$('msg').textContent=t('两次密码不一致。','The new passwords do not match.');return}
   const body=link?{action:'redeem',mode,token,password:$('pwd').value}:{action:'reset',username:$('user').value.trim(),email:$('email').value.trim(),lang}
   btn.disabled=true
   try{
     const r=await fetch('/api/me?recovery=1',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
     if(!r.ok){
       $('msg').textContent=r.status===429?t('请稍后重试。','Please wait a minute and try again.'):r.status===400?(link?invalid:t('邮箱地址无效。','Invalid email address.')):r.status===401?t('请先登录申请绑定的账号。','You must sign in to the account that requested this link.'):unavailable
       return
     }
     $('msg').textContent=bind?t('邮箱已验证，今后可用于找回密码。','Email verified. You can now use it to reset your password.'):reset?t('密码已更新，请使用新密码登录。','Password updated. Log in with your new password.'):t('如果账号和邮箱匹配，将发送 20 分钟内有效的链接。请同时检查垃圾邮件。','If the details match, a link valid for 20 minutes will be sent. Check your spam folder.')
     $('recover').reset();$('recover').hidden=true;$('intro').hidden=true
     if(link)history.replaceState(null,'','/recovery.html?lang='+lang)
   }catch{$('msg').textContent=unavailable}finally{btn.disabled=false}
 }
})()
