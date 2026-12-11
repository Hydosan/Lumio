import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LegalContent } from '@/components/site/LegalPage';
import { PageFallback } from '@/components/site/PageFallback';
import type { PageSearchParams } from '@/lib/site';

export const metadata: Metadata = { title: '服务条款 · LUMIO' };

export default function TermsPage({ searchParams }: { searchParams: PageSearchParams }) {
  return (
    <Suspense fallback={<PageFallback />}>
      <LegalContent docKey="terms" searchParams={searchParams} />
    </Suspense>
  );
}
