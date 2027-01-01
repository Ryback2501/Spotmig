interface InstallOffer extends Event {
  prompt(): Promise<unknown>
}

interface BrowserWindow {
  addEventListener(
    type: 'beforeinstallprompt' | 'appinstalled',
    listener: (event: Event) => void,
  ): void
  matchMedia(query: string): { readonly matches: boolean }
}

function isInstallOffer(event: Event): event is InstallOffer {
  return 'prompt' in event && typeof event.prompt === 'function'
}

export class AppInstallation {
  private readonly browserWindow: BrowserWindow
  private readonly listeners: (() => void)[] = []
  private offer: InstallOffer | null = null

  constructor(browserWindow: BrowserWindow) {
    this.browserWindow = browserWindow
    browserWindow.addEventListener('beforeinstallprompt', (event) => {
      if (isInstallOffer(event)) {
        event.preventDefault()
        this.changeOffer(event)
      }
    })
    browserWindow.addEventListener('appinstalled', () => {
      this.changeOffer(null)
    })
  }

  isOffered(): boolean {
    return this.offer !== null && !this.runsAsApp()
  }

  async start(): Promise<void> {
    const offer = this.offer
    this.changeOffer(null)
    await offer?.prompt()
  }

  onChange(listener: () => void): void {
    this.listeners.push(listener)
  }

  private runsAsApp(): boolean {
    return this.browserWindow.matchMedia('(display-mode: standalone)').matches
  }

  private changeOffer(offer: InstallOffer | null): void {
    this.offer = offer
    for (const listener of this.listeners) {
      listener()
    }
  }
}
