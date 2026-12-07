import { isValidElement } from 'react';
import {
    Dialog,
    DialogContent,
    DialogTitle,
    DialogDescription,
} from '@/components/ui/dialog.jsx';

import { Button } from '@/components/ui/button.jsx';
import { X } from 'lucide-react';

export function ActionDialog({
    open,
    onClose,
    title,
    description,
    icon: Icon,
    children,
    footer,
    busy = false,
    className = '',
    portalContainer,
}) {
    return (
        <Dialog
            open={open}
            onOpenChange={(nextOpen) => {
                if (!nextOpen && !busy) {
                    onClose?.();
                }
            }}
        >
            <DialogContent
                portalContainer={portalContainer}
                showCloseButton={false}
                className={`action-dialog ${className}`.trim()}
            >
                <header className="action-dialog-header">
                    {Icon && (
                        <div className="action-dialog-icon">
                            {isValidElement(Icon) ? Icon : <Icon />}
                        </div>
                    )}

                    <div className="action-dialog-heading">
                        <DialogTitle className="action-dialog-title">
                            {title}
                        </DialogTitle>

                        {description && (
                            <DialogDescription
                                className="action-dialog-description"
                            >
                                {description}
                            </DialogDescription>
                        )}
                    </div>

                    <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        className="action-dialog-close"
                        aria-label="Close dialog"
                        disabled={busy}
                        onClick={onClose}
                    >
                        <X className="size-4" />
                    </Button>
                </header>

                <div className="action-dialog-body">
                    {children}
                </div>

                {footer && (
                    <footer className="action-dialog-footer">
                        {footer}
                    </footer>
                )}
            </DialogContent>
        </Dialog>
    );
}

export default ActionDialog;