// 배포 전 최종 안전장치.
//
// 노션 fetch 가 실패하면 safeAsync 가 빈 배열로 fallback 하기 때문에 빌드는 그대로
// "성공"으로 끝나고, 글이 하나도 없는 사이트가 그대로 배포됩니다.
// (2026-08-05: Cloudflare 403 으로 17시간 동안 전 글 미노출)
//
// 두 가지를 확인하고, 하나라도 걸리면 종료코드 1 로 배포를 막습니다.
// 직전에 배포된 정상 사이트가 그대로 남습니다.
//
//   1. out/index.html 에 글이 0건이면 실패
//   2. 지금 배포된 사이트보다 글이 크게 줄었으면 실패
//      (노션 스키마·DB 뷰가 바뀌어 글이 일부만 잡히는 경우. 0건 검사로는 못 잡는다)
//      줄어든 수가 max(2건, 20%) 를 넘으면 막는다. 글을 한꺼번에 내린 게 의도라면
//      ALLOW_POST_SHRINK=true 로 실행한다 (workflow_dispatch 의 allow_shrink 입력).
//      배포된 사이트를 못 읽으면 2번은 건너뛰고 경고만 남긴다.

import { readFileSync } from "node:fs"
import { createRequire } from "node:module"

const require = createRequire(import.meta.url)
const CONFIG = require("../site.config.js")

const OUT_INDEX = "out/index.html"
const NEXT_DATA_RE = /id="__NEXT_DATA__" type="application\/json">(.*?)<\/script>/s

const countPosts = (html) => {
  const match = html.match(NEXT_DATA_RE)
  if (!match) return null
  const posts = JSON.parse(match[1])?.props?.pageProps?.posts
  return Array.isArray(posts) ? posts.length : null
}

const fetchDeployedCount = async () => {
  try {
    const res = await fetch(`${CONFIG.blog.siteUrl}/`, {
      signal: AbortSignal.timeout(15000),
      headers: { "cache-control": "no-cache" },
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return countPosts(await res.text())
  } catch (err) {
    console.warn(`[verify-build] 배포된 사이트를 읽지 못해 글 수 비교를 건너뜁니다: ${err.message}`)
    return null
  }
}

const current = countPosts(readFileSync(OUT_INDEX, "utf8"))

if (current === null) {
  console.error(`[verify-build] ${OUT_INDEX} 에서 __NEXT_DATA__ 의 posts 를 찾지 못했습니다.`)
  process.exit(1)
}

if (current === 0) {
  console.error(
    "[verify-build] 글이 0건입니다. 노션 fetch 실패로 판단해 배포를 중단합니다.\n" +
      "빌드 로그의 '노션 fetch 실패' 항목을 확인하세요. 직전 배포본은 그대로 유지됩니다."
  )
  process.exit(1)
}

const deployed = await fetchDeployedCount()
if (deployed !== null) {
  const dropped = deployed - current
  const limit = Math.max(2, Math.floor(deployed * 0.2))
  if (dropped > limit) {
    if (process.env.ALLOW_POST_SHRINK === "true") {
      console.warn(
        `[verify-build] 글이 ${deployed}건 → ${current}건으로 줄었지만 ALLOW_POST_SHRINK=true 라 진행합니다.`
      )
    } else {
      console.error(
        `[verify-build] 글이 ${deployed}건 → ${current}건으로 ${dropped}건 줄었습니다 (허용 ${limit}건).\n` +
          "노션 스키마나 DB 뷰가 바뀌어 글이 일부만 잡혔을 수 있어 배포를 중단합니다.\n" +
          "글을 의도적으로 내렸다면 Actions 에서 workflow 를 수동 실행하고 allow_shrink 를 켜 주세요."
      )
      process.exit(1)
    }
  }
}

console.log(
  `[verify-build] 글 ${current}건 확인` +
    (deployed !== null ? ` (배포 중 ${deployed}건)` : "") +
    ", 배포를 진행합니다."
)
