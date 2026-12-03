import { test } from '@playwright/test';
import { STUDIOS } from './studios';
import { runStudio } from './run';

for (const studio of STUDIOS) {
  test(`demo: ${studio.id}`, async ({ page, context }, info) => {
    await runStudio(page, context, info, studio);
  });
}
