-- DB 문구 변경 및 관련 파일 변경 이력
-- 앞으로 변경할 때는 이 파일 끝에 번호, 변경 내용, 변경 파일, 필요한 SQL을 추가합니다.
-- DB 변경이 없으면 변경 파일과 내용만 주석으로 기록합니다.
-- 적용한 이력은 수정하지 않고 다음 번호에 정정 내역을 추가합니다.
-- 전체 파일을 재실행하지 말고 적용할 번호의 SQL만 선택해서 실행합니다.
-- Manual commit에서 실행하고 각 UPDATE가 1행인지 확인한 후 직접 COMMIT합니다.
-- 예상과 다르면 같은 세션에서 ROLLBACK합니다. 이 파일에는 COMMIT을 포함하지 않습니다.
-- 실제 적용 후 해당 번호에 환경/실행자/일시를 주석으로 기록합니다.

-- ============================================================================
-- 0001. 입사기록카드 → 개인프로필
-- 메시지: MOBILE_000130
-- KO: 입사기록카드 → 개인프로필
-- EN: Personnel Record → Personal Profile
-- 변경 파일:
--   src/navigation/HomeNavigator.tsx: 화면 제목 기본 문구 변경
--   src/screens/Etc/ETC010101.tsx: 메뉴 기본 문구 변경
--   i18n/new-messages.json: KO/EN 등록 원본 변경
--   i18n/message-mapping.json: 원문 매핑 변경
--   i18n/db-registration.json: 최초 등록용 JSON 갱신
--   i18n/db-registration.sql: 최초 등록용 INSERT 갱신
--   I18N.md: 화면 명칭 및 변경 이력 파일 안내 수정
--   i18n/DBEAVER.md: 변경 이력 파일 안내 추가
-- DB 실행: 이 작업에서는 실행하지 않음
-- 적용 기록(환경/실행자/일시):
-- ============================================================================

UPDATE G1EADM.ADMSY011
SET MSG_CONTENTS = '개인프로필',
    STATUS = 'R',
    CHANGE_DATE = TRUNC(CAST(SYSTIMESTAMP AT TIME ZONE '+09:00' AS TIMESTAMP), 'HH24'),
    CHANGE_USER_ID = 'shpark93',
    CHANGE_USER_NAME = '박소희'
WHERE MSG_ID = 'MOBILE_000130'
  AND MSG_LANG = 'KO'
  AND MSG_CONTENTS = '입사기록카드';

UPDATE G1EADM.ADMSY011
SET MSG_CONTENTS = 'Personal Profile',
    STATUS = 'R',
    CHANGE_DATE = TRUNC(CAST(SYSTIMESTAMP AT TIME ZONE '+09:00' AS TIMESTAMP), 'HH24'),
    CHANGE_USER_ID = 'shpark93',
    CHANGE_USER_NAME = '박소희'
WHERE MSG_ID = 'MOBILE_000130'
  AND MSG_LANG = 'EN'
  AND MSG_CONTENTS = 'Personnel Record';

-- 적용 전후 확인: KO/EN 각 1행이어야 합니다.
-- 적용 전: 입사기록카드 / Personnel Record
-- 적용 후: 개인프로필 / Personal Profile
SELECT MSG_ID, MSG_LANG, MSG_CONTENTS, STATUS, CHANGE_DATE, CHANGE_USER_ID, CHANGE_USER_NAME
FROM G1EADM.ADMSY011
WHERE MSG_ID = 'MOBILE_000130'
  AND MSG_LANG IN ('KO', 'EN')
ORDER BY MSG_LANG;

-- ============================================================================
-- 0002. 모든 문구 및 파일 변경의 이력 관리 규칙 등록
-- 변경 파일:
--   AGENTS.md: 작업마다 이 파일에 변경 내역을 누적하도록 저장소 작업 지침 추가
-- DB 변경: 없음
-- ============================================================================

-- ============================================================================
-- 0003. 문구 UPDATE문의 상태 및 변경자 정보 추가
-- 변경 파일:
--   i18n/db-changes.sql: 0001의 미실행 KO/EN UPDATE문 및 확인 SELECT 수정
-- 변경 내용:
--   STATUS = 'R', CHANGE_USER_ID = 'shpark93', CHANGE_USER_NAME = '박소희'
--   CHANGE_DATE는 기존 GMT +09:00 실행 시각 표현식 유지
-- 적용 SQL: 0001의 UPDATE문 사용
-- DB 실행: 이 작업에서는 실행하지 않음
-- ============================================================================

-- ============================================================================
-- 0004. CHANGE_DATE를 시 단위로 저장하도록 변경
-- 변경 파일:
--   i18n/db-changes.sql: 0001의 KO/EN UPDATE문에서 CHANGE_DATE에 TRUNC 적용
-- 변경 내용:
--   GMT +09:00 실행 시각을 'HH24' 단위로 절삭하여 분·초를 00으로 저장
-- 적용 SQL: 0001의 UPDATE문 사용
-- DB 실행: 이 작업에서는 실행하지 않음
-- ============================================================================
