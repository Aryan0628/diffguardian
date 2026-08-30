import { describe, it, expect } from 'vitest';
import { computeRiskFiles } from '../../src/core/risk';
import type { FunctionChange, CallSite } from '../../src/core/types';

function mockCallSite(overrides?: Partial<CallSite>): CallSite {
  return {
    file: 'src/caller.ts',
    lineStart: 25,
    lineEnd: 25,
    argumentCount: 1,
    isBroken: true,
    isFixed: false,
    isIndeterminate: false,
    covered: false,
    ...overrides,
  };
}

function mockChange(overrides?: Partial<FunctionChange>): FunctionChange {
  return {
    id: 'src/test.ts:testFn:1',
    name: 'testFn',
    file: 'src/test.ts',
    lineStart: 10,
    lineEnd: 20,
    language: 'typescript',
    symbolType: 'function',
    changeType: 'signature_change',
    breaking: true,
    severity: 'breaking',
    message: 'Parameter "userId" was removed.',
    before: null as never,
    after: null as never,
    callers: [],
    ...overrides,
  };
}

describe('computeRiskFiles', () => {
  it('returns an empty list for no changes', () => {
    expect(computeRiskFiles([])).toEqual([]);
  });

  it('ignores non-breaking changes', () => {
    const changes = [
      mockChange({ severity: 'warning' }),
      mockChange({ severity: 'safe' }),
    ];
    expect(computeRiskFiles(changes)).toEqual([]);
  });

  it('marks a file critical when it has 3+ broken call sites', () => {
    const change = mockChange({
      file: 'src/api/payment.ts',
      callers: [mockCallSite(), mockCallSite(), mockCallSite()],
    });
    const [risk] = computeRiskFiles([change]);
    expect(risk.risk).toBe('critical');
    expect(risk.changes).toBe(1);
    expect(risk.reason).toContain('3 broken call site');
  });

  it('marks a file high when it has 1-2 broken call sites', () => {
    const change = mockChange({ file: 'src/a.ts', callers: [mockCallSite()] });
    expect(computeRiskFiles([change])[0].risk).toBe('high');
  });

  it('marks a file medium when a breaking change has no broken callers', () => {
    const change = mockChange({
      file: 'src/b.ts',
      callers: [mockCallSite({ isBroken: false })],
    });
    const [risk] = computeRiskFiles([change]);
    expect(risk.risk).toBe('medium');
    expect(risk.reason).toContain('no confirmed broken callers');
  });

  it('aggregates multiple breaking changes in the same file', () => {
    const changes = [
      mockChange({ file: 'src/same.ts', callers: [mockCallSite()] }),
      mockChange({ file: 'src/same.ts', callers: [mockCallSite(), mockCallSite()] }),
    ];
    const result = computeRiskFiles(changes);
    expect(result).toHaveLength(1);
    expect(result[0].changes).toBe(2);
    expect(result[0].risk).toBe('critical'); // 3 broken callers total
  });

  it('sorts critical files before high files', () => {
    const changes = [
      mockChange({ file: 'src/high.ts', callers: [mockCallSite()] }),
      mockChange({
        file: 'src/critical.ts',
        callers: [mockCallSite(), mockCallSite(), mockCallSite()],
      }),
    ];
    const result = computeRiskFiles(changes);
    expect(result.map(r => r.path)).toEqual(['src/critical.ts', 'src/high.ts']);
  });
});
