import { errorResponse } from "@/lib/api/responses";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const target = url.searchParams.get("url")?.trim();

    if (!target) {
      throw new Error("url이 필요합니다.");
    }

    const targetUrl = new URL(target);
    if (targetUrl.protocol !== "https:" && targetUrl.protocol !== "http:") {
      throw new Error("허용되지 않은 이미지 주소입니다.");
    }

    const response = await fetch(targetUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0",
      },
    });

    if (!response.ok || !response.body) {
      throw new Error("이미지 다운로드에 실패했습니다.");
    }

    return new Response(response.body, {
      headers: {
        "Content-Type": response.headers.get("content-type") ?? "application/octet-stream",
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
