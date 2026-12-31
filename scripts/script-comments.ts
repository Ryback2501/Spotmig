import ts from 'typescript'

function isComment(kind: ts.SyntaxKind): boolean {
  return (
    kind === ts.SyntaxKind.SingleLineCommentTrivia || kind === ts.SyntaxKind.MultiLineCommentTrivia
  )
}

function commentOffsetsAmongTokens(text: string): readonly number[] {
  const scanner = ts.createScanner(ts.ScriptTarget.Latest, false, ts.LanguageVariant.Standard, text)
  const offsets: number[] = []
  while (scanner.scan() !== ts.SyntaxKind.EndOfFileToken) {
    if (isComment(scanner.getToken())) {
      offsets.push(scanner.getTokenStart())
    }
  }
  return offsets
}

function tokensIn(node: ts.Node, sourceFile: ts.SourceFile): readonly ts.Node[] {
  const children = node.getChildren(sourceFile).filter((child) => !ts.isJSDoc(child))
  return children.length === 0 ? [node] : children.flatMap((child) => tokensIn(child, sourceFile))
}

export function scriptCommentOffsets(path: string, source: string): readonly number[] {
  const sourceFile = ts.createSourceFile(path, source, ts.ScriptTarget.Latest)
  return tokensIn(sourceFile, sourceFile).flatMap((token) => {
    const gapStart = token.getFullStart()
    const gap = source.slice(gapStart, token.getStart(sourceFile))
    return commentOffsetsAmongTokens(gap).map((offset) => gapStart + offset)
  })
}

export function jsonCommentOffsets(source: string): readonly number[] {
  return commentOffsetsAmongTokens(source)
}
