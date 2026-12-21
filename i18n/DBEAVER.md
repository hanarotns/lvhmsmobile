# DBeaver에서 다국어 메시지 등록

이미 등록된 문구의 UPDATE문과 관련 파일 변경 내역은 [db-changes.sql](db-changes.sql) 한 파일에서 관리합니다. 적용할 변경 구간만 선택하여 실행합니다.

`VARCHAR2(200 BYTE)`, `AL32UTF8` 기준으로 모든 등록 문구가 200바이트 이하인지 확인했습니다. 모바일 원문 659개 중 9개를 분할했습니다. 등록 대상은 6자리 순번 기반 ID 670개와 KO/EN 총 1,340행입니다. 분할한 모든 부분을 연결하면 원문과 완전히 동일합니다. 등록 SQL은 새로 생성했으므로 기존에 열어 둔 파일은 디스크의 최신 내용으로 다시 불러옵니다.

대상은 Oracle `G1EADM.ADMSY011`입니다. 670개 모바일 ID를 KO/EN 각각 등록하므로 총 1,340행을 INSERT합니다. 영문은 검토용 초안이며 이 파일들은 실제 DB에 실행되지 않았습니다.

## 준비된 파일

- `db-registration.sql`: DBeaver용 INSERT 전체입니다. SQL*Plus SET 명령과 COMMIT은 포함하지 않습니다.
- `db-registration-check.sql`: 이번 등록 대상 ID만 확인하는 SELECT입니다. 기존에 등록된 다른 메시지의 건수는 포함하지 않습니다.
- `db-registration.json`: 제공된 16개 컬럼에 맞춘 등록 자료입니다.
- `db-column-check.sql`: 문자/바이트 길이 기준과 DB 문자셋을 조회합니다. `CHAR_USED=B`는 BYTE, `C`는 CHAR 기준입니다. [Oracle 컬럼 정보 문서](https://docs.oracle.com/en/database/oracle/oracle-database/12.2/refrn/ALL_TAB_COLUMNS.html)
- `message-length-report.json`: 원래 초과했던 16행, 분할 정의, 분할 후 초과 0행을 기록합니다.

메시지의 줄바꿈과 `&`는 Oracle의 CHR() 표현식으로 처리했습니다. INSERT 하나가 소스 파일의 한 줄이므로 파일에서 줄을 제외하거나 빈 줄을 지울 필요가 없습니다. DB에 저장되는 메시지는 원문 그대로입니다.

## 1. Oracle 연결과 파일 열기

1. DBeaver에서 등록할 Oracle DB에 접속합니다.
2. File → Open File로 `db-registration.sql`을 엽니다. UTF-8로 열고 한글이 정상인지 확인합니다. 기존에 파일을 열어 두었다면 디스크의 최신 내용을 다시 불러옵니다.
3. SQL 편집기 상단의 데이터 소스가 등록할 DB인지 확인합니다. 필요한 경우 이 파일을 해당 Oracle 연결에 연결합니다.
4. 연결 계정이 `G1EADM.ADMSY011`을 조회하고 INSERT할 수 있어야 합니다. 스키마 이름은 SQL에 명시되어 있습니다.

## 2. DBeaver 실행 설정

1. 환경설정(Preferences/Settings)을 엽니다. Windows/Linux에서는 Window → Preferences, macOS에서는 DBeaver 메뉴의 Settings/Preferences에서 찾습니다.
2. Editors → SQL Editor → SQL Processing으로 이동합니다.
3. Scripts 영역에서 Commit type을 **No commit**으로 설정합니다.
4. Error handling을 **Stop + rollback**으로 설정합니다.
5. Statements delimiter가 **;**인지 확인하고 Apply/Apply and Close를 누릅니다.
6. 실제 실행할 연결의 트랜잭션 모드를 **Manual commit**으로 설정합니다. Auto-commit 표시가 꺼져 있는지 확인합니다.

이 설정은 DBeaver 프로그램 설정이며 SQL 파일에 넣어서 적용할 수 없습니다. 다른 작업의 미확정 변경과 섞이지 않는 연결·세션에서 진행합니다.

SQL Processing 설정은 [DBeaver SQL execution 문서](https://dbeaver.com/docs/dbeaver/SQL-Execution/), 연결의 수동 커밋 설정은 [Transaction mode 문서](https://dbeaver.com/docs/dbeaver/Auto-and-Manual-Commit-Modes/)를 참고하세요.

## 3. 등록 전 확인

1. INSERT를 실행할 편집기·세션에서 `db-registration-check.sql` 내용을 선택하여 실행합니다. 확인 SQL은 조회만 합니다.
2. 처음 등록하는 경우 결과가 **0행**이어야 합니다.
3. 이미 KO/EN 건수가 조회되면 해당 ID가 일부 또는 전부 등록되어 있습니다. 전체 INSERT를 재실행하지 말고 등록 상태를 확인합니다. 현재 SQL은 중복을 건너뛰는 MERGE가 아닌 일반 INSERT입니다.

두 파일을 서로 다른 탭에서 열더라도 DBeaver 설정에 따라 세션이 다를 수 있습니다. 커밋 전 확인은 INSERT를 실행한 편집기의 같은 연결·세션에서 수행합니다. 새 SQL 편집기에 INSERT와 확인 SQL을 순서대로 복사하여 같은 탭에서 각각 실행하면 됩니다.

## 4. 전체 INSERT 실행

1. `db-registration.sql` 전체 내용을 선택합니다. macOS는 Command+A, Windows/Linux는 Ctrl+A입니다. 주석을 포함해 선택해도 됩니다.
2. SQL Editor → Execute SQL Script를 선택합니다. 또는 우클릭 → Execute → Execute SQL Script를 사용합니다.
3. 문서상 기본 단축키는 Alt+X이며, macOS나 키 설정에 따라 다를 수 있으므로 메뉴 이름을 기준으로 실행합니다.
4. 실행 완료까지 기다린 뒤 통계와 오류 로그를 확인합니다. 전체 성공 시 INSERT 1,340개, 반영 행수 1,340행이 기대값입니다.

Execute SQL Script는 선택한 SQL을 순서대로 실행합니다. 이번 파일은 하나의 트랜잭션으로 처리하도록 위의 No commit과 Manual commit을 설정하고, 확인이 끝나면 직접 커밋합니다. [DBeaver SQL execution 문서](https://dbeaver.com/docs/dbeaver/SQL-Execution/)

## 5. 등록 결과 확인

커밋하기 전에 **INSERT와 같은 세션**에서 `db-registration-check.sql`을 다시 실행합니다. 기존 INSERT 선택을 해제하고 조회 SQL만 실행하여 재등록을 피합니다.

| MSG_LANG | ROW_COUNT | MESSAGE_COUNT |
| --- | ---: | ---: |
| EN | 670 | 670 |
| KO | 670 | 670 |

ROW_COUNT는 실제 행수이고 MESSAGE_COUNT는 중복을 제외한 메시지 ID 수입니다. 두 값이 모두 맞아야 합니다.

오류가 발생했다면 커밋하지 말고 로그를 확인합니다. Stop + rollback 설정은 오류 시 현재 트랜잭션을 중단하고 되돌립니다. 수동으로 취소해야 하는 경우 같은 연결·세션에서 Rollback 버튼 또는 `ROLLBACK;`을 실행합니다.

## 6. 확정과 앱 확인

1. 실행 로그와 위 건수가 정상이라면 같은 연결·세션에서 Commit 버튼 또는 `COMMIT;`만 실행합니다. 이때 전체 INSERT를 다시 선택하지 않습니다.
2. 커밋 후에도 확인 SQL을 한 번 더 실행합니다.
3. 분할 문구를 다시 연결하는 `src/i18n/core.ts`와 `src/i18n/messageParts.ts`가 포함된 프론트 코드를 사용합니다. 앱에서 로그아웃 후 다시 로그인합니다. 서버가 새 메시지를 `getInitNewPortal`의 `data.message`에 포함해 반환해야 표시됩니다.
4. MYH010101과 WLO010101에서 로그인 언어에 맞는 문구가 표시되는지 확인합니다.
