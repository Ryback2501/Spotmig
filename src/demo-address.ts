import { DEMO_PROBLEMS } from './fake/demo-problems.ts'
import { DEMO_LIBRARY_NAMES, type DemoOptions } from './fake/demo-spotify.ts'

export type DemoAddress =
  | { readonly kind: 'no-demo' }
  | ({ readonly kind: 'demo' } & DemoOptions)
  | { readonly kind: 'unknown-problem'; readonly problemName: string }
  | { readonly kind: 'unknown-library'; readonly libraryName: string }

export function demoAddress(searchParams: URLSearchParams): DemoAddress {
  if (!searchParams.has('demo')) {
    return { kind: 'no-demo' }
  }
  const problemName = searchParams.get('problem')
  const problem = DEMO_PROBLEMS.find((demoProblem) => demoProblem === problemName) ?? null
  if (problemName !== null && problem === null) {
    return { kind: 'unknown-problem', problemName }
  }
  const requestedName = searchParams.get('library')
  const libraryName = DEMO_LIBRARY_NAMES.find((name) => name === requestedName) ?? null
  if (requestedName !== null && libraryName === null) {
    return { kind: 'unknown-library', libraryName: requestedName }
  }
  return { kind: 'demo', problem, libraryName }
}
