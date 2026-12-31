import { extname } from 'node:path'

import { cssCommentOffsets } from './css-comments.ts'
import { htmlCommentOffsets } from './html-comments.ts'
import { jsonCommentOffsets, scriptCommentOffsets } from './script-comments.ts'

type CommentOffsets = (path: string, source: string) => readonly number[]

const COMMENT_OFFSETS_BY_EXTENSION: ReadonlyMap<string, CommentOffsets> = new Map([
  ['.ts', scriptCommentOffsets],
  ['.js', scriptCommentOffsets],
  ['.mjs', scriptCommentOffsets],
  ['.cjs', scriptCommentOffsets],
  ['.json', (_path, source) => jsonCommentOffsets(source)],
  ['.css', (_path, source) => cssCommentOffsets(source)],
  ['.html', (_path, source) => htmlCommentOffsets(source)],
])

function lineAt(offset: number, source: string): number {
  return source.slice(0, offset).split('\n').length
}

export function hasCheckedExtension(path: string): boolean {
  return COMMENT_OFFSETS_BY_EXTENSION.has(extname(path))
}

export function commentLines(path: string, source: string): readonly number[] {
  const commentOffsets = COMMENT_OFFSETS_BY_EXTENSION.get(extname(path))
  if (commentOffsets === undefined) {
    throw new Error(`cannot look for comments in ${path}: unknown file type`)
  }
  return commentOffsets(path, source).map((offset) => lineAt(offset, source))
}
