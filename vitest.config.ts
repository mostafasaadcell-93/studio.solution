import { defineConfig } from 'vitest/config';

// App unit tests only. Edge-function tests run with Deno (see supabase/functions/**/*.test.ts).
export default defineConfig({
  test: { include: ['src/**/*.test.ts'] },
});
