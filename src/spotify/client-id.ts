type ClientIdCheck =
  { readonly status: 'valid'; readonly clientId: string } | { readonly status: 'empty' | 'invalid' }

const CLIENT_ID = /^[0-9a-f]{32}$/

export function clientIdCheck(text: string): ClientIdCheck {
  const clientId = text.trim()
  if (clientId === '') {
    return { status: 'empty' }
  }
  return CLIENT_ID.test(clientId) ? { status: 'valid', clientId } : { status: 'invalid' }
}
