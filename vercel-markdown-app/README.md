This is a simple Next.js app that renders markdown documents from the compendium at `../maths-cs-ai-compendium-main`.

## Local Development

Install dependencies and run the dev server from this folder:

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

The home page lists available `.md` files, and each file is rendered at `/doc/...`.

## Structure

- App: `vercel-markdown-app`
- Markdown source: `maths-cs-ai-compendium-main`
- Index page: `src/app/page.tsx`
- Dynamic renderer route: `src/app/doc/[...slug]/page.tsx`
- Markdown conversion utility: `src/lib/markdown.ts`
- File discovery utility: `src/lib/compendium.ts`

## Deploy to Vercel

1. Import this repository into Vercel.
2. Set the project Root Directory to `vercel-markdown-app`.
3. Keep build command as `npm run build` and output as default for Next.js.
4. Deploy.

`next.config.ts` sets `outputFileTracingRoot` to the repository root so markdown files outside the app folder are available in deployment.

## Notes

- The markdown renderer is intentionally lightweight and supports common markdown features (headings, lists, links, emphasis, inline code, and fenced code blocks).
- If you want full GitHub-flavored markdown support, you can swap in a library such as `react-markdown` + `remark-gfm`.
