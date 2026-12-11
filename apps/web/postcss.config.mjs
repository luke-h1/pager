import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const babelConfig = require('./babel.config.json');

const config = {
  plugins: {
    '@stylexjs/postcss-plugin': {
      babelConfig: {
        babelrc: false,
        parserOpts: { plugins: ['typescript', 'jsx'] },
        plugins: babelConfig.plugins,
      },
      include: ['src/**/*.{js,jsx,ts,tsx}'],
      useCSSLayers: true,
    },
    autoprefixer: {},
  },
};

export default config;
