export function liveRegion(className: string): HTMLElement {
  const region = document.createElement('p')
  region.className = className
  region.role = 'status'
  return region
}

export function showLiveText(liveRegion: HTMLElement, text: string): void {
  if (liveRegion.textContent !== text) {
    liveRegion.textContent = text
  }
}
