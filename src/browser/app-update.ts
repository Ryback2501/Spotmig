import { ACTIVATION_MESSAGE } from '../sw/activation-message.ts'
import type { RunningJobs } from './running-jobs.ts'

const MILLISECONDS_BETWEEN_CHECKS = 60 * 60 * 1000

interface AppBuild {
  addEventListener(type: 'statechange', listener: () => void): void
  postMessage(message: string): void
}

interface AppRegistration {
  readonly installing: AppBuild | null
  readonly waiting: AppBuild | null
  readonly active: AppBuild | null
  addEventListener(type: 'updatefound', listener: () => void): void
  update(): Promise<unknown>
}

interface ServiceWorkers {
  register(address: string): Promise<AppRegistration>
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
  private registration: AppRegistration | null = null
  private hasNewBuild = false
  private lastCheckTime = 0

  constructor(serviceWorkers: ServiceWorkers, settings: AppUpdateSettings) {
    this.serviceWorkers = serviceWorkers
    this.settings = settings
    serviceWorkers.addEventListener('controllerchange', () => {
      void this.reloadForNewBuild()
    })
  }

  onReady(listener: () => void): void {
    this.readyListeners.push(listener)
  }

  async start(): Promise<void> {
    this.lastCheckTime = this.settings.clock.now()
    const registration = await this.serviceWorkers.register('./service-worker.js')
    this.registration = registration
    this.followInstallation(registration)
    registration.addEventListener('updatefound', () => {
      this.followInstallation(registration)
    })
    this.announceNewBuild(registration)
  }

  async checkAfterAnHour(): Promise<void> {
    const now = this.settings.clock.now()
    if (this.registration !== null && now - this.lastCheckTime > MILLISECONDS_BETWEEN_CHECKS) {
      await this.registration.update()
      this.lastCheckTime = now
    }
  }

  hasToWait(): Promise<boolean> {
    return this.settings.runningJobs.isAnyRunning()
  }

  async apply(): Promise<void> {
    if (!(await this.hasToWait())) {
      this.registration?.waiting?.postMessage(ACTIVATION_MESSAGE)
    }
  }

  private followInstallation(registration: AppRegistration): void {
    registration.installing?.addEventListener('statechange', () => {
      this.announceNewBuild(registration)
    })
  }

  private announceNewBuild({ active, waiting }: AppRegistration): void {
    if (active === null || waiting === null) {
      return
    }
    this.hasNewBuild = true
    for (const listener of this.readyListeners) {
      listener()
    }
  }

  private async reloadForNewBuild(): Promise<void> {
    if (this.hasNewBuild) {
      await this.settings.runningJobs.waitForThisTab()
      this.settings.reloadPage()
    }
  }
}
