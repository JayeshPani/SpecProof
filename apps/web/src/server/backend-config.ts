import type { EnvironmentName } from '@specproof/contracts';

type RuntimeEnvironment = Readonly<Record<string, string | undefined>>;

export interface BackendConfig {
  baseUrl: string;
  bffSecret: string;
  timeoutMs: number;
  maxResponseBytes: 65_536;
}

function resolveBackendUrl(value: string, environment: EnvironmentName) {
  try {
    const url = new URL(value);
    const isSecure = url.protocol === 'https:';
    const isLocalHttp =
      environment === 'local' &&
      url.protocol === 'http:' &&
      (url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.hostname === '[::1]');
    if (
      (!isSecure && !isLocalHttp) ||
      url.username !== '' ||
      url.password !== '' ||
      url.pathname !== '/' ||
      url.search !== '' ||
      url.hash !== ''
    ) {
      throw new Error('invalid');
    }
    return url.origin;
  } catch {
    throw new Error('SPECPROOF_BACKEND_URL must be a safe absolute backend origin.');
  }
}

export function resolveBackendConfig(environment: RuntimeEnvironment): BackendConfig {
  const deploymentEnvironment = environment.SPECPROOF_ENVIRONMENT;
  if (!['local', 'staging', 'production'].includes(deploymentEnvironment ?? '')) {
    throw new Error('SPECPROOF_ENVIRONMENT is required for backend configuration.');
  }
  const backendUrl = environment.SPECPROOF_BACKEND_URL?.trim() ?? '';
  const bffSecret = environment.SPECPROOF_BFF_SECRET?.trim() ?? '';
  const missing = [
    backendUrl ? undefined : 'SPECPROOF_BACKEND_URL',
    bffSecret ? undefined : 'SPECPROOF_BFF_SECRET',
  ].filter((name): name is string => name !== undefined);
  if (missing.length > 0) {
    throw new Error(`Missing required backend variables: ${missing.join(', ')}.`);
  }
  if (bffSecret.length < 32) {
    throw new Error('SPECPROOF_BFF_SECRET must contain at least 32 characters.');
  }

  const rawTimeout = environment.SPECPROOF_BACKEND_TIMEOUT_MS?.trim() || '3000';
  if (!/^[0-9]+$/.test(rawTimeout)) {
    throw new Error('SPECPROOF_BACKEND_TIMEOUT_MS must be a short timeout.');
  }
  const timeoutMs = Number(rawTimeout);
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > 5000) {
    throw new Error('SPECPROOF_BACKEND_TIMEOUT_MS must be between 100 and 5000 milliseconds.');
  }

  return {
    baseUrl: resolveBackendUrl(backendUrl, deploymentEnvironment as EnvironmentName),
    bffSecret,
    timeoutMs,
    maxResponseBytes: 65_536,
  };
}
