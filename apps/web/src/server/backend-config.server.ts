import 'server-only';

import { resolveBackendConfig } from './backend-config';

export const BACKEND_CONFIG = Object.freeze(resolveBackendConfig(process.env));
