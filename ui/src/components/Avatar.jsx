import { useState } from "react";
import { AVATAR_HUES, initialsOf } from "../utils/experts";

// Circular investor portrait. Renders /avatars/<id>.png when that file loads;
// on error (or while the portraits are not installed yet) it falls back to a
// colored monogram disc with a distinct hue per investor.
export default function Avatar({ id, name, size = 56, className = "" }) {
  const [failedId, setFailedId] = useState(null);
  const label = name || id;

  if (failedId !== id) {
    return (
      <img
        src={`/avatars/${id}.png`}
        alt={label}
        onError={() => setFailedId(id)}
        className={`shrink-0 rounded-full object-cover ${className}`}
        style={{ width: size, height: size }}
      />
    );
  }

  const hue = AVATAR_HUES[id] ?? 220;
  return (
    <span
      role="img"
      aria-label={label}
      className={`flex shrink-0 select-none items-center justify-center rounded-full font-semibold text-white ${className}`}
      style={{
        width: size,
        height: size,
        backgroundColor: `hsl(${hue} 45% 32%)`,
        fontSize: Math.max(10, Math.round(size * 0.36)),
      }}
    >
      {initialsOf(label)}
    </span>
  );
}
