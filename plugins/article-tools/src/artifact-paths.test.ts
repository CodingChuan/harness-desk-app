import { describe, expect, it } from 'vitest'
import { artifactPathKey, dedupeArtifactPaths } from './artifact-paths'

describe('artifact path deduplication', () => {
  it('treats Windows slash variants as the same artifact', () => {
    const backslashPath = String.raw`C:\Users\cmc\Desktop\review.md`
    const forwardSlashPath = 'C:/Users/cmc/Desktop/review.md'

    expect(artifactPathKey(backslashPath)).toBe(artifactPathKey(forwardSlashPath))
    expect(dedupeArtifactPaths([backslashPath, forwardSlashPath])).toEqual([backslashPath])
  })

  it('deduplicates Windows path casing while preserving the first value', () => {
    const first = String.raw`C:\Users\cmc\Desktop\Review.md`
    const duplicate = String.raw`c:\users\CMC\desktop\review.md`

    expect(dedupeArtifactPaths([first, duplicate])).toEqual([first])
  })

  it('keeps distinct artifacts', () => {
    expect(dedupeArtifactPaths(['review.md', 'checklist.md'])).toHaveLength(2)
  })
})
