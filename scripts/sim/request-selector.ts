import type { RequestSelector } from './request-counter.ts'

export function requestSelector(text: string): RequestSelector | null {
  const [, kind, digits] = /^(?:(create|add|save):)?([1-9]\d*)$/.exec(text) ?? []
  if (digits === undefined) {
    return null
  }
  const isWriteKind = kind === 'create' || kind === 'add' || kind === 'save'
  return { kind: isWriteKind ? kind : 'any', number: Number(digits) }
}

export function selectorFrom(text: string, optionName: string): RequestSelector {
  const selector = requestSelector(text)
  if (selector === null) {
    throw new Error(`${optionName} needs N, create:N, add:N or save:N, not "${text}"`)
  }
  return selector
}
