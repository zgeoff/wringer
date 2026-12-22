// The disk operations that keep a command's evidence in the run's folder.
export interface EvidenceFiles {
  readonly createDirectory: (path: string) => Promise<void>;

  // False, with nothing written, when the path exists.
  readonly writeNewFile: (
    path: string,
    bytes: Uint8Array,
    options?: NewFileOptions,
  ) => Promise<boolean>;
  readonly readBytes: (path: string) => Promise<Uint8Array>;

  // Null for a path that does not exist.
  readonly inspectFile: (path: string) => Promise<FileFacts | null>;
}

export interface NewFileOptions {
  // The file's modified time; without one, the time of the write.
  readonly modifiedAtMs?: number | undefined;
}

export interface FileFacts {
  // The path after symlinks are resolved.
  readonly realPath: string;

  // From lstat: a symlink is not a regular file.
  readonly isRegularFile: boolean;

  // Rounded down to a whole millisecond.
  readonly modifiedAtMs: number;
}
