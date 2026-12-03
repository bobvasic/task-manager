/**
 * Helper to gate contract-driven tests on the presence of a module that is
 * owned by another specialist. Tests import the module dynamically once it
 * exists and skip (with a descriptive reason) until then.
 */
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

export function moduleExists(relativePath: string): boolean {
  return existsSync(resolve(process.cwd(), relativePath));
}

export async function importModule<T = Record<string, unknown>>(relativePath: string): Promise<T> {
  return (await import(/* @vite-ignore */ resolve(process.cwd(), relativePath))) as T;
}
