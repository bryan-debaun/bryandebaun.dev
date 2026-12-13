import type React from 'react';

export default function Skeleton({
    className = '',
    children,
}: {
    className?: string;
    children?: React.ReactNode;
}) {
    return (
        <div
            className={`animate-pulse bg-border rounded ${className}`}
            aria-hidden
        >
            {children}
        </div>
    );
}
