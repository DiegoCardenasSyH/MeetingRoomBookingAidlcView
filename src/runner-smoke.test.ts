import { describe, expect, it } from 'vitest';

// Trivial probe (plan Paso 2): proves the runner is wired up and green before
// the first real test of the plan runs (runner_ready_before_first_test).
describe('test runner', () => {
  it('runs a trivial assertion in the jsdom environment', () => {
    expect(typeof document).toBe('object');
    expect(document.createElement('div')).toBeInstanceOf(HTMLDivElement);
    expect(1 + 1).toBe(2);
  });
});
