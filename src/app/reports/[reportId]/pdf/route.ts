import { NextRequest, NextResponse } from "next/server";
import { requireWorkspace } from "@/lib/access";
import { downloadReport } from "@/lib/services/reports";
import { AppError } from "@/lib/errors";
import { rateLimit } from "@/lib/rate-limit";

export async function GET(request: NextRequest, context: { params: Promise<{ reportId: string }> }) {
  const { reportId } = await context.params;
  const slug = request.nextUrl.searchParams.get("practice");
  if (!slug) return new NextResponse(null, { status: 404 });
  try {
    const workspace = await requireWorkspace(slug);
    if (!rateLimit(`export:${workspace.user.id}`, 20, 60_000)) return new NextResponse(null, { status: 429 });
    const file = await downloadReport(workspace, reportId);
    return new NextResponse(new Uint8Array(file.bytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="report-${file.fileId}.pdf"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    const status = error instanceof AppError ? error.status : 404;
    return new NextResponse(null, { status: status === 403 ? 403 : 404 });
  }
}
