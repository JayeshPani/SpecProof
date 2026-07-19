import { z } from 'zod';

import { EntityIdSchema } from './schemas.js';

export const authorizationPermissions = ['read', 'write', 'publish'] as const;
export const AuthorizationPermissionSchema = z.enum(authorizationPermissions);
export type AuthorizationPermission = z.infer<typeof AuthorizationPermissionSchema>;

export const AuthorizationContextSchema = z
  .object({
    userId: EntityIdSchema,
    projectId: EntityIdSchema,
    permissions: z.array(AuthorizationPermissionSchema).min(1),
  })
  .strict();
export type AuthorizationContext = z.infer<typeof AuthorizationContextSchema>;

export const MutationRequestEnvelopeSchema = z
  .object({
    authorization: AuthorizationContextSchema,
    idempotencyKey: z.string().trim().min(1).max(255),
    expectedVersion: z.number().int().nonnegative(),
  })
  .strict();
export type MutationRequestEnvelope = z.infer<typeof MutationRequestEnvelopeSchema>;

export type MutationRequest<TPayload> = MutationRequestEnvelope & {
  readonly payload: TPayload;
};
