import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LegalContent } from '@/components/site/LegalPage';
import { PageFallback } from '@/components/site/PageFallback';
import type { PageSearchParams } from '@/lib/site';

export const metadata: Metadata = { title: '版权与下架 · LUMIO' };

export default function CopyrightPage({ searchParams }: { searchParams: PageSearchParams }) {
  return (
    <Suspense fallback={<PageFallback />}>
      <LegalContent docKey="copyright" searchParams={searchParams} />
    </Suspense>
  );
}
