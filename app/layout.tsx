import type { Metadata } from 'next';
import './globals.css';

const description = '在昼与夜之间轻扫、触碰，打开一扇会呼吸的窗。';

export const metadata: Metadata = {
  title: '一扇窗',
  description,
  manifest: '/window/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    title: '一扇窗',
    statusBarStyle: 'black-translucent',
  },
  icons: {
    icon: [
      { url: '/window/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/window/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: '/window/icons/apple-touch-icon.png',
  },
  openGraph: {
    title: '一扇窗',
    description,
    type: 'website',
    images: [
      {
        url: '/og.png',
        width: 1731,
        height: 909,
        alt: '一扇窗——昼夜交界的森林与月光',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: '一扇窗',
    description,
    images: ['/og.png'],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
