import type { HttpResponse } from './http-client.ts'

export interface FormRequest {
  readonly url: string
  readonly form: Readonly<Record<string, string>>
}

export interface FormClient {
  post(request: FormRequest): Promise<HttpResponse>
}
