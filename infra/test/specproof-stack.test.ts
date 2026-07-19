import { App } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { describe, expect, it } from 'vitest';
import { SpecProofStack } from '../lib/specproof-stack';

function synthesize(): Template {
  const app = new App();
  const stack = new SpecProofStack(app, 'SpecProofTest', {
    env: { account: '111111111111', region: 'us-east-1' },
  });
  return Template.fromStack(stack);
}

interface SynthesizedResource {
  readonly Type: string;
  readonly Properties?: Record<string, unknown>;
}

function resources(template: Template): Record<string, SynthesizedResource> {
  return template.toJSON().Resources as Record<string, SynthesizedResource>;
}

function findResource(
  template: Template,
  type: string,
  predicate: (logicalId: string, resource: SynthesizedResource) => boolean,
): [string, SynthesizedResource] {
  const match = Object.entries(resources(template)).find(
    ([logicalId, resource]) => resource.Type === type && predicate(logicalId, resource),
  );
  if (match === undefined) {
    throw new Error(`Missing ${type} resource matching predicate`);
  }
  return match;
}

function taskDefinition(template: Template, family: string): SynthesizedResource {
  return findResource(
    template,
    'AWS::ECS::TaskDefinition',
    (_logicalId, resource) => resource.Properties?.Family === family,
  )[1];
}

function stateMachineDefinition(template: Template): Record<string, any> {
  const stateMachine = findResource(template, 'AWS::StepFunctions::StateMachine', () => true)[1];
  const raw = stateMachine.Properties?.DefinitionString as
    string | { 'Fn::Join': [string, Array<string | Record<string, unknown>>] };
  const rendered =
    typeof raw === 'string'
      ? raw
      : raw['Fn::Join'][1]
          .map((fragment) => (typeof fragment === 'string' ? fragment : 'TOKEN'))
          .join(raw['Fn::Join'][0]);
  return JSON.parse(rendered) as Record<string, any>;
}

describe('SpecProof production infrastructure', () => {
  it('creates encrypted, retained artifact stores with the required lifecycle boundaries', () => {
    const template = synthesize();

    template.hasResourceProperties(
      'AWS::S3::Bucket',
      Match.objectLike({
        BucketEncryption: Match.objectLike({
          ServerSideEncryptionConfiguration: Match.arrayWith([
            Match.objectLike({
              ServerSideEncryptionByDefault: Match.objectLike({
                SSEAlgorithm: 'aws:kms',
              }),
            }),
          ]),
        }),
        LifecycleConfiguration: Match.objectLike({
          Rules: Match.arrayWith([
            Match.objectLike({ ExpirationInDays: 7, Prefix: 'source/', Status: 'Enabled' }),
            Match.objectLike({ ExpirationInDays: 7, Prefix: 'logs/', Status: 'Enabled' }),
            Match.objectLike({
              ExpirationInDays: 90,
              Prefix: 'generated-tests/',
              Status: 'Enabled',
            }),
            Match.objectLike({ ExpirationInDays: 90, Prefix: 'patches/', Status: 'Enabled' }),
          ]),
        }),
        PublicAccessBlockConfiguration: {
          BlockPublicAcls: true,
          BlockPublicPolicy: true,
          IgnorePublicAcls: true,
          RestrictPublicBuckets: true,
        },
        VersioningConfiguration: { Status: 'Enabled' },
      }),
    );

    template.hasResourceProperties(
      'AWS::S3::Bucket',
      Match.objectLike({
        ObjectLockConfiguration: Match.objectLike({
          ObjectLockEnabled: 'Enabled',
          Rule: Match.objectLike({
            DefaultRetention: Match.objectLike({ Days: 90, Mode: 'GOVERNANCE' }),
          }),
        }),
      }),
    );
  });

  it('keeps the repository sandbox credentialless and bounded', () => {
    const template = synthesize();

    template.hasResourceProperties(
      'AWS::ECS::TaskDefinition',
      Match.objectLike({
        ContainerDefinitions: Match.arrayWith([
          Match.objectLike({
            LinuxParameters: Match.objectLike({
              Capabilities: { Drop: ['ALL'] },
              InitProcessEnabled: true,
            }),
            Name: 'specproof-sandbox',
            ReadonlyRootFilesystem: true,
            User: '10001:10001',
          }),
        ]),
        Cpu: '2048',
        Memory: '4096',
        NetworkMode: 'awsvpc',
        RequiresCompatibilities: ['FARGATE'],
        TaskRoleArn: Match.absent(),
      }),
    );
  });

  it('uses a Standard Step Functions workflow and never assigns a public worker IP', () => {
    const template = synthesize();

    template.hasResourceProperties(
      'AWS::StepFunctions::StateMachine',
      Match.objectLike({ StateMachineType: 'STANDARD' }),
    );

    const synthesized = JSON.stringify(template.toJSON());
    expect(synthesized).toContain('ImportSource');
    expect(synthesized).toContain('PrepareOfflineDependencies');
    expect(synthesized).toContain('RunBaselineTests');
    expect(synthesized).toContain('ProposeRepair');
    expect(synthesized).toContain('ReverifyAllTests');
    expect(synthesized).toContain('DISABLED');
    expect(synthesized).not.toContain('"AssignPublicIp":"ENABLED"');
  });

  it('creates private encrypted multi-AZ PostgreSQL with durable deletion controls', () => {
    const template = synthesize();

    template.hasResourceProperties(
      'AWS::RDS::DBInstance',
      Match.objectLike({
        BackupRetentionPeriod: 14,
        DeletionProtection: true,
        Engine: 'postgres',
        MultiAZ: true,
        PubliclyAccessible: false,
        StorageEncrypted: true,
        StorageType: 'gp3',
      }),
    );
    template.resourceCountIs('AWS::SecretsManager::Secret', 1);
  });

  it('does not introduce Redis, ElastiCache, or a general SQS worker', () => {
    const template = synthesize();

    template.resourceCountIs('AWS::ElastiCache::CacheCluster', 0);
    template.resourceCountIs('AWS::ElastiCache::ReplicationGroup', 0);
    template.resourceCountIs('AWS::SQS::Queue', 0);
  });

  it('forces model and mirror traffic through a domain allow-listed firewall proxy', () => {
    const template = synthesize();
    const serialized = JSON.stringify(template.toJSON());

    template.resourceCountIs('AWS::NetworkFirewall::Firewall', 1);
    template.resourceCountIs('AWS::NetworkFirewall::FirewallPolicy', 1);
    template.resourceCountIs('AWS::NetworkFirewall::RuleGroup', 1);
    expect(serialized).toContain('api.openai.com');
    expect(serialized).toContain('registry.npmjs.org');
    expect(serialized).toContain('pypi.org');
    expect(serialized).toContain('api.github.com');

    const [agentSecurityGroupId, agentSecurityGroup] = findResource(
      template,
      'AWS::EC2::SecurityGroup',
      (_logicalId, resource) =>
        String(resource.Properties?.GroupDescription).includes('agent workers'),
    );
    const agentEgress = (agentSecurityGroup.Properties?.SecurityGroupEgress ?? []) as Array<
      Record<string, unknown>
    >;
    expect(agentEgress).not.toEqual(
      expect.arrayContaining([expect.objectContaining({ CidrIp: '0.0.0.0/0' })]),
    );

    const [sandboxSecurityGroupId, sandboxSecurityGroup] = findResource(
      template,
      'AWS::EC2::SecurityGroup',
      (_logicalId, resource) =>
        String(resource.Properties?.GroupDescription).includes('No ingress or internet egress'),
    );
    const sandboxEgress = (sandboxSecurityGroup.Properties?.SecurityGroupEgress ?? []) as Array<
      Record<string, unknown>
    >;
    expect(sandboxEgress).not.toEqual(
      expect.arrayContaining([expect.objectContaining({ CidrIp: '0.0.0.0/0' })]),
    );

    const [acquisitionSecurityGroupId] = findResource(
      template,
      'AWS::EC2::SecurityGroup',
      (_logicalId, resource) =>
        String(resource.Properties?.GroupDescription).includes(
          'Credentialless dependency acquisition',
        ),
    );
    const [controlPlaneSecurityGroupId] = findResource(
      template,
      'AWS::EC2::SecurityGroup',
      (_logicalId, resource) =>
        String(resource.Properties?.GroupDescription).includes('Next.js BFF accepts'),
    );
    const protectedSecurityGroups = new Set([
      agentSecurityGroupId,
      sandboxSecurityGroupId,
      acquisitionSecurityGroupId,
      controlPlaneSecurityGroupId,
    ]);
    const broadProtectedEgress = Object.values(resources(template)).filter(
      (resource) =>
        resource.Type === 'AWS::EC2::SecurityGroupEgress' &&
        protectedSecurityGroups.has(
          (resource.Properties?.GroupId as { Ref?: string } | undefined)?.Ref ?? '',
        ) &&
        resource.Properties?.CidrIp === '0.0.0.0/0',
    );
    expect(broadProtectedEgress).toEqual([]);

    const agentContainer = (
      taskDefinition(template, 'specproof-agent').Properties?.ContainerDefinitions as Array<
        Record<string, any>
      >
    )[0]!;
    expect(agentContainer.Environment).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          Name: 'HTTPS_PROXY',
          Value: 'http://egress-proxy.internal.specproof:3128',
        }),
      ]),
    );
  });

  it('never allows a repair proposal to bypass durable version-checked approval', () => {
    const definition = stateMachineDefinition(synthesize());
    const states = definition.States as Record<string, any>;

    expect(states.ProposeRepair.Next).toBe('AwaitRepairApproval');
    expect(states.AwaitRepairApproval.Resource).toBe(
      'arn:aws:states:::ecs:runTask.waitForTaskToken',
    );
    expect(states.AwaitRepairApproval.TimeoutSeconds).toBe(604_800);

    const approvalEnvironment =
      states.AwaitRepairApproval.Parameters.Overrides.ContainerOverrides[0].Environment;
    expect(approvalEnvironment).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ Name: 'SPECPROOF_APPROVAL_TOKEN', 'Value.$': '$$.Task.Token' }),
        expect.objectContaining({
          Name: 'SPECPROOF_EXPECTED_VERSION',
          'Value.$': "States.Format('{}', $.request.fix.expectedVersion)",
        }),
      ]),
    );
    expect(states.AwaitRepairApproval.Next).toBe('ValidateRepairApproval');
    expect(states.ValidateRepairApproval.Choices[0].And).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ BooleanEquals: true, Variable: '$.approval.approved' }),
        expect.objectContaining({
          NumericEqualsPath: '$.request.fix.expectedVersion',
          Variable: '$.approval.expectedVersion',
        }),
      ]),
    );
    expect(states.ValidateRepairApproval.Choices[0].Next).toBe('ApplyPatch');
    expect(states.ApprovalRejected.Next).toBe('CleanupAfterCancellation');
    expect(states.CleanupAfterCancellation.Next).toBe('SanitizeCancelledOutput');
  });

  it('acquires dependencies in a separate credentialless worker and prepares them offline', () => {
    const template = synthesize();
    const acquisitionTask = taskDefinition(template, 'specproof-dependency-acquisition');
    const acquisitionContainer = (
      acquisitionTask.Properties?.ContainerDefinitions as Array<Record<string, any>>
    )[0]!;
    const definition = stateMachineDefinition(template);

    expect(acquisitionTask.Properties?.TaskRoleArn).toBeUndefined();
    expect(acquisitionContainer.Secrets).toBeUndefined();
    expect(acquisitionContainer.Environment).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ Name: 'SPECPROOF_DEPENDENCY_BUNDLE_IMMUTABLE', Value: 'true' }),
        expect.objectContaining({
          Name: 'HTTPS_PROXY',
          Value: 'http://egress-proxy.internal.specproof:3128',
        }),
      ]),
    );
    expect(definition.States.MapRepository.Next).toBe('AcquireDependencies');
    expect(definition.States.AcquireDependencies.Next).toBe('PrepareOfflineDependencies');
    expect(
      definition.States.PrepareOfflineDependencies.Parameters.Overrides.ContainerOverrides[0]
        .Environment,
    ).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ Name: 'SPECPROOF_NETWORK_MODE', Value: 'offline' }),
      ]),
    );
  });

  it('deploys the Next.js BFF behind an HTTPS ALB with a distinct least-privilege role', () => {
    const template = synthesize();
    const controlPlaneTask = taskDefinition(template, 'specproof-control-plane');
    const controlPlaneContainer = (
      controlPlaneTask.Properties?.ContainerDefinitions as Array<Record<string, any>>
    )[0]!;
    const serialized = JSON.stringify(template.toJSON());

    template.resourceCountIs('AWS::ElasticLoadBalancingV2::LoadBalancer', 1);
    template.hasResourceProperties(
      'AWS::ElasticLoadBalancingV2::Listener',
      Match.objectLike({ Port: 443, Protocol: 'HTTPS' }),
    );
    expect(controlPlaneTask.Properties?.TaskRoleArn).toBeDefined();
    expect(controlPlaneContainer.Secrets).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ Name: 'DATABASE_CREDENTIALS_JSON' }),
        expect.objectContaining({ Name: 'GITHUB_APP_CREDENTIALS_JSON' }),
      ]),
    );

    for (const family of [
      'specproof-agent',
      'specproof-sandbox',
      'specproof-dependency-acquisition',
    ]) {
      expect(taskDefinition(template, family).Properties?.TaskRoleArn).toBeUndefined();
    }
    expect(serialized).toContain('states:StartExecution');
    expect(serialized).toContain('states:SendTaskSuccess');
    expect(serialized).toContain('s3:PutObject');
    expect(serialized).toContain('cloudwatch:PutMetricData');

    const [reportBucketId] = findResource(
      template,
      'AWS::S3::Bucket',
      (_logicalId, resource) => resource.Properties?.ObjectLockEnabled === true,
    );
    const controlPlanePolicy = findResource(template, 'AWS::IAM::Policy', (_logicalId, resource) =>
      JSON.stringify(resource).includes('states:StartExecution'),
    )[1];
    const reportStatements = (
      (controlPlanePolicy.Properties?.PolicyDocument as { Statement: Array<Record<string, any>> })
        .Statement ?? []
    ).filter((statement) => JSON.stringify(statement.Resource).includes(reportBucketId));
    const reportActions = reportStatements.flatMap((statement) =>
      Array.isArray(statement.Action) ? statement.Action : [statement.Action],
    );
    expect(reportActions).toContain('s3:PutObject');
    expect(reportActions).not.toEqual(
      expect.arrayContaining([
        expect.stringMatching(
          /DeleteObject|BypassGovernance|PutObjectRetention|PutObjectLegalHold/,
        ),
      ]),
    );
  });

  it('uses S3 references only in workflow payloads and omits execution data from logs', () => {
    const template = synthesize();
    const definition = stateMachineDefinition(template);
    const serializedDefinition = JSON.stringify(definition);

    expect(serializedDefinition).toContain('SPECPROOF_INPUT_REF');
    expect(serializedDefinition).toContain('SPECPROOF_OUTPUT_REF');
    expect(serializedDefinition).not.toContain('SOURCE_ARCHIVE_CONTENT');
    template.hasResourceProperties(
      'AWS::StepFunctions::StateMachine',
      Match.objectLike({
        LoggingConfiguration: Match.objectLike({ IncludeExecutionData: false }),
      }),
    );
  });

  it('routes task failures through cleanup before the infrastructure failure terminal', () => {
    const template = synthesize();
    const definition = stateMachineDefinition(template);
    const states = definition.States as Record<string, any>;
    const workerStates = Object.values(states).filter(
      (state: any) =>
        state.Type === 'Task' &&
        typeof state.Resource === 'string' &&
        state.Resource.includes('ecs:runTask') &&
        state !== states.CleanupAfterFailure,
    );

    expect(states.CleanupAfterSuccess.Next).toBe('SanitizeSuccessOutput');
    expect(states.CleanupAfterFailure.Next).toBe('WorkflowFailed');
    for (const state of workerStates) {
      expect(state.Catch).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ Next: 'CleanupAfterFailure', ErrorEquals: ['States.ALL'] }),
        ]),
      );
    }

    const cancellationRule = findResource(template, 'AWS::Events::Rule', (_logicalId, resource) =>
      String(resource.Properties?.Description).includes('StopExecution'),
    )[1];
    expect(cancellationRule.Properties?.EventPattern).toEqual(
      expect.objectContaining({
        detail: expect.objectContaining({ status: ['ABORTED', 'TIMED_OUT'] }),
      }),
    );
    expect(JSON.stringify(cancellationRule)).toContain('cleanup-cancelled-run.js');
    expect(JSON.stringify(cancellationRule)).toContain('"AssignPublicIp":"DISABLED"');
  });

  it('encodes process ceilings in both ECS ulimits and the sandbox entrypoint contract', () => {
    const sandbox = taskDefinition(synthesize(), 'specproof-sandbox');
    const container = (sandbox.Properties?.ContainerDefinitions as Array<Record<string, any>>)[0]!;

    expect(container.EntryPoint).toEqual(['node', 'dist/process-limit-entrypoint.js']);
    expect(container.Environment).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ Name: 'SPECPROOF_MAX_PROCESSES', Value: '256' }),
      ]),
    );
    expect(container.Ulimits).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ Name: 'nproc', HardLimit: 256, SoftLimit: 256 }),
      ]),
    );
  });

  it('uses the colon-form CloudWatch alarm ARN in the KMS key policy', () => {
    const template = synthesize();
    const monitoringKey = findResource(
      template,
      'AWS::KMS::Key',
      (_logicalId, resource) =>
        resource.Properties?.Description ===
        'Encrypts SpecProof CloudWatch log groups and the operations alert topic.',
    )[1];
    const serialized = JSON.stringify(monitoringKey);

    expect(serialized).toContain(':alarm:*');
    expect(serialized).not.toContain(':alarm/*');
  });

  it('alarms on every required operational risk and supports an optional notification email', () => {
    const template = synthesize();
    const serialized = JSON.stringify(template.toJSON());

    for (const metricName of [
      'SandboxCleanupFailures',
      'FargateCapacityShortfalls',
      'ModelCostUsd',
      'RunEventLagSeconds',
      'FalsePassIncidents',
      'PrPublicationErrors',
      'RetentionDeletionFailures',
    ]) {
      expect(serialized).toContain(metricName);
    }
    template.hasResourceProperties(
      'AWS::SNS::Subscription',
      Match.objectLike({ Protocol: 'email' }),
    );
    const subscription = findResource(template, 'AWS::SNS::Subscription', () => true)[1];
    expect((subscription as any).Condition).toBeDefined();
  });
});
