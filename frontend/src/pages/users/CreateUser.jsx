import React, { useEffect, useMemo, useState } from 'react';

import { Link, useNavigate } from 'react-router-dom';
import Textinput from '@/components/ui/Textinput';
import Checkbox from '@/components/ui/Checkbox';
import Select from '@/components/ui/Select';
import ReactSelect from 'react-select';
import { toast } from 'react-toastify';
import Button from '@/components/ui/Button';
import Textarea from '@/components/ui/Textarea';
import Fileinput from '@/components/ui/Fileinput';
import Select2 from 'react-select';
import ApprovalCapabilitiesSection from '@/components/common/ApprovalCapabilitiesSection';

import ApprovalCapabilityService from '@/services/ApprovalCapabilityService';
import CompanyService from '@/services/CompanyService';
import UserService from '@/services/UserService';
import SectorService from '@/services/SectorService';
import RoleService from '@/services/RoleService';
import EmployeeService from '@/services/EmployeeService';
import CategoryService from '@/services/CategoryService';
import EmpSalesGroupService from '@/services/EmpSalesGroupService';
import { buildApprovalCapabilitiesPayload } from '@/utils/approvalCapabilities';

const SELECT_ALL_VALUE = '__select_all__';

const withSelectAllOption = (options) => [
  { label: 'Select All', value: SELECT_ALL_VALUE },
  ...options,
];

const handleMultiSelectChange = (selected, options, setter) => {
  if (!selected || selected.length === 0) {
    setter([]);
    return;
  }
  const selectAllClicked = selected.some((opt) => opt?.value === SELECT_ALL_VALUE);
  setter(selectAllClicked ? options : selected);
};

const CreateUser = () => {
  const navigate = useNavigate();

  // Form states
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isAdmin, setIsAdmin] = useState(false);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [image, setImage] = useState(null);
  const [ipAddress, setIpAddress] = useState('');
  const [signature, setSignature] = useState(null);
  const [groupId, setGroupId] = useState('');
  const [groupRole, setGroupRole] = useState('');
  const [note, setNote] = useState('');
  const [approvalCapabilityDefinitions, setApprovalCapabilityDefinitions] = useState([]);
  const [approvalCapabilities, setApprovalCapabilities] = useState([]);
  const [companyOptions, setCompanyOptions] = useState([]);

  // Options states
  const [roles, setRoles] = useState([]);
  const [sectors, setSectors] = useState([]);
  const [allEmployeeOptions, setAllEmployeeOptions] = useState([]);
  const [categories, setCategories] = useState([]);

  const [selectedRoles, setSelectedRoles] = useState([]);
  const [selectedSectors, setSelectedSectors] = useState([]);
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [selectedCategories, setSelectedCategories] = useState([]);

  const [salesGroups, setSalesGroups] = useState([]);
  const [salesGroup, setSalesGroup] = useState(null);

  // UX states
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [supLoading, setSupLoading] = useState(false);

  async function getSupplements() {
    const results = await Promise.allSettled([
      new SectorService().options(),
      new RoleService().options(),
      new EmployeeService().getSalesEmpList(),
      new CategoryService().options(),
      new EmpSalesGroupService().getAll(),
      new ApprovalCapabilityService().getUserCatalog(),
      new CompanyService().getAll(),
      new UserService().getAll(),
      new EmployeeService().getBySector(),
    ]);

    const [secRes, roleRes, empRes, catRes, groupRes, capabilityRes, companyRes, usersRes, sectorGroupsRes] = results;

    if (empRes.status === "fulfilled") {
      const boundEmployeeIds = new Set();
      if (usersRes.status === "fulfilled" && Array.isArray(usersRes.value)) {
        usersRes.value.forEach((user) => {
          if (user?.employeeId != null && user.employeeId !== "") {
            boundEmployeeIds.add(Number(user.employeeId));
          }
        });
      }

      // Local employees table doesn't store sector — cross-reference each
      // synced employee's hrmEmployeeId against the live HRM sector data
      // (getBySector) to attach a sectorName for filtering, while keeping
      // `value` as the local employees.id the create-user payload expects.
      const hrmSectorByEmployeeId = new Map();
      if (sectorGroupsRes.status === "fulfilled" && Array.isArray(sectorGroupsRes.value)) {
        sectorGroupsRes.value.forEach((group) => {
          (group?.employees || []).forEach((hrmEmp) => {
            if (hrmEmp?.employeeId != null) {
              hrmSectorByEmployeeId.set(String(hrmEmp.employeeId), hrmEmp.sectorName);
            }
          });
        });
      }

      const empList = Array.isArray(empRes.value) ? empRes.value : [];
      setAllEmployeeOptions(
        empList.map((emp) => {
          const id = Number(emp?.employeeId);
          const alreadyLinked = boundEmployeeIds.has(id);
          const sectorName =
            hrmSectorByEmployeeId.get(String(emp?.hrmEmployeeId)) || 'Unassigned';
          return {
            label: alreadyLinked
              ? `${emp?.employeeName} (already has account)`
              : `${emp?.employeeName}`,
            value: emp?.employeeId,
            isDisabled: alreadyLinked,
            sectorName,
          };
        })
      );
    } else {
      setAllEmployeeOptions([]);
      toast.error('Could not load employees. Sync from HRM or check API access.');
    }

    if (roleRes.status === "fulfilled") {
      setRoles(roleRes.value);
    }

    if (secRes.status === "fulfilled") {
      setSectors(secRes.value);
    }

    if (catRes.status === "fulfilled") {
      setCategories(catRes.value);
    }

    if (groupRes.status === "fulfilled") {
      setSalesGroups(groupRes.value?.map((esg) => ({
        label: esg?.groupName,
        value: esg?.id,
      })) || []);
    }

    if (capabilityRes.status === "fulfilled") {
      setApprovalCapabilityDefinitions(capabilityRes.value || []);
    }

    if (companyRes.status === "fulfilled") {
      const companyService = new CompanyService();
      const options = companyService.toOptions(companyRes.value, {
        valueKey: 'id',
        labelKey: 'nameEn',
        fallbackLabelKeys: ['nameBn'],
      });
      setCompanyOptions(options);
    }
  }

  useEffect(() => {
    getSupplements();
  }, []);

  // Only show employees who belong to a sector currently selected in the
  // "Sectors" field. Match by sector NAME (not id) since HRM's sectorId and
  // this app's local sector ids are two different numbering systems.
  const selectedSectorNames = useMemo(
    () => new Set((selectedSectors || []).map((s) => String(s?.label || '').trim().toLowerCase())),
    [selectedSectors]
  );

  const employees = useMemo(() => {
    if (selectedSectorNames.size === 0) return [];
    return allEmployeeOptions.filter((opt) =>
      selectedSectorNames.has(String(opt.sectorName || '').trim().toLowerCase())
    );
  }, [allEmployeeOptions, selectedSectorNames]);

  // If the selected sectors change and the currently picked employee falls
  // outside the new scope, clear it rather than silently keeping a
  // now-invalid selection.
  useEffect(() => {
    if (!selectedEmployee) return;
    const stillValid = employees.some((opt) => opt.value === selectedEmployee.value);
    if (!stillValid) {
      setSelectedEmployee(null);
    }
  }, [employees]); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleCreate(e) {
    e.preventDefault();

    setError('');
    setSuccess('');

    if (!selectedEmployee?.value) {
      toast.error('Please select an employee for this user account.');
      setError('Employee is required.');
      return;
    }

    setLoading(true);
    try {
      const payload = {
        name,
        username,
        email,
        password,
        isAdmin: isAdmin ? '1' : '0',
        isSuperAdmin: isSuperAdmin ? '1' : '0',
        employeeId: selectedEmployee.value,
        // roleIds: selectedRoles?.map((role) => parseInt(role?.value)),
        // sectorIds: selectedSectors?.map((sec) => parseInt(sec?.value)),
        roleIds: selectedRoles?.map((role) => role?.value),
        sectorIds: selectedSectors?.map((sec) => sec?.value),
        productCategoryIds: selectedCategories?.map((cate) => cate?.value),
        image,
        ipAddress,
        approvalCapabilitiesPayload: buildApprovalCapabilitiesPayload(approvalCapabilities),
        signature,
        groupId: salesGroup?.value,
        groupRole,
        note,
      };

      await new UserService().create(payload);
      const msg = 'User created successfully!';
      setSuccess(msg);

      toast.success(msg);
      navigate('/users');
    } catch (err) {
      console.log(err);
      const apiMessage =
        err?.response?.data?.message ||
        err?.response?.data?.errors?.employeeId?.[0] ||
        'Something went wrong!';
      setError(apiMessage);
      toast.error(apiMessage);
    }
    setLoading(false);
  }

  return (
    <div>
      <div className='flex justify-end my-4'>
        <Link to='/users'>
          <Button
            text='Back'
            icon='heroicons:arrow-left'
            className='btn-sm bg-primary-500 '
          />
        </Link>
      </div>

      <h4>Create User</h4>

      <form onSubmit={handleCreate}>
        <div className='grid lg:grid-cols-4 grid-cols-1 gap-4 my-2'>
          <Textinput
            required
            label='Name'
            placeholder='Name'
            value={name}
            onChange={(e) => setName(e.target.value)}
          />

          <Textinput
            required
            label='Username'
            placeholder='Username'
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />

          <Textinput
            required
            label='Email'
            placeholder='Email'
            type='email'
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <div>
            <label className='form-label' htmlFor='employees'>
              Employee <span className='text-danger-500'>*</span>
            </label>
            <ReactSelect
              className='react-select'
              classNamePrefix='select'
              isClearable={false}
              placeholder={
                selectedSectorNames.size === 0
                  ? 'Select a sector first'
                  : employees.length === 0
                  ? 'No employees found in selected sector(s)'
                  : 'Select employee'
              }
              options={employees}
              value={selectedEmployee}
              onChange={setSelectedEmployee}
              isOptionDisabled={(option) => Boolean(option?.isDisabled)}
              isDisabled={selectedSectorNames.size === 0}
              id='employees'
            />
            {selectedSectorNames.size === 0 && (
              <p className='text-sm text-slate-400 mt-1'>
                Pick a sector below to see that sector&apos;s employees.
              </p>
            )}
            {selectedSectorNames.size > 0 && employees.length === 0 && (
              <p className='text-sm text-danger-500 mt-1'>
                No employees found for the selected sector(s). Sync from HRM or
                check the sector name matches HRM.
              </p>
            )}
            {employees.length > 0 &&
              employees.every((opt) => opt.isDisabled) && (
                <p className='text-sm text-danger-500 mt-1'>
                  Every listed employee already has a user account. Sync more
                  employees from HRM or edit an existing user.
                </p>
              )}
          </div>
          <Textinput
            label='IP Address'
            placeholder='IP Address'
            type='text'
            value={ipAddress}
            onChange={(e) => setIpAddress(e.target.value)}
          />
          <div>
            <Textinput
              required
              label='Password'
              placeholder='Password'
              type={showPass ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />

            <Checkbox
              value={showPass}
              onChange={() => setShowPass(!showPass)}
              label='Show password'
            />
          </div>

          <Checkbox
            value={isAdmin}
            label='Admin'
            onChange={() => setIsAdmin(!isAdmin)}
          />

          <Checkbox
            value={isSuperAdmin}
            label='Super Admin'
            onChange={() => setIsSuperAdmin(!isSuperAdmin)}
          />
        </div>

        <div className='grid lg:grid-cols-3 grid-cols-1 gap-4 my-2'>
          <div>
            <label className='form-label' htmlFor='roles'>
              Roles
            </label>
            <ReactSelect
              className='react-select'
              classNamePrefix='select'
              isClearable={false}
              defaultValue={[]}
              isMulti
              options={roles}
              value={selectedRoles}
              onChange={setSelectedRoles}
              id='roles'
            />
          </div>
          <div>
            <label className='form-label' htmlFor='sectors'>
              Sectors
            </label>
            <ReactSelect
              className='react-select'
              classNamePrefix='select'
              isClearable={false}
              defaultValue={[]}
              isMulti
              options={withSelectAllOption(sectors)}
              value={selectedSectors}
              onChange={(selected) =>
                handleMultiSelectChange(selected, sectors, setSelectedSectors)
              }
              id='sectors'
            />
          </div>
          <div>
            <label className='form-label' htmlFor='categories'>
              Product Categories
            </label>
            <ReactSelect
              className='react-select'
              classNamePrefix='select'
              isClearable={false}
              defaultValue={[]}
              isMulti
              options={withSelectAllOption(categories)}
              value={selectedCategories}
              onChange={(selected) =>
                handleMultiSelectChange(selected, categories, setSelectedCategories)
              }
              id='categories'
            />
          </div>
        </div>

        <ApprovalCapabilitiesSection
          definitions={approvalCapabilityDefinitions}
          assignments={approvalCapabilities}
          onChange={setApprovalCapabilities}
          companies={companyOptions}
          precedenceNote='Direct user-level values override inherited role-level values for the same capability and company scope.'
        />
        <br />
        {/* <div className='grid lg:grid-cols-3 grid-cols-1 gap-4 my-2'>
          <div className=''>
            <label className='form-label'>
              <span className='text-white-500 text-base'>Sales Group</span>
            </label>
            <Select2
              className='react-select'
              classNamePrefix='select'
              placeholder='Sales Group'
              options={salesGroups}
              value={salesGroup}
              onChange={(selected) => {
                setSalesGroup(selected);
                setGroupId(selected?.value);
              }}
              isDisabled={supLoading}
              required
            />
          </div>
          <Select
            label='Group Role'
            placeholder='Group Role'
            options={[
              {
                label: 'Zonal Head',
                value: 'Zonal Head',
              },
              { label: 'Area manager', value: 'Area manager' },
              { label: 'Area Sales Person', value: 'Area Sales Person' },
            ]}
            value={groupRole}
            onChange={(e) => setGroupRole(e.target.value)}
          />
        </div> */}
        <br />
        <div className='grid grid-cols-3 my-2 gap-4'>
          <Fileinput
            preview
            selectedFile={image}
            label={image?.name || 'User Image'}
            className='my-8'
            onChange={(e) => setImage(e?.target?.files[0])}
          />
          <Fileinput
            preview
            selectedFile={signature}
            label={signature?.name || 'Signature'}
            className='my-8'
            onChange={(e) => setSignature(e?.target?.files[0])}
          />

          <Textarea
            label='Note'
            placeholder='Note Details here'
            type='text'
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>

        <div className='flex justify-end my-2'>
          <Button
            className='my-2 btn-primary'
            type='submit'
            isLoading={loading}
          >
            Create
          </Button>
        </div>
      </form>
    </div>
  );
};

export default CreateUser;