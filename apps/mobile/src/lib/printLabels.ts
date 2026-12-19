import { Alert } from 'react-native'
import * as Print from 'expo-print'
import { buildLabelSheetHtml, type PrintableLabelBin } from '@web/lib/bindex/labelHtml'

export { buildLabelSheetHtml, type PrintableLabelBin }

export async function printContainerLabels(containers: PrintableLabelBin[]): Promise<void> {
  if (!containers.length) {
    Alert.alert('No labels to print', 'Add a container before printing labels.')
    return
  }
  try {
    const html = buildLabelSheetHtml(containers)
    await Print.printAsync({ html })
  } catch {
    Alert.alert('Print unavailable', 'Could not create the QR label sheet.')
  }
}
