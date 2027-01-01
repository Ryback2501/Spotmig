import type { FormClient, FormRequest } from '../spotify/form-client.ts'
import type { HttpResponse } from '../spotify/http-client.ts'
import { fetchedResponse } from './fetched-response.ts'

export class FetchFormClient implements FormClient {
  post({ url, form }: FormRequest): Promise<HttpResponse> {
    return fetchedResponse(url, { method: 'POST', body: new URLSearchParams(form) })
  }
}
