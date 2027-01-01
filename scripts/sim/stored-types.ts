import { fileURLToPath } from 'node:url'

import ts from 'typescript'

export type StoredType =
  string | readonly StoredType[] | { readonly [fieldName: string]: StoredType }

const STORED_RECORDS_PATH = fileURLToPath(
  new URL('../../src/storage/stored-records.ts', import.meta.url),
)
const TABLE_NAMES = ['PageValues', 'RecordValues']
const COMPILER_OPTIONS: ts.CompilerOptions = {
  strict: true,
  exactOptionalPropertyTypes: true,
  allowImportingTsExtensions: true,
  noEmit: true,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  target: ts.ScriptTarget.ES2023,
  types: [],
}

const TEXT_FORMAT = ts.TypeFormatFlags.UseSingleQuotesForStringLiteralType

class StoredTypeReader {
  private readonly typeChecker: ts.TypeChecker

  constructor(typeChecker: ts.TypeChecker) {
    this.typeChecker = typeChecker
  }

  fieldTypes(type: ts.Type): Readonly<Record<string, StoredType>> {
    const fields = this.typeChecker.getPropertiesOfType(type).map((field) => {
      const isOptional = (field.flags & ts.SymbolFlags.Optional) !== 0
      const fieldType = this.storedType(this.typeChecker.getTypeOfSymbol(field))
      return [isOptional ? `${field.name}?` : field.name, fieldType] as const
    })
    return Object.fromEntries(fields)
  }

  private storedType(type: ts.Type): StoredType {
    if (type.isUnion() && (type.flags & ts.TypeFlags.Boolean) === 0) {
      return { oneOf: this.memberTypes(type) }
    }
    if ((type.flags & (ts.TypeFlags.Object | ts.TypeFlags.Intersection)) === 0) {
      return this.typeChecker.typeToString(type, undefined, TEXT_FORMAT)
    }
    const elementType = this.typeChecker.getIndexTypeOfType(type, ts.IndexKind.Number)
    return elementType === undefined ? this.fieldTypes(type) : [this.storedType(elementType)]
  }

  private memberTypes({ types }: ts.UnionType): readonly StoredType[] {
    return types
      .map((memberType) => this.storedType(memberType))
      .map((storedType) => ({ storedType, text: JSON.stringify(storedType) }))
      .toSorted((one, other) => (one.text < other.text ? -1 : 1))
      .map(({ storedType }) => storedType)
  }
}

function recordTables(program: ts.Program): readonly ts.InterfaceDeclaration[] {
  const sourceFile = program.getSourceFile(STORED_RECORDS_PATH)
  if (sourceFile === undefined) {
    throw new Error(`the stored records could not be read from ${STORED_RECORDS_PATH}`)
  }
  return sourceFile.statements
    .filter(ts.isInterfaceDeclaration)
    .filter(({ name }) => TABLE_NAMES.includes(name.text))
}

export function storedTypeByRecordName(
  compilerHost = ts.createCompilerHost(COMPILER_OPTIONS),
): Readonly<Record<string, StoredType>> {
  const program = ts.createProgram([STORED_RECORDS_PATH], COMPILER_OPTIONS, compilerHost)
  const typeChecker = program.getTypeChecker()
  const storedTypeReader = new StoredTypeReader(typeChecker)
  const fieldTypesByTable = recordTables(program).map(({ name }) =>
    storedTypeReader.fieldTypes(typeChecker.getTypeAtLocation(name)),
  )
  return Object.fromEntries(fieldTypesByTable.flatMap(Object.entries<StoredType>))
}
