import type React from 'react';

export default function Skeleton({
    className = '',
    children,
}: {
    className?: string;
    children?: React.ReactNode;
}) {
    return (
        <div className={`skeleton rounded ${className}`} aria-hidden>
            {children}
        </div>
    );
}
