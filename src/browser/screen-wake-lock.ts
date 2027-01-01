interface KeptScreen {
  release(): Promise<void>
}

interface WakeLocks {
  request(type: 'screen'): Promise<KeptScreen>
}

export class ScreenWakeLock {
  private readonly wakeLocks: WakeLocks | null

  constructor(wakeLocks: WakeLocks | null) {
    this.wakeLocks = wakeLocks
  }

  async keepDuring<Result>(work: Promise<Result>): Promise<Result> {
    const keptScreen = this.wakeLocks?.request('screen').catch(() => null)
    try {
      return await work
    } finally {
      await (await keptScreen)?.release()
    }
  }
}
