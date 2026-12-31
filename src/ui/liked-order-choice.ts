import type { LikedOrder } from '../engine/library-migration.ts'
import type { MigrationPlan } from '../engine/migration-plan.ts'
import type { PageLanguage } from '../i18n/page-language.ts'
import { localizedElement } from './localized-element.ts'
import { rowTexts } from './row-contents.ts'

class OrderOption {
  readonly element = document.createElement('label')
  readonly radio = document.createElement('input')
  private readonly requestLine = document.createElement('div')

  constructor(likedOrder: LikedOrder, pageLanguage: PageLanguage) {
    this.radio.type = 'radio'
    this.radio.name = 'liked-order'
    const title = localizedElement('div', `order.${likedOrder}`, pageLanguage)
    const explanation = localizedElement('span', `order.${likedOrder}.explanation`, pageLanguage)
    const detail = document.createElement('div')
    detail.append(explanation, this.requestLine)
    this.element.className = 'row choice'
    this.element.append(this.radio, rowTexts(title, detail))
  }

  showRequests(requestText: string): void {
    this.requestLine.textContent = requestText
  }
}

export class LikedOrderChoice {
  readonly element = document.createElement('fieldset')
  private readonly pageLanguage: PageLanguage
  private readonly fastOption: OrderOption
  private readonly exactOption: OrderOption

  constructor(pageLanguage: PageLanguage, changed: () => void) {
    this.pageLanguage = pageLanguage
    this.fastOption = new OrderOption('fast', pageLanguage)
    this.fastOption.radio.checked = true
    this.exactOption = new OrderOption('exact', pageLanguage)
    this.element.className = 'choices'
    this.element.append(
      localizedElement('legend', 'order.heading', pageLanguage),
      this.fastOption.element,
      this.exactOption.element,
    )
    this.element.addEventListener('change', changed)
  }

  likedOrder(): LikedOrder {
    return this.exactOption.radio.checked ? 'exact' : 'fast'
  }

  show({ requestEstimate, categories }: MigrationPlan): void {
    const { fast, exactOrder } = requestEstimate
    this.fastOption.showRequests(this.pageLanguage.countText('count.requests', fast))
    this.exactOption.showRequests(this.pageLanguage.countText('count.requests', exactOrder))
    this.element.disabled = !categories.some(({ name }) => name === 'likedSongs')
  }
}
