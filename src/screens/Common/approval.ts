type ApprovalLine = {
  LINE_ID: string | number;
  AP_TYPE: string;
  LINE_STATUS: string;
  APPROVAL_EMP_ID: string;
};

export const getApproverActions = (
  approvalLines: ApprovalLine[] | undefined,
  employeeId: string | undefined,
) => {
  const approvers = (approvalLines ?? [])
    .filter((line) => line.AP_TYPE === 'AP')
    .sort((a, b) => Number(a.LINE_ID) - Number(b.LINE_ID));
  const nextApprover = approvers.find((line) => line.LINE_STATUS === 'C');
  const lastApprover = approvers
    .filter((line) => line.LINE_STATUS === 'A')
    .slice(-1)[0];
  const isNextApprover =
    !!employeeId && nextApprover?.APPROVAL_EMP_ID === employeeId;

  return {
    isNextApprover,
    canRecallForApprover:
      !isNextApprover &&
      !!employeeId &&
      lastApprover?.APPROVAL_EMP_ID === employeeId,
  };
};
