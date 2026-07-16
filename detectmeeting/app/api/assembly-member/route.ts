import { errorResponse, successResponse } from "@/lib/api/responses";

export const runtime = "nodejs";

const DEFAULT_BASE_URL = "https://open.assembly.go.kr/portal/openapi";

interface AssemblyMemberItem {
  memberCode: string;
  name: string;
  chineseName?: string;
  englishName?: string;
  birthDate?: string;
  positionName?: string;
  partyName?: string;
  districtName?: string;
  districtDivisionName?: string;
  committeeName?: string;
  affiliatedCommitteeName?: string;
  reelectionType?: string;
  electedTerms?: string;
  gender?: string;
  phoneNumber?: string;
  emailAddress?: string;
  homepageUrl?: string;
  assistants?: string;
  secretaries?: string;
  staff?: string;
  history?: string;
  officeRoom?: string;
  photoUrl?: string;
}

function decodeHtmlEntities(value: string): string {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&middot;/g, "·")
    .replace(/&#160;/g, " ")
    .replace(/&#(\d+);/g, (_, code: string) => {
      const charCode = Number(code);
      return Number.isFinite(charCode) ? String.fromCharCode(charCode) : _;
    });
}

function cleanText(value: string | undefined): string {
  return decodeHtmlEntities((value ?? "").replace(/<[^>]*>/g, "").trim());
}

function extractTag(block: string, tagName: string): string {
  const match = block.match(new RegExp(`<${tagName}>([\\s\\S]*?)</${tagName}>`));
  return match ? cleanText(match[1]) : "";
}

function parseRows(xml: string): AssemblyMemberItem[] {
  const rows = [...xml.matchAll(/<row>([\s\S]*?)<\/row>/g)];

  return rows
    .map((match) => {
      const row = match[1];
      return {
        memberCode: extractTag(row, "NAAS_CD"),
        name: extractTag(row, "NAAS_NM"),
        chineseName: extractTag(row, "NAAS_CH_NM") || undefined,
        englishName: extractTag(row, "NAAS_EN_NM") || undefined,
        birthDate: extractTag(row, "BIRDY_DT") || undefined,
        positionName: extractTag(row, "DTY_NM") || undefined,
        partyName: extractTag(row, "PLPT_NM") || undefined,
        districtName: extractTag(row, "ELECD_NM") || undefined,
        districtDivisionName: extractTag(row, "ELECD_DIV_NM") || undefined,
        committeeName: extractTag(row, "CMIT_NM") || undefined,
        affiliatedCommitteeName: extractTag(row, "BLNG_CMIT_NM") || undefined,
        reelectionType: extractTag(row, "RLCT_DIV_NM") || undefined,
        electedTerms: extractTag(row, "GTELT_ERACO") || undefined,
        gender: extractTag(row, "NTR_DIV") || undefined,
        phoneNumber: extractTag(row, "NAAS_TEL_NO") || undefined,
        emailAddress: extractTag(row, "NAAS_EMAIL_ADDR") || undefined,
        homepageUrl: extractTag(row, "NAAS_HP_URL") || undefined,
        assistants: extractTag(row, "AIDE_NM") || undefined,
        secretaries: extractTag(row, "CHF_SCRT_NM") || undefined,
        staff: extractTag(row, "SCRT_NM") || undefined,
        history: extractTag(row, "BRF_HST") || undefined,
        officeRoom: extractTag(row, "OFFM_RNUM_NO") || undefined,
        photoUrl: extractTag(row, "NAAS_PIC") || undefined,
      };
    })
    .filter((item) => item.memberCode && item.name);
}

function parseTotalCount(xml: string): number {
  const match = xml.match(/<list_total_count>(\d+)<\/list_total_count>/);
  return match ? Number(match[1]) : 0;
}

function parseResult(xml: string): { code: string; message: string } | null {
  const resultMatch = xml.match(/<RESULT>[\s\S]*?<CODE>([\s\S]*?)<\/CODE>[\s\S]*?<MESSAGE>([\s\S]*?)<\/MESSAGE>[\s\S]*?<\/RESULT>/);
  if (!resultMatch) {
    return null;
  }

  return {
    code: cleanText(resultMatch[1]),
    message: cleanText(resultMatch[2]),
  };
}

function normalizeServiceKey(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const query = url.searchParams.get("query")?.trim() ?? "";

    if (!query) {
      throw new Error("검색할 이름이 필요합니다.");
    }

    const serviceKey = process.env.ASSEMBLY_API_SERVICE_KEY?.trim();
    const baseUrl = process.env.ASSEMBLY_API_BASE_URL?.trim() || DEFAULT_BASE_URL;

    const apiUrl = new URL(`${baseUrl.replace(/\/+$/, "")}/ALLNAMEMBER`);
    if (serviceKey) {
      apiUrl.searchParams.set("serviceKey", normalizeServiceKey(serviceKey));
    }
    apiUrl.searchParams.set("NAAS_NM", query);

    const response = await fetch(apiUrl, {
      method: "GET",
    });

    if (!response.ok) {
      throw new Error("국회의원 이력 API 호출에 실패했습니다.");
    }

    const xml = await response.text();
    const result = parseResult(xml);
    if (result && result.code && result.code !== "INFO-000") {
      throw new Error(result.message || "국회의원 이력 조회에 실패했습니다.");
    }

    const items = parseRows(xml);

    return successResponse({
      query,
      total: parseTotalCount(xml) || items.length,
      items,
    });
  } catch (error) {
    return errorResponse(error);
  }
}
