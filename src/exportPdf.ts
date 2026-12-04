import { fileBase } from './storage.ts'

/** PDF page sides are limited (Acrobat's maximum is 200 inches = 14400 points), so very big maps are scaled down. */
const MAX_PAGE = 14000

/**
 * The PDF fonts used here only cover Western European text, so symbols the SVG draws as glyphs are
 * swapped for plain characters first.
 */
const plain = (svg: string) => svg.replaceAll('⚠', '!').replaceAll('★', '*').replaceAll('→', '->')

/**
 * Turns the exported map picture into a vector PDF: one page the size of the picture, so the whole
 * map, legend and key stay together and stay sharp at any zoom. The PDF libraries are loaded only when
 * you export, so they cost nothing the rest of the time.
 */
export async function downloadPdf(svgText: string, title: string): Promise<void> {
  const [{ jsPDF }, { svg2pdf }] = await Promise.all([import('jspdf'), import('svg2pdf.js')])

  const svgEl = new DOMParser().parseFromString(plain(svgText), 'image/svg+xml').documentElement
  const width = Number(svgEl.getAttribute('width'))
  const height = Number(svgEl.getAttribute('height'))
  if (!(width > 0) || !(height > 0)) throw new Error('Could not work out the size of the map.')

  const scale = Math.min(1, MAX_PAGE / Math.max(width, height))
  const pageW = width * scale
  const pageH = height * scale

  const doc = new jsPDF({
    unit: 'pt',
    format: [pageW, pageH],
    orientation: pageW >= pageH ? 'landscape' : 'portrait',
  })
  doc.setProperties({ title })
  await svg2pdf(svgEl, doc, { x: 0, y: 0, width: pageW, height: pageH })
  doc.save(`${fileBase(title)}.pdf`)
}
