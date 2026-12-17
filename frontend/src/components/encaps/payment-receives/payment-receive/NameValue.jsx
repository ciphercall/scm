import { useSelector } from 'react-redux';
const NameValue = ({ name, value, className }) => {
  const { darkMode } = useSelector((state) => state.layout);
  return (
    <div className='p-2'>
      {/* <div className=' text-emerald-400 font-size-50 font-bold'>{name}</div> */}
      <div
        className='text-emerald-400 font-bold'
        style={{ fontSize: 'smaller' }}
      >
        {name}
      </div>

      <div
        className={`${darkMode ? 'text-white' : 'text-gray-800'} ${className}`}
      >
        {value}
      </div>
    </div>
  );
};

export default NameValue;
