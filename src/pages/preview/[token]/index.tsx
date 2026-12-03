import type { GetStaticPaths, GetStaticProps, InferGetStaticPropsType } from "next"
import Head from "next/head"
import Link from "next/link"
import Layout from "@/components/layout/Layout"
import PreviewBanner from "@/components/post/PreviewBanner"
import { getPreviewPosts } from "@/lib/notion/getPosts"
import { getPreviewToken } from "@/lib/previewToken"
import { safeAsync } from "@/lib/utils/safeAsync"

// 미리보기 목록. /preview/<PREVIEW_TOKEN>/ 에서 상태가 Preview 인 글을 모아 보여준다.
// 토큰이 있으면 Preview 글이 0건이어도 페이지는 만든다 (주소를 북마크해 두고 쓸 수 있게).

type Item = { slug: string; title: string; date: string; authors: string[] }
type Props = { token: string; items: Item[] }

export const getStaticPaths: GetStaticPaths = async () => {
  const token = getPreviewToken()
  return { paths: token ? [{ params: { token } }] : [], fallback: false }
}

export const getStaticProps: GetStaticProps<Props> = async ({ params }) => {
  const token = getPreviewToken()
  if (!token || params?.token !== token) return { notFound: true }
  const previews = await safeAsync(() => getPreviewPosts(), [], "preview/index")
  const items = previews.map((p) => ({
    slug: p.slug,
    title: p.title,
    date: p.date,
    authors: p.authors.map((a) => a.name),
  }))
  return { props: { token, items } }
}

export default function PreviewIndexPage({
  token,
  items,
}: InferGetStaticPropsType<typeof getStaticProps>) {
  return (
    <Layout>
      <Head>
        <title>미리보기 목록</title>
        <meta name="robots" content="noindex, nofollow, noarchive" key="robots" />
      </Head>
      <PreviewBanner note="발행 전 글 목록입니다. 이 주소는 외부에 공유하지 마세요." />
      <div className="container mx-auto max-w-prose py-12">
        <h1 className="mb-2 text-2xl font-bold text-ink-900">미리보기</h1>
        <p className="mb-8 text-sm text-ink-500">
          노션에서 상태를 <code>Preview</code> 로 둔 글이 여기에 나옵니다. 고친 내용은 다음 배포 때
          반영됩니다.
        </p>
        {items.length === 0 ? (
          <p className="text-ink-500">지금은 미리보기 중인 글이 없습니다.</p>
        ) : (
          <ul className="divide-y divide-line border-y border-line">
            {items.map((it) => (
              <li key={it.slug}>
                <Link
                  href={`/preview/${token}/${it.slug}/`}
                  className="block py-4 hover:bg-surface"
                >
                  <div className="font-semibold text-ink-900">{it.title}</div>
                  <div className="mt-1 text-xs text-ink-500">
                    {[it.date, it.authors.join(", ")].filter(Boolean).join(" · ")}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Layout>
  )
}
