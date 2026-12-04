// CopyNote — the green line an overlay shows at its foot after a copy ("Copied /waypoint 613, 51, 12"),
// first the Zone & loot overlay's, now the Quests overlay's too, so the two read alike. MUI-free, like
// every file in this bundle; `role="status"` so a screen reader says it, no `title` (the overlay rule).

import type { JSX } from 'react'

/** How long the line stays (the Zone & loot overlay's note). */
export const COPY_NOTE_MS = 3500

export function CopyNote({ text, testId }: { text: string; testId: string }): JSX.Element {
  return (
    <div role="status" data-testid={testId} style={{ flexShrink: 0, fontSize: 10.5, padding: '4px 8px', background: 'rgba(20,60,40,0.95)', borderTop: '1px solid rgba(127,209,139,0.6)', color: '#dff5e3' }}>
      {text}
    </div>
  )
}
