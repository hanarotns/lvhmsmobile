import { Fetch, Util } from '@/src/lib';

const getMyApprLine = async (body: object) => {
  const result = await Fetch.request('PORX010700SVC', 'getInfoM', {
    body: JSON.stringify({
      PORX010700F1: body,
    }),
  });
  if (result.TYPE === -1) {
    Util.toastMsg(result.MSG, 'error');
  }
  return result.PORX010700G1;
};

const saveMobile = async (body1: object, body2: object) => {
  const result = await Fetch.request('PORX010700SVC', 'saveMobile', {
    body: JSON.stringify({
      PORX010700F1: body1,
      PORX010700G1: { data: body2 },
    }),
  });
  if (result.TYPE === -1) {
    Util.toastMsg(result.MSG, 'error');
  }
  return result;
};

const deleteM = async (body: object) => {
  const result = await Fetch.request('PORX010700SVC', 'deleteMobile', {
    body: JSON.stringify({
      PORX010700F1: body,
    }),
  });
  if (result.TYPE === -1) {
    Util.toastMsg(result.MSG, 'error');
  }
  return result;
};

type OrganizationQuery = { BASE_MONTH: number; COMPANY_CODE: string };

type Organization = {
  ORG_CODE: string;
  ORG_NAME_LC: string;
  PARENTS_ORG_CODE: string;
  LEVEL: number;
};

type OrganizationEmployee = {
  EMP_ID: string;
  NAME_LOC: string;
  COMPANY_CODE?: string;
  DEPT_CODE: string;
  DEPT_NAME: string;
  JOB_LEVEL_NAME?: string;
  JOB_TITLE_NAME?: string;
};

const get = async (body: OrganizationQuery): Promise<Organization[]> => {
  const result = await Fetch.request('POR040105SVC', 'get', {
    body: JSON.stringify({
      POR040105F1: { ...body, INCLUDE_CHILD: 'Y' },
      pageId: 'POR040105V',
    }),
  });
  if (result?.TYPE === -1 || !Array.isArray(result?.POR040105G1)) {
    throw new Error('Could not load organization');
  }
  return result.POR040105G1;
};

const getEmpList = async (
  body: OrganizationQuery & {
    ORG_CODE: string;
    ORG_NAME: string;
    LEVEL: number;
  },
): Promise<OrganizationEmployee[]> => {
  const result = await Fetch.request('PORX010700SVC', 'getEmpList', {
    logResponse: false,
    body: JSON.stringify({
      PORX010700F1: {
        ...body,
        S_DEPT_CODE: body.ORG_CODE,
        EMP_TYPE: 'CURRENT',
        EMP_COUNT: body.ORG_NAME,
        INCLUDE_CHILD: 'Y',
        INCLUDE_LEAVE: 'N',
        INCLUDE_DISPATCH: 'N',
      },
    }),
  });
  if (result?.TYPE === -1 || !Array.isArray(result?.PORX010700G1)) {
    throw new Error('Could not load organization employees');
  }
  return result.PORX010700G1;
};

export {
  // 개인별 결재선 삭제
  deleteM,
  get,
  getEmpList,
  // (개인별 결재선 추가를 위한) 멤버 리스트 조회
  // getUserList,
  // 개인별 결재선 리스트 조회
  getMyApprLine,
  // 개인별 결재선 저장
  // save,
  // saveDetail,
  saveMobile,
};
