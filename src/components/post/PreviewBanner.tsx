// 미리보기 페이지 맨 위 안내 띠. 발행 전 글이라는 걸 한눈에 알 수 있게 한다.
export default function PreviewBanner({ note }: { note?: string }) {
  return (
    <div className="border-b border-amber-300 bg-amber-100 text-amber-900">
      <div className="container mx-auto flex flex-wrap items-center justify-center gap-x-2 px-4 py-2 text-center text-sm font-medium">
        <span className="rounded bg-amber-900 px-1.5 py-0.5 text-xs font-bold text-amber-50">
          미리보기
        </span>
        <span>{note || "아직 발행 전인 글입니다. 이 주소는 외부에 공유하지 마세요."}</span>
      </div>
    </div>
  )
}
