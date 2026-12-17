import { useState } from 'react';
import DeleteDialog from '../../ui/DeleteDialog';
import DealerService from '@/services/DealerService';

const DeleteDealerDialog = ({ name, id, onSuccess }) => {
  const [open, setOpen] = useState(false);

  async function onConfirm() {
    try {
      const svc = new DealerService();
      const data = await svc.delete(id);

      await onSuccess();
    } catch (err) {
      console.log(err);
      throw err;
    }
  }

  return (
    <DeleteDialog
      open={open}
      setOpen={setOpen}
      title='Delete'
      label='Delete'
      onConfirm={onConfirm}
      message={'Are you sure you want to delete this Dealer?'}
    ></DeleteDialog>
  );
};

export default DeleteDealerDialog;
