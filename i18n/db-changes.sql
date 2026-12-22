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

-- ============================================================================
-- 0005. 일용직 진입·진출 기록 카드에 조회 데이터 연결
-- 변경 파일:
--   src/screens/MyHome/BeaconAttendanceScreen.tsx: WA_START_DATE/TIME 및 WAST_AREA_NAME을
--     진입 기록에, WA_END_DATE/TIME 및 WAET_AREA_NAME을 진출 기록에 연결
--     유효한 일자·시간은 HH:mm으로 표시하고 미기록은 '기록 전' 유지
--     저장 후 갱신 여부를 진입·진출 날짜와 시간으로 비교하도록 변경
--   scripts/attendance-location.test.cjs: 일용직 조회 API 모의 응답 갱신 및
--     진입·진출 표시, 미기록, 자정, 다음 날 진출, 저장 후 갱신 검증 추가
-- DB 변경: 없음
-- DB 실행: 이 작업에서는 실행하지 않음
-- ============================================================================

-- ============================================================================
-- 0006. 진입·진출 시간 글씨 축소 및 일자 표시 추가
-- 변경 파일:
--   src/screens/MyHome/TodayAccessRecord.tsx: 시간 글씨를 28에서 22로 축소하고
--     시간 아래에 11 크기의 일자 표시 추가
--   src/screens/MyHome/BeaconAttendanceScreen.tsx: 각 기록의 일자를 YYYY-MM-DD로 전달
--   scripts/attendance-location.test.cjs: 진입·진출 및 다음 날 진출 일자 검증 갱신
-- DB 변경: 없음
-- DB 실행: 이 작업에서는 실행하지 않음
-- ============================================================================

-- ============================================================================
-- 0007. 일용직 진입·진출 조회 응답 필드를 MIN/MAX 기준으로 변경
-- 변경 파일:
--   src/screens/MyHome/BeaconAttendanceScreen.tsx: 진입은 MIN_WA_LOG_DATE,
--     MIN_WA_LOG_TIME, MIN_WAT_AREA_NAME, 진출은 MAX_WA_LOG_DATE,
--     MAX_WA_LOG_TIME, MAX_WAT_AREA_NAME으로 연결 및 저장 후 갱신 비교 변경
--     조회 요청의 WA_START_DATE와 시간·일자·장소 표시 형식은 유지
--   scripts/attendance-location.test.cjs: 조회 응답 및 검증 데이터를 새 필드로 갱신
-- DB 변경: 없음
-- DB 실행: 이 작업에서는 실행하지 않음
-- ============================================================================

-- ============================================================================
-- 0008. 비콘 출입 미확인 판정을 MIN/MAX_WA_LOG_DATETIME 기준으로 변경
-- 변경 파일:
--   src/screens/MyHome/BeaconAttendanceScreen.tsx: 저장 전후의 MIN_WA_LOG_DATETIME과
--     MAX_WA_LOG_DATETIME이 모두 같은 경우 출입 미확인 메시지를 표시하도록 변경
--   scripts/attendance-location.test.cjs: DATETIME 응답 추가 및 초 단위 변경 검증
-- DB 변경: 없음
-- DB 실행: 이 작업에서는 실행하지 않음
-- ============================================================================

-- ============================================================================
-- 0009. 보안 전자 출입증 및 진입/진출하기 KO/EN 문구 변경
-- 변경 파일:
--   i18n/db-changes.sql: 변경된 문구의 KO/EN UPDATE 4건 및 확인 SELECT 추가
-- 메시지:
--   MOBILE_000133 KO: 전자 출입증 → 보안 전자 출입증
--   MOBILE_000133 EN: Digital Access Pass → Secure Digital Access Pass
--   MOBILE_000146 KO: 출입하기 → 진입/진출하기
--   MOBILE_000146 EN: Enter → Enter/Exit
-- 기존 문구가 일치하는 행만 변경합니다. 각 UPDATE의 기대 반영 행수는 1행입니다.
-- 신규 메시지 MOBILE_000676~000679는 이 UPDATE 대상에 포함하지 않습니다.
-- 신규 등록은 db-registration.sql의 해당 INSERT문을 사용합니다.
-- DB 실행: 이 작업에서는 실행하지 않음
-- 적용 기록(환경/실행자/일시):
-- ============================================================================

UPDATE G1EADM.ADMSY011
SET MSG_CONTENTS = '보안 전자 출입증',
    STATUS = 'R',
    CHANGE_DATE = TRUNC(CAST(SYSTIMESTAMP AT TIME ZONE '+09:00' AS TIMESTAMP), 'HH24'),
    CHANGE_USER_ID = 'shpark93',
    CHANGE_USER_NAME = '박소희'
WHERE MSG_ID = 'MOBILE_000133'
  AND MSG_LANG = 'KO'
  AND MSG_CONTENTS = '전자 출입증';

UPDATE G1EADM.ADMSY011
SET MSG_CONTENTS = 'Secure Digital Access Pass',
    STATUS = 'R',
    CHANGE_DATE = TRUNC(CAST(SYSTIMESTAMP AT TIME ZONE '+09:00' AS TIMESTAMP), 'HH24'),
    CHANGE_USER_ID = 'shpark93',
    CHANGE_USER_NAME = '박소희'
WHERE MSG_ID = 'MOBILE_000133'
  AND MSG_LANG = 'EN'
  AND MSG_CONTENTS = 'Digital Access Pass';

UPDATE G1EADM.ADMSY011
SET MSG_CONTENTS = '진입/진출하기',
    STATUS = 'R',
    CHANGE_DATE = TRUNC(CAST(SYSTIMESTAMP AT TIME ZONE '+09:00' AS TIMESTAMP), 'HH24'),
    CHANGE_USER_ID = 'shpark93',
    CHANGE_USER_NAME = '박소희'
WHERE MSG_ID = 'MOBILE_000146'
  AND MSG_LANG = 'KO'
  AND MSG_CONTENTS = '출입하기';

UPDATE G1EADM.ADMSY011
SET MSG_CONTENTS = 'Enter/Exit',
    STATUS = 'R',
    CHANGE_DATE = TRUNC(CAST(SYSTIMESTAMP AT TIME ZONE '+09:00' AS TIMESTAMP), 'HH24'),
    CHANGE_USER_ID = 'shpark93',
    CHANGE_USER_NAME = '박소희'
WHERE MSG_ID = 'MOBILE_000146'
  AND MSG_LANG = 'EN'
  AND MSG_CONTENTS = 'Enter';

-- 적용 전후 확인: 메시지별 KO/EN 각 1행, 총 4행이어야 합니다.
SELECT MSG_ID, MSG_LANG, MSG_CONTENTS, STATUS, CHANGE_DATE, CHANGE_USER_ID, CHANGE_USER_NAME
FROM G1EADM.ADMSY011
WHERE MSG_ID IN ('MOBILE_000133', 'MOBILE_000146')
  AND MSG_LANG IN ('KO', 'EN')
ORDER BY MSG_ID, MSG_LANG;

-- ============================================================================
-- 0010. 진입·진출 기록의 화면 일자 표시 주석 처리
-- 변경 파일:
--   src/screens/MyHome/TodayAccessRecord.tsx: 일자를 표시하는 Text만 JSX 주석 처리
--   시간·장소 표시 및 일자 데이터 처리는 유지
-- DB 변경: 없음
-- DB 실행: 이 작업에서는 실행하지 않음
-- ============================================================================

-- ============================================================================
-- 0011. 사원정보의 OT_TOT_TIME_DISP_YN으로 시간외 누적 표시 여부 제어
-- 변경 파일:
--   src/screens/Overtime/OVT010101.tsx: 별도 설정 API 조회를 제거하고
--     empInfo.OT_TOT_TIME_DISP_YN이 Y일 때 LayoutOfStats 표시
--   src/screens/Overtime/OVT010201.tsx: 같은 설정으로 주·월 누적 표시 여부 제어
--   src/screens/Overtime/OVT010202.tsx: 같은 설정으로 주·월 누적 표시 여부 제어
--   src/screens/Overtime/OVT010301.tsx: 같은 설정으로 주·월 누적 표시 여부 제어
--   src/screens/Overtime/Action.tsx: 사용하지 않는 getOtTotTimeDispYn 함수·내보내기 제거
-- 기존 getEmpInfoM 응답을 setEmpInfo(result)로 저장하는 흐름을 사용합니다.
-- 설정이 N이거나 누락된 경우 숨기며, 누적 시간 조회·계산·상신 로직은 유지합니다.
-- DB 변경: 없음 (서버 응답에 OT_TOT_TIME_DISP_YN 필드가 포함되는 전제)
-- DB 실행: 이 작업에서는 실행하지 않음
-- ============================================================================

-- ============================================================================
-- 0012. 원복된 OVT010201의 주·월 누적 표시 조건 재적용
-- 변경 파일:
--   src/screens/Overtime/OVT010201.tsx: empInfo.OT_TOT_TIME_DISP_YN이 Y일 때만
--     주·월 누적 영역 표시, N·누락 시 숨김
-- DB 변경: 없음
-- DB 실행: 이 작업에서는 실행하지 않음
-- ============================================================================

-- ============================================================================
-- 0013. 시간외 상세에서 상신자와 다른 로그인 사원에게 주·월 누적 표시
-- 변경 파일:
--   src/screens/Overtime/OVT010301.tsx: 상신자·로그인 사원 ID가 모두 존재하고
--     서로 다르면 결재선 포함 여부 및 OT_TOT_TIME_DISP_YN과 관계없이 주·월 누적 표시
--     같은 사원이거나 ID가 누락되면 기존 OT_TOT_TIME_DISP_YN 설정 적용
--     기존 결재 버튼 조건 및 누적 시간 계산·상신 로직 유지
--   scripts/approval-actions.test.cjs: 실제 화면 렌더링으로 상신자·다른 사원·
--     참조자·결재선 및 ID 누락·표시 설정별 누적 표시 여부 검증, 기존 버튼 검증 유지
-- DB 변경: 없음
-- DB 실행: 이 작업에서는 실행하지 않음
-- ============================================================================

-- ============================================================================
-- 0028. 원복 시 변경 내역 정리 규칙 변경
-- 변경 파일:
--   AGENTS.md: 변경 원복 시 해당 내역과 관련 SQL을 삭제하고 별도 원복 기록은 남기지 않도록 변경
--     부분 원복은 해당 내용만 정리, 관련 없는 이력과 기존 번호는 유지
--   i18n/db-changes.sql: 현재 적용된 변경 중심으로 관리하는 규칙 반영
-- DB 변경: 없음
-- DB 실행: 이 작업에서는 실행하지 않음
-- ============================================================================
