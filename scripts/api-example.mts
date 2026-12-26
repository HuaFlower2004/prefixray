import { demoTrace, prepareTrace, replayTrace, report, analyze, examples } from 'prefixray';
const trace = prepareTrace(demoTrace());
console.log(replayTrace(trace, { capacity: 32 }).simulation, report(analyze(examples.tools)));
