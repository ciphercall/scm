import { useEffect, useState } from 'react';
import UpdateModal from '../../ui/UpdateModal';
import Textinput from '../../ui/Textinput';
import Fileinput from '../../ui/Fileinput';
import Checkbox from '@/components/ui/Checkbox';
import Select from '@/components/ui/Select';
import QuantityTypeService from '@/services/QuantityTypeService';

// Alerts
import Alert from '../../ui/Alert';
import { toast } from 'react-toastify';
import Textarea from '@/components/ui/Textarea';
import { getErrorMessage } from "@/lib/errorEnvelope";

const UpdateQuantityTypeModal = ({ details, onSuccess, onOpen }) => {
  const [open, setOpen] = useState(false);

  // Form state
  const [name, setName] = useState('');
  const [codeName, setCodeName] = useState('');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (details) {
      setName(details.name || '');
      setCodeName(details.codeName || '');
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
      payload.append('codeName', codeName);
      payload.append('note', note);

      const svc = new QuantityTypeService();
      const data = await svc.update(details?.id, payload);

      setOpen(false);
      const msg = 'Quantity Type updated successfully';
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
      title='Update Quantity Type'
      label='Update'
    >
      <form className='text-base text-slate-600 dark:text-slate-300'>
        <Textinput
          label='Quantity Name'
          placeholder='Enter Quantity Name'
          type='text'
          value={name}
          onChange={e => setName(e.target.value)}
          required
        />
        <Textinput
          label='Code Name'
          placeholder='Code Name here'
          type='text'
          value={codeName}
          onChange={e => setCodeName(e.target.value)}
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

export default UpdateQuantityTypeModal;
