import { useEffect, useState } from 'react';
import UpdateModal from '../../ui/UpdateModal';
import Textinput from '../../ui/Textinput';
import Fileinput from '../../ui/Fileinput';
import Select from '@/components/ui/Select';
import PermissionHeaderCheckbox from './PermissionHeaderCheckbox';
import Checkbox from '@/components/ui/Checkbox';
import Textarea from '@/components/ui/Textarea';
// Alerts
import Alert from '../../ui/Alert';
import { toast } from 'react-toastify';

// Services
import PermissionService from '@/services/PermissionService';
import RoleService from '@/services/RoleService';
import { getErrorMessage } from "@/lib/errorEnvelope";

const UpdateRole = ({ details, onSuccess, onOpen }) => {
  const [open, setOpen] = useState(false);

  // Form state
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  // Permissions
  const [permissions, setPermissions] = useState([]);
  const [permissionMap, setPermissionMap] = useState(null);

  function init(details) {
    if (details) {
      setName(details.roleName);
      const tempPerms = details?.permissions?.map(perm =>
        Number(perm?.permissionId)
      );
      setPermissions(tempPerms);
    }
  }

  async function getSupplements() {
    try {
      const svc = new PermissionService();
      const list = await svc.getAll();
      const map = svc.groupByKey(list);

      setPermissionMap(map);
    } catch (err) {
      console.log(err);
    }
  }

  useEffect(() => {
    init(details);
    getSupplements();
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

      const payload = {
        roleName: name,
        permission: [...permissions]
      };

      const svc = new RoleService();
      const data = await svc.update(details?.roleId, payload);

      setOpen(false);
      const msg = 'Role updated successfully';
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

  // Form input handlers
  function isHeaderChecked(e, actions = []) {
    if (actions.length === 0) return false;

    let isChecked = true;

    actions.forEach(action => {
      const isActionChecked = permissions.some(
        item => item === parseInt(action?.value)
      );
      if (!isActionChecked) {
        isChecked = false;
      }
    });

    return isChecked;
  }

  function toggleHeaderSelect(e, actions = []) {
    const isChecked = isHeaderChecked(null, actions);

    const actionNums = actions?.map(action => parseInt(action?.value));

    if (!isChecked) {
      setPermissions([...permissions, ...actionNums]);
    } else {
      let tempPermissions = [...permissions];
      actionNums.forEach(
        num =>
          (tempPermissions = tempPermissions.filter(permId => num !== permId))
      );

      setPermissions(tempPermissions);
    }
  }

  function selectActionToggle(e, action) {
    const isChecked = permissions.some(
      permId => permId === parseInt(action?.value)
    );

    if (!isChecked) {
      setPermissions([...permissions, parseInt(action?.value)]);
    } else {
      const temp = permissions?.filter(
        permId => permId !== parseInt(action?.value)
      );
      setPermissions(temp);
    }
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
      className='max-w-xl'
      loading={loading}
      title='Update'
      label='Update'
    >
      <form className='text-base text-slate-600 dark:text-slate-300'>
        <Textinput
          label='Role Name'
          placeholder='Role Name'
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

        <div className='flex gap-4'>
          {permissionMap &&
            new PermissionService().mapToArray(permissionMap)?.map(item => (
              <div className='flex flex-col w-[1/2]'>
                <PermissionHeaderCheckbox
                  isChecked={e => isHeaderChecked(e, item?.actions)}
                  onChange={e => toggleHeaderSelect(e, item?.actions)}
                  label={item?.header}
                />

                <div className='ps-2'>
                  {item?.actions?.map(action => (
                    <Checkbox
                      label={action?.label}
                      value={permissions.some(
                        permId => permId === parseInt(action?.value)
                      )}
                      onChange={e => selectActionToggle(e, action)}
                    />
                  ))}
                </div>
              </div>
            ))}
        </div>
      </form>
    </UpdateModal>
  );
};

export default UpdateRole;
