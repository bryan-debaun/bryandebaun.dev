import type { Drawing } from './draw';

/** Pixels per drawing unit in a PNG, so it stays sharp when enlarged. */
const PNG_SCALE = 3;

const svgBlob = ({ svg }: Drawing): Blob =>
    new Blob([svg], { type: 'image/svg+xml' });

async function pngBlob(picture: Drawing): Promise<Blob> {
    const url = URL.createObjectURL(svgBlob(picture));
    try {
        const image = new Image();
        image.src = url;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(picture.width * PNG_SCALE);
        canvas.height = Math.round(picture.height * PNG_SCALE);
        const context = canvas.getContext('2d');
        if (!context) throw new Error('No canvas to draw on');
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        return await new Promise((resolve, reject) => {
            canvas.toBlob(
                (blob) =>
                    blob
                        ? resolve(blob)
                        : reject(new Error('The picture is empty')),
                'image/png',
            );
        });
    } finally {
        URL.revokeObjectURL(url);
    }
}

/** Saves a picture as a file from the browser. */
export async function downloadPicture(
    picture: Drawing,
    name: string,
    type: 'png' | 'svg',
): Promise<void> {
    const blob = type === 'png' ? await pngBlob(picture) : svgBlob(picture);
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${name}.${type}`;
    link.click();
    // The browser has to start the download before the address goes away.
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
