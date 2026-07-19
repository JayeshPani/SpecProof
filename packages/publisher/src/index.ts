import {
  PublicationRequestSchema,
  type PublicationRequest,
  type SourceKind,
} from '@specproof/contracts';

export interface ExistingPublication {
  readonly idempotencyKey: string;
  readonly publicationId: string;
  readonly pullRequestUrl: string;
}

export interface PublicationGuardInput {
  readonly request: PublicationRequest;
  readonly userConfirmed: boolean;
  readonly sourceKind: SourceKind;
  readonly selectedRepository: string;
  readonly verifiedRepository: string;
  readonly selectedSourceConnectionId: string;
  readonly verifiedSourceConnectionId: string;
  readonly verifiedSourceSha: string;
  readonly reverifiedSourceSha?: string;
  readonly existing?: ExistingPublication;
}

export type PublicationDecision =
  | { readonly action: 'create'; readonly idempotencyKey: string }
  | { readonly action: 'reuse'; readonly pullRequestUrl: string };

export function assessPublication(input: PublicationGuardInput): PublicationDecision {
  const request = PublicationRequestSchema.parse(input.request);
  if (!input.userConfirmed) throw new Error('Explicit publication confirmation is required');
  if (input.sourceKind !== 'github')
    throw new Error('Only a GitHub source can create a pull request');
  if (
    input.selectedSourceConnectionId !== input.verifiedSourceConnectionId ||
    input.selectedRepository !== input.verifiedRepository ||
    input.selectedRepository !== request.publication.repository
  ) {
    throw new Error(
      'Publication must use the exact GitHub repository connection that was verified',
    );
  }
  if (request.publication.proposedBranch === request.publication.baseBranch) {
    throw new Error('Verified publication cannot write directly to the base branch');
  }

  if (request.driftState.status === 'clear') {
    if (
      input.verifiedSourceSha !== request.publication.checkedBaseSha ||
      input.verifiedSourceSha !== request.publication.currentBaseSha
    ) {
      throw new Error('The current base SHA does not match the verified source');
    }
  } else {
    if (
      !input.reverifiedSourceSha ||
      input.reverifiedSourceSha !== request.publication.currentBaseSha
    ) {
      throw new Error('Resolved drift requires a full reverification at the current base SHA');
    }
  }

  if (input.existing) {
    if (
      input.existing.idempotencyKey !== request.idempotencyKey ||
      input.existing.publicationId !== request.publication.id
    ) {
      throw new Error('Idempotency key is already associated with another publication');
    }
    return { action: 'reuse', pullRequestUrl: input.existing.pullRequestUrl };
  }

  return { action: 'create', idempotencyKey: request.idempotencyKey };
}
