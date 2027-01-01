import type { FormClient, FormRequest } from '../spotify/form-client.ts'
import type { HttpResponse } from '../spotify/http-client.ts'
import { sendRequest } from './send-request.ts'

export class FetchFormClient implements FormClient {
  post({ url, form }: FormRequest): Promise<HttpResponse> {
    return sendRequest(url, { method: 'POST', body: new URLSearchParams(form) })
  }
}
