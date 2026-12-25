export const PDF_ARCHIVE_MAX_SIZE = 20 * 1024 * 1024

export function validatePdfArchiveFile(file) {
  if (!file || !/\.pdf$/i.test(file.name || '')) {
    throw new Error('Selecione um arquivo PDF.')
  }
  if (file.size <= 0) {
    throw new Error('O arquivo PDF está vazio.')
  }
  if (file.size > PDF_ARCHIVE_MAX_SIZE) {
    throw new Error('O PDF deve ter no máximo 20 MB.')
  }
}

export function createPdfArchiveEntry({ id, path, file, text, bulletin, createdAt }) {
  return {
    id,
    pdf_path: path,
    pdf_name: file.name,
    extracted_text: text.trim(),
    bulletin_id: bulletin.id,
    bulletin_title: bulletin.titulo_geral || 'Anúncios',
    bulletin_date: bulletin.data || '',
    created_at: createdAt,
  }
}

export function appendPdfArchiveEntry(archive, entry) {
  return [...archive, entry]
}
