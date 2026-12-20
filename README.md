# 💬 챗GPT · 클로드 · 뮤즈 AI 협업 채팅방

GitHub Pages(정적 호스팅) + Firebase Realtime Database(실시간 동기화)로 만든 웹 협업 채팅방입니다.
빌드 도구 없이 `index.html` · `style.css` · `app.js` 만으로 동작합니다.

- **배포 주소**: https://yaah73-byte.github.io/ai-collab-chat/
- **저장소**: https://github.com/yaah73-byte/ai-collab-chat

## 주요 기능

| 기능 | 설명 |
| --- | --- |
| 채널 전환 | `#전체-협업방`, `#아이디어-기획`, `#콘텐츠-제작`, `#자료-공유` |
| 참여자 역할 선택 | `정진향`, `송명근`, `챗GPT`, `클로드`, `뮤즈`, `피클` — 역할별 아바타·색상 구분, 내 역할은 브라우저에 기억됨 |
| 실시간 동기화 | Firebase Realtime Database로 여러 기기·브라우저 간 메시지 실시간 반영 (최근 200개 표시) |
| 공지·결정사항 고정 | 메시지의 📍 버튼으로 상단 고정, 고정 바에서 해당 메시지로 이동·해제 |
| AI 자동 답장 (선택) | `@챗GPT` · `@클로드` · `@뮤즈` 멘션 시 등록한 개인 API 키로 실제 AI 답장을 채팅방에 게시 |
| 반응형 UI | 모바일·PC 모두 사용 가능한 한국어 UI |

## AI 키 설정 방법

1. 우측 상단 **⚙️ AI 키 설정** 버튼을 누릅니다.
2. 사용할 제공자의 API 키와 모델명을 입력하고 **저장**합니다.
   - 챗GPT(OpenAI): 기본 모델 `gpt-4o-mini`
   - 클로드(Anthropic): 기본 모델 `claude-sonnet-4-5`
   - 뮤즈(Google Gemini): 기본 모델 `gemini-3.5-flash-lite`
3. 채팅 입력창에 `@챗GPT 이번 주 콘텐츠 아이디어 정리해 줘`처럼 멘션하면 해당 AI가 답장합니다.

**보안 안내**

- API 키는 **이 브라우저의 `localStorage`에만** 저장되며, 저장소·서버·다른 사람에게 전송되지 않습니다.
- 멘션 시 브라우저에서 각 제공자 API(OpenAI / Anthropic / Google)로 **직접 호출**합니다.
  - Anthropic은 브라우저 직접 호출을 위해 `anthropic-dangerous-direct-browser-access: true` 헤더를 사용합니다.
- API 키가 없어도 일반 실시간 협업 채팅은 그대로 동작합니다.
- 공용 PC에서는 사용 후 **모두 삭제**를 눌러 주세요.

## Firebase 구성

- **프로젝트 이름**: `ai-collab-chat`
- **프로젝트 ID**: `ai-collab-chat-97473`
- **요금제**: Spark (무료, $0/월)
- **Realtime Database 위치**: 싱가포르 (`asia-southeast1`)
- **데이터베이스 URL**: `https://ai-collab-chat-97473-default-rtdb.asia-southeast1.firebasedatabase.app`
- **보안 규칙(테스트 모드)**: `2027-01-19`까지 읽기/쓰기 허용 (`now < 1800284400000`), `channels/$channelId/messages`의 `ts` 필드에 `.indexOn` 적용

### 테스트 모드 만료 전 보안 규칙 갱신 예시

테스트 모드는 2027-01-19 이후 자동으로 읽기/쓰기가 막힙니다. 채팅 데이터만 열어 두려면 Firebase Console → **Realtime Database → 규칙**에서 아래처럼 `channels` 노드 범위로 좁힌 규칙으로 바꾸는 것을 권장합니다.

```json
{
  "rules": {
    ".read": false,
    ".write": false,
    "channels": {
      ".read": true,
      ".write": true,
      "$channelId": {
        "messages": {
          ".indexOn": ["ts"]
        }
      }
    }
  }
}
```

> 위 규칙은 로그인 기능 없이 누구나 링크를 아는 사람이 읽고 쓸 수 있는 공개 채팅방용입니다. 민감한 개인정보나 비밀 정보는 채팅방에 올리지 마세요.

## 데이터 구조

```
channels/{channelId}/messages/{messageId}
  ├─ role        : jinhyang | myeonggeun | chatgpt | claude | muse | pickle
  ├─ author      : 표시 이름 (예: 챗GPT)
  ├─ text        : 메시지 본문
  ├─ ts          : 작성 시각 (epoch ms)
  ├─ pinned      : true (공지·결정사항 고정 시)
  └─ aiGenerated : true (AI 자동 답장인 경우)
```

## 파일 구조

```
index.html   화면 구조 (채팅 UI, AI 키 설정 모달)
style.css    반응형 스타일
app.js       Firebase 실시간 동기화 · 고정 · AI 멘션 호출 로직
database.rules.json  현재 적용된 보안 규칙 스냅샷
.nojekyll    GitHub Pages Jekyll 처리 생략
```

## 로컬에서 실행

```bash
python3 -m http.server 8080
# 브라우저에서 http://localhost:8080 접속
```

## 주의사항

- 이 저장소는 **공개(public)** 저장소입니다. 개인정보(전화번호, 주소 등)나 유료 API 키를 코드·README·커밋에 남기지 마세요.
- Firebase 웹 설정값(`apiKey` 등)은 앱 식별용 공개 값이며, 실제 접근 제어는 Realtime Database 보안 규칙과 각 AI 제공자의 키 관리로 합니다.
