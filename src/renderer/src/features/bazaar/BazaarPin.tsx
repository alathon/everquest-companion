// BazaarPin — "Pin to Overview": the tab's current search, frozen into a new Overview widget
// (plan Phase 2). Each press adds another widget, so a player can keep several searches there.

import { type JSX, useState } from 'react'
import { Button, Snackbar } from '@mui/material'
import PushPinIcon from '@mui/icons-material/PushPin'
import { addOverviewWidget, overviewAddedRoom } from '@shared/overviewLayout'
import type { BazaarSavedSearch } from '@shared/bazaarSavedSearch'
import { Tooltip } from '../../lib/Tooltip'
import { useOverviewLayout } from '../overview/useOverviewLayout'

export function PinToOverview({ search }: { search: () => BazaarSavedSearch }): JSX.Element {
  const { layout, save } = useOverviewLayout()
  const [done, setDone] = useState(false)
  const full = layout !== null && overviewAddedRoom(layout) <= 0
  return (
    <>
      <Tooltip title={full ? 'Overview is full - remove a widget there first.' : 'Add this search, with its filters, as a widget on Overview.'}>
        <span>
          <Button
            size="small"
            variant="outlined"
            startIcon={<PushPinIcon sx={{ fontSize: 16 }} />}
            disabled={layout === null || full}
            data-testid="bazaar-pin-overview"
            onClick={() => {
              if (layout === null) return
              const next = addOverviewWidget(layout, 'bazaar', search())
              if (next.id === null) return
              save(next.layout)
              setDone(true)
            }}
          >
            Pin to Overview
          </Button>
        </span>
      </Tooltip>
      <Snackbar
        open={done}
        autoHideDuration={2500}
        onClose={() => {
          setDone(false)
        }}
        message="Pinned to Overview"
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      />
    </>
  )
}
