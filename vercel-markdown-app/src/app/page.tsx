import Link from "next/link";
import { listMarkdownFiles } from "@/lib/compendium";

type TreeNode = {
  children: Map<string, TreeNode>;
  filePath?: string;
  label: string;
};

function toDocHref(relativePath: string) {
  const segments = relativePath.split("/").map((segment) => encodeURIComponent(segment));
  return `/doc/${segments.join("/")}`;
}

function buildTree(paths: string[]) {
  const root: TreeNode = {
    children: new Map(),
    label: "root",
  };

  for (const filePath of paths) {
    const parts = filePath.split("/");
    let cursor = root;

    for (let index = 0; index < parts.length; index += 1) {
      const part = parts[index];
      const existingChild = cursor.children.get(part);
      const nextNode: TreeNode =
        existingChild ??
        {
          children: new Map(),
          label: part,
        };

      if (!existingChild) {
        cursor.children.set(part, nextNode);
      }

      if (index === parts.length - 1) {
        nextNode.filePath = filePath;
      }

      cursor = nextNode;
    }
  }

  return root;
}

function renderTree(node: TreeNode) {
  const entries = Array.from(node.children.entries()).sort(([a], [b]) => a.localeCompare(b));

  return (
    <ul className="space-y-2">
      {entries.map(([name, child]) => {
        const isFile = Boolean(child.filePath);

        if (isFile && child.filePath) {
          return (
            <li key={child.filePath}>
              <Link href={toDocHref(child.filePath)} className="text-sm text-blue-700 hover:underline">
                {name}
              </Link>
            </li>
          );
        }

        return (
          <li key={name}>
            <details open>
              <summary className="cursor-pointer select-none text-sm font-semibold text-slate-700">
                {name}
              </summary>
              <div className="mt-2 border-l border-slate-200 pl-4">{renderTree(child)}</div>
            </details>
          </li>
        );
      })}
    </ul>
  );
}

export default async function Home() {
  const files = await listMarkdownFiles();
  const fileTree = buildTree(files);

  return (
    <main className="mx-auto w-full max-w-5xl px-6 py-10">
      <h1 className="text-3xl font-bold">Compendium Markdown Viewer</h1>
      <p className="mt-3 text-sm text-slate-600">
        Browse the nested table of contents below and open any markdown document.
      </p>

      <div className="mt-8 rounded-xl border border-slate-200 bg-white p-5">
        {renderTree(fileTree)}
      </div>
    </main>
  );
}
