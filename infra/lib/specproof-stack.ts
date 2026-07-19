import {
  ArnFormat,
  CfnCondition,
  CfnOutput,
  CfnParameter,
  Duration,
  Fn,
  RemovalPolicy,
  Stack,
  StackProps,
  Tags,
  aws_certificatemanager as acm,
  aws_cloudwatch as cloudwatch,
  aws_cloudwatch_actions as cloudwatchActions,
  aws_ec2 as ec2,
  aws_ecs as ecs,
  aws_elasticloadbalancingv2 as elbv2,
  aws_events as events,
  aws_iam as iam,
  aws_kms as kms,
  aws_logs as logs,
  aws_networkfirewall as networkfirewall,
  aws_rds as rds,
  aws_s3 as s3,
  aws_secretsmanager as secretsmanager,
  aws_servicediscovery as servicediscovery,
  aws_sns as sns,
  aws_stepfunctions as sfn,
} from 'aws-cdk-lib';
import { Construct } from 'constructs';

type WorkerNetwork = 'acquisition' | 'agent' | 'sandbox';

interface PhaseDefinition {
  readonly catchTarget?: string;
  readonly key: string;
  readonly phase: string;
  readonly next: string;
  readonly timeout: Duration;
  readonly workerNetwork: WorkerNetwork;
}

interface EcsPhaseContext {
  readonly acquisitionSecurityGroup: ec2.ISecurityGroup;
  readonly acquisitionSubnetIds: string[];
  readonly acquisitionTaskDefinitionArn: string;
  readonly agentSecurityGroup: ec2.ISecurityGroup;
  readonly agentSubnetIds: string[];
  readonly agentTaskDefinitionArn: string;
  readonly clusterArn: string;
  readonly sandboxSecurityGroup: ec2.ISecurityGroup;
  readonly sandboxSubnetIds: string[];
  readonly sandboxTaskDefinitionArn: string;
}

const AGENT_CONTAINER_NAME = 'specproof-agent';
const ACQUISITION_CONTAINER_NAME = 'specproof-dependency-acquisition';
const CONTROL_PLANE_CONTAINER_NAME = 'specproof-control-plane';
const SANDBOX_CONTAINER_NAME = 'specproof-sandbox';

export class SpecProofStack extends Stack {
  public constructor(scope: Construct, id: string, props: StackProps = {}) {
    super(scope, id, props);

    Tags.of(this).add('Application', 'SpecProof');
    Tags.of(this).add('Environment', 'production');
    Tags.of(this).add('ManagedBy', 'AWS-CDK');

    const workerImageUri = new CfnParameter(this, 'WorkerImageUri', {
      type: 'String',
      description:
        'Immutable ECR image URI shared by the bounded agent, dependency-acquisition, and sandbox entrypoints; a sha256 digest is required.',
      allowedPattern: '.+@sha256:[a-f0-9]{64}$',
      constraintDescription:
        'must be an immutable image URI ending in @sha256:<64 lowercase hex characters>',
    });

    const openAiApiKeySecretArn = new CfnParameter(this, 'OpenAiApiKeySecretArn', {
      type: 'String',
      description:
        'Complete ARN of a pre-provisioned Secrets Manager secret containing only the OpenAI API key.',
      allowedPattern: 'arn:[^:]+:secretsmanager:[^:]+:[0-9]{12}:secret:.+',
    });

    const controlPlaneImageUri = new CfnParameter(this, 'ControlPlaneImageUri', {
      type: 'String',
      description: 'Immutable ECR image URI for the Next.js BFF/control plane.',
      allowedPattern: '.+@sha256:[a-f0-9]{64}$',
      constraintDescription:
        'must be an immutable image URI ending in @sha256:<64 lowercase hex characters>',
    });

    const egressProxyImageUri = new CfnParameter(this, 'EgressProxyImageUri', {
      type: 'String',
      description:
        'Immutable ECR image URI for the deny-by-default CONNECT proxy that enforces SPECPROOF_ALLOWED_HOSTS.',
      allowedPattern: '.+@sha256:[a-f0-9]{64}$',
      constraintDescription:
        'must be an immutable image URI ending in @sha256:<64 lowercase hex characters>',
    });

    const certificateArn = new CfnParameter(this, 'CertificateArn', {
      type: 'String',
      description: 'ACM certificate ARN for the public HTTPS listener.',
      allowedPattern: 'arn:[^:]+:acm:[^:]+:[0-9]{12}:certificate/.+',
    });

    const githubAppSecretArn = new CfnParameter(this, 'GitHubAppSecretArn', {
      type: 'String',
      description:
        'Complete ARN of a Secrets Manager JSON secret containing only GitHub OAuth/App control-plane credentials.',
      allowedPattern: 'arn:[^:]+:secretsmanager:[^:]+:[0-9]{12}:secret:.+',
    });

    const s3PrefixListId = new CfnParameter(this, 'S3PrefixListId', {
      type: 'String',
      description:
        'AWS-managed S3 prefix-list ID for this region, used to avoid 0.0.0.0/0 worker egress rules.',
      allowedPattern: 'pl-[a-f0-9]+',
    });

    const operationsNotificationEmail = new CfnParameter(this, 'OperationsNotificationEmail', {
      type: 'String',
      default: '',
      description:
        'Optional on-call email. Leave empty to create the encrypted topic without a subscription.',
    });

    const dailyModelCostAlarmUsd = new CfnParameter(this, 'DailyModelCostAlarmUsd', {
      type: 'Number',
      default: 100,
      minValue: 1,
      description: 'Daily estimated OpenAI model cost threshold in USD.',
    });

    const artifactKey = new kms.Key(this, 'ArtifactKey', {
      alias: 'alias/specproof/artifacts',
      description:
        'Encrypts transient source, log, generated-test, patch, and dependency artifacts.',
      enableKeyRotation: true,
      removalPolicy: RemovalPolicy.RETAIN,
    });

    const reportKey = new kms.Key(this, 'ReportKey', {
      alias: 'alias/specproof/reports',
      description: 'Encrypts immutable SpecProof HTML, PDF, and signed JSON reports.',
      enableKeyRotation: true,
      removalPolicy: RemovalPolicy.RETAIN,
    });

    const databaseKey = new kms.Key(this, 'DatabaseKey', {
      alias: 'alias/specproof/database',
      description: 'Encrypts the SpecProof PostgreSQL instance and automated snapshots.',
      enableKeyRotation: true,
      removalPolicy: RemovalPolicy.RETAIN,
    });

    const monitoringKey = new kms.Key(this, 'MonitoringKey', {
      alias: 'alias/specproof/monitoring',
      description: 'Encrypts SpecProof CloudWatch log groups and the operations alert topic.',
      enableKeyRotation: true,
      removalPolicy: RemovalPolicy.RETAIN,
    });

    monitoringKey.addToResourcePolicy(
      new iam.PolicyStatement({
        sid: 'AllowCloudWatchLogsEncryption',
        effect: iam.Effect.ALLOW,
        principals: [new iam.ServicePrincipal(`logs.${this.region}.amazonaws.com`)],
        actions: [
          'kms:Decrypt*',
          'kms:Describe*',
          'kms:Encrypt*',
          'kms:GenerateDataKey*',
          'kms:ReEncrypt*',
        ],
        resources: ['*'],
        conditions: {
          ArnLike: {
            'kms:EncryptionContext:aws:logs:arn': this.formatArn({
              arnFormat: ArnFormat.COLON_RESOURCE_NAME,
              service: 'logs',
              resource: 'log-group',
              resourceName: '/specproof/*',
            }),
          },
        },
      }),
    );
    monitoringKey.addToResourcePolicy(
      new iam.PolicyStatement({
        sid: 'AllowSnsEnvelopeEncryption',
        effect: iam.Effect.ALLOW,
        principals: [new iam.ServicePrincipal('sns.amazonaws.com')],
        actions: ['kms:Decrypt', 'kms:GenerateDataKey*'],
        resources: ['*'],
        conditions: {
          StringEquals: {
            'aws:SourceAccount': this.account,
          },
        },
      }),
    );
    monitoringKey.addToResourcePolicy(
      new iam.PolicyStatement({
        sid: 'AllowCloudWatchAlarmPublishing',
        effect: iam.Effect.ALLOW,
        principals: [new iam.ServicePrincipal('cloudwatch.amazonaws.com')],
        actions: ['kms:Decrypt', 'kms:GenerateDataKey*'],
        resources: ['*'],
        conditions: {
          ArnLike: {
            'aws:SourceArn': this.formatArn({
              arnFormat: ArnFormat.COLON_RESOURCE_NAME,
              service: 'cloudwatch',
              resource: 'alarm',
              resourceName: '*',
            }),
          },
          StringEquals: {
            'aws:SourceAccount': this.account,
          },
        },
      }),
    );

    const accessLogBucket = new s3.Bucket(this, 'AccessLogBucket', {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      lifecycleRules: [
        {
          abortIncompleteMultipartUploadAfter: Duration.days(1),
          expiration: Duration.days(90),
          id: 'expire-access-logs',
          noncurrentVersionExpiration: Duration.days(90),
        },
      ],
      // S3 server-access log delivery still uses the LogDelivery group ACL.
      // Keep ACLs enabled only on this dedicated destination bucket.
      objectOwnership: s3.ObjectOwnership.OBJECT_WRITER,
      removalPolicy: RemovalPolicy.RETAIN,
      versioned: true,
    });

    const artifactBucket = new s3.Bucket(this, 'ArtifactBucket', {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.KMS,
      encryptionKey: artifactKey,
      enforceSSL: true,
      lifecycleRules: [
        {
          abortIncompleteMultipartUploadAfter: Duration.days(1),
          expiration: Duration.days(7),
          id: 'expire-source-after-seven-days',
          noncurrentVersionExpiration: Duration.days(7),
          prefix: 'source/',
        },
        {
          abortIncompleteMultipartUploadAfter: Duration.days(1),
          expiration: Duration.days(7),
          id: 'expire-raw-logs-after-seven-days',
          noncurrentVersionExpiration: Duration.days(7),
          prefix: 'logs/',
        },
        {
          abortIncompleteMultipartUploadAfter: Duration.days(1),
          expiration: Duration.days(30),
          id: 'expire-dependency-cache-after-thirty-days',
          noncurrentVersionExpiration: Duration.days(7),
          prefix: 'dependencies/',
        },
        {
          abortIncompleteMultipartUploadAfter: Duration.days(1),
          expiration: Duration.days(90),
          id: 'expire-generated-tests-after-ninety-days',
          noncurrentVersionExpiration: Duration.days(7),
          prefix: 'generated-tests/',
        },
        {
          abortIncompleteMultipartUploadAfter: Duration.days(1),
          expiration: Duration.days(90),
          id: 'expire-patches-after-ninety-days',
          noncurrentVersionExpiration: Duration.days(7),
          prefix: 'patches/',
        },
      ],
      objectOwnership: s3.ObjectOwnership.BUCKET_OWNER_ENFORCED,
      removalPolicy: RemovalPolicy.RETAIN,
      serverAccessLogsBucket: accessLogBucket,
      serverAccessLogsPrefix: 'artifacts/',
      versioned: true,
    });

    const reportBucket = new s3.Bucket(this, 'ReportBucket', {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.KMS,
      encryptionKey: reportKey,
      enforceSSL: true,
      lifecycleRules: [
        {
          abortIncompleteMultipartUploadAfter: Duration.days(1),
          expiration: Duration.days(90),
          id: 'expire-reports-after-ninety-days',
          noncurrentVersionExpiration: Duration.days(90),
        },
      ],
      objectLockDefaultRetention: s3.ObjectLockRetention.governance(Duration.days(90)),
      objectLockEnabled: true,
      objectOwnership: s3.ObjectOwnership.BUCKET_OWNER_ENFORCED,
      removalPolicy: RemovalPolicy.RETAIN,
      serverAccessLogsBucket: accessLogBucket,
      serverAccessLogsPrefix: 'reports/',
      versioned: true,
    });

    const runnerLogGroup = new logs.LogGroup(this, 'RunnerLogGroup', {
      encryptionKey: monitoringKey,
      logGroupName: '/specproof/runner',
      removalPolicy: RemovalPolicy.DESTROY,
      retention: logs.RetentionDays.ONE_WEEK,
    });

    const agentLogGroup = new logs.LogGroup(this, 'AgentLogGroup', {
      encryptionKey: monitoringKey,
      logGroupName: '/specproof/agent',
      removalPolicy: RemovalPolicy.DESTROY,
      retention: logs.RetentionDays.ONE_MONTH,
    });

    const acquisitionLogGroup = new logs.LogGroup(this, 'AcquisitionLogGroup', {
      encryptionKey: monitoringKey,
      logGroupName: '/specproof/dependency-acquisition',
      removalPolicy: RemovalPolicy.DESTROY,
      retention: logs.RetentionDays.ONE_WEEK,
    });

    const proxyLogGroup = new logs.LogGroup(this, 'ProxyLogGroup', {
      encryptionKey: monitoringKey,
      logGroupName: '/specproof/egress-proxy',
      removalPolicy: RemovalPolicy.DESTROY,
      retention: logs.RetentionDays.ONE_MONTH,
    });

    const controlPlaneLogGroup = new logs.LogGroup(this, 'ControlPlaneLogGroup', {
      encryptionKey: monitoringKey,
      logGroupName: '/specproof/control-plane',
      removalPolicy: RemovalPolicy.DESTROY,
      retention: logs.RetentionDays.ONE_MONTH,
    });

    const firewallAlertLogGroup = new logs.LogGroup(this, 'FirewallAlertLogGroup', {
      encryptionKey: monitoringKey,
      logGroupName: '/specproof/network-firewall/alert',
      removalPolicy: RemovalPolicy.DESTROY,
      retention: logs.RetentionDays.ONE_MONTH,
    });

    const firewallFlowLogGroup = new logs.LogGroup(this, 'FirewallFlowLogGroup', {
      encryptionKey: monitoringKey,
      logGroupName: '/specproof/network-firewall/flow',
      removalPolicy: RemovalPolicy.DESTROY,
      retention: logs.RetentionDays.ONE_MONTH,
    });

    const workflowLogGroup = new logs.LogGroup(this, 'WorkflowLogGroup', {
      encryptionKey: monitoringKey,
      logGroupName: '/specproof/workflows',
      removalPolicy: RemovalPolicy.DESTROY,
      retention: logs.RetentionDays.THREE_MONTHS,
    });

    const flowLogGroup = new logs.LogGroup(this, 'VpcFlowLogGroup', {
      encryptionKey: monitoringKey,
      logGroupName: '/specproof/network/flow',
      removalPolicy: RemovalPolicy.DESTROY,
      retention: logs.RetentionDays.ONE_MONTH,
    });

    const vpc = new ec2.Vpc(this, 'Vpc', {
      ipAddresses: ec2.IpAddresses.cidr('10.42.0.0/16'),
      maxAzs: 2,
      natGateways: 2,
      subnetConfiguration: [
        {
          cidrMask: 24,
          name: 'public-egress',
          subnetType: ec2.SubnetType.PUBLIC,
        },
        {
          cidrMask: 24,
          name: 'firewall-egress',
          subnetType: ec2.SubnetType.PRIVATE_WITH_EGRESS,
        },
        {
          cidrMask: 24,
          name: 'proxy-filtered',
          subnetType: ec2.SubnetType.PRIVATE_ISOLATED,
        },
        {
          cidrMask: 24,
          name: 'agent-isolated',
          subnetType: ec2.SubnetType.PRIVATE_ISOLATED,
        },
        {
          cidrMask: 24,
          name: 'sandbox-isolated',
          subnetType: ec2.SubnetType.PRIVATE_ISOLATED,
        },
      ],
    });

    new ec2.FlowLog(this, 'VpcFlowLog', {
      destination: ec2.FlowLogDestination.toCloudWatchLogs(flowLogGroup),
      resourceType: ec2.FlowLogResourceType.fromVpc(vpc),
      trafficType: ec2.FlowLogTrafficType.REJECT,
    });

    const sandboxSecurityGroup = new ec2.SecurityGroup(this, 'SandboxSecurityGroup', {
      allowAllOutbound: false,
      description:
        'No ingress or internet egress; sandbox can reach only S3 and explicitly attached VPC endpoints.',
      vpc,
    });

    const agentSecurityGroup = new ec2.SecurityGroup(this, 'AgentSecurityGroup', {
      allowAllOutbound: false,
      description:
        'No ingress or direct internet egress; agent workers can reach only the allow-listed proxy, S3, and VPC endpoints.',
      vpc,
    });

    const acquisitionSecurityGroup = new ec2.SecurityGroup(this, 'AcquisitionSecurityGroup', {
      allowAllOutbound: false,
      description:
        'Credentialless dependency acquisition can reach only the allow-listed proxy, S3, and VPC endpoints.',
      vpc,
    });

    const proxySecurityGroup = new ec2.SecurityGroup(this, 'ProxySecurityGroup', {
      allowAllOutbound: false,
      description:
        'Deny-by-default egress proxy; outbound TLS is routed through AWS Network Firewall domain rules.',
      vpc,
    });
    proxySecurityGroup.addIngressRule(
      agentSecurityGroup,
      ec2.Port.tcp(3128),
      'CONNECT proxy from bounded agent workers',
    );
    proxySecurityGroup.addIngressRule(
      acquisitionSecurityGroup,
      ec2.Port.tcp(3128),
      'CONNECT proxy from dependency acquisition workers',
    );
    proxySecurityGroup.addEgressRule(
      ec2.Peer.anyIpv4(),
      ec2.Port.tcp(443),
      'TLS leaves only through the Network Firewall protected subnet route',
    );

    const endpointSecurityGroup = new ec2.SecurityGroup(this, 'EndpointSecurityGroup', {
      allowAllOutbound: false,
      description:
        'Accepts TLS from explicitly authorized SpecProof services to VPC interface endpoints.',
      vpc,
    });
    endpointSecurityGroup.addIngressRule(
      sandboxSecurityGroup,
      ec2.Port.tcp(443),
      'Sandbox endpoint access',
    );
    endpointSecurityGroup.addIngressRule(
      agentSecurityGroup,
      ec2.Port.tcp(443),
      'Agent endpoint access',
    );
    endpointSecurityGroup.addIngressRule(
      acquisitionSecurityGroup,
      ec2.Port.tcp(443),
      'Dependency acquisition endpoint access',
    );
    endpointSecurityGroup.addIngressRule(
      proxySecurityGroup,
      ec2.Port.tcp(443),
      'Proxy image and logging endpoint access',
    );

    for (const [securityGroup, description] of [
      [sandboxSecurityGroup, 'Sandbox private endpoint access'],
      [agentSecurityGroup, 'Agent private endpoint access'],
      [acquisitionSecurityGroup, 'Acquisition private endpoint access'],
      [proxySecurityGroup, 'Proxy private endpoint access'],
    ] as Array<[ec2.SecurityGroup, string]>) {
      securityGroup.addEgressRule(endpointSecurityGroup, ec2.Port.tcp(443), description);
      securityGroup.addEgressRule(
        ec2.Peer.prefixList(s3PrefixListId.valueAsString),
        ec2.Port.tcp(443),
        'S3 gateway endpoint only',
      );
    }
    agentSecurityGroup.addEgressRule(
      proxySecurityGroup,
      ec2.Port.tcp(3128),
      'Only the deny-by-default egress proxy can reach public TLS destinations',
    );
    acquisitionSecurityGroup.addEgressRule(
      proxySecurityGroup,
      ec2.Port.tcp(3128),
      'Only the deny-by-default egress proxy can reach package mirrors',
    );

    vpc.addGatewayEndpoint('S3Endpoint', {
      service: ec2.GatewayVpcEndpointAwsService.S3,
      subnets: [
        { subnetGroupName: 'firewall-egress' },
        { subnetGroupName: 'proxy-filtered' },
        { subnetGroupName: 'agent-isolated' },
        { subnetGroupName: 'sandbox-isolated' },
      ],
    });

    const endpointSubnetSelection: ec2.SubnetSelection = {
      subnetGroupName: 'sandbox-isolated',
    };

    const interfaceEndpoints: Array<[string, ec2.InterfaceVpcEndpointAwsService]> = [
      ['EcrApiEndpoint', ec2.InterfaceVpcEndpointAwsService.ECR],
      ['EcrDockerEndpoint', ec2.InterfaceVpcEndpointAwsService.ECR_DOCKER],
      ['LogsEndpoint', ec2.InterfaceVpcEndpointAwsService.CLOUDWATCH_LOGS],
      ['SecretsManagerEndpoint', ec2.InterfaceVpcEndpointAwsService.SECRETS_MANAGER],
      ['KmsEndpoint', ec2.InterfaceVpcEndpointAwsService.KMS],
      ['StepFunctionsEndpoint', ec2.InterfaceVpcEndpointAwsService.STEP_FUNCTIONS],
    ];

    for (const [endpointId, service] of interfaceEndpoints) {
      vpc.addInterfaceEndpoint(endpointId, {
        privateDnsEnabled: true,
        securityGroups: [endpointSecurityGroup],
        service,
        subnets: endpointSubnetSelection,
      });
    }

    const allowedDomainRuleGroup = new networkfirewall.CfnRuleGroup(
      this,
      'AllowedDomainRuleGroup',
      {
        capacity: 200,
        description:
          'Only OpenAI, controlled npm/PyPI mirrors, and GitHub control-plane endpoints are allowed.',
        ruleGroup: {
          rulesSource: {
            rulesSourceList: {
              generatedRulesType: 'ALLOWLIST',
              targets: [
                '.api.openai.com',
                '.openai.com',
                '.registry.npmjs.org',
                '.npmjs.org',
                '.pypi.org',
                '.pythonhosted.org',
                '.api.github.com',
                '.github.com',
                '.githubusercontent.com',
              ],
              targetTypes: ['TLS_SNI', 'HTTP_HOST'],
            },
          },
          ruleVariables: {
            ipSets: {
              HOME_NET: { definition: [vpc.vpcCidrBlock] },
            },
          },
        },
        ruleGroupName: 'specproof-production-domain-allowlist',
        type: 'STATEFUL',
      },
    );

    const firewallPolicy = new networkfirewall.CfnFirewallPolicy(this, 'EgressFirewallPolicy', {
      firewallPolicy: {
        statefulRuleGroupReferences: [{ resourceArn: allowedDomainRuleGroup.attrRuleGroupArn }],
        statelessDefaultActions: ['aws:forward_to_sfe'],
        statelessFragmentDefaultActions: ['aws:forward_to_sfe'],
      },
      firewallPolicyName: 'specproof-production-egress-policy',
    });

    const firewallSubnets = vpc.selectSubnets({ subnetGroupName: 'firewall-egress' }).subnets;
    const egressFirewall = new networkfirewall.CfnFirewall(this, 'EgressFirewall', {
      deleteProtection: true,
      description: 'Filters every public connection made by the SpecProof egress proxy.',
      firewallName: 'specproof-production-egress',
      firewallPolicyArn: firewallPolicy.attrFirewallPolicyArn,
      firewallPolicyChangeProtection: true,
      subnetChangeProtection: true,
      subnetMappings: firewallSubnets.map((subnet) => ({ subnetId: subnet.subnetId })),
      vpcId: vpc.vpcId,
    });

    new networkfirewall.CfnLoggingConfiguration(this, 'EgressFirewallLogging', {
      firewallArn: egressFirewall.attrFirewallArn,
      firewallName: egressFirewall.firewallName,
      loggingConfiguration: {
        logDestinationConfigs: [
          {
            logDestination: { logGroup: firewallAlertLogGroup.logGroupName },
            logDestinationType: 'CloudWatchLogs',
            logType: 'ALERT',
          },
          {
            logDestination: { logGroup: firewallFlowLogGroup.logGroupName },
            logDestinationType: 'CloudWatchLogs',
            logType: 'FLOW',
          },
        ],
      },
    });

    const proxySubnets = vpc.selectSubnets({ subnetGroupName: 'proxy-filtered' }).subnets;
    proxySubnets.forEach((subnet, index) => {
      const endpointId = Fn.select(
        1,
        Fn.split(':', Fn.select(index, egressFirewall.attrEndpointIds)),
      );
      const route = new ec2.CfnRoute(this, `ProxyDefaultRoute${index + 1}`, {
        destinationCidrBlock: '0.0.0.0/0',
        routeTableId: subnet.routeTable.routeTableId,
        vpcEndpointId: endpointId,
      });
      route.addDependency(egressFirewall);
    });
    const publicSubnets = vpc.selectSubnets({ subnetGroupName: 'public-egress' }).subnets;
    publicSubnets.forEach((subnet, index) => {
      const endpointId = Fn.select(
        1,
        Fn.split(':', Fn.select(index, egressFirewall.attrEndpointIds)),
      );
      const returnRoute = new ec2.CfnRoute(this, `ProxyReturnRoute${index + 1}`, {
        destinationCidrBlock: proxySubnets[index]!.ipv4CidrBlock,
        routeTableId: subnet.routeTable.routeTableId,
        vpcEndpointId: endpointId,
      });
      returnRoute.addDependency(egressFirewall);
    });

    const cluster = new ecs.Cluster(this, 'WorkerCluster', {
      containerInsightsV2: ecs.ContainerInsights.ENABLED,
      enableFargateCapacityProviders: true,
      vpc,
    });

    const runnerExecutionRole = new iam.Role(this, 'RunnerExecutionRole', {
      assumedBy: new iam.ServicePrincipal('ecs-tasks.amazonaws.com'),
      description:
        'Fargate infrastructure role for image pulls and CloudWatch logs only; not exposed inside the sandbox.',
      managedPolicies: [
        iam.ManagedPolicy.fromAwsManagedPolicyName('service-role/AmazonECSTaskExecutionRolePolicy'),
      ],
    });

    const acquisitionExecutionRole = new iam.Role(this, 'AcquisitionExecutionRole', {
      assumedBy: new iam.ServicePrincipal('ecs-tasks.amazonaws.com'),
      description:
        'Fargate infrastructure role for dependency-acquisition image pulls and logs only.',
      managedPolicies: [
        iam.ManagedPolicy.fromAwsManagedPolicyName('service-role/AmazonECSTaskExecutionRolePolicy'),
      ],
    });

    const proxyExecutionRole = new iam.Role(this, 'ProxyExecutionRole', {
      assumedBy: new iam.ServicePrincipal('ecs-tasks.amazonaws.com'),
      description: 'Fargate infrastructure role for the credentialless allow-list proxy.',
      managedPolicies: [
        iam.ManagedPolicy.fromAwsManagedPolicyName('service-role/AmazonECSTaskExecutionRolePolicy'),
      ],
    });

    const agentExecutionRole = new iam.Role(this, 'AgentExecutionRole', {
      assumedBy: new iam.ServicePrincipal('ecs-tasks.amazonaws.com'),
      description:
        'Fargate infrastructure role for image pulls, logs, and injection of the OpenAI-only secret.',
      managedPolicies: [
        iam.ManagedPolicy.fromAwsManagedPolicyName('service-role/AmazonECSTaskExecutionRolePolicy'),
      ],
    });

    const proxyTaskDefinition = new ecs.CfnTaskDefinition(this, 'ProxyTaskDefinition', {
      containerDefinitions: [
        {
          command: ['dist/egress-proxy.js'],
          entryPoint: ['node', 'dist/process-limit-entrypoint.js'],
          environment: [
            { name: 'NODE_ENV', value: 'production' },
            { name: 'PORT', value: '3128' },
            {
              name: 'SPECPROOF_ALLOWED_HOSTS',
              value:
                'api.openai.com,*.openai.com,registry.npmjs.org,*.npmjs.org,pypi.org,*.pypi.org,*.pythonhosted.org,api.github.com,github.com,*.github.com,*.githubusercontent.com',
            },
            { name: 'SPECPROOF_DENY_BY_DEFAULT', value: 'true' },
            { name: 'SPECPROOF_MAX_PROCESSES', value: '128' },
          ],
          essential: true,
          healthCheck: {
            command: ['CMD-SHELL', 'node dist/proxy-healthcheck.js'],
            interval: 30,
            retries: 3,
            startPeriod: 20,
            timeout: 5,
          },
          image: egressProxyImageUri.valueAsString,
          linuxParameters: {
            capabilities: { drop: ['ALL'] },
            initProcessEnabled: true,
          },
          logConfiguration: {
            logDriver: 'awslogs',
            options: {
              'awslogs-group': proxyLogGroup.logGroupName,
              'awslogs-region': this.region,
              'awslogs-stream-prefix': 'proxy',
            },
          },
          mountPoints: [{ containerPath: '/tmp', readOnly: false, sourceVolume: 'scratch' }],
          name: 'specproof-egress-proxy',
          portMappings: [{ containerPort: 3128, protocol: 'tcp' }],
          readonlyRootFilesystem: true,
          stopTimeout: 60,
          ulimits: [
            { hardLimit: 1024, name: 'nofile', softLimit: 1024 },
            { hardLimit: 128, name: 'nproc', softLimit: 128 },
          ],
          user: '10001:10001',
          workingDirectory: '/tmp',
        },
      ],
      cpu: '512',
      ephemeralStorage: { sizeInGiB: 21 },
      executionRoleArn: proxyExecutionRole.roleArn,
      family: 'specproof-egress-proxy',
      memory: '1024',
      networkMode: 'awsvpc',
      requiresCompatibilities: ['FARGATE'],
      runtimePlatform: {
        cpuArchitecture: 'ARM64',
        operatingSystemFamily: 'LINUX',
      },
      volumes: [{ name: 'scratch' }],
    });

    const privateNamespace = new servicediscovery.PrivateDnsNamespace(
      this,
      'ServiceDiscoveryNamespace',
      {
        name: 'internal.specproof',
        vpc,
      },
    );
    const proxyDiscoveryService = privateNamespace.createService('ProxyDiscoveryService', {
      dnsRecordType: servicediscovery.DnsRecordType.A,
      dnsTtl: Duration.seconds(10),
      name: 'egress-proxy',
      routingPolicy: servicediscovery.RoutingPolicy.MULTIVALUE,
    });

    const proxyService = new ecs.CfnService(this, 'ProxyService', {
      cluster: cluster.clusterArn,
      deploymentConfiguration: {
        maximumPercent: 200,
        minimumHealthyPercent: 50,
      },
      desiredCount: 2,
      enableEcsManagedTags: true,
      launchType: 'FARGATE',
      networkConfiguration: {
        awsvpcConfiguration: {
          assignPublicIp: 'DISABLED',
          securityGroups: [proxySecurityGroup.securityGroupId],
          subnets: proxySubnets.map((subnet) => subnet.subnetId),
        },
      },
      serviceName: 'specproof-egress-proxy',
      serviceRegistries: [{ registryArn: proxyDiscoveryService.serviceArn }],
      taskDefinition: proxyTaskDefinition.ref,
    });
    proxyService.addDependency(proxyTaskDefinition);

    const openAiApiKeySecret = secretsmanager.Secret.fromSecretCompleteArn(
      this,
      'OpenAiApiKeySecret',
      openAiApiKeySecretArn.valueAsString,
    );
    openAiApiKeySecret.grantRead(agentExecutionRole);
    agentExecutionRole.addToPolicy(
      new iam.PolicyStatement({
        actions: ['kms:Decrypt'],
        resources: ['*'],
        conditions: {
          StringEquals: {
            'kms:ViaService': `secretsmanager.${this.region}.amazonaws.com`,
          },
          StringLike: {
            'kms:EncryptionContext:SecretARN': openAiApiKeySecretArn.valueAsString,
          },
        },
      }),
    );

    const sandboxTaskDefinition = new ecs.CfnTaskDefinition(this, 'SandboxTaskDefinition', {
      containerDefinitions: [
        {
          command: ['dist/sandbox-worker.js'],
          entryPoint: ['node', 'dist/process-limit-entrypoint.js'],
          environment: [
            { name: 'NODE_ENV', value: 'production' },
            { name: 'SPECPROOF_NETWORK_MODE', value: 'offline' },
            { name: 'SPECPROOF_MAX_COMPRESSED_BYTES', value: '524288000' },
            { name: 'SPECPROOF_MAX_EXTRACTED_BYTES', value: '2147483648' },
            { name: 'SPECPROOF_MAX_FILES', value: '50000' },
            { name: 'SPECPROOF_MAX_LOG_BYTES', value: '26214400' },
            { name: 'SPECPROOF_MAX_PHASE_SECONDS', value: '1800' },
            { name: 'SPECPROOF_MAX_PROCESSES', value: '256' },
          ],
          essential: true,
          image: workerImageUri.valueAsString,
          linuxParameters: {
            capabilities: { drop: ['ALL'] },
            initProcessEnabled: true,
          },
          logConfiguration: {
            logDriver: 'awslogs',
            options: {
              'awslogs-group': runnerLogGroup.logGroupName,
              'awslogs-region': this.region,
              'awslogs-stream-prefix': 'sandbox',
            },
          },
          mountPoints: [
            {
              containerPath: '/workspace',
              readOnly: false,
              sourceVolume: 'workspace',
            },
            {
              containerPath: '/tmp',
              readOnly: false,
              sourceVolume: 'scratch',
            },
          ],
          name: SANDBOX_CONTAINER_NAME,
          readonlyRootFilesystem: true,
          stopTimeout: 120,
          ulimits: [
            { hardLimit: 4096, name: 'nofile', softLimit: 4096 },
            { hardLimit: 256, name: 'nproc', softLimit: 256 },
          ],
          user: '10001:10001',
          workingDirectory: '/workspace',
        },
      ],
      cpu: '2048',
      ephemeralStorage: { sizeInGiB: 50 },
      executionRoleArn: runnerExecutionRole.roleArn,
      family: 'specproof-sandbox',
      memory: '4096',
      networkMode: 'awsvpc',
      requiresCompatibilities: ['FARGATE'],
      runtimePlatform: {
        cpuArchitecture: 'ARM64',
        operatingSystemFamily: 'LINUX',
      },
      volumes: [{ name: 'workspace' }, { name: 'scratch' }],
    });

    const agentTaskDefinition = new ecs.CfnTaskDefinition(this, 'AgentTaskDefinition', {
      containerDefinitions: [
        {
          command: ['dist/agent-worker.js'],
          entryPoint: ['node', 'dist/process-limit-entrypoint.js'],
          environment: [
            { name: 'NODE_ENV', value: 'production' },
            {
              name: 'HTTPS_PROXY',
              value: 'http://egress-proxy.internal.specproof:3128',
            },
            {
              name: 'HTTP_PROXY',
              value: 'http://egress-proxy.internal.specproof:3128',
            },
            { name: 'SPECPROOF_REPOSITORY_DATA_UNTRUSTED', value: 'true' },
            { name: 'SPECPROOF_REASONING_MODEL', value: 'gpt-5.6-sol' },
            { name: 'SPECPROOF_MAPPING_MODEL', value: 'gpt-5.6-terra' },
            { name: 'SPECPROOF_MAX_PHASE_SECONDS', value: '900' },
            { name: 'SPECPROOF_MAX_PROCESSES', value: '128' },
          ],
          essential: true,
          image: workerImageUri.valueAsString,
          linuxParameters: {
            capabilities: { drop: ['ALL'] },
            initProcessEnabled: true,
          },
          logConfiguration: {
            logDriver: 'awslogs',
            options: {
              'awslogs-group': agentLogGroup.logGroupName,
              'awslogs-region': this.region,
              'awslogs-stream-prefix': 'agent',
            },
          },
          mountPoints: [
            {
              containerPath: '/tmp',
              readOnly: false,
              sourceVolume: 'scratch',
            },
          ],
          name: AGENT_CONTAINER_NAME,
          readonlyRootFilesystem: true,
          secrets: [
            {
              name: 'OPENAI_API_KEY',
              valueFrom: openAiApiKeySecretArn.valueAsString,
            },
          ],
          stopTimeout: 120,
          ulimits: [
            { hardLimit: 2048, name: 'nofile', softLimit: 2048 },
            { hardLimit: 128, name: 'nproc', softLimit: 128 },
          ],
          user: '10001:10001',
          workingDirectory: '/tmp',
        },
      ],
      cpu: '1024',
      ephemeralStorage: { sizeInGiB: 21 },
      executionRoleArn: agentExecutionRole.roleArn,
      family: 'specproof-agent',
      memory: '2048',
      networkMode: 'awsvpc',
      requiresCompatibilities: ['FARGATE'],
      runtimePlatform: {
        cpuArchitecture: 'ARM64',
        operatingSystemFamily: 'LINUX',
      },
      volumes: [{ name: 'scratch' }],
    });

    const acquisitionTaskDefinition = new ecs.CfnTaskDefinition(this, 'AcquisitionTaskDefinition', {
      containerDefinitions: [
        {
          command: ['dist/dependency-acquisition-worker.js'],
          entryPoint: ['node', 'dist/process-limit-entrypoint.js'],
          environment: [
            { name: 'NODE_ENV', value: 'production' },
            {
              name: 'HTTPS_PROXY',
              value: 'http://egress-proxy.internal.specproof:3128',
            },
            {
              name: 'HTTP_PROXY',
              value: 'http://egress-proxy.internal.specproof:3128',
            },
            {
              name: 'SPECPROOF_ALLOWED_PACKAGE_MANAGERS',
              value: 'npm,pnpm,yarn,pip,uv,poetry',
            },
            {
              name: 'SPECPROOF_ALLOWED_MIRRORS',
              value: 'https://registry.npmjs.org,https://pypi.org',
            },
            { name: 'SPECPROOF_DEPENDENCY_BUNDLE_IMMUTABLE', value: 'true' },
            { name: 'SPECPROOF_REQUIRE_LOCKFILE', value: 'true' },
            { name: 'SPECPROOF_MAX_PROCESSES', value: '128' },
            { name: 'SPECPROOF_MAX_PHASE_SECONDS', value: '1200' },
          ],
          essential: true,
          image: workerImageUri.valueAsString,
          linuxParameters: {
            capabilities: { drop: ['ALL'] },
            initProcessEnabled: true,
          },
          logConfiguration: {
            logDriver: 'awslogs',
            options: {
              'awslogs-group': acquisitionLogGroup.logGroupName,
              'awslogs-region': this.region,
              'awslogs-stream-prefix': 'acquisition',
            },
          },
          mountPoints: [
            { containerPath: '/workspace', readOnly: false, sourceVolume: 'workspace' },
            { containerPath: '/tmp', readOnly: false, sourceVolume: 'scratch' },
          ],
          name: ACQUISITION_CONTAINER_NAME,
          readonlyRootFilesystem: true,
          stopTimeout: 120,
          ulimits: [
            { hardLimit: 2048, name: 'nofile', softLimit: 2048 },
            { hardLimit: 128, name: 'nproc', softLimit: 128 },
          ],
          user: '10001:10001',
          workingDirectory: '/workspace',
        },
      ],
      cpu: '1024',
      ephemeralStorage: { sizeInGiB: 30 },
      executionRoleArn: acquisitionExecutionRole.roleArn,
      family: 'specproof-dependency-acquisition',
      memory: '2048',
      networkMode: 'awsvpc',
      requiresCompatibilities: ['FARGATE'],
      runtimePlatform: {
        cpuArchitecture: 'ARM64',
        operatingSystemFamily: 'LINUX',
      },
      volumes: [{ name: 'workspace' }, { name: 'scratch' }],
    });

    const runnerLogGroupResource = runnerLogGroup.node.defaultChild;
    if (runnerLogGroupResource instanceof logs.CfnLogGroup) {
      sandboxTaskDefinition.addDependency(runnerLogGroupResource);
    }
    const agentLogGroupResource = agentLogGroup.node.defaultChild;
    if (agentLogGroupResource instanceof logs.CfnLogGroup) {
      agentTaskDefinition.addDependency(agentLogGroupResource);
    }
    const acquisitionLogGroupResource = acquisitionLogGroup.node.defaultChild;
    if (acquisitionLogGroupResource instanceof logs.CfnLogGroup) {
      acquisitionTaskDefinition.addDependency(acquisitionLogGroupResource);
    }
    const proxyLogGroupResource = proxyLogGroup.node.defaultChild;
    if (proxyLogGroupResource instanceof logs.CfnLogGroup) {
      proxyTaskDefinition.addDependency(proxyLogGroupResource);
    }

    const controlPlaneDatabaseSecurityGroup = new ec2.SecurityGroup(
      this,
      'ControlPlaneDatabaseSecurityGroup',
      {
        allowAllOutbound: false,
        description: 'Attach in addition to the web/API security group for PostgreSQL access only.',
        vpc,
      },
    );
    const databaseSecurityGroup = new ec2.SecurityGroup(this, 'DatabaseSecurityGroup', {
      allowAllOutbound: false,
      description:
        'Accepts PostgreSQL only from the dedicated control-plane database security group.',
      vpc,
    });
    databaseSecurityGroup.addIngressRule(
      controlPlaneDatabaseSecurityGroup,
      ec2.Port.tcp(5432),
      'PostgreSQL from SpecProof control plane',
    );
    controlPlaneDatabaseSecurityGroup.addEgressRule(
      databaseSecurityGroup,
      ec2.Port.tcp(5432),
      'PostgreSQL to SpecProof RDS instance',
    );

    const databaseParameterGroup = new rds.ParameterGroup(this, 'DatabaseParameterGroup', {
      engine: rds.DatabaseInstanceEngine.postgres({
        version: rds.PostgresEngineVersion.VER_16_8,
      }),
      parameters: {
        log_connections: '1',
        log_disconnections: '1',
        log_lock_waits: '1',
        log_min_duration_statement: '1000',
        'rds.force_ssl': '1',
      },
    });

    const database = new rds.DatabaseInstance(this, 'Database', {
      allocatedStorage: 100,
      allowMajorVersionUpgrade: false,
      autoMinorVersionUpgrade: true,
      backupRetention: Duration.days(14),
      cloudwatchLogsExports: ['postgresql', 'upgrade'],
      cloudwatchLogsRetention: logs.RetentionDays.ONE_MONTH,
      copyTagsToSnapshot: true,
      credentials: rds.Credentials.fromGeneratedSecret('specproof_admin', {
        secretName: 'specproof/production/database',
      }),
      databaseName: 'specproof',
      deleteAutomatedBackups: false,
      deletionProtection: true,
      enablePerformanceInsights: true,
      engine: rds.DatabaseInstanceEngine.postgres({
        version: rds.PostgresEngineVersion.VER_16_8,
      }),
      instanceType: ec2.InstanceType.of(ec2.InstanceClass.R7G, ec2.InstanceSize.LARGE),
      maxAllocatedStorage: 1_000,
      monitoringInterval: Duration.seconds(60),
      multiAz: true,
      parameterGroup: databaseParameterGroup,
      publiclyAccessible: false,
      removalPolicy: RemovalPolicy.RETAIN,
      securityGroups: [databaseSecurityGroup],
      storageEncryptionKey: databaseKey,
      storageEncrypted: true,
      storageType: rds.StorageType.GP3,
      vpc,
      vpcSubnets: { subnetGroupName: 'sandbox-isolated' },
    });

    if (database.secret === undefined) {
      throw new Error(
        'SpecProof database must be configured with a generated Secrets Manager secret',
      );
    }

    const albSecurityGroup = new ec2.SecurityGroup(this, 'AlbSecurityGroup', {
      allowAllOutbound: false,
      description: 'Public HTTPS ingress to the SpecProof BFF only.',
      vpc,
    });
    albSecurityGroup.addIngressRule(ec2.Peer.anyIpv4(), ec2.Port.tcp(443), 'HTTPS clients');
    albSecurityGroup.addIngressRule(ec2.Peer.anyIpv4(), ec2.Port.tcp(80), 'HTTP redirect only');

    const controlPlaneSecurityGroup = new ec2.SecurityGroup(this, 'ControlPlaneSecurityGroup', {
      allowAllOutbound: false,
      description:
        'Next.js BFF accepts ALB traffic and reaches only PostgreSQL, S3, VPC endpoints, and the filtered proxy.',
      vpc,
    });
    controlPlaneSecurityGroup.addIngressRule(
      albSecurityGroup,
      ec2.Port.tcp(3000),
      'Next.js from the public ALB',
    );
    albSecurityGroup.addEgressRule(
      controlPlaneSecurityGroup,
      ec2.Port.tcp(3000),
      'Forward requests to Next.js targets',
    );
    controlPlaneSecurityGroup.addEgressRule(
      proxySecurityGroup,
      ec2.Port.tcp(3128),
      'GitHub and other approved control-plane HTTPS through filtered proxy',
    );
    proxySecurityGroup.addIngressRule(
      controlPlaneSecurityGroup,
      ec2.Port.tcp(3128),
      'CONNECT proxy from the BFF control plane',
    );
    controlPlaneSecurityGroup.addEgressRule(
      endpointSecurityGroup,
      ec2.Port.tcp(443),
      'AWS API VPC endpoint access',
    );
    endpointSecurityGroup.addIngressRule(
      controlPlaneSecurityGroup,
      ec2.Port.tcp(443),
      'Control-plane endpoint access',
    );
    controlPlaneSecurityGroup.addEgressRule(
      ec2.Peer.prefixList(s3PrefixListId.valueAsString),
      ec2.Port.tcp(443),
      'S3 gateway endpoint only',
    );

    const controlPlaneTaskRole = new iam.Role(this, 'ControlPlaneTaskRole', {
      assumedBy: new iam.ServicePrincipal('ecs-tasks.amazonaws.com'),
      description:
        'BFF-only application role; never attached to repository, model, acquisition, or proxy workers.',
    });
    artifactBucket.grantReadWrite(controlPlaneTaskRole);
    reportBucket.grantRead(controlPlaneTaskRole);
    controlPlaneTaskRole.addToPolicy(
      new iam.PolicyStatement({
        actions: ['s3:PutObject', 's3:PutObjectTagging'],
        resources: [reportBucket.arnForObjects('*')],
      }),
    );
    reportKey.grantEncrypt(controlPlaneTaskRole);
    controlPlaneTaskRole.addToPolicy(
      new iam.PolicyStatement({
        actions: ['cloudwatch:PutMetricData'],
        resources: ['*'],
        conditions: {
          StringEquals: { 'cloudwatch:namespace': 'SpecProof/Operations' },
        },
      }),
    );

    const controlPlaneExecutionRole = new iam.Role(this, 'ControlPlaneExecutionRole', {
      assumedBy: new iam.ServicePrincipal('ecs-tasks.amazonaws.com'),
      description: 'Pulls the BFF image, writes logs, and injects only BFF-owned secrets.',
      managedPolicies: [
        iam.ManagedPolicy.fromAwsManagedPolicyName('service-role/AmazonECSTaskExecutionRolePolicy'),
      ],
    });
    database.secret.grantRead(controlPlaneExecutionRole);
    const githubAppSecret = secretsmanager.Secret.fromSecretCompleteArn(
      this,
      'GitHubAppSecret',
      githubAppSecretArn.valueAsString,
    );
    githubAppSecret.grantRead(controlPlaneExecutionRole);
    controlPlaneExecutionRole.addToPolicy(
      new iam.PolicyStatement({
        actions: ['kms:Decrypt'],
        resources: ['*'],
        conditions: {
          StringEquals: {
            'kms:ViaService': `secretsmanager.${this.region}.amazonaws.com`,
          },
          StringLike: {
            'kms:EncryptionContext:SecretARN': githubAppSecretArn.valueAsString,
          },
        },
      }),
    );

    const controlPlaneTaskDefinition = new ecs.CfnTaskDefinition(
      this,
      'ControlPlaneTaskDefinition',
      {
        containerDefinitions: [
          {
            command: ['node', 'server.js'],
            environment: [
              { name: 'NODE_ENV', value: 'production' },
              { name: 'PORT', value: '3000' },
              {
                name: 'HTTPS_PROXY',
                value: 'http://egress-proxy.internal.specproof:3128',
              },
              {
                name: 'HTTP_PROXY',
                value: 'http://egress-proxy.internal.specproof:3128',
              },
              { name: 'SPECPROOF_ARTIFACT_BUCKET', value: artifactBucket.bucketName },
              { name: 'SPECPROOF_REPORT_BUCKET', value: reportBucket.bucketName },
              {
                name: 'SPECPROOF_STATE_MACHINE_NAME',
                value: 'specproof-verification-production',
              },
              { name: 'SPECPROOF_SSE_SOURCE', value: 'postgres-append-only-events' },
              { name: 'SPECPROOF_OPERATIONS_METRICS_NAMESPACE', value: 'SpecProof/Operations' },
              { name: 'SPECPROOF_MAX_PROCESSES', value: '512' },
            ],
            essential: true,
            healthCheck: {
              command: ['CMD-SHELL', 'node dist/healthcheck.js'],
              interval: 30,
              retries: 3,
              startPeriod: 30,
              timeout: 5,
            },
            image: controlPlaneImageUri.valueAsString,
            linuxParameters: {
              capabilities: { drop: ['ALL'] },
              initProcessEnabled: true,
            },
            logConfiguration: {
              logDriver: 'awslogs',
              options: {
                'awslogs-group': controlPlaneLogGroup.logGroupName,
                'awslogs-region': this.region,
                'awslogs-stream-prefix': 'bff',
              },
            },
            mountPoints: [{ containerPath: '/tmp', readOnly: false, sourceVolume: 'scratch' }],
            name: CONTROL_PLANE_CONTAINER_NAME,
            portMappings: [{ containerPort: 3000, protocol: 'tcp' }],
            readonlyRootFilesystem: true,
            secrets: [
              {
                name: 'DATABASE_CREDENTIALS_JSON',
                valueFrom: database.secret.secretArn,
              },
              {
                name: 'GITHUB_APP_CREDENTIALS_JSON',
                valueFrom: githubAppSecretArn.valueAsString,
              },
            ],
            stopTimeout: 120,
            ulimits: [
              { hardLimit: 8192, name: 'nofile', softLimit: 8192 },
              { hardLimit: 512, name: 'nproc', softLimit: 512 },
            ],
            user: '10001:10001',
            workingDirectory: '/app',
          },
        ],
        cpu: '1024',
        ephemeralStorage: { sizeInGiB: 21 },
        executionRoleArn: controlPlaneExecutionRole.roleArn,
        family: 'specproof-control-plane',
        memory: '2048',
        networkMode: 'awsvpc',
        requiresCompatibilities: ['FARGATE'],
        runtimePlatform: {
          cpuArchitecture: 'ARM64',
          operatingSystemFamily: 'LINUX',
        },
        taskRoleArn: controlPlaneTaskRole.roleArn,
        volumes: [{ name: 'scratch' }],
      },
    );
    const controlPlaneLogGroupResource = controlPlaneLogGroup.node.defaultChild;
    if (controlPlaneLogGroupResource instanceof logs.CfnLogGroup) {
      controlPlaneTaskDefinition.addDependency(controlPlaneLogGroupResource);
    }

    const workflowRole = new iam.Role(this, 'WorkflowRole', {
      assumedBy: new iam.ServicePrincipal('states.amazonaws.com'),
      description:
        'Runs only the immutable SpecProof Fargate task definitions and does not read product artifacts or credentials.',
    });
    workflowRole.addToPolicy(
      new iam.PolicyStatement({
        actions: ['ecs:RunTask'],
        resources: [
          sandboxTaskDefinition.ref,
          agentTaskDefinition.ref,
          acquisitionTaskDefinition.ref,
          controlPlaneTaskDefinition.ref,
        ],
        conditions: {
          ArnEquals: {
            'ecs:cluster': cluster.clusterArn,
          },
        },
      }),
    );
    workflowRole.addToPolicy(
      new iam.PolicyStatement({
        actions: ['ecs:DescribeTasks', 'ecs:StopTask'],
        resources: ['*'],
        conditions: {
          ArnEquals: {
            'ecs:cluster': cluster.clusterArn,
          },
        },
      }),
    );
    workflowRole.addToPolicy(
      new iam.PolicyStatement({
        actions: ['iam:PassRole'],
        resources: [
          runnerExecutionRole.roleArn,
          agentExecutionRole.roleArn,
          acquisitionExecutionRole.roleArn,
          controlPlaneExecutionRole.roleArn,
          controlPlaneTaskRole.roleArn,
        ],
        conditions: {
          StringEquals: {
            'iam:PassedToService': 'ecs-tasks.amazonaws.com',
          },
        },
      }),
    );
    workflowRole.addToPolicy(
      new iam.PolicyStatement({
        actions: ['events:DescribeRule', 'events:PutRule', 'events:PutTargets'],
        resources: [
          this.formatArn({
            service: 'events',
            resource: 'rule',
            resourceName: 'StepFunctionsGetEventsForECSTaskRule',
          }),
        ],
      }),
    );

    const phaseContext: EcsPhaseContext = {
      acquisitionSecurityGroup,
      acquisitionSubnetIds: vpc.selectSubnets({ subnetGroupName: 'agent-isolated' }).subnetIds,
      acquisitionTaskDefinitionArn: acquisitionTaskDefinition.ref,
      agentSecurityGroup,
      agentSubnetIds: vpc.selectSubnets({ subnetGroupName: 'agent-isolated' }).subnetIds,
      agentTaskDefinitionArn: agentTaskDefinition.ref,
      clusterArn: cluster.clusterArn,
      sandboxSecurityGroup,
      sandboxSubnetIds: vpc.selectSubnets({ subnetGroupName: 'sandbox-isolated' }).subnetIds,
      sandboxTaskDefinitionArn: sandboxTaskDefinition.ref,
    };

    const definition = {
      Comment:
        'SpecProof manager-controlled Standard workflow. Application-level requirement failures are normalized artifacts; only infrastructure failures reach WorkflowFailed.',
      StartAt: 'RouteRequest',
      States: {
        RouteRequest: {
          Type: 'Choice',
          Choices: [
            {
              Next: 'ProposeRepair',
              StringEquals: 'repair',
              Variable: '$.request.entry',
            },
            {
              Next: 'GenerateReport',
              StringEquals: 'report',
              Variable: '$.request.entry',
            },
          ],
          Default: 'ImportSource',
        },
        ImportSource: this.ecsPhase(
          {
            key: 'import_source',
            next: 'AnalyzeIntent',
            phase: 'import_source',
            timeout: Duration.minutes(15),
            workerNetwork: 'sandbox',
          },
          phaseContext,
        ),
        AnalyzeIntent: this.ecsPhase(
          {
            key: 'analyze_intent',
            next: 'MapRepository',
            phase: 'analyze_intent',
            timeout: Duration.minutes(10),
            workerNetwork: 'agent',
          },
          phaseContext,
        ),
        MapRepository: this.ecsPhase(
          {
            key: 'map_repository',
            next: 'AcquireDependencies',
            phase: 'map_repository',
            timeout: Duration.minutes(10),
            workerNetwork: 'agent',
          },
          phaseContext,
        ),
        AcquireDependencies: this.ecsPhase(
          {
            key: 'acquire_dependencies',
            next: 'PrepareOfflineDependencies',
            phase: 'acquire_dependency_bundle',
            timeout: Duration.minutes(20),
            workerNetwork: 'acquisition',
          },
          phaseContext,
        ),
        PrepareOfflineDependencies: this.ecsPhase(
          {
            key: 'prepare_offline_dependencies',
            next: 'BuildVerificationPlan',
            phase: 'prepare_offline_dependencies',
            timeout: Duration.minutes(20),
            workerNetwork: 'sandbox',
          },
          phaseContext,
        ),
        BuildVerificationPlan: this.ecsPhase(
          {
            key: 'build_plan',
            next: 'RunBaselineTests',
            phase: 'build_verification_plan',
            timeout: Duration.minutes(10),
            workerNetwork: 'agent',
          },
          phaseContext,
        ),
        RunBaselineTests: this.ecsPhase(
          {
            key: 'baseline_tests',
            next: 'GenerateAcceptanceTests',
            phase: 'run_baseline_tests',
            timeout: Duration.minutes(30),
            workerNetwork: 'sandbox',
          },
          phaseContext,
        ),
        GenerateAcceptanceTests: this.ecsPhase(
          {
            key: 'generate_tests',
            next: 'RunGeneratedTests',
            phase: 'generate_acceptance_tests',
            timeout: Duration.minutes(10),
            workerNetwork: 'agent',
          },
          phaseContext,
        ),
        RunGeneratedTests: this.ecsPhase(
          {
            key: 'generated_tests',
            next: 'EvaluateEvidence',
            phase: 'run_generated_tests',
            timeout: Duration.minutes(30),
            workerNetwork: 'sandbox',
          },
          phaseContext,
        ),
        EvaluateEvidence: this.ecsPhase(
          {
            key: 'evaluate_evidence',
            next: 'RepairDecision',
            phase: 'evaluate_evidence',
            timeout: Duration.minutes(10),
            workerNetwork: 'agent',
          },
          phaseContext,
        ),
        RepairDecision: {
          Type: 'Choice',
          Choices: [
            {
              BooleanEquals: true,
              Next: 'ProposeRepair',
              Variable: '$.request.fix.propose',
            },
          ],
          Default: 'GenerateReport',
        },
        ProposeRepair: this.ecsPhase(
          {
            key: 'propose_repair',
            next: 'AwaitRepairApproval',
            phase: 'propose_repair',
            timeout: Duration.minutes(15),
            workerNetwork: 'agent',
          },
          phaseContext,
        ),
        AwaitRepairApproval: {
          Type: 'Task',
          Resource: 'arn:aws:states:::ecs:runTask.waitForTaskToken',
          Parameters: {
            Cluster: cluster.clusterArn,
            LaunchType: 'FARGATE',
            NetworkConfiguration: {
              AwsvpcConfiguration: {
                AssignPublicIp: 'DISABLED',
                SecurityGroups: [
                  controlPlaneSecurityGroup.securityGroupId,
                  controlPlaneDatabaseSecurityGroup.securityGroupId,
                ],
                Subnets: vpc.selectSubnets({ subnetGroupName: 'agent-isolated' }).subnetIds,
              },
            },
            Overrides: {
              ContainerOverrides: [
                {
                  Command: ['node', 'dist/register-repair-approval.js'],
                  Environment: [
                    {
                      Name: 'SPECPROOF_APPROVAL_TOKEN',
                      'Value.$': '$$.Task.Token',
                    },
                    { Name: 'SPECPROOF_RUN_ID', 'Value.$': '$.runId' },
                    {
                      Name: 'SPECPROOF_EXPECTED_VERSION',
                      'Value.$': "States.Format('{}', $.request.fix.expectedVersion)",
                    },
                    {
                      Name: 'SPECPROOF_PROPOSAL_REF',
                      'Value.$': '$.phaseRefs.propose_repair.outputRef',
                    },
                  ],
                  Name: CONTROL_PLANE_CONTAINER_NAME,
                },
              ],
            },
            PlatformVersion: 'LATEST',
            PropagateTags: 'TASK_DEFINITION',
            TaskDefinition: controlPlaneTaskDefinition.ref,
          },
          ResultPath: '$.approval',
          Catch: [
            {
              ErrorEquals: ['States.ALL'],
              Next: 'CleanupAfterFailure',
              ResultPath: '$.infrastructureFailure',
            },
          ],
          Next: 'ValidateRepairApproval',
          TimeoutSeconds: Duration.days(7).toSeconds(),
        },
        ValidateRepairApproval: {
          Type: 'Choice',
          Choices: [
            {
              And: [
                { BooleanEquals: true, Variable: '$.approval.approved' },
                {
                  NumericEqualsPath: '$.request.fix.expectedVersion',
                  Variable: '$.approval.expectedVersion',
                },
              ],
              Next: 'ApplyPatch',
            },
          ],
          Default: 'ApprovalRejected',
        },
        ApprovalRejected: {
          Type: 'Pass',
          Result: {
            status: 'cancelled',
            reason: 'repair_not_approved_or_version_stale',
          },
          ResultPath: '$.terminal',
          Next: 'CleanupAfterCancellation',
        },
        ApplyPatch: this.ecsPhase(
          {
            key: 'apply_patch',
            next: 'ReverifyAllTests',
            phase: 'apply_approved_patch',
            timeout: Duration.minutes(10),
            workerNetwork: 'sandbox',
          },
          phaseContext,
        ),
        ReverifyAllTests: this.ecsPhase(
          {
            key: 'reverify',
            next: 'EvaluateReverification',
            phase: 'reverify_all_tests',
            timeout: Duration.minutes(30),
            workerNetwork: 'sandbox',
          },
          phaseContext,
        ),
        EvaluateReverification: this.ecsPhase(
          {
            key: 'evaluate_reverification',
            next: 'GenerateReport',
            phase: 'evaluate_reverification',
            timeout: Duration.minutes(10),
            workerNetwork: 'agent',
          },
          phaseContext,
        ),
        GenerateReport: this.ecsPhase(
          {
            key: 'generate_report',
            next: 'CleanupAfterSuccess',
            phase: 'generate_report',
            timeout: Duration.minutes(10),
            workerNetwork: 'agent',
          },
          phaseContext,
        ),
        CleanupAfterSuccess: this.ecsPhase(
          {
            catchTarget: 'CleanupAfterFailure',
            key: 'cleanup_success',
            next: 'SanitizeSuccessOutput',
            phase: 'cleanup_terminal_workspace',
            timeout: Duration.minutes(5),
            workerNetwork: 'sandbox',
          },
          phaseContext,
        ),
        CleanupAfterCancellation: this.ecsPhase(
          {
            catchTarget: 'CleanupAfterFailure',
            key: 'cleanup_success',
            next: 'SanitizeCancelledOutput',
            phase: 'cleanup_cancelled_workspace',
            timeout: Duration.minutes(5),
            workerNetwork: 'sandbox',
          },
          phaseContext,
        ),
        CleanupAfterFailure: this.ecsPhase(
          {
            catchTarget: 'WorkflowFailed',
            key: 'cleanup_failure',
            next: 'WorkflowFailed',
            phase: 'cleanup_failed_workspace',
            timeout: Duration.minutes(5),
            workerNetwork: 'sandbox',
          },
          phaseContext,
        ),
        SanitizeSuccessOutput: {
          Type: 'Pass',
          Parameters: {
            'reportRef.$': '$.phaseRefs.generate_report.outputRef',
            'runId.$': '$.runId',
            status: 'succeeded',
          },
          Next: 'WorkflowSucceeded',
        },
        SanitizeCancelledOutput: {
          Type: 'Pass',
          Parameters: {
            'runId.$': '$.runId',
            'status.$': '$.terminal.status',
            'reason.$': '$.terminal.reason',
          },
          Next: 'WorkflowSucceeded',
        },
        WorkflowSucceeded: {
          Type: 'Succeed',
        },
        WorkflowFailed: {
          Type: 'Fail',
          Error: 'SpecProof.InfrastructurePhaseFailed',
          Cause:
            'A bounded worker or AWS integration failed. This is a workflow/system failure and must never be converted into a requirement failure.',
        },
      },
      TimeoutSeconds: Duration.days(8).toSeconds(),
    };

    const stateMachine = new sfn.StateMachine(this, 'VerificationStateMachine', {
      definitionBody: sfn.DefinitionBody.fromString(this.toJsonString(definition)),
      logs: {
        destination: workflowLogGroup,
        includeExecutionData: false,
        level: sfn.LogLevel.ALL,
      },
      role: workflowRole,
      stateMachineName: 'specproof-verification-production',
      stateMachineType: sfn.StateMachineType.STANDARD,
      timeout: Duration.days(8),
      tracingEnabled: true,
    });
    stateMachine.node.addDependency(
      sandboxTaskDefinition,
      agentTaskDefinition,
      acquisitionTaskDefinition,
      controlPlaneTaskDefinition,
    );

    controlPlaneTaskRole.addToPolicy(
      new iam.PolicyStatement({
        actions: ['states:StartExecution'],
        resources: [stateMachine.stateMachineArn],
      }),
    );
    controlPlaneTaskRole.addToPolicy(
      new iam.PolicyStatement({
        actions: ['states:DescribeExecution', 'states:GetExecutionHistory', 'states:StopExecution'],
        resources: [
          this.formatArn({
            arnFormat: ArnFormat.COLON_RESOURCE_NAME,
            service: 'states',
            resource: 'execution',
            resourceName: 'specproof-verification-production:*',
          }),
        ],
      }),
    );
    controlPlaneTaskRole.addToPolicy(
      new iam.PolicyStatement({
        actions: ['states:SendTaskFailure', 'states:SendTaskSuccess'],
        resources: ['*'],
      }),
    );

    const controlPlaneLoadBalancer = new elbv2.ApplicationLoadBalancer(
      this,
      'ControlPlaneLoadBalancer',
      {
        internetFacing: true,
        securityGroup: albSecurityGroup,
        vpc,
        vpcSubnets: { subnetGroupName: 'public-egress' },
      },
    );
    controlPlaneLoadBalancer.setAttribute('deletion_protection.enabled', 'true');
    controlPlaneLoadBalancer.logAccessLogs(accessLogBucket, 'alb');

    const controlPlaneTargetGroup = new elbv2.ApplicationTargetGroup(
      this,
      'ControlPlaneTargetGroup',
      {
        deregistrationDelay: Duration.seconds(30),
        healthCheck: {
          enabled: true,
          healthyHttpCodes: '200',
          interval: Duration.seconds(30),
          path: '/api/health',
          timeout: Duration.seconds(5),
        },
        port: 3000,
        protocol: elbv2.ApplicationProtocol.HTTP,
        targetType: elbv2.TargetType.IP,
        vpc,
      },
    );

    controlPlaneLoadBalancer.addListener('HttpsListener', {
      certificates: [
        acm.Certificate.fromCertificateArn(
          this,
          'ControlPlaneCertificate',
          certificateArn.valueAsString,
        ),
      ],
      defaultTargetGroups: [controlPlaneTargetGroup],
      port: 443,
      protocol: elbv2.ApplicationProtocol.HTTPS,
      sslPolicy: elbv2.SslPolicy.RECOMMENDED_TLS,
    });
    controlPlaneLoadBalancer.addRedirect({
      sourcePort: 80,
      sourceProtocol: elbv2.ApplicationProtocol.HTTP,
      targetPort: 443,
      targetProtocol: elbv2.ApplicationProtocol.HTTPS,
    });

    const controlPlaneService = new ecs.CfnService(this, 'ControlPlaneService', {
      cluster: cluster.clusterArn,
      deploymentConfiguration: {
        deploymentCircuitBreaker: { enable: true, rollback: true },
        maximumPercent: 200,
        minimumHealthyPercent: 100,
      },
      desiredCount: 2,
      enableEcsManagedTags: true,
      healthCheckGracePeriodSeconds: 60,
      launchType: 'FARGATE',
      loadBalancers: [
        {
          containerName: CONTROL_PLANE_CONTAINER_NAME,
          containerPort: 3000,
          targetGroupArn: controlPlaneTargetGroup.targetGroupArn,
        },
      ],
      networkConfiguration: {
        awsvpcConfiguration: {
          assignPublicIp: 'DISABLED',
          securityGroups: [
            controlPlaneSecurityGroup.securityGroupId,
            controlPlaneDatabaseSecurityGroup.securityGroupId,
          ],
          subnets: vpc.selectSubnets({ subnetGroupName: 'agent-isolated' }).subnetIds,
        },
      },
      serviceName: 'specproof-control-plane',
      taskDefinition: controlPlaneTaskDefinition.ref,
    });
    controlPlaneService.addDependency(controlPlaneTaskDefinition);
    controlPlaneService.addDependency(proxyService);

    const cancellationCleanupRole = new iam.Role(this, 'CancellationCleanupRole', {
      assumedBy: new iam.ServicePrincipal('events.amazonaws.com'),
      description:
        'Launches only the BFF cleanup entrypoint when the Standard workflow is externally aborted or times out.',
    });
    cancellationCleanupRole.addToPolicy(
      new iam.PolicyStatement({
        actions: ['ecs:RunTask'],
        resources: [controlPlaneTaskDefinition.ref],
        conditions: { ArnEquals: { 'ecs:cluster': cluster.clusterArn } },
      }),
    );
    cancellationCleanupRole.addToPolicy(
      new iam.PolicyStatement({
        actions: ['iam:PassRole'],
        resources: [controlPlaneExecutionRole.roleArn, controlPlaneTaskRole.roleArn],
        conditions: {
          StringEquals: { 'iam:PassedToService': 'ecs-tasks.amazonaws.com' },
        },
      }),
    );

    const cancellationCleanupRule = new events.CfnRule(this, 'CancellationCleanupRule', {
      description:
        'Runs deterministic workspace/artifact cleanup when StopExecution or a workflow timeout bypasses ASL catch paths.',
      eventPattern: {
        source: ['aws.states'],
        'detail-type': ['Step Functions Execution Status Change'],
        detail: {
          stateMachineArn: [stateMachine.stateMachineArn],
          status: ['ABORTED', 'TIMED_OUT'],
        },
      },
      state: 'ENABLED',
      targets: [
        {
          arn: cluster.clusterArn,
          ecsParameters: {
            enableEcsManagedTags: true,
            enableExecuteCommand: false,
            launchType: 'FARGATE',
            networkConfiguration: {
              awsVpcConfiguration: {
                assignPublicIp: 'DISABLED',
                securityGroups: [
                  controlPlaneSecurityGroup.securityGroupId,
                  controlPlaneDatabaseSecurityGroup.securityGroupId,
                ],
                subnets: vpc.selectSubnets({ subnetGroupName: 'agent-isolated' }).subnetIds,
              },
            },
            platformVersion: 'LATEST',
            taskCount: 1,
            taskDefinitionArn: controlPlaneTaskDefinition.ref,
          },
          id: 'cleanup-control-plane-task',
          inputTransformer: {
            inputPathsMap: {
              executionArn: '$.detail.executionArn',
              executionStatus: '$.detail.status',
            },
            inputTemplate:
              '{"containerOverrides":[{"name":"specproof-control-plane","command":["node","dist/cleanup-cancelled-run.js"],"environment":[{"name":"SPECPROOF_EXECUTION_ARN","value":"<executionArn>"},{"name":"SPECPROOF_EXECUTION_STATUS","value":"<executionStatus>"}]}]}',
          },
          roleArn: cancellationCleanupRole.roleArn,
        },
      ],
    });
    cancellationCleanupRule.addDependency(controlPlaneTaskDefinition);

    const alertTopic = new sns.Topic(this, 'OperationsAlertTopic', {
      displayName: 'SpecProof production operations alerts',
      masterKey: monitoringKey,
      topicName: 'specproof-production-alerts',
    });

    const hasNotificationEmail = new CfnCondition(this, 'HasOperationsNotificationEmail', {
      expression: Fn.conditionNot(
        Fn.conditionEquals(operationsNotificationEmail.valueAsString, ''),
      ),
    });
    const notificationSubscription = new sns.CfnSubscription(this, 'OperationsEmailSubscription', {
      endpoint: operationsNotificationEmail.valueAsString,
      protocol: 'email',
      topicArn: alertTopic.topicArn,
    });
    notificationSubscription.cfnOptions.condition = hasNotificationEmail;

    const operationsMetric = (
      metricName: string,
      period: Duration,
      statistic: string,
    ): cloudwatch.Metric =>
      new cloudwatch.Metric({
        metricName,
        namespace: 'SpecProof/Operations',
        period,
        statistic,
      });

    const alarms: cloudwatch.Alarm[] = [
      new cloudwatch.Alarm(this, 'WorkflowFailureAlarm', {
        alarmDescription: 'A SpecProof verification workflow entered the failed terminal state.',
        evaluationPeriods: 1,
        metric: stateMachine.metricFailed({ period: Duration.minutes(5), statistic: 'Sum' }),
        threshold: 1,
        treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
      }),
      new cloudwatch.Alarm(this, 'WorkflowTimeoutAlarm', {
        alarmDescription: 'A SpecProof verification workflow exceeded its bounded runtime.',
        evaluationPeriods: 1,
        metric: stateMachine.metricTimedOut({ period: Duration.minutes(5), statistic: 'Sum' }),
        threshold: 1,
        treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
      }),
      new cloudwatch.Alarm(this, 'DatabaseCpuAlarm', {
        alarmDescription: 'SpecProof PostgreSQL CPU utilization is above 80 percent.',
        evaluationPeriods: 3,
        metric: database.metricCPUUtilization({
          period: Duration.minutes(5),
          statistic: 'Average',
        }),
        threshold: 80,
        treatMissingData: cloudwatch.TreatMissingData.BREACHING,
      }),
      new cloudwatch.Alarm(this, 'DatabaseStorageAlarm', {
        alarmDescription: 'SpecProof PostgreSQL has less than 20 GiB of free storage.',
        comparisonOperator: cloudwatch.ComparisonOperator.LESS_THAN_THRESHOLD,
        evaluationPeriods: 1,
        metric: database.metricFreeStorageSpace({
          period: Duration.minutes(5),
          statistic: 'Minimum',
        }),
        threshold: 20 * 1024 * 1024 * 1024,
        treatMissingData: cloudwatch.TreatMissingData.BREACHING,
      }),
      new cloudwatch.Alarm(this, 'SandboxCleanupFailureAlarm', {
        alarmDescription: 'A terminal workflow could not destroy its disposable workspace.',
        evaluationPeriods: 1,
        metric: operationsMetric('SandboxCleanupFailures', Duration.minutes(5), 'Sum'),
        threshold: 1,
        treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
      }),
      new cloudwatch.Alarm(this, 'FargateCapacityAlarm', {
        alarmDescription: 'Fargate capacity prevented a bounded SpecProof phase from starting.',
        evaluationPeriods: 1,
        metric: operationsMetric('FargateCapacityShortfalls', Duration.minutes(5), 'Sum'),
        threshold: 1,
        treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
      }),
      new cloudwatch.Alarm(this, 'DailyModelCostAlarm', {
        alarmDescription: 'Estimated daily model spend crossed the configured limit.',
        evaluationPeriods: 1,
        metric: operationsMetric('ModelCostUsd', Duration.days(1), 'Sum'),
        threshold: dailyModelCostAlarmUsd.valueAsNumber,
        treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
      }),
      new cloudwatch.Alarm(this, 'RunEventLagAlarm', {
        alarmDescription: 'Append-only run events are too far behind authoritative workflow state.',
        comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_THRESHOLD,
        evaluationPeriods: 2,
        metric: operationsMetric('RunEventLagSeconds', Duration.minutes(1), 'Maximum'),
        threshold: 30,
        treatMissingData: cloudwatch.TreatMissingData.BREACHING,
      }),
      new cloudwatch.Alarm(this, 'FalsePassIncidentAlarm', {
        alarmDescription: 'A confirmed false-pass incident was recorded.',
        evaluationPeriods: 1,
        metric: operationsMetric('FalsePassIncidents', Duration.minutes(5), 'Sum'),
        threshold: 1,
        treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
      }),
      new cloudwatch.Alarm(this, 'PrPublicationErrorAlarm', {
        alarmDescription: 'A verified PR publication attempt failed.',
        evaluationPeriods: 1,
        metric: operationsMetric('PrPublicationErrors', Duration.minutes(5), 'Sum'),
        threshold: 1,
        treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
      }),
      new cloudwatch.Alarm(this, 'RetentionDeletionFailureAlarm', {
        alarmDescription: 'Artifact retention or deletion processing failed.',
        evaluationPeriods: 1,
        metric: operationsMetric('RetentionDeletionFailures', Duration.minutes(15), 'Sum'),
        threshold: 1,
        treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
      }),
    ];

    for (const alarm of alarms) {
      alarm.addAlarmAction(new cloudwatchActions.SnsAction(alertTopic));
    }

    new CfnOutput(this, 'ArtifactBucketName', {
      description:
        'Transient encrypted source, logs, dependency cache, generated tests, and patches.',
      value: artifactBucket.bucketName,
    });
    new CfnOutput(this, 'ReportBucketName', {
      description: 'Object-locked encrypted immutable reports and signed evidence bundles.',
      value: reportBucket.bucketName,
    });
    new CfnOutput(this, 'VpcId', { value: vpc.vpcId });
    new CfnOutput(this, 'SandboxSubnetIds', {
      description:
        'Private isolated subnets with no default route; use for all repository execution.',
      value: phaseContext.sandboxSubnetIds.join(','),
    });
    new CfnOutput(this, 'AgentSubnetIds', {
      description:
        'Private isolated subnets whose only public path is the domain-allowlisted proxy; public IP assignment stays disabled.',
      value: phaseContext.agentSubnetIds.join(','),
    });
    new CfnOutput(this, 'WorkerClusterArn', { value: cluster.clusterArn });
    new CfnOutput(this, 'SandboxTaskDefinitionArn', { value: sandboxTaskDefinition.ref });
    new CfnOutput(this, 'AgentTaskDefinitionArn', { value: agentTaskDefinition.ref });
    new CfnOutput(this, 'DependencyAcquisitionTaskDefinitionArn', {
      value: acquisitionTaskDefinition.ref,
    });
    new CfnOutput(this, 'ControlPlaneUrl', {
      description: 'Public HTTPS endpoint for the Next.js BFF/control plane.',
      value: `https://${controlPlaneLoadBalancer.loadBalancerDnsName}`,
    });
    new CfnOutput(this, 'EgressFirewallArn', { value: egressFirewall.attrFirewallArn });
    new CfnOutput(this, 'VerificationStateMachineArn', { value: stateMachine.stateMachineArn });
    new CfnOutput(this, 'DatabaseEndpoint', { value: database.dbInstanceEndpointAddress });
    new CfnOutput(this, 'DatabaseSecretArn', { value: database.secret.secretArn });
    new CfnOutput(this, 'ControlPlaneDatabaseSecurityGroupId', {
      description: 'Attach to the BFF/API in addition to its normal application security group.',
      value: controlPlaneDatabaseSecurityGroup.securityGroupId,
    });
    new CfnOutput(this, 'OperationsAlertTopicArn', { value: alertTopic.topicArn });
  }

  private ecsPhase(phase: PhaseDefinition, context: EcsPhaseContext): Record<string, unknown> {
    const profile =
      phase.workerNetwork === 'agent'
        ? {
            containerName: AGENT_CONTAINER_NAME,
            securityGroup: context.agentSecurityGroup,
            subnetIds: context.agentSubnetIds,
            taskDefinitionArn: context.agentTaskDefinitionArn,
          }
        : phase.workerNetwork === 'acquisition'
          ? {
              containerName: ACQUISITION_CONTAINER_NAME,
              securityGroup: context.acquisitionSecurityGroup,
              subnetIds: context.acquisitionSubnetIds,
              taskDefinitionArn: context.acquisitionTaskDefinitionArn,
            }
          : {
              containerName: SANDBOX_CONTAINER_NAME,
              securityGroup: context.sandboxSecurityGroup,
              subnetIds: context.sandboxSubnetIds,
              taskDefinitionArn: context.sandboxTaskDefinitionArn,
            };
    const phaseEnvironment: Array<Record<string, string>> = [
      { Name: 'SPECPROOF_PHASE', Value: phase.phase },
      { Name: 'SPECPROOF_RUN_ID', 'Value.$': '$.runId' },
      {
        Name: 'SPECPROOF_INPUT_REF',
        'Value.$': `$.phaseRefs.${phase.key}.inputRef`,
      },
      {
        Name: 'SPECPROOF_OUTPUT_REF',
        'Value.$': `$.phaseRefs.${phase.key}.outputRef`,
      },
    ];
    if (phase.workerNetwork === 'sandbox') {
      phaseEnvironment.push({ Name: 'SPECPROOF_NETWORK_MODE', Value: 'offline' });
    }

    return {
      Type: 'Task',
      Resource: 'arn:aws:states:::ecs:runTask.sync',
      Parameters: {
        Cluster: context.clusterArn,
        LaunchType: 'FARGATE',
        NetworkConfiguration: {
          AwsvpcConfiguration: {
            AssignPublicIp: 'DISABLED',
            SecurityGroups: [profile.securityGroup.securityGroupId],
            Subnets: profile.subnetIds,
          },
        },
        Overrides: {
          ContainerOverrides: [
            {
              Environment: phaseEnvironment,
              Name: profile.containerName,
            },
          ],
        },
        PlatformVersion: 'LATEST',
        PropagateTags: 'TASK_DEFINITION',
        TaskDefinition: profile.taskDefinitionArn,
      },
      ResultPath: null,
      Retry: [
        {
          BackoffRate: 2,
          ErrorEquals: ['ECS.AmazonECSException', 'ECS.ECSException'],
          IntervalSeconds: 5,
          MaxAttempts: 2,
        },
      ],
      Catch: [
        {
          ErrorEquals: ['States.ALL'],
          Next: phase.catchTarget ?? 'CleanupAfterFailure',
          ResultPath: '$.infrastructureFailure',
        },
      ],
      Next: phase.next,
      TimeoutSeconds: phase.timeout.toSeconds(),
    };
  }
}
