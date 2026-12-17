import Checkbox from '@/components/ui/Checkbox';

const PermissionHeaderCheckbox = ({ onChange, isChecked, label }) => {
  return (
    <div className='my-1'>
      <Checkbox onChange={onChange} value={isChecked()} label={label} />
    </div>
  );
};

export default PermissionHeaderCheckbox;
