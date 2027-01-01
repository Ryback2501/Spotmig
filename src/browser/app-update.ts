import type { RunningJobs } from './running-jobs.ts'

const MILLISECONDS_BETWEEN_CHECKS = 60 * 60 * 1000

interface AppVersion {
  addEventListener(type: 'statechange', listener: () => void): void
  postMessage(message: string): void
}

interface AppVersions {
  readonly installing: AppVersion | null
  readonly waiting: AppVersion | null
  readonly active: AppVersion | null
  addEventListener(type: 'updatefound', listener: () => void): void
  update(): Promise<unknown>
}

interface ServiceWorkers {
  register(address: string): Promise<AppVersions>
  addEventListener(type: 'controllerchange', listener: () => void): void
}

interface AppUpdateSettings {
  readonly runningJobs: RunningJobs
  readonly clock: { now(): number }
  reloadPage(): void
}

export class AppUpdate {
  private readonly serviceWorkers: ServiceWorkers
  private readonly settings: AppUpdateSettings
  private readonly readyListeners: (() => void)[] = []
  private versions: AppVersions | null = null
  private lastCheckTime = 0

  constructor(serviceWorkers: ServiceWorkers, settings: AppUpdateSettings) {
    this.serviceWorkers = serviceWorkers
    this.settings = settings
  }

  onReady(listener: () => void): void {
    this.readyListeners.push(listener)
  }

  async start(): Promise<void> {
    this.lastCheckTime = this.settings.clock.now()
    const versions = await this.serviceWorkers.register('./service-worker.js')
    this.versions = versions
    this.followInstallation(versions)
    versions.addEventListener('updatefound', () => {
      this.followInstallation(versions)
    })
    this.announceNewVersion(versions)
  }

  async checkAfterAnHour(): Promise<void> {
    const now = this.settings.clock.now()
    if (this.versions !== null && now - this.lastCheckTime > MILLISECONDS_BETWEEN_CHECKS) {
      await this.versions.update()
      this.lastCheckTime = now
    }
  }

  hasToWait(): Promise<boolean> {
    return this.settings.runningJobs.isAnyRunning()
  }

  async apply(): Promise<void> {
    if (!(await this.hasToWait())) {
      this.versions?.waiting?.postMessage('activate')
    }
  }

  private followInstallation(versions: AppVersions): void {
    versions.installing?.addEventListener('statechange', () => {
      this.announceNewVersion(versions)
    })
  }

  private announceNewVersion({ active, waiting }: AppVersions): void {
    if (active === null || waiting === null) {
      return
    }
    this.serviceWorkers.addEventListener('controllerchange', this.reloadOnceStopped)
    for (const listener of this.readyListeners) {
      listener()
    }
  }

  private readonly reloadOnceStopped = (): void => {
    void this.settings.runningJobs.waitForThisTab().then(() => {
      this.settings.reloadPage()
    })
  }
}
