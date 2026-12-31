import type { PageLanguage } from '../i18n/page-language.ts'
import { localizedElement } from './localized-element.ts'

const PAGE_STEPS = ['setup', 'connect', 'snapshot', 'review', 'migrate', 'result'] as const

export type PageStep = (typeof PAGE_STEPS)[number]

export function stepList(currentStep: PageStep, pageLanguage: PageLanguage): HTMLOListElement {
  const list = document.createElement('ol')
  list.className = 'step-list'
  list.role = 'list'
  for (const pageStep of PAGE_STEPS) {
    const item = localizedElement('li', `step.${pageStep}`, pageLanguage)
    item.ariaCurrent = pageStep === currentStep ? 'step' : null
    list.append(item)
  }
  pageLanguage.follow(() => {
    list.ariaLabel = pageLanguage.text('steps.label')
  })
  return list
}
