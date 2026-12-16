import '../(frontend)/globals.css'
import './trellis.css'

export const metadata = {
  title: 'Bindex — Home inventory',
  description: 'Know what is in every bin, where it lives, and find it when you need it.',
}

export default function TrellisLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="light" suppressHydrationWarning>
      <head>
        <link href="/favicon.svg" rel="icon" type="image/svg+xml" />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              let trellisTheme;
              try { trellisTheme = localStorage.getItem('trellis-theme') } catch {}
              if (trellisTheme === 'dark' || (trellisTheme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches)) {
                document.documentElement.dataset.theme = 'dark';
              }
            `,
          }}
        />
      </head>
      <body className="trellis-page">{children}</body>
    </html>
  )
}
