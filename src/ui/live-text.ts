export function showLiveText(liveRegion: HTMLElement, text: string): void {
  if (liveRegion.textContent !== text) {
    liveRegion.textContent = text
  }
}
