import { Fetch, Util } from '@/src/lib';

const getSessionEmpInfo = async () => {
  const result = await Fetch.request('POR040113SVC', 'getSessionEmpInfo', {
    body: JSON.stringify({}),
  });
  if (result.TYPE === -1) {
    Util.toastMsg(result.MSG, 'error');
  }
  return result.POR040113F0;
};

const get2 = async (body: object) => {
  const result = await Fetch.request('PORM010116SVC', 'get2', {
    body: JSON.stringify({
      PORM010116G2: body,
    }),
  });
  if (result.TYPE === -1) {
    Util.toastMsg(result.MSG, 'error');
  }
  return result.PORM010116F2;
};

const getTBase = async (body: object) => {
  const result = await Fetch.request('PORM010116SVC', 'getTBase', {
    body: JSON.stringify({
      PORM010116G2: body,
    }),
  });
  if (result.TYPE === -1) {
    Util.toastMsg(result.MSG, 'error');
  }
  return result.PORM010116TF0301;
};

const getTBody = async (body: object) => {
  const result = await Fetch.request('PORM010116SVC', 'getTBody', {
    body: JSON.stringify({
      PORM010116G2: body,
    }),
  });
  if (result.TYPE === -1) {
    Util.toastMsg(result.MSG, 'error');
  }
  return result.PORM010116TG0310;
};

const getTBankAcct = async (body: object) => {
  const result = await Fetch.request('POR040113SVC', 'getTBankAcct', {
    body: JSON.stringify({
      POR040113G2: body,
    }),
  });
  if (result.TYPE === -1) {
    Util.toastMsg(result.MSG, 'error');
  }
  return result.POR040113TG0316;
};

const getTAsset = async (body: object) => {
  const result = await Fetch.request('POR040113SVC', 'getTAsset', {
    body: JSON.stringify({
      POR040113G2: body,
    }),
  });
  if (result.TYPE === -1) {
    Util.toastMsg(result.MSG, 'error');
  }
  return result.POR040113TG0315;
};

const getTAppoint = async (body: object) => {
  const result = await Fetch.request('POR040113SVC', 'getTAppoint', {
    body: JSON.stringify({
      POR040113G2: body,
    }),
  });
  if (result.TYPE === -1) {
    Util.toastMsg(result.MSG, 'error');
  }
  return result.POR040113TG0317;
};

const getTFamily = async (body: object) => {
  const result = await Fetch.request('PORM010116SVC', 'getTFamily', {
    body: JSON.stringify({
      PORM010116G2: body,
    }),
  });
  if (result.TYPE === -1) {
    Util.toastMsg(result.MSG, 'error');
  }
  return result.PORM010116TG0302;
};

const getTCareer = async (body: object) => {
  const result = await Fetch.request('POR040113SVC', 'getTCareer', {
    body: JSON.stringify({
      POR040113G2: body,
    }),
  });
  if (result.TYPE === -1) {
    Util.toastMsg(result.MSG, 'error');
  }
  return result.POR040113TG0303;
};

const getTSchool = async (body: object) => {
  const result = await Fetch.request('POR040113SVC', 'getTSchool', {
    body: JSON.stringify({
      POR040113G2: body,
    }),
  });
  if (result.TYPE === -1) {
    Util.toastMsg(result.MSG, 'error');
  }
  return result.POR040113TG0304;
};

const getTAward = async (body: object) => {
  const result = await Fetch.request('POR040113SVC', 'getTAward', {
    body: JSON.stringify({
      POR040113G2: body,
    }),
  });
  if (result.TYPE === -1) {
    Util.toastMsg(result.MSG, 'error');
  }
  return result.POR040113TG0305;
};

const getTLicence = async (body: object) => {
  const result = await Fetch.request('POR040113SVC', 'getTLicence', {
    body: JSON.stringify({
      POR040113G2: body,
    }),
  });
  if (result.TYPE === -1) {
    Util.toastMsg(result.MSG, 'error');
  }
  return result.POR040113TG0307;
};

const getTLanguage = async (body: object) => {
  const result = await Fetch.request('POR040113SVC', 'getTLanguage', {
    body: JSON.stringify({
      POR040113G2: body,
    }),
  });
  if (result.TYPE === -1) {
    Util.toastMsg(result.MSG, 'error');
  }
  return result.POR040113TG0308;
};

const getTEvaluation_Overseas = async (body: object) => {
  const result = await Fetch.request(
    'PORM010116SVC',
    'getTEvaluation_Overseas',
    {
      body: JSON.stringify({
        PORM010116G2: body,
      }),
    },
  );
  if (result.TYPE === -1) {
    Util.toastMsg(result.MSG, 'error');
  }
  return result.PORM010116TG0314;
};

const save = async (body: object) => {
  const result = await Fetch.request('POR040113SVC', 'save', {
    body: JSON.stringify(body),
  });
  if (result.TYPE === -1) {
    Util.toastMsg(result.MSG, 'error');
  }
  return result;
};

export {
  get2,
  getSessionEmpInfo,
  getTAppoint,
  getTAsset,
  getTAward,
  getTBankAcct,
  getTBase,
  getTBody,
  getTCareer,
  getTEvaluation_Overseas,
  getTFamily,
  getTLanguage,
  getTLicence,
  getTSchool,
  save,
};
