import { expect, it } from 'vitest'

import { AppUpdate } from '../src/browser/app-update.ts'
import { RunningJobs } from '../src/browser/running-jobs.ts'

const MINUTE = 60_000

class FakeBuild extends EventTarget {
  readonly messages: string[] = []

  postMessage(message: string): void {
    this.messages.push(message)
  }
}

class FakeRegistration extends EventTarget {
  installing: FakeBuild | null = null
  waiting: FakeBuild | null = null
  active: FakeBuild | null = new FakeBuild()
  checkCount = 0

  update(): Promise<void> {
    this.checkCount += 1
    return Promise.resolve()
  }

  install(build: FakeBuild): void {
    this.installing = build
    this.dispatchEvent(new Event('updatefound'))
    this.installing = null
    this.waiting = build
    build.dispatchEvent(new Event('statechange'))
  }
}

class FakeServiceWorkers extends EventTarget {
  readonly registration = new FakeRegistration()

  register(): Promise<FakeRegistration> {
    return Promise.resolve(this.registration)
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

it('says that a build found before is ready', async () => {
  const { appUpdate, events, serviceWorkers } = new OpenedApp()
  serviceWorkers.registration.waiting = new FakeBuild()

  await appUpdate.start()

  expect(events).toEqual(['ready'])
})

it('says nothing about the first build, and does not reload for it', async () => {
  const { appUpdate, events, serviceWorkers } = new OpenedApp()
  serviceWorkers.registration.active = null
  await appUpdate.start()

  serviceWorkers.registration.install(new FakeBuild())
  serviceWorkers.dispatchEvent(new Event('controllerchange'))
  await Promise.resolve()

  expect(events).toEqual([])
})

it('activates a new build only when asked, and then reloads', async () => {
  const { appUpdate, events, serviceWorkers } = new OpenedApp()
  await appUpdate.start()
  const newBuild = new FakeBuild()
  serviceWorkers.registration.install(newBuild)
  const earlyMessages = [...newBuild.messages]

  await appUpdate.apply()
  serviceWorkers.dispatchEvent(new Event('controllerchange'))

  await expect.poll(() => events).toEqual(['ready', 'reloaded'])
  expect(earlyMessages).toEqual([])
  expect(newBuild.messages).toEqual(['activate'])
})

it('does not activate a new build while a job runs', async () => {
  const { appUpdate, runningJobs, serviceWorkers } = new OpenedApp()
  await appUpdate.start()
  const newBuild = new FakeBuild()
  serviceWorkers.registration.install(newBuild)
  void runningJobs.markDuring(new Promise(() => undefined))

  await appUpdate.apply()

  expect(await appUpdate.hasToWait()).toBe(true)
  expect(newBuild.messages).toEqual([])
})

it('reloads only after its own job has stopped, when another tab updates', async () => {
  const { appUpdate, events, runningJobs, serviceWorkers } = new OpenedApp()
  await appUpdate.start()
  serviceWorkers.registration.install(new FakeBuild())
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

it('looks for a new build again only after more than an hour', async () => {
  const openedApp = new OpenedApp()
  const { appUpdate, serviceWorkers } = openedApp
  await appUpdate.start()
  const checkCounts: number[] = []

  openedApp.now = 60 * MINUTE
  await appUpdate.checkAfterAnHour()
  checkCounts.push(serviceWorkers.registration.checkCount)
  openedApp.now = 61 * MINUTE
  await appUpdate.checkAfterAnHour()
  checkCounts.push(serviceWorkers.registration.checkCount)
  openedApp.now = 62 * MINUTE
  await appUpdate.checkAfterAnHour()
  checkCounts.push(serviceWorkers.registration.checkCount)

  expect(checkCounts).toEqual([0, 1, 1])
})
