import { useState } from 'react';
import DeleteDialog from '@/components/ui/DeleteDialog';
import SectorService, { sectorLabel } from '@/services/SectorService';

/**
 * Delete confirmation for a sector.
 * `name` / `code` are shown as `Name (code)` so the operator can tell two
 * similarly named sales points apart. `sectorCode` is read-only metadata.
 */
const DeleteSectorDialog = ({ name = '', code = '', id, onSuccess }) => {
  const [open, setOpen] = useState(false);

  async function onConfirm() {
    try {
      const svc = new SectorService();
      const data = await svc.delete(id);

      await onSuccess();
    } catch (err) {
      console.log(err);
      throw err;
    }
  }

  const displayName = sectorLabel({ name, sectorCode: code }, '');

  return (
    <DeleteDialog
      open={open}
      setOpen={setOpen}
      title='Delete'
      label='Delete'
      labelClass='btn-danger'
      onConfirm={onConfirm}
      message={
        displayName
          ? `Are you sure you want to delete "${displayName}"?`
          : 'Are you sure you want to delete this Sales Point?'
      }
    ></DeleteDialog>
  );
};

export default DeleteSectorDialog;
