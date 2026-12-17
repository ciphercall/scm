const KeyValuePair = ({ name, value }) => {
  return (
    <div className='grid grid-cols-2 px-4 py-2'>
      <div className='font-bold'>{name}</div>
      <div className=''>{value}</div>
    </div>
  );
};

export default KeyValuePair;
