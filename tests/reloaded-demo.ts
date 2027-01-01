import { latestMigration } from '../src/engine/latest-run.ts'
import { jobStage, storedPause } from '../src/engine/job-stage.ts'
import type { DemoProblem } from '../src/fake/demo-problems.ts'
import { demoParts, type StoredDemo, newStoredDemo } from './demo-parts.ts'
import { EVERYTHING } from './reviewed-demo.ts'
import { migrationPlan } from '../src/engine/migration-plan.ts'

export interface DemoReload {
  readonly problem?: DemoProblem | null
  readonly requestCount?: number
}

export async function openedDemo(
  storedDemo: StoredDemo,
  { problem = null, requestCount = Infinity }: DemoReload = {},
) {
  const history = await storedDemo.demoStorage.history()
  const parts = demoParts({ problem }, { storedDemo, history, requestCount })
  const { demoSpotify, migrationRun, snapshotJob, tokenStorageByRole, updates } = parts
  await tokenStorageByRole.SOURCE.saveTokens(demoSpotify.signIn('SOURCE'))
  await tokenStorageByRole.DESTINATION.saveTokens(demoSpotify.signIn('DESTINATION'))
  const chosenMigration = async () => {
    const migration = await latestMigration(
      await snapshotJob.snapshot(),
      storedDemo.migrationStorage,
    )
    if (migration === null) {
      throw new Error('no migration was started')
    }
    return migration
  }
  return {
    ...parts,
    latestUpdate: () => updates.at(-1),
    stage: () => jobStage(storedDemo),
    pause: () => storedPause(storedDemo.jobStorage, storedDemo.clock.now()),
    start: async () =>
      migrationRun.run(migrationPlan(await snapshotJob.snapshot(), EVERYTHING), 'fast'),
    resume: async () => {
      const { job, likedOrder } = await chosenMigration()
      return migrationRun.resume(job, likedOrder)
    },
    retry: async () => {
      const { job, likedOrder } = await chosenMigration()
      return migrationRun.retry(job, likedOrder)
    },
    report: async () => migrationRun.report((await chosenMigration()).job),
  }
}

export async function demoWithSnapshot(): Promise<StoredDemo> {
  const storedDemo = newStoredDemo()
  const { snapshotJob } = await openedDemo(storedDemo)
  await snapshotJob.run()
  return storedDemo
}
