/**
 * Build a stable comparison key without changing the path shown to the user.
 * Windows paths are case-insensitive and may arrive with either slash style.
 */
export function artifactPathKey(path: string): string {
  const windowsPath = /^[A-Za-z]:[\\/]/u.test(path) || /^(?:\\\\|\/\/)/u.test(path)
  const normalized = path.replace(/\\/gu, '/').replace(/\/{2,}/gu, '/')
  return windowsPath ? normalized.toLowerCase() : normalized
}

/** Keep the first representation of each physical path. */
export function dedupeArtifactPaths(paths: readonly string[]): string[] {
  const seen = new Set<string>()
  const unique: string[] = []
  for (const path of paths) {
    const key = artifactPathKey(path)
    if (seen.has(key)) continue
    seen.add(key)
    unique.push(path)
  }
  return unique
}
