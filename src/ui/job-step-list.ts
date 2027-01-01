import { type JobStep, runningStep, type StepContainer } from '../engine/job-step.ts'
import type { PageLanguage } from '../i18n/page-language.ts'
import { JobStepRow } from './job-step-row.ts'
import { rowList } from './row-contents.ts'

function containerKey(container: StepContainer): string {
  return container.kind === 'category' ? `category:${container.name}` : `playlist:${container.id}`
}

export class JobStepList {
  readonly element = rowList([])
  private readonly pageLanguage: PageLanguage
  private readonly rowByContainerKey = new Map<string, JobStepRow>()

  constructor(pageLanguage: PageLanguage) {
    this.pageLanguage = pageLanguage
    pageLanguage.follow(() => {
      this.element.ariaLabel = pageLanguage.text('migration.list.label')
    })
  }

  show(steps: readonly JobStep[]): void {
    const running = runningStep(steps)
    for (const step of steps) {
      this.findOrAddRow(step.container).show(step, step === running)
    }
  }

  private findOrAddRow(container: StepContainer): JobStepRow {
    return this.rowByContainerKey.get(containerKey(container)) ?? this.addRow(container)
  }

  private addRow(container: StepContainer): JobStepRow {
    const row = new JobStepRow(container, this.pageLanguage)
    this.rowByContainerKey.set(containerKey(container), row)
    this.element.append(row.element)
    return row
  }
}
