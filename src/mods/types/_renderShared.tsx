import type { ReactNode } from 'react';

/**
 * Default in-place renderer for primitive types: shows the single value
 * if there's exactly one token, otherwise renders up to 4 dots.
 */
export function renderPrimitiveInPlace(values: unknown[]): ReactNode {
  if (values.length === 0) return null;
  if (values.length === 1) {
    return <div className="token-value">{String(values[0])}</div>;
  }
  const dotsToShow = Math.min(4, values.length);
  return (
    <div className="token-dots">
      {Array.from({ length: dotsToShow }).map((_, idx) => (
        <span key={idx} className="dot" />
      ))}
    </div>
  );
}
