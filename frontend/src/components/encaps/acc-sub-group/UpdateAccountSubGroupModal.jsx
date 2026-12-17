import { useEffect, useState } from 'react';
import UpdateModal from '../../ui/UpdateModal';
import Textinput from '../../ui/Textinput';
import Fileinput from '../../ui/Fileinput';
import Checkbox from '@/components/ui/Checkbox';
import Select from '@/components/ui/Select';
// Alerts
import Alert from '../../ui/Alert';
import { toast } from 'react-toastify';
import Textarea from '@/components/ui/Textarea';
import AccountGroupService from '@/services/AccountGroupService';
import AccountSubGroupService from '@/services/AccountSubGroupService';
import { getErrorMessage } from "@/lib/errorEnvelope";

const UpdateAccountSubGroupModal = ({ details, onSuccess, onOpen }) => {
  const [open, setOpen] = useState(false);

  // Supplementary form states
  const [agroups, setAccountGroups] = useState([]);

  // Form state
  const [name, setName] = useState('');
  const [groupId, setGroupId] = useState('');
  const [description, setDescription] = useState('');

  useEffect(() => {
    if (details) {
      setName(details.name || '');
      setGroupId(details.accountGroup?.id || '');
      setDescription(details.description || '');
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
      payload.append('groupId', groupId);
      payload.append('description', description);

      const svc = new AccountSubGroupService();
      const data = await svc.update(details?.id, payload);

      setOpen(false);
      const msg = 'Account SubGroup updated successfully';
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

  // Helper data
  async function getSupplements() {
    try {
      const groupData = await new AccountGroupService().getAll();

      const grus = groupData?.map((agr) => ({
        label: agr?.name,
        value: agr?.id,
      }));

      setAccountGroups(grus);
    } catch (err) {
      console.log(err);
    }
  }

  useEffect(() => {
    if (open) {
      onOpen();
      getSupplements();
    }
  }, [open]);

  return (
    <UpdateModal
      className='max-w-xl'
      open={open}
      setOpen={setOpen}
      onConfirm={onConfirm}
      loading={loading}
      title='Update AccountSubGroup'
      label='Update'
    >
      <form className='text-base text-slate-600 dark:text-slate-300'>
        <Textinput
          label='SubGroup Name'
          placeholder='Enter SubGroup Name here'
          type='text'
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />
        <Select
          label='Group'
          placeholder='Select group'
          options={agroups}
          value={groupId}
          onChange={(e) => setGroupId(e.target.value)}
          required
        />
        <Textarea
          label='Description'
          placeholder='Description Details here'
          type='text'
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </form>
    </UpdateModal>
  );
};

export default UpdateAccountSubGroupModal;
