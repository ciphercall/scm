const GenericLetterHead = ({ logo, name, line1, line2 }) => {
  return (
    <div className='hidden print:flex gap-4 justify-between items-center'>
      <img src={logo} className='w-[100px] aspect-square object-cover' />

      <div className='w-auto text-center border-b-2 print:border-black-500'>
        <h4 className='print:text-black-500 font-bold'>{name}</h4>
        <p className='print:text-black-500 text-xs'>{line1}</p>
        <p className='print:text-black-500 text-xs'>{line2}</p>
      </div>

      <div className='w-[80px]'></div>
    </div>
  );
};

export default GenericLetterHead;
