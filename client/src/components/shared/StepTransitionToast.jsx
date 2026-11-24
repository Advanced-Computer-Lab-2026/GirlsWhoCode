import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { CircleCheck, ArrowRight, LoaderCircle } from 'lucide-react';

export function StepTransitionToast({
    title,
    description,
    phase = 'countdown',
    nextStep,
    duration = 3000,
    onContinue,
    onCancel,
}) {
    const [remaining, setRemaining] = useState(duration);

    const finished = useRef(false);
    const callbacks = useRef({ onContinue, onCancel });

    useEffect(() => {
        callbacks.current = { onContinue, onCancel };
    }, [onContinue, onCancel]);

    function finish(shouldContinue) {
        if (finished.current) return;

        finished.current = true;

        if (shouldContinue) {
            callbacks.current.onContinue?.();
        } else {
            callbacks.current.onCancel?.();
        }
    }

    useEffect(() => {
        if (phase !== 'countdown') return;
        const startedAt = performance.now();

        let frame;

        function update(now) {
            if (finished.current) return;

            const elapsed = now - startedAt;
            const nextRemaining = Math.max(
                0,
                duration - elapsed
            );

            setRemaining(nextRemaining);

            if (nextRemaining === 0) {
                finish(true);
                return;
            }

            frame = requestAnimationFrame(update);
        }

        frame = requestAnimationFrame(update);

        return () => cancelAnimationFrame(frame);
    }, [duration, phase]);

    const seconds = Math.ceil(remaining / 1000);
    const loading = phase === 'loading';

    return (
        <div className="step-transition-toast" data-phase={phase}>
            <div className="step-transition-header">
                <div className="step-transition-icon">
                    {loading ? <LoaderCircle aria-hidden="true" /> : <CircleCheck aria-hidden="true" />}
                </div>

                <div className="step-transition-copy">
                    <strong role="status">{title}</strong>

                    {description && <p>{description}</p>}
                    {phase === 'countdown' && (
                        <p>
                            Continuing to {nextStep} in{' '}
                            {seconds} {seconds === 1 ? 'second' : 'seconds'}…
                        </p>
                    )}
                </div>
            </div>

            {phase !== 'complete' && (
                <div className="step-transition-actions">
                    <button
                        type="button"
                        className="step-transition-stay"
                        onClick={() => finish(false)}
                    >
                        Stay here
                    </button>

                    {!loading && (
                        <button
                            type="button"
                            className="step-transition-continue"
                            onClick={() => finish(true)}
                        >
                            Continue now
                            <ArrowRight aria-hidden="true" />
                        </button>
                    )}
                </div>
            )}

            {phase === 'countdown' && (
                <div className="step-transition-progress" aria-hidden="true">
                    <div
                        className="step-transition-progress-fill"
                        style={{ width: `${(remaining / duration) * 100}%` }}
                    />
                </div>
            )}
        </div>
    );
}

// The imperative helper shares the component and has no refreshable state.
// eslint-disable-next-line react-refresh/only-export-components
export function showStepTransitionToast({
    id: toastId,
    title,
    description,
    phase = 'countdown',
    nextStep,
    duration = 3000,
    onContinue,
    onCancel,
}) {
    let settled = false;

    function settle(shouldContinue, id) {
        if (settled) return;

        settled = true;
        toast.dismiss(id);

        if (shouldContinue) {
            onContinue?.();
        } else {
            onCancel?.();
        }
    }

    return toast.custom(
        (id) => (
            <StepTransitionToast
                key={phase}
                phase={phase}
                title={title}
                description={description}
                nextStep={nextStep}
                duration={duration}
                onContinue={() => settle(true, id)}
                onCancel={() => settle(false, id)}
            />
        ),
        {
            id: toastId,
            duration: phase === 'complete' ? duration : Infinity,
            dismissible: phase === 'complete',
            closeButton: false,
            onDismiss: (item) => settle(false, item.id),
        }
    );
}