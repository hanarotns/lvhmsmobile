import { Fetch, Util } from '@/src/lib';

const getInfoM = async (body: object) => {
  const result = await Fetch.request('PORM020201SVC', 'getInfoM', {
    body: JSON.stringify({
      PORM020201F1: body,
    }),
  });
  if (result.TYPE === -1) {
    Util.toastMsg(result.MSG, 'error');
  }
  return result.PORM020201F1;
};

const getNearOfficeM = async (body: object) => {
  const result = await Fetch.request('PORM020201SVC', 'getMobileDistance', {
    body: JSON.stringify({
      PORM020201F1: body,
    }),
  });
  if (result.TYPE === -1) {
    Util.toastMsg(result.MSG, 'error');
  }
  return result.PORM020201F1;
};

const saveM = async (body: object) => {
  const result = await Fetch.request('PORM020201SVC', 'saveMobile2', {
    body: JSON.stringify({
      PORM020201F1: body,
    }),
  });
  if (result.TYPE === -1) {
    Util.toastMsg(result.MSG, 'error');
  }
  return result;
};

const getBeaconListM = async (body: object) => {
  const result = await Fetch.request('PORM020201SVC', 'getBeaconListM', {
    body: JSON.stringify({
      PORM020201F1: body,
    }),
  });
  if (result.TYPE === -1) {
    Util.toastMsg(result.MSG, 'error');
  }
  return result.PORM020201G1;
};

const saveBeaconM = async (body: object) => {
  const result = await Fetch.request('PORM020201SVC', 'saveBeaconM', {
    body: JSON.stringify({
      PORM020201G1: {
        data: body,
      },
    }),
  });
  if (result.TYPE === -1) {
    Util.toastMsg(result.MSG, 'error');
  }
  return result;
};

const getDailyWorkerAttendanceRecords = async (body: object) => {
  const result = await Fetch.request(
    'PORM020201SVC',
    'getDailyWorkerAttendanceRecords',
    {
      body: JSON.stringify({
        PORM020201F1: body,
      }),
    },
  );
  if (result.TYPE === -1) {
    Util.toastMsg(result.MSG, 'error');
  }
  return result.PORM020201F1;
};

export {
  // 등록된 비콘리스트 조회
  getBeaconListM,
  // 일용직 진출입 내역 조회
  getDailyWorkerAttendanceRecords,
  // 특정월의 출퇴근 관련 정보 조회
  getInfoM,
  // 가장 가까운 사무실 조회
  getNearOfficeM,
  // 비콘정보 저장
  saveBeaconM,
  // 저장(raw, 계산)
  saveM,
};
