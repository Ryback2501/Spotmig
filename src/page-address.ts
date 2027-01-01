const LOOPBACK_HOST = '127.0.0.1'

export function redirectUri(pageAddress: string): string {
  return new URL('.', pageAddress).href
}

export function loopbackPageAddress(pageAddress: string): string | null {
  const url = new URL(pageAddress)
  if (url.hostname !== 'localhost') {
    return null
  }
  url.hostname = LOOPBACK_HOST
  return url.href
}
