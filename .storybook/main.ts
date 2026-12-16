import type { StorybookConfig } from '@storybook/nextjs-vite';

// Component explorer and the component-level visual tests (#62). Stories sit
// next to their components as `*.stories.tsx`; `tests/components` screenshots
// every one of them from the static build.
const config: StorybookConfig = {
    stories: ['../src/**/*.stories.@(ts|tsx)'],
    addons: ['@storybook/addon-a11y', '@storybook/addon-themes'],
    framework: { name: '@storybook/nextjs-vite', options: {} },
    staticDirs: ['../public'],
    core: { disableTelemetry: true },
};

export default config;
