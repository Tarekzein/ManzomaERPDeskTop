import { createHash, randomUUID } from 'node:crypto'
import { closeSync, copyFileSync, existsSync, openSync, readSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { CompanyProfile, ConversionPreflight, ConversionState } from '../shared/types'
import { backend } from './backend'
import { licensing } from './licensing'
import { log } from './log'
import { store } from './store'
import { folder, markerPath, readMarker, type Marker } from './conversionMarker'

export { isConverted, isFrozen, readMarker } from './conversionMarker'

/**
 * Moves a local company online (main computer only).
 *
 * The marker lives outside the company database (companies/{id}/conversion/state.json)
 * so the freeze survives restarts: while it exists the backend starts with
 * ERP_COMPANY_FROZEN=1, automation and LAN sharing stay off, and after commit the
 * local copy can never be reopened as a writable company. The original company
 * files and a recovery snapshot are always kept.
 */

const API = '/api/licensing/company-migrations'
const ACTIVE: ConversionState['state'][] = ['preflight', 'frozen', 'uploading', 'importing', 'validating', 'ready_to_commit', 'committing']
let listener: ((state: ConversionState) => void) | null = null
let running: Promise<unknown> | null = null

function writeMarker(marker: Marker): Marker {
  marker.updatedAt = new Date().toISOString()
  const file = markerPath(marker.companyId)
  writeFileSync(file + '.tmp', JSON.stringify(marker, null, 2), { mode: 0o600 })
  renameSync(file + '.tmp', file)
  listener?.(marker)
  return marker
}

function sha256File(file: string): string {
  const hash = createHash('sha256'), fd = openSync(file, 'r'), buffer = Buffer.alloc(4 * 1024 * 1024)
  try { let read: number; while ((read = readSync(fd, buffer, 0, buffer.length, null)) > 0) hash.update(buffer.subarray(0, read)) } finally { closeSync(fd) }
  return hash.digest('hex')
}

async function sourceInfo(profile: CompanyProfile): Promise<{ migrations: string[]; bytes: number; company_name: string }> {
  const output = await backend.artisan(profile.id, ['erp:conversion-source', '--json'])
  const line = output.trim().split('\n').filter((l) => l.startsWith('{')).pop()
  if (!line) throw new Error('Cannot read the company version.')
  return JSON.parse(line)
}

function serverState(state: any): Partial<Marker> {
  return { state: state.state, phase: state.phase, progress: state.progress, validation: state.validation, destination: state.destination, failure: state.failure }
}

export class CompanyConversion {
  onProgress(callback: (state: ConversionState) => void) { listener = callback }

  private mainCompany(profile: CompanyProfile | null): CompanyProfile {
    if (!profile || profile.mode !== 'local') throw new Error('Only the main computer can move this company online. Open the company on its main computer.')
    const context = licensing.context()
    if (context.assignment?.mode !== 'offline' || context.assignment.id !== profile.id || context.assignment.host_device_id !== context.deviceId) throw new Error('Only the main computer can move this company online. Open the company on its main computer.')
    return profile
  }

  async preflight(profile: CompanyProfile | null, operationId?: string): Promise<ConversionPreflight> {
    const company = this.mainCompany(profile)
    const info = await sourceInfo(company)
    try {
      const result = await licensing.authorityRequest<any>('POST', API, { operation_id: operationId ?? randomUUID(), company_id: company.id, company_name: info.company_name || company.name, estimated_bytes: info.bytes, migrations: info.migrations, dry_run: true })
      return { ok: result.ok, destination: result.destination, estimatedBytes: info.bytes, limits: result.limits, blockers: result.blockers ?? [] }
    } catch (error: any) {
      if (error?.status === 422 && error.data?.blockers) return { ok: false, destination: error.data.destination, estimatedBytes: info.bytes, limits: error.data.limits, blockers: error.data.blockers }
      if (error instanceof TypeError || ['TimeoutError', 'AbortError'].includes(error?.name)) return { ok: false, estimatedBytes: info.bytes, blockers: [{ code: 'server_unreachable', message: 'Connect to the internet to move the company online.' }] }
      throw error
    }
  }

  async status(profile: CompanyProfile | null): Promise<ConversionState | null> {
    if (!profile || profile.mode !== 'local') return null
    const marker = readMarker(profile.id)
    if (!marker || marker.operationId === 'unknown' || !ACTIVE.includes(marker.state) || running) return marker
    try {
      const remote = await licensing.authorityRequest<any>('GET', `${API}/${marker.operationId}`, undefined, 10000)
      return writeMarker({ ...marker, ...serverState(remote.operation) })
    } catch { return marker }
  }

  /** Start or resume. The caller has verified a company administrator's password just now. */
  start(profile: CompanyProfile | null, restart: (frozen: boolean) => Promise<void>): Promise<ConversionState> {
    if (running) throw new Error('The move is already running.')
    const work = this.run(this.mainCompany(profile), restart)
    running = work
    return work.finally(() => { running = null })
  }

  private async run(company: CompanyProfile, restart: (frozen: boolean) => Promise<void>): Promise<ConversionState> {
    let marker = readMarker(company.id)
    if (marker?.state === 'committed') return marker
    if (marker && !ACTIVE.includes(marker.state) && marker.state !== 'failed') marker = null
    if (marker?.state === 'failed') {
      // Ask the server: an administrator may have retried it from the licensing dashboard.
      marker = writeMarker({ ...marker, ...serverState((await licensing.authorityRequest<any>('GET', `${API}/${marker.operationId}`, undefined, 15000)).operation) })
      if (marker.state === 'failed') return marker
    }
    const info = await sourceInfo(company)
    if (!marker) {
      // Persist the operation ID first so a restart can never create a second operation.
      marker = writeMarker({ operationId: randomUUID(), companyId: company.id, state: 'preflight', phase: 'freeze', updatedAt: '' })
    }
    const created = await licensing.authorityRequest<any>('POST', API, { operation_id: marker.operationId, company_id: company.id, company_name: info.company_name || company.name, estimated_bytes: info.bytes, migrations: info.migrations }).catch((error: any) => {
      if (error?.data?.blockers?.length) throw new Error(error.data.blockers.map((b: { message: string }) => b.message).join(' '))
      throw error
    })
    marker = writeMarker({ ...marker, ...serverState(created.operation) })

    // Freeze: restart the local server read-only; automation and LAN sharing stop with it.
    if (marker.state === 'preflight' || marker.state === 'frozen') {
      marker = writeMarker({ ...marker, state: 'frozen', phase: 'freeze' })
      await restart(true)
      marker = writeMarker({ ...marker, ...serverState((await licensing.authorityRequest<any>('POST', `${API}/${marker.operationId}/freeze`)).operation) })
    } else {
      await restart(true)
    }

    // Backup: a consistent snapshot with verified attachments, kept locally as the recovery archive.
    if (!marker.archivePath || !existsSync(marker.archivePath) || ['preflight', 'frozen'].includes(marker.state)) {
      marker = writeMarker({ ...marker, phase: 'backup' })
      const output = await backend.artisan(company.id, ['erp:backup', '--bundle', '--json', '--keep=1000'], {}, 1_800_000)
      const line = output.trim().split('\n').filter((l) => l.startsWith('{')).pop()
      const created = line ? JSON.parse(line).path as string : null
      if (!created || !existsSync(created)) throw new Error('The company snapshot could not be created. Nothing was uploaded.')
      const archive = join(folder(company.id), `recovery-${new Date().toISOString().replace(/[:.]/g, '-')}.zip`)
      copyFileSync(created, archive)
      marker = writeMarker({ ...marker, archivePath: archive, archiveBytes: statSync(archive).size, archiveSha256: sha256File(archive) })
    }

    // Upload: resumable, checksummed chunks; parts the server already has are skipped.
    if (['frozen', 'uploading'].includes(marker.state)) {
      const declared = await licensing.authorityRequest<any>('POST', `${API}/${marker.operationId}/archive`, { bytes: marker.archiveBytes, sha256: marker.archiveSha256 })
      const have = new Set<number>(declared.operation.receivedChunks ?? [])
      const chunkBytes: number = declared.operation.chunkBytes, count: number = declared.operation.chunkCount
      const fd = openSync(marker.archivePath!, 'r')
      try {
        for (let index = 0; index < count; index++) {
          if (have.has(index)) continue
          const size = Math.min(chunkBytes, marker.archiveBytes! - index * chunkBytes)
          const chunk = Buffer.alloc(size)
          readSync(fd, chunk, 0, size, index * chunkBytes)
          const digest = createHash('sha256').update(chunk).digest('hex')
          for (let attempt = 1; ; attempt++) {
            try { await licensing.uploadChunk(`${API}/${marker.operationId}/chunks/${index}`, chunk, digest); break }
            catch (error) { if (attempt >= 5) throw error; await new Promise((resolve) => setTimeout(resolve, attempt * 2000)) }
          }
          have.add(index)
          listener?.({ ...marker, state: 'uploading', phase: 'upload', progress: { uploadedBytes: Math.min(marker.archiveBytes!, have.size * chunkBytes), totalBytes: marker.archiveBytes }, updatedAt: new Date().toISOString() })
        }
      } finally { closeSync(fd) }
      marker = writeMarker({ ...marker, ...serverState((await licensing.authorityRequest<any>('POST', `${API}/${marker.operationId}/import`)).operation) })
    }

    // Import and reconciliation run on the server; follow them until ready or failed.
    for (;;) {
      const remote = (await licensing.authorityRequest<any>('GET', `${API}/${marker.operationId}`, undefined, 15000)).operation
      marker = writeMarker({ ...marker, ...serverState(remote) })
      if (['ready_to_commit', 'failed', 'cancelled', 'committed'].includes(marker.state)) return marker
      await new Promise((resolve) => setTimeout(resolve, 3000))
    }
  }

  /**
   * Commit and reconnect. If the response is lost the company stays frozen and
   * status() asks the server for the outcome; nothing reopens automatically.
   */
  async commit(profile: CompanyProfile | null, reconnect: (server: CompanyProfile) => Promise<void>): Promise<ConversionState> {
    const company = this.mainCompany(profile)
    let marker = readMarker(company.id)
    if (!marker || !['ready_to_commit', 'committing', 'committed'].includes(marker.state)) throw new Error('The move is not ready to commit.')
    marker = writeMarker({ ...marker, state: 'committing', phase: 'commit' })
    const result = await licensing.authorityRequest<any>('POST', `${API}/${marker.operationId}/commit`, {}, 60000)
    if (result.certificate) licensing.acceptCertificate(result.certificate)
    marker = writeMarker({ ...marker, ...serverState(result.operation) })
    if (marker.state !== 'committed') throw new Error('The server did not confirm the move. Check its status before trying again.')
    await this.reconnect(company, marker, reconnect)
    return readMarker(company.id)!
  }

  async reconnect(company: CompanyProfile, marker: Marker, reconnect: (server: CompanyProfile) => Promise<void>): Promise<void> {
    const destination = marker.destination
    if (!destination) throw new Error('The online company address is missing. Refresh the license and open the company again.')
    const server: CompanyProfile = { id: randomUUID(), name: company.name, mode: 'server', serverUrl: destination.serverUrl, company: destination.slug, createdAt: new Date().toISOString() }
    writeMarker({ ...marker, phase: 'reconnect' })
    await reconnect(server)
    log('conversion', `company ${company.id} moved online as ${destination.slug}; local files kept as a recovery archive`)
  }

  /** Pre-commit only. The local company reopens only after the server confirms the cancellation. */
  async cancel(profile: CompanyProfile | null, restart: (frozen: boolean) => Promise<void>): Promise<ConversionState | null> {
    const company = this.mainCompany(profile)
    const marker = readMarker(company.id)
    if (!marker) return null
    if (marker.state === 'committed') throw new Error('This company has already moved online and cannot be reopened here.')
    // A running upload or import poll stops on its own once the server reports the cancellation.
    let state: Marker = marker
    if (marker.operationId !== 'unknown') {
      try { state = writeMarker({ ...marker, ...serverState((await licensing.authorityRequest<any>('POST', `${API}/${marker.operationId}/cancel`)).operation) }) }
      catch (error: any) {
        if (error?.status === 404) state = { ...marker, state: 'cancelled' }
        else throw new Error('The server could not confirm the cancellation, so the company stays paused. Try again when connected.')
      }
    }
    if (state.state !== 'cancelled') throw new Error('The server did not confirm the cancellation, so the company stays paused.')
    writeMarker({ ...state, state: 'cancelled', phase: undefined })
    await restart(false)
    return readMarker(company.id)
  }

  /** The renderer may use this to show where the local recovery archive is. */
  profileFor(companyId: string): CompanyProfile | undefined { return store.profile(companyId) }
}

export const conversion = new CompanyConversion()
