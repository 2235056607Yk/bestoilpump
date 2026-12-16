(() => {
  const dialog = document.getElementById('honorView')
  if (!dialog?.showModal) return
  const links = [...document.querySelectorAll('#honors .honor-item')]
  const find = selector => dialog.querySelector(selector)
  const pane = find('.cert-viewport')
  const image = find('img')
  const zoom = find('[data-zoom-toggle]')
  let current = 0

  function setZoom(large, x = .5, y = .5) {
    if (large && !image.naturalWidth) return
    dialog.toggleAttribute('data-zoom', large)
    zoom.setAttribute('aria-pressed', String(large))
    const ratio = image.naturalWidth / image.naturalHeight
    const width = 2 * Math.min(pane.clientWidth, pane.clientHeight * ratio)
    image.style.width = large ? width + 'px' : ''
    image.style.height = large ? width / ratio + 'px' : ''
    pane.scrollTo(large ? width * x - pane.clientWidth / 2 : 0,
      large ? width / ratio * y - pane.clientHeight / 2 : 0)
  }

  function show(index) {
    current = (index + links.length) % links.length
    const item = links[current]
    const title = item.querySelector('[data-full-title]').textContent
    find('#honorTitle').textContent = image.alt = title
    find('[data-period]').textContent = item.querySelector('small').textContent
    find('[data-ref]').textContent = item.dataset.number
    find('[data-position]').textContent = (current + 1) + ' / ' + links.length
    find('[data-original]').href = image.src = item.href
    setZoom(false)
  }

  links.forEach((link, index) => link.addEventListener('click', e => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    show(index)
    dialog.showModal()
    find('[data-close]').focus({preventScroll:true})
  }))
  find('[data-close]').onclick = () => dialog.close()
  find('[data-prev]').onclick = () => show(current - 1)
  find('[data-next]').onclick = () => show(current + 1)
  zoom.onclick = () => setZoom(!dialog.hasAttribute('data-zoom'))
  image.onclick = e => {
    const box = image.getBoundingClientRect()
    const scale = Math.min(box.width / image.naturalWidth, box.height / image.naturalHeight)
    const dx = (e.clientX - box.left - box.width / 2) / (scale * image.naturalWidth)
    const dy = (e.clientY - box.top - box.height / 2) / (scale * image.naturalHeight)
    setZoom(!dialog.hasAttribute('data-zoom'), .5 + dx, .5 + dy)
  }
  dialog.onclick = e => { if (e.target === dialog) dialog.close() }
  dialog.onkeydown = e => {
    if (dialog.hasAttribute('data-zoom')) return
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      show(current + (e.key === 'ArrowLeft' ? -1 : 1))
    }
  }
  window.addEventListener('resize', () => { if (dialog.open) setZoom(false) })
})()
