// 미리보기 주소(/preview/<토큰>/...)에 쓰는 토큰.
//
// 저장소가 공개라서 토큰을 코드에 적으면 누구나 볼 수 있다. GitHub Secret
// PREVIEW_TOKEN 을 빌드 환경변수로만 받는다. 값이 없거나 너무 짧으면
// 미리보기 페이지를 아예 만들지 않는다 (추측 가능한 주소로 새지 않도록).
const TOKEN_RE = /^[A-Za-z0-9_-]{16,}$/

export const getPreviewToken = (): string | null => {
  const token = process.env.PREVIEW_TOKEN?.trim()
  if (!token) return null
  if (!TOKEN_RE.test(token)) {
    console.warn(
      "[preview] PREVIEW_TOKEN 은 영문·숫자·_- 16자 이상이어야 합니다. 미리보기 페이지를 만들지 않습니다."
    )
    return null
  }
  return token
}
