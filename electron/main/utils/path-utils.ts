import { existsSync, statSync } from 'fs';
import { isAbsolute, normalize, resolve } from 'path';

export function normalizeAbsolutePath(inputPath: string): string {
  return normalize(resolve(inputPath.trim()));
}

export function isExistingDirectory(inputPath: string): boolean {
  try {
    return existsSync(inputPath) && statSync(inputPath).isDirectory();
  } catch {
    return false;
  }
}

export function resolveCodingTargetPath(repoRootPath: string, targetPath: string): string {
  const trimmed = targetPath.trim();
  if (isAbsolute(trimmed)) {
    return normalize(trimmed);
  }
  return normalize(resolve(repoRootPath, trimmed));
}

export function codingTargetExists(repoRootPath: string, targetPath: string): boolean {
  try {
    const resolved = resolveCodingTargetPath(repoRootPath, targetPath);
    return existsSync(resolved);
  } catch {
    return false;
  }
}

export function toKebabSlug(input: string): string {
  const cleaned = input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'milestone';
}

export function normalizeTaskTitle(title: string): string {
  return title.trim().toLowerCase().replace(/\s+/g, ' ');
}
