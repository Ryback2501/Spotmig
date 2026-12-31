import { DEMO_PROBLEMS, type DemoProblem } from './fake/demo-spotify.ts'

export type DemoAddress =
  | { readonly kind: 'no-demo' }
  | { readonly kind: 'demo'; readonly problem: DemoProblem | null }
  | { readonly kind: 'unknown-problem'; readonly problemName: string }

export function demoAddress(searchParams: URLSearchParams): DemoAddress {
  if (!searchParams.has('demo')) {
    return { kind: 'no-demo' }
  }
  const problemName = searchParams.get('problem')
  if (problemName === null) {
    return { kind: 'demo', problem: null }
  }
  const problem = DEMO_PROBLEMS.find((demoProblem) => demoProblem === problemName)
  return problem === undefined
    ? { kind: 'unknown-problem', problemName }
    : { kind: 'demo', problem }
}
