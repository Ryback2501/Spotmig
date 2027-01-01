import { expect, it } from 'vitest'

import { AppFiles } from '../src/sw/app-files.ts'
import { MemoryFileCaches } from './memory-file-caches.ts'

const FOLDER = 'https://someone.github.io/Spotmig/'

function newAppFiles(fileCaches: MemoryFileCaches, buildId = 'new') {
  const fetchFile = (request: Request): Promise<Response> =>
    Promise.resolve(new Response(`fetched ${request.url}`))
  return new AppFiles(fileCaches, fetchFile, {
    folderAddress: FOLDER,
    files: [
      { name: 'assets/index-1a.js', integrity: 'sha256-c2NyaXB0' },
      { name: 'index.html', integrity: 'sha256-cGFnZQ==' },
    ],
    buildId,
  })
}

async function savedAppFiles(): Promise<AppFiles> {
  const appFiles = newAppFiles(new MemoryFileCaches())
  await appFiles.save()
  return appFiles
}

it('asks the server for each file of its build again, and accepts no other contents', async () => {
  const fileCaches = new MemoryFileCaches()

  await newAppFiles(fileCaches).save()

  const { requests } = await fileCaches.open('spotmig:app:new')
  expect(requests.map(({ url, cache, integrity }) => [url, cache, integrity])).toEqual([
    ['https://someone.github.io/Spotmig/assets/index-1a.js', 'reload', 'sha256-c2NyaXB0'],
    ['https://someone.github.io/Spotmig/index.html', 'reload', 'sha256-cGFnZQ=='],
  ])
})

it.each([
  ['its folder', FOLDER, 'index.html'],
  ['the demo', `${FOLDER}?demo&problem=quota`, 'index.html'],
  ['a return from a sign-in', `${FOLDER}?code=x&state=y`, 'index.html'],
  ['a refused sign-in', `${FOLDER}?error=access_denied&state=y`, 'index.html'],
  ['the page by its name', `${FOLDER}index.html?x=1`, 'index.html'],
  ['one of its files', `${FOLDER}assets/index-1a.js`, 'assets/index-1a.js'],
])('answers %s with the saved file', async (_case, address, fileName) => {
  const appFiles = await savedAppFiles()

  const response = await appFiles.response(new Request(address))

  expect(await response?.text()).toBe(`saved ${FOLDER}${fileName}`)
})

it.each([
  ['Spotify', new Request('https://api.spotify.com/v1/me')],
  ['a sign-in page', new Request('https://accounts.spotify.com/authorize?state=y')],
  ['a cover', new Request('https://i.scdn.co/image/1a')],
  ['another site of the same address', new Request('https://someone.github.io/other/')],
  ['the whole address', new Request('https://someone.github.io/')],
  ['a file that is not of the app', new Request(`${FOLDER}notes.txt`)],
  ['its own code', new Request(`${FOLDER}service-worker.js`)],
  ['a request that sends something', new Request(FOLDER, { method: 'POST' })],
])('does not touch a request to %s', async (_case, request) => {
  const appFiles = await savedAppFiles()

  expect(appFiles.response(request)).toBeNull()
})

it('asks the server when the saved file is gone', async () => {
  const appFiles = newAppFiles(new MemoryFileCaches())

  const response = await appFiles.response(new Request(`${FOLDER}?demo`))

  expect(await response?.text()).toBe(`fetched ${FOLDER}?demo`)
})

it('asks the server when the browser cannot read what it saved', async () => {
  const fileCaches = new MemoryFileCaches()
  const appFiles = newAppFiles(fileCaches)
  fileCaches.break(new DOMException('the storage is damaged', 'UnknownError'))

  const response = await appFiles.response(new Request(`${FOLDER}?demo`))

  expect(await response?.text()).toBe(`fetched ${FOLDER}?demo`)
})

it('saves its files again when another site deleted them', async () => {
  const fileCaches = new MemoryFileCaches()
  const appFiles = newAppFiles(fileCaches)
  await appFiles.save()
  await fileCaches.delete('spotmig:app:new')

  await appFiles.saveMissingFiles()

  const response = await appFiles.response(new Request(FOLDER))
  expect(await response?.text()).toBe(`saved ${FOLDER}index.html`)
})

it('asks the server for nothing when its files are still saved', async () => {
  const fileCaches = new MemoryFileCaches()
  const appFiles = newAppFiles(fileCaches)
  await appFiles.save()

  await appFiles.saveMissingFiles()

  const { requests } = await fileCaches.open('spotmig:app:new')
  expect(requests).toHaveLength(2)
})

it('deletes its old builds, and nothing of another site', async () => {
  const fileCaches = new MemoryFileCaches()
  await fileCaches.open('other-site')
  await newAppFiles(fileCaches, 'old').save()
  const appFiles = newAppFiles(fileCaches)
  await appFiles.save()

  await appFiles.deleteOldBuilds()

  expect(await fileCaches.keys()).toEqual(['other-site', 'spotmig:app:new'])
})
