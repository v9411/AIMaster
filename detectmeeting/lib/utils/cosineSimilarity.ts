export function cosineSimilarity(left: number[], right: number[]): number {
  if (left.length === 0 || right.length === 0 || left.length !== right.length) {
    throw new Error("임베딩 길이가 올바르지 않습니다.");
  }

  let dot = 0;
  let leftNorm = 0;
  let rightNorm = 0;

  for (let index = 0; index < left.length; index += 1) {
    dot += left[index] * right[index];
    leftNorm += left[index] * left[index];
    rightNorm += right[index] * right[index];
  }

  if (leftNorm === 0 || rightNorm === 0) {
    throw new Error("0 벡터 임베딩은 비교할 수 없습니다.");
  }

  return dot / (Math.sqrt(leftNorm) * Math.sqrt(rightNorm));
}
