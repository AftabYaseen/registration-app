// Posts the Accept Hosted token to Authorize.net. The token never goes in the URL.
export function redirectToAcceptHosted({ token, url }) {
  if (!token || !url || typeof document === 'undefined') return
  const form = document.createElement('form')
  form.method = 'POST'
  form.action = url
  const input = document.createElement('input')
  input.type = 'hidden'
  input.name = 'token'
  input.value = token
  form.appendChild(input)
  document.body.appendChild(form)
  form.submit()
}
