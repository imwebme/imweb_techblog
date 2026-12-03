import type { ExtendedRecordMap } from "notion-types"
import { fetchPage } from "./client"
import { enrichAllUsers } from "./enrichUsers"
import { getPosts, getPreviewPosts } from "./getPosts"
import type { TPost } from "@/types"

// 슬러그로 단일 글을 찾고, 본문 렌더링에 필요한 recordMap 까지 함께 반환합니다.
// recordMap 은 react-notion-x 의 <NotionRenderer recordMap={...} /> 에 그대로 전달됩니다.
export async function getPostBySlug(
  slug: string
): Promise<(TPost & { recordMap: ExtendedRecordMap }) | null> {
  const post = (await getPosts()).find((p) => p.slug === slug)
  return post ? withRecordMap(post) : null
}

// 미리보기(상태 Preview) 글을 슬러그로 찾는다. 발행 글과는 슬러그 공간이 따로다.
export async function getPreviewBySlug(
  slug: string
): Promise<(TPost & { recordMap: ExtendedRecordMap }) | null> {
  const post = (await getPreviewPosts()).find((p) => p.slug === slug)
  return post ? withRecordMap(post) : null
}

const withRecordMap = async (
  post: TPost
): Promise<TPost & { recordMap: ExtendedRecordMap }> => {
  const recordMap = await fetchPage(post.id)
  await enrichAllUsers(recordMap)
  sanitizeRecordMap(recordMap)
  return { ...post, recordMap }
}

// recordMap 은 페이지 props 로 HTML 과 /_next/data JSON 에 통째로 실린다.
// 렌더링에 쓰지 않으면서 크거나 민감한 필드를 배포 전에 지운다.
//
// - block.crdt_data: 노션 동시 편집 이력. 글에 따라 노션 데이터의 80% 이상
//   (큰 글 710KB 중 595KB). react-notion-x·notion-utils·우리 코드 모두 안 읽는다.
// - block.permissions: 페이지 공유 설정. 렌더링에 안 쓰인다.
// - team: 노션 워크스페이스 팀 정보. 렌더링에 안 쓰인다.
// - notion_user: 멘션·작성자 표시에 필요한 필드만 남긴다. 공개 페이지 응답의
//   email 은 지금 빈 값이지만 필드 자체는 오므로, 노션 응답이 바뀌어도
//   이메일 같은 값이 정적 HTML 에 실리지 않게 허용 목록으로 거른다.
const USER_FIELDS = ["id", "name", "given_name", "family_name", "profile_photo"]

export const sanitizeRecordMap = (recordMap: ExtendedRecordMap): void => {
  for (const record of Object.values(recordMap.block || {})) {
    // notion-client 는 { value: { value: block } } 로 이중 래핑하기도 하므로 끝까지 내려간다.
    let node: any = record
    while (node && typeof node === "object") {
      delete node.crdt_data
      delete node.permissions
      node = node.value
    }
  }

  delete (recordMap as any).team

  for (const record of Object.values(recordMap.notion_user || {})) {
    let node: any = record
    while (node?.value && typeof node.value === "object") node = node.value
    if (!node || typeof node !== "object") continue
    for (const key of Object.keys(node)) {
      if (!USER_FIELDS.includes(key)) delete node[key]
    }
  }
}
