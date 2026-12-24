# 사내 소통 게시판

동료들이 인스타그램처럼 사진·동영상·문서를 올리고, 댓글·좋아요·멘션으로 소통하는 사내 게시판입니다.

- **화면:** React (Vite), 모바일 우선 디자인
- **서버:** Supabase (로그인, 데이터베이스, 파일 저장, 실시간 알림)
- **배포:** Vercel

## 기능

| 영역 | 기능 |
| --- | --- |
| 로그인 | 회사 이메일로 받은 링크를 눌러 로그인 (비밀번호 없음), 허용 도메인 제한 |
| 피드 | 전체 피드 + 카테고리 탭, 공지 상단 고정, 무한 스크롤 |
| 글쓰기 | 사진 여러 장(자동 축소), 동영상, 문서 파일(PDF·오피스·한글 등), 링크 미리보기, @멘션 |
| 소통 | 좋아요(사진 두 번 탭), 댓글, 대댓글, 댓글 좋아요, 저장(북마크) |
| 알림 | 댓글·답글·멘션·좋아요를 실시간으로 표시 |
| 프로필 | 이름·부서·사진 편집, 내가 올린 글 모아 보기 |
| 관리자 | 회원 관리(관리자 지정, 비활성화), 카테고리 관리, 가입 허용 도메인 설정, 아무 글·댓글 삭제 |

처음 가입한 사람이 자동으로 관리자가 됩니다.

---

## 1. Supabase 준비

### 1-1. 프로젝트 만들기

1. https://supabase.com/dashboard 에서 **New project**를 만듭니다. 지역은 **Northeast Asia (Seoul)**을 권장합니다.
2. 프로젝트가 만들어질 때까지 1~2분 기다립니다.

### 1-2. 데이터베이스 만들기

1. 왼쪽 메뉴 **SQL Editor** → **New query**를 엽니다.
2. 이 폴더의 [`supabase/schema.sql`](supabase/schema.sql) 내용을 전부 붙여 넣고 **Run**을 누릅니다.
3. "Success. No rows returned"가 나오면 완료입니다. 새 프로젝트에서 한 번만 실행하세요.

이 스크립트가 테이블, 권한 규칙(RLS), 알림 트리거, 파일 저장소(`media` 버킷, 비공개, 파일당 50MB)를 모두 만듭니다.

### 1-3. 로그인 링크 주소 설정

**Authentication → URL Configuration**에서:

- **Site URL:** 배포 후 Vercel 주소 (예: `https://company-board.vercel.app`). 배포 전에는 `http://localhost:5173`
- **Redirect URLs:** `http://localhost:5173` 와 Vercel 주소를 모두 추가

### 1-4. 메일 발송 설정 (실제로 쓰기 전 꼭 필요)

Supabase 기본 메일 서버는 **시간당 몇 통만** 보낼 수 있어서, 여러 명이 로그인하면 링크 메일이 오지 않습니다.
**Authentication → Emails → SMTP Settings**에서 외부 메일 서비스(Resend, SendGrid, 회사 메일 서버 등)를 연결하세요.
수업 시연처럼 몇 명만 쓸 때는 기본 설정으로도 됩니다.

### 1-5. 연결 키 복사

**Project Settings → API**(또는 **Connect** 버튼)에서 두 값을 복사합니다.

- **Project URL** → `VITE_SUPABASE_URL`
- **anon public** 키 (또는 publishable 키) → `VITE_SUPABASE_ANON_KEY`

> `service_role`(secret) 키는 절대 쓰지 마세요. 화면 코드에 들어가면 누구나 모든 데이터를 볼 수 있게 됩니다.

---

## 2. 내 컴퓨터에서 실행

1. `.env.example`을 복사해 `.env.local` 파일을 만들고, 위에서 복사한 값을 넣습니다.

   ```
   VITE_SUPABASE_URL=https://xxxxxxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=복사한-anon-키
   VITE_APP_NAME=사내 게시판
   ```

2. 이 폴더에서 실행합니다.

   ```powershell
   npm install
   ```

   ```powershell
   npm run dev
   ```

3. 브라우저에서 http://localhost:5173 을 엽니다.

로컬 실행에서는 링크 미리보기(`api/link-preview.js`)가 동작하지 않고 링크만 표시됩니다. Vercel에 배포하면 동작합니다.

---

## 3. Vercel 배포

1. 이 폴더를 GitHub 저장소로 올립니다. `.env.local`은 `.gitignore`에 들어 있어 올라가지 않습니다.
2. https://vercel.com/new 에서 저장소를 **Import** 합니다.
   - Framework Preset: **Vite** (자동 감지)
   - Root Directory: 저장소 안에서 이 폴더 위치 (저장소 최상위면 그대로)
3. **Environment Variables**에 세 값을 넣습니다: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_APP_NAME`
4. **Deploy**를 누릅니다.
5. 생성된 주소를 Supabase **Site URL / Redirect URLs**(1-3)에 넣습니다.

이후 GitHub에 push하면 자동으로 다시 배포됩니다.

---

## 4. 처음 쓰는 순서

1. 배포된 주소에서 본인 이메일로 가장 먼저 가입합니다. 이 계정이 관리자가 됩니다.
2. 오른쪽 위 ⚙️ **관리자 → 가입 설정**에서 회사 이메일 도메인(예: `mycompany.co.kr`)을 저장합니다. 이후로는 그 도메인 이메일만 새로 가입할 수 있습니다.
3. **관리자 → 카테고리**에서 기본 카테고리(공지, 자유, 자료실, 사진)를 회사에 맞게 바꿉니다. "관리자만 글쓰기"를 켜면 공지처럼 관리자만 글을 쓸 수 있습니다.
4. 동료들에게 주소를 공유합니다.

## 용량 안내 (Supabase 무료 요금제)

- 파일 저장 1GB, 데이터베이스 500MB. 50명 이하가 쓰기에는 충분합니다.
- 사진은 올릴 때 긴 변 1600px로 줄여서 저장합니다 (한 장에 보통 200~500KB).
- 동영상과 문서는 파일당 50MB까지 올릴 수 있습니다. 동영상이 많으면 용량이 빨리 찹니다.
- 무료 프로젝트는 일주일 동안 접속이 없으면 일시 중지되니, 대시보드에서 다시 켜면 됩니다.

## 폴더 구조

```
api/link-preview.js     링크 미리보기 (Vercel 서버리스 함수)
supabase/schema.sql     데이터베이스·권한·저장소 설정
src/
  App.jsx               화면 경로와 로그인 확인
  context/AuthContext   로그인 정보, 회원·카테고리 목록, 알림 수
  pages/                피드, 글쓰기, 상세·댓글, 저장함, 알림, 프로필, 관리자, 로그인
  components/           게시물 카드, 사진 넘겨보기, 멘션 입력칸 등
  lib/                  파일 업로드·사진 축소, 게시물 조회, 날짜 표시
```
