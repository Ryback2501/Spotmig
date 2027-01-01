import { AppFiles } from './app-files.ts'

declare const self: ServiceWorkerGlobalScope
declare const APP_FILE_NAMES: readonly string[]
declare const APP_BUILD_ID: string

const appFiles = new AppFiles(caches, (request) => fetch(request), {
  folderAddress: self.registration.scope,
  fileNames: APP_FILE_NAMES,
  buildId: APP_BUILD_ID,
})

self.addEventListener('install', (event) => {
  event.waitUntil(appFiles.save())
})

self.addEventListener('activate', (event) => {
  event.waitUntil(appFiles.deleteOldBuilds())
})

self.addEventListener('fetch', (event) => {
  const response = appFiles.response(event.request)
  if (response !== null) {
    event.respondWith(response)
  }
})
