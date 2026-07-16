import type {
  AssemblyMemberHistoryResponse,
  ApiErrorPayload,
  ApiSuccess,
  CreatePersonResponse,
  DeletePersonResponse,
  NaverImageSearchResponse,
  RecognizeResponse,
  RegisterPersonResponse,
} from "@/lib/types/api";

type ApiResponse<T> = ApiSuccess<T> | ApiErrorPayload;

async function parseJson<T>(response: Response): Promise<ApiResponse<T>> {
  return (await response.json()) as ApiResponse<T>;
}

function getErrorMessage(payload: ApiErrorPayload | undefined, fallback: string): string {
  return payload?.error.message ?? fallback;
}

export async function createPerson(input: {
  name: string;
  specialNote?: string;
}): Promise<CreatePersonResponse> {
  const response = await fetch("/api/persons", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      name: input.name,
      specialNote: input.specialNote,
    }),
  });

  const payload = await parseJson<CreatePersonResponse>(response);
  if (!response.ok || !payload.success) {
    throw new Error(
      getErrorMessage(
        payload.success ? undefined : payload,
        "인물 생성 요청에 실패했습니다.",
      ),
    );
  }

  return payload.data;
}

export async function deletePerson(personId: string): Promise<DeletePersonResponse> {
  const response = await fetch(`/api/persons?personId=${encodeURIComponent(personId)}`, {
    method: "DELETE",
  });

  const payload = await parseJson<DeletePersonResponse>(response);
  if (!response.ok || !payload.success) {
    throw new Error(
      getErrorMessage(
        payload.success ? undefined : payload,
        "인물 삭제 요청에 실패했습니다.",
      ),
    );
  }

  return payload.data;
}

export async function uploadPersonImages(input: {
  personId: string;
  files: File[];
  assemblyHistory?: AssemblyMemberHistoryResponse | null;
}): Promise<RegisterPersonResponse> {
  const formData = new FormData();
  formData.append("personId", input.personId);
  input.files.forEach((file) => formData.append("images", file));
  if (input.assemblyHistory) {
    formData.append("assemblyHistory", JSON.stringify(input.assemblyHistory));
  }

  const response = await fetch("/api/persons-upload", {
    method: "POST",
    body: formData,
  });

  const payload = await parseJson<RegisterPersonResponse>(response);
  if (!response.ok || !payload.success) {
    throw new Error(
      getErrorMessage(
        payload.success ? undefined : payload,
        "이미지 업로드 요청에 실패했습니다.",
      ),
    );
  }

  return payload.data;
}

export async function registerPersonWithImages(input: {
  name: string;
  specialNote?: string;
  files: File[];
  assemblyHistory?: AssemblyMemberHistoryResponse | null;
}): Promise<RegisterPersonResponse> {
  const created = await createPerson({
    name: input.name,
    specialNote: input.specialNote,
  });
  return uploadPersonImages({
    personId: created.person.personId,
    files: input.files,
    assemblyHistory: input.assemblyHistory ?? null,
  });
}

export async function recognizeImage(file: File): Promise<RecognizeResponse> {
  const formData = new FormData();
  formData.append("image", file);

  const response = await fetch("/api/recognize", {
    method: "POST",
    body: formData,
  });

  const payload = await parseJson<RecognizeResponse>(response);
  if (!response.ok || !payload.success) {
    throw new Error(
      getErrorMessage(
        payload.success ? undefined : payload,
        "인물 판별 요청에 실패했습니다.",
      ),
    );
  }

  return payload.data;
}

export async function searchNaverImageCandidates(query: string): Promise<NaverImageSearchResponse> {
  const response = await fetch(`/api/naver-image-search?query=${encodeURIComponent(query)}&display=20`, {
    method: "GET",
  });

  const payload = await parseJson<NaverImageSearchResponse>(response);
  if (!response.ok || !payload.success) {
    throw new Error(
      getErrorMessage(
        payload.success ? undefined : payload,
        "네이버 이미지 검색에 실패했습니다.",
      ),
    );
  }

  return payload.data;
}

export async function searchAssemblyMemberHistory(query: string): Promise<AssemblyMemberHistoryResponse> {
  const response = await fetch(`/api/assembly-member?query=${encodeURIComponent(query)}`, {
    method: "GET",
  });

  const payload = await parseJson<AssemblyMemberHistoryResponse>(response);
  if (!response.ok || !payload.success) {
    throw new Error(
      getErrorMessage(
        payload.success ? undefined : payload,
        "국회의원 이력 조회에 실패했습니다.",
      ),
    );
  }

  return payload.data;
}

export async function downloadRemoteImageAsFile(input: {
  url: string;
  fileName: string;
}): Promise<File> {
  const response = await fetch(`/api/image-proxy?url=${encodeURIComponent(input.url)}`, {
    method: "GET",
  });

  if (!response.ok) {
    throw new Error("이미지 다운로드에 실패했습니다.");
  }

  const blob = await response.blob();
  const type = blob.type || response.headers.get("content-type") || "application/octet-stream";
  return new File([blob], input.fileName, { type });
}
