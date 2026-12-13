import { WOLF_DETAILS, WOLF_SILHOUETTE, WOLF_VIEWBOX } from './wolf-paths';

/**
 * The wolf mark, inline (#69). The ear, eye and Ω are cut out of the
 * silhouette and filled with the brand cobalt; the silhouette takes the text
 * colour. Both follow the theme through CSS, so one mark serves light and dark.
 *
 * Decorative by default (next to a visible name). Pass `title` when the mark
 * stands alone and needs an accessible name.
 */
export default function WolfMark({
    className = '',
    title,
}: {
    className?: string;
    title?: string;
}) {
    return (
        <svg
            viewBox={WOLF_VIEWBOX}
            className={`text-foreground ${className}`}
            fill="currentColor"
            role={title ? 'img' : undefined}
            aria-hidden={title ? undefined : true}
            focusable="false"
        >
            {title ? <title>{title}</title> : null}
            <path fillRule="evenodd" d={`${WOLF_SILHOUETTE} ${WOLF_DETAILS}`} />
            <path d={WOLF_DETAILS} className="fill-primary dark:fill-accent" />
        </svg>
    );
}
