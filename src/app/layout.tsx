import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'pokingstick — Texas Hold’em probability lab',
  description: 'Client-side Texas Hold’em equity, outs and pot-odds visualizer.',
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="min-h-full antialiased">{children}</body>
    </html>
  )
}
