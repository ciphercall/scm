import { useEffect, useState } from 'react';
import UpdateModal from '../../ui/UpdateModal';
import Textinput from '../../ui/Textinput';
import Fileinput from '../../ui/Fileinput';
import Select from '@/components/ui/Select';
// Alerts
import Alert from '../../ui/Alert';
import { toast } from 'react-toastify';
import Textarea from '@/components/ui/Textarea';

// Services
import PermissionService from '@/services/PermissionService';
import { getErrorMessage } from "@/lib/errorEnvelope";

const UpdatePermissionModal = ({ details, onSuccess, onOpen }) => {
  const [open, setOpen] = useState(false);

  // Form state
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  useEffect(() => {
    if (details) {
      setName(details?.name);
      setDescription(details?.description);
    }
  }, [details]);

  // UX state
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [valMsgs, setValMsgs] = useState({});

  async function onConfirm() {
    setLoading(true);
    try {
      setSuccess('');
      setError('');

      const payload = new FormData();

      payload.append('name', name);
      payload.append('description', description);

      const svc = new PermissionService();
      const data = await svc.update(details?.id, payload);

      setOpen(false);
      const msg = 'Permission updated successfully';
      setSuccess(msg);
      await onSuccess();
      toast.success(msg);
    } catch (err) {
      setError(getErrorMessage(err, "Could not save your changes. Check the highlighted fields and try again."));
      console.log(err);
      setValMsgs(err?.response?.data?.errors);
    }
    setLoading(false);
  }
  useEffect(() => {
    if (open) {
      onOpen();
    }
  }, [open]);

  return (
    <UpdateModal
      open={open}
      setOpen={setOpen}
      onConfirm={onConfirm}
      loading={loading}
      title='Update Permission'
      label='Update'
    >
      <form className='text-base text-slate-600 dark:text-slate-300'>
        <Textinput
          label='Permission Name'
          placeholder='Permission Name'
          type='text'
          value={name}
          onChange={e => setName(e.target.value)}
        />

        <Textarea
          label='Description'
          placeholder='Description'
          value={description}
          onChange={e => setDescription(e.target.value)}
        />
      </form>
    </UpdateModal>
  );
};

export default UpdatePermissionModal;
