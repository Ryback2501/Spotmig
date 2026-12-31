import { describe, expect, it } from 'vitest'

import { commentLines } from '../scripts/file-comments.ts'

function sourceOf(...lines: readonly string[]): string {
  return `${lines.join('\n')}\n`
}

describe('commentLines in TypeScript and JavaScript', () => {
  it('reports a line comment on its own line', () => {
    const source = sourceOf("import { a } from './a.ts'", '', '// note', 'a()')

    expect(commentLines('src/main.ts', source)).toEqual([3])
  })

  it('reports a doc block and a reference directive, each with its own line', () => {
    const source = sourceOf(
      '/// <reference types="node" />',
      'const a = 1',
      '/** doc */',
      'export function b(): number {',
      '  return a',
      '}',
    )

    expect(commentLines('src/b.ts', source)).toEqual([1, 3])
  })

  it('reports a block comment of several lines once, at its first line', () => {
    const source = sourceOf('const a = 1', '/*', ' * two', ' */', 'export { a }')

    expect(commentLines('src/a.ts', source)).toEqual([2])
  })

  it('reports comments at the end of a line, in an empty block and at the end of the file', () => {
    const source = sourceOf('const a = 1 // one', 'function b() { /* empty */ }', 'b(a)', '// end')

    expect(commentLines('src/a.js', source)).toEqual([1, 2, 4])
  })

  it('reports a comment inside the expression of a template literal', () => {
    const source = sourceOf('const a = `x ${', '  /* inside */ 1', '} y`')

    expect(commentLines('src/a.ts', source)).toEqual([2])
  })

  it.each([
    ['a URL in a string', 'const a = { "a": "https://example.com//x" }'],
    ['a template literal', 'const a = `https://example.com // ${1 + 1} /* no */ // end`'],
    ['a regular expression', 'const a = /\\/\\//.test("x")'],
    ['a regular expression with a character class', 'const a = /[/*]/.test("x")'],
    ['a division', 'const a = 8 / 4 / 2'],
  ])('reports nothing for %s', (_situation, line) => {
    expect(commentLines('src/a.ts', sourceOf(line))).toEqual([])
  })

  it.each(['a.ts', 'a.js', 'a.mjs', 'a.cjs'])('reports a comment in %s', (path) => {
    expect(commentLines(path, sourceOf('// note'))).toEqual([1])
  })
})

describe('commentLines in JSON', () => {
  it('reports a comment', () => {
    const source = sourceOf('{', '  /* x */', '  "compilerOptions": {}', '}')

    expect(commentLines('tsconfig.json', source)).toEqual([2])
  })

  it('still reports a comment when the JSON has a syntax error', () => {
    const source = sourceOf('{ "a": 1 } }', '/* x */')

    expect(commentLines('package.json', source)).toEqual([2])
  })

  it('reports nothing for comment marks inside a string', () => {
    const source = sourceOf('{ "a": "https://example.com", "b": ["src/**", "/* no */"] }')

    expect(commentLines('a.json', source)).toEqual([])
  })
})

describe('commentLines in CSS', () => {
  it('reports every comment with its line', () => {
    const source = sourceOf('/* x */', 'a { color: red; /* y */ }', '', '/* z', ' */')

    expect(commentLines('src/probe.css', source)).toEqual([1, 2, 4])
  })

  it.each([
    ['a double-quoted string', 'a::before { content: "/* not a comment */"; }'],
    ['a single-quoted string', "a::before { content: '/* not a comment */'; }"],
    ['an escaped quote in a string', 'a::before { content: "\\" /* no */"; }'],
    ['an unquoted URL', 'a { background: url(//example.com/*.png); }'],
  ])('reports nothing for %s', (_situation, line) => {
    expect(commentLines('src/probe.css', sourceOf(line))).toEqual([])
  })
})

describe('commentLines in HTML', () => {
  it('reports an HTML comment', () => {
    const source = sourceOf('<!doctype html>', '<body>', '  <!-- x -->', '</body>')

    expect(commentLines('index.html', source)).toEqual([3])
  })

  it('reports a script comment inside a script element', () => {
    const source = sourceOf('<script type="module">', '  const a = "//"', '  // x', '</script>')

    expect(commentLines('index.html', source)).toEqual([3])
  })

  it('reports a style comment inside a style element', () => {
    const source = sourceOf('<style>', '  a { color: red; }', '  /* x */', '</style>')

    expect(commentLines('index.html', source)).toEqual([3])
  })

  it('reports comments of all three kinds in the order of the file', () => {
    const source = sourceOf(
      '<style>/* a */</style>',
      '<!-- b -->',
      '<SCRIPT>',
      '// c',
      '</SCRIPT>',
      '<!-- d -->',
    )

    expect(commentLines('index.html', source)).toEqual([1, 2, 4, 6])
  })

  it('reports nothing for comment marks in attributes and text', () => {
    const source = sourceOf(
      '<a href="https://example.com" title="<!-- no -->">// text /* text */</a>',
      '<script src="https://example.com/a.js"></script>',
    )

    expect(commentLines('index.html', source)).toEqual([])
  })
})
