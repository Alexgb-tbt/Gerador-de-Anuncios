import assert from 'node:assert/strict'
import test from 'node:test'
import {
  appendPdfArchiveEntry,
  createPdfArchiveEntry,
  PDF_ARCHIVE_MAX_SIZE,
  validatePdfArchiveFile,
} from '../src/lib/pdf-archive.js'

test('validates PDF extension and storage size', () => {
  assert.doesNotThrow(() => validatePdfArchiveFile({ name: 'edital.PDF', size: PDF_ARCHIVE_MAX_SIZE }))
  assert.throws(() => validatePdfArchiveFile({ name: 'edital.txt', size: 100 }), /arquivo PDF/)
  assert.throws(() => validatePdfArchiveFile({ name: 'edital.pdf', size: PDF_ARCHIVE_MAX_SIZE + 1 }), /20 MB/)
  assert.throws(() => validatePdfArchiveFile({ name: 'vazio.pdf', size: 0 }), /vazio/)
})

test('archives extracted content separately and associates it with its existing bulletin', () => {
  const bulletin = { id: 'bulletin-1', titulo_geral: 'Reunião', data: '25/12/2026' }
  const originalBulletin = { ...bulletin }
  const previousArchive = [{ id: 'old-entry' }]
  const entry = createPdfArchiveEntry({
    id: 'pdf-1',
    path: 'user/archive/pdf-1.pdf',
    file: { name: 'reuniao.pdf' },
    text: '  Texto extraído  ',
    bulletin,
    createdAt: '2026-12-25T12:00:00.000Z',
  })
  const nextArchive = appendPdfArchiveEntry(previousArchive, entry)

  assert.deepEqual(bulletin, originalBulletin)
  assert.deepEqual(previousArchive, [{ id: 'old-entry' }])
  assert.equal(nextArchive.length, 2)
  assert.equal(nextArchive[1].bulletin_id, bulletin.id)
  assert.equal(nextArchive[1].extracted_text, 'Texto extraído')
})
