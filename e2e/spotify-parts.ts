import { createHash, randomUUID } from 'node:crypto'

import { type BrowserContext, expect, type Page, type Route } from '@playwright/test'

import { demoAccount } from '../src/fake/demo-account.ts'
import { demoDestination } from '../src/fake/demo-destination.ts'
import { demoOtherAccount } from '../src/fake/demo-other-account.ts'
import type { FakeAccount, FakeEntry, FakePlaylist } from '../src/fake/fake-account.ts'
import { FakeSpotify } from '../src/fake/fake-spotify.ts'
import { FakeTokenEndpoint } from '../src/fake/fake-token-endpoint.ts'
import { FakeTokens } from '../src/fake/fake-tokens.ts'
import { TokenCheckingHttpClient } from '../src/fake/token-checking-http-client.ts'
import type { HttpMethod, HttpResponse } from '../src/spotify/http-client.ts'
import type { Role } from '../src/spotify/spotify-request.ts'
import {
  button,
  DESTINATION_BUTTON,
  REVIEW_BUTTON,
  SNAPSHOT_BUTTON,
  SNAPSHOT_TIMEOUT,
  SOURCE_BUTTON,
} from './demo-parts.ts'
import { changeTimeSpeed, SNAPSHOT_TIME_SPEED, speedUpTime, REAL_TIME_SPEED } from './time-parts.ts'

export const CLIENT_ID = '0123456789abcdef0123456789abcdef'
export const SOURCE_SIGN_IN_BUTTON = 'Sign in to the source account'
export const DESTINATION_SIGN_IN_BUTTON = 'Sign in to the destination account'
export const OTHER_CLIENT_ID = 'fedcba9876543210fedcba9876543210'

const DEMO_COVER = /data:image[^"]+/g

const HTTP_METHODS = ['GET', 'POST', 'PUT', 'DELETE'] as const satisfies readonly HttpMethod[]

interface SentRequest {
  readonly method: string
  readonly accessToken: string
}

interface GivenCode {
  readonly account: FakeAccount
  readonly authorization: URLSearchParams
}

function withoutNames(entry: FakeEntry): FakeEntry {
  return entry.is_local && entry.item?.type === 'track'
    ? { ...entry, item: { ...entry.item, name: null, artists: [{ name: null }] } }
    : entry
}

function sourceAccount(): FakeAccount {
  const account = demoAccount()
  const playlists = account.playlists.map((playlist) => ({
    ...playlist,
    entries: playlist.entries.map(withoutNames),
  }))
  return { ...account, playlists }
}

function httpMethod(name: string): HttpMethod {
  const method = HTTP_METHODS.find((knownMethod) => knownMethod === name)
  if (method === undefined) {
    throw new Error(`the page sent a request with the method ${name}`)
  }
  return method
}

function roleIn(authorization: URLSearchParams): Role {
  return authorization.get('scope')?.includes('modify') ? 'DESTINATION' : 'SOURCE'
}

function provesVerifier(authorization: URLSearchParams, form: URLSearchParams): boolean {
  const challenge = createHash('sha256')
    .update(form.get('code_verifier') ?? '')
    .digest('base64url')
  return (
    authorization.get('code_challenge') === challenge &&
    authorization.get('redirect_uri') === form.get('redirect_uri') &&
    authorization.get('client_id') === form.get('client_id')
  )
}

function respond(route: Route, { status, body }: HttpResponse): Promise<void> {
  return route.fulfill({
    status,
    headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' },
    body: body === null ? '' : JSON.stringify(body),
  })
}

class SpotifyServer {
  readonly authorizations: URLSearchParams[] = []
  readonly forms: URLSearchParams[] = []
  readonly apiRequests: SentRequest[] = []
  private passedMilliseconds = 0
  private refusal: HttpResponse | null = null
  private apiAnswer = Promise.resolve()
  private lostWriteNumber: number | null = null
  private coverAddress: string | null = null
  private readonly codes = new Map<string, GivenCode>()
  private readonly accounts = [demoAccount(), demoDestination(), demoOtherAccount()]
  private readonly fakeTokens = new FakeTokens(
    {
      now: () => Date.now() + this.passedMilliseconds,
      sleep: () => Promise.reject(new Error('this server never waits')),
    },
    'rotated',
  )
  private readonly tokenEndpoint = new FakeTokenEndpoint(this.fakeTokens)
  private readonly fakeSpotify = new FakeSpotify(sourceAccount())
  private readonly httpClient = new TokenCheckingHttpClient(this.fakeSpotify, this.fakeTokens)

  async answer(context: BrowserContext): Promise<void> {
    await context.route('https://accounts.spotify.com/authorize?*', (route) =>
      this.showAccounts(route),
    )
    await context.route('https://accounts.spotify.com/api/token', (route) => this.answerForm(route))
    await context.route('https://api.spotify.com/**', (route) => this.answerRequest(route))
  }

  letTimePass(milliseconds: number): void {
    this.passedMilliseconds += milliseconds
  }

  holdApiAnswers(): () => void {
    let letGo = (): void => undefined
    this.apiAnswer = new Promise((resolve) => {
      letGo = resolve
    })
    return letGo
  }

  refuseRequests(status: number, body: unknown = null): void {
    this.refusal = { status, body }
  }

  acceptRequests(): void {
    this.refusal = null
  }

  loseAnswerOfWrite(writeNumber: number): void {
    this.lostWriteNumber = writeNumber
  }

  showCoversFrom(coverAddress: string): void {
    this.coverAddress = coverAddress
  }

  accessTokens(role: Role): readonly string[] {
    return this.requests(role).map(({ accessToken }) => accessToken)
  }

  requests(role: Role): readonly SentRequest[] {
    return this.apiRequests.filter(
      ({ accessToken }) => this.fakeTokens.accountRole(accessToken) === role,
    )
  }

  writeCount(): number {
    return this.apiRequests.filter(({ method }) => method !== 'GET').length
  }

  copies(playlistName: string): readonly FakePlaylist[] {
    return this.fakeSpotify.destinationPlaylists().filter(({ name }) => name === playlistName)
  }

  savedUris(): readonly string[] {
    return this.fakeSpotify.destinationLibraryUris()
  }

  private showAccounts(route: Route): Promise<void> {
    const authorization = new URL(route.request().url()).searchParams
    this.authorizations.push(authorization)
    const returnAddress = (answer: Readonly<Record<string, string>>): string => {
      const state = authorization.get('state') ?? ''
      const query = new URLSearchParams({ ...answer, state }).toString()
      return `${authorization.get('redirect_uri') ?? ''}?${query}`.replaceAll('&', '&amp;')
    }
    const accountLinks = this.accounts.map((account) => {
      const code = randomUUID()
      this.codes.set(code, { account, authorization })
      return `<a href="${returnAddress({ code })}">${account.displayName}</a>`
    })
    const cancelLink = `<a href="${returnAddress({ error: 'access_denied' })}">Cancel</a>`
    return route.fulfill({
      contentType: 'text/html',
      body: `<h1>Spotify</h1>${accountLinks.join(' ')} ${cancelLink}`,
    })
  }

  private async answerForm(route: Route): Promise<void> {
    const form = new URLSearchParams(route.request().postData() ?? '')
    this.forms.push(form)
    const response =
      form.get('grant_type') === 'authorization_code'
        ? this.exchangeCode(form)
        : await this.tokenEndpoint.post({
            url: route.request().url(),
            form: Object.fromEntries(form),
          })
    await respond(route, response)
  }

  private exchangeCode(form: URLSearchParams): HttpResponse {
    const code = form.get('code') ?? ''
    const givenCode = this.codes.get(code)
    this.codes.delete(code)
    if (givenCode === undefined || !provesVerifier(givenCode.authorization, form)) {
      return { status: 400, body: { error: 'invalid_grant' } }
    }
    const { account, authorization } = givenCode
    const tokens = this.fakeTokens.signIn(roleIn(authorization), account.accessToken)
    return {
      status: 200,
      body: {
        access_token: tokens.accessToken,
        token_type: 'Bearer',
        expires_in: 3600,
        refresh_token: tokens.refreshToken,
      },
    }
  }

  private async answerRequest(route: Route): Promise<void> {
    const request = route.request()
    const authorization = await request.headerValue('authorization')
    const accessToken = authorization?.replace('Bearer ', '') ?? ''
    const method = httpMethod(request.method())
    this.apiRequests.push({ method, accessToken })
    const body: unknown = request.postDataJSON()
    await this.apiAnswer
    if (this.refusal !== null) {
      await respond(route, this.refusal)
      return
    }
    const isAnswerLost = method !== 'GET' && this.writeCount() === this.lostWriteNumber
    const response = await this.httpClient.send({ method, url: request.url(), accessToken, body })
    if (!isAnswerLost) {
      await respond(route, this.withCovers(response))
    }
  }

  private withCovers({ status, body }: HttpResponse): HttpResponse {
    return this.coverAddress === null
      ? { status, body }
      : { status, body: JSON.parse(JSON.stringify(body).replace(DEMO_COVER, this.coverAddress)) }
  }
}

export async function openSpotifyServer(context: BrowserContext): Promise<SpotifyServer> {
  const spotifyServer = new SpotifyServer()
  await spotifyServer.answer(context)
  return spotifyServer
}

export async function enterClientId(page: Page, clientId = CLIENT_ID): Promise<void> {
  await page.getByRole('textbox').fill(clientId)
  await button(page, 'Continue').click()
}

export async function chooseAccount(page: Page, accountName: string): Promise<void> {
  await page.getByRole('link', { name: accountName }).click()
}

export async function signInToBothAccounts(page: Page): Promise<void> {
  await page.goto('./')
  await enterClientId(page)
  await button(page, SOURCE_BUTTON).click()
  await chooseAccount(page, 'Demo Source')
  await button(page, DESTINATION_BUTTON).click()
  await chooseAccount(page, 'Demo Destination')
}

export async function openRealReview(page: Page): Promise<void> {
  await speedUpTime(page)
  await signInToBothAccounts(page)
  await changeTimeSpeed(page, SNAPSHOT_TIME_SPEED)
  await button(page, SNAPSHOT_BUTTON).click()
  await expect(button(page, REVIEW_BUTTON)).toBeVisible(SNAPSHOT_TIMEOUT)
  await changeTimeSpeed(page, REAL_TIME_SPEED)
  await button(page, REVIEW_BUTTON).click()
}

interface StoredContents {
  readonly database: string
  readonly local: string
  readonly session: string
  readonly sessionKeys: readonly string[]
  readonly cookies: string
}

export function storedContents(page: Page): Promise<StoredContents> {
  return page.evaluate(async () => {
    const databases = await indexedDB.databases()
    const contents = await Promise.all(
      databases.map(
        ({ name = '' }) =>
          new Promise<string>((resolve) => {
            const opening = indexedDB.open(name)
            opening.addEventListener('success', () => {
              const objectStoreNames = [...opening.result.objectStoreNames]
              const reading = opening.result
                .transaction(objectStoreNames)
                .objectStore(objectStoreNames[0] ?? '')
                .getAll()
              reading.addEventListener('success', () => {
                resolve(JSON.stringify(reading.result))
              })
            })
          }),
      ),
    )
    return {
      database: contents.join(''),
      local: JSON.stringify({ ...localStorage }),
      session: JSON.stringify({ ...sessionStorage }),
      sessionKeys: Object.keys(sessionStorage),
      cookies: document.cookie,
    }
  })
}
