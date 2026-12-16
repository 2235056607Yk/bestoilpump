(() => {
  const dialog=document.getElementById('certView')
  if(!dialog?.showModal)return
  const viewer=dialog.querySelector('.cert-viewport')
  const sheet=dialog.querySelector('.cert-page')
  const img=sheet.querySelector('img')
  const controls=dialog.querySelectorAll('[data-side]')
  const zoom=document.getElementById('certZoom')
  // Each page is a viewport on the same unmodified bilingual scan.
  const pages={zh:[0,795],en:[870,795],both:[0,1665]}
  let side='both',large=false
  function fit(){
    if(!dialog.open)return
    const [x,w]=pages[side]
    const scale=Math.min(viewer.clientWidth/w,viewer.clientHeight/1125)*(large?2:1)
    sheet.style.width=(scale*w)+'px'
    sheet.style.height=(scale*1125)+'px'
    img.style.width=(scale*1665)+'px'
    img.style.transform='translateX(-'+(scale*x)+'px)'
  }
  function display(selected,expand=false){
    side=selected
    large=expand
    dialog.toggleAttribute('data-zoom',large)
    zoom.setAttribute('aria-pressed',String(large))
    for(const btn of controls)btn.setAttribute('aria-pressed',String(btn.dataset.side===side))
    fit()
    viewer.scrollTo(0,0)
  }
  function toggle(e){
    const r=sheet.getBoundingClientRect()
    const x=e.currentTarget===sheet?(e.clientX-r.left)/r.width:0.5
    const y=e.currentTarget===sheet?(e.clientY-r.top)/r.height:0.5
    display(side,!large)
    if(large)viewer.scrollTo(x*sheet.clientWidth-viewer.clientWidth/2,y*sheet.clientHeight-viewer.clientHeight/2)
  }
  for(const a of document.querySelectorAll('[data-show-cert]'))a.onclick=e=>{
    if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return
    e.preventDefault()
    dialog.showModal()
    display(innerWidth>=850?'both':document.documentElement.lang.startsWith('zh')?'zh':'en')
    dialog.querySelector('[data-side="'+side+'"]').focus({preventScroll:true})
  }
  for(const btn of controls)btn.onclick=()=>display(btn.dataset.side)
  sheet.onclick=zoom.onclick=toggle
  document.getElementById('certClose').onclick=()=>dialog.close()
  dialog.onclick=e=>{if(e.target===dialog)dialog.close()}
  window.addEventListener('resize',fit)
})()
