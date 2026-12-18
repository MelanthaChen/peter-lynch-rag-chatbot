import { useCountUp, useInView } from "../../hooks/useMotion";

/** A big number that counts up when it scrolls into view, e.g. prefix="$" value={14} suffix="B". */
export default function StatCounter({ value, decimals = 0, prefix = "", suffix = "", label }) {
  const [ref, inView] = useInView(0.4);
  const v = useCountUp(value, inView);
  return (
    <div ref={ref}>
      <div className="text-3xl font-bold tabular-nums tracking-tight text-white md:text-4xl">
        {prefix}
        {v.toFixed(decimals)}
        {suffix}
      </div>
      <div className="mt-1 text-[11px] font-medium uppercase tracking-[0.16em] text-emerald-200/70">{label}</div>
    </div>
  );
}
