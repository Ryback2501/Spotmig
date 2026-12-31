import { simulationReport } from './sim/simulation.ts'

console.log(await simulationReport(process.argv.slice(2)))
