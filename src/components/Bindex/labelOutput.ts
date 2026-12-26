import type { LabelJob, LabelBin } from '../../lib/bindex/labels'
import { quickJob, profileKey } from '../../lib/bindex/useLabelDesigner'

export const storage = {
  async getItem(key: string) {
    return localStorage.getItem(key)
  },
  async setItem(key: string, value: string) {
    localStorage.setItem(key, value)
  },
}
function download(blob: Blob, name: string) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 60000)
}
async function raster(svg: string, w: number, h: number, dpi: number) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.round((w * dpi) / 25.4)
  canvas.height = Math.round((h * dpi) / 25.4)
  const img = new Image()
  img.src = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }))
  try {
    await img.decode()
    const context = canvas.getContext('2d')
    if (!context) throw Error('Canvas unavailable')
    context.drawImage(img, 0, 0, canvas.width, canvas.height)
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(Error('PNG export failed'))), 'image/png'),
    )
  } finally {
    URL.revokeObjectURL(img.src)
  }
}
export async function webOutput(
  job: LabelJob,
  action: 'print' | 'test' | 'calibrate' | 'pdf' | 'png' | 'sheet',
  index = 0,
) {
  const { width, height, dpi } = job
  try {
    if (action === 'png' || action === 'sheet') {
      const single = action === 'png'
      return download(
        await raster(
          single ? job.labels[index] : job.pages[index],
          single ? job.labelWidth : width,
          single ? job.labelHeight : height,
          dpi,
        ),
        `bindex-${action}-${index + 1}.png`,
      )
    }
    if (action === 'pdf') {
      const { PDFDocument } = await import('pdf-lib')
      const pdf = await PDFDocument.create()
      for (const svg of job.pages) {
        const page = pdf.addPage([(width * 72) / 25.4, (height * 72) / 25.4])
        const image = await pdf.embedPng(
          await (await raster(svg, width, height, dpi)).arrayBuffer(),
        )
        page.drawImage(image, page.getSize())
      }
      return download(
        new Blob([new Uint8Array(await pdf.save())], { type: 'application/pdf' }),
        'bindex-labels.pdf',
      )
    }
    const frame = document.createElement('iframe')
    frame.style.cssText = 'position:fixed;width:1px;height:1px;left:-100px;border:0'
    const pages =
      action === 'test' ? [job.test] : action === 'calibrate' ? [job.calibration] : job.pages
    frame.onload = () => {
      const win = frame.contentWindow!
      win.onafterprint = () => frame.remove()
      win.focus()
      win.print()
    }
    frame.srcdoc = `<!doctype html><style>@page{size:${width}mm ${height}mm;margin:0}body{margin:0}svg{display:block;break-after:page}svg:last-child{break-after:auto}</style>${pages.join('')}`
    document.body.append(frame)
  } catch {
    window.alert('Could not prepare labels. Try a smaller batch.')
  }
}
export async function quickPrint(bin: LabelBin) {
  try {
    await webOutput(await quickJob(bin, storage), 'print')
  } catch {
    window.alert('Check the label settings before printing.')
  }
}

export function hasSavedLabels() {
  try {
    return !!localStorage.getItem(profileKey)
  } catch {
    return false
  }
}
