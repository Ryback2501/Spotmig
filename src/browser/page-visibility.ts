export interface VisiblePage {
  readonly visibilityState: 'hidden' | 'visible'
  addEventListener(type: 'visibilitychange', listener: () => void): void
  removeEventListener(type: 'visibilitychange', listener: () => void): void
}

interface VisibilityListener {
  pageHidden?(): void
  pageShown(): void
}

export class PageVisibility {
  private readonly page: VisiblePage

  constructor(page: VisiblePage) {
    this.page = page
  }

  follow(visibilityListener: VisibilityListener): () => void {
    const notify = (): void => {
      if (this.page.visibilityState === 'visible') {
        visibilityListener.pageShown()
      } else {
        visibilityListener.pageHidden?.()
      }
    }
    this.page.addEventListener('visibilitychange', notify)
    return () => {
      this.page.removeEventListener('visibilitychange', notify)
    }
  }
}
