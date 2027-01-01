import type { StepContainer } from '../engine/job-step.ts'
import type { PageLanguage } from '../i18n/page-language.ts'

export function stepName(container: StepContainer, pageLanguage: PageLanguage): string {
  return container.kind === 'category'
    ? pageLanguage.text(`category.${container.name}`)
    : container.name
}
