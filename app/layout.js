import '../src/style.css'

export const metadata = {
  title: 'Lakon · Panggung latihan',
  description: 'Buat ruang latihan 3D bersama teman. Atur karakter, gestur, dan properti di Teater, Bulan, atau Mars tanpa perlu login.'
}

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#140e19'
}

export default function RootLayout({ children }) {
  return (
    <html lang="id">
      <head>
        <link
          rel="icon"
          href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ctext y='26' font-size='26'%3E%F0%9F%8E%AD%3C/text%3E%3C/svg%3E"
        />
      </head>
      <body>{children}</body>
    </html>
  )
}
