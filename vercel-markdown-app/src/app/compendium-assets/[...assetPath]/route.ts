import { readCompendiumAssetFromSegments } from "@/lib/compendium";

type RouteContext = {
  params: Promise<{
    assetPath: string[];
  }>;
};

export async function GET(_request: Request, context: RouteContext) {
  const { assetPath } = await context.params;
  const asset = await readCompendiumAssetFromSegments(assetPath);

  if (!asset) {
    return new Response("Not found", {
      status: 404,
      headers: {
        "Cache-Control": "no-store",
      },
    });
  }

  return new Response(new Uint8Array(asset.bytes), {
    status: 200,
    headers: {
      "Cache-Control": "public, max-age=31536000, immutable",
      "Content-Type": asset.contentType,
    },
  });
}
