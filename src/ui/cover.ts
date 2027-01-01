const SVG_NAMESPACE = 'http://www.w3.org/2000/svg'
const MUSIC_NOTE = 'M8 5.5 19 3v11.8a2.8 2.8 0 1 1-2-2.7V7.2L10 8.8v8.5a2.8 2.8 0 1 1-2-2.7z'

function placeholder(): SVGSVGElement {
  const drawing = document.createElementNS(SVG_NAMESPACE, 'svg')
  drawing.setAttribute('viewBox', '0 0 24 24')
  const path = document.createElementNS(SVG_NAMESPACE, 'path')
  path.setAttribute('d', MUSIC_NOTE)
  path.setAttribute('fill', 'currentColor')
  drawing.append(path)
  return drawing
}

function coverImage(coverUrl: string): HTMLImageElement {
  const image = document.createElement('img')
  image.alt = ''
  image.referrerPolicy = 'no-referrer'
  image.loading = 'lazy'
  image.addEventListener('error', () => {
    image.replaceWith(placeholder())
  })
  image.src = coverUrl
  return image
}

export function cover(coverUrl: string | null): HTMLElement {
  const frame = document.createElement('div')
  frame.className = 'cover'
  frame.ariaHidden = 'true'
  frame.append(coverUrl === null ? placeholder() : coverImage(coverUrl))
  return frame
}
