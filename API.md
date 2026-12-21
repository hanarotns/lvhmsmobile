# API 정리

이 문서는 2026-12-17 기준 모바일 앱의 `src` 호출 코드를 정리한 것이다. 서버 구현이나 실제 서버 응답을 검증한 명세는 아니며, 호출부가 없는 기존 함수도 포함한다. 필수 여부·자료형·권한은 클라이언트 코드로 확인할 수 있는 범위만 기술한다.

## 목차

- [호출 구조와 서버 주소](#호출-구조와-서버-주소)
- [인증과 세션](#인증과-세션)
- [공통 요청·응답 규칙](#공통-요청응답-규칙)
- [업무별 API 목록](#업무별-api-목록)
- [주요 요청 예시](#주요-요청-예시)
- [파일 API](#파일-api)
- [코드에서 확인된 정리 과제](#코드에서-확인된-정리-과제)

## 호출 구조와 서버 주소

```text
화면 → 업무별 Action.tsx → Fetch.request → POST {서버}/api/{서비스}/{메서드}
로그인 → Fetch.tokenHttp → Fetch.loginHttp → Fetch.getInit
앱 복귀·화면 포커스 → checkActiveSession → getInitNewPortal
파일 업로드·삭제·다운로드 → 전용 함수 또는 컴포넌트
```

| 역할 | 코드 | 현재 동작 |
| --- | --- | --- |
| 주 API 클라이언트 | [src/lib/fetch.js](src/lib/fetch.js) | 쿠키·CSRF 인증, 업무 API POST, 공통 오류·세션 처리 |
| 업무별 래퍼 | `src/screens/{업무}/Action.tsx`, `Etc/ActionEmp.tsx` | 요청 데이터셋 구성, 업무 오류 알림, 반환 필드 추출 |
| 세션 확인 | [src/lib/session.ts](src/lib/session.ts) | 초기화 API로 세션 유효성 확인, 만료 시 로그인 상태 초기화 |
| 환경 설정 선택 | [src/lib/env.tsx](src/lib/env.tsx) | 현재 `config.prd.json`을 고정 선택 |
| 별도 클라이언트 | [src/lib/apiClient.ts](src/lib/apiClient.ts) | `accessToken`·`refreshToken` 쿠키 사용. `src` 내 호출부는 확인되지 않음 |
| 빈 파일 | [src/api/client.ts](src/api/client.ts) | 구현 없음 |

주 API의 서버 주소는 요청할 때마다 `AsyncStorage.getItem('url')`에서 읽는다. 로그인 화면에서 환경 설정의 주소를 저장하고, 서버 변경 시 같은 키를 갱신한다. 파일별로 환경 설정의 주소를 직접 사용하는 구현도 있다.

| 설정 | 코드에 선언된 주소 | 비고 |
| --- | --- | --- |
| 운영 기본 `fetchURL` | `https://lv1.htns.com` | 현재 아래 로컬 선언과 키가 중복됨 |
| 로컬 `fetchURL` | `http://192.168.0.11:8080` | 현재 `config.prd.json`의 마지막 활성 선언 |
| QA `fetchQaURL` | `https://qa-lv1.htns.com` | 운영 설정 내 별도 키 |
| 유럽 `fetchEuURL` | `http://lv1-c.htns.com/` | 운영 설정 내 별도 키 |
| 중국 `fetchCnURL` | `http://lv1.htnscn.com/` | 운영 설정 내 별도 키 |
| 개발 설정 `fetchURL` | `http://g1dev.htns.com:18080` | `config.dev.json`, 현재 `env.tsx`에서 선택하지 않음 |

근거: [환경 설정](src/constants/config.prd.json), [개발 설정](src/constants/config.dev.json), [로그인·서버 변경](src/screens/SignIn/index.tsx). 설정 파일에는 주석과 중복 키가 있으므로 일반 JSON 명세로 취급하지 않는다. 실제 주 API 대상은 저장된 `url` 값이다.

## 인증과 세션

### 로그인 순서

| 순서 | HTTP | 경로 | 요청 | 사용 결과 |
| --- | --- | --- | --- | --- |
| 1. CSRF 발급 요청 | POST | `/htns_sec` | Form: `USER_ID=tokenfix&PW=tokenfix`; 임의 CSRF 헤더 사용 | `signaldata.X-CSRF-TOKEN` |
| 2. 로그인 | POST | `/htns_sec` | Form: `_csrf`, `USER_ID`, `PW`, `_spring_security_remember_me=false` | CSRF 토큰과 세션 쿠키 저장 |
| 3. 포털 초기화 | POST | `/api/G1E000000SVC/getInitNewPortal` | JSON: `{ "WINS": {} }` | `data` 반환 |
| 로그아웃 | POST | `/j_spring_security_logout` | 쿠키·CSRF 헤더 | 저장된 `cookie`, `token` 삭제 |
| 강제 로그아웃 함수 | GET | `/api/apicall/forceLogOut/{phoneno}/{password}` | 경로에 전화번호와 URL 인코딩한 비밀번호 | 원본 `Response`; `src` 내 호출부 확인되지 않음 |

CSRF 발급은 의도적으로 유효하지 않은 인증 정보를 보내 토큰을 받는 기존 구현이다. 발급 요청을 일반적인 로그인 성공 응답으로 해석하면 안 된다. 로그인 요청은 비밀번호에 `encodeURIComponent`를 적용한다.

`Fetch.loginHttp`는 `set-cookie` 헤더와 응답의 `signaldata.X-CSRF-TOKEN`을 저장하고, `global.gCookie`, `global.gToken`을 갱신한다. 응답의 `SetCookie`, `sessionId`로 쿠키를 보정하는 분기도 있다.

초기화 응답의 `data.session`, `data.message`, `data.hMenu`는 [applyPortalInitialization](src/i18n/portalSession.ts)에서 세션·언어 사전·메뉴에 적용한다. 세션 식별자와 언어·메시지 배열이 유효해야 적용된다.

근거: [로그인 처리](src/screens/SignIn/Action.tsx), [인증 HTTP 함수](src/lib/fetch.js).

### 세션 만료 처리

- 업무 API의 HTTP `401`, 응답 `TYPE=200130`, `STATUS=401`은 현재 로그인 세션을 만료 처리한다. HTTP `500` 이상은 이 판정에서 제외된다.
- HTTP `403`, 응답 `TYPE=403`, `STATUS=403`은 초기화 API를 재호출해 권한 부족과 세션 만료를 구분한다.
- 초기화 API 확인에서는 HTTP `401/403`, 응답 `TYPE=200111/200130/403`, `STATUS=401/403`, 세션 사용자·회사 불일치를 만료로 판정한다.
- 세션 확인은 15초 제한이 있고, 같은 세션의 동시 확인은 하나로 합친다. 네트워크 장애·시간 초과·판정 불가능한 응답은 `unknown`으로 처리한다.
- 만료 시 쿠키·토큰, 사용자·메뉴·세션 상태를 초기화한다. 이전 로그인에서 늦게 도착한 응답은 현재 세션을 초기화하지 않는다.

근거: [src/lib/session.ts](src/lib/session.ts).

## 공통 요청·응답 규칙

`Fetch.request(code, method, { body }, toastYN)`의 `method`는 URL의 업무 메서드 이름이며, HTTP 메서드는 항상 POST다. `body`는 호출자가 `JSON.stringify`한 문자열이다.

```http
POST /api/{code}/{method}
X-CSRF-TOKEN: {global.gToken}
Cookie: {global.gCookie}
AJAX: true
Accept: application/json
Content-Type: application/json;charset=UTF-8
User-Agent: okhttp/3.4.1
```

요청 전 네이티브 쿠키 저장소를 비우고 쿠키를 헤더에 직접 전달한다. 일반 요청은 `credentials: 'omit'`을 `headers` 안에 선언하고 있고, 세션 확인 요청은 fetch 옵션의 최상위에 선언한다. 두 구현은 동일하지 않다.

| 응답 항목 | 호출 코드에서의 의미 |
| --- | --- |
| `TYPE` | 업무 결과 코드. 여러 저장 화면은 `1`을 성공으로, Action 함수들은 `-1`을 업무 오류로 처리 |
| `MSG` | 사용자에게 표시할 서버 메시지 |
| `STATUS` | JSON 본문의 상태 값. HTTP 상태와 별개 |
| `DATA` / `data` | API마다 대소문자가 다름. 임의로 통일하면 안 됨 |
| `...F1`, `...F23`, `...F236`, `...G1`, `...G35` 등 | 업무별 데이터셋. 정확한 이름과 배열 여부는 각 래퍼의 접근 방식 참고 |

`Fetch.request`는 세션 처리 후 숫자 `TYPE=200111/200130/403`을 별도로 처리해 값을 반환하지 않을 수 있다. `TYPE=-1`은 대체로 Action에서 알림을 표시한 뒤 기존 반환 절차를 계속한다. 통신 예외는 공통 함수가 잡아 `undefined`를 반환할 수 있으므로, 모든 실패가 예외로 전달되는 구조는 아니다. 조직·직원 조회처럼 응답 검증 후 예외를 던지는 래퍼도 있다.

## 업무별 API 목록

아래 목록은 코드의 요청 본문과 래퍼 반환값을 대응시킨 것이다.

- 표의 경로 앞에는 서버 주소를 붙인다. 모든 행의 HTTP 메서드는 POST다.
- `body`, `body1`, `body2`, `body3`는 함수 인수이며 실제 필드가 아니다. 중괄호 표기는 JSON으로 직렬화하기 전 JavaScript 객체 구조다.
- 반환값은 전체 서버 응답이 아니라 **Action 함수가 호출자에게 돌려주는 값**이다. `전체 응답`은 파싱한 JSON 전체를 뜻한다.
- 함수명은 소스에 그대로 유지했다. 같은 함수명이라도 업무 파일이 다르면 다른 API다.

### 로그인·회원가입

소스: [src/screens/SignIn/Action.tsx](src/screens/SignIn/Action.tsx)

| 함수 | 경로 | 요청 본문 구조 | 래퍼 반환값 |
| --- | --- | --- | --- |
| `checkDuplicateId` | `/api/apicall/checkDuplicateId` | `body` | `DATA` |
| `sendSMSForCP` | `/api/apicall/sendSMSForCP` | `body` | 전체 응답 |
| `checkAuthNumber` | `/api/apicall/checkAuthNumber` | `body` | `DATA` |
| `applyOfSignUp` | `/api/apicall/applyOfSignUp` | `body` | 전체 응답 |
| `resetPassword` | `/api/apicall/resetPassword` | `body` | 전체 응답 |
| `checkPendingSignupRequestM` | `/api/apicall/checkPendingSignupRequestM` | `body` | `DATA` |
| `getCompanyList` | `/api/apicall/getCompanyList` | `body` | `DATA` |
| `getVendorList` | `/api/apicall/getVendorList` | `body` | `DATA` |

### 홈·일용직·연차촉진

소스: [src/screens/MyHome/Action.tsx](src/screens/MyHome/Action.tsx)

`LaborRefusalNotice`, `LaborRefusalNotice2`는 구버전으로 표시되어 있다. `getAnnualLeavePromotionInfo`는 소스 주석상 `getALPromotionInfo`로 대체된 미사용 함수다.

| 함수 | 경로 | 요청 본문 구조 | 래퍼 반환값 |
| --- | --- | --- | --- |
| `getEmpInfoM` | `/api/AAAA010101SVC/getEmpInfoM` | `{ AAAA010101F1: body }` | `AAAA010101F1` |
| `saveUserCp` | `/api/AAAA010101SVC/saveUserCp` | `{ AAAA010101F1: body }` | 전체 응답 |
| `saveMobileId` | `/api/AAAA010101SVC/saveMobileId` | `{ AAAA010101F1: body }` | 전체 응답 |
| `sendSMSForCP` | `/api/AAAA010101SVC/sendSMSForCP` | `body` | 전체 응답 |
| `checkAuthNumber` | `/api/AAAA010101SVC/checkAuthNumber` | `body` | `DATA` |
| `getInfoM` | `/api/PORM020201SVC/getMobile2` | `{ PORM020201F1: body }` | `PORM020201F1` |
| `getJobApplyList` | `/api/AAAA010101SVC/getJobApplyList` | `{ AAAA010101F1: {} }` | `AAAA010101G1` |
| `getJobPostList` | `/api/AAAA010101SVC/getJobPostList` | `{ AAAA010101F1: {} }` | `AAAA010101G1` |
| `save` | `/api/AAAA010101SVC/save` | `{ AAAA010101F1: body }` | 전체 응답 |
| `LaborRefusalNotice` | `/api/PORM020113SVC/LaborRefusalNotice` | `{ PORM020113F1: body }` | `PORM020113F1` |
| `LaborRefusalNotice2` | `/api/PORM020113SVC/LaborRefusalNotice2` | `{ PORM020113F1: body }` | `PORM020113F1` |
| `getAnnualLeavePromotionInfo` | `/api/PORM020113SVC/getAnnualLeavePromotionInfo` | `{ PORM020113F1: body }` | `PORM020113F1` |
| `getALPromotionInfo` | `/api/PORM020113SVC/getALPromotionInfo` | `{ PORM020113F1: body }` | `PORM020113F1` |
| `LaborRefusal_get` | `/api/PORM020113SVC/LaborRefusal_get` | `{ PORM020113F1: body }` | `PORM020113F1` |
| `saveRefusalNotice` | `/api/PORM020113SVC/save` | `{ PORM020113F1: body }` | 전체 응답 |
| `saveLaborNew` | `/api/PORM020113SVC/saveLaborNew` | `{ PORM020113F1: body }` | 전체 응답 |
| `LaborRefusal_confirm` | `/api/PORM020113SVC/LaborRefusal_confirm` | `body` | 전체 응답 |

### 출퇴근·비콘·근무기록

소스: [src/screens/WorkLog/Action.tsx](src/screens/WorkLog/Action.tsx)

| 함수 | 경로 | 요청 본문 구조 | 래퍼 반환값 |
| --- | --- | --- | --- |
| `getInfoM` | `/api/PORM020201SVC/getInfoM` | `{ PORM020201F1: body }` | `PORM020201F1` |
| `getNearOfficeM` | `/api/PORM020201SVC/getMobileDistance` | `{ PORM020201F1: body }` | `PORM020201F1` |
| `saveM` | `/api/PORM020201SVC/saveMobile2` | `{ PORM020201F1: body }` | 전체 응답 |
| `getBeaconListM` | `/api/PORM020201SVC/getBeaconListM` | `{ PORM020201F1: body }` | `PORM020201G1` |
| `saveBeaconM` | `/api/PORM020201SVC/saveBeaconM` | `{ PORM020201G1: { data: body } }` | 전체 응답 |
| `getCurrentBeaconRecordM` | `/api/PORM020201SVC/getCurrentBeaconRecordM` | `{ PORM020201F1: body }` | `PORM020201F1` |

### 연장근무

소스: [src/screens/Overtime/Action.tsx](src/screens/Overtime/Action.tsx)

`type='nd'`는 `PORU010301SVC`, `type='nc'`는 `PORU010320SVC`로 분기한다. `getAccumulatedHours('nd')`는 `calTime` 결과를 원래 입력에 합쳐 `accrueTime`을 순차 호출한다. 두 타입 이외의 값은 호출자가 전달하지 않아야 한다.

| 함수 | 경로 | 요청 본문 구조 | 래퍼 반환값 |
| --- | --- | --- | --- |
| `getOtTotTimeDispYn` | `/api/PORU010301SVC/getOtTotTimeDispYn` | `{ PORU010301F1: body }` | `PORU010301F1` |
| `getInfoM` | `/api/PORU010301SVC/getInfoM` | `{ PORU010301F1: body }` | `PORU010301F1` |
| `getListM` | `/api/PORU010301SVC/getListM` | `{ PORU010301F1: body }` | `PORU010301G1` |
| `getUserWSEInfo` | `/api/PORU010301SVC/getUserWSEInfo` | `{ PORU010301F1: body }` | `PORU010301F1` |
| `getAccumulatedHours('nd', …)` | `/api/PORU010301SVC/calTime` | `{ PORU010301F1: body }` | 후속 요청에 사용 |
| `getAccumulatedHours('nd', …)` | `/api/PORU010301SVC/accrueTime` | `{ PORU010301F1: { ...body, ...result1.PORU010301F1[0] } }` | `PORU010301F1[0]` |
| `getAccumulatedHours('nc', …)` | `/api/PORU010320SVC/weekTime` | `{ PORU010320F1: body }` | `PORU010320F1[0]` |
| `calTime` | `/api/PORU010320SVC/calTime` | `{ PORU010320F1: body }` | `PORU010320F1[0]` |
| `getDetailM('nd', …)` | `/api/PORU010301SVC/getDetailM` | `{ PORU010301F1: body }` | `PORU010301F1` |
| `getDetailM('nc', …)` | `/api/PORU010320SVC/getDetailM` | `{ PORU010320F1: body }` | `PORU010320F1` |
| `getApproval33` | `/api/PORU010320SVC/getApproval33` | `{ PORU010320G33: body }` | `PORU010320G33` |
| `getClearInfo` | `/api/PORU010301SVC/getClearInfo` | `{ PORU010301F1: body }` | `PORU010301F23[0]` |
| `saveApproval('nd', …)` | `/api/PORU010301SVC/saveApproval` | `{ PORU010301F23: body1, PORU010301G33: { data: body2 } }` | 전체 응답 |
| `saveApproval('nc', …)` | `/api/PORU010320SVC/saveApproval` | `{ PORU010320F23: body1, PORU010320G33: { data: body2 } }` | 전체 응답 |
| `recall('nd', …)` | `/api/PORU010301SVC/Collect` | `{ PORU010301F23: body }` | 전체 응답 |
| `recall('nc', …)` | `/api/PORU010320SVC/Collect` | `{ PORU010320F23: body }` | 전체 응답 |
| `cancelSchedule` | `/api/PORU010301SVC/cancel` | `{ PORU010301F23: body }` | 전체 응답 |
| `deleteMobile('nd', …)` | `/api/PORU010301SVC/delete` | `{ PORU010301F312: body }` | 전체 응답 |
| `deleteMobile('nc', …)` | `/api/PORU010320SVC/delete` | `{ PORU010320F312: body }` | 전체 응답 |
| `recallForApprover('nd', …)` | `/api/PORU010301SVC/GCollect` | `{ PORU010301F1: body1, PORU010301G1: { data: body2 } }` | 전체 응답 |
| `recallForApprover('nc', …)` | `/api/PORU010320SVC/GCollect` | `{ PORU010320F1: body1, PORU010320G1: { data: body2 } }` | 전체 응답 |
| `refusalForApprover('nd', …)` | `/api/PORU010301SVC/GApprovalCancel` | `{ PORU010301F1: body1, PORU010301G1: { data: body2 } }` | 전체 응답 |
| `refusalForApprover('nc', …)` | `/api/PORU010320SVC/GApprovalCancel` | `{ PORU010320F1: body1, PORU010320G1: { data: body2 } }` | 전체 응답 |
| `approveForApprover('nd', …)` | `/api/PORU010301SVC/GApproval` | `{ PORU010301F1: body1, PORU010301G1: { data: body2 } }` | 전체 응답 |
| `approveForApprover('nc', …)` | `/api/PORU010320SVC/GApproval` | `{ PORU010320F1: body1, PORU010320G1: { data: body2 } }` | 전체 응답 |

### 휴가 신청

소스: [src/screens/AnnualLeave/Action.tsx](src/screens/AnnualLeave/Action.tsx)

| 함수 | 경로 | 요청 본문 구조 | 래퍼 반환값 |
| --- | --- | --- | --- |
| `getInfoM` | `/api/PORU010302SVC/getInfoM` | `{ PORU010302F1: body }` | `PORU010302F1` |
| `getPTHR_DGMD` | `/api/PORU010302SVC/getPTHR_DGMD` | `{ PORU010302F1: body }` | `PORU010302G1` |
| `getListM` | `/api/PORU010302SVC/getListM` | `{ PORU010302F1: body }` | `PORU010302G1` |
| `getDetailM` | `/api/PORU010302SVC/getDetailM` | `{ PORU010302F1: body }` | `PORU010302F1` |
| `getDt` | `/api/PORU010302SVC/getDetail35` | `{ PORU010302G1: body }` | `PORU010302G35` |
| `getApproval33` | `/api/PORU010302SVC/getApproval33` | `{ PORU010302G33: body }` | `PORU010302G33` |
| `getClearInfo` | `/api/PORU010302SVC/getClearInfo` | `{ PORU010302F1: body }` | `PORU010302F23` |
| `saveApproval` | `/api/PORU010302SVC/saveApproval` | `{ PORU010302F236: body1, PORU010302G35: { data: body2 }, PORU010302G33: { data: body3 } }` | 전체 응답 |
| `recall` | `/api/PORU010302SVC/Collect` | `{ PORU010302F236: body }` | 전체 응답 |
| `deleteMobile` | `/api/PORU010302SVC/delete` | `{ PORU010302F236: body }` | 전체 응답 |
| `deleteRow` | `/api/PORU010302SVC/deleterow` | `{ PORU010302G35: { data: body } }` | 전체 응답 |
| `recallForApprover` | `/api/PORU010302SVC/GCollect` | `{ PORU010302F1: body1, PORU010302G1: { data: body2 } }` | 전체 응답 |
| `refusalForApprover` | `/api/PORU010302SVC/GApprovalCancel` | `{ PORU010302F1: body1, PORU010302G1: { data: body2 } }` | 전체 응답 |
| `approveForApprover` | `/api/PORU010302SVC/GApproval` | `{ PORU010302F1: body1, PORU010302G1: { data: body2 } }` | 전체 응답 |

### 휴가 변경·취소

소스: [src/screens/AnnualLeave/Action.tsx](src/screens/AnnualLeave/Action.tsx)

| 함수 | 경로 | 요청 본문 구조 | 래퍼 반환값 |
| --- | --- | --- | --- |
| `getOfChange` | `/api/PORU010303SVC/get` | `{ PORU010303F1: body }` | `PORU010303F3126[0]` |
| `getDtOfChange` | `/api/PORU010303SVC/getDetail35` | `{ PORU010303G1: body }` | `PORU010303G35` |
| `saveApprovalOfChange` | `/api/PORU010303SVC/save` | `{ PORU010303F3126: body1, PORU010303G35: { data: body2 }, PORU010303G33: { data: body3 } }` | 전체 응답 |

### 연차 사용 계획

소스: [src/screens/AnnualLeave/Action.tsx](src/screens/AnnualLeave/Action.tsx)

| 함수 | 경로 | 요청 본문 구조 | 래퍼 반환값 |
| --- | --- | --- | --- |
| `getInfoMOfSchedule` | `/api/PORU010304SVC/getInfoM` | `{ PORU010304F1: body }` | `PORU010304F1` |
| `getListMOfSchedule` | `/api/PORU010304SVC/getListM` | `{ PORU010304F1: body }` | `PORU010304G1` |
| `getTimelineMOfSchedule` | `/api/PORU010304SVC/getTimelineM` | `{ PORU010304F1: body }` | `PORU010304G1` |
| `getInfoMOfSchedule2` | `/api/PORU010304SVC/getInfoM2` | `{ PORU010304F1: body }` | `PORU010304F1` |
| `getTimelineMOfSchedule2` | `/api/PORU010304SVC/getTimelineM2` | `{ PORU010304F1: body }` | `PORU010304G1` |
| `getDetailMOfSchedule` | `/api/PORU010304SVC/getDetailM` | `{ PORU010304F1: body }` | `PORU010304F1` |
| `getDtOfSchedule` | `/api/PORU010304SVC/getDetail35` | `{ PORU010304G1: body }` | `PORU010304G35` |
| `getClearInfoOfSchedule` | `/api/PORU010304SVC/getClearInfo` | `{ PORU010304F1: body }` | `PORU010304F23` |
| `saveApprovalOfSchedule` | `/api/PORU010304SVC/saveApproval` | `{ PORU010304F236: body1, PORU010304G35: { data: body2 }, PORU010304G33: { data: body3 } }` | 전체 응답 |
| `recallOfSchedule` | `/api/PORU010304SVC/Collect` | `{ PORU010304F236: body }` | 전체 응답 |
| `deleteMobileOfSchedule` | `/api/PORU010304SVC/delete` | `{ PORU010304F236: body }` | 전체 응답 |
| `deleteRowOfSchedule` | `/api/PORU010304SVC/deleterow` | `{ PORU010304G35: { data: body } }` | 전체 응답 |
| `recallForApproverOfSchedule` | `/api/PORU010304SVC/GCollect` | `{ PORU010304F1: body1, PORU010304G1: { data: body2 } }` | 전체 응답 |
| `refusalForApproverOfSchedule` | `/api/PORU010304SVC/GApprovalCancel` | `{ PORU010304F1: body1, PORU010304G1: { data: body2 } }` | 전체 응답 |
| `approveForApproverOfSchedule` | `/api/PORU010304SVC/GApproval` | `{ PORU010304F1: body1, PORU010304G1: { data: body2 } }` | 전체 응답 |

### 결재함

소스: [src/screens/Approval/Action.tsx](src/screens/Approval/Action.tsx)

| 함수 | 경로 | 요청 본문 구조 | 래퍼 반환값 |
| --- | --- | --- | --- |
| `getInfoM` | `/api/PORU010104SVC/getInfoM` | `{ PORU010104F1: body }` | `PORU010104F1` |
| `getListM` | `/api/PORU010104SVC/getListM` | `{ PORU010104F1: body }` | `PORU010104G1` |
| `getDashboardM` | `/api/PORU010104SVC/getDashboardM` | `{ PORU010104F1: body }` | `PORU010104G1` |

### 개인 결재선·조직·직원

소스: [src/screens/PersonalApprovalLine/Action.tsx](src/screens/PersonalApprovalLine/Action.tsx)

`get`과 `getEmpList`는 `BASE_MONTH: number`, `COMPANY_CODE: string`을 받고, 직원 조회는 `ORG_CODE`, `ORG_NAME`, `LEVEL`을 추가로 받는다. 두 함수는 오류 응답 또는 예상 배열 누락 시 예외를 던진다.

| 함수 | 경로 | 요청 본문 구조 | 래퍼 반환값 |
| --- | --- | --- | --- |
| `getMyApprLine` | `/api/PORX010700SVC/getInfoM` | `{ PORX010700F1: body }` | `PORX010700G1` |
| `saveMobile` | `/api/PORX010700SVC/saveMobile` | `{ PORX010700F1: body1, PORX010700G1: { data: body2 } }` | 전체 응답 |
| `deleteM` | `/api/PORX010700SVC/deleteMobile` | `{ PORX010700F1: body }` | 전체 응답 |
| `get` | `/api/POR040105SVC/get` | `{ POR040105F1: { ...body, INCLUDE_CHILD: 'Y' }, pageId: 'POR040105V' }` | `POR040105G1` |
| `getEmpList` | `/api/PORX010700SVC/getEmpList` | `{ PORX010700F1: { ...body, S_DEPT_CODE: body.ORG_CODE, EMP_TYPE: 'CURRENT', EMP_COUNT: body.ORG_NAME, INCLUDE_CHILD: 'Y', INCLUDE_LEAVE: 'N', INCLUDE_DISPATCH: 'N' } }` | `PORX010700G1` |

### 급여

소스: [src/screens/Account/Action.tsx](src/screens/Account/Action.tsx)

| 함수 | 경로 | 요청 본문 구조 | 래퍼 반환값 |
| --- | --- | --- | --- |
| `getDetailM` | `/api/PORA010101SVC/getDetailM` | `{ PORA010101F1: body }` | `PORA010101F1` |

### 계정·증명서

소스: [src/screens/Etc/Action.tsx](src/screens/Etc/Action.tsx)

| 함수 | 경로 | 요청 본문 구조 | 래퍼 반환값 |
| --- | --- | --- | --- |
| `getUserInfoNLoginHistory` | `/api/COM060104SVC/get` | `{ COM060104F1: body }` | 전체 응답 |
| `checkPw` | `/api/COM060104SVC/checkPw` | `body` | 전체 응답 |
| `changePw` | `/api/COM060104SVC/changepw` | `{ COM060104F1: body }` | 전체 응답 |
| `saveUserInfo` | `/api/COM060104SVC/save` | `{ COM060104F1: body }` | 전체 응답 |
| `getInfoMOfCert` | `/api/PORU010203SVC/getInfoM` | `{ PORU010203F1: body }` | `PORU010203F1` |
| `getListMOfCert` | `/api/PORU010203SVC/getListM` | `{ PORU010203F1: body }` | `PORU010203G1` |
| `getEmpInfoOfCert` | `/api/PORU010203SVC/getEmpInfo` | `{ PORU010203F1: body }` | `PORU010203F3` |
| `getDetailMOfCert` | `/api/PORU010203SVC/getDetailM` | `{ PORU010203F1: body }` | `PORU010203F1` |
| `saveApproval` | `/api/PORU010203SVC/saveApproval` | `{ PORU010203F1: body1, PORU010203G1: { data: body2 } }` | 전체 응답 |
| `recall` | `/api/PORU010203SVC/Collect` | `{ PORU010203F236: body }` | 전체 응답 |
| `deleteMobile` | `/api/PORU010203SVC/delete` | `{ PORU010203F236: body }` | 전체 응답 |
| `recallForApprover` | `/api/PORU010203SVC/GCollect` | `{ PORU010203F1: body1, PORU010203G1: { data: body2 } }` | 전체 응답 |
| `refusalForApprover` | `/api/PORU010203SVC/GApprovalCancel` | `{ PORU010203F1: body1, PORU010203G1: { data: body2 } }` | 전체 응답 |
| `approveForApprover` | `/api/PORU010203SVC/GApproval` | `{ PORU010203F1: body1, PORU010203G1: { data: body2 } }` | 전체 응답 |
| `savePrintCount` | `/api/PORU010203SVC/GPrintCount` | `{ PORU010203G1: { data: body } }` | 전체 응답 |
| `generateCerti` | `/api/PORU010203SVC/generateCerti` | `{ PORU010203F1: body }` | 전체 응답 |

### 인사 정보

소스: [src/screens/Etc/ActionEmp.tsx](src/screens/Etc/ActionEmp.tsx)

| 함수 | 경로 | 요청 본문 구조 | 래퍼 반환값 |
| --- | --- | --- | --- |
| `getSessionEmpInfo` | `/api/POR040113SVC/getSessionEmpInfo` | `{}` | `POR040113F0` |
| `get2` | `/api/PORM010116SVC/get2` | `{ PORM010116G2: body }` | `PORM010116F2` |
| `getTBase` | `/api/PORM010116SVC/getTBase` | `{ PORM010116G2: body }` | `PORM010116TF0301` |
| `getTBody` | `/api/PORM010116SVC/getTBody` | `{ PORM010116G2: body }` | `PORM010116TG0310` |
| `getTBankAcct` | `/api/POR040113SVC/getTBankAcct` | `{ POR040113G2: body }` | `POR040113TG0316` |
| `getTAsset` | `/api/POR040113SVC/getTAsset` | `{ POR040113G2: body }` | `POR040113TG0315` |
| `getTAppoint` | `/api/POR040113SVC/getTAppoint` | `{ POR040113G2: body }` | `POR040113TG0317` |
| `getTFamily` | `/api/PORM010116SVC/getTFamily` | `{ PORM010116G2: body }` | `PORM010116TG0302` |
| `getTCareer` | `/api/POR040113SVC/getTCareer` | `{ POR040113G2: body }` | `POR040113TG0303` |
| `getTSchool` | `/api/POR040113SVC/getTSchool` | `{ POR040113G2: body }` | `POR040113TG0304` |
| `getTAward` | `/api/POR040113SVC/getTAward` | `{ POR040113G2: body }` | `POR040113TG0305` |
| `getTLicence` | `/api/POR040113SVC/getTLicence` | `{ POR040113G2: body }` | `POR040113TG0307` |
| `getTLanguage` | `/api/POR040113SVC/getTLanguage` | `{ POR040113G2: body }` | `POR040113TG0308` |
| `getTEvaluation_Overseas` | `/api/PORM010116SVC/getTEvaluation_Overseas` | `{ PORM010116G2: body }` | `PORM010116TG0314` |
| `save` | `/api/POR040113SVC/save` | `body` | 전체 응답 |

### 공통 코드·결재선

소스: [src/screens/Common/Action.tsx](src/screens/Common/Action.tsx)

| 함수 | 경로 | 요청 본문 구조 | 래퍼 반환값 |
| --- | --- | --- | --- |
| `getPopup` | `/api/COM050101SVC/getPopup` | `{ groupCode, SQL }` | `data` |
| `getCode` | `/api/COM050101SVC/getCode` | `{ searchType, groupCode, SQL }` | `data` |
| `getApprLine` | `/api/PORU010399SVC/get` | `{ PORU010399F1: body }` | `PORU010399G1` |
| `getApprLineM` | `/api/PORU010399SVC/getApprLineM` | `{ PORU010399F1: body }` | `PORU010399G1` |

### 포털 초기화·공통 라이브러리

소스: [src/lib/fetch.js](src/lib/fetch.js)

| 함수 | 경로 | 요청 본문 구조 | 래퍼 반환값 |
| --- | --- | --- | --- |
| `getInit` | `/api/G1E000000SVC/getInitNewPortal` | `{ WINS: {} }` | `data` |
| `getCommonCode` | `/api/SMS070010SVC/getCode` | `option` | 전체 응답 |
| `updatePushToken` | `/api/VTX010101SVC/appUserToken` | `{ APP_ID: 'G1MB', MOBILE_TOKEN: mobileToken }` | 전체 응답 |
| `getFileList` | `/api/file/getList` | `item` | 전체 응답 |
| `fetchCommonCode` | `/api/COM050101SVC/getCode` | `{ groupCode, SQL }` | 전체 응답 |

## 주요 요청 예시

아래 예시는 실제 호출부의 구조를 따른다. 식별자·좌표·기기 정보는 예시 값이다. 서버의 필수 필드 전체를 보장하는 스키마는 아니다.

### 회원가입 인증

회원가입 화면은 다음 순서로 호출한다. 각 경로의 접두사는 `/api/apicall/`이다.

| 메서드 | 요청 필드 | 화면에서 확인하는 결과 |
| --- | --- | --- |
| `checkDuplicateId` | `OPEN_API_YN: 'Y'`, `USER_ID: 휴대폰번호` | 반환 `DATA.CNT === 0` |
| `sendSMSForCP` | `OPEN_API_YN: 'Y'`, `USER_CP: 휴대폰번호`, `REQ_SCREEN: 'SIGNUP'` | `TYPE === 1` |
| `checkAuthNumber` | `OPEN_API_YN: 'Y'`, `USER_CP: 휴대폰번호`, `AUTH_CODE: 인증번호` | 반환 `DATA.AUTH_YN === 'Y'` |
| `applyOfSignUp` | `OPEN_API_YN`, `COMPANY_CODE`, `VENDOR_CODE`, `VENDOR_NAME`, `USER_ID`, `PW`, `USER_NAME`, `BIRTHDAY`, `GENDER`, `USER_CP`, `EMAIL` | `TYPE === 1`; 관리자 승인 안내 |

비밀번호 찾기는 같은 SMS·인증 API를 사용한다. 발송 요청에 `PW_CHECK_YN: 'Y'`, `USER_ID`, `USER_NAME_LOC`, `REQ_SCREEN: 'FINDPW'`를 추가하고, 연락처는 `USER_CP` 또는 `EMAIL` 중 선택한 수단을 보낸다. `resetPassword`는 `OPEN_API_YN: 'Y'`, `USER_ID`, `USER_NAME_LOC`, 선택한 연락처, 새 `PW`를 보낸다.

근거: [회원가입 화면](src/screens/SignIn/SGN010201.tsx), [비밀번호 찾기 화면](src/screens/SignIn/SGN030101.tsx).

### 근무기록 월 조회

`WorkLog/Action.getInfoM` → `POST /api/PORM020201SVC/getInfoM`

```json
{
  "PORM020201F1": {
    "YEAR_MONTH": "202612",
    "WA_GUBUN": "GW"
  }
}
```

화면은 반환된 `PORM020201F1.HD`를 캘린더에, `PORM020201F1.DT`를 근무기록 목록에 사용한다.

### 가까운 사무소 조회

`WorkLog/Action.getNearOfficeM` → `POST /api/PORM020201SVC/getMobileDistance`

```json
{
  "PORM020201F1": {
    "WA_LAT": 37.5,
    "WA_LON": 127.0,
    "GPS_PROVIDER": "EXPO_LOCATION",
    "device": {
      "date": "20261217090000",
      "timestamp": 1797465600000
    }
  }
}
```

`GPS_PROVIDER`는 `EXPO_LOCATION` 또는 `RN_GEOLOCATION`이다. 화면은 응답의 `ET_STATUS === 'Y'`로 사무소 범위 내 여부를 판단하고, `ET_AREA_CODE`, `ET_AREA_NAME`, `ET_SEQ_NO`를 출퇴근 저장에 사용한다.

### 비콘 출입 기록 저장

`WorkLog/Action.saveBeaconM` → `POST /api/PORM020201SVC/saveBeaconM`

```json
{
  "PORM020201G1": {
    "data": [
      {
        "COMPANY_CODE": "EXAMPLE",
        "EMP_ID": "EMP001",
        "WA_LOG_DATETIME": "20261217090000",
        "WA_LOG_DATE": "20261217",
        "WA_LOG_TIME": "0900",
        "WA_GUBUN": "GW",
        "WA_TYPE": "",
        "FWH_TYPE": "S",
        "MOBILE_INFO": "{기기 정보 JSON 문자열}",
        "MOBILE_TOKEN": "{기기 ID}",
        "UUID": "00000000-0000-0000-0000-000000000001",
        "MAJOR": 1,
        "MINOR": 1
      }
    ]
  }
}
```

현재 출입 화면은 GPS로 사무소가 확인된 경우에도 이 API를 사용한다. 이때 `UUID`, `MAJOR`, `MINOR` 대신 `WAT_AREA`, `WAT_AREA_NAME`, `WAT_AREA_SEQ`, `WAT_STATUS`, `SAVE_TYPE: 'APP'`, `OOO_REASON: ''`를 보낸다. 저장 뒤 `getCurrentBeaconRecordM`을 `{ "PORM020201F1": {} }`로 호출해 최신 기록을 갱신한다.

일반 출퇴근 저장은 별도 `saveMobile2` API를 사용한다. 본문은 `PORM020201F1`이며 `EMP_ID`, 출퇴근 일시, `WA_GUBUN`, `WA_TYPE`, `FWH_TYPE`, 사무소 정보, `SAVE_TYPE`, 기기 정보, `OOO_REASON`을 보낸다.

근거: [홈 위치·출퇴근 처리](src/screens/MyHome/MYH010101.tsx), [출입 기록 화면](src/screens/MyHome/BeaconAttendanceScreen.tsx), [월 근무기록 화면](src/screens/WorkLog/WLO010101.tsx).

## 파일 API

| HTTP | 경로 | 입력 | 반환·사용 방식 |
| --- | --- | --- | --- |
| POST | `/api/file/getList` | JSON: 파일 조회 조건을 그대로 전달 | `Fetch.getFileList`는 JSON 전체 반환 |
| POST | `/api/file/upload` | multipart: `COMPANY_CODE`, `REF_NO`, `REF_TYPE`, `S_FUNC_CODE`, `JOB_NO`, `REMARKS`, `PUBLIC_YN`, `file` | 홈 `uploadFile`은 `TYPE === 1`일 때 `data` 반환, 그 외 예외 |
| POST | `/api/file/delete` | JSON: 아래 삭제 필드 | 홈 `deleteFile`은 JSON 전체 반환; 응답 없음·`TYPE === -1`이면 알림 후 예외 |
| GET | `/api/file/getDownload/{COMPANY_CODE}/{S_FUNC_CODE}/{FILE_MGT_CODE}` | 경로 변수, 다운로드 시 쿠키·CSRF 헤더 | 이미지 표시 또는 파일 다운로드·공유 |
| POST | `/api/file/download` | multipart: `COMPANY_CODE`, `SEARCH_COMPANY_CODE`, `S_FUNC_CODE`, `FILE_MGT_CODE` | 기존 `Download` 구현은 `futch` 결과를 성공 콜백에 전달 |

홈 업로드는 `REF_TYPE='PT'`, `S_FUNC_CODE='PT'`, `JOB_NO='N'`, `REMARKS=''`, `PUBLIC_YN='N'`을 고정한다. 파일 파트는 `uri`, `type`, `name`을 구성하며, 기본 MIME은 `application/octet-stream`이다. 회사 코드는 함수 기본값이 `HTNS`이고 인수로 변경할 수 있다.

홈 삭제 요청:

```js
{
  S_FUNC_CODE: 'PT',
  SEARCH_COMPANY_CODE: companyCode,
  FILE_MGT_CODE: fileMgtCode,
  YYMMDD: yymmdd,
  REF_NO: refNo,
  FILE_NAME: fileName,
  REF_TYPE: 'PT'
}
```

기존 [File 컴포넌트](src/components/File.tsx)의 `getFileList`는 `REF_NO`가 없으면 `null`, 공통 요청 결과가 없으면 `{}`를 반환한다. [ImageView](src/components/ImageView.tsx)는 서버 파일 삭제 시 파일 객체를 그대로 `/api/file/delete`에 전달한다. 호출부별 요청 차이를 유지해야 한다.

근거: [홈 업로드·삭제](src/screens/MyHome/Action.tsx), [다운로드·공유](src/components/LVImage.tsx), [프로필 이미지](src/components/LVProfileImage.tsx), [기존 다운로드 함수](src/lib/download.js), [기존 업로드 함수](src/lib/upload.js).

## 코드에서 확인된 정리 과제

아래 항목은 현재 구현을 설명하며, 이번 문서 작성에서는 동작을 변경하지 않았다.

| 항목 | 확인 내용 | 후속 작업 시 기준 |
| --- | --- | --- |
| 서버 주소 선택 | `env.tsx`는 운영 설정을 고정 선택하고, 그 파일의 `fetchURL`은 운영·로컬로 중복 선언됨 | 실행 환경별 주소 선택과 중복 키 정리 |
| 인증 클라이언트 분리 | 주 경로는 세션 쿠키·CSRF, 별도 `apiClient.ts`는 access/refresh 토큰. `src/api/client.ts`는 비어 있음 | 실제 서버 인증 계약을 기준으로 사용 경로 결정 |
| 오류 반환 | 공통 함수는 실패 시 `undefined`를 반환할 수 있고 다수 Action은 곧바로 `result.TYPE`에 접근 | 공통 실패 계약을 정하고 호출자와 함께 수정 |
| 오류·응답 형식 | 공통 함수와 각 Action에 알림 처리가 분산됨. `DATA`, `data`, 업무 데이터셋, `[0]` 접근이 혼재 | 실제 응답 확인 후 API별 타입과 반환 규약 정의 |
| 설정 옵션 미반영 | 개인 결재선 직원 조회가 `logResponse: false`를 전달하지만 `Fetch.request`는 해당 옵션을 읽지 않음 | 옵션 지원 또는 호출부 정리 |
| 기존 다운로드 | `src/lib/download.js`는 `Fetch.fetchURL`을 참조하지만 `Fetch`의 기본 export에 해당 속성이 없음 | 현재 `LVImage`의 다운로드 흐름과 사용 여부 확인 |
| 연장근무 누적시간 | `accrueTime` 호출 후에도 첫 요청의 `result1.TYPE`을 다시 검사함 | 두 번째 응답의 오류 처리 확인 |
| 서버 구현 확인 필요 주석 | 홈 `getEmpInfoM`, 결재함 `getListM`, 급여 `getDetailM`에 신규 정의 관련 주석이 남아 있음 | 클라이언트 경로와 서버 구현의 일치 여부 확인 |
| 출퇴근 저장 필드 | 일반 출퇴근 저장의 `SAVE_TYPE`에 서버 수신 여부 확인 주석이 있음 | 서버 수신·처리 여부 확인 |

요청·응답의 전체 필드와 필수 여부, 권한별 사용 가능 범위, 서버의 성공·오류 코드 전체 목록은 백엔드 코드 또는 별도 명세 확인이 필요하다.
