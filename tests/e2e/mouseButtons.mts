/**
 * THE MOUSE'S BACK AND FORWARD BUTTONS, pressed on the real main window (JOS-201; Forward since
 * 2026-12-05, requirements/back-navigation.md).
 *
 * WHAT THIS DOES AND DOES NOT PROVE: it raises the `app-command` on the main window, so everything
 * from `installBackButton`'s listener onward is the shipping path: the command filter, the
 * `app:back` / `app:forward` IPC, the preload bridge, the provider's subscriptions and whatever
 * affordance is registered. The ONE link it cannot drive is the OS's (Windows turning a physical
 * mouse4 / mouse5 into WM_APPCOMMAND): Electron surfaces that only as this event, and Playwright's
 * synthetic mouse has no XButton at all.
 *
 * The window is identified by its URL, positively: the overlays load `overlay.html` and any of them
 * may be open.
 */
import type { ElectronApplication } from 'playwright-core'

export function pressMouseButton(app: ElectronApplication, button: 'back' | 'forward'): Promise<boolean> {
  const command = button === 'back' ? 'browser-backward' : 'browser-forward'
  return app.evaluate(({ BrowserWindow }, cmd) => {
    const win = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('index.html'))
    if (!win) return false
    win.emit('app-command', {}, cmd)
    return true
  }, command)
}
