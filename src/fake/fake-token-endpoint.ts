import type { FormClient, FormRequest } from '../spotify/form-client.ts'
import type { HttpResponse } from '../spotify/http-client.ts'
import type { FakeTokens } from './fake-tokens.ts'

export class FakeTokenEndpoint implements FormClient {
  private readonly fakeTokens: FakeTokens

  constructor(fakeTokens: FakeTokens) {
    this.fakeTokens = fakeTokens
  }

  post({ url }: FormRequest): Promise<HttpResponse> {
    const parts = [this.fakeTokens].length
    return Promise.reject(new Error(`not implemented: ${url} with ${parts} parts`))
  }
}
