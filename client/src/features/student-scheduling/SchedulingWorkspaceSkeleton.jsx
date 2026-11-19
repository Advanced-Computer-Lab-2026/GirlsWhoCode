import React from 'react';

const STEPS = ['Overview', 'Mandatory', 'Bachelor Project', 'Courses', 'Slots', 'Review'];

function Line({ width = '100%', height = 16, radius = 7 }) {
    return <span aria-hidden="true" className="acl-skeleton-line" style={{ display: 'block', width, maxWidth: '100%', height, borderRadius: radius, flexShrink: 0 }} />;
}

function Panel({ children, className = '' }) {
    return <div className={`rounded-xl border border-border bg-card p-5 ${className}`}>{children}</div>;
}

function Heading({ width = 200 }) {
    return <div className="space-y-3"><Line width={width} height={22} /><Line width="min(380px, 90%)" height={14} /></div>;
}

function Rows({ count = 4 }) {
    return <div className="space-y-3">{Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex items-center gap-4 rounded-lg border border-border p-4">
            <Line width={38} height={38} radius={9} />
            <div className="min-w-0 flex-1 space-y-3"><Line width="60%" height={15} /><Line width="35%" height={12} /></div>
            <Line width={90} height={27} radius={15} />
        </div>
    ))}</div>;
}

function Overview() {
    return <section className="scheduling-overview space-y-5">
        <div className="scheduling-overview__heading"><Heading width={265} /><Line width={110} height={29} radius={15} /></div>
        <div className="scheduling-overview__grid">
            <Panel className="space-y-5"><Heading width={220} />{Array.from({ length: 5 }, (_, i) => (
                <div key={i} className="flex justify-between gap-4"><Line width="35%" height={14} /><Line width="43%" height={14} /></div>
            ))}</Panel>
            <Panel className="space-y-5"><Heading width={185} /><div className="flex gap-2">{[1,2,3].map(i => <Line key={i} width={80} height={25} radius={13} />)}</div><div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[1,2,3,4].map(i => <Line key={i} height={74} />)}</div><Rows count={2} /></Panel>
        </div>
        <Panel className="space-y-4"><Heading width={175} /><Line width={180} height={38} /></Panel>
    </section>;
}

function Mandatory() {
    return <section className="mx-auto w-full max-w-6xl space-y-4"><Panel className="space-y-5"><Heading width={245} /><Rows count={5} /></Panel></section>;
}

function Bachelor() {
    return <section className="mx-auto w-full max-w-5xl space-y-5"><Panel className="space-y-5"><div className="flex justify-between gap-4"><Heading width={230} /><Line width={100} height={27} radius={15} /></div><Line height={100} /></Panel><Panel className="space-y-5"><Heading width={205} /><div className="grid grid-cols-3 gap-3">{[1,2,3].map(i => <Line key={i} height={80} />)}</div><Rows count={3} /><Line width={180} height={39} /></Panel></section>;
}

function Courses() {
    return <section className="scheduling-courses space-y-5"><header className="scheduling-courses__header"><Heading width={165} /><Line width={105} height={27} radius={14} /></header><div className="scheduling-courses__grid"><section className="scheduling-courses__panel"><Panel className="space-y-4"><Heading width={190} /><Line height={40} /><Rows count={4} /></Panel></section><section className="scheduling-courses__panel"><Panel className="space-y-4"><Heading width={180} /><Rows count={4} /></Panel></section></div><Panel className="space-y-3"><Heading width={160} /><Line height={35} /></Panel></section>;
}

function Slots() {
    return <section className="scheduling-slots space-y-5">
        <header className="scheduling-slots__header"><Heading width={195} /><Line width={110} height={27} radius={14} /></header>
        <div className="scheduling-slots__grid">
            <section className="scheduling-slots__panel">
                <Panel className="space-y-5">
                    <div className="flex items-center justify-between gap-4"><Heading width={300} /><Line width={95} height={35} /></div>
                    <Line width="85%" height={14} />
                    <Line width="55%" height={40} />
                    <Rows count={2} />
                </Panel>
            </section>
            <section className="scheduling-slots__panel space-y-3">
                <Panel className="space-y-5"><Heading width={220} /><Line width="90%" height={14} /><Line width="65%" height={14} /><Line width="80%" height={39} /></Panel>
                <Panel className="space-y-5"><Heading width={215} /><Line width="85%" height={14} /><Line width="65%" height={39} /></Panel>
            </section>
        </div>
        <section className="scheduling-slots__calendar"><Panel className="space-y-4"><Heading width={185} /><div className="grid grid-cols-6 gap-2">{Array.from({ length: 36 }, (_, i) => <Line key={i} height={i < 6 ? 20 : 40} radius={5} />)}</div></Panel></section>
    </section>;
}

function Review() {
    return <section className="space-y-4"><Panel className="space-y-4"><Heading width={220} /><Line width={160} height={39} /></Panel><Panel className="space-y-4"><Heading width={185} /><Rows count={4} /></Panel><Panel className="space-y-4"><Heading width={200} /><div className="grid grid-cols-6 gap-2">{Array.from({ length: 30 }, (_, i) => <Line key={i} height={i < 6 ? 20 : 38} />)}</div></Panel></section>;
}

export function SchedulingStepSkeleton({ step = 'preferences' }) {
    const components = { preferences: Overview, mandatory: Mandatory, bachelor: Bachelor, eligible: Courses, slots: Slots, schedule: Review };
    const Component = components[step] ?? Overview;
    return <div className="acl-page-skeleton w-full" role="status" aria-label={`Loading ${step} step`} aria-busy="true"><span className="sr-only">Loading scheduling information…</span><Component /></div>;
}

export function SchedulingInlineSkeleton({ count = 3 }) {
    return <div className="acl-page-skeleton space-y-3" role="status" aria-label="Loading information"><Rows count={count} /></div>;
}

function Navigation() {
    return <div className="rounded-xl border border-border bg-card px-6 py-7"><div className="flex items-start gap-3">{STEPS.map((step, index) => <React.Fragment key={step}><div className="flex min-w-0 flex-1 flex-col items-center gap-3"><Line width={54} height={54} radius={16} /><Line width={step === 'Bachelor Project' ? 108 : 78} height={14} /></div>{index < STEPS.length - 1 && <div className="mt-7 hidden h-[3px] flex-1 bg-border sm:block" />}</React.Fragment>)}</div><div className="mt-8 space-y-4 border-t border-border pt-6 text-center"><div className="flex justify-center"><Line width={90} height={14} /></div><div className="flex justify-center"><Line width={180} height={23} /></div><div className="flex justify-center"><Line width={150} height={14} /></div></div></div>;
}

export default function SchedulingWorkspaceSkeleton({ activeTab = 'preferences' }) {
    return <div className="acl-page-skeleton w-full space-y-6" role="status" aria-label="Loading scheduling workspace" aria-busy="true"><span className="sr-only">Loading scheduling workspace…</span><div className="flex flex-wrap items-start justify-between gap-4"><div className="space-y-3"><Line width={310} height={32} /><Line width={420} height={17} /></div><div className="flex gap-3"><Line width={150} height={39} /><Line width={125} height={39} /></div></div><Navigation /><SchedulingStepSkeleton step={activeTab} /><div className="flex justify-between gap-4"><Line width={110} height={39} /><Line width={110} height={39} /></div></div>;
}
