import { TrendingUp } from "lucide-react";

export default function Logo({ size = 36 }) {
  return (
    <div
      className="flex items-center justify-center rounded-xl bg-white text-neutral-900 shadow-sm"
      style={{ width: size, height: size }}
    >
      <TrendingUp size={size * 0.55} strokeWidth={2.5} />
    </div>
  );
}
