// Metro for a pnpm monorepo with the hoisted linker (CLAUDE.md).
//
// - Watch the workspace root so edits in packages/sim and packages/content
//   reload the app.
// - Resolve from the root node_modules, where pnpm hoists everything.
// - Workspace packages point `main`/`exports` at TypeScript source; Metro
//   compiles .ts/.tsx from any watched folder, and .json (the content package)
//   is a built-in asset type.
const { getDefaultConfig } = require("expo/metro-config");
const path = require("node:path");

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, "../..");

const config = getDefaultConfig(projectRoot);

config.watchFolders = [workspaceRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, "node_modules"),
  path.resolve(workspaceRoot, "node_modules"),
];

module.exports = config;
