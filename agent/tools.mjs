import { tool, obj, list, int } from './schema.mjs';
import { analyze, report } from '../src/core.js';
import { prepareTrace, replayTrace, scenarioGrid } from '../src/scenario.js';
export const tools = [
  tool(
    'compare_prefix',
    'Locate the earliest changed field of multiple LLM request bodies and measure shared projected bytes. Returns masked paths without prompt bodies.',
    {
      requests: list(
        obj('Model request body.'),
        2,
        200,
        'Two or more JSON request bodies, without headers.',
      ),
    },
    ['requests'],
    ({ requests }) => report(analyze(requests)),
  ),
  tool(
    'simulate_cache',
    'Simulate prefix reuse by tenant, provider, model and route. Report observed token counts separately from simulated byte reuse.',
    {
      records: list(
        obj(
          'Request object, or envelope with request, optional at_ms, tenant, provider and usage.',
        ),
        1,
        2500,
        'Requests in chronological order.',
      ),
      ttl: int(1, 2592000, 'Seconds before expiry.'),
      capacity: int(1, 50000, 'Number of entries.'),
      minimum: int(0, 32000000, 'Minimum shared byte count.'),
      block: int(1, 1048576, 'Rounding quantum, in bytes.'),
    },
    ['records'],
    ({ records, ...options }) => {
      const data = prepareTrace(records);
      const { outcomes, ...totals } = replayTrace(data, options);
      return { ...totals, grid: scenarioGrid(data, options), firstRows: outcomes.slice(0, 12) };
    },
  ),
];
