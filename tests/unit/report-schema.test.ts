import { expect, it } from 'vitest';
import { z } from 'zod';
import schema from '../../schemas/report-v1.json';
import { reportSchema } from '../../src/snapshot/report-schema.js';
it('publishes the same report shape as the runtime reader', () => {
  expect(schema).toEqual(z.toJSONSchema(reportSchema, { target: 'draft-7' }));
});
