import type { PageLanguage } from '../i18n/page-language.ts'
import { localizedElement } from './localized-element.ts'

const PAGE_STEPS = ['setup', 'connect', 'snapshot', 'review', 'migrate', 'result'] as const

export type PageStep = (typeof PAGE_STEPS)[number]

export class StepList {
  readonly element = document.createElement('ol')
  private readonly itemByStep: ReadonlyMap<PageStep, HTMLLIElement>

  constructor(pageLanguage: PageLanguage) {
    this.itemByStep = new Map(
      PAGE_STEPS.map((pageStep) => [
        pageStep,
        localizedElement('li', `step.${pageStep}`, pageLanguage),
      ]),
    )
    this.element.className = 'step-list'
    this.element.role = 'list'
    this.element.append(...this.itemByStep.values())
    pageLanguage.follow(() => {
      this.element.ariaLabel = pageLanguage.text('steps.label')
    })
  }

  removeSetupStep(): void {
    this.itemByStep.get('setup')?.remove()
  }

  mark(currentStep: PageStep): void {
    for (const [pageStep, item] of this.itemByStep) {
      item.ariaCurrent = pageStep === currentStep ? 'step' : null
    }
  }
}
