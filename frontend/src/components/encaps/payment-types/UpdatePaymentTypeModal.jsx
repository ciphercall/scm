import { useEffect, useState } from 'react';
import UpdateModal from '../../ui/UpdateModal';
import Textinput from '../../ui/Textinput';
import Fileinput from '../../ui/Fileinput';
import Checkbox from '@/components/ui/Checkbox';
import Select from '@/components/ui/Select';
import PaymentTypeService from '@/services/PaymentTypeService';

// Alerts
import Alert from '../../ui/Alert';
import { toast } from 'react-toastify';
import Textarea from '@/components/ui/Textarea';
import { getErrorMessage } from "@/lib/errorEnvelope";

const UpdatePaymentTypeModal = ({ details, onSuccess, onOpen }) => {
  const [open, setOpen] = useState(false);

  // Form state
  const [name, setName] = useState('');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (details) {
      setName(details.name || '');
      setNote(details.note || '');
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
      payload.append('_method', 'PATCH');
      payload.append('name', name);
      payload.append('note', note);

      const svc = new PaymentTypeService();
      const data = await svc.update(details?.id, payload);

      setOpen(false);
      const msg = 'Payment Type updated successfully';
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
      className='max-w-xl'
      open={open}
      setOpen={setOpen}
      onConfirm={onConfirm}
      loading={loading}
      title='Update Payment Type'
      label='Update'
    >
      <form className='text-base text-slate-600 dark:text-slate-300'>
        <Textinput
          label='Payment Name'
          placeholder='Enter Payment Name'
          type='text'
          value={name}
          onChange={e => setName(e.target.value)}
          required
        />
        <Textarea
          label='Note'
          placeholder='Note Details here'
          type='text'
          value={note}
          onChange={e => setNote(e.target.value)}
        />
      </form>
    </UpdateModal>
  );
};

export default UpdatePaymentTypeModal;
