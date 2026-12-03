# 배포 가이드

이 프로젝트는 `imwebme/imweb_techblog` 저장소를 기반으로 운영됩니다.

빌드 시 노션 데이터는 **비공식 Notion API(`notion-client`)** 로 가져옵니다. **Integration 토큰이 필요하지 않습니다.** 대신 노션 DB 페이지가 "웹에 게시(Share to web)" 되어 있어야 합니다.

## 1. 노션 DB 공개 게시 (한 번만)

1. 대상 DB 페이지([링크](https://www.notion.so/imweb/09870e1112ce83098f628118b6ba9bb3))에서 우측 상단 `Share` → `Publish` 탭
2. `Publish to web` 활성화
3. (선택) `Search engine indexing` 끄기: 구글 검색 노출은 막고, 우리 빌드만 접근하도록

URL은 그대로(`notion.so/imweb/...`) 유지되지만, 비로그인 상태에서도 비공식 API로 접근이 가능해집니다.

## 2. GitHub Pages 활성화

저장소의 **Settings → Pages**:
- Source: `GitHub Actions`
- Custom domain: `tech.imweb.me` ([`public/CNAME`](./public/CNAME) 으로 자동 등록)

별도의 시크릿 등록은 필요 없습니다. DNS 는 사내 인프라가 `tech.imweb.me` → `imwebme.github.io` CNAME 으로 잡아둡니다.

## 3. 푸시 → 자동 배포

```bash
git add .
git commit -m "..."
git push origin main
```

`.github/workflows/deploy.yml` 이 `push: branches: [main]` 트리거 + 30분 cron(노션 변경 반영용)으로 동작하여 GitHub Pages 로 자동 배포합니다.

배포 후 사이트는 [https://tech.imweb.me](https://tech.imweb.me) 에서 확인할 수 있습니다. (커스텀 도메인이 풀리면 자동으로 [imwebme.github.io/imweb_techblog](https://imwebme.github.io/imweb_techblog) 폴백.)

## 로컬 개발

```bash
npm install
npm run dev      # http://localhost:3000
```

토큰 없이 바로 동작합니다 (위 1번이 완료되어 있다는 전제).

## 로컬 정적 빌드 검증

```bash
npm run build
npx serve out -l 4000
```

`http://localhost:4000` 에서 `./out` 결과물이 그대로 GitHub Pages 와 동일하게 동작하는지 확인합니다.

## 노션에 새 글을 쓰면

- 빌드는 30분마다 cron 으로 트리거되어 새 글이 사이트에 자동 반영됩니다.
- 발행 전에 검토받으려면 상태를 `Preview` 로 두고 `/preview/<토큰>/` 에서 확인합니다 (README "발행 전 미리보기"). 토큰은 저장소 Secret `PREVIEW_TOKEN`.
- 즉시 반영이 필요하면 GitHub `Actions` 탭 → `Deploy to GitHub Pages` → `Run workflow` 로 수동 트리거.
- 로컬 dev 서버는 `getStaticPaths` 결과를 캐시하므로, 노션에서 글을 새로 추가한 후에는 dev 서버를 재시작해야 새 글의 상세 페이지가 잡힙니다.

## 카드 썸네일

노션의 신형 첨부 업로드(`attachment:<uuid>:<file>`)는 비공식 API 로 풀어낼 수 없습니다. 카드 썸네일을 노출하려면:

- 이미지를 [`public/post-images/`](./public/post-images/) 에 커밋 → 노션 `thumbnail` 컬럼에 사이트 URL (`https://tech.imweb.me/post-images/<파일명>`) 임베드
- 또는 Unsplash 등 외부 호스팅 URL 임베드

## 트러블슈팅

- **빌드 단계에서 `missing user <uuid>` 경고**: 페이지의 모든 사용자 참조를 `notion.getUsers()` 로 보강하지만, 일부 케이스(권한이 부족한 사용자 ID 등)는 풀리지 않을 수 있습니다. 렌더링에 영향은 없습니다.
- **"잠시만 기다려주세요" 화면이 표시됨**: 노션 API 호출이 retry 후에도 실패한 경우의 graceful fallback. Actions 로그의 `console.error` 흔적을 확인하고, 보통은 다음 cron(30분 이내) 또는 수동 트리거로 자연 복구됩니다.
- **모든 노션 요청이 `403 Forbidden`** ("웹에 게시" 는 정상인데): www.notion.so 앞단 Cloudflare 가 UA 없는 요청을 봇으로 차단하는 케이스. [`src/lib/notion/client.ts`](./src/lib/notion/client.ts) 가 브라우저 UA 를 명시해 우회하고, 빌드 산출물이 비어 있으면 [`scripts/verify-build.mjs`](./scripts/verify-build.mjs) 가 배포 전에 실패시킵니다 (2026-08-05 전 글 미노출 장애로 도입). 재발하면 UA 문자열 갱신을 먼저 시도해 보세요.
- **`verify-build` 가 "글이 N건 → M건으로 줄었습니다" 로 실패**: 지금 배포된 사이트보다 글이 max(2건, 20%) 넘게 줄면 배포를 막습니다. 노션 DB 의 첫 번째 뷰나 컬럼 이름이 바뀌어 글이 일부만 잡혔는지 먼저 확인하세요. 글을 의도적으로 한꺼번에 내린 거라면 Actions → Deploy to GitHub Pages → Run workflow 에서 `allow_shrink` 를 켜고 실행합니다.
- **빌드 로그에 `슬러그 중복` 경고**: 두 글의 slug(또는 slug 가 빈 글의 제목)가 같아서, 나중에 발행된 글의 URL 에 노션 id 8자리를 붙였습니다. 노션 slug 칸에 고유한 값을 넣어 주세요.
- **빌드가 실패하며 "page not found" 같은 메시지**: 1번 단계의 "Publish to web" 가 풀려있을 가능성이 큽니다. 다시 켜주세요.
- **글이 50건이 넘어가면** 첫 페이지만 가져올 수 있습니다. 그때는 `src/lib/notion/getPosts.ts` 에서 `notion.getCollectionData(...)` 페이지네이션을 보강해야 합니다.

## 사이트를 외부에 공개하지 않으려면

```bash
gh api -X DELETE /repos/imwebme/imweb_techblog/pages
```

다시 켤 때:

```bash
gh api -X POST /repos/imwebme/imweb_techblog/pages -f "build_type=workflow"
gh workflow run "Deploy to GitHub Pages" --ref main
```

## Google Search Console: 검색 노출

`tech.imweb.me` 가 구글 검색에 정상 노출되려면 Search Console 등록이 필요합니다. (코드 측 SEO: `<title>`, `<meta description>`, `JSON-LD`, `sitemap.xml`, `robots.txt`: 는 이미 다 박혀 있습니다.)

1. https://search.google.com/search-console 접속 → **속성 추가** → **URL 접두어**: `https://tech.imweb.me/`
2. **소유권 확인**: 가장 쉬운 방법은 **HTML 태그** 방식.
   - 발급받은 `<meta name="google-site-verification" content="..." />` 의 content 값을 [`site.config.js`](./site.config.js) 의 `blog` 블록에 `googleSiteVerification: "..."` 같은 필드로 임시 추가하거나, [`_app.tsx`](./src/pages/_app.tsx) 의 `<Head>` 안에 직접 한 줄 박아 푸시.
   - 인증 완료 후 그 메타는 빼도 됩니다 (Search Console 이 기억).
3. **사이트맵 제출**: 좌측 메뉴 **Sitemaps** → `https://tech.imweb.me/sitemap.xml` 추가.
4. **URL 검사** 도구로 `https://tech.imweb.me/` 입력 → **색인 생성 요청**. (보통 며칠 안에 색인됨.)
5. 며칠 뒤 구글에서 `site:tech.imweb.me` 검색해 인덱싱된 페이지 수 확인.

> 검색에 `아임웹 기술블로그` 로 노출되도록 `site.config.js` 의 `blog.alternateNames` 와 JSON-LD `WebSite.alternateName` 으로 별칭이 박혀 있습니다. 색인 후 1~4주 뒤부터 키워드 매칭이 안정됩니다.

## Google Analytics 4

운영용 측정 ID 는 [`site.config.js`](./site.config.js) 의 `analytics.measurementId` 에서 관리합니다.

- **측정 ID 새로 발급**: GA4 → 관리 → 데이터 스트림 → `웹` 스트림 생성 (URL: `https://tech.imweb.me`). 우상단 `G-` 로 시작하는 10자리 측정 ID 를 복사.
- **동의 흐름**: 첫 방문 시 하단 배너에서 `동의` / `거부` 둘 중 하나를 선택해야 GA 가 작동합니다. 거부하면 `gtag` 스크립트 자체가 로드되지 않습니다.
- **테스트**: 동의를 누른 뒤 GA4 보고서 → 실시간 에서 본인 접속이 잡히는지 확인. 안 잡히면 광고 차단기/브라우저 추적 차단을 의심.
- **꺼두려면**: `analytics.enabled` 를 `false` 로. 배너도 같이 사라집니다.

## 도메인 / basePath 메모

- 현 운영: 커스텀 도메인 `tech.imweb.me` ([`public/CNAME`](./public/CNAME)). `actions/configure-pages` 가 이를 감지해 `BASE_PATH=""` 을 주입하고, `next.config.js` 는 그 값을 그대로 사용합니다 (`??` 로 빈 문자열 보존).
- CNAME 을 떼면 `configure-pages` 출력이 `/imweb_techblog` 가 되어 프로젝트 페이지(`imwebme.github.io/imweb_techblog`)로 자동 폴백합니다.
- `<owner>.github.io` 사용자 페이지로 옮길 때는 CNAME 을 지우고 저장소 이름을 `<owner>.github.io` 로 바꾸면 자동으로 빈 basePath 가 적용됩니다.

> ⚠️ 과거 `next.config.js` 의 폴백이 `||` 로 작성돼 있어 `BASE_PATH=""` 이 falsy 로 떨어져 `/imweb_techblog` 가 잘못 박히는 함정이 있었습니다 (`??` 로 정정 완료).
