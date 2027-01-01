type ClientIdEntry =
  { readonly status: 'valid'; readonly clientId: string } | { readonly status: 'empty' | 'invalid' }

const CLIENT_ID = /^[0-9a-f]{32}$/

export function clientIdEntry(text: string): ClientIdEntry {
  const clientId = text.trim()
  if (clientId === '') {
    return { status: 'empty' }
  }
  return CLIENT_ID.test(clientId) ? { status: 'valid', clientId } : { status: 'invalid' }
}
