import { cssCommentOffsets } from './css-comments.ts'
import { scriptCommentOffsets } from './script-comments.ts'

const ATTRIBUTES = String.raw`(?:"[^"]*"|'[^']*'|[^"'>])*`
const COMMENT = String.raw`(?<comment><!--(?:-?>|[\s\S]*?(?:--!?>|$)))`
const SCRIPT = String.raw`<script(?=[\s/>])${ATTRIBUTES}>(?<script>[\s\S]*?)(?=</script[\s/>]|$)`
const STYLE = String.raw`<style(?=[\s/>])${ATTRIBUTES}>(?<style>[\s\S]*?)(?=</style[\s/>]|$)`
const TAG = String.raw`</?[a-z]${ATTRIBUTES}>`

const HTML_PART = new RegExp([COMMENT, SCRIPT, STYLE, TAG].join('|'), 'gi')

function commentOffsetsInPart(part: RegExpExecArray): readonly number[] {
  const { comment, script, style } = part.groups ?? {}
  if (comment !== undefined) {
    return [part.index]
  }
  if (script !== undefined) {
    const start = part.index + part[0].length - script.length
    return scriptCommentOffsets('inline-script.js', script).map((offset) => start + offset)
  }
  if (style !== undefined) {
    const start = part.index + part[0].length - style.length
    return cssCommentOffsets(style).map((offset) => start + offset)
  }
  return []
}

export function htmlCommentOffsets(source: string): readonly number[] {
  return [...source.matchAll(HTML_PART)].flatMap(commentOffsetsInPart)
}
