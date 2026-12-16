// Regenerate with node --import tsx scripts/report-schema.mjs > schemas/report-v1.json
import { z } from 'zod';
import { reportSchema } from '../src/snapshot/report-schema.ts';
console.log(
  JSON.stringify(z.toJSONSchema(reportSchema, { target: 'draft-7' }), null, 2)
);
