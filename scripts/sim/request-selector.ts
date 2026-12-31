import type { RequestSelector } from './request-counter.ts'

export const SELECTOR_FORMS = 'N, create:N, add:N, add:"<name>":N, save:N or retry:N'

function namedAdditionSelector(text: string): RequestSelector | null {
  const [, quotedName, digits] = /^add:(.+):([1-9]\d*)$/.exec(text) ?? []
  if (quotedName === undefined) {
    return null
  }
  const playlistName = quotedName.replace(/^"(.*)"$/, '$1')
  return { kind: 'add', number: Number(digits), playlistName }
}

export function requestSelector(text: string): RequestSelector | null {
  const [, kind, digits] = /^(?:(create|add|save|retry):)?([1-9]\d*)$/.exec(text) ?? []
  if (digits === undefined) {
    return namedAdditionSelector(text)
  }
  const isNamedKind = kind === 'create' || kind === 'add' || kind === 'save' || kind === 'retry'
  return { kind: isNamedKind ? kind : 'any', number: Number(digits) }
}

export function selectorFrom(text: string, optionName: string): RequestSelector {
  const selector = requestSelector(text)
  if (selector === null) {
    throw new Error(`${optionName} needs ${SELECTOR_FORMS}, not "${text}"`)
  }
  return selector
}

export function selectorText({ kind, number, playlistName }: RequestSelector): string {
  const kindText = kind === 'any' ? '' : `${kind}:`
  const nameText = playlistName === undefined ? '' : `"${playlistName}":`
  return `${kindText}${nameText}${number}`
}
