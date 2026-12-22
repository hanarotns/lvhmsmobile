import { trMsg } from '@/src/i18n';
import { Fetch, Util } from '@/src/lib';
import { Alert } from 'react-native';

// 보상 웹 소스에서 getListM/getInfoM/getDetailM/getOtTotTimeDispYn 호출은 미확인.
// 아래에는 확인된 웹 API 호출만 정의한다.

const getList = async (type: string, body: object) => {
  const serviceName = type === 'planned' ? 'PORU010336' : 'PORU010337';
  const result = await Fetch.request(`${serviceName}SVC`, 'get', {
    body: JSON.stringify({
      [`${serviceName}F1`]: body,
    }),
  });
  if (result.TYPE === -1) {
    Util.toastMsg(result.MSG, 'error');
  }
  return result[`${serviceName}G1`] ?? [];
};

const getUserWSEInfo = async (body: object) => {
  const result = await Fetch.request('PORU010336SVC', 'getUserWSEInfo', {
    body: JSON.stringify({
      PORU010336F1: body,
    }),
  });
  if (result.TYPE === -1) {
    Util.toastMsg(result.MSG, 'error');
  }
  return result.PORU010336F1 ?? {};
};

const getOnTime = async (body: object) => {
  const result = await Fetch.request('PORU010337SVC', 'getOnTime', {
    body: JSON.stringify({
      PORU010337F1: body,
    }),
  });
  if (result.TYPE === -1) {
    Util.toastMsg(result.MSG, 'error');
  }
  return (Array.isArray(result.PORU010337F1) ? result.PORU010337F1[0] : result.PORU010337F1) ?? {};
};

const accrueTime = async (body: object) => {
  const result = await Fetch.request('PORU010336SVC', 'accrueTime', {
    body: JSON.stringify({
      PORU010336F1: body,
    }),
  });
  if (result.TYPE === -1) {
    Util.toastMsg(result.MSG, 'error');
  }
  return (Array.isArray(result.PORU010336F1) ? result.PORU010336F1[0] : result.PORU010336F1) ?? {};
};

const weekTime = async (body: object) => {
  const result = await Fetch.request('PORU010337SVC', 'weekTime', {
    body: JSON.stringify({
      PORU010337F1: body,
    }),
  });
  if (result.TYPE === -1) {
    Util.toastMsg(result.MSG, 'error');
  }
  return (Array.isArray(result.PORU010337F1) ? result.PORU010337F1[0] : result.PORU010337F1) ?? {};
};

const calTime = async (type: string, body: object) => {
  const serviceName = type === 'planned' ? 'PORU010336' : 'PORU010337';
  const result = await Fetch.request(`${serviceName}SVC`, 'calTime', {
    body: JSON.stringify({
      [`${serviceName}F1`]: body,
    }),
  });
  if (result.TYPE === -1) {
    Util.toastMsg(result.MSG, 'error');
  }
  return (Array.isArray(result[`${serviceName}F1`]) ? result[`${serviceName}F1`][0] : result[`${serviceName}F1`]) ?? {};
};

const getApproval33 = async (type: string, body: object) => {
  const serviceName = type === 'planned' ? 'PORU010336' : 'PORU010337';
  const result = await Fetch.request(`${serviceName}SVC`, 'getApproval33', {
    body: JSON.stringify({
      [`${serviceName}G33`]: body,
    }),
  });
  if (result.TYPE === -1) {
    Util.toastMsg(result.MSG, 'error');
  }
  return result[`${serviceName}G33`] ?? [];
};

const getClearInfo = async (body: object) => {
  const result = await Fetch.request('PORU010336SVC', 'getClearInfo', {
    body: JSON.stringify({
      PORU010336F1: body,
    }),
  });
  if (result.TYPE === -1) {
    Util.toastMsg(result.MSG, 'error');
  }
  return (Array.isArray(result.PORU010336F23) ? result.PORU010336F23[0] : result.PORU010336F23) ?? {};
};

const saveApproval = async (type: string, body: object, approvalLine: object[]) => {
  const serviceName = type === 'planned' ? 'PORU010336' : 'PORU010337';
  const result = await Fetch.request(`${serviceName}SVC`, 'saveApproval', {
    body: JSON.stringify({
      [`${serviceName}F23`]: body,
      [`${serviceName}G33`]: { data: approvalLine },
    }),
  });
  if (result.TYPE === -1) {
    Alert.alert(trMsg('MOBILE_000547', '알림'), result.MSG, [
      { text: trMsg('MOBILE_000549', '확인') },
    ]);
  }
  return result;
};

const recall = async (type: string, body: object) => {
  const serviceName = type === 'planned' ? 'PORU010336' : 'PORU010337';
  const result = await Fetch.request(`${serviceName}SVC`, 'Collect', {
    body: JSON.stringify({
      [`${serviceName}F23`]: body,
    }),
  });
  if (result.TYPE === -1) {
    Util.toastMsg(result.MSG, 'error');
  }
  return result;
};

const cancelSchedule = async (body: object) => {
  const result = await Fetch.request('PORU010336SVC', 'cancel', {
    body: JSON.stringify({
      PORU010336F23: body,
    }),
  });
  if (result.TYPE === -1) {
    Util.toastMsg(result.MSG, 'error');
  }
  return result;
};

const deleteMobile = async (type: string, body: object) => {
  const serviceName = type === 'planned' ? 'PORU010336' : 'PORU010337';
  const result = await Fetch.request(`${serviceName}SVC`, 'delete', {
    body: JSON.stringify({
      [`${serviceName}F312`]: body,
    }),
  });
  if (result.TYPE === -1) {
    Util.toastMsg(result.MSG, 'error');
  }
  return result;
};

const recallForApprover = async (type: string, body: object[]) => {
  const serviceName = type === 'planned' ? 'PORU010336' : 'PORU010337';
  const result = await Fetch.request(`${serviceName}SVC`, 'GCollect', {
    body: JSON.stringify({
      [`${serviceName}G1`]: { data: body },
    }),
  });
  if (result.TYPE === -1) {
    Util.toastMsg(result.MSG, 'error');
  }
  return result;
};

const refusalForApprover = async (type: string, body: object[]) => {
  const serviceName = type === 'planned' ? 'PORU010336' : 'PORU010337';
  const result = await Fetch.request(`${serviceName}SVC`, 'GApprovalCancel', {
    body: JSON.stringify({
      [`${serviceName}G1`]: { data: body },
    }),
  });
  if (result.TYPE === -1) {
    Util.toastMsg(result.MSG, 'error');
  }
  return result;
};

const approveForApprover = async (type: string, body: object[]) => {
  const serviceName = type === 'planned' ? 'PORU010336' : 'PORU010337';
  const result = await Fetch.request(`${serviceName}SVC`, 'GApproval', {
    body: JSON.stringify({
      [`${serviceName}G1`]: { data: body },
    }),
  });
  if (result.TYPE === -1) {
    Util.toastMsg(result.MSG, 'error');
  }
  return result;
};

export {
  accrueTime,
  approveForApprover,
  calTime,
  cancelSchedule,
  deleteMobile,
  getApproval33,
  getClearInfo,
  getList,
  getOnTime,
  getUserWSEInfo,
  recall,
  recallForApprover,
  refusalForApprover,
  saveApproval,
  weekTime,
};
