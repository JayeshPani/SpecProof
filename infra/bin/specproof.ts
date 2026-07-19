#!/usr/bin/env node
import * as cdk from 'aws-cdk-lib';
import { SpecProofStack } from '../lib/specproof-stack';

const app = new cdk.App();

new SpecProofStack(app, 'SpecProofProduction', {
  description:
    'SpecProof durable workflow, encrypted evidence stores, PostgreSQL, and isolated Fargate execution boundary',
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: process.env.CDK_DEFAULT_REGION,
  },
});

app.synth();
