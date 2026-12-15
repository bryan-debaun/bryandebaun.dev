import type { Preview } from '@storybook/nextjs-vite';
import { withThemeByClassName } from '@storybook/addon-themes';
import '@fontsource-variable/geist';
import '@fontsource-variable/geist-mono';
import '../src/app/globals.css';
import './preview.css';

const preview: Preview = {
    parameters: {
        // The App Router's next/navigation, mocked by the framework.
        nextjs: { appDirectory: true },
        controls: { expanded: true },
        a11y: { test: 'error' },
    },
    decorators: [
        // The site's theme is the `dark` / `light` class on <html> (#69); the
        // toolbar sets it the same way, and the visual tests pick it with
        // `globals=theme:dark`.
        withThemeByClassName({
            themes: { light: 'light', dark: 'dark' },
            defaultTheme: 'light',
            parentSelector: 'html',
        }),
    ],
};

export default preview;
