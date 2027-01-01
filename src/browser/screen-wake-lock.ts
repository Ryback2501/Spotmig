import type { PageVisibility } from './page-visibility.ts'

interface KeptScreen {
  release(): Promise<void>
}

interface WakeLocks {
  request(type: 'screen'): Promise<KeptScreen>
}

export class ScreenWakeLock {
  private readonly wakeLocks: WakeLocks | null
  private readonly pageVisibility: PageVisibility

  constructor(wakeLocks: WakeLocks | null, pageVisibility: PageVisibility) {
    this.wakeLocks = wakeLocks
    this.pageVisibility = pageVisibility
  }

  async keepDuring<Result>(work: Promise<Result>): Promise<Result> {
    const keptScreens = [this.keepOn()]
    const stopFollowing = this.pageVisibility.follow({
      pageShown: () => {
        keptScreens.push(this.keepOn())
      },
    })
    try {
      return await work
    } finally {
      stopFollowing()
      for (const keptScreen of await Promise.all(keptScreens)) {
        await keptScreen?.release()
      }
    }
  }

  private async keepOn(): Promise<KeptScreen | null> {
    try {
      return (await this.wakeLocks?.request('screen')) ?? null
    } catch {
      return null
    }
  }
}
