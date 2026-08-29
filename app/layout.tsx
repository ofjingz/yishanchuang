import type { Metadata } from 'next';
import './globals.css';

const description = '在昼与夜之间轻扫、触碰，打开一扇会呼吸的窗。';

export const metadata: Metadata = {
  title: '一扇窗',
  description,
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
