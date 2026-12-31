export function simulationReport(commandLine: readonly string[]): Promise<string> {
  return Promise.reject(
    new Error(`not implemented: simulation with ${commandLine.length} arguments`),
  )
}
