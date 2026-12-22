export async function extractPdfText(file) {
  const [{ GlobalWorkerOptions, getDocument }, { default: pdfWorkerUrl }] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ])
  GlobalWorkerOptions.workerSrc = pdfWorkerUrl

  const document = await getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
  }).promise

  try {
    const pages = []
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber)
      const content = await page.getTextContent()
      const lines = content.items
        .filter((item) => 'str' in item && item.str)
        .map((item) => `${item.str}${item.hasEOL ? '\n' : ' '}`)
        .join('')
        .replace(/[ \t]+\n/g, '\n')
        .replace(/[ \t]{2,}/g, ' ')
        .trim()
      if (lines) pages.push(lines)
      page.cleanup()
    }
    const text = pages.join('\n\n').trim()
    return text
  } finally {
    await document.destroy()
  }
}
