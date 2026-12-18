import '../(frontend)/globals.css'
import './bindex.css'

export const metadata = {
  title: 'Bindex — Home inventory',
  description: 'Know what is in every bin, where it lives, and find it when you need it.',
}

export default function BindexLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="light" suppressHydrationWarning>
      <head>
        <link href="/favicon.svg" rel="icon" type="image/svg+xml" />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              let bindexTheme;
              try { bindexTheme = localStorage.getItem('bindex-theme') } catch {}
              if (bindexTheme === 'dark' || (bindexTheme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches)) {
                document.documentElement.dataset.theme = 'dark';
              }
            `,
          }}
        />
      </head>
      <body className="bindex-page">{children}</body>
    </html>
  )
}
