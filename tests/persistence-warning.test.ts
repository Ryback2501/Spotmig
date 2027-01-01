import { expect, it } from 'vitest'

import { StoragePersistence } from '../src/browser/storage-persistence.ts'
import { PersistenceWarning } from '../src/persistence-warning.ts'
import { JobDatabase } from '../src/storage/job-database.ts'
import { PersistenceWarningStorage } from '../src/storage/persistence-warning-storage.ts'
import { newIndexedDb } from './new-indexed-db.ts'

interface Browser {
  readonly isKept: boolean
  readonly answer: Promise<boolean>
}

class FakePage {
  closeWarning: (() => void) | null = null
  closing: Promise<void> = Promise.resolve()

  showPersistenceWarning(onClose: () => void): void {
    this.closeWarning = onClose
  }

  removePersistenceWarning(): void {
    this.closeWarning = null
  }

  reportFailure(work: Promise<void>): void {
    this.closing = work
  }
}

function warningOnPage(jobDatabase: JobDatabase, { isKept, answer }: Browser) {
  const requests: string[] = []
  const storagePersistence = new StoragePersistence({
    persisted: () => Promise.resolve(isKept),
    persist: () => {
      requests.push('keep the data')
      return answer
    },
  })
  const page = new FakePage()
  const persistenceWarningStorage = new PersistenceWarningStorage(jobDatabase)
  const persistenceWarning = new PersistenceWarning(
    page,
    storagePersistence,
    persistenceWarningStorage,
  )
  return { page, persistenceWarning, requests }
}

const REFUSING: Browser = { isKept: false, answer: Promise.resolve(false) }
const AGREEING: Browser = { isKept: false, answer: Promise.resolve(true) }
const KEEPING: Browser = { isKept: true, answer: Promise.resolve(false) }
const UNANSWERED: Browser = { isKept: false, answer: new Promise(() => undefined) }

it('asks the browser once and warns when it refuses', async () => {
  const jobDatabase = await JobDatabase.open(newIndexedDb())
  const { page, persistenceWarning, requests } = warningOnPage(jobDatabase, REFUSING)

  await persistenceWarning.askBrowserOrWarn()

  expect(requests).toEqual(['keep the data'])
  expect(page.closeWarning).not.toBeNull()
})

it('does not warn when the browser agrees, also after a reload', async () => {
  const jobDatabase = await JobDatabase.open(newIndexedDb())
  const { page, persistenceWarning } = warningOnPage(jobDatabase, AGREEING)

  await persistenceWarning.askBrowserOrWarn()
  await persistenceWarning.showIfOpen()

  expect(page.closeWarning).toBeNull()
})

it('asks nothing when the browser already keeps the data', async () => {
  const jobDatabase = await JobDatabase.open(newIndexedDb())
  const { page, persistenceWarning, requests } = warningOnPage(jobDatabase, KEEPING)

  await persistenceWarning.askBrowserOrWarn()

  expect(requests).toEqual([])
  expect(page.closeWarning).toBeNull()
})

it('shows an open warning again after a reload, without asking again', async () => {
  const jobDatabase = await JobDatabase.open(newIndexedDb())
  await warningOnPage(jobDatabase, REFUSING).persistenceWarning.askBrowserOrWarn()
  const { page, persistenceWarning, requests } = warningOnPage(jobDatabase, REFUSING)

  await persistenceWarning.showIfOpen()

  expect(page.closeWarning).not.toBeNull()
  expect(requests).toEqual([])
})

it('warns after a reload when the browser got no answer', async () => {
  const jobDatabase = await JobDatabase.open(newIndexedDb())
  const unanswered = warningOnPage(jobDatabase, UNANSWERED)
  void unanswered.persistenceWarning.askBrowserOrWarn()
  await expect.poll(() => unanswered.requests).toEqual(['keep the data'])
  expect(unanswered.page.closeWarning).toBeNull()
  const { page, persistenceWarning } = warningOnPage(jobDatabase, REFUSING)

  await persistenceWarning.showIfOpen()

  expect(page.closeWarning).not.toBeNull()
})

it('does not show a closed warning again', async () => {
  const jobDatabase = await JobDatabase.open(newIndexedDb())
  const closed = warningOnPage(jobDatabase, REFUSING)
  await closed.persistenceWarning.askBrowserOrWarn()
  closed.page.closeWarning?.()
  await closed.page.closing
  const { page, persistenceWarning } = warningOnPage(jobDatabase, REFUSING)

  await persistenceWarning.showIfOpen()

  expect(page.closeWarning).toBeNull()
})

it('forgets the warning when the job is discarded', async () => {
  const jobDatabase = await JobDatabase.open(newIndexedDb())
  const { page, persistenceWarning } = warningOnPage(jobDatabase, REFUSING)
  await persistenceWarning.askBrowserOrWarn()

  await jobDatabase.discardJob()
  persistenceWarning.forget()
  await persistenceWarning.showIfOpen()

  expect(page.closeWarning).toBeNull()
})

it('warns even when the browser cannot save that the warning is open', async () => {
  const jobDatabase = await JobDatabase.open(newIndexedDb())
  const { page, persistenceWarning } = warningOnPage(jobDatabase, REFUSING)
  jobDatabase.close()

  await persistenceWarning.askBrowserOrWarn()

  expect(page.closeWarning).not.toBeNull()
})

it('reports no failure when the browser cannot save that the warning is closed', async () => {
  const jobDatabase = await JobDatabase.open(newIndexedDb())
  const { page, persistenceWarning } = warningOnPage(jobDatabase, REFUSING)
  await persistenceWarning.askBrowserOrWarn()
  jobDatabase.close()

  page.closeWarning?.()

  await expect(page.closing).resolves.toBeUndefined()
})

it('does not show an open warning again once the browser keeps the data', async () => {
  const jobDatabase = await JobDatabase.open(newIndexedDb())
  await warningOnPage(jobDatabase, REFUSING).persistenceWarning.askBrowserOrWarn()
  const { page, persistenceWarning } = warningOnPage(jobDatabase, KEEPING)

  await persistenceWarning.showIfOpen()

  expect(page.closeWarning).toBeNull()
})

it('ignores a refusal that comes after the job is discarded', async () => {
  let refuse = (): void => undefined
  const answer = new Promise<boolean>((resolve) => {
    refuse = () => {
      resolve(false)
    }
  })
  const jobDatabase = await JobDatabase.open(newIndexedDb())
  const asked = warningOnPage(jobDatabase, { isKept: false, answer })
  const pendingWarning = asked.persistenceWarning.askBrowserOrWarn()
  await expect.poll(() => asked.requests).toEqual(['keep the data'])

  asked.persistenceWarning.forget()
  refuse()
  await pendingWarning

  expect(asked.page.closeWarning).toBeNull()
})

it('ignores a refusal when the job is discarded before the browser is asked', async () => {
  const jobDatabase = await JobDatabase.open(newIndexedDb())
  const { page, persistenceWarning } = warningOnPage(jobDatabase, REFUSING)

  const pendingWarning = persistenceWarning.askBrowserOrWarn()
  persistenceWarning.forget()
  await pendingWarning

  expect(page.closeWarning).toBeNull()
})
