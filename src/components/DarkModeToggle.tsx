'use client';

import { useId, useRef } from 'react';
import { useTheme } from '@/lib/use-theme';
import styles from './DarkModeToggle.module.css';

/**
 * The Ω, from Inter (the site's body font until #69 moved it to Geist) at weight 500, fitted to a 32-unit
 * box with its baseline at y = 26.5. Inter is under the SIL Open Font License
 * 1.1, which allows its outlines to be used this way.
 */
const OMEGA =
    'M6.64 26.5V23.85H11.48V23.27Q9.91 22.57 8.82 21.39Q7.72 20.22 7.15 18.63Q6.58 17.04 6.58 15.15Q6.58 13.03 7.27 11.26Q7.96 9.49 9.22 8.2Q10.48 6.92 12.2 6.21Q13.92 5.5 16 5.5Q18.07 5.5 19.79 6.21Q21.51 6.92 22.77 8.2Q24.03 9.49 24.72 11.26Q25.42 13.03 25.42 15.14Q25.42 17.05 24.85 18.63Q24.28 20.22 23.19 21.39Q22.09 22.57 20.52 23.27V23.85H25.36V26.5H17.72V21.93Q19.91 21.35 21.12 19.59Q22.32 17.83 22.32 15.18Q22.32 13.04 21.53 11.5Q20.75 9.97 19.33 9.14Q17.91 8.32 16.01 8.32Q14.09 8.32 12.67 9.14Q11.25 9.97 10.46 11.51Q9.68 13.04 9.68 15.18Q9.68 17.82 10.88 19.58Q12.08 21.34 14.28 21.93V26.5Z';

/**
 * The theme toggle (#69): the Ω is a horizon. Switching to dark sets the sun
 * behind its legs and raises a crescent in its bowl, and the new theme spreads
 * from the toggle (`setTheme`'s reveal). The look follows `html.dark` in CSS;
 * React state only drives `aria-checked` and the tooltip.
 */
export default function DarkModeToggle() {
    const { isDark, toggle } = useTheme();
    const ref = useRef<HTMLButtonElement>(null);
    const id = useId();
    const sky = `${id}-sky`;
    const crescent = `${id}-crescent`;

    return (
        <button
            ref={ref}
            type="button"
            role="switch"
            aria-checked={isDark === true}
            aria-label="Dark mode"
            title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className={styles.toggle}
            onClick={() => toggle(ref.current)}
        >
            <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true">
                <defs>
                    {/* The horizon: the top of the Ω's feet. */}
                    <clipPath id={sky}>
                        <rect width="32" height="23.8" />
                    </clipPath>
                    <mask id={crescent}>
                        <rect width="32" height="32" fill="white" />
                        <circle cx="18.1" cy="12.9" r="3.2" fill="black" />
                    </mask>
                </defs>
                <g clipPath={`url(#${sky})`}>
                    <g className={styles.sun}>
                        <circle
                            cx="16"
                            cy="14.5"
                            r="5.2"
                            fill="var(--sun)"
                            opacity="0.22"
                        />
                        <circle cx="16" cy="14.5" r="3.6" fill="var(--sun)" />
                    </g>
                    <g className={styles.moon}>
                        <circle
                            cx="16"
                            cy="14.5"
                            r="3.9"
                            fill="var(--moon)"
                            mask={`url(#${crescent})`}
                        />
                    </g>
                </g>
                <path d={OMEGA} fill="currentColor" />
                <path
                    className={styles.star}
                    d="M28 3.5l.7 1.6 1.6.7-1.6.7-.7 1.6-.7-1.6-1.6-.7 1.6-.7z"
                    fill="var(--moon)"
                />
                <path
                    className={styles.star}
                    d="M3.5 7l.5 1.1 1.1.5-1.1.5-.5 1.1-.5-1.1-1.1-.5 1.1-.5z"
                    fill="var(--moon)"
                />
            </svg>
        </button>
    );
}
