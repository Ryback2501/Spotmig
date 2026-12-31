type Selection = Map<string, Selection | null>

function nextSelection(tokens: Iterator<string>): Selection {
  const selection: Selection = new Map()
  let name = ''
  for (let token = tokens.next(); !token.done && token.value !== ')'; token = tokens.next()) {
    if (token.value === '(') {
      selection.set(name, nextSelection(tokens))
    } else if (token.value !== ',') {
      name = token.value
      selection.set(name, null)
    }
  }
  return selection
}

function selectedPart(value: unknown, selection: Selection): unknown {
  if (Array.isArray(value)) {
    return value.map((element) => selectedPart(element, selection))
  }
  if (typeof value !== 'object' || value === null) {
    return value
  }
  const selectedMembers = Object.entries(value).flatMap(([name, member]) => {
    const memberSelection = selection.get(name)
    if (memberSelection === undefined) {
      return []
    }
    return [[name, memberSelection === null ? member : selectedPart(member, memberSelection)]]
  })
  return Object.fromEntries(selectedMembers)
}

export function selectedFields(body: unknown, fields: string): unknown {
  const tokens = fields.match(/[(),]|[^(),]+/g) ?? []
  return selectedPart(body, nextSelection(tokens.values()))
}
