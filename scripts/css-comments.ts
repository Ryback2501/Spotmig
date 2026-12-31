const COMMENT = String.raw`(?<comment>/\*[\s\S]*?(?:\*/|$))`
const DOUBLE_QUOTED = String.raw`"(?:\\[\s\S]|[^"\\\n])*"?`
const SINGLE_QUOTED = String.raw`'(?:\\[\s\S]|[^'\\\n])*'?`
const UNQUOTED_URL = String.raw`(?<![\w-])url\(\s*(?!["'\s])(?:\\[\s\S]|[^)\\])*\)`
const ESCAPE = String.raw`\\[\s\S]`

const CSS_PART = new RegExp(
  [COMMENT, DOUBLE_QUOTED, SINGLE_QUOTED, UNQUOTED_URL, ESCAPE].join('|'),
  'gi',
)

export function cssCommentOffsets(source: string): readonly number[] {
  return [...source.matchAll(CSS_PART)]
    .filter((part) => part.groups?.['comment'] !== undefined)
    .map((part) => part.index)
}
