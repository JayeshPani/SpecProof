import { createHash } from 'node:crypto';

import {
  SourceDescriptorSchema,
  type ArtifactReference,
  type SourceDescriptor,
} from '@specproof/contracts';

export * from './github.js';

export const DEFAULT_ARCHIVE_LIMITS = Object.freeze({
  maxCompressedBytes: 500 * 1024 * 1024,
  maxExtractedBytes: 2 * 1024 * 1024 * 1024,
  maxFiles: 50_000,
  maxEntryExpansionRatio: 200,
});

export interface ArchiveLimits {
  readonly maxCompressedBytes: number;
  readonly maxExtractedBytes: number;
  readonly maxFiles: number;
  readonly maxEntryExpansionRatio: number;
}

export interface ArchiveEntry {
  readonly path: string;
  readonly kind: 'file' | 'directory' | 'symlink' | 'hardlink';
  readonly compressedSize: number;
  readonly uncompressedSize: number;
  readonly linkTarget?: string;
}

export interface ValidatedArchiveSummary {
  readonly compressedBytes: number;
  readonly extractedBytes: number;
  readonly fileCount: number;
}

function validateArchivePath(value: string): void {
  if (!value || value.includes('\0'))
    throw new Error('Archive paths must be non-empty and NUL-free');
  const normalized = value.replaceAll('\\', '/');
  if (normalized.startsWith('/') || /^[a-zA-Z]:\//.test(normalized)) {
    throw new Error(`Absolute archive path rejected: ${value}`);
  }
  if (normalized.split('/').includes('..')) {
    throw new Error(`Archive parent traversal rejected: ${value}`);
  }
  if (normalized.split('/').some((segment) => segment.length > 255)) {
    throw new Error(`Archive path segment exceeds 255 characters: ${value}`);
  }
}

export function validateArchiveManifest(
  entries: readonly ArchiveEntry[],
  limits: ArchiveLimits = DEFAULT_ARCHIVE_LIMITS,
): ValidatedArchiveSummary {
  let compressedBytes = 0;
  let extractedBytes = 0;
  let fileCount = 0;

  for (const entry of entries) {
    validateArchivePath(entry.path);
    if (!Number.isSafeInteger(entry.compressedSize) || entry.compressedSize < 0) {
      throw new Error(`Invalid compressed size for ${entry.path}`);
    }
    if (!Number.isSafeInteger(entry.uncompressedSize) || entry.uncompressedSize < 0) {
      throw new Error(`Invalid extracted size for ${entry.path}`);
    }
    if (entry.kind === 'symlink' || entry.kind === 'hardlink') {
      throw new Error(`Archive link entries are unsupported in v1: ${entry.path}`);
    }
    if (entry.kind === 'file') {
      fileCount += 1;
      const ratio =
        entry.compressedSize === 0
          ? entry.uncompressedSize === 0
            ? 1
            : Number.POSITIVE_INFINITY
          : entry.uncompressedSize / entry.compressedSize;
      if (ratio > limits.maxEntryExpansionRatio) {
        throw new Error(`Archive expansion ratio exceeded for ${entry.path}`);
      }
    }
    compressedBytes += entry.compressedSize;
    extractedBytes += entry.uncompressedSize;
    if (compressedBytes > limits.maxCompressedBytes) {
      throw new Error('Archive exceeds the 500 MB compressed limit');
    }
    if (extractedBytes > limits.maxExtractedBytes) {
      throw new Error('Archive exceeds the 2 GB extracted limit');
    }
    if (fileCount > limits.maxFiles) {
      throw new Error('Archive exceeds the file count limit');
    }
  }

  return { compressedBytes, extractedBytes, fileCount };
}

export function sha256ArchiveBytes(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

export interface GitHubDescriptorInput {
  readonly repository: string;
  readonly branch: string;
  readonly commitSha: string;
  readonly bundle: ArtifactReference;
}

export function createGitHubDescriptor(input: GitHubDescriptorInput): SourceDescriptor {
  return SourceDescriptorSchema.parse({ kind: 'github', ...input });
}

export interface ZipDescriptorInput {
  readonly fileName: string;
  readonly bytes: Uint8Array;
  readonly bundle: ArtifactReference;
}

export function createZipDescriptor(input: ZipDescriptorInput): SourceDescriptor {
  const zipDigest = sha256ArchiveBytes(input.bytes);
  if (input.bundle.sha256 !== zipDigest) {
    throw new Error('ZIP byte digest does not match the immutable source artifact digest');
  }
  return SourceDescriptorSchema.parse({
    kind: 'zip',
    fileName: input.fileName,
    zipDigest,
    bundle: input.bundle,
  });
}

export interface DemoDescriptorInput extends GitHubDescriptorInput {
  readonly demoId: string;
}

export function createDemoDescriptor(input: DemoDescriptorInput): SourceDescriptor {
  return SourceDescriptorSchema.parse({ kind: 'demo', ...input });
}
