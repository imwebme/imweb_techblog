import { describe, it, expect } from "vitest"
import { unwrap, findPropId, mapBlockToPost } from "./mapPage"
import { buildRecordMap, SCHEMA, PROP } from "./__fixtures__/recordMap"

// recordMap fixture 에서 단일 블록 value 를 꺼내는 헬퍼
const blockOf = (id: string, posts: Parameters<typeof buildRecordMap>[0]) => {
  const rm = buildRecordMap(posts)
  return { block: (rm.block[id] as any).value, recordMap: rm }
}

describe("unwrap", () => {
  it("notion-client 의 이중 래핑({value:{value}})을 풀어낸다", () => {
    expect(unwrap({ value: { value: { id: "x" } } })).toEqual({ id: "x" })
  })
  it("{role,value} 래핑을 풀어낸다", () => {
    expect(unwrap({ role: "reader", value: { id: "y" } })).toEqual({ id: "y" })
  })
  it("null/undefined 는 null 을 돌려준다", () => {
    expect(unwrap(null)).toBeNull()
    expect(unwrap(undefined)).toBeNull()
  })
  it("래핑이 없으면 그대로 돌려준다", () => {
    expect(unwrap({ id: "z" })).toEqual({ id: "z" })
  })
})

describe("findPropId", () => {
  it("이름(대소문자 무시)으로 schema 의 prop id 를 찾는다", () => {
    expect(findPropId(SCHEMA as any, ["status"])).toBe(PROP.status)
    expect(findPropId(SCHEMA as any, ["STATUS"])).toBe(PROP.status)
  })
  it("alias 중 하나라도 매치되면 찾는다", () => {
    expect(findPropId(SCHEMA as any, ["분류", "category"])).toBe(PROP.category)
  })
  it("매치 없으면 null", () => {
    expect(findPropId(SCHEMA as any, ["없는속성"])).toBeNull()
  })
})

describe("mapBlockToPost", () => {
  it("기본 속성(title/summary/category/tags/date/status)을 파싱한다", () => {
    const { block, recordMap } = blockOf("1", [
      {
        id: "1",
        title: "테스트 글",
        status: "Public",
        category: ["Engineering"],
        tags: ["React", "TypeScript"],
        summary: "요약입니다",
        date: "2026-05-13",
      },
    ])
    const post = mapBlockToPost(block, SCHEMA, recordMap)
    expect(post).toMatchObject({
      id: "1",
      title: "테스트 글",
      summary: "요약입니다",
      category: ["Engineering"],
      tags: ["React", "TypeScript"],
      date: "2026-05-13",
      status: "Public",
    })
    expect(post.authors).toEqual([])
  })

  it("slug 가 비면 title 로부터 생성한다", () => {
    const { block, recordMap } = blockOf("1", [
      { id: "1", title: "Hello World", status: "Public" },
    ])
    const post = mapBlockToPost(block, SCHEMA, recordMap)
    expect(post.slug).toBe("hello-world")
  })

  it("title 도 slug 도 없으면 block id 를 slug 로 쓴다", () => {
    const { block, recordMap } = blockOf("blk-123", [
      { id: "blk-123", title: "", status: "Public" },
    ])
    const post = mapBlockToPost(block, SCHEMA, recordMap)
    expect(post.slug).toBe("blk-123")
  })

  it("date 미지정 시 created_time 으로 채운다", () => {
    const { block, recordMap } = blockOf("1", [
      { id: "1", title: "날짜없음", status: "Public" },
    ])
    const post = mapBlockToPost(block, SCHEMA, recordMap)
    expect(post.date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  it("status 컬럼은 있는데 값이 비면 Draft 로 처리한다 (초안 유출 방지)", () => {
    const { block, recordMap } = blockOf("1", [{ id: "1", title: "글" }])
    const post = mapBlockToPost(block, SCHEMA, recordMap)
    expect(post.status).toBe("Draft")
  })

  it("status 컬럼 자체가 없는 DB 는 Public 으로 처리한다", () => {
    const { block, recordMap } = blockOf("1", [{ id: "1", title: "글" }])
    const { [PROP.status]: _omit, ...schemaWithoutStatus } = SCHEMA as any
    const post = mapBlockToPost(block, schemaWithoutStatus, recordMap)
    expect(post.status).toBe("Public")
  })

  it("공동 저자를 모두 파싱한다 (사람마다 세그먼트가 따로 온다)", () => {
    // 실제 노션 응답 형태 그대로 - 사람 사이에 [","] 구분자 세그먼트가 낀다.
    const schema = { ...SCHEMA, p_auth: { name: "author", type: "person" } }
    const block = {
      id: "1",
      type: "page",
      properties: {
        title: [["공동 작성 글"]],
        p_auth: [["‣", [["u", "u1"]]], [","], ["‣", [["u", "u2"]]]],
      },
    }
    const recordMap = {
      notion_user: {
        u1: { value: { value: { name: "이호수" } } },
        u2: { value: { value: { name: "오민석" } } },
      },
    } as any
    const post = mapBlockToPost(block, schema, recordMap)
    expect(post.authors.map((a) => a.name)).toEqual(["이호수", "오민석"])
  })

  it("tags 미지정 시 빈 배열", () => {
    const { block, recordMap } = blockOf("1", [
      { id: "1", title: "글", status: "Public" },
    ])
    const post = mapBlockToPost(block, SCHEMA, recordMap)
    expect(post.tags).toEqual([])
  })
})
