import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Textinput from '@/components/ui/Textinput';
import Checkbox from '@/components/ui/Checkbox';
import Select from '@/components/ui/Select';
import ReactSelect from 'react-select';
import { toast } from 'react-toastify';
import Button from '@/components/ui/Button';
import Textarea from '@/components/ui/Textarea';
import Fileinput from '@/components/ui/Fileinput';
import ApprovalCapabilitiesSection from '@/components/common/ApprovalCapabilitiesSection';
import ApprovalCapabilityService from '@/services/ApprovalCapabilityService';
import CompanyService from '@/services/CompanyService';
import UserService from '@/services/UserService';
import SectorService, { sectorLabel } from '@/services/SectorService';
import RoleService from '@/services/RoleService';
import EmployeeService from '@/services/EmployeeService';
import CategoryService from '@/services/CategoryService';
import EmpSalesGroupService from '@/services/EmpSalesGroupService';
import Select2 from 'react-select';
import { buildApprovalCapabilitiesPayload } from '@/utils/approvalCapabilities';
import { getErrorMessage } from "@/lib/errorEnvelope";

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

const UpdateUser = () => {
  const navigate = useNavigate();
  const params = useParams();
  const { id } = params;

  const [user, setUser] = useState(null);

  // Form states
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isAdmin, setIsAdmin] = useState(false);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [isBanned, setIsBanned] = useState(false);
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
  const [employees, setEmployees] = useState([]);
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
  const [uLoading, setULoading] = useState(false);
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
    ]);

    const [secRes, roleRes, empRes, catRes, groupRes, capabilityRes, companyRes] = results;

    if (roleRes.status === "fulfilled") {
      setRoles(roleRes.value);
    }

    if (secRes.status === "fulfilled") {
      setSectors(secRes.value);
    }

    if (empRes.status === "fulfilled") {
      setEmployees(empRes.value?.map((emp) => ({
        label: `${emp?.employeeName}`,
        value: emp?.employeeId,
      })) || []);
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
      setCompanyOptions(
        companyService.toOptions(companyRes.value, {
          valueKey: 'id',
          labelKey: 'nameEn',
          fallbackLabelKeys: ['nameBn'],
        }),
      );
    }
  }

  async function getOne(id) {
    try {
      const user = await new UserService().getOne(id);
      console.log({ user });
      setUser(user);
    } catch (err) {
      throw err;
    }
  }

  async function init() {
    try {
      if (user && employees.length > 0) {
        setName(user?.name);
        setUsername(user?.username);
        setEmail(user?.email);
        setIsAdmin(!!Number(user?.isAdmin));
        setIsSuperAdmin(!!Number(user?.isSuperAdmin));
        setIsBanned(!!Number(user?.isBanned));
        setIpAddress(user?.ipAddress);
        // setGroupId(user.empSalesGroup?.id || '');
        setGroupRole(user?.groupRole);
        setNote(user?.note);
        setApprovalCapabilities(user?.approvalCapabilities || []);

        // Automatically select the employee
        const matchedEmployee = employees.find(
          (emp) => emp.value === user?.employeeId
        );
        setSelectedEmployee(matchedEmployee || null);

        const matchedGroup = salesGroups.find(
          (grp) => grp.value === user?.empSalesGroup?.id
        );
        setSalesGroup(matchedGroup || null);

        setSelectedRoles(() => {
          const tempRoles = user?.roles?.map((role) => ({
            label: role?.roleName,
            value: parseInt(role?.roleId),
          }));
          return tempRoles;
        });

        setSelectedSectors(() => {
          const tempSecs = user?.sectors?.map((sec) => ({
            label: sectorLabel(sec?.sector ?? sec),
            value: parseInt(sec?.sectorId),
          }));
          return tempSecs;
        });

        setSelectedCategories(() => {
          const tempCates = user?.categories?.map((cate) => ({
            label: cate?.name,
            value: parseInt(cate?.productCategoryId),
          }));
          return tempCates;
        });
      }
    } catch (err) {
      console.log(err);
    }
  }

  useEffect(() => {
    getSupplements();
    getOne(id);
  }, []);

  useEffect(() => {
    init();
  }, [user, employees]); // Update when user and employees data are loaded

  async function handleUpdate(e) {
    e.preventDefault();

    setError('');
    setSuccess('');

    setLoading(true);
    try {
      const payload = {
        name,
        username,
        email,
        password,
        isAdmin: isAdmin ? '1' : '0',
        isSuperAdmin: isSuperAdmin ? '1' : '0',
        isBanned: isBanned ? '1' : '0',
        employeeId: selectedEmployee?.value || null,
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
        _method: 'PUT',
      };

      await new UserService().update(id, payload);
      const msg = 'User updated successfully!';
      setSuccess(msg);

      toast.success(msg);
      navigate('/users');
    } catch (err) {
      console.log(err);
      setError(getErrorMessage(err, "Could not save your changes. Check the highlighted fields and try again."));
      toast.error('Something went wrong!');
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

      <h4>Update User</h4>

      <form onSubmit={handleUpdate}>
        <div className='grid lg:grid-cols-4 grid-cols-1 gap-4 my-2'>
          <Textinput
            label='Name'
            placeholder='Name'
            value={name}
            onChange={(e) => setName(e.target.value)}
          />

          <Textinput
            label='Username'
            placeholder='Username'
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />

          <Textinput
            label='Email'
            placeholder='Email'
            type='email'
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Textinput
            label='IP Address'
            placeholder='IP Address'
            type='text'
            value={ipAddress}
            onChange={(e) => setIpAddress(e.target.value)}
          />
          <div>
            <Textinput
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

          <Checkbox
            value={isBanned}
            label='Banned'
            onChange={() => setIsBanned(!isBanned)}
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
        <div className='grid lg:grid-cols-2 grid-cols-1 gap-4 my-2'>
          {/* <div className=''>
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
          </div> */}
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
        </div>
        <div className='grid grid-cols-2 my-2 gap-4'>
          <div>
            <label className='form-label' htmlFor='employees'>
              Employees
            </label>
            <ReactSelect
              className='react-select'
              classNamePrefix='select'
              isClearable={false}
              defaultValue={[]}
              options={employees}
              value={selectedEmployee}
              onChange={setSelectedEmployee}
              id='employees'
            />
          </div>
          <Textarea
            label='Note'
            placeholder='Note Details here'
            type='text'
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <Fileinput
            label={image?.name || 'Image'}
            selectedFile={image}
            preview
            className='my-4'
            onChange={(e) => setImage(e?.target?.files[0])}
          />
          {!image ? (
            <div className='flex justify-center'>
              <img
                className='w-[150px] h-[150px] object-cover mb-4 mx-4'
                src={user?.image}
              />
            </div>
          ) : null}
          <Fileinput
            label={signature?.name || 'Signature'}
            selectedFile={signature}
            preview
            className='my-4'
            onChange={(e) => setSignature(e?.target?.files[0])}
          />
          {!signature ? (
            <div className='flex justify-center'>
              <img
                className='w-[150px] h-[150px] object-cover mb-4 mx-4'
                src={user?.signature}
              />
            </div>
          ) : null}
        </div>
        <div className='flex justify-end my-2'>
          <Button
            className='my-2 btn-primary'
            type='submit'
            isLoading={loading}
          >
            Update
          </Button>
        </div>
      </form>
    </div>
  );
};

export default UpdateUser;