import { forwardRef } from 'react';

// The one panel used across Mochi's World sections: a title with a Lucide
// icon, an optional one-line subtitle and header action, then the body.
const Panel = forwardRef(function Panel({ title, icon: Icon, subtitle, action, children, className = '', bodyClassName = '', as: Tag = 'section', ...rest }, ref) {
    return (
        <Tag ref={ref} className={`mochi-panel ${className}`} {...rest}>
            {(title || action) && (
                <div className="mochi-panel__header">
                    <div className="min-w-0">
                        {title && <h2 className="mochi-panel__title">{Icon && <Icon aria-hidden="true" />}{title}</h2>}
                        {subtitle && <p className="mochi-panel__subtitle">{subtitle}</p>}
                    </div>
                    {action}
                </div>
            )}
            <div className={`mochi-panel__body ${bodyClassName}`}>{children}</div>
        </Tag>
    );
});

export default Panel;
