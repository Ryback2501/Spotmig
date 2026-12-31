export class SimulatedInterruption extends Error {
  override readonly name = 'SimulatedInterruption'
}

export class RequestAllowance {
  private readonly lastRequestNumber: number
  private requestCount = 0

  constructor(lastRequestNumber: number) {
    this.lastRequestNumber = lastRequestNumber
  }

  useOne(): void {
    if (this.requestCount === this.lastRequestNumber) {
      throw new SimulatedInterruption(`Interrupted after request ${this.lastRequestNumber}`)
    }
    this.requestCount += 1
  }
}
