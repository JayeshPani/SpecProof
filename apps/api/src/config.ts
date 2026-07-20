import {
  EnvironmentNameSchema,
  RuntimeModeSchema,
  type EnvironmentName,
  type RuntimeMode,
} from '@specproof/contracts';

type RuntimeEnvironment = Readonly<Record<string, string | undefined>>;

export interface ApiRuntimeConfig {
  runtimeMode: RuntimeMode;
  environment: EnvironmentName;
  databaseUrl: string;
  bffSecret: string;
  webOrigin: string;
  release: string;
  host: '0.0.0.0';
  port: number;
}

function trimmed(environment: RuntimeEnvironment, name: string) {
  const value = environment[name];
  return value === undefined ? undefined : value.trim();
}

function validateWebOrigin(value: string, environment: EnvironmentName) {
  try {
    const url = new URL(value);
    const secure = url.protocol === 'https:';
    const localHttp =
      environment === 'local' &&
      url.protocol === 'http:' &&
      (url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.hostname === '[::1]');
    if (
      (!secure && !localHttp) ||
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
    throw new Error('SPECPROOF_WEB_ORIGIN must be an absolute HTTPS origin.');
  }
}

function validatePort(rawPort: string | undefined) {
  if (rawPort === undefined || !/^[0-9]+$/.test(rawPort)) {
    throw new Error('PORT must be a valid non-reserved TCP port.');
  }
  const port = Number(rawPort);
  if (!Number.isSafeInteger(port) || port < 1024 || port > 65_535) {
    throw new Error('PORT must be a valid non-reserved TCP port.');
  }
  return port;
}

export function resolveApiRuntimeConfig(environment: RuntimeEnvironment): ApiRuntimeConfig {
  const runtimeModeValue = trimmed(environment, 'SPECPROOF_RUNTIME_MODE');
  const environmentValue = trimmed(environment, 'SPECPROOF_ENVIRONMENT');
  const missingBase = [
    runtimeModeValue ? undefined : 'SPECPROOF_RUNTIME_MODE',
    environmentValue ? undefined : 'SPECPROOF_ENVIRONMENT',
  ].filter((name): name is string => name !== undefined);
  if (missingBase.length > 0) {
    throw new Error(`Missing required API runtime variables: ${missingBase.join(', ')}.`);
  }

  const runtimeModeResult = RuntimeModeSchema.safeParse(runtimeModeValue);
  if (!runtimeModeResult.success) {
    throw new Error('SPECPROOF_RUNTIME_MODE is invalid.');
  }
  if (runtimeModeResult.data === 'fixture' && environment.NODE_ENV !== 'test') {
    throw new Error('SPECPROOF_RUNTIME_MODE=fixture is allowed only in tests.');
  }

  const environmentResult = EnvironmentNameSchema.safeParse(environmentValue);
  if (!environmentResult.success) {
    throw new Error('SPECPROOF_ENVIRONMENT is invalid.');
  }
  const deploymentEnvironment = environmentResult.data;

  const databaseUrl = trimmed(environment, 'DATABASE_URL') ?? '';
  const bffSecret = trimmed(environment, 'SPECPROOF_BFF_SECRET') ?? '';
  const webOriginValue = trimmed(environment, 'SPECPROOF_WEB_ORIGIN') ?? '';
  if (deploymentEnvironment !== 'local') {
    const missing = [
      databaseUrl ? undefined : 'DATABASE_URL',
      bffSecret ? undefined : 'SPECPROOF_BFF_SECRET',
      webOriginValue ? undefined : 'SPECPROOF_WEB_ORIGIN',
    ].filter((name): name is string => name !== undefined);
    if (missing.length > 0) {
      throw new Error(`Missing required API runtime variables: ${missing.join(', ')}.`);
    }
  }

  if (bffSecret !== '' && bffSecret.length < 32) {
    throw new Error('SPECPROOF_BFF_SECRET must contain at least 32 characters.');
  }
  const webOrigin = webOriginValue ? validateWebOrigin(webOriginValue, deploymentEnvironment) : '';
  const port = validatePort(environment.PORT);
  const renderCommit = trimmed(environment, 'RENDER_GIT_COMMIT') ?? '';
  let release: string;
  if (/^[0-9a-f]{7,64}$/i.test(renderCommit)) {
    release = renderCommit;
  } else if (deploymentEnvironment === 'local') {
    release = environment.NODE_ENV === 'test' ? 'test' : 'local';
  } else {
    throw new Error('RENDER_GIT_COMMIT must contain the deployed commit identifier.');
  }

  return {
    runtimeMode: runtimeModeResult.data,
    environment: deploymentEnvironment,
    databaseUrl,
    bffSecret,
    webOrigin,
    release,
    host: '0.0.0.0',
    port,
  };
}
