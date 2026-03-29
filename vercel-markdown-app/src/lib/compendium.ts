import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";

export const COMPENDIUM_ROOT = path.join(
  process.cwd(),
  "..",
  "maths-cs-ai-compendium-main",
);

const CONTENT_TYPES: Record<string, string> = {
  ".avif": "image/avif",
  ".gif": "image/gif",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".md": "text/markdown; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".webp": "image/webp",
};

function resolveCompendiumPath(pathSegments: string[]) {
  const targetPath = path.join(COMPENDIUM_ROOT, ...pathSegments);
  const normalizedRoot = path.resolve(COMPENDIUM_ROOT);
  const normalizedTarget = path.resolve(targetPath);

  if (
    normalizedTarget === normalizedRoot ||
    normalizedTarget.startsWith(normalizedRoot + path.sep)
  ) {
    return normalizedTarget;
  }

  return null;
}

async function walkMarkdownFiles(dir: string, prefix = ""): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const files: string[] = [];

  for (const entry of entries) {
    if (entry.name.startsWith(".")) {
      continue;
    }

    const entryAbsPath = path.join(dir, entry.name);
    const entryRelPath = prefix ? path.posix.join(prefix, entry.name) : entry.name;

    if (entry.isDirectory()) {
      const nestedFiles = await walkMarkdownFiles(entryAbsPath, entryRelPath);
      files.push(...nestedFiles);
      continue;
    }

    if (entry.isFile() && entry.name.toLowerCase().endsWith(".md")) {
      files.push(entryRelPath);
    }
  }

  return files;
}

export async function listMarkdownFiles() {
  const files = await walkMarkdownFiles(COMPENDIUM_ROOT);
  files.sort((a, b) => a.localeCompare(b));
  return files;
}

export async function readMarkdownFileFromSegments(segments: string[]) {
  const decodedSegments = segments.map((segment) => decodeURIComponent(segment));
  const relativePath = decodedSegments.join("/");

  if (!relativePath.toLowerCase().endsWith(".md")) {
    return null;
  }

  const resolvedPath = resolveCompendiumPath(decodedSegments);

  if (!resolvedPath) {
    return null;
  }

  try {
    const source = await readFile(resolvedPath, "utf8");
    return { source, relativePath };
  } catch {
    return null;
  }
}

export async function readCompendiumAssetFromSegments(segments: string[]) {
  const decodedSegments = segments.map((segment) => decodeURIComponent(segment));
  const resolvedPath = resolveCompendiumPath(decodedSegments);

  if (!resolvedPath) {
    return null;
  }

  try {
    const fileInfo = await stat(resolvedPath);

    if (!fileInfo.isFile()) {
      return null;
    }

    const bytes = await readFile(resolvedPath);
    const extension = path.extname(resolvedPath).toLowerCase();
    const contentType = CONTENT_TYPES[extension] ?? "application/octet-stream";

    return { bytes, contentType };
  } catch {
    return null;
  }
}
