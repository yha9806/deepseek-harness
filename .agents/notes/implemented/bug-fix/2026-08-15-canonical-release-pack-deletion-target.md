# Agent Note: Canonicalize release-pack deletion ancestors

Status: implemented

English | [中文](2026-08-15-canonical-release-pack-deletion-target.zh.md)

## Problem

`scripts/release/pack.ts` recursively removes its output directory before packing. A lexical containment check rejects the repository root and its ancestors, but `rmSync` resolves symlinks in intermediate path components. An output such as `parent-link/repository` can therefore appear below the repository while its physical deletion target is the repository root, so the release command deletes its own checkout before packing.

The final path entry has different semantics: recursive `rmSync` unlinks a final symlink instead of traversing it. Resolving the complete destination would reject that safe operation and would fail for the ordinary case where the output directory does not exist yet.

## Decision

Release packing validates both the lexical destination and its physical deletion target. The physical check resolves the nearest existing ancestor of the destination parent, appends any missing path suffix and the final path component without following the final entry, and compares the result with the canonical repository root. A destination that is the repository root or one of its ancestors under either interpretation fails before any version check or deletion.

This keeps missing output directories, ordinary repository children, and sibling staging directories available while rejecting POSIX symlinks or Windows junctions in ancestor components that route deletion back through the repository.

## Verification

The release-pack test starts the real TypeScript script in a disposable repository, places a symlink or junction in an output ancestor that resolves the destination back to the repository root, and verifies that a repository sentinel survives the rejected command. The same suite retains the empty-output and lexical-ancestor regressions.

## Alternatives considered

**Normalize only empty, `.` and `..` output values.** Rejected because absolute ancestors and symlinked ancestor components reach the same destructive target without using those spellings.

**Resolve the complete destination with `realpathSync`.** Rejected because the destination commonly does not exist before packing, and following the final entry disagrees with `rmSync`, which unlinks a final symlink rather than traversing it.

**Confine all pack output beneath the repository.** Rejected because a caller may intentionally stage release artifacts in a sibling or other external directory; the safety invariant is that recursive deletion must not include the repository, not that all output belongs inside it.

## Consequences

Static symlink and junction ancestors cannot bypass repository-root protection, and the guard still permits missing destinations and final symlinks according to the deletion operation's own semantics. Validation adds one synchronous realpath walk before packing. A hostile same-user process can still race by replacing an ancestor after validation; the release script provides fail-fast configuration safety, not race-free deletion against concurrent filesystem mutation.
