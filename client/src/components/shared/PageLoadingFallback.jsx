import { LoaderCircle } from 'lucide-react';

export default function PageLoadingFallback() {
    return (
        <div
            className="flex min-h-[240px] items-center justify-center"
            role="status"
            aria-live="polite"
        >
            <div className="flex items-center gap-3 text-muted-foreground">
                <LoaderCircle className="h-5 w-5 animate-spin" />

                <span className="text-sm font-medium">
                    Loading page...
                </span>
            </div>
        </div>
    );
}