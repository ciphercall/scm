import { useEffect, useState } from 'react';
import UpdateModal from '../../ui/UpdateModal';
import Textinput from '../../ui/Textinput';
import Textarea from '@/components/ui/Textarea';
import { DistrictPicker, ScmSearchableSelect } from '@/components/scm';
import { toast } from 'react-toastify';
import ZoneService from '@/services/ZoneService';
import EmployeeService from '@/services/EmployeeService';

function mapEmployeeOptions(list) {
  return (list || [])
    .map((emp) => {
      const employeeId = emp?.employeeId ?? emp?.id ?? emp?.value;
      const label =
        emp?.employeeName
        || emp?.label
        || emp?.name
        || [emp?.first_name, emp?.last_name].filter(Boolean).join(' ').trim()
        || (employeeId != null ? `Employee #${employeeId}` : '');
      if (employeeId == null || !label) {
        return null;
      }
      return {
        value: String(employeeId),
        label: String(label),
      };
    })
    .filter(Boolean);
}

const UpdateZoneModal = ({ details, onSuccess, onOpen }) => {
  const [open, setOpen] = useState(false);
  const [selectedDistricts, setSelectedDistricts] = useState([]);
  const [employeeOptions, setEmployeeOptions] = useState([]);
  const [selectedEmployee, setSelectedEmployee] = useState(null);

  const [zoneName, setZoneName] = useState('');
  const [zonalInCharge, setZonalInCharge] = useState('');
  const [note, setNote] = useState('');

  const [loading, setLoading] = useState(false);
  const [valMsgs, setValMsgs] = useState({});

  useEffect(() => {
    if (details) {
      setZoneName(details.zoneName || '');
      setZonalInCharge(details.zonalInCharge || '');
      setNote(details.note || '');
    }
  }, [details]);

  async function onConfirm() {
    setLoading(true);
    try {
      setValMsgs({});

      if (!selectedDistricts?.length) {
        throw new Error('Please select at least one district!');
      }

      const payload = new FormData();
      payload.append('_method', 'PATCH');
      payload.append('zoneName', zoneName);

      selectedDistricts.forEach((dis) => {
        payload.append('districtIds[]', dis?.value);
      });

      payload.append('zonalInCharge', zonalInCharge || '');
      payload.append('note', note);

      const svc = new ZoneService();
      await svc.update(details?.id, payload);

      setOpen(false);
      const msg = 'Zone updated successfully';
      await onSuccess();
      toast.success(msg);
    } catch (err) {
      console.log(err);
      setValMsgs(err?.response?.data?.errors);
      toast.error(err?.message || 'Something went wrong!');
    }
    setLoading(false);
  }

  async function getSupplements() {
    try {
      const empData = await new EmployeeService().getEmpList();
      setEmployeeOptions(mapEmployeeOptions(empData));
    } catch (err) {
      console.log(err);
      setEmployeeOptions([]);
    }
  }

  function popSelectedDistricts(data) {
    const tempDistricts = data?.districts?.map((dis) => ({
      value: dis?.id,
      label: dis?.name,
    }));

    setSelectedDistricts(tempDistricts || []);
  }

  useEffect(() => {
    if (open) {
      onOpen();
      getSupplements();
    }
  }, [open]);

  useEffect(() => {
    popSelectedDistricts(details);
  }, [details]);

  useEffect(() => {
    if (!zonalInCharge) {
      setSelectedEmployee(null);
      return;
    }
    const match = employeeOptions.find(
      (opt) =>
        opt.label === zonalInCharge
        || opt.label.toLowerCase() === String(zonalInCharge).toLowerCase(),
    );
    setSelectedEmployee(match || { value: zonalInCharge, label: zonalInCharge });
  }, [zonalInCharge, employeeOptions]);

  return (
    <UpdateModal
      className='max-w-xl'
      open={open}
      setOpen={setOpen}
      onConfirm={onConfirm}
      loading={loading}
      title='Update Zone'
      label='Update'
    >
      <form className='text-base text-slate-600 dark:text-slate-300'>
        <Textinput
          label='Zone'
          placeholder='Enter Zone Name'
          type='text'
          value={zoneName}
          onChange={(e) => setZoneName(e.target.value)}
          required
        />
        <div className='my-2'>
          <label className='form-label'>Districts</label>
          <DistrictPicker
            isMulti
            value={selectedDistricts}
            onChange={setSelectedDistricts}
            placeholder='Select one or more districts...'
          />
          {valMsgs?.districtIds ? (
            <span className='text-danger-500 text-sm'>
              {Array.isArray(valMsgs.districtIds)
                ? valMsgs.districtIds[0]
                : String(valMsgs.districtIds)}
            </span>
          ) : null}
        </div>
        <div className='my-2'>
          <label className='form-label'>Zonal InCharge</label>
          <ScmSearchableSelect
            options={employeeOptions}
            value={selectedEmployee}
            onChange={(nextValue) => {
              if (!nextValue) {
                setSelectedEmployee(null);
                setZonalInCharge('');
                return;
              }
              const opt = employeeOptions.find(
                (o) => String(o.value) === String(nextValue),
              );
              setSelectedEmployee(opt || null);
              setZonalInCharge(opt?.label || '');
            }}
            placeholder='Select employee...'
            isClearable
          />
        </div>
        <Textarea
          label='Note'
          placeholder='Note Details here'
          type='text'
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </form>
    </UpdateModal>
  );
};

export default UpdateZoneModal;
