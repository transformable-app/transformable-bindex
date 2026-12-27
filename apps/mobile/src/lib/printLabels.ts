import type { Bin } from './InventoryContext'
import { binIcon } from './binIcon'
import { Alert, Platform } from 'react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'
import * as FileSystem from 'expo-file-system'
import * as Print from 'expo-print'
import * as Sharing from 'expo-sharing'
import type { LabelJob } from '@web/lib/bindex/labels'
import { quickJob } from '@web/lib/bindex/useLabelDesigner'

function mmToPoints(mm: number): number {
  return (mm * 72) / 25.4
}

function pageHtml(pages: string[], width: number, height: number): string {
  const w = mmToPoints(width)
  const h = mmToPoints(height)
  const content = pages.map((svg) => `<section>${svg}</section>`).join('')
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"/><style>@page{size:${w}pt ${h}pt;margin:0}html,body{margin:0;padding:0;width:${w}pt}section{width:${w}pt;height:${h}pt;overflow:hidden;break-after:page;page-break-after:always}section:last-child{break-after:auto;page-break-after:auto}svg{display:block;width:100%;height:100%}</style></head><body>${content}</body></html>`
}

async function createPdf(job: LabelJob) {
  return Print.printToFileAsync({
    html: pageHtml(job.pages, job.width, job.height),
    width: mmToPoints(job.width),
    height: mmToPoints(job.height),
    margins: { top: 0, bottom: 0, left: 0, right: 0 },
  })
}
export async function sharePdf(job: LabelJob) {
  try {
    const { uri } = await createPdf(job)
    await Sharing.shareAsync(uri, {
      mimeType: 'application/pdf',
      UTI: 'com.adobe.pdf',
      dialogTitle: 'Save or share labels',
    })
  } catch {
    Alert.alert('Export unavailable', 'Could not share this PDF.')
  }
}

export async function printLabelJob(job: LabelJob): Promise<void> {
  if (!job.pages.length) {
    Alert.alert('No labels to print', 'Select at least one container first.')
    return
  }
  try {
    const { uri } = await createPdf(job)
    await Print.printAsync({
      uri,
      ...(Platform.OS === 'ios' && {
        orientation:
          job.width > job.height ? Print.Orientation.landscape : Print.Orientation.portrait,
      }),
    })
  } catch (error) {
    // Expo rejects with PrintIncompleteException when the iOS sheet is dismissed.
    if (
      Platform.OS === 'ios' &&
      error instanceof Error &&
      'code' in error &&
      error.code === 'ERR_PRINT_INCOMPLETE'
    )
      return
    Alert.alert('Print unavailable', 'Check your printer and loaded paper, then try again.')
  }
}

export async function sharePngPages(pages: string[]): Promise<void> {
  if (!pages.length) {
    Alert.alert('No labels to export', 'Select at least one container first.')
    return
  }
  try {
    if (!(await Sharing.isAvailableAsync())) {
      Alert.alert('Sharing unavailable', 'This device cannot share files right now.')
      return
    }
    for (let index = 0; index < pages.length; index += 1) {
      const uri = `${FileSystem.cacheDirectory}bindex-labels-${Date.now()}-${index + 1}.png`
      await FileSystem.writeAsStringAsync(uri, pages[index], {
        encoding: FileSystem.EncodingType.Base64,
      })
      await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Share label sheet PNG' })
    }
  } catch {
    Alert.alert('Export unavailable', 'Could not create the PNG label sheet.')
  }
}

/* Rasterization is done by a mounted SvgXml in the Labels screen. */
export function pngPixelSize(mm: number, dpi: number): number {
  return Math.round((mm / 25.4) * dpi)
}

export async function printContainerLabel(container: Bin, codePrefix?: string): Promise<void> {
  if (!container) {
    Alert.alert('No labels to print', 'Add a container before printing labels.')
    return
  }
  try {
    await printLabelJob(
      await quickJob(
        {
          ...container,
          codePrefix,
          color: container.colorHex,
          icon: binIcon(container),
          items: container.items.map((i) => i.name),
        },
        AsyncStorage,
      ),
    )
  } catch {
    Alert.alert('Print unavailable', 'Could not create this container label.')
  }
}
