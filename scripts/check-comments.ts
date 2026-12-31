import { readFileSync } from 'node:fs'

import { commentLines } from './file-comments.ts'
import { projectFiles } from './project-files.ts'

const paths = projectFiles('.')
const commentLocations = paths.flatMap((path) =>
  commentLines(path, readFileSync(path, 'utf8')).map((line) => `${path}:${line}`),
)

if (commentLocations.length > 0) {
  console.error('Comments are not allowed in project files:')
  console.error(commentLocations.join('\n'))
  process.exitCode = 1
} else {
  console.log(`No comments in ${paths.length} project files`)
}
