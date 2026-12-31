import { parseArgs } from 'node:util'

import { ACCESS_TOKEN_LIFETIME_SECONDS } from '../../src/fake/fake-tokens.ts'
import { RUN_OPTIONS, runOptions } from './run-options.ts'
import { signedInAccount } from './simulated-engine.ts'
import { simulatedRun } from './simulated-run.ts'

export async function refreshRaceReport(): Promise<string> {
  const { values } = parseArgs({ args: ['--log-requests'], options: RUN_OPTIONS })
  const lines: string[] = []
  const run = await simulatedRun(runOptions(values), (line) => lines.push(line))
  const account = signedInAccount(run, 'SOURCE')
  const expiredToken = await account.accessToken()
  await run.spotify.clock.sleep(ACCESS_TOKEN_LIFETIME_SECONDS * 1000)
  const [oneToken, otherToken] = await Promise.all([account.accessToken(), account.accessToken()])
  const isSameNewToken = oneToken === otherToken && oneToken !== expiredToken
  const result = isSameNewToken
    ? 'Both got the same new token'
    : 'They did not get the same new token'
  return [...lines, result].join('\n')
}
