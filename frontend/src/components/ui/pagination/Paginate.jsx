const Paginate = ({ page, setPage, getter }) => {
  const nextPage = async () => {
    getter(page + 1);
    setPage(prev => prev + 1);
  };

  const prevPage = async () => {
    getter(page - 1 > 0 ? page - 1 : 1);
    setPage(prev => (prev - 1 > 0 ? prev - 1 : 1));
  };

  return (
    <div className='flex gap-4 justify-end my-2'>
      <button
        onClick={() => prevPage()}
        className='btn btn-primary btn-sm p-2 rounded-md'
      >
        Prev
      </button>
      <button
        onClick={() => nextPage()}
        className='btn btn-primary btn-sm p-2 rounded-md'
      >
        Next
      </button>
    </div>
  );
};

export default Paginate;
