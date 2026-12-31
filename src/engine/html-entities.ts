const ENTITY = /&(amp|lt|gt|quot|apos|#\d+|#[xX][\da-fA-F]+);/g
const LAST_CODE_POINT = 0x10ffff
const CHARACTER_BY_NAME: ReadonlyMap<string, string> = new Map([
  ['amp', '&'],
  ['lt', '<'],
  ['gt', '>'],
  ['quot', '"'],
  ['apos', "'"],
])

function numericCharacter(reference: string): string | undefined {
  const codePoint = Number(reference.replace('#', '').replace(/^x/i, '0x'))
  return codePoint > LAST_CODE_POINT ? undefined : String.fromCodePoint(codePoint)
}

export function decodedHtmlEntities(text: string): string {
  return text.replace(
    ENTITY,
    (entity, reference: string) =>
      CHARACTER_BY_NAME.get(reference) ?? numericCharacter(reference) ?? entity,
  )
}
