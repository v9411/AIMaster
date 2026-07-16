import { errorResponse, successResponse } from "@/lib/api/responses";

export const runtime = "nodejs";

function stripTags(value: string): string {
  return value.replace(/<[^>]*>/g, "");
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const query = url.searchParams.get("query")?.trim() ?? "";
    const display = Number(url.searchParams.get("display") ?? "20");
    const start = Number(url.searchParams.get("start") ?? "1");

    if (!query) {
      throw new Error("검색어가 필요합니다.");
    }

    const clientId = process.env.NAVER_CLIENT_ID?.trim();
    const clientSecret = process.env.NAVER_CLIENT_SECRET?.trim();

    if (!clientId || !clientSecret) {
      throw new Error("NAVER_CLIENT_ID, NAVER_CLIENT_SECRET 환경변수가 필요합니다.");
    }

    const apiUrl = new URL("https://openapi.naver.com/v1/search/image.json");
    apiUrl.searchParams.set("query", query);
    apiUrl.searchParams.set("display", String(Math.min(Math.max(display, 1), 20)));
    apiUrl.searchParams.set("start", String(Math.max(start, 1)));
    apiUrl.searchParams.set("sort", "sim");

    const response = await fetch(apiUrl, {
      headers: {
        "X-Naver-Client-Id": clientId,
        "X-Naver-Client-Secret": clientSecret,
      },
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error("Naver API Error:", response.status, errorText);
      throw new Error(`네이버 이미지 검색 호출에 실패했습니다. (상태 코드: ${response.status}, 메시지: ${errorText})`);
    }

    const payload = (await response.json()) as {
      total?: number;
      start?: number;
      display?: number;
      items?: Array<{
        title?: string;
        link?: string;
        thumbnail?: string;
        sizeheight?: string;
        sizewidth?: string;
      }>;
    };

    const items = (payload.items ?? []).map((item) => ({
      title: stripTags(item.title ?? ""),
      link: item.link ?? "",
      thumbnail: item.thumbnail ?? "",
      sizeheight: item.sizeheight,
      sizewidth: item.sizewidth,
    })).filter((item) => item.link && item.thumbnail);

    return successResponse({
      total: payload.total ?? 0,
      start: payload.start ?? 1,
      display: payload.display ?? items.length,
      items,
    });
  } catch (error) {
    return errorResponse(error);
  }
}
