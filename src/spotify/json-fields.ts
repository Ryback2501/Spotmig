export function field(value: unknown, name: string): unknown {
  if (typeof value !== 'object' || value === null) {
    throw new Error(`Spotify's response has no "${name}": it is not an object`)
  }
  return new Map<string, unknown>(Object.entries(value)).get(name)
}

export function textField(value: unknown, name: string): string {
  const text = field(value, name)
  if (typeof text !== 'string') {
    throw new Error(`Spotify's response has no text in "${name}"`)
  }
  return text
}

export function numberField(value: unknown, name: string): number {
  const number = field(value, name)
  if (typeof number !== 'number') {
    throw new Error(`Spotify's response has no number in "${name}"`)
  }
  return number
}

export function listField(value: unknown, name: string): readonly unknown[] {
  const list = field(value, name)
  if (!Array.isArray(list)) {
    throw new Error(`Spotify's response has no list in "${name}"`)
  }
  return list
}

export function optionalField(value: unknown, name: string): unknown {
  return typeof value === 'object' && value !== null ? field(value, name) : undefined
}
