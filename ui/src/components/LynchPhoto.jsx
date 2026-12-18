import { useState } from "react";

// Shows ui/public/peter-lynch.jpg if it exists; otherwise a monogram placeholder.
// Use a photo you have the right to use (your own, or one with a free license + attribution).
export default function LynchPhoto({ className = "", rounded = "rounded-3xl", showCaption = false }) {
  const [failed, setFailed] = useState(false);
  return (
    <figure className={className}>
      {failed ? (
        <div className={`flex aspect-[4/5] w-full flex-col items-center justify-center bg-gradient-to-br from-emerald-400/30 to-emerald-900/40 ring-1 ring-white/20 ${rounded}`}>
          <span className="text-6xl font-bold tracking-tight text-white/90">PL</span>
          <span className="mt-2 text-xs text-emerald-100/70">Peter Lynch</span>
        </div>
      ) : (
        <img
          src="/peter-lynch.jpg"
          alt="Peter Lynch"
          onError={() => setFailed(true)}
          className={`aspect-[4/5] w-full object-cover shadow-2xl ring-1 ring-white/20 ${rounded}`}
        />
      )}
      {showCaption && (
        <figcaption className="mt-2 text-center text-[11px] text-emerald-100/70">
          Peter Lynch · Magellan Fund manager, 1977–1990
        </figcaption>
      )}
    </figure>
  );
}
