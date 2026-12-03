import type { ExtendedRecordMap } from "notion-types"
import { fetchPage } from "./client"
import { enrichAuthorUsers } from "./enrichUsers"
import { findPropId, mapBlockToPost, unwrap } from "./mapPage"
import type { TPost } from "@/types"

const CONFIG = require("../../../site.config")

// 노션 DB 는 한 빌드에서 여러 페이지(/, /tags, /search, /posts/[slug]) 의
// getStaticProps/Paths 가 동시에 요청합니다. 동일한 DB 를 매번 새로 fetch 하지
// 않도록 production 빌드에서는 첫 fetch 결과를 모듈 캐시에 보관합니다.
// dev 모드에서는 노션 변경이 즉시 반영되어야 해서 캐시하지 않습니다.
const SHOULD_MEMO = process.env.NODE_ENV === "production"
let cachedSnapshot: Promise<DbSnapshot> | null = null

export type DbSnapshot = {
  posts: TPost[]
  // 상태가 Preview 인 글. 목록·태그·검색·RSS·사이트맵에는 넣지 않고
  // /preview/<토큰>/<slug>/ 미리보기 페이지에서만 쓴다.
  previews: TPost[]
  categories: { name: string; count: number }[]
  tags: { name: string; count: number }[]
}

type CollectionQueryResult = {
  blockIds?: string[]
  collection_group_results?: { blockIds?: string[] }
}

export const extractBlockIds = (
  query: CollectionQueryResult | undefined
): string[] => {
  if (!query) return []
  if (query.blockIds) return query.blockIds
  if (query.collection_group_results?.blockIds)
    return query.collection_group_results.blockIds
  return []
}

type Collection = {
  schema: Record<string, { name: string; type: string; options?: unknown }>
  ids: string[]
}

// recordMap 에서 첫 컬렉션의 schema 와 (정렬 전) 행 block id 목록을 추출.
// 네트워크 I/O 없이 순수하게 동작 → 단위 테스트 가능.
export const extractCollection = (
  recordMap: ExtendedRecordMap
): Collection | null => {
  const collectionEntry = Object.entries(recordMap.collection || {})[0]
  if (!collectionEntry) return null
  const [collId, collRecord] = collectionEntry
  const collection = unwrap(collRecord)
  const schema = collection?.schema
  if (!schema) return null

  const perView = recordMap.collection_query?.[collId]
  const firstQuery = perView
    ? (Object.values(perView)[0] as CollectionQueryResult | undefined)
    : undefined
  return { schema, ids: extractBlockIds(firstQuery) }
}

// recordMap → DbSnapshot 순수 변환. 작성자 보강(enrich)은 호출 전에 끝나 있어야 함.
// 네트워크 I/O 가 없으므로 fixture 만으로 단위 테스트 가능.
export const snapshotFromRecordMap = (
  recordMap: ExtendedRecordMap
): DbSnapshot => {
  const coll = extractCollection(recordMap)
  if (!coll) return { posts: [], previews: [], categories: [], tags: [] }
  const { schema, ids } = coll

  // ── posts ─────────────────────────────────────────────────────────────
  const allPosts: TPost[] = []
  for (const id of ids) {
    const block = unwrap(recordMap.block[id])
    if (!block || block.type !== "page") continue
    allPosts.push(mapBlockToPost(block, schema, recordMap))
  }
  // 최신순. date 가 같은 날이면 나중에 작성된(노션 생성 시각이 늦은) 글을
    // 위로 - 같은 날 올린 글 중 최신이 맨 위에 오도록.
    //
    // 주의: 같은 날 발행한 시리즈(1편/2편)는 2편이 위에 온다. 읽기 순서를
  // 지키려면 노션에서 발행일을 하루씩 다르게 두어야 한다.
  allPosts.sort((a, b) =>
    a.date !== b.date ? (a.date < b.date ? 1 : -1) : b.createdTime - a.createdTime
  )
  const posts = allPosts.filter(isPublic)
  const previews = allPosts.filter(isPreview)
  dedupeSlugs(posts)
  dedupeSlugs(previews)

  // ── categories: 스키마 정의 순서로 고정, 0건 카테고리도 노출 ──────────
  const categoryPropId = findPropId(schema, ["category", "카테고리"])
  const categoryOptions =
    (categoryPropId &&
      (schema[categoryPropId]?.options as { value: string }[] | undefined)) ||
    []
  const categoryCounts = new Map<string, number>()
  for (const p of posts) {
    for (const c of p.category) {
      categoryCounts.set(c, (categoryCounts.get(c) || 0) + 1)
    }
  }
  const categories = categoryOptions.map((o) => ({
    name: o.value,
    count: categoryCounts.get(o.value) || 0,
  }))

  // ── tags: 사용 빈도 내림차순 ──────────────────────────────────────────
  const tagCounts = new Map<string, number>()
  for (const p of posts) {
    for (const t of p.tags) tagCounts.set(t, (tagCounts.get(t) || 0) + 1)
  }
  const tags = Array.from(tagCounts.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)

  return { posts, previews, categories, tags }
}

const isPublic = (p: TPost) => p.status === "Public" || (p.status as string) === "공개"

// 노션 상태값 "Preview" (한글 "미리보기" 도 허용).
const isPreview = (p: TPost) =>
  p.status === "Preview" || (p.status as string) === "미리보기"

// 같은 슬러그를 가진 글이 둘 이상이면 getPostBySlug 가 먼저 찾은 글만 열고
// 나머지는 조용히 접근 불가가 된다. 먼저 발행된 글이 기존 URL 을 지키도록
// 오래된 글부터 훑어, 뒤에 온 글의 슬러그에 노션 id 앞 8자리를 붙이고 경고한다.
// posts 는 최신순으로 정렬된 상태여야 한다 (제자리 수정).
export const dedupeSlugs = (posts: TPost[]): void => {
  const seen = new Set<string>()
  for (let i = posts.length - 1; i >= 0; i--) {
    const p = posts[i]
    if (!seen.has(p.slug)) {
      seen.add(p.slug)
      continue
    }
    const base = p.slug
    let slug = `${base}-${p.id.replace(/-/g, "").slice(0, 8)}`
    for (let n = 2; seen.has(slug); n++) slug = `${base}-${n}`
    console.warn(
      `[getPosts] 슬러그 중복 "${base}": "${p.title}" 를 "${slug}" 로 바꿨습니다. ` +
        `노션 slug 칸에 고유한 값을 넣어 주세요.`
    )
    p.slug = slug
    seen.add(slug)
  }
}

const buildSnapshot = async (): Promise<DbSnapshot> => {
  const recordMap = await fetchPage(CONFIG.notion.databaseId)

  // 작성자 보강 (notion_user 매핑 추가) - snapshotFromRecordMap 전에 수행
  const coll = extractCollection(recordMap)
  if (coll) {
    const authorPropId = findPropId(coll.schema, ["author", "authors", "작성자"])
    if (authorPropId) {
      await enrichAuthorUsers(recordMap, coll.ids, authorPropId)
    }
  }

  return snapshotFromRecordMap(recordMap)
}

// 단일 진입점. production 에서는 첫 호출만 실제 fetch, 이후엔 메모이즈된 Promise 반환.
export const getDbSnapshot = (): Promise<DbSnapshot> => {
  if (SHOULD_MEMO && cachedSnapshot) return cachedSnapshot
  const promise = buildSnapshot()
  if (SHOULD_MEMO) cachedSnapshot = promise
  return promise
}

// 이하 thin wrapper - 페이지 코드의 기존 호출 시그니처 그대로 유지.
export async function getPosts(): Promise<TPost[]> {
  return (await getDbSnapshot()).posts
}

export async function getPreviewPosts(): Promise<TPost[]> {
  return (await getDbSnapshot()).previews
}

export async function getPostSlugs(): Promise<string[]> {
  return (await getDbSnapshot()).posts.map((p) => p.slug)
}

export async function getCategories(): Promise<DbSnapshot["categories"]> {
  return (await getDbSnapshot()).categories
}

export async function getTags(): Promise<DbSnapshot["tags"]> {
  return (await getDbSnapshot()).tags
}
