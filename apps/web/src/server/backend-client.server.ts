import 'server-only';

import { proxyBackendSystemStatus } from './backend-client';
import { BACKEND_CONFIG } from './backend-config.server';

export function proxyBackendSystemStatusFromServer(request: Request) {
  return proxyBackendSystemStatus(request, { config: BACKEND_CONFIG });
}
