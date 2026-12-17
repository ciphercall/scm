// General imports
import React, { useState, useMemo, useEffect } from 'react';
import Card from '@/components/ui/Card';
import Icon from '@/components/ui/Icon';
import Tooltip from '@/components/ui/Tooltip';
import Modal from '@/components/ui/Modal';
import Select from '@/components/ui/Select';
import Textarea from '@/components/ui/Textarea';
import Textinput from '@/components/ui/Textinput';
import Fileinput from '@/components/ui/Fileinput';
import Button from '@/components/ui/Button';
import Loading from '@/components/Loading';
import Alert from '@/components/ui/Alert';
import Checkbox from '@/components/ui/Checkbox';
import { toast } from 'react-toastify';
import EffectModal from '@/components/ui/EffectModal';
import dayjs from 'dayjs';
import Select2 from 'react-select';
import UpdateModal from '../../ui/UpdateModal';

// New data table
import DataTable from 'react-data-table-component';

import { useSelector } from 'react-redux';
// For custom dark theme
import initTheme from '@/components/ui/data-table-component/CustomTheme';
//  for CSV
import ExportCSV from '@/components/ui/data-table-component/ExportCSV';
// for custom styles
import customStyles from '@/components/ui/data-table-component/CustomStyles';

// Services
import EmployeeService from '@/services/EmployeeService';
import EmpSalesGroupService from '@/services/EmpSalesGroupService';
import { getErrorMessage } from "@/lib/errorEnvelope";

const UpdateSalesGroupModal = ({ details, onSuccess, onOpen }) => {
  const [open, setOpen] = useState(false);
  const [salesGroups, setSalesGroups] = useState([]);

  // Supplementary form states
  const [leaders, setLeaders] = useState([]);
  const [leader, setLeader] = useState(null);
  const [supervisors, setSupervisors] = useState([]);
  const [supervisor, setSupervisor] = useState(null);

  // Form state
  const [groupName, setGroupName] = useState('');
  const [groupLocation, setGroupLocation] = useState('');
  const [groupLeader, setGroupLeader] = useState('');
  const [groupSup, setGroupSup] = useState('');
  const [note, setNote] = useState('');
  const [status, setStatus] = useState('');

  useEffect(() => {
    if (details) {
      setGroupName(details.groupName || '');
      setGroupLocation(details.groupLocation || '');
      setLeader(
        leaders.find((lead) => lead.value === details.groupLeader) || null
      );
      setSupervisor(
        supervisors.find((sup) => sup.value === details.groupSup) || null
      );
      setNote(details.note || '');
      setStatus(details.status || '');
    }
  }, [details, leaders, supervisors]);

  // UX state
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [valMsgs, setValMsgs] = useState({});
  const [supLoading, setSupLoading] = useState(false);

  async function onConfirm() {
    setLoading(true);
    try {
      setSuccess('');
      setError('');

      const payload = new FormData();
      payload.append('_method', 'PATCH');
      payload.append('groupName', groupName);
      payload.append('groupLocation', groupLocation);
      payload.append('groupLeader', leader?.value);
      payload.append('groupSup', supervisor?.value);
      payload.append('note', note);
      payload.append('status', status);

      const svc = new EmpSalesGroupService();
      const data = await svc.update(details?.id, payload);

      setOpen(false);
      const msg = 'SalesGroup updated successfully';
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
      const leadData = await new EmployeeService().getSalesEmpList();
      const supData = await new EmployeeService().getSalesEmpList();

      const leads = leadData?.map((lead) => ({
        label: `${lead?.employeeName}`,
        value: lead?.employeeId,
      }));

      const sups = supData?.map((sup) => ({
        label: `${sup?.employeeName}`,
        value: sup?.employeeId,
      }));

      setLeaders(leads);
      setSupervisors(sups);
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
      title='Update Sales Group'
      label='Update'
    >
      <form className='text-base text-slate-600 dark:text-slate-300'>
        <div className='grid grid-cols-1 sm:grid-cols-2 gap-4'>
          <Textinput
            label='Group Name'
            placeholder='Enter Group Name'
            type='text'
            value={groupName}
            onChange={(e) => setGroupName(e.target.value)}
            required
          />
          <Textinput
            label='Group Location'
            placeholder='Enter Group Location'
            type='text'
            value={groupLocation}
            onChange={(e) => setGroupLocation(e.target.value)}
            required
          />
          <div className=''>
            <label className='form-label'>Group Leader</label>
            <Select2
              className='react-select'
              classNamePrefix='select'
              placeholder='Leader'
              options={leaders}
              value={leader}
              onChange={(selected) => {
                setLeader(selected);
                setGroupLeader(selected?.value);
              }}
              isDisabled={supLoading}
              required
            />
          </div>
          <div className=''>
            <label className='form-label'>Group Supervisor</label>
            <Select2
              className='react-select'
              classNamePrefix='select'
              placeholder='Supervisor'
              options={supervisors}
              value={supervisor}
              onChange={(selected) => {
                setSupervisor(selected);
                setGroupSup(selected?.value);
              }}
              isDisabled={supLoading}
              required
            />
          </div>

          <Textarea
            label='Note'
            placeholder='Note here'
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
      </form>
    </UpdateModal>
  );
};

export default UpdateSalesGroupModal;
