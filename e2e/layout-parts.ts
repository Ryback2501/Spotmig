import type { Locator, Page } from '@playwright/test'

import { controlNames, shownControls } from './control-parts.ts'
import { overflowingElements } from './page-parts.ts'

const WIDEST_PHONE = 480
const SMALLEST_TARGET = 44
const EDGE_INSET = 3

interface TouchTarget {
  readonly width: number
  readonly height: number
  readonly isWhole: boolean
}

function measureTouchTargets(controls: Locator): Promise<readonly TouchTarget[]> {
  return controls.evaluateAll(
    (elements, inset) =>
      elements.map((element) => {
        const target = element.closest('label') ?? element
        target.scrollIntoView({ block: 'center', behavior: 'instant' })
        const { left, right, top, bottom, width, height } = target.getBoundingClientRect()
        const middleX = (left + right) / 2
        const middleY = (top + bottom) / 2
        const edgePoints = [
          [left + inset, middleY],
          [right - inset, middleY],
          [middleX, top + inset],
          [middleX, bottom - inset],
        ] as const
        return {
          width: Math.round(width * 10) / 10,
          height: Math.round(height * 10) / 10,
          isWhole: edgePoints.every(([x, y]) => target.contains(document.elementFromPoint(x, y))),
        }
      }),
    EDGE_INSET,
  )
}

function targetProblems({ width, height, isWhole }: TouchTarget, pageWidth: number): string[] {
  const isSmall = pageWidth <= WIDEST_PHONE && Math.min(width, height) < SMALLEST_TARGET
  return [
    ...(isSmall
      ? [`is ${width} × ${height} px, less than ${SMALLEST_TARGET} × ${SMALLEST_TARGET} px`]
      : []),
    ...(isWhole ? [] : ['is cut off or covered']),
  ]
}

function shownWidth(page: Page): number {
  const screen = page.viewportSize()
  if (screen === null) {
    throw new Error(`${page.url()} is shown with no size`)
  }
  return screen.width
}

export async function layoutProblems(page: Page): Promise<readonly string[]> {
  const pageWidth = shownWidth(page)
  const controls = shownControls(page)
  const names = await controlNames(controls)
  const targets = await measureTouchTargets(controls)
  const problems = [
    ...(await overflowingElements(page)).map((code) => `${code} needs horizontal scrolling`),
    ...targets.flatMap((target, index) =>
      targetProblems(target, pageWidth).map((problem) => `${names[index] ?? ''} ${problem}`),
    ),
  ]
  return problems.map((problem) => `${pageWidth} px: ${problem}`)
}
