import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { ConversionState } from '../shared/types'
import { paths } from './paths'

/** Durable move-online marker, stored outside the company database. */
export interface Marker extends ConversionState {
  archiveBytes?: number
  archiveSha256?: string
}

export function folder(companyId: string): string {
  const dir = join(paths.company(companyId), 'conversion')
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  return dir
}
export function markerPath(companyId: string): string { return join(folder(companyId), 'state.json') }

export function readMarker(companyId: string): Marker | null {
  const file = join(paths.userData(), 'companies', companyId, 'conversion', 'state.json')
  if (!existsSync(file)) return null
  try { return JSON.parse(readFileSync(file, 'utf8')) as Marker } catch { return { operationId: 'unknown', companyId, state: 'frozen', updatedAt: new Date().toISOString() } }
}
/** The backend must refuse writes for any company with an unfinished or committed move. */
export function isFrozen(companyId: string): boolean {
  const marker = readMarker(companyId)
  return Boolean(marker && marker.state !== 'cancelled')
}
export function isConverted(companyId: string): boolean { return readMarker(companyId)?.state === 'committed' }

