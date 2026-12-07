import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const requestId = req.headers.get("x-request-id") || `req-${Date.now()}`;
  try {
    return NextResponse.json({
      status: "alive",
      timestamp: new Date().toISOString(),
      request_id: requestId
    }, {
      status: 200,
      headers: {
        "x-request-id": requestId,
        "Cache-Control": "no-store, max-age=0"
      }
    });
  } catch (err: any) {
    return NextResponse.json({
      status: "error",
      error: err?.message || "Liveness check failed",
      request_id: requestId
    }, { status: 500, headers: { "x-request-id": requestId, "Cache-Control": "no-store, max-age=0" } });
  }
}
