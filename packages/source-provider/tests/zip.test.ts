import { createHash } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import {
  DEFAULT_ARCHIVE_LIMITS,
  DEFAULT_ZIP_UPLOAD_TTL_MS,
  ZipSourceProviderError,
  createZipSourceProvider,
  validateZipCentralDirectory,
  type ArchiveLimits,
  type MultipartCompletionPart,
  type ZipMultipartStorage,
  type ZipUploadClaim,
  type ZipUploadInspection,
  type ZipUploadSession,
  type ZipUploadSessionStore,
} from '../src/index.js';

interface ZipFixtureEntry {
  readonly name: string;
  readonly localName?: string;
  readonly data?: string;
  readonly flags?: number;
  readonly localFlags?: number;
  readonly compressedSize?: number;
  readonly uncompressedSize?: number;
  readonly unixMode?: number;
  readonly localOffset?: number;
  readonly localSignature?: number;
  readonly dataDescriptor?: 'signature' | 'no-signature' | 'missing';
  readonly descriptorCompressedSize?: number;
}

function u16(value: number): Uint8Array {
  const bytes = new Uint8Array(2);
  new DataView(bytes.buffer).setUint16(0, value, true);
  return bytes;
}

function u32(value: number): Uint8Array {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setUint32(0, value >>> 0, true);
  return bytes;
}

function concat(...values: readonly Uint8Array[]): Uint8Array {
  const size = values.reduce((total, value) => total + value.byteLength, 0);
  const result = new Uint8Array(size);
  let offset = 0;
  for (const value of values) {
    result.set(value, offset);
    offset += value.byteLength;
  }
  return result;
}

function buildZip(entries: readonly ZipFixtureEntry[], comment = ''): Uint8Array {
  const encoder = new TextEncoder();
  const locals: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  let localOffset = 0;

  for (const entry of entries) {
    const name = encoder.encode(entry.name);
    const localName = encoder.encode(entry.localName ?? entry.name);
    const data = encoder.encode(entry.data ?? 'x');
    const compressedSize = entry.compressedSize ?? data.byteLength;
    const uncompressedSize = entry.uncompressedSize ?? data.byteLength;
    const flags = (entry.flags ?? 0) | 0x0800;
    const localFlags = entry.localFlags ?? flags;
    const usesDataDescriptor = (localFlags & 0x0008) !== 0;
    const descriptorMode = entry.dataDescriptor ?? 'signature';
    const descriptor =
      usesDataDescriptor && descriptorMode !== 'missing'
        ? concat(
            ...(descriptorMode === 'signature' ? [u32(0x08074b50)] : []),
            u32(0),
            u32(entry.descriptorCompressedSize ?? compressedSize),
            u32(uncompressedSize),
          )
        : new Uint8Array();
    const localHeader = concat(
      u32(entry.localSignature ?? 0x04034b50),
      u16(20),
      u16(localFlags),
      u16(0),
      u16(0),
      u16(0),
      u32(0),
      u32(usesDataDescriptor ? 0 : compressedSize),
      u32(usesDataDescriptor ? 0 : uncompressedSize),
      u16(localName.byteLength),
      u16(0),
      localName,
      data,
      descriptor,
    );
    locals.push(localHeader);
    const mode = entry.unixMode ?? (entry.name.endsWith('/') ? 0o040755 : 0o100644);
    const centralHeader = concat(
      u32(0x02014b50),
      u16((3 << 8) | 20),
      u16(20),
      u16(flags),
      u16(0),
      u16(0),
      u16(0),
      u32(0),
      u32(compressedSize),
      u32(uncompressedSize),
      u16(name.byteLength),
      u16(0),
      u16(0),
      u16(0),
      u16(0),
      u32(mode << 16),
      u32(entry.localOffset ?? localOffset),
      name,
    );
    centrals.push(centralHeader);
    localOffset += localHeader.byteLength;
  }

  const localBytes = concat(...locals);
  const centralBytes = concat(...centrals);
  const commentBytes = encoder.encode(comment);
  const eocd = concat(
    u32(0x06054b50),
    u16(0),
    u16(0),
    u16(entries.length),
    u16(entries.length),
    u32(centralBytes.byteLength),
    u32(localBytes.byteLength),
    u16(commentBytes.byteLength),
    commentBytes,
  );
  return concat(localBytes, centralBytes, eocd);
}

function patchU16(bytes: Uint8Array, offset: number, value: number): Uint8Array {
  const copy = Uint8Array.from(bytes);
  new DataView(copy.buffer).setUint16(offset, value, true);
  return copy;
}

function sha256(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

class MemorySessions implements ZipUploadSessionStore {
  readonly sessions = new Map<string, ZipUploadSession>();
  readonly completed: string[] = [];
  readonly released: string[] = [];
  failNextMark = false;

  async create(session: ZipUploadSession): Promise<void> {
    if (this.sessions.has(session.uploadId)) throw new Error('duplicate upload');
    this.sessions.set(session.uploadId, session);
  }

  async inspect(input: {
    readonly uploadId: string;
    readonly key: string;
    readonly nowMs: number;
  }): Promise<ZipUploadInspection> {
    const session = this.sessions.get(input.uploadId);
    if (!session) return { status: 'not_found' };
    if (session.key !== input.key) return { status: 'key_mismatch' };
    if (session.expiresAtMs <= input.nowMs) return { status: 'expired' };
    if (session.status !== 'initiated') return { status: 'already_consumed' };
    return { status: 'available', session };
  }

  async claim(input: {
    readonly uploadId: string;
    readonly key: string;
    readonly nowMs: number;
  }): Promise<ZipUploadClaim> {
    const inspected = await this.inspect(input);
    if (inspected.status !== 'available') return inspected;
    const session = inspected.session;
    const claimed = { ...session, status: 'claimed' as const };
    this.sessions.set(session.uploadId, claimed);
    return { status: 'claimed', session: claimed };
  }

  async release(uploadId: string): Promise<void> {
    const session = this.sessions.get(uploadId);
    if (!session || session.status !== 'claimed') throw new Error('missing claim');
    this.sessions.set(uploadId, { ...session, status: 'initiated' });
    this.released.push(uploadId);
  }

  async markCompleted(uploadId: string): Promise<void> {
    if (this.failNextMark) {
      this.failNextMark = false;
      throw new Error('temporary session write failure');
    }
    const session = this.sessions.get(uploadId);
    if (!session) throw new Error('missing upload');
    this.sessions.set(uploadId, { ...session, status: 'completed' });
    this.completed.push(uploadId);
  }
}

function createHarness(bytes = buildZip([{ name: 'app/index.ts', data: 'export {}' }])) {
  let nowMs = Date.UTC(2026, 6, 20, 12, 0, 0);
  const sessions = new MemorySessions();
  const storageCalls: Array<{ method: string; input: unknown }> = [];
  const storage: ZipMultipartStorage = {
    async initiateMultipart(input) {
      storageCalls.push({ method: 'initiate', input });
      return {
        storageUploadId: 'storage-upload-1',
        parts: [
          { partNumber: 1, uploadUrl: 'https://upload.invalid/1', expiresAt: input.expiresAt },
        ],
      };
    },
    async completeMultipart(input) {
      storageCalls.push({ method: 'complete', input });
      return { sizeBytes: bytes.byteLength, sha256: sha256(bytes) };
    },
    async readRange(input) {
      storageCalls.push({ method: 'range', input });
      return bytes.slice(input.start, input.endExclusive);
    },
    async readRanges(input) {
      storageCalls.push({ method: 'ranges', input });
      return input.ranges.map(({ start, endExclusive }) => bytes.slice(start, endExclusive));
    },
    async finalizeImmutable(input) {
      storageCalls.push({ method: 'finalize', input });
      return { bucket: 'specproof-source', artifactId: `source-${input.sha256.slice(0, 12)}` };
    },
    async abortMultipart(input) {
      storageCalls.push({ method: 'abort', input });
    },
  };
  const provider = createZipSourceProvider({
    storage,
    sessions,
    clock: () => nowMs,
    idGenerator: () => 'upload-public-1',
  });
  return {
    bytes,
    sessions,
    storage,
    storageCalls,
    provider,
    setNow(value: number) {
      nowMs = value;
    },
  };
}

async function begin(harness: ReturnType<typeof createHarness>) {
  return harness.provider.initiateUpload({
    fileName: 'project.zip',
    mediaType: 'application/zip',
    expectedSizeBytes: harness.bytes.byteLength,
    expectedSha256: sha256(harness.bytes),
  });
}

const completedParts: readonly MultipartCompletionPart[] = [
  { partNumber: 1, etag: '"part-one-etag"' },
];

describe('ZIP central-directory validation', () => {
  it('parses a real bounded ZIP using only object ranges', async () => {
    const bytes = buildZip(
      [
        { name: 'app/index.ts', data: 'export {}' },
        { name: 'tests/index.test.ts', data: 'test()' },
      ],
      'fixture',
    );
    const reads: Array<{ start: number; endExclusive: number }> = [];

    await expect(
      validateZipCentralDirectory(
        {
          sizeBytes: bytes.byteLength,
          async readRange(start, endExclusive) {
            reads.push({ start, endExclusive });
            return bytes.slice(start, endExclusive);
          },
        },
        DEFAULT_ARCHIVE_LIMITS,
      ),
    ).resolves.toEqual({
      compressedBytes: 'export {}'.length + 'test()'.length,
      extractedBytes: 'export {}'.length + 'test()'.length,
      fileCount: 2,
      entryCount: 2,
    });
    expect(reads.length).toBeLessThanOrEqual(2 + 2 * 2);
    expect(reads.every((read) => read.endExclusive <= bytes.byteLength)).toBe(true);
  });

  it.each([
    ['absolute', '/etc/passwd'],
    ['parent traversal', '../outside'],
    ['nested traversal', 'app/../../outside'],
    ['Unicode-normalized traversal', '\uFF0E\uFF0E/outside'],
    ['Windows drive', 'C:\\outside\\file.txt'],
    ['Windows drive-relative', 'C:outside\\file.txt'],
    ['UNC', '\\\\server\\share\\file.txt'],
    ['NUL', 'app\0secret'],
  ])('rejects %s paths', async (_label, name) => {
    const bytes = buildZip([{ name }]);
    await expect(
      validateZipCentralDirectory({
        sizeBytes: bytes.byteLength,
        readRange: async (start, end) => bytes.slice(start, end),
      }),
    ).rejects.toMatchObject({ code: 'invalid_archive' });
  });

  it('rejects encrypted, symlink, duplicate-normalized, and aliased-local-offset entries', async () => {
    const fixtures = [
      buildZip([{ name: 'secret.txt', flags: 1 }]),
      buildZip([{ name: 'link', unixMode: 0o120777 }]),
      buildZip([{ name: 'App/File.ts' }, { name: 'app/./file.ts' }]),
      buildZip([{ name: 'STRASSE/file.ts' }, { name: 'stra\u00DFe/file.ts' }]),
      buildZip([{ name: 'one.txt' }, { name: 'two.txt', localOffset: 0 }]),
    ];
    for (const bytes of fixtures) {
      await expect(
        validateZipCentralDirectory({
          sizeBytes: bytes.byteLength,
          readRange: async (start, end) => bytes.slice(start, end),
        }),
      ).rejects.toMatchObject({ code: 'invalid_archive' });
    }
  });

  it('cross-checks local headers instead of trusting central-directory metadata alone', async () => {
    const fixtures = [
      buildZip([{ name: 'safe.txt', localName: '../outside.txt' }]),
      buildZip([{ name: 'safe.txt', localFlags: 0x0801 }]),
      buildZip([{ name: 'safe.txt', localSignature: 0x11111111 }]),
    ];
    for (const bytes of fixtures) {
      await expect(
        validateZipCentralDirectory({
          sizeBytes: bytes.byteLength,
          readRange: async (start, end) => bytes.slice(start, end),
        }),
      ).rejects.toMatchObject({ code: 'invalid_archive' });
    }
  });

  it('requires data descriptors and verifies their CRC and sizes', async () => {
    const valid = buildZip([{ name: 'streamed.txt', flags: 0x0008 }]);
    await expect(
      validateZipCentralDirectory({
        sizeBytes: valid.byteLength,
        readRange: async (start, end) => valid.slice(start, end),
      }),
    ).resolves.toMatchObject({ fileCount: 1 });

    for (const bytes of [
      buildZip([{ name: 'streamed.txt', flags: 0x0008, dataDescriptor: 'missing' }]),
      buildZip([{ name: 'streamed.txt', flags: 0x0008, descriptorCompressedSize: 99 }]),
    ]) {
      await expect(
        validateZipCentralDirectory({
          sizeBytes: bytes.byteLength,
          readRange: async (start, end) => bytes.slice(start, end),
        }),
      ).rejects.toMatchObject({ code: 'invalid_archive' });
    }
  });

  it('enforces file, extracted-size, and per-entry ratio limits at their boundaries', async () => {
    const limits: ArchiveLimits = {
      maxCompressedBytes: 1_024,
      maxExtractedBytes: 10,
      maxFiles: 1,
      maxEntryExpansionRatio: 2,
    };
    const valid = buildZip([{ name: 'a', data: '12345', compressedSize: 5, uncompressedSize: 10 }]);
    await expect(
      validateZipCentralDirectory(
        { sizeBytes: valid.byteLength, readRange: async (start, end) => valid.slice(start, end) },
        limits,
      ),
    ).resolves.toMatchObject({ fileCount: 1, extractedBytes: 10 });

    const invalidCases = [
      {
        bytes: buildZip([{ name: 'a' }, { name: 'b' }]),
        selectedLimits: limits,
      },
      {
        bytes: buildZip([{ name: 'a', data: '12345', compressedSize: 5, uncompressedSize: 11 }]),
        selectedLimits: limits,
      },
      {
        bytes: valid,
        selectedLimits: { ...limits, maxEntryExpansionRatio: 1.5 },
      },
    ];
    for (const { bytes, selectedLimits } of invalidCases) {
      await expect(
        validateZipCentralDirectory(
          { sizeBytes: bytes.byteLength, readRange: async (start, end) => bytes.slice(start, end) },
          selectedLimits,
        ),
      ).rejects.toBeInstanceOf(ZipSourceProviderError);
    }
  });

  it('accepts exact production boundaries and rejects each boundary plus one', async () => {
    const ratioExact = buildZip([
      { name: 'ratio.bin', data: 'x', compressedSize: 1, uncompressedSize: 200 },
    ]);
    const ratioExceeded = buildZip([
      { name: 'ratio.bin', data: 'x', compressedSize: 1, uncompressedSize: 201 },
    ]);
    await expect(
      validateZipCentralDirectory({
        sizeBytes: ratioExact.byteLength,
        readRange: async (start, end) => ratioExact.slice(start, end),
      }),
    ).resolves.toMatchObject({ extractedBytes: 200 });
    await expect(
      validateZipCentralDirectory({
        sizeBytes: ratioExceeded.byteLength,
        readRange: async (start, end) => ratioExceeded.slice(start, end),
      }),
    ).rejects.toMatchObject({ code: 'invalid_archive' });

    const compressedForTwoGiB = Math.ceil(
      DEFAULT_ARCHIVE_LIMITS.maxExtractedBytes / DEFAULT_ARCHIVE_LIMITS.maxEntryExpansionRatio,
    );
    const payload = 'x'.repeat(compressedForTwoGiB);
    const extractedExact = buildZip([
      {
        name: 'large.bin',
        data: payload,
        compressedSize: compressedForTwoGiB,
        uncompressedSize: DEFAULT_ARCHIVE_LIMITS.maxExtractedBytes,
      },
    ]);
    const extractedExceeded = buildZip([
      {
        name: 'large.bin',
        data: payload,
        compressedSize: compressedForTwoGiB,
        uncompressedSize: DEFAULT_ARCHIVE_LIMITS.maxExtractedBytes + 1,
      },
    ]);
    await expect(
      validateZipCentralDirectory({
        sizeBytes: extractedExact.byteLength,
        readRange: async (start, end) => extractedExact.slice(start, end),
      }),
    ).resolves.toMatchObject({ extractedBytes: DEFAULT_ARCHIVE_LIMITS.maxExtractedBytes });
    await expect(
      validateZipCentralDirectory({
        sizeBytes: extractedExceeded.byteLength,
        readRange: async (start, end) => extractedExceeded.slice(start, end),
      }),
    ).rejects.toMatchObject({ code: 'invalid_archive' });

    const exactFiles = buildZip(
      Array.from({ length: DEFAULT_ARCHIVE_LIMITS.maxFiles }, (_, index) => ({
        name: `files/${index}`,
        data: '',
      })),
    );
    const tooManyFiles = buildZip(
      Array.from({ length: DEFAULT_ARCHIVE_LIMITS.maxFiles + 1 }, (_, index) => ({
        name: `files/${index}`,
        data: '',
      })),
    );
    const exactFilesWithDirectory = buildZip([
      { name: 'files/', data: '' },
      ...Array.from({ length: DEFAULT_ARCHIVE_LIMITS.maxFiles }, (_, index) => ({
        name: `files/${index}`,
        data: '',
      })),
    ]);
    let metadataBatchCalls = 0;
    await expect(
      validateZipCentralDirectory({
        sizeBytes: exactFiles.byteLength,
        readRange: async (start, end) => exactFiles.slice(start, end),
        readRanges: async (ranges: readonly { start: number; endExclusive: number }[]) => {
          metadataBatchCalls += 1;
          return ranges.map(({ start, endExclusive }) => exactFiles.slice(start, endExclusive));
        },
      }),
    ).resolves.toMatchObject({ fileCount: DEFAULT_ARCHIVE_LIMITS.maxFiles });
    expect(metadataBatchCalls).toBeGreaterThan(0);
    expect(metadataBatchCalls).toBeLessThanOrEqual(2);
    await expect(
      validateZipCentralDirectory({
        sizeBytes: exactFilesWithDirectory.byteLength,
        readRange: async (start, end) => exactFilesWithDirectory.slice(start, end),
        readRanges: async (ranges: readonly { start: number; endExclusive: number }[]) =>
          ranges.map(({ start, endExclusive }) =>
            exactFilesWithDirectory.slice(start, endExclusive),
          ),
      }),
    ).resolves.toMatchObject({ fileCount: DEFAULT_ARCHIVE_LIMITS.maxFiles });
    await expect(
      validateZipCentralDirectory({
        sizeBytes: tooManyFiles.byteLength,
        readRange: async (start, end) => tooManyFiles.slice(start, end),
      }),
    ).rejects.toMatchObject({ code: 'invalid_archive' });
  }, 30_000);

  it('rejects ZIP64, multi-disk, truncated, and overlapping central metadata', async () => {
    const valid = buildZip([{ name: 'a' }]);
    const eocdOffset = valid.byteLength - 22;
    const zip64 = patchU16(valid, eocdOffset + 10, 0xffff);
    const multiDisk = patchU16(valid, eocdOffset + 4, 1);
    const truncated = valid.slice(0, valid.byteLength - 5);
    const overlapping = Uint8Array.from(valid);
    new DataView(overlapping.buffer).setUint32(eocdOffset + 16, eocdOffset + 1, true);
    const centralOffset = new DataView(valid.buffer, valid.byteOffset, valid.byteLength).getUint32(
      eocdOffset + 16,
      true,
    );
    const localHeaderOverlapsCentral = Uint8Array.from(valid);
    new DataView(localHeaderOverlapsCentral.buffer).setUint32(
      centralOffset + 42,
      centralOffset - 1,
      true,
    );
    const overlappingLocalEntries = buildZip([
      { name: 'one.txt', data: 'one' },
      { name: 'two.txt', data: 'two', localOffset: 1 },
    ]);

    for (const bytes of [
      zip64,
      multiDisk,
      truncated,
      overlapping,
      localHeaderOverlapsCentral,
      overlappingLocalEntries,
    ]) {
      await expect(
        validateZipCentralDirectory({
          sizeBytes: bytes.byteLength,
          readRange: async (start, end) => bytes.slice(start, end),
        }),
      ).rejects.toMatchObject({ code: 'invalid_archive' });
    }
  });
});

describe('secure multipart ZIP ingestion', () => {
  it('initiates a six-hour, size-bound, digest-bound multipart upload', async () => {
    const harness = createHarness();
    const initiated = await begin(harness);

    expect(DEFAULT_ZIP_UPLOAD_TTL_MS).toBe(6 * 60 * 60 * 1000);
    expect(initiated).toEqual({
      uploadId: 'upload-public-1',
      key: 'uploads/upload-public-1/source.zip',
      expiresAt: '2026-07-20T18:00:00.000Z',
      parts: [
        {
          partNumber: 1,
          uploadUrl: 'https://upload.invalid/1',
          expiresAt: '2026-07-20T18:00:00.000Z',
        },
      ],
    });
    expect(harness.sessions.sessions.get(initiated.uploadId)).toMatchObject({
      fileName: 'project.zip',
      expectedSizeBytes: harness.bytes.byteLength,
      expectedSha256: sha256(harness.bytes),
      expectedPartNumbers: [1],
      status: 'initiated',
    });
  });

  it('accepts the exact 500 MB upload boundary', async () => {
    const harness = createHarness();
    await expect(
      harness.provider.initiateUpload({
        fileName: 'boundary.zip',
        mediaType: 'application/zip',
        expectedSizeBytes: DEFAULT_ARCHIVE_LIMITS.maxCompressedBytes,
        expectedSha256: 'a'.repeat(64),
      }),
    ).resolves.toMatchObject({ uploadId: 'upload-public-1' });
    expect(harness.storageCalls[0]).toMatchObject({
      method: 'initiate',
      input: { sizeBytes: DEFAULT_ARCHIVE_LIMITS.maxCompressedBytes },
    });
  });

  it('rejects and cleans up unbounded multipart descriptors', async () => {
    const cases = [
      Array.from({ length: 10_001 }, (_, index) => ({
        partNumber: index + 1,
        uploadUrl: `https://upload.invalid/${index + 1}`,
        expiresAt: '2026-07-20T18:00:00.000Z',
      })),
      [
        {
          partNumber: 1,
          uploadUrl: `https://upload.invalid/${'x'.repeat(8_193)}`,
          expiresAt: '2026-07-20T18:00:00.000Z',
        },
      ],
    ];
    for (const parts of cases) {
      const harness = createHarness();
      harness.storage.initiateMultipart = async (input) => ({
        storageUploadId: 'storage-upload-1',
        parts: parts.map((part) => ({ ...part, expiresAt: input.expiresAt })),
      });
      await expect(begin(harness)).rejects.toMatchObject({ code: 'storage_unavailable' });
      expect(harness.storageCalls.filter((call) => call.method === 'abort')).toHaveLength(1);
      expect(harness.sessions.sessions.size).toBe(0);
    }
  });

  it.each([
    [{ fileName: '../project.zip' }, 'file_name'],
    [{ fileName: 'project.txt' }, 'file_name'],
    [{ mediaType: 'text/plain' }, 'media_type'],
    [{ expectedSizeBytes: 500 * 1024 * 1024 + 1 }, 'size'],
    [{ expectedSha256: 'ABC' }, 'digest'],
  ])('rejects invalid initiation input %j', async (override, code) => {
    const harness = createHarness();
    await expect(
      harness.provider.initiateUpload({
        fileName: 'project.zip',
        mediaType: 'application/zip',
        expectedSizeBytes: harness.bytes.byteLength,
        expectedSha256: sha256(harness.bytes),
        ...override,
      }),
    ).rejects.toMatchObject({ code });
    expect(harness.storageCalls).toEqual([]);
  });

  it('completes once, validates the archive, finalizes by digest, and returns a ZIP descriptor', async () => {
    const harness = createHarness();
    const initiated = await begin(harness);

    const completed = await harness.provider.completeUpload({
      uploadId: initiated.uploadId,
      key: initiated.key,
      parts: completedParts,
    });

    const digest = sha256(harness.bytes);
    expect(completed).toMatchObject({
      descriptor: {
        kind: 'zip',
        fileName: 'project.zip',
        zipDigest: digest,
        bundle: {
          key: `sources/sha256/${digest}.zip`,
          sha256: digest,
          sizeBytes: harness.bytes.byteLength,
        },
      },
      artifact: { key: `sources/sha256/${digest}.zip`, sha256: digest },
      summary: { fileCount: 1 },
    });
    expect(harness.storageCalls.map((call) => call.method)).toEqual([
      'initiate',
      'complete',
      'range',
      'range',
      'ranges',
      'ranges',
      'finalize',
    ]);
    expect(harness.sessions.completed).toEqual([initiated.uploadId]);
    await expect(
      harness.provider.completeUpload({
        uploadId: initiated.uploadId,
        key: initiated.key,
        parts: completedParts,
      }),
    ).rejects.toMatchObject({ code: 'already_consumed' });
  });

  it('rejects expiry, key mismatch, and missing/duplicate/unexpected parts before storage completion', async () => {
    const cases: Array<{
      mutate: (
        harness: ReturnType<typeof createHarness>,
        key: string,
      ) => {
        key: string;
        parts: readonly MultipartCompletionPart[];
      };
      code: string;
    }> = [
      {
        mutate: (harness, key) => {
          harness.setNow(Date.UTC(2026, 6, 20, 18, 0, 0));
          return { key, parts: completedParts };
        },
        code: 'expired',
      },
      {
        mutate: (_harness, _key) => ({ key: 'uploads/other/source.zip', parts: completedParts }),
        code: 'key_mismatch',
      },
      { mutate: (_harness, key) => ({ key, parts: [] }), code: 'parts' },
      {
        mutate: (_harness, key) => ({ key, parts: [completedParts[0]!, completedParts[0]!] }),
        code: 'parts',
      },
      {
        mutate: (_harness, key) => ({ key, parts: [{ partNumber: 2, etag: 'x' }] }),
        code: 'parts',
      },
    ];

    for (const testCase of cases) {
      const harness = createHarness();
      const initiated = await begin(harness);
      const completion = testCase.mutate(harness, initiated.key);
      await expect(
        harness.provider.completeUpload({
          uploadId: initiated.uploadId,
          ...completion,
        }),
      ).rejects.toMatchObject({ code: testCase.code });
      expect(harness.storageCalls.filter((call) => call.method === 'complete')).toEqual([]);
      if (testCase.code === 'parts') {
        expect(harness.sessions.sessions.get(initiated.uploadId)?.status).toBe('initiated');
      }
    }
  });

  it('rejects oversized ETags without consuming the upload', async () => {
    const harness = createHarness();
    const initiated = await begin(harness);
    await expect(
      harness.provider.completeUpload({
        uploadId: initiated.uploadId,
        key: initiated.key,
        parts: [{ partNumber: 1, etag: 'x'.repeat(1_025) }],
      }),
    ).rejects.toMatchObject({ code: 'parts' });
    expect(harness.sessions.sessions.get(initiated.uploadId)?.status).toBe('initiated');
  });

  it('rejects a changed durable session basis between inspection and atomic claim', async () => {
    const harness = createHarness();
    const initiated = await begin(harness);
    const claim = harness.sessions.claim.bind(harness.sessions);
    harness.sessions.claim = async (input) => {
      const result = await claim(input);
      return result.status === 'claimed'
        ? {
            status: 'claimed',
            session: { ...result.session, expectedSha256: 'f'.repeat(64) },
          }
        : result;
    };

    await expect(
      harness.provider.completeUpload({
        uploadId: initiated.uploadId,
        key: initiated.key,
        parts: completedParts,
      }),
    ).rejects.toMatchObject({ code: 'session_unavailable' });
    expect(harness.sessions.sessions.get(initiated.uploadId)?.status).toBe('initiated');
  });

  it('rejects actual length/digest mismatches and never finalizes them', async () => {
    for (const mismatch of ['length', 'digest'] as const) {
      const harness = createHarness();
      const initiated = await begin(harness);
      harness.storage.completeMultipart = async () => ({
        sizeBytes: harness.bytes.byteLength + (mismatch === 'length' ? 1 : 0),
        sha256: mismatch === 'digest' ? 'f'.repeat(64) : sha256(harness.bytes),
      });
      await expect(
        harness.provider.completeUpload({
          uploadId: initiated.uploadId,
          key: initiated.key,
          parts: completedParts,
        }),
      ).rejects.toMatchObject({ code: mismatch });
      expect(harness.storageCalls.some((call) => call.method === 'finalize')).toBe(false);
    }
  });

  it('classifies object-range failures as storage failures without leaking dependency errors', async () => {
    const harness = createHarness();
    const initiated = await begin(harness);
    harness.storage.readRange = async () => {
      throw new Error('secret signed URL https://storage.invalid/private?token=credential');
    };

    const completion = harness.provider.completeUpload({
      uploadId: initiated.uploadId,
      key: initiated.key,
      parts: completedParts,
    });
    await expect(completion).rejects.toMatchObject({
      code: 'storage_unavailable',
      message: 'ZIP object storage is temporarily unavailable',
    });
    await expect(completion).rejects.not.toThrow(/secret|token|credential|storage\.invalid/i);
    expect(harness.sessions.sessions.get(initiated.uploadId)?.status).toBe('initiated');
    expect(harness.sessions.released).toEqual([initiated.uploadId]);
  });

  it('recovers when durable completion recording fails after immutable finalization', async () => {
    const harness = createHarness();
    const initiated = await begin(harness);
    harness.sessions.failNextMark = true;

    await expect(
      harness.provider.completeUpload({
        uploadId: initiated.uploadId,
        key: initiated.key,
        parts: completedParts,
      }),
    ).rejects.toMatchObject({ code: 'session_unavailable' });
    expect(harness.sessions.sessions.get(initiated.uploadId)?.status).toBe('initiated');

    await expect(
      harness.provider.completeUpload({
        uploadId: initiated.uploadId,
        key: initiated.key,
        parts: completedParts,
      }),
    ).resolves.toMatchObject({ descriptor: { kind: 'zip' } });
    expect(harness.sessions.sessions.get(initiated.uploadId)?.status).toBe('completed');
    expect(harness.storageCalls.filter((call) => call.method === 'finalize')).toHaveLength(2);
  });
});
