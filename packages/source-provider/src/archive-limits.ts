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
