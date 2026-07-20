import 'server-only';

import { resolveWebRuntimeConfig } from './runtime-config';

export const WEB_RUNTIME_CONFIG = Object.freeze(resolveWebRuntimeConfig(process.env));
