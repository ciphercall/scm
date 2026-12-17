import { useEffect, useState } from 'react';
import UpdateModal from '../../ui/UpdateModal';
import Textinput from '../../ui/Textinput';
import Fileinput from '../../ui/Fileinput';
import Select from '@/components/ui/Select';
// Alerts
import Alert from '../../ui/Alert';
import { toast } from 'react-toastify';
import Textarea from '@/components/ui/Textarea';
import AddOptionModal from '@/components/ui/AddOptionModal';
import ProductService from '@/services/ProductService';
import { getErrorMessage } from "@/lib/errorEnvelope";

const AddNewProductOption = ({ onSuccess }) => {
  const [open, setOpen] = useState(false);

  // Form state
  const [productName, setProductName] = useState('');
  const [description, setDescription] = useState('');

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
      payload.append('productName', productName);
      payload.append('description', description);

      const svc = new ProductService();
      await svc.create(payload);

      // Reset states
      setProductName('');
      setDescription('');

      setOpen(false);
      const msg = 'New product added successfully';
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

  return (
    <AddOptionModal
      className='max-w-xl'
      open={open}
      setOpen={setOpen}
      onConfirm={onConfirm}
      loading={loading}
      title='Add New Product'
      label='Add New Product'
    >
      <form className='text-base text-slate-600 dark:text-slate-300'>
        <Textinput
          label='Product Name'
          placeholder='Enter Product Name'
          type='text'
          value={productName}
          onChange={(e) => setProductName(e.target.value)}
          required
        />
        <Textarea
          label='Description'
          placeholder='Description'
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </form>
    </AddOptionModal>
  );
};

export default AddNewProductOption;
