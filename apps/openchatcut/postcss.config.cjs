// [smartvideo] The editor ships its own plain CSS. Without this file Vite walks up to the host repo's root
// postcss.config.cjs (Tailwind + autoprefixer), which the editor neither needs nor installs.
module.exports = { plugins: [] };
