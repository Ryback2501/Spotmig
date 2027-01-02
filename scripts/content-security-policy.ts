import type { Plugin } from 'vite'

const POLICY = [
  "default-src 'none'",
  'connect-src https://api.spotify.com https://accounts.spotify.com',
  "img-src 'self' data: https://*.scdn.co https://*.spotifycdn.com",
  "script-src 'self'",
  "style-src 'self'",
  "manifest-src 'self'",
  "worker-src 'self'",
  "form-action 'none'",
  "base-uri 'none'",
].join('; ')

export function contentSecurityPolicy(): Plugin {
  return {
    name: 'content-security-policy',
    apply: 'build',
    transformIndexHtml: (page) =>
      page.replace(
        '<head>',
        `<head>\n    <meta http-equiv="Content-Security-Policy" content="${POLICY}" />`,
      ),
  }
}
