import { useState, useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import KeyValuePair from '@/components/ui/KeyValuePair';
import Card from '@/components/ui/Card';
import UserService from '@/services/UserService';
import EmployeeService from '@/services/EmployeeService';
import Loading from '@/components/Loading';
import Button from '@/components/ui/Button';
// import images
import defaultVector from '../../assets/images/avatar/no-image.svg';

const UserImage = ({ imageUrl }) => {
  const handleImageError = (e) => {
    e.target.src = defaultVector;
  };

  return (
    <div className='inline-flex items-center'>
      <img
        src={imageUrl}
        className='w-[50px] h-[50px] rounded-full object-cover mb-4 mx-4'
        alt='User'
        onError={handleImageError}
      />
    </div>
  );
};

const SignatureImage = ({ imageUrl }) => {
  const handleImageError = (e) => {
    e.target.src = defaultVector;
  };

  return (
    <div className='inline-flex items-center'>
      <img
        src={imageUrl}
        className='w-[100px] h-[40px]  object-cover mb-4 mx-4'
        alt='Signature'
        onError={handleImageError}
      />
    </div>
  );
};

const UserDetails = () => {
  const [user, setUser] = useState(null);
  const [employeeName, setEmployeeName] = useState(null); // State for Employee Name

  const params = useParams();
  const { id } = params;

  async function getOne(id) {
    try {
      // Fetch the user data
      const data = await new UserService().getOne(id);
      setUser(data);

      // Fetch the employee name if employeeId exists
      if (data?.employeeId) {
        const employeeService = new EmployeeService();
        const employeeList = await employeeService.getSalesEmpList();

        // Find the employee by ID
        const employee = employeeList.find(emp => emp.employeeId === data.employeeId);
        setEmployeeName(employee?.employeeName || 'N/A');
      } else {
        setEmployeeName('N/A');
      }
    } catch (err) {
      console.log(err);
    }
  }

  useEffect(() => {
    getOne(id);
  }, []);

  if (!user) return <Loading />;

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
      <h4>User Details</h4>

      <Card className='my-2'>
        <div className='flex justify-between gap-4'>
          <h5 className='my-2 px-4'>{user?.name}</h5>
          {user?.employeeId ? (
            <Link to={`/employee-details/${user?.employeeId}`}>
              <Button className='btn-sm btn-success my-1'>
                Employee Profile
              </Button>
            </Link>
          ) : null}
        </div>
        <UserImage imageUrl={user?.image} />
        <KeyValuePair name='Username' value={user?.username} />
        <KeyValuePair name='Email' value={user?.email} />
        <KeyValuePair
          name='Admin'
          value={!!Number(user?.isAdmin) ? 'Yes' : 'No'}
        />
        <KeyValuePair
          name='Super Admin'
          value={user?.isSuperAdmin ? 'Yes' : 'No'}
        />
        <KeyValuePair
          name='Banned'
          value={!!Number(user?.isBanned) ? 'Yes' : 'No'}
        />
        <KeyValuePair name='Employee ID' value={user?.employeeId || 'N/A'} />
        <KeyValuePair name='Employee Name' value={employeeName || 'N/A'} /> {/* Added Employee Name */}
        <KeyValuePair
          name='User Type'
          value={user?.employeeId ? 'Employee' : 'System Administrator'}
        />
        <KeyValuePair name='Ip Address' value={user?.ipAddress} />
        <KeyValuePair name='Note' value={user?.note} />
        <KeyValuePair
          name='Status'
          value={!!Number(user?.status) ? 'Active' : 'Inactive'}
        />
      </Card>

      <Card className='my-4'>
        <h5 className='my-2'>Roles</h5>

        {user?.roles?.map((role) => role?.roleName)?.join(', ')}
      </Card>

      <Card className='my-4'>
        <h5 className='my-2'>Sectors</h5>
        {user?.sectors?.map((sec) => sec?.name)?.join(', ')}
      </Card>

      <Card className='my-4'>
        <h5 className='my-2'>Product Categories</h5>
        {user?.categories?.map((cate) => cate?.name)?.join(', ')}
      </Card>
      <Card className='my-4'>
        <div className='flex justify-between'>
          <span>
            <h5>Signature</h5>
          </span>
          <SignatureImage imageUrl={user?.signature} className='ml-2' />
        </div>
      </Card>
    </div>
  );
};

export default UserDetails;
