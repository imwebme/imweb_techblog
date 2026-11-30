import { describe, it, expect } from "vitest"
import { sanitizeRecordMap } from "./getPostBySlug"

describe("sanitizeRecordMap", () => {
  const build = (): any => ({
    block: {
      b1: {
        value: {
          value: {
            id: "b1",
            type: "text",
            space_id: "s1",
            crdt_data: { big: true },
            permissions: [{ role: "reader", type: "public_permission" }],
          },
          role: "reader",
        },
      },
    },
    team: { t1: { value: { id: "t1" } } },
    notion_user: {
      u1: {
        value: {
          value: {
            id: "u1",
            name: "홍길동",
            email: "someone@example.com",
            profile_photo: "https://example.com/p.png",
            onboarding_completed: true,
          },
          role: "reader",
        },
      },
    },
  })

  it("crdt_data·permissions·team 을 지우고 렌더링 필드는 남긴다", () => {
    const rm = build()
    sanitizeRecordMap(rm)
    const block = rm.block.b1.value.value
    expect(block).toEqual({ id: "b1", type: "text", space_id: "s1" })
    expect(rm.team).toBeUndefined()
  })

  it("notion_user 는 허용한 필드만 남겨 이메일이 실리지 않는다", () => {
    const rm = build()
    sanitizeRecordMap(rm)
    expect(rm.notion_user.u1.value.value).toEqual({
      id: "u1",
      name: "홍길동",
      profile_photo: "https://example.com/p.png",
    })
    expect(rm.notion_user.u1.value.role).toBe("reader")
  })
})
