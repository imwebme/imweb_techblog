import type { GetStaticPaths, GetStaticProps, InferGetStaticPropsType } from "next"
import Head from "next/head"
import Link from "next/link"
import type { ExtendedRecordMap } from "notion-types"
import Layout from "@/components/layout/Layout"
import PostHeader from "@/components/post/PostHeader"
import PostContent from "@/components/post/PostContent"
import PostToc from "@/components/post/PostToc"
import PreviewBanner from "@/components/post/PreviewBanner"
import { getPreviewBySlug } from "@/lib/notion/getPostBySlug"
import { getPreviewPosts } from "@/lib/notion/getPosts"
import { getPreviewToken } from "@/lib/previewToken"
import { safeAsync } from "@/lib/utils/safeAsync"
import type { TPost } from "@/types"

const CONFIG = require("../../../../site.config")

// 노션 상태가 Preview 인 글의 미리보기 페이지.
// /preview/<PREVIEW_TOKEN>/<slug>/ 로만 생성되고, 목록·검색·RSS·사이트맵에는 없다.
// 발행 글 페이지와 달리 댓글(giscus 는 경로로 토론을 만든다)·공유·이전/다음 글은 뺀다.

type Props = { post: TPost; recordMap: ExtendedRecordMap; token: string }

export const getStaticPaths: GetStaticPaths = async () => {
  const token = getPreviewToken()
  if (!token) return { paths: [], fallback: false }
  const previews = await safeAsync(() => getPreviewPosts(), [], "preview/[slug]")
  return {
    paths: previews.map((p) => ({ params: { token, slug: p.slug } })),
    fallback: false,
  }
}

export const getStaticProps: GetStaticProps<Props> = async ({ params }) => {
  const token = getPreviewToken()
  if (!token || params?.token !== token) return { notFound: true }
  const result = await getPreviewBySlug((params?.slug as string) || "")
  if (!result) return { notFound: true }
  const { recordMap, ...post } = result
  return { props: { post, recordMap, token } }
}

export default function PreviewPostPage({
  post,
  recordMap,
  token,
}: InferGetStaticPropsType<typeof getStaticProps>) {
  const title = `[미리보기] ${post.title} | ${CONFIG.blog.title}`
  const ogImage = post.cover || `${CONFIG.blog.siteUrl}/OG_imweb_tech.png`
  return (
    <Layout>
      <Head>
        <title>{title}</title>
        {/* 검색엔진 색인 금지. robots.txt 로 막으면 크롤러가 이 태그를 못 읽어 오히려 주소만 색인될 수 있다. */}
        <meta name="robots" content="noindex, nofollow, noarchive" key="robots" />
        <meta property="og:title" content={title} key="og:title" />
        <meta property="og:image" content={ogImage} key="og:image" />
        <meta name="twitter:image" content={ogImage} key="twitter:image" />
      </Head>
      <PreviewBanner />
      <PostHeader post={post} />
      <PostToc recordMap={recordMap} />
      <PostContent recordMap={recordMap} />
      <div className="container mx-auto max-w-prose pb-24 pt-8 text-sm">
        <Link
          href={`/preview/${token}/`}
          className="inline-flex items-center gap-2 text-ink-700 hover:text-ink-900"
        >
          ← 미리보기 목록
        </Link>
      </div>
    </Layout>
  )
}
