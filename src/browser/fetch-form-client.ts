import type { FormClient, FormRequest } from '../spotify/form-client.ts'
import type { HttpResponse } from '../spotify/http-client.ts'
import type { AnswerDeadline } from './answer-deadline.ts'
import { sendRequest } from './send-request.ts'

export class FetchFormClient implements FormClient {
  private readonly answerDeadline: AnswerDeadline

  constructor(answerDeadline: AnswerDeadline) {
    this.answerDeadline = answerDeadline
  }

  post({ url, form }: FormRequest): Promise<HttpResponse> {
    const request = { method: 'POST', body: new URLSearchParams(form) }
    return sendRequest(url, request, this.answerDeadline)
  }
}
