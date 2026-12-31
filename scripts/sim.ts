import { simulationReport } from './sim/simulation.ts'

try {
  console.log(await simulationReport(process.argv.slice(2)))
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
}
