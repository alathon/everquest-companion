// updateCacheCleanup.ts — drop the updater's staged installer once it is the version we run.
//
// WHY: electron-updater keeps TWO copies of the installer in
// %LOCALAPPDATA%\<updaterCacheDirName>\ after an update: `installer.exe` (the NSIS installer copies
// itself there; it is the base the NEXT differential download reuses blocks from, so it stays) and
// `pending\<installer>` (the download it ran from). The library only empties `pending` when the next
// download starts, so between updates every player carries a second ~150 MB copy (measured on the
// owner's PC, 2026-11-27: docs/community/audits/2026-11-27-deployment-size.md).
//
// THE RULE (owner, 2026-11-29: "only if the install was successful"): delete `pending` only when the
// build staged in it is the version this process runs, or older. A failed or interrupted install
// leaves the old version running, the staged build is still newer, and `pending` is kept so the
// next quit can install it without a new download. Anything unreadable is kept too.
//
// Nothing else in `pending` is needed: its `current.blockmap` was already copied up to the cache
// folder when the download finished (electron-updater AppUpdater.js executeDownload `done`).
//
// SYNCHRONOUS ON PURPOSE: it runs once from initUpdater before any check is scheduled, so it can
// never race a download writing into `pending`.

import { existsSync, readFileSync, rmSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { isStaleVersion } from '../shared/update'

export type PendingCleanup =
  | { action: 'none' }
  | { action: 'cleared'; version: string }
  | { action: 'kept'; why: string }

/** The version in an electron-builder NSIS installer name, `<artifact>-Setup-<version>.exe`. */
export function versionFromInstallerName(fileName: string): string | undefined {
  return /-Setup-(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)\.exe$/i.exec(fileName)?.[1]
}

/** Clear `<cacheDir>/pending` when the build staged there is already installed. Never throws. */
export function clearInstalledPendingUpdate(cacheDir: string, currentVersion: string): PendingCleanup {
  const pending = join(cacheDir, 'pending')
  const infoFile = join(pending, 'update-info.json')
  if (!existsSync(infoFile)) return { action: 'none' }
  let fileName: unknown
  try {
    fileName = (JSON.parse(readFileSync(infoFile, 'utf8')) as { fileName?: unknown }).fileName
  } catch (e) {
    return { action: 'kept', why: `update-info.json unreadable (${String(e)})` }
  }
  const version = typeof fileName === 'string' ? versionFromInstallerName(fileName) : undefined
  if (!version) return { action: 'kept', why: `no version in the staged file name ${String(fileName)}` }
  // isStaleVersion is false for anything it cannot parse, so an odd version is kept, never deleted.
  if (!isStaleVersion(version, currentVersion)) {
    return { action: 'kept', why: `staged ${version} is newer than the running ${currentVersion} (not installed yet)` }
  }
  try {
    rmSync(pending, { recursive: true, force: true })
  } catch (e) {
    return { action: 'kept', why: `could not remove ${pending} (${String(e)})` }
  }
  return { action: 'cleared', version }
}

/**
 * The updater's cache folder, resolved as electron-updater does it: `updaterCacheDirName` from the
 * packaged `app-update.yml`, under %LOCALAPPDATA% (AppAdapter.getAppCacheDir on Windows).
 */
export function updaterCacheDir(resourcesPath: string): string | undefined {
  let yml: string
  try {
    yml = readFileSync(join(resourcesPath, 'app-update.yml'), 'utf8')
  } catch {
    return undefined
  }
  const name = /^updaterCacheDirName:\s*['"]?([^'"\r\n]+?)['"]?\s*$/m.exec(yml)?.[1]
  if (!name || /[\\/]|\.\./.test(name)) return undefined
  const local = process.env.LOCALAPPDATA
  return join(local !== undefined && local !== '' ? local : join(homedir(), 'AppData', 'Local'), name)
}
