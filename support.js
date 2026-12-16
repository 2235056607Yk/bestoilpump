(() => {
  const form = document.getElementById('support-form')
  const button = form.querySelector('button')
  const message = form.querySelector('[role=status]')
  form.addEventListener('submit', async event => {
    event.preventDefault()
    if (button.disabled) return
    const question = form.elements.question.value.trim()
    if (!question) {
      message.textContent = 'Enter your question first.'
      form.elements.question.focus()
      return
    }
    button.disabled = true
    message.textContent = 'Sending…'
    try {
      const response = await fetch('/service', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({question, contact: form.elements.contact.value.trim()})
      })
      if (!response.ok || !(await response.json()).ok) throw Error()
      message.textContent = 'Question received. Published replies appear on this page.'
      form.reset()
    } catch {
      message.textContent = 'We could not confirm receipt. Please try again or contact sales.'
    } finally {
      button.disabled = false
    }
  })
})()
