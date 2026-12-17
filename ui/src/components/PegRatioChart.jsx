import {
  Bar, BarChart, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { Card } from "./Card";

export default function PegRatioChart({ records }) {
  const hasPositivePeg = ({ pegRatio }) => Number.isFinite(pegRatio) && pegRatio > 0;
  const points = records.filter(hasPositivePeg).sort((a, b) => b.pegRatio - a.pegRatio);
  const excluded = records.filter((row) => !hasPositivePeg(row)).map(({ ticker }) => ticker);

  return (
    <Card className="mt-6 p-5">
      <h2 className="text-lg font-semibold">PEG at a glance</h2>
      <p className="my-3 text-sm text-slate-500">
        Yahoo Finance PEG · Green: ≤ 1 · Gray: &gt; 1 to 2 · Red: &gt; 2
      </p>
      {points.length > 0 ? (
        <div className="overflow-x-auto">
          <div style={{ minWidth: points.length * 30 }}>
            <ResponsiveContainer width="100%" height={350}>
              <BarChart data={points} margin={{ top: 12, right: 28, bottom: 8, left: 4 }}>
                <XAxis dataKey="ticker" interval={0} angle={-45} textAnchor="end" height={55} />
                <YAxis domain={[0, (max) => Math.max(2.2, max * 1.05)]} />
                <Tooltip formatter={(value) => [value, "PEG"]} />
                <Bar dataKey="pegRatio" isAnimationActive={false} maxBarSize={44}>
                  {points.map(({ ticker, pegRatio }) => (
                    <Cell key={ticker} fill={pegRatio <= 1 ? "#2ca02c" : pegRatio <= 2 ? "#808080" : "#d62728"} />
                  ))}
                </Bar>
                {[1, 2].map((value) => (
                  <ReferenceLine key={value} y={value} stroke="#64748b" strokeDasharray="5 4"
                    label={{ value: value.toFixed(1), position: "right" }} />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      ) : <p>No positive PEG values for the selected stocks.</p>}
      {excluded.length > 0 && (
        <p className="mt-3 text-xs text-slate-500">Missing or nonpositive PEG: {excluded.join(", ")}</p>
      )}
    </Card>
  );
}
