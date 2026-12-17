import { useState } from 'react';
import CompanyService from '@/services/CompanyService';
import DeleteDialog from '@/components/ui/DeleteDialog';

const DeleteCompanyDialog = ({ name, id, onSuccess }) => {
  const [open, setOpen] = useState(false);

  async function onConfirm() {
    try {
      const svc = new CompanyService();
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
      labelClass='btn-danger'
      onConfirm={onConfirm}
      message={'Are you sure you want to delete this Company?'}
    ></DeleteDialog>
  );
};

export default DeleteCompanyDialog;
