/**
 * src/core/risk.ts
 *
 * RISK AGGREGATION.
 * Rolls the breaking changes up to a per-file risk view for the
 * AnalysisResult.riskFiles field (declared, but populated nowhere until now).
 * Pure: takes the classified/traced changes, returns RiskFile[] — no I/O.
 */

import { FunctionChange, RiskFile } from './types';

/**
 * Aggregate breaking changes per file into ranked RiskFile entries.
 *
 * Only 'breaking' changes count. A file's tier is driven by how many of its
 * call sites are confirmed broken: 3+ → critical, 1-2 → high, 0 → medium
 * (breaking API surface, but no confirmed broken caller yet). Results are
 * sorted deterministically by tier (critical → high → medium) then path.
 */
export function computeRiskFiles(changes: FunctionChange[]): RiskFile[] {
  const byFile = new Map<string, { symbols: number; broken: number }>();

  for (const change of changes) {
    if (change.severity !== 'breaking') continue;

    const entry = byFile.get(change.file) ?? { symbols: 0, broken: 0 };
    entry.symbols += 1;
    entry.broken += change.callers.filter(site => site.isBroken).length;
    byFile.set(change.file, entry);
  }

  const tierRank = { critical: 0, high: 1, medium: 2 } as const;

  const riskFiles: RiskFile[] = [...byFile.entries()].map(([path, { symbols, broken }]) => {
    const risk: RiskFile['risk'] =
      broken >= 3 ? 'critical' : broken >= 1 ? 'high' : 'medium';
    const reason =
      broken > 0
        ? `Contains ${broken} broken call site(s) across ${symbols} breaking change(s)`
        : `${symbols} breaking change(s) with no confirmed broken callers`;
    return { path, risk, reason, changes: symbols };
  });

  riskFiles.sort(
    (a, b) => tierRank[a.risk] - tierRank[b.risk] || a.path.localeCompare(b.path)
  );

  return riskFiles;
}
