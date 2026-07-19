import type { ArtifactReference } from '@specproof/contracts';
import { describe, expect, it } from 'vitest';

import {
  DEFAULT_ARCHIVE_LIMITS,
  createGitHubDescriptor,
  createZipDescriptor,
  sha256ArchiveBytes,
  validateArchiveManifest,
} from '../src/index.js';

const bundle = (sha256 = 'a'.repeat(64)): ArtifactReference => ({
  artifactId: 'source-1',
  kind: 'source',
  bucket: 'specproof-artifacts',
  key: 'projects/p1/source.zip',
  sha256,
  sizeBytes: 100,
  mediaType: 'application/zip',
});

describe('immutable source ingestion', () => {
  it('accepts a bounded regular-file archive manifest', () => {
    expect(
      validateArchiveManifest([
        { path: 'app/auth.py', kind: 'file', compressedSize: 40, uncompressedSize: 100 },
        { path: 'tests/test_auth.py', kind: 'file', compressedSize: 60, uncompressedSize: 150 },
      ]),
    ).toEqual({ compressedBytes: 100, extractedBytes: 250, fileCount: 2 });
    expect(DEFAULT_ARCHIVE_LIMITS).toMatchObject({
      maxCompressedBytes: 500 * 1024 * 1024,
      maxExtractedBytes: 2 * 1024 * 1024 * 1024,
      maxFiles: 50_000,
    });
  });

  it.each([
    ['/etc/passwd', 'absolute'],
    ['../outside', 'parent'],
    ['app/../../outside', 'parent'],
    ['C:\\outside\\file.txt', 'absolute'],
  ])('rejects %s archive paths', (path) => {
    expect(() =>
      validateArchiveManifest([{ path, kind: 'file', compressedSize: 1, uncompressedSize: 1 }]),
    ).toThrow(new RegExp(path.includes('..') ? 'parent' : 'absolute', 'i'));
  });

  it('rejects links, expansion bombs, excessive files and oversized inputs', () => {
    expect(() =>
      validateArchiveManifest([
        {
          path: 'app/link',
          kind: 'symlink',
          linkTarget: '../../secret',
          compressedSize: 1,
          uncompressedSize: 1,
        },
      ]),
    ).toThrow(/link/i);
    expect(() =>
      validateArchiveManifest([
        { path: 'bomb.bin', kind: 'file', compressedSize: 1, uncompressedSize: 10_000 },
      ]),
    ).toThrow(/expansion/i);
    expect(() =>
      validateArchiveManifest(
        [{ path: 'a', kind: 'file', compressedSize: 1, uncompressedSize: 1 }],
        { ...DEFAULT_ARCHIVE_LIMITS, maxFiles: 0 },
      ),
    ).toThrow(/file count/i);
  });

  it('pins GitHub to a full commit and ZIP sources to their byte digest', () => {
    const github = createGitHubDescriptor({
      repository: 'jayesh/sample-auth-app',
      branch: 'feature/password-reset',
      commitSha: 'a'.repeat(40),
      bundle: bundle(),
    });
    expect(github).toMatchObject({ kind: 'github', commitSha: 'a'.repeat(40) });

    const bytes = new TextEncoder().encode('immutable zip bytes');
    const digest = sha256ArchiveBytes(bytes);
    expect(
      createZipDescriptor({ fileName: 'sample.zip', bytes, bundle: bundle(digest) }),
    ).toMatchObject({ kind: 'zip', zipDigest: digest });
    expect(() =>
      createZipDescriptor({ fileName: 'sample.zip', bytes, bundle: bundle('b'.repeat(64)) }),
    ).toThrow(/digest/i);
  });
});
