import {
    WOLF_DETAILS,
    WOLF_EAR,
    WOLF_EYE,
    WOLF_OMEGA,
    WOLF_SILHOUETTE,
    WOLF_VIEWBOX,
} from './wolf-paths';

/**
 * The wolf mark, inline (#69). The ear, eye and Ω are cut out of the
 * silhouette and filled with the brand cobalt; the silhouette takes the text
 * colour. Both follow the theme through CSS, so one mark serves light and dark.
 *
 * `busy` brings it to life while a page loads (#200): the eye blinks and the
 * ear twitches (globals.css, `.wolf-busy`), and both sit still for anyone who
 * prefers reduced motion. While busy, only the Ω is cut out of the
 * silhouette, so a closing eye shows the head rather than the cut-out's edge.
 *
 * Decorative by default (next to a visible name). Pass `title` when the mark
 * stands alone and needs an accessible name.
 */
export default function WolfMark({
    className = '',
    title,
    busy = false,
}: {
    className?: string;
    title?: string;
    busy?: boolean;
}) {
    const detail = 'fill-primary dark:fill-accent';
    return (
        <svg
            viewBox={WOLF_VIEWBOX}
            className={`text-foreground ${busy ? 'wolf-busy' : ''} ${className}`}
            fill="currentColor"
            role={title ? 'img' : undefined}
            aria-hidden={title ? undefined : true}
            focusable="false"
        >
            {title ? <title>{title}</title> : null}
            <path
                fillRule="evenodd"
                d={`${WOLF_SILHOUETTE} ${busy ? WOLF_OMEGA : WOLF_DETAILS}`}
            />
            {busy ? (
                <>
                    <path d={WOLF_EAR} className={`wolf-ear ${detail}`} />
                    <path d={WOLF_EYE} className={`wolf-eye ${detail}`} />
                    <path d={WOLF_OMEGA} className={detail} />
                </>
            ) : (
                <path d={WOLF_DETAILS} className={detail} />
            )}
        </svg>
    );
}
