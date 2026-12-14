// TypeScript 7 (#165) ships a native compiler and no classic compiler API:
// its `exports` are `lib/version.cjs` plus `unstable/*`. The project
// type-checks with 7: `tsc`, and `next build` through Next's TypeScript CLI
// mode (the default since Next 16.5).
//
// typescript-eslint, reached through eslint-config-next, still loads the
// classic API (its peer range is `<6.1.0`). A peer resolves to the root's
// TypeScript 7, so for these packages the peer becomes a dependency of their
// own on TypeScript 6. Delete this file once a typescript-eslint release
// supports TypeScript 7. eslint-config-next repeats typescript-eslint's
// range as an optional peer but loads no TypeScript itself, so it just drops it.
const CLASSIC_TYPESCRIPT = 'npm:typescript@6.0.3';

// pnpm also passes manifests without a name (e.g. when running a script).
const needsClassicApi = (name) =>
    typeof name === 'string' &&
    (name === 'typescript-eslint' ||
    name.startsWith('@typescript-eslint/') ||
        name === 'ts-api-utils');

function readPackage(pkg) {
    if (pkg.name === 'eslint-config-next' && pkg.peerDependencies?.typescript) {
        delete pkg.peerDependencies.typescript;
        if (pkg.peerDependenciesMeta) delete pkg.peerDependenciesMeta.typescript;
    }
    if (needsClassicApi(pkg.name) && pkg.peerDependencies?.typescript) {
        delete pkg.peerDependencies.typescript;
        if (pkg.peerDependenciesMeta) delete pkg.peerDependenciesMeta.typescript;
        pkg.dependencies = { ...pkg.dependencies, typescript: CLASSIC_TYPESCRIPT };
    }
    return pkg;
}

module.exports = { hooks: { readPackage } };
