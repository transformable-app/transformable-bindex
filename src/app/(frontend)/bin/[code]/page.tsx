import { notFound } from 'next/navigation'
import { GalleryWorkspace } from '@/components/Bindex/GalleryWorkspace'
import { parseBinCode } from '@/lib/bindex/links'

export default async function BinPage({ params }: { params: Promise<{ code: string }> }) {
  const code = parseBinCode((await params).code)
  if (!code) notFound()
  return <GalleryWorkspace linkedCode={code} />
}
