const LOOPBACK_ADDRESS = '127.0.0.1'

export function redirectUri(pageAddress: string): string {
  return new URL('.', pageAddress).href
}

export function loopbackAddress(pageAddress: string): string | null {
  const url = new URL(pageAddress)
  if (url.hostname !== 'localhost') {
    return null
  }
  url.hostname = LOOPBACK_ADDRESS
  return url.href
}
