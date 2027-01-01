import type { HttpClient, HttpRequest, HttpResponse } from '../spotify/http-client.ts'
import type { AnswerDeadline } from './answer-deadline.ts'
import { sendRequest } from './send-request.ts'

export class FetchHttpClient implements HttpClient {
  private readonly answerDeadline: AnswerDeadline

  constructor(answerDeadline: AnswerDeadline) {
    this.answerDeadline = answerDeadline
  }

  send({ method, url, accessToken, body }: HttpRequest): Promise<HttpResponse> {
    const authorization = `Bearer ${accessToken}`
    const request =
      body === undefined
        ? { method, headers: { authorization } }
        : {
            method,
            headers: { authorization, 'content-type': 'application/json' },
            body: JSON.stringify(body),
          }
    return this.answerDeadline.answerFrom(url, (cancellation) =>
      sendRequest(url, request, cancellation),
    )
  }
}
