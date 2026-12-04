// maps/AreaCircle.tsx — one shaded area on a map: a translucent circle with its label on the rim.
// The Achievements (Slayer) areas use it on the Maps tab (slayer/SlayerMapLayer.tsx) and on the
// Map pins overlay (overlay/MapPinsField.tsx), so both draw the same mark. Inert: it takes no
// pointer, so a drag across it still pans the map. Light on purpose: the overlay imports it.

import type { JSX } from 'react'

/**
 * `tone` at opacity `a`: MUI's `alpha()` for a hex tone (the only kind the callers pass: the
 * theme's info tone and the overlay's `#29b6f6`), kept here so the overlay does not pull MUI and
 * emotion in for one function (efficiency review, 2026-12-03). Any other CSS colour is mixed by
 * the browser.
 */
export function alpha(tone: string, a: number): string {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(tone)?.[1]
  if (hex === undefined) return `color-mix(in srgb, ${tone} ${String(a * 100)}%, transparent)`
  const full = hex.length === 3 ? hex.replace(/./g, '$&$&') : hex
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16))
  return `rgba(${String(r)}, ${String(g)}, ${String(b)}, ${String(a)})`
}

/** `at` is the centre and `r` the radius, both in screen px; `text` is `areaText`'s (slayerOverlay.ts).
 *  No `text`, no rim label: the overlay shows it on hover instead (MapPinsField.tsx). */
export function AreaCircle({
  at,
  r,
  tone,
  text,
  testId
}: {
  at: { px: number; py: number }
  r: number
  tone: string
  text?: string
  testId: string
}): JSX.Element {
  return (
    <div
      data-testid={testId}
      style={{
        position: 'absolute',
        left: at.px - r,
        top: at.py - r,
        width: 2 * r,
        height: 2 * r,
        borderRadius: '50%',
        background: alpha(tone, 0.16),
        border: `1px solid ${alpha(tone, 0.7)}`,
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'center',
        pointerEvents: 'none'
      }}
    >
      {text != null && (
        <span
          style={{
            marginTop: -9,
            padding: '0 6px',
            borderRadius: 8,
            fontSize: 11,
            lineHeight: '18px',
            whiteSpace: 'nowrap',
            color: '#000',
            background: alpha(tone, 0.92)
          }}
        >
          {text}
        </span>
      )}
    </div>
  )
}
