import React, { useMemo, useState } from 'react';
import { Check, CheckSquare, Sliders, Square, Table2 } from 'lucide-react';

interface CalculatorSliderSpec {
  id: string;
  label: string;
  min: number;
  max: number;
  step?: number;
  defaultValue: number;
  unit?: string;
}

interface GenUICalculatorSpec {
  type: 'calculator';
  title: string;
  subtitle?: string;
  sliders: CalculatorSliderSpec[];
  /** Simple safe formula mode: 'sum' | 'product' | 'monthly_savings' | 'compound' */
  formula?: 'sum' | 'product' | 'monthly_savings' | 'compound';
  resultLabel?: string;
  resultPrefix?: string;
  resultSuffix?: string;
}

interface GenUIChecklistSpec {
  type: 'checklist';
  title: string;
  subtitle?: string;
  items: Array<{ id?: string; text: string; detail?: string; done?: boolean }>;
}

interface GenUIComparisonSpec {
  type: 'comparison';
  title: string;
  subtitle?: string;
  columns: string[];
  rows: Array<{ label: string; values: string[] }>;
}

interface GenUIMetricsSpec {
  type: 'metrics';
  title: string;
  subtitle?: string;
  cards: Array<{ label: string; value: string; note?: string }>;
}

export type GenUIWidgetSpec =
  | GenUICalculatorSpec
  | GenUIChecklistSpec
  | GenUIComparisonSpec
  | GenUIMetricsSpec;

export function parseGenUIWidget(raw: string): GenUIWidgetSpec | null {
  try {
    const parsed = JSON.parse(raw.trim()) as Partial<GenUIWidgetSpec>;
    if (!parsed || typeof parsed !== 'object' || typeof parsed.title !== 'string') return null;
    if (parsed.type === 'calculator' && Array.isArray(parsed.sliders) && parsed.sliders.length > 0) {
      return parsed as GenUICalculatorSpec;
    }
    if (parsed.type === 'checklist' && Array.isArray(parsed.items) && parsed.items.length > 0) {
      return parsed as GenUIChecklistSpec;
    }
    if (
      parsed.type === 'comparison' &&
      Array.isArray(parsed.columns) &&
      Array.isArray(parsed.rows) &&
      parsed.rows.length > 0
    ) {
      return parsed as GenUIComparisonSpec;
    }
    if (parsed.type === 'metrics' && Array.isArray(parsed.cards) && parsed.cards.length > 0) {
      return parsed as GenUIMetricsSpec;
    }
    return null;
  } catch {
    return null;
  }
}

export const GenUIWidget: React.FC<{ spec: GenUIWidgetSpec }> = ({ spec }) => {
  const [sliderValues, setSliderValues] = useState<Record<string, number>>(() => {
    if (spec.type !== 'calculator') return {};
    const initial: Record<string, number> = {};
    spec.sliders.forEach((s) => {
      initial[s.id] = Number.isFinite(s.defaultValue) ? s.defaultValue : s.min;
    });
    return initial;
  });

  const [checkedMap, setCheckedMap] = useState<Record<number, boolean>>(() => {
    if (spec.type !== 'checklist') return {};
    const initial: Record<number, boolean> = {};
    spec.items.forEach((item, idx) => {
      initial[idx] = Boolean(item.done);
    });
    return initial;
  });

  const [filterText, setFilterText] = useState('');

  const calcResult = useMemo(() => {
    if (spec.type !== 'calculator') return 0;
    const vals = spec.sliders.map((s) => sliderValues[s.id] ?? s.defaultValue);
    switch (spec.formula) {
      case 'product':
        return vals.reduce((acc, v) => acc * v, 1);
      case 'monthly_savings': {
        const [monthly = 0, months = 12, discountPct = 14] = vals;
        return monthly * months * (1 - discountPct / 100);
      }
      case 'compound': {
        const [principal = 1000, ratePct = 8, years = 5] = vals;
        return principal * Math.pow(1 + ratePct / 100, years);
      }
      case 'sum':
      default:
        return vals.reduce((acc, v) => acc + v, 0);
    }
  }, [spec, sliderValues]);

  if (spec.type === 'calculator') {
    return (
      <div className="my-4 rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1224] p-4 sm:p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#1D64E8] dark:text-[#68A2FF]">
              <Sliders className="w-3.5 h-3.5" />
              <span>Interactive Calculator</span>
            </div>
            <h4 className="text-sm sm:text-base font-bold font-display text-slate-900 dark:text-white mt-0.5">
              {spec.title}
            </h4>
            {spec.subtitle && (
              <p className="text-xs text-slate-500 dark:text-[#7E90B0] mt-0.5">{spec.subtitle}</p>
            )}
          </div>
          <div className="text-right shrink-0">
            <div className="text-[11px] text-slate-500 dark:text-[#7E90B0]">
              {spec.resultLabel || 'Live Estimate'}
            </div>
            <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#1D64E8] dark:text-[#68A2FF]">
              {spec.resultPrefix || ''}
              {Math.round(calcResult * 100) / 100 === Math.round(calcResult)
                ? Math.round(calcResult).toLocaleString()
                : calcResult.toLocaleString(undefined, { maximumFractionDigits: 2 })}
              {spec.resultSuffix || ''}
            </div>
          </div>
        </div>

        <div className="space-y-3 pt-1 border-t border-slate-200/80 dark:border-[#18223C]">
          {spec.sliders.map((s) => {
            const val = sliderValues[s.id] ?? s.defaultValue;
            return (
              <label key={s.id} className="block space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700 dark:text-[#C5D2E8]">{s.label}</span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                    {val.toLocaleString()}
                    {s.unit ? ` ${s.unit}` : ''}
                  </span>
                </div>
                <input
                  type="range"
                  min={s.min}
                  max={s.max}
                  step={s.step ?? 1}
                  value={val}
                  onChange={(e) =>
                    setSliderValues((prev) => ({ ...prev, [s.id]: Number(e.target.value) }))
                  }
                  className="w-full accent-[#2E7BFF] cursor-pointer"
                />
              </label>
            );
          })}
        </div>
      </div>
    );
  }

  if (spec.type === 'checklist') {
    const doneCount = spec.items.filter((_, idx) => checkedMap[idx]).length;
    const pct = Math.round((doneCount / Math.max(1, spec.items.length)) * 100);
    return (
      <div className="my-4 rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1224] p-4 sm:p-5 space-y-3.5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h4 className="text-sm sm:text-base font-bold font-display text-slate-900 dark:text-white">
              {spec.title}
            </h4>
            {spec.subtitle && (
              <p className="text-xs text-slate-500 dark:text-[#7E90B0] mt-0.5">{spec.subtitle}</p>
            )}
          </div>
          <span className="text-xs font-mono font-semibold tabular-nums text-[#1D64E8] dark:text-[#68A2FF] shrink-0">
            {doneCount}/{spec.items.length} ({pct}%)
          </span>
        </div>

        <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-[#172340] overflow-hidden">
          <div
            className="h-full bg-[#2E7BFF] transition-all duration-200"
            style={{ width: `${pct}%` }}
          />
        </div>

        <div className="space-y-1.5">
          {spec.items.map((item, idx) => {
            const done = Boolean(checkedMap[idx]);
            return (
              <button
                key={item.id || idx}
                type="button"
                onClick={() => setCheckedMap((prev) => ({ ...prev, [idx]: !done }))}
                className="w-full text-left flex items-start gap-2.5 p-2 rounded-xl hover:bg-slate-50 dark:hover:bg-[#111B33] transition-colors"
              >
                {done ? (
                  <CheckSquare className="w-4 h-4 text-[#2E7BFF] shrink-0 mt-0.5" />
                ) : (
                  <Square className="w-4 h-4 text-slate-400 dark:text-[#5F7194] shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <div
                    className={`text-xs sm:text-sm font-medium ${
                      done
                        ? 'line-through text-slate-400 dark:text-[#66789A]'
                        : 'text-slate-800 dark:text-[#E5EEFA]'
                    }`}
                  >
                    {item.text}
                  </div>
                  {item.detail && (
                    <div className="text-[11px] text-slate-500 dark:text-[#7E90B0] mt-0.5">
                      {item.detail}
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  if (spec.type === 'comparison') {
    const q = filterText.trim().toLowerCase();
    const visibleRows = q
      ? spec.rows.filter(
          (r) =>
            r.label.toLowerCase().includes(q) ||
            r.values.some((v) => v.toLowerCase().includes(q))
        )
      : spec.rows;

    return (
      <div className="my-4 rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1224] overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-[#18223C] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#1D64E8] dark:text-[#68A2FF]">
              <Table2 className="w-3.5 h-3.5" />
              <span>Interactive Comparison</span>
            </div>
            <h4 className="text-sm font-bold font-display text-slate-900 dark:text-white mt-0.5">
              {spec.title}
            </h4>
          </div>
          {spec.rows.length > 3 && (
            <input
              type="text"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Filter rows..."
              className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#090F1E] text-xs focus:outline-none focus:border-[#2E7BFF]"
            />
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 dark:bg-[#0E162B] border-b border-slate-200 dark:border-[#18223C]">
                <th className="px-3.5 py-2.5 font-semibold text-slate-600 dark:text-[#94A3C2]">
                  Criteria
                </th>
                {spec.columns.map((col) => (
                  <th
                    key={col}
                    className="px-3.5 py-2.5 font-semibold text-slate-900 dark:text-white whitespace-nowrap"
                  >
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-[#16203B]">
              {visibleRows.map((row) => (
                <tr key={row.label} className="hover:bg-slate-50/70 dark:hover:bg-[#0E162B]/60">
                  <td className="px-3.5 py-2.5 font-medium text-slate-700 dark:text-[#C5D2E8]">
                    {row.label}
                  </td>
                  {row.values.map((val, idx) => (
                    <td
                      key={idx}
                      className="px-3.5 py-2.5 text-slate-600 dark:text-[#9EB0D0] tabular-nums"
                    >
                      {val === 'Yes' ? (
                        <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                          <Check className="w-3.5 h-3.5" />
                          Yes
                        </span>
                      ) : (
                        val
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  return (
    <div className="my-4 rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1224] p-4 space-y-3">
      <div>
        <h4 className="text-sm font-bold font-display text-slate-900 dark:text-white">
          {spec.title}
        </h4>
        {spec.subtitle && (
          <p className="text-xs text-slate-500 dark:text-[#7E90B0] mt-0.5">{spec.subtitle}</p>
        )}
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {spec.cards.map((card) => (
          <div
            key={card.label}
            className="rounded-xl border border-slate-200 dark:border-[#1A2540] bg-slate-50/70 dark:bg-[#0E162B] p-3"
          >
            <div className="text-[11px] text-slate-500 dark:text-[#7E90B0]">{card.label}</div>
            <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
              {card.value}
            </div>
            {card.note && (
              <div className="text-[11px] text-slate-500 dark:text-[#7E90B0] mt-0.5">
                {card.note}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
