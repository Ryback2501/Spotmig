import type { Role } from '../../src/spotify/spotify-request.ts'
import { wholeNumber } from './reading-options.ts'
import { roleNamed } from './role-name.ts'
import type { ResumeOptions } from './simulated-job.ts'

export const RESUME_OPTIONS = {
  'resume-after': { type: 'string' },
  'resume-as': { type: 'string' },
} as const

type ResumeValues = Readonly<Partial<Record<keyof typeof RESUME_OPTIONS, string | undefined>>>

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
  resumingOptionNames: readonly string[],
): void {
  const isResumed = resumingOptionNames.some((name) => (values[name] ?? false) !== false)
  if (values['resume-as'] !== undefined && !isResumed) {
    const optionNames = resumingOptionNames.map((name) => `--${name}`)
    const namesText = `${optionNames.slice(0, -1).join(', ')} or ${optionNames.at(-1)}`
    throw new Error(`--resume-as needs ${namesText}`)
  }
}

export function resumeOptions(values: ResumeValues): ResumeOptions {
  const { 'resume-after': resumeAfter, 'resume-as': resumeAs } = values
  return {
    resumeAfterSeconds:
      resumeAfter === undefined ? undefined : wholeNumber(resumeAfter, '--resume-after', 0),
    otherAccountRole: resumeAs === undefined ? undefined : otherAccountRoleFrom(resumeAs),
  }
}
