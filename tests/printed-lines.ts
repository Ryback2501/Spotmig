import { simulationReport } from '../scripts/sim/simulation.ts'

export interface LoggedRequest {
  readonly number: number
  readonly sentAt: number
  readonly target: string
  readonly outcome: string
  readonly total: number | null
}

export async function linesOf(...commandLine: readonly string[]): Promise<readonly string[]> {
  return (await simulationReport(commandLine)).split('\n')
}

export function loggedRequests(lines: readonly string[]): readonly LoggedRequest[] {
  return lines
    .filter((line) => line.startsWith('#'))
    .map((line) => {
      const [, number, sentAt, target = '', outcome = '', total] =
        /^#(\d+) {2}(\d+) ms {2}(\S+ [^?\s]+).* {2}(\d{3}|network error)(?: {2}total (\d+))?$/.exec(
          line,
        ) ?? []
      return {
        number: Number(number),
        sentAt: Number(sentAt),
        target,
        outcome,
        total: total === undefined ? null : Number(total),
      }
    })
}

export function printedLines(lines: readonly string[]): readonly string[] {
  return lines.filter((line) => !/^(?:#|refresh )/.test(line))
}

export function sentTimes(lines: readonly string[], requestNumber: number): readonly number[] {
  return loggedRequests(lines)
    .filter(({ number }) => number === requestNumber)
    .map(({ sentAt }) => sentAt)
}

export function refreshLines(lines: readonly string[]): readonly string[] {
  return lines.filter((line) => line.startsWith('refresh '))
}
