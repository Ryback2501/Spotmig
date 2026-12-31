export class RunPhase {
  private isRetryStarted = false

  isRetry(): boolean {
    return this.isRetryStarted
  }

  startRetry(): void {
    this.isRetryStarted = true
  }
}
