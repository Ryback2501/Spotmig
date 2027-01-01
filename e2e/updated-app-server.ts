import { createHash } from 'node:crypto'
import { createServer } from 'node:http'

import type { APIRequestContext } from '@playwright/test'

import { PAGE_ADDRESS } from './page-parts.ts'

const APP_FOLDER = '/Spotmig/'
const SERVICE_WORKER_NAME = 'service-worker.js'
const SCRIPT_NAME = /assets\/index-[\w-]+\.js/

interface TextChange {
  readonly oldText: string
  readonly newText: string
}

interface ServedFile {
  readonly contentType: string
  readonly contents: string | Buffer
}

function integrity(contents: string): string {
  return `sha256-${createHash('sha256').update(contents).digest('base64')}`
}

export class UpdatedAppServer {
  private readonly preview: APIRequestContext
  private readonly newContentsByName = new Map<string, string>()
  private readonly server = createServer(({ url = '' }, response) => {
    this.file(url.slice(APP_FOLDER.length)).then(
      ({ contentType, contents }) => {
        response.writeHead(200, { 'content-type': contentType }).end(contents)
      },
      (error: unknown) => {
        response.writeHead(502).end(`${url}: ${String(error)}`)
      },
    )
  })

  constructor(preview: APIRequestContext) {
    this.preview = preview
  }

  async start(): Promise<string> {
    await new Promise<void>((resolve) => this.server.listen(0, '127.0.0.1', resolve))
    const address = this.server.address()
    if (address === null || typeof address === 'string') {
      throw new Error(`the server has no port: ${address}`)
    }
    return `http://127.0.0.1:${address.port}${APP_FOLDER}`
  }

  stop(): void {
    this.server.closeAllConnections()
    this.server.close()
  }

  async publishNewVersion({ oldText, newText }: TextChange): Promise<void> {
    const serviceWorker = await this.builtText(SERVICE_WORKER_NAME)
    const scriptName = SCRIPT_NAME.exec(serviceWorker)?.[0]
    if (scriptName === undefined) {
      throw new Error(`${SERVICE_WORKER_NAME} names no script of the app`)
    }
    const script = await this.builtText(scriptName)
    const newScript = script.replaceAll(oldText, newText)
    const newServiceWorker = serviceWorker
      .replace(integrity(script), integrity(newScript))
      .replace(/(buildId:\W)\w+/, '$1new-version')
    this.newContentsByName.set(scriptName, newScript)
    this.newContentsByName.set(SERVICE_WORKER_NAME, newServiceWorker)
  }

  private async builtText(name: string): Promise<string> {
    return (await this.preview.get(`${PAGE_ADDRESS}${name}`)).text()
  }

  private async file(name: string): Promise<ServedFile> {
    const response = await this.preview.get(`${PAGE_ADDRESS}${name}`)
    return {
      contentType: response.headers()['content-type'] ?? '',
      contents: this.newContentsByName.get(name) ?? (await response.body()),
    }
  }
}
