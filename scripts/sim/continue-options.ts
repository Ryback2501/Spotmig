import type { Role } from '../../src/spotify/spotify-request.ts'
import { wholeNumber } from './reading-options.ts'
import { roleNamed } from './role-name.ts'
import type { ContinueOptions } from './simulated-job.ts'

export const CONTINUE_OPTIONS = {
  'resume-after': { type: 'string' },
  'resume-as': { type: 'string' },
} as const

type ContinueValues = Readonly<Partial<Record<keyof typeof CONTINUE_OPTIONS, string | undefined>>>

function otherAccountRoleFrom(text: string): Role {
  const [, roleName = ''] = /^(.*):other$/.exec(text) ?? []
  const role = roleNamed(roleName)
  if (role === undefined) {
    throw new Error(`--resume-as needs <source|destination>:other, not "${text}"`)
  }
  return role
}

export function checkResumeAs(
  values: Readonly<Record<string, unknown>>,
  continuingOptionNames: readonly string[],
): void {
  const continues = continuingOptionNames.some((name) => (values[name] ?? false) !== false)
  if (values['resume-as'] !== undefined && !continues) {
    const optionNames = continuingOptionNames.map((name) => `--${name}`)
    const namesText = `${optionNames.slice(0, -1).join(', ')} or ${optionNames.at(-1)}`
    throw new Error(`--resume-as needs ${namesText}`)
  }
}

export function continueOptions(values: ContinueValues): ContinueOptions {
  const { 'resume-after': resumeAfter, 'resume-as': resumeAs } = values
  return {
    resumeAfterSeconds:
      resumeAfter === undefined ? undefined : wholeNumber(resumeAfter, '--resume-after', 0),
    otherAccountRole: resumeAs === undefined ? undefined : otherAccountRoleFrom(resumeAs),
  }
}
