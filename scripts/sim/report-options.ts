import type { FinalReport } from '../../src/engine/final-report.ts'
import { finalReportLines } from './final-report-lines.ts'
import { exportJson } from './json-export.ts'
import type { Print } from './simulated-spotify.ts'

export const REPORT_OPTIONS = {
  report: { type: 'boolean', default: false },
  'report-json': { type: 'string' },
} as const

interface ReportValues {
  readonly report: boolean
  readonly 'report-json'?: string | undefined
}

export interface ReportOptions {
  readonly printsReport: boolean
  readonly reportFile: string | undefined
}

export function reportOptions(values: ReportValues): ReportOptions {
  return { printsReport: values.report, reportFile: values['report-json'] }
}

export async function writeReport(
  report: FinalReport,
  { printsReport, reportFile }: ReportOptions,
  print: Print,
): Promise<void> {
  if (printsReport) {
    finalReportLines(report).forEach(print)
  }
  if (reportFile !== undefined) {
    await exportJson(report, reportFile, 'final report')
    print(`Final report written to ${reportFile}`)
  }
}
