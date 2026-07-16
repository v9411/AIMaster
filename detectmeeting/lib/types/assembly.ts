export interface AssemblyMemberHistoryItem {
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

export interface AssemblyMemberHistoryResponse {
  query: string;
  total: number;
  items: AssemblyMemberHistoryItem[];
}

export type StoredAssemblyMemberHistoryItem = Omit<AssemblyMemberHistoryItem, "photoUrl">;

export interface PersonAssemblyHistoryRecord {
  personId: string;
  query: string;
  total: number;
  items: StoredAssemblyMemberHistoryItem[];
  createdAt: string;
  updatedAt: string;
}
