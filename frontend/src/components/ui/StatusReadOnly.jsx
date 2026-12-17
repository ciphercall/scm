import React from 'react';

const StatusReadOnly = ({ status }) => {
  function getBtnColor(status) {
    const yellow = ['pending', 'inactive'];
    const info = ['waiting'];
    const red = ['declined', 'closed', 'canceled', 'rejected', 'terminated'];
    const success = ['active', 'approved', 'open', 'selected', 'published'];

    const isSuccess = success.includes(status?.toLowerCase());
    if (isSuccess) return 'btn-success';

    const isDanger = red.includes(status?.toLowerCase());
    if (isDanger) return 'btn-danger';

    const isWaiting = info.includes(status?.toLowerCase());
    if (isWaiting) return 'btn-info';

    const isWarning = yellow.includes(status?.toLowerCase());
    if (isWarning) return 'btn-warning';

    return 'btn-warning';
  }

  if (!status) return <></>;

  return (
    <button type='button' className={`btn btn-sm ${getBtnColor(status)}`}>
      {status}
    </button>
  );
};

export default StatusReadOnly;
