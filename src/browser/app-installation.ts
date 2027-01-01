interface InstallOffer extends Event {
  prompt(): Promise<unknown>
}

interface Device {
  readonly userAgent: string
  readonly maxTouchPoints: number
}

interface BrowserWindow {
  addEventListener(
    type: 'beforeinstallprompt' | 'appinstalled',
    listener: (event: Event) => void,
  ): void
  matchMedia(query: string): { readonly matches: boolean }
}

function isAppleMobile({ userAgent, maxTouchPoints }: Device): boolean {
  const isIpadAsMac = userAgent.includes('Macintosh') && maxTouchPoints > 1
  return isIpadAsMac || /iPhone|iPad|iPod/.test(userAgent)
}

function isInstallOffer(event: Event): event is InstallOffer {
  return 'prompt' in event && typeof event.prompt === 'function'
}

export class AppInstallation {
  private readonly device: Device
  private readonly browserWindow: BrowserWindow
  private readonly listeners: (() => void)[] = []
  private offer: InstallOffer | null = null

  constructor(device: Device, browserWindow: BrowserWindow) {
    this.device = device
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
    return this.offer !== null && !isAppleMobile(this.device) && !this.runsAsApp()
  }

  isDoneByHand(): boolean {
    return isAppleMobile(this.device) && !this.runsAsApp()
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
