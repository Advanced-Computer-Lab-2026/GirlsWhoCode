import React from 'react';

// Use these primitives inside the REAL page/card/grid, rather than duplicating
// an entire page's layout. Their parent automatically controls their width.
export function SkeletonLine({ width = '100%', height = 14, className = '', style }) {
  return <span aria-hidden="true" className={`acl-skeleton-line ${className}`} style={{ display: 'block', width, maxWidth: '100%', height, borderRadius: 7, ...style }} />;
}

export function SkeletonText({ lines = 2, className = '' }) {
  return <div aria-hidden="true" className={`space-y-2 ${className}`}>
    {Array.from({ length: lines }, (_, i) => <SkeletonLine key={i} width={i === lines - 1 ? '52%' : '78%'} height={i === 0 ? 15 : 12} />)}
  </div>;
}

export function SkeletonRows({ count = 3, variant = 'plain', className = '' }) {
  return <div role="status" aria-label="Loading courses" aria-busy="true" className={`acl-page-skeleton ${className}`}>
    <span className="sr-only">Loading course information…</span>
    <div className={variant === 'card' ? 'grid gap-4' : 'divide-y divide-border/60'}>
      {Array.from({ length: count }, (_, i) => <div key={i} className={variant === 'card' ? 'rounded-xl border border-border bg-card p-5' : 'py-4'}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-2">
            <SkeletonLine width="min(260px, 75%)" height={16} />
            <SkeletonLine width="min(175px, 55%)" height={12} />
          </div>
          <SkeletonLine width={105} height={28} style={{ borderRadius: 14 }} />
        </div>
      </div>)}
    </div>
  </div>;
}

export function SkeletonEligibility() {
  return <div className="acl-page-skeleton space-y-3" role="status" aria-label="Loading Bachelor Project eligibility" aria-busy="true">
    <SkeletonLine width={245} height={24} />
    <SkeletonLine width={165} height={16} />
    <SkeletonLine width="min(420px, 90%)" height={13} />
  </div>;
}

export function SkeletonCourseCounters() {
  return <div className="grid grid-cols-3 gap-3" aria-hidden="true">
    {Array.from({ length: 3 }, (_, i) => <div key={i} className="space-y-2 rounded-lg border border-border p-3 text-center">
      <SkeletonLine width={42} height={28} style={{ marginInline: 'auto' }} />
      <SkeletonLine width={65} height={12} style={{ marginInline: 'auto' }} />
    </div>)}
  </div>;
}
