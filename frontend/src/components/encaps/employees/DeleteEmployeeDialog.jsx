import { useState } from 'react';
import DeleteDialog from '../../ui/DeleteDialog';
import EmployeeService from '@/services/EmployeeService';

const DeleteEmployeeDialog = ({ name, id, onSuccess }) => {
  const [open, setOpen] = useState(false);

  async function onConfirm() {
    try {
      const svc = new EmployeeService();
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
      message={'Are you sure you want to delete this Employee?'}
    ></DeleteDialog>
  );
};

export default DeleteEmployeeDialog;
