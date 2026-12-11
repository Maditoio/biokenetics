import { NextRequest, NextResponse } from "next/server";
import { requireWorkspace } from "@/lib/access";
import { downloadAttachment } from "@/lib/services/attachments";
import { AppError } from "@/lib/errors";

export async function GET(request: NextRequest, context: { params: Promise<{ attachmentId: string }> }) {
  const { attachmentId } = await context.params;
  const slug = request.nextUrl.searchParams.get("practice");
  if (!slug) return new NextResponse(null, { status: 404 });
  try {
    const workspace = await requireWorkspace(slug);
    const file = await downloadAttachment(workspace, attachmentId);
    return new NextResponse(new Uint8Array(file.bytes), {
      headers: {
        "Content-Type": file.row.contentType,
        "Content-Disposition": `attachment; filename="${file.row.originalName.replace(/"/g, "")}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    const status = error instanceof AppError ? error.status : 404;
    return new NextResponse(null, { status: status === 403 ? 403 : 404 });
  }
}
