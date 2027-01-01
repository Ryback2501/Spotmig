import { ACTIVATION_MESSAGE } from './activation-message.ts'
import { AppFiles, type BuiltFile } from './app-files.ts'

declare const self: ServiceWorkerGlobalScope
declare const APP_FILES: readonly BuiltFile[]
declare const APP_BUILD_ID: string

const appFiles = new AppFiles(caches, (request) => fetch(request), {
  folderAddress: self.registration.scope,
  files: APP_FILES,
  buildId: APP_BUILD_ID,
})

self.addEventListener('install', (event) => {
  event.waitUntil(appFiles.save())
})

self.addEventListener('activate', (event) => {
  event.waitUntil(Promise.all([appFiles.deleteOldBuilds(), self.clients.claim()]))
})

self.addEventListener('message', (event) => {
  if (event.data === ACTIVATION_MESSAGE) {
    event.waitUntil(self.skipWaiting())
  }
})

self.addEventListener('fetch', (event) => {
  const response = appFiles.response(event.request)
  if (response !== null) {
    event.respondWith(response)
  }
  if (event.request.mode === 'navigate') {
    event.waitUntil(appFiles.saveMissingFiles())
  }
})
