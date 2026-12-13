import { ImageResponse } from 'next/og';
import {
    WOLF_DETAILS,
    WOLF_SILHOUETTE,
    WOLF_VIEWBOX,
} from '../components/brand/wolf-paths';

// Default social card for the site, in the Afterglow cobalt dark theme with
// the wolf mark (#69). Colours are the dark tokens in src/app/globals.css.
export const runtime = 'edge';

export const alt = 'Bryan DeBaun, Software Engineer';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpenGraphImage(): ImageResponse {
    return new ImageResponse(
        <div
            style={{
                width: '100%',
                height: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '80px 88px',
                backgroundColor: '#04081a',
                backgroundImage:
                    'radial-gradient(circle at 85% 20%, rgba(47, 85, 255, 0.45) 0%, rgba(4, 8, 26, 0) 60%)',
                color: '#e9eeff',
                fontFamily: 'sans-serif',
            }}
        >
            <div style={{ display: 'flex', flexDirection: 'column' }}>
                <div
                    style={{
                        fontSize: 92,
                        fontWeight: 700,
                        letterSpacing: '-0.03em',
                        lineHeight: 1.05,
                    }}
                >
                    Bryan DeBaun
                </div>
                <div
                    style={{
                        marginTop: 24,
                        fontSize: 30,
                        color: '#9aa6cc',
                    }}
                >
                    Software Engineer: projects, writing & technical demos
                </div>
                <div
                    style={{
                        marginTop: 56,
                        fontSize: 30,
                        fontWeight: 600,
                        color: '#7f9dff',
                    }}
                >
                    bryandebaun.dev
                </div>
            </div>
            <svg
                viewBox={WOLF_VIEWBOX}
                width={236}
                height={253}
                aria-hidden="true"
            >
                <path
                    fill="#e9eeff"
                    fillRule="evenodd"
                    d={`${WOLF_SILHOUETTE} ${WOLF_DETAILS}`}
                />
                <path fill="#7f9dff" d={WOLF_DETAILS} />
            </svg>
        </div>,
        { ...size },
    );
}
