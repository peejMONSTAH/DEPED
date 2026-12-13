// Used only by the explicit local launcher, never by normal npm/production starts.
const { readSettings, backend } = require('./local-runtime.cjs');
Object.assign(process.env, readSettings());
// Prevent a later dotenv.config() from filling missing keys from the production .env.
const dotenv = require(require('node:path').join(backend, 'node_modules/dotenv'));
dotenv.config = () => ({ parsed: {} });
