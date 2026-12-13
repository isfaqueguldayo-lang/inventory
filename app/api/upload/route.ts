import { NextRequest, NextResponse } from "next/server";
import { apiAnyPermissionGuard, apiPermissionGuard } from "@/lib/rbac";
import { writeFile, mkdir } from "fs/promises";
import path from "path";
import { randomUUID } from "crypto";

const MAX_SIZE_BYTES = 5 * 1024 * 1024; // 5MB

// The file extension and content type are decided by what the bytes REALLY
// are, never by the filename / MIME type the browser claims (otherwise a
// "photo.html" labelled image/png would be stored and served as a web page).
const EXT_BY_TYPE: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/gif": "gif",
};

function detectImageType(b: Buffer): string | null {
    if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
    if (
        b.length >= 8 &&
        b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    )
        return "image/png";
    if (b.length >= 6 && ["GIF87a", "GIF89a"].includes(b.subarray(0, 6).toString("ascii")))
        return "image/gif";
    if (
        b.length >= 12 &&
        b.subarray(0, 4).toString("ascii") === "RIFF" &&
        b.subarray(8, 12).toString("ascii") === "WEBP"
    )
        return "image/webp";
    return null;
}

export async function POST(request: NextRequest) {
    try {
        const initialDenied = await apiAnyPermissionGuard(["products.manage", "settings.manage"]);
        if (initialDenied) return initialDenied;

        const formData = await request.formData();
        const file = formData.get("file");
        const folder = formData.get("folder") === "shop" ? "shop" : "products";
        const denied = await apiPermissionGuard(folder === "shop" ? "settings.manage" : "products.manage");
        if (denied) return denied;

        if (!file || !(file instanceof File)) {
            return NextResponse.json({ error: "No file provided" }, { status: 400 });
        }

        if (file.size > MAX_SIZE_BYTES) {
            return NextResponse.json(
                { error: "File is too large. Maximum size is 5MB." },
                { status: 400 }
            );
        }

        const buffer = Buffer.from(await file.arrayBuffer());
        const type = detectImageType(buffer);

        if (!type) {
            return NextResponse.json(
                { error: "Unsupported file type. Use JPEG, PNG, WEBP or GIF." },
                { status: 400 }
            );
        }

        const filename = `${randomUUID()}.${EXT_BY_TYPE[type]}`;

        // Production on Vercel: disk is read-only, so use Vercel Blob.
        if (process.env.BLOB_READ_WRITE_TOKEN) {
            const { put } = await import("@vercel/blob");
            const blob = await put(`${folder}/${filename}`, buffer, {
                access: "public",
                contentType: type,
            });
            return NextResponse.json({ url: blob.url });
        }

        if (process.env.VERCEL) {
            return NextResponse.json(
                { error: "Image storage is not configured (set BLOB_READ_WRITE_TOKEN)." },
                { status: 501 }
            );
        }

        // Desktop builds store uploads beside the persistent SQLite database.
        const persistentUploadDir = process.env.UPLOADS_DIR;
        const uploadDir = persistentUploadDir
            ? path.join(persistentUploadDir, folder)
            : path.join(/*turbopackIgnore: true*/ process.cwd(), "public", "uploads", ...(folder === "shop" ? ["shop"] : []));
        await mkdir(uploadDir, { recursive: true });
        await writeFile(path.join(uploadDir, filename), buffer);

        if (persistentUploadDir) {
            return NextResponse.json({ url: `/api/uploads/${folder}/${filename}` });
        }

        return NextResponse.json({ url: `/uploads/${folder === "shop" ? "shop/" : ""}${filename}` });
    } catch (error) {
        console.error("Upload error:", error);
        return NextResponse.json(
            { error: "Failed to upload file" },
            { status: 500 }
        );
    }
}
