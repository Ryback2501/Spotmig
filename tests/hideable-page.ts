import type { VisiblePage } from '../src/browser/page-visibility.ts'

export class HideablePage implements VisiblePage {
  visibilityState: 'hidden' | 'visible' = 'visible'
  private readonly listeners = new Set<() => void>()

  get listenerCount(): number {
    return this.listeners.size
  }

  addEventListener(_type: 'visibilitychange', listener: () => void): void {
    this.listeners.add(listener)
  }

  removeEventListener(_type: 'visibilitychange', listener: () => void): void {
    this.listeners.delete(listener)
  }

  hide(): void {
    this.changeTo('hidden')
  }

  show(): void {
    this.changeTo('visible')
  }

  private changeTo(visibilityState: 'hidden' | 'visible'): void {
    this.visibilityState = visibilityState
    this.listeners.forEach((listener) => {
      listener()
    })
  }
}
