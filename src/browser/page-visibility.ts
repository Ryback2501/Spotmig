export interface VisiblePage {
  readonly visibilityState: 'hidden' | 'visible'
  addEventListener(type: 'visibilitychange', listener: () => void): void
  removeEventListener(type: 'visibilitychange', listener: () => void): void
}

export class PageVisibility {
  private readonly page: VisiblePage

  constructor(page: VisiblePage) {
    this.page = page
  }

  onShown(listener: () => void): () => void {
    const notify = (): void => {
      if (this.page.visibilityState === 'visible') {
        listener()
      }
    }
    this.page.addEventListener('visibilitychange', notify)
    return () => {
      this.page.removeEventListener('visibilitychange', notify)
    }
  }
}
