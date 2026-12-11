import type { Metadata } from 'next';
import { Geist_Mono, Inter_Tight, Pixelify_Sans } from 'next/font/google';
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

const pixelifySans = Pixelify_Sans({
  variable: '--font-pixel',
  subsets: ['latin'],
  weight: ['400', '600'],
});

export const metadata: Metadata = {
  title: 'LUMIO · 说唱现场地图',
  description:
    'LUMIO — China hip-hop & rap livehouse, concert, and festival map powered by Mapbox, ShowStart & Xiaohongshu.',
  openGraph: {
    title: 'LUMIO · 说唱现场地图',
    description:
      'Discover upcoming hip-hop & rap shows across China on LUMIO.',
    type: 'website',
  },
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html
      lang="zh-CN"
      suppressHydrationWarning
      className={`${interTight.variable} ${geistMono.variable} ${pixelifySans.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-[#E2E2E2] text-[#161616] selection:bg-[#E51919] selection:text-[#EFEFEF]">
        {/* Before first paint: returning visitors skip the intro placeholder (no black flash). */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{if(localStorage.getItem('lumio:entry-seen'))document.documentElement.setAttribute('data-lumio-seen','')}catch(e){}",
          }}
        />
        {children}
      </body>
    </html>
  );
}
