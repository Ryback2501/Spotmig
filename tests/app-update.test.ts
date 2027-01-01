import { expect, it } from 'vitest'

import { AppUpdate } from '../src/browser/app-update.ts'
import { RunningJobs } from '../src/browser/running-jobs.ts'

const MINUTE = 60_000

class FakeVersion extends EventTarget {
  readonly messages: string[] = []

  postMessage(message: string): void {
    this.messages.push(message)
  }
}

class FakeVersions extends EventTarget {
  installing: FakeVersion | null = null
  waiting: FakeVersion | null = null
  active: FakeVersion | null = new FakeVersion()
  checkCount = 0

  update(): Promise<void> {
    this.checkCount += 1
    return Promise.resolve()
  }

  install(version: FakeVersion): void {
    this.installing = version
    this.dispatchEvent(new Event('updatefound'))
    this.installing = null
    this.waiting = version
    version.dispatchEvent(new Event('statechange'))
  }
}

class FakeServiceWorkers extends EventTarget {
  readonly versions = new FakeVersions()

  register(): Promise<FakeVersions> {
    return Promise.resolve(this.versions)
  }
}

class OpenedApp {
  readonly serviceWorkers = new FakeServiceWorkers()
  readonly runningJobs = new RunningJobs(null)
  readonly events: string[] = []
  now = 0
  readonly appUpdate = new AppUpdate(this.serviceWorkers, {
    runningJobs: this.runningJobs,
    clock: { now: () => this.now },
    reloadPage: () => {
      this.events.push('reloaded')
    },
  })

  constructor() {
    this.appUpdate.onReady(() => {
      this.events.push('ready')
    })
  }
}

it('says that a version found before is ready', async () => {
  const { appUpdate, events, serviceWorkers } = new OpenedApp()
  serviceWorkers.versions.waiting = new FakeVersion()

  await appUpdate.start()

  expect(events).toEqual(['ready'])
})

it('says nothing about the first version, and does not reload for it', async () => {
  const { appUpdate, events, serviceWorkers } = new OpenedApp()
  serviceWorkers.versions.active = null
  await appUpdate.start()

  serviceWorkers.versions.install(new FakeVersion())
  serviceWorkers.dispatchEvent(new Event('controllerchange'))
  await Promise.resolve()

  expect(events).toEqual([])
})

it('activates a new version only when asked, and then reloads', async () => {
  const { appUpdate, events, serviceWorkers } = new OpenedApp()
  await appUpdate.start()
  const newVersion = new FakeVersion()
  serviceWorkers.versions.install(newVersion)
  const earlyMessages = [...newVersion.messages]

  await appUpdate.apply()
  serviceWorkers.dispatchEvent(new Event('controllerchange'))

  await expect.poll(() => events).toEqual(['ready', 'reloaded'])
  expect(earlyMessages).toEqual([])
  expect(newVersion.messages).toEqual(['activate'])
})

it('does not activate a new version while a job runs', async () => {
  const { appUpdate, runningJobs, serviceWorkers } = new OpenedApp()
  await appUpdate.start()
  const newVersion = new FakeVersion()
  serviceWorkers.versions.install(newVersion)
  void runningJobs.markDuring(new Promise(() => undefined))

  await appUpdate.apply()

  expect(await appUpdate.hasToWait()).toBe(true)
  expect(newVersion.messages).toEqual([])
})

it('reloads only after its own job has stopped, when another tab updates', async () => {
  const { appUpdate, events, runningJobs, serviceWorkers } = new OpenedApp()
  await appUpdate.start()
  serviceWorkers.versions.install(new FakeVersion())
  const jobEvents = new EventTarget()
  const job = new Promise<void>((resolve) => {
    jobEvents.addEventListener('stop', () => {
      resolve()
    })
  })
  const markedJob = runningJobs.markDuring(job)

  serviceWorkers.dispatchEvent(new Event('controllerchange'))
  await appUpdate.hasToWait()
  const eventsWhileRunning = [...events]
  jobEvents.dispatchEvent(new Event('stop'))
  await markedJob

  expect(eventsWhileRunning).toEqual(['ready'])
  await expect.poll(() => events).toEqual(['ready', 'reloaded'])
})

it('looks for a new version again only after more than an hour', async () => {
  const openedApp = new OpenedApp()
  const { appUpdate, serviceWorkers } = openedApp
  await appUpdate.start()
  const checkCounts: number[] = []

  openedApp.now = 60 * MINUTE
  await appUpdate.checkAfterAnHour()
  checkCounts.push(serviceWorkers.versions.checkCount)
  openedApp.now = 61 * MINUTE
  await appUpdate.checkAfterAnHour()
  checkCounts.push(serviceWorkers.versions.checkCount)
  openedApp.now = 62 * MINUTE
  await appUpdate.checkAfterAnHour()
  checkCounts.push(serviceWorkers.versions.checkCount)

  expect(checkCounts).toEqual([0, 1, 1])
})
