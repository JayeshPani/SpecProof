import {
  EnvironmentNameSchema,
  RuntimeModeSchema,
  type EnvironmentName,
  type RuntimeMode,
} from '@specproof/contracts';

type RuntimeEnvironment = Readonly<Record<string, string | undefined>>;

export interface WebRuntimeConfig {
  runtimeMode: RuntimeMode;
  environment: EnvironmentName;
}

const LIVE_ONLY_SECRET_NAMES = [
  'DATABASE_URL',
  'OPENAI_API_KEY',
  'GITHUB_CLIENT_ID',
  'GITHUB_CLIENT_SECRET',
  'GITHUB_APP_ID',
  'GITHUB_APP_PRIVATE_KEY',
  'GITHUB_WEBHOOK_SECRET',
  'SPECPROOF_ARTIFACT_BUCKET',
  'SPECPROOF_STATE_MACHINE_ARN',
  'AWS_ACCESS_KEY_ID',
  'AWS_SECRET_ACCESS_KEY',
  'AWS_SESSION_TOKEN',
  'SPECPROOF_BACKEND_URL',
  'SPECPROOF_BFF_SECRET',
  'SPECPROOF_WEB_ORIGIN',
] as const;

function requiredValue(environment: RuntimeEnvironment, name: string, testDefault: string) {
  const value = environment[name];
  if (value !== undefined && value !== '') return value;
  return environment.NODE_ENV === 'test' ? testDefault : undefined;
}

export function resolveWebRuntimeConfig(environment: RuntimeEnvironment): WebRuntimeConfig {
  const runtimeModeValue = requiredValue(environment, 'SPECPROOF_RUNTIME_MODE', 'fixture');
  const environmentValue = requiredValue(environment, 'SPECPROOF_ENVIRONMENT', 'local');
  const missing = [
    runtimeModeValue === undefined ? 'SPECPROOF_RUNTIME_MODE' : undefined,
    environmentValue === undefined ? 'SPECPROOF_ENVIRONMENT' : undefined,
  ].filter((name): name is string => name !== undefined);

  if (missing.length > 0) {
    throw new Error(`Missing required web runtime variables: ${missing.join(', ')}.`);
  }

  const runtimeModeResult = RuntimeModeSchema.safeParse(runtimeModeValue);
  if (!runtimeModeResult.success) {
    throw new Error(`SPECPROOF_RUNTIME_MODE is invalid: ${runtimeModeValue}.`);
  }

  const environmentResult = EnvironmentNameSchema.safeParse(environmentValue);
  if (!environmentResult.success) {
    throw new Error(`SPECPROOF_ENVIRONMENT is invalid: ${environmentValue}.`);
  }

  const runtimeMode = runtimeModeResult.data;
  const deploymentEnvironment = environmentResult.data;

  if (runtimeMode === 'fixture' && deploymentEnvironment === 'production') {
    throw new Error('SPECPROOF_RUNTIME_MODE=fixture is forbidden in the production environment.');
  }

  if (environment.VERCEL === '1' && runtimeMode === 'fixture') {
    const configuredLiveSecrets = LIVE_ONLY_SECRET_NAMES.filter((name) =>
      Boolean(environment[name]?.length),
    );
    if (configuredLiveSecrets.length > 0) {
      throw new Error(
        `Vercel fixture deployments must not configure live-only secrets: ${configuredLiveSecrets.join(', ')}.`,
      );
    }
  }

  return { runtimeMode, environment: deploymentEnvironment };
}
