const NameValue = ({ name, value }) => {
  return (
    <div className='p-2'>
      <div className='py-2 text-emerald-400 font-bold'>{name}</div>
      <div className='py-2'>{value}</div>
    </div>
  );
};

export default NameValue;
