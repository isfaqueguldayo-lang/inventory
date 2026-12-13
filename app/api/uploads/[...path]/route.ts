import { NextResponse } from "next/server";
import { readFile } from "node:fs/promises";
import path from "node:path";

const CONTENT_TYPES: Record<string, string> = {
    jpg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
    gif: "image/gif",
};

const FILENAME_PATTERN =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(?:jpg|png|webp|gif)$/i;

export async function GET(
    _request: Request,
    { params }: { params: Promise<{ path: string[] }> }
) {
    const { path: segments } = await params;
    if (
        segments.length !== 2 ||
        !["products", "shop"].includes(segments[0]) ||
        !FILENAME_PATTERN.test(segments[1])
    ) {
        return NextResponse.json({ error: "Image not found" }, { status: 404 });
    }

    const root = path.resolve(
        process.env.UPLOADS_DIR ?? path.join(/*turbopackIgnore: true*/ process.cwd(), "public", "uploads")
    );
    const filename = path.resolve(root, segments[0], segments[1]);
    if (!filename.startsWith(`${root}${path.sep}`)) {
        return NextResponse.json({ error: "Image not found" }, { status: 404 });
    }

    try {
        const content = await readFile(filename);
        const extension = path.extname(filename).slice(1).toLowerCase();
        return new NextResponse(new Uint8Array(content), {
            headers: {
                "Content-Type": CONTENT_TYPES[extension],
                "Cache-Control": "public, max-age=31536000, immutable",
                "X-Content-Type-Options": "nosniff",
            },
        });
    } catch (error) {
        if (error instanceof Error && "code" in error && error.code === "ENOENT") {
            return NextResponse.json({ error: "Image not found" }, { status: 404 });
        }
        throw error;
    }
}
