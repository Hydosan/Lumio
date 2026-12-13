import type { Metadata, Viewport } from 'next';
import { Geist_Mono, Inter_Tight } from 'next/font/google';
import { SITE_URL } from '@/lib/site';
import './globals.css';

// Clean grotesk in the Neue Montreal family of feel: medium weight, tight, mixed case.
const interTight = Inter_Tight({
  variable: '--font-display',
  subsets: ['latin'],
  weight: ['400', '500', '600'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: 'LUMIO · 说唱现场地图',
  description:
    'LUMIO 全国说唱现场地图：livehouse、演唱会和音乐节，按日期和城市查找。A map of hip-hop and rap shows across China.',
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, title: 'LUMIO', statusBarStyle: 'default' },
  openGraph: {
    title: 'LUMIO · 说唱现场地图',
    description: '全国说唱现场地图 · Hip-hop and rap shows across China',
    type: 'website',
    siteName: 'LUMIO',
    locale: 'zh_CN',
    images: [{ url: '/og.png', width: 1200, height: 630, alt: 'LUMIO 全国说唱现场地图' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'LUMIO · 说唱现场地图',
    description: '全国说唱现场地图 · Hip-hop and rap shows across China',
    images: ['/og.png'],
  },
};

// Paper all the way to the screen edges: the notch, home-indicator and browser
// bars pick up the same colour as the page
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  // App-like: no pinch or double-tap zoom on phones (the map and the poster
  // viewer handle their own zoom)
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
  themeColor: '#e4e4e4',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html
      lang="zh-CN"
      suppressHydrationWarning
      className={`${interTight.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-[#e4e4e4] text-[#161616] selection:bg-[#E51919] selection:text-[#EFEFEF]">
        {/* Before first paint: returning visitors skip the intro placeholder (no black flash). */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{if(localStorage.getItem('lumio:entry-seen'))document.documentElement.setAttribute('data-lumio-seen','')}catch(e){}" +
              // iOS Safari ignores user-scalable=no, so stop its pinch gesture directly
              "document.addEventListener('gesturestart',function(e){e.preventDefault()},{passive:false});",
          }}
        />
        {children}
      </body>
    </html>
  );
}
