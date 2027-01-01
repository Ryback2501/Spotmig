import type { HttpClient, HttpRequest, HttpResponse } from '../spotify/http-client.ts'
import { type DemoProblem, requestProblem } from './demo-problems.ts'
import type { DemoHistory, DemoStorage } from './demo-storage.ts'
import type { FakeAccount } from './fake-account.ts'
import { FakeSpotify } from './fake-spotify.ts'
import type { FakeTokens } from './fake-tokens.ts'
import { causeLibraryProblem, refuseOneEntry } from './library-problems.ts'
import { ProblemCausingHttpClient } from './problem-causing-http-client.ts'
import { WriteKeepingHttpClient } from './write-keeping-http-client.ts'

export interface DemoServerSettings {
  readonly source: FakeAccount
  readonly changingPlaylistName: string
  readonly problem: DemoProblem | null
  readonly fakeTokens: FakeTokens
  readonly demoStorage: DemoStorage
}

export class DemoServer implements HttpClient {
  private readonly fakeSpotify: FakeSpotify
  private readonly problemCausingHttpClient: ProblemCausingHttpClient

  constructor(settings: DemoServerSettings, { writes, struckProblems }: DemoHistory) {
    const { source, changingPlaylistName, fakeTokens, demoStorage } = settings
    const hasStruck = settings.problem !== null && struckProblems.includes(settings.problem)
    const problem = hasStruck ? null : settings.problem
    this.fakeSpotify = new FakeSpotify(source)
    causeLibraryProblem(this.fakeSpotify, problem, { source, changingPlaylistName })
    this.fakeSpotify.repeatWrites(writes)
    if (problem === 'refused-item') {
      refuseOneEntry(this.fakeSpotify, source)
    }
    this.problemCausingHttpClient = new ProblemCausingHttpClient(
      new WriteKeepingHttpClient(this.fakeSpotify, demoStorage),
      requestProblem(problem, fakeTokens),
      async () => {
        if (problem !== null) {
          await demoStorage.saveStruckProblem(problem)
        }
      },
    )
  }

  send(request: HttpRequest): Promise<HttpResponse> {
    return this.problemCausingHttpClient.send(request)
  }

  acceptRefusedItems(): void {
    this.fakeSpotify.acceptRefusedItems()
  }

  endProblem(): void {
    this.problemCausingHttpClient.endProblem()
  }

  loseAnswer(): void {
    this.problemCausingHttpClient.loseAnswer()
  }
}
