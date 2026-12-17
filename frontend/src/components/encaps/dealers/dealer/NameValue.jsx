const NameValue = ({ name, value }) => {
  return (
    <div className='p-2'>
      {/* <div className=' text-emerald-400 font-size-50 font-bold'>{name}</div> */}
      <div className='text-emerald-400 font-bold' style={{ fontSize: 'smaller' }}>{name}</div>

      <div className=''>{value}</div>
    </div>
  );
};

export default NameValue;
