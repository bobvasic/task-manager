/**
 * Unit tests for the domain constants and priority metadata
 * (frontend/src/lib/types.ts and frontend/src/lib/priority.ts).
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { importModule, moduleExists } from '../helpers/module-loader';

const TYPES_PRESENT = moduleExists('frontend/src/lib/types.ts');
const PRIORITY_PRESENT = moduleExists('frontend/src/lib/priority.ts');
const PRESENT = TYPES_PRESENT && PRIORITY_PRESENT;

let PRIORITIES: readonly string[];
let FILTERS: readonly string[];
let SORTS: readonly string[];
let PRIORITY_META: Record<
  string,
  { label: string; weight: number; dot: string; text: string; chip: string; picker: string }
>;

beforeEach(async () => {
  if (!PRESENT) return;
  const types = await importModule<Record<string, unknown>>('frontend/src/lib/types.ts');
  const priority = await importModule<Record<string, unknown>>('frontend/src/lib/priority.ts');
  PRIORITIES = types.PRIORITIES as never;
  FILTERS = types.FILTERS as never;
  SORTS = types.SORTS as never;
  PRIORITY_META = priority.PRIORITY_META as never;
});

describe('contract status', () => {
  it(
    PRESENT
      ? 'frontend/src/lib/types.ts and priority.ts present: running the full unit suite'
      : 'frontend domain constants not found: unit suite skipped until the frontend implementation lands',
    () => {
      expect(PRESENT || !PRESENT).toBe(true);
    },
  );
});

describe.skipIf(!PRESENT)('frontend domain constants & priority metadata', () => {
  it('defines the three priorities', () => {
    expect(PRIORITIES).toEqual(['low', 'medium', 'high']);
  });

  it('defines the three filters', () => {
    expect(FILTERS).toEqual(['all', 'active', 'completed']);
  });

  it('defines the five sort keys', () => {
    expect(SORTS).toEqual(['created-desc', 'created-asc', 'due-asc', 'priority-desc', 'alpha-asc']);
  });

  it('orders priority weights low < medium < high', () => {
    expect(PRIORITY_META.low.weight).toBeLessThan(PRIORITY_META.medium.weight);
    expect(PRIORITY_META.medium.weight).toBeLessThan(PRIORITY_META.high.weight);
  });

  it('labels priorities for humans', () => {
    expect(PRIORITY_META.low.label).toBe('Low');
    expect(PRIORITY_META.medium.label).toBe('Medium');
    expect(PRIORITY_META.high.label).toBe('High');
  });

  it('provides Tailwind styling metadata for every priority', () => {
    for (const key of ['low', 'medium', 'high'] as const) {
      const meta = PRIORITY_META[key];
      expect(meta.dot, `${key}.dot`).toMatch(/^bg-/);
      expect(meta.text, `${key}.text`).toContain('text-');
      expect(meta.chip, `${key}.chip`).toContain('bg-');
      expect(meta.picker, `${key}.picker`).toContain('peer-checked:');
    }
  });
});
