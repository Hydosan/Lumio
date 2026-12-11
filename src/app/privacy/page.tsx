import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LegalContent } from '@/components/site/LegalPage';
import { PageFallback } from '@/components/site/PageFallback';
import type { PageSearchParams } from '@/lib/site';

export const metadata: Metadata = { title: '隐私政策 · LUMIO' };

export default function PrivacyPage({ searchParams }: { searchParams: PageSearchParams }) {
  return (
    <Suspense fallback={<PageFallback />}>
      <LegalContent docKey="privacy" searchParams={searchParams} />
    </Suspense>
  );
}
