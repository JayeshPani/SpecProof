import { randomUUID } from 'node:crypto';

import { SourceDescriptorSchema, type ArtifactReference } from '@specproof/contracts';

import { DEFAULT_ARCHIVE_LIMITS, type ArchiveLimits } from './archive-limits.js';

const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const LOCAL_SIGNATURE = 0x04034b50;
const DATA_DESCRIPTOR_SIGNATURE = 0x08074b50;
const EOCD_MIN_BYTES = 22;
const EOCD_MAX_SEARCH_BYTES = EOCD_MIN_BYTES + 65_535;
const CENTRAL_HEADER_BYTES = 46;
const LOCAL_HEADER_BYTES = 30;
const ZIP64_EXTRA_FIELD_ID = 0x0001;
const UTF8_FLAG = 0x0800;
const ENCRYPTION_FLAGS = 0x0041;
const DATA_DESCRIPTOR_FLAG = 0x0008;
const UNIX_FILE_TYPE_MASK = 0o170000;
const UNIX_REGULAR_FILE = 0o100000;
const UNIX_DIRECTORY = 0o040000;
const MAX_CLASSIC_ZIP_ENTRIES = 0xfffe;

export const DEFAULT_ZIP_UPLOAD_TTL_MS = 6 * 60 * 60 * 1000;
export const MAX_MULTIPART_PARTS = 10_000;
export const MAX_MULTIPART_URL_LENGTH = 8_192;
export const MAX_MULTIPART_ETAG_LENGTH = 1_024;

export type ZipSourceProviderErrorCode =
  | 'invalid_archive'
  | 'file_name'
  | 'media_type'
  | 'size'
  | 'digest'
  | 'parts'
  | 'length'
  | 'not_found'
  | 'key_mismatch'
  | 'expired'
  | 'already_consumed'
  | 'storage_unavailable'
  | 'session_unavailable';

const safeMessages: Record<ZipSourceProviderErrorCode, string> = {
  invalid_archive: 'The ZIP archive is invalid or unsupported',
  file_name: 'A canonical .zip file name is required',
  media_type: 'The ZIP media type is unsupported',
  size: 'The ZIP size is invalid or exceeds 500 MB',
  digest: 'The ZIP SHA-256 digest is invalid or does not match',
  parts: 'The multipart completion parts are invalid',
  length: 'The uploaded ZIP length does not match the initiated upload',
  not_found: 'The upload session was not found',
  key_mismatch: 'The upload key does not match the upload session',
  expired: 'The upload session has expired',
  already_consumed: 'The upload completion has already been consumed',
  storage_unavailable: 'ZIP object storage is temporarily unavailable',
  session_unavailable: 'ZIP upload session storage is temporarily unavailable',
};

export class ZipSourceProviderError extends Error {
  readonly code: ZipSourceProviderErrorCode;

  constructor(code: ZipSourceProviderErrorCode) {
    super(safeMessages[code]);
    this.name = 'ZipSourceProviderError';
    this.code = code;
  }
}

export interface ZipRangeReader {
  readonly sizeBytes: number;
  readonly failureCode?: 'invalid_archive' | 'storage_unavailable';
  readRange(start: number, endExclusive: number): Promise<Uint8Array>;
  readRanges?(ranges: readonly ZipByteRange[]): Promise<readonly Uint8Array[]>;
}

export interface ZipByteRange {
  readonly start: number;
  readonly endExclusive: number;
}

export interface ValidatedZipSummary {
  readonly compressedBytes: number;
  readonly extractedBytes: number;
  readonly fileCount: number;
  readonly entryCount: number;
}

function invalidArchive(): never {
  throw new ZipSourceProviderError('invalid_archive');
}

function view(bytes: Uint8Array): DataView {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

async function safeRange(
  reader: ZipRangeReader,
  start: number,
  endExclusive: number,
): Promise<Uint8Array> {
  if (
    !Number.isSafeInteger(start) ||
    !Number.isSafeInteger(endExclusive) ||
    start < 0 ||
    endExclusive < start ||
    endExclusive > reader.sizeBytes
  ) {
    return invalidArchive();
  }
  let value: unknown;
  try {
    value = await reader.readRange(start, endExclusive);
  } catch {
    throw new ZipSourceProviderError(reader.failureCode ?? 'invalid_archive');
  }
  try {
    if (!(value instanceof Uint8Array)) return invalidArchive();
    const copy = Uint8Array.from(value);
    if (copy.byteLength !== endExclusive - start) {
      throw new ZipSourceProviderError(reader.failureCode ?? 'invalid_archive');
    }
    return copy;
  } catch {
    throw new ZipSourceProviderError(reader.failureCode ?? 'invalid_archive');
  }
}

async function safeRanges(
  reader: ZipRangeReader,
  ranges: readonly ZipByteRange[],
): Promise<readonly Uint8Array[]> {
  if (ranges.length === 0) return [];
  if (ranges.length > MAX_CLASSIC_ZIP_ENTRIES) return invalidArchive();
  for (const range of ranges) {
    if (
      !Number.isSafeInteger(range.start) ||
      !Number.isSafeInteger(range.endExclusive) ||
      range.start < 0 ||
      range.endExclusive < range.start ||
      range.endExclusive > reader.sizeBytes
    ) {
      return invalidArchive();
    }
  }
  if (!reader.readRanges) {
    const values: Uint8Array[] = [];
    for (const range of ranges) {
      values.push(await safeRange(reader, range.start, range.endExclusive));
    }
    return values;
  }
  let values: unknown;
  try {
    values = await reader.readRanges(ranges.map((range) => ({ ...range })));
    if (!Array.isArray(values) || values.length !== ranges.length) {
      throw new Error('invalid batched range response');
    }
    return values.map((value, index) => {
      if (!(value instanceof Uint8Array)) throw new Error('invalid range bytes');
      const copy = Uint8Array.from(value);
      if (copy.byteLength !== ranges[index]!.endExclusive - ranges[index]!.start) {
        throw new Error('invalid range length');
      }
      return copy;
    });
  } catch {
    throw new ZipSourceProviderError(reader.failureCode ?? 'invalid_archive');
  }
}

function findEocd(tail: Uint8Array): number {
  const data = view(tail);
  for (let offset = tail.byteLength - EOCD_MIN_BYTES; offset >= 0; offset -= 1) {
    if (data.getUint32(offset, true) !== EOCD_SIGNATURE) continue;
    const commentLength = data.getUint16(offset + 20, true);
    if (offset + EOCD_MIN_BYTES + commentLength === tail.byteLength) return offset;
  }
  return invalidArchive();
}

function decodeEntryName(bytes: Uint8Array, flags: number): string {
  if ((flags & UTF8_FLAG) === 0 && bytes.some((byte) => byte > 0x7f)) return invalidArchive();
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return invalidArchive();
  }
}

function validateExtraFields(bytes: Uint8Array): void {
  const data = view(bytes);
  let offset = 0;
  while (offset < bytes.byteLength) {
    if (offset + 4 > bytes.byteLength) return invalidArchive();
    const id = data.getUint16(offset, true);
    const size = data.getUint16(offset + 2, true);
    offset += 4;
    if (offset + size > bytes.byteLength || id === ZIP64_EXTRA_FIELD_ID) return invalidArchive();
    offset += size;
  }
}

function canonicalPath(value: string): { readonly key: string; readonly directory: boolean } {
  if (!value || value.includes('\0')) return invalidArchive();
  let slashPath: string;
  try {
    slashPath = value.normalize('NFKC').replaceAll('\\', '/');
  } catch {
    return invalidArchive();
  }
  if (slashPath.startsWith('/') || slashPath.startsWith('//') || /^[A-Za-z]:/.test(slashPath)) {
    return invalidArchive();
  }
  const directory = slashPath.endsWith('/');
  const segments = slashPath.split('/');
  if (segments.includes('..')) return invalidArchive();
  const normalizedSegments = segments.filter((segment) => segment !== '' && segment !== '.');
  if (normalizedSegments.length === 0) return invalidArchive();
  let key: string;
  try {
    key = normalizedSegments.join('/').toLocaleUpperCase('en-US').toLocaleLowerCase('en-US');
  } catch {
    return invalidArchive();
  }
  if (!key) return invalidArchive();
  return { key, directory };
}

export async function validateZipCentralDirectory(
  reader: ZipRangeReader,
  limits: ArchiveLimits = DEFAULT_ARCHIVE_LIMITS,
): Promise<ValidatedZipSummary> {
  if (
    !limits ||
    !Number.isSafeInteger(limits.maxCompressedBytes) ||
    limits.maxCompressedBytes <= 0 ||
    !Number.isSafeInteger(limits.maxExtractedBytes) ||
    limits.maxExtractedBytes < 0 ||
    !Number.isSafeInteger(limits.maxFiles) ||
    limits.maxFiles < 0 ||
    !Number.isFinite(limits.maxEntryExpansionRatio) ||
    limits.maxEntryExpansionRatio < 1
  ) {
    return invalidArchive();
  }
  if (
    !reader ||
    !Number.isSafeInteger(reader.sizeBytes) ||
    reader.sizeBytes < EOCD_MIN_BYTES ||
    reader.sizeBytes > limits.maxCompressedBytes
  ) {
    return invalidArchive();
  }
  const tailStart = Math.max(0, reader.sizeBytes - EOCD_MAX_SEARCH_BYTES);
  const tail = await safeRange(reader, tailStart, reader.sizeBytes);
  const relativeEocdOffset = findEocd(tail);
  const eocdOffset = tailStart + relativeEocdOffset;
  const eocd = view(tail);
  const diskNumber = eocd.getUint16(relativeEocdOffset + 4, true);
  const centralDisk = eocd.getUint16(relativeEocdOffset + 6, true);
  const entriesOnDisk = eocd.getUint16(relativeEocdOffset + 8, true);
  const entryCount = eocd.getUint16(relativeEocdOffset + 10, true);
  const centralSize = eocd.getUint32(relativeEocdOffset + 12, true);
  const centralOffset = eocd.getUint32(relativeEocdOffset + 16, true);
  if (
    diskNumber !== 0 ||
    centralDisk !== 0 ||
    entriesOnDisk !== entryCount ||
    entryCount === 0xffff ||
    centralSize === 0xffffffff ||
    centralOffset === 0xffffffff ||
    centralOffset + centralSize !== eocdOffset ||
    centralSize > limits.maxCompressedBytes
  ) {
    return invalidArchive();
  }
  const central = await safeRange(reader, centralOffset, centralOffset + centralSize);
  const data = view(central);
  let offset = 0;
  let compressedBytes = 0;
  let extractedBytes = 0;
  let fileCount = 0;
  const paths = new Set<string>();
  const localOffsets = new Set<number>();
  const centralEntries: Array<{
    readonly path: { readonly key: string; readonly directory: boolean };
    readonly flags: number;
    readonly compressionMethod: number;
    readonly crc32: number;
    readonly compressedSize: number;
    readonly uncompressedSize: number;
    readonly localOffset: number;
  }> = [];

  for (let index = 0; index < entryCount; index += 1) {
    if (offset + CENTRAL_HEADER_BYTES > central.byteLength) return invalidArchive();
    if (data.getUint32(offset, true) !== CENTRAL_SIGNATURE) return invalidArchive();
    const versionMadeBy = data.getUint16(offset + 4, true);
    const flags = data.getUint16(offset + 8, true);
    const compressionMethod = data.getUint16(offset + 10, true);
    const crc32 = data.getUint32(offset + 16, true);
    const compressedSize = data.getUint32(offset + 20, true);
    const uncompressedSize = data.getUint32(offset + 24, true);
    const nameLength = data.getUint16(offset + 28, true);
    const extraLength = data.getUint16(offset + 30, true);
    const commentLength = data.getUint16(offset + 32, true);
    const diskStart = data.getUint16(offset + 34, true);
    const externalAttributes = data.getUint32(offset + 38, true);
    const localOffset = data.getUint32(offset + 42, true);
    const end = offset + CENTRAL_HEADER_BYTES + nameLength + extraLength + commentLength;
    if (
      end > central.byteLength ||
      (flags & ENCRYPTION_FLAGS) !== 0 ||
      compressedSize === 0xffffffff ||
      uncompressedSize === 0xffffffff ||
      localOffset === 0xffffffff ||
      localOffset >= centralOffset ||
      localOffset + LOCAL_HEADER_BYTES > centralOffset ||
      diskStart !== 0 ||
      localOffsets.has(localOffset)
    ) {
      return invalidArchive();
    }
    localOffsets.add(localOffset);
    const nameStart = offset + CENTRAL_HEADER_BYTES;
    const extraStart = nameStart + nameLength;
    const name = decodeEntryName(central.slice(nameStart, extraStart), flags);
    validateExtraFields(central.slice(extraStart, extraStart + extraLength));
    const path = canonicalPath(name);
    if (paths.has(path.key)) return invalidArchive();
    paths.add(path.key);
    centralEntries.push({
      path,
      flags,
      compressionMethod,
      crc32,
      compressedSize,
      uncompressedSize,
      localOffset,
    });

    const creatorOs = versionMadeBy >>> 8;
    const unixMode = (externalAttributes >>> 16) & 0xffff;
    const unixType = unixMode & UNIX_FILE_TYPE_MASK;
    if (
      creatorOs === 3 &&
      unixType !== 0 &&
      unixType !== UNIX_REGULAR_FILE &&
      unixType !== UNIX_DIRECTORY
    ) {
      return invalidArchive();
    }
    const directory = path.directory || (creatorOs === 3 && unixType === UNIX_DIRECTORY);
    compressedBytes += compressedSize;
    extractedBytes += uncompressedSize;
    if (!directory) {
      fileCount += 1;
      const ratio =
        compressedSize === 0
          ? uncompressedSize === 0
            ? 1
            : Number.POSITIVE_INFINITY
          : uncompressedSize / compressedSize;
      if (fileCount > limits.maxFiles || ratio > limits.maxEntryExpansionRatio) {
        return invalidArchive();
      }
    }
    if (compressedBytes > limits.maxCompressedBytes || extractedBytes > limits.maxExtractedBytes) {
      return invalidArchive();
    }
    offset = end;
  }
  if (offset !== central.byteLength) return invalidArchive();
  centralEntries.sort((left, right) => left.localOffset - right.localOffset);
  const fixedRanges = centralEntries.map((entry, index) => {
    const nextOffset = centralEntries[index + 1]?.localOffset ?? centralOffset;
    if (entry.localOffset + LOCAL_HEADER_BYTES > nextOffset) return invalidArchive();
    return {
      start: entry.localOffset,
      endExclusive: entry.localOffset + LOCAL_HEADER_BYTES,
    };
  });
  const fixedHeaders = await safeRanges(reader, fixedRanges);
  const localEntries: Array<{
    readonly central: (typeof centralEntries)[number];
    readonly nameLength: number;
    readonly variableStart: number;
    readonly variableEnd: number;
    readonly dataEnd: number;
    readonly nextOffset: number;
    readonly hasDataDescriptor: boolean;
  }> = [];
  for (let index = 0; index < centralEntries.length; index += 1) {
    const entry = centralEntries[index]!;
    const fixed = fixedHeaders[index]!;
    const local = view(fixed);
    const localFlags = local.getUint16(6, true);
    const localMethod = local.getUint16(8, true);
    const localCrc32 = local.getUint32(14, true);
    const localCompressedSize = local.getUint32(18, true);
    const localUncompressedSize = local.getUint32(22, true);
    const localNameLength = local.getUint16(26, true);
    const localExtraLength = local.getUint16(28, true);
    const variableStart = entry.localOffset + LOCAL_HEADER_BYTES;
    const variableEnd = variableStart + localNameLength + localExtraLength;
    const hasDataDescriptor = (entry.flags & DATA_DESCRIPTOR_FLAG) !== 0;
    const localSizesMatch = hasDataDescriptor
      ? localCrc32 === 0 && localCompressedSize === 0 && localUncompressedSize === 0
      : localCrc32 === entry.crc32 &&
        localCompressedSize === entry.compressedSize &&
        localUncompressedSize === entry.uncompressedSize;
    const nextOffset = centralEntries[index + 1]?.localOffset ?? centralOffset;
    const dataEnd = variableEnd + entry.compressedSize;
    if (
      local.getUint32(0, true) !== LOCAL_SIGNATURE ||
      localFlags !== entry.flags ||
      (localFlags & ENCRYPTION_FLAGS) !== 0 ||
      localMethod !== entry.compressionMethod ||
      !localSizesMatch ||
      variableEnd > nextOffset ||
      dataEnd > nextOffset
    ) {
      return invalidArchive();
    }
    localEntries.push({
      central: entry,
      nameLength: localNameLength,
      variableStart,
      variableEnd,
      dataEnd,
      nextOffset,
      hasDataDescriptor,
    });
  }
  const variableHeaders = await safeRanges(
    reader,
    localEntries.map(({ variableStart, variableEnd }) => ({
      start: variableStart,
      endExclusive: variableEnd,
    })),
  );
  for (let index = 0; index < localEntries.length; index += 1) {
    const entry = localEntries[index]!;
    const variable = variableHeaders[index]!;
    const localNameLength = entry.nameLength;
    const localName = decodeEntryName(variable.slice(0, localNameLength), entry.central.flags);
    validateExtraFields(variable.slice(localNameLength));
    const localPath = canonicalPath(localName);
    if (
      localPath.key !== entry.central.path.key ||
      localPath.directory !== entry.central.path.directory
    ) {
      return invalidArchive();
    }
  }
  const descriptorEntries = localEntries.filter((entry) => entry.hasDataDescriptor);
  const descriptorRanges = descriptorEntries.map((entry) => {
    const available = entry.nextOffset - entry.dataEnd;
    if (available < 12) return invalidArchive();
    return {
      start: entry.dataEnd,
      endExclusive: entry.dataEnd + (available >= 16 ? 16 : 12),
    };
  });
  const descriptors = await safeRanges(reader, descriptorRanges);
  for (let index = 0; index < descriptorEntries.length; index += 1) {
    const entry = descriptorEntries[index]!;
    const descriptor = view(descriptors[index]!);
    const candidateOffsets =
      descriptor.byteLength >= 16 && descriptor.getUint32(0, true) === DATA_DESCRIPTOR_SIGNATURE
        ? [4, 0]
        : [0];
    const matches = candidateOffsets.some(
      (fieldOffset) =>
        fieldOffset + 12 <= descriptor.byteLength &&
        descriptor.getUint32(fieldOffset, true) === entry.central.crc32 &&
        descriptor.getUint32(fieldOffset + 4, true) === entry.central.compressedSize &&
        descriptor.getUint32(fieldOffset + 8, true) === entry.central.uncompressedSize,
    );
    if (!matches) return invalidArchive();
  }
  return { compressedBytes, extractedBytes, fileCount, entryCount };
}

export interface MultipartUploadPart {
  readonly partNumber: number;
  readonly uploadUrl: string;
  readonly expiresAt: string;
}

export interface MultipartCompletionPart {
  readonly partNumber: number;
  readonly etag: string;
}

export interface ZipMultipartStorage {
  initiateMultipart(input: {
    readonly key: string;
    readonly mediaType: 'application/zip' | 'application/x-zip-compressed';
    readonly sizeBytes: number;
    readonly sha256: string;
    readonly expiresAt: string;
  }): Promise<{
    readonly storageUploadId: string;
    readonly parts: readonly MultipartUploadPart[];
  }>;
  /** Must be idempotent for an already-completed upload with the same ordered parts. */
  completeMultipart(input: {
    readonly storageUploadId: string;
    readonly key: string;
    readonly parts: readonly MultipartCompletionPart[];
  }): Promise<{ readonly sizeBytes: number; readonly sha256: string }>;
  readRange(input: {
    readonly key: string;
    readonly start: number;
    readonly endExclusive: number;
  }): Promise<Uint8Array>;
  /** Reads bounded metadata ranges without one remote request per ZIP entry. */
  readRanges(input: {
    readonly key: string;
    readonly ranges: readonly ZipByteRange[];
  }): Promise<readonly Uint8Array[]>;
  /**
   * Idempotent for the same destination key, digest, size, and media type. A retry must return
   * the existing matching immutable object; it must never overwrite mismatched content.
   */
  finalizeImmutable(input: {
    readonly sourceKey: string;
    readonly destinationKey: string;
    readonly sha256: string;
    readonly sizeBytes: number;
    readonly mediaType: 'application/zip';
    readonly noOverwrite: true;
  }): Promise<{ readonly bucket: string; readonly artifactId: string }>;
  abortMultipart?(input: { readonly storageUploadId: string; readonly key: string }): Promise<void>;
}

export type ZipUploadSessionStatus = 'initiated' | 'claimed' | 'completed';

export interface ZipUploadSession {
  readonly uploadId: string;
  readonly storageUploadId: string;
  readonly key: string;
  readonly fileName: string;
  readonly mediaType: 'application/zip' | 'application/x-zip-compressed';
  readonly expectedSizeBytes: number;
  readonly expectedSha256: string;
  readonly expectedPartNumbers: readonly number[];
  readonly expiresAtMs: number;
  readonly status: ZipUploadSessionStatus;
}

export type ZipUploadClaim =
  | { readonly status: 'claimed'; readonly session: ZipUploadSession }
  | { readonly status: 'not_found' | 'key_mismatch' | 'expired' | 'already_consumed' };

export type ZipUploadInspection =
  | { readonly status: 'available'; readonly session: ZipUploadSession }
  | { readonly status: 'not_found' | 'key_mismatch' | 'expired' | 'already_consumed' };

export interface ZipUploadSessionStore {
  create(session: ZipUploadSession): Promise<void>;
  inspect(input: {
    readonly uploadId: string;
    readonly key: string;
    readonly nowMs: number;
  }): Promise<ZipUploadInspection>;
  claim(input: {
    readonly uploadId: string;
    readonly key: string;
    readonly nowMs: number;
  }): Promise<ZipUploadClaim>;
  release(uploadId: string): Promise<void>;
  markCompleted(uploadId: string): Promise<void>;
}

export interface ZipSourceProviderDependencies {
  readonly storage: ZipMultipartStorage;
  readonly sessions: ZipUploadSessionStore;
  readonly clock?: () => number;
  readonly idGenerator?: () => string;
  readonly uploadTtlMs?: number;
  readonly limits?: ArchiveLimits;
}

export interface ZipInitiationRequest {
  readonly fileName: string;
  readonly mediaType: string;
  readonly expectedSizeBytes: number;
  readonly expectedSha256: string;
}

export interface ZipCompletionRequest {
  readonly uploadId: string;
  readonly key: string;
  readonly parts: readonly MultipartCompletionPart[];
}

function snapshotInitiation(value: ZipInitiationRequest): ZipInitiationRequest {
  try {
    if (!value || typeof value !== 'object') throw new Error('invalid input');
    return {
      fileName: value.fileName,
      mediaType: value.mediaType,
      expectedSizeBytes: value.expectedSizeBytes,
      expectedSha256: value.expectedSha256,
    };
  } catch {
    throw new ZipSourceProviderError('file_name');
  }
}

function validateFileName(value: string): void {
  if (
    typeof value !== 'string' ||
    !value ||
    value !== value.trim() ||
    value.length > 255 ||
    value.includes('/') ||
    value.includes('\\') ||
    value.includes('\0') ||
    !value.toLocaleLowerCase('en-US').endsWith('.zip')
  ) {
    throw new ZipSourceProviderError('file_name');
  }
}

function validateMediaType(
  value: string,
): asserts value is 'application/zip' | 'application/x-zip-compressed' {
  if (value !== 'application/zip' && value !== 'application/x-zip-compressed') {
    throw new ZipSourceProviderError('media_type');
  }
}

function validateDigest(value: string): void {
  if (typeof value !== 'string' || !/^[0-9a-f]{64}$/.test(value)) {
    throw new ZipSourceProviderError('digest');
  }
}

function validateCompletionParts(
  value: readonly MultipartCompletionPart[],
  expected: readonly number[],
): MultipartCompletionPart[] {
  if (!Array.isArray(value) || value.length !== expected.length) {
    throw new ZipSourceProviderError('parts');
  }
  return value.map((part, index) => {
    let partNumber: unknown;
    let etag: unknown;
    try {
      partNumber = part.partNumber;
      etag = part.etag;
    } catch {
      throw new ZipSourceProviderError('parts');
    }
    if (
      !Number.isSafeInteger(partNumber) ||
      partNumber !== expected[index] ||
      typeof etag !== 'string' ||
      !etag ||
      etag.length > MAX_MULTIPART_ETAG_LENGTH ||
      etag !== etag.trim() ||
      etag.includes('\0')
    ) {
      throw new ZipSourceProviderError('parts');
    }
    return { partNumber: partNumber as number, etag };
  });
}

function claimError(status: Exclude<ZipUploadClaim['status'], 'claimed'>): never {
  throw new ZipSourceProviderError(status);
}

function validSession(
  session: ZipUploadSession,
  expectedStatus: ZipUploadSessionStatus,
  uploadId: string,
  key: string,
  nowMs: number,
): boolean {
  try {
    return (
      session.status === expectedStatus &&
      session.uploadId === uploadId &&
      session.key === key &&
      key === `uploads/${uploadId}/source.zip` &&
      typeof session.storageUploadId === 'string' &&
      session.storageUploadId.length > 0 &&
      session.storageUploadId.length <= 1_024 &&
      typeof session.fileName === 'string' &&
      session.fileName.length > 0 &&
      (session.mediaType === 'application/zip' ||
        session.mediaType === 'application/x-zip-compressed') &&
      Number.isSafeInteger(session.expectedSizeBytes) &&
      session.expectedSizeBytes > 0 &&
      typeof session.expectedSha256 === 'string' &&
      /^[0-9a-f]{64}$/.test(session.expectedSha256) &&
      Number.isSafeInteger(session.expiresAtMs) &&
      session.expiresAtMs > nowMs &&
      Array.isArray(session.expectedPartNumbers) &&
      session.expectedPartNumbers.length > 0 &&
      session.expectedPartNumbers.length <= MAX_MULTIPART_PARTS &&
      session.expectedPartNumbers.every((partNumber, index) => partNumber === index + 1)
    );
  } catch {
    return false;
  }
}

function sameSessionBasis(left: ZipUploadSession, right: ZipUploadSession): boolean {
  try {
    return (
      left.uploadId === right.uploadId &&
      left.storageUploadId === right.storageUploadId &&
      left.key === right.key &&
      left.fileName === right.fileName &&
      left.mediaType === right.mediaType &&
      left.expectedSizeBytes === right.expectedSizeBytes &&
      left.expectedSha256 === right.expectedSha256 &&
      left.expiresAtMs === right.expiresAtMs &&
      left.expectedPartNumbers.length === right.expectedPartNumbers.length &&
      left.expectedPartNumbers.every(
        (partNumber, index) => partNumber === right.expectedPartNumbers[index],
      )
    );
  } catch {
    return false;
  }
}

export class LiveZipSourceProvider {
  readonly #storage: ZipMultipartStorage;
  readonly #sessions: ZipUploadSessionStore;
  readonly #clock: () => number;
  readonly #idGenerator: () => string;
  readonly #ttlMs: number;
  readonly #limits: ArchiveLimits;

  constructor(dependencies: ZipSourceProviderDependencies) {
    this.#storage = dependencies.storage;
    this.#sessions = dependencies.sessions;
    this.#clock = dependencies.clock ?? Date.now;
    this.#idGenerator = dependencies.idGenerator ?? randomUUID;
    this.#ttlMs = dependencies.uploadTtlMs ?? DEFAULT_ZIP_UPLOAD_TTL_MS;
    this.#limits = dependencies.limits ?? DEFAULT_ARCHIVE_LIMITS;
  }

  async #releaseForRetry(uploadId: string, code: ZipSourceProviderErrorCode): Promise<never> {
    try {
      await this.#sessions.release(uploadId);
    } catch {
      throw new ZipSourceProviderError('session_unavailable');
    }
    throw new ZipSourceProviderError(code);
  }

  async initiateUpload(requestValue: ZipInitiationRequest): Promise<{
    readonly uploadId: string;
    readonly key: string;
    readonly expiresAt: string;
    readonly parts: readonly MultipartUploadPart[];
  }> {
    const request = snapshotInitiation(requestValue);
    validateFileName(request.fileName);
    validateMediaType(request.mediaType);
    if (
      !Number.isSafeInteger(request.expectedSizeBytes) ||
      request.expectedSizeBytes <= 0 ||
      request.expectedSizeBytes > this.#limits.maxCompressedBytes
    ) {
      throw new ZipSourceProviderError('size');
    }
    validateDigest(request.expectedSha256);
    const nowMs = this.#clock();
    const uploadId = this.#idGenerator();
    if (
      !Number.isFinite(nowMs) ||
      typeof uploadId !== 'string' ||
      !/^[A-Za-z0-9_-]{1,128}$/.test(uploadId)
    ) {
      throw new ZipSourceProviderError('session_unavailable');
    }
    const expiresAtMs = nowMs + this.#ttlMs;
    const expiresAt = new Date(expiresAtMs).toISOString();
    const key = `uploads/${uploadId}/source.zip`;
    let initiated: Awaited<ReturnType<ZipMultipartStorage['initiateMultipart']>>;
    try {
      initiated = await this.#storage.initiateMultipart({
        key,
        mediaType: request.mediaType,
        sizeBytes: request.expectedSizeBytes,
        sha256: request.expectedSha256,
        expiresAt,
      });
    } catch {
      throw new ZipSourceProviderError('storage_unavailable');
    }
    let storageUploadId = '';
    let parts: MultipartUploadPart[];
    try {
      storageUploadId = initiated.storageUploadId;
      if (
        typeof storageUploadId !== 'string' ||
        !storageUploadId ||
        storageUploadId.length > 1_024 ||
        storageUploadId !== storageUploadId.trim() ||
        !Array.isArray(initiated.parts) ||
        initiated.parts.length === 0 ||
        initiated.parts.length > MAX_MULTIPART_PARTS
      ) {
        throw new Error('invalid multipart initiation');
      }
      parts = initiated.parts.map((part, index) => {
        const partNumber = part.partNumber;
        const uploadUrl = part.uploadUrl;
        const partExpiresAt = part.expiresAt;
        if (
          partNumber !== index + 1 ||
          typeof uploadUrl !== 'string' ||
          !uploadUrl ||
          uploadUrl.length > MAX_MULTIPART_URL_LENGTH ||
          uploadUrl.includes('\0') ||
          typeof partExpiresAt !== 'string' ||
          partExpiresAt !== expiresAt
        ) {
          throw new Error('invalid multipart part');
        }
        return { partNumber, uploadUrl, expiresAt: partExpiresAt };
      });
    } catch {
      try {
        if (storageUploadId) {
          await this.#storage.abortMultipart?.({ storageUploadId, key });
        }
      } catch {
        // Cleanup never changes the safe storage error.
      }
      throw new ZipSourceProviderError('storage_unavailable');
    }
    const session: ZipUploadSession = {
      uploadId,
      storageUploadId,
      key,
      fileName: request.fileName,
      mediaType: request.mediaType,
      expectedSizeBytes: request.expectedSizeBytes,
      expectedSha256: request.expectedSha256,
      expectedPartNumbers: parts.map((part) => part.partNumber),
      expiresAtMs,
      status: 'initiated',
    };
    try {
      await this.#sessions.create(session);
    } catch {
      try {
        await this.#storage.abortMultipart?.({ storageUploadId, key });
      } catch {
        // Cleanup never changes the safe session error.
      }
      throw new ZipSourceProviderError('session_unavailable');
    }
    return { uploadId, key, expiresAt, parts };
  }

  async completeUpload(request: ZipCompletionRequest): Promise<{
    readonly descriptor: Extract<
      ReturnType<typeof SourceDescriptorSchema.parse>,
      { readonly kind: 'zip' }
    >;
    readonly artifact: ArtifactReference;
    readonly summary: ValidatedZipSummary;
  }> {
    let uploadId: string;
    let key: string;
    let suppliedParts: readonly MultipartCompletionPart[];
    try {
      uploadId = request.uploadId;
      key = request.key;
      suppliedParts = request.parts;
      if (typeof uploadId !== 'string' || !uploadId || typeof key !== 'string' || !key) {
        throw new Error('invalid completion');
      }
    } catch {
      throw new ZipSourceProviderError('not_found');
    }
    let nowMs: number;
    try {
      nowMs = this.#clock();
    } catch {
      throw new ZipSourceProviderError('session_unavailable');
    }
    let inspection: ZipUploadInspection;
    try {
      inspection = await this.#sessions.inspect({ uploadId, key, nowMs });
    } catch {
      throw new ZipSourceProviderError('session_unavailable');
    }
    if (inspection.status !== 'available') return claimError(inspection.status);
    if (!validSession(inspection.session, 'initiated', uploadId, key, nowMs)) {
      throw new ZipSourceProviderError('session_unavailable');
    }
    const parts = validateCompletionParts(suppliedParts, inspection.session.expectedPartNumbers);
    let claim: ZipUploadClaim;
    try {
      claim = await this.#sessions.claim({ uploadId, key, nowMs });
    } catch {
      throw new ZipSourceProviderError('session_unavailable');
    }
    if (claim.status !== 'claimed') return claimError(claim.status);
    const session = claim.session;
    if (
      !validSession(session, 'claimed', uploadId, key, nowMs) ||
      !sameSessionBasis(inspection.session, session)
    ) {
      return this.#releaseForRetry(uploadId, 'session_unavailable');
    }
    let completed: Awaited<ReturnType<ZipMultipartStorage['completeMultipart']>>;
    try {
      completed = await this.#storage.completeMultipart({
        storageUploadId: session.storageUploadId,
        key: session.key,
        parts,
      });
    } catch {
      return this.#releaseForRetry(session.uploadId, 'storage_unavailable');
    }
    let actualSize: number;
    let actualDigest: string;
    try {
      actualSize = completed.sizeBytes;
      actualDigest = completed.sha256;
    } catch {
      return this.#releaseForRetry(session.uploadId, 'storage_unavailable');
    }
    if (actualSize !== session.expectedSizeBytes) throw new ZipSourceProviderError('length');
    if (actualDigest !== session.expectedSha256 || !/^[0-9a-f]{64}$/.test(actualDigest)) {
      throw new ZipSourceProviderError('digest');
    }
    let summary: ValidatedZipSummary;
    try {
      summary = await validateZipCentralDirectory(
        {
          sizeBytes: actualSize,
          failureCode: 'storage_unavailable',
          readRange: async (start, endExclusive) =>
            this.#storage.readRange({ key: session.key, start, endExclusive }),
          readRanges: async (ranges) => this.#storage.readRanges({ key: session.key, ranges }),
        },
        this.#limits,
      );
    } catch (error) {
      if (error instanceof ZipSourceProviderError && error.code === 'storage_unavailable') {
        return this.#releaseForRetry(session.uploadId, 'storage_unavailable');
      }
      throw error;
    }
    const destinationKey = `sources/sha256/${actualDigest}.zip`;
    let finalized: { readonly bucket: string; readonly artifactId: string };
    try {
      finalized = await this.#storage.finalizeImmutable({
        sourceKey: session.key,
        destinationKey,
        sha256: actualDigest,
        sizeBytes: actualSize,
        mediaType: 'application/zip',
        noOverwrite: true,
      });
    } catch {
      return this.#releaseForRetry(session.uploadId, 'storage_unavailable');
    }
    let bucket: string;
    let artifactId: string;
    try {
      bucket = finalized.bucket;
      artifactId = finalized.artifactId;
      if (
        typeof bucket !== 'string' ||
        !bucket ||
        bucket !== bucket.trim() ||
        typeof artifactId !== 'string' ||
        !artifactId ||
        artifactId !== artifactId.trim()
      ) {
        throw new Error('invalid finalized object');
      }
    } catch {
      return this.#releaseForRetry(session.uploadId, 'storage_unavailable');
    }
    const parsed = SourceDescriptorSchema.safeParse({
      kind: 'zip',
      fileName: session.fileName,
      zipDigest: actualDigest,
      bundle: {
        artifactId,
        kind: 'source',
        bucket,
        key: destinationKey,
        sha256: actualDigest,
        sizeBytes: actualSize,
        mediaType: 'application/zip',
      },
    });
    if (!parsed.success || parsed.data.kind !== 'zip') {
      return this.#releaseForRetry(session.uploadId, 'storage_unavailable');
    }
    try {
      await this.#sessions.markCompleted(session.uploadId);
    } catch {
      return this.#releaseForRetry(session.uploadId, 'session_unavailable');
    }
    return { descriptor: parsed.data, artifact: parsed.data.bundle, summary };
  }
}

export function createZipSourceProvider(
  dependencies: ZipSourceProviderDependencies,
): LiveZipSourceProvider {
  return new LiveZipSourceProvider(dependencies);
}
