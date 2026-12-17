// DailyPriceHistoryTable.js
import React, { useState } from 'react';
import PaymentInvoiceData from './PaymentInvoiceData';
import Modal from '@/components/ui/Modal';
import { FaEye } from 'react-icons/fa';

const PaymentInvoiceTable = ({ rowData }) => {
  const [isModalOpen, setIsModalOpen] = useState(false);

  const openModal = () => setIsModalOpen(true);
  const closeModal = () => setIsModalOpen(false);

  return (
    <div className='flex justify-start'>
      <button
        onClick={openModal}
        className='bg-success-600 btn-sm text-white px-1 py-1 rounded'
      >
        <FaEye size={15} />
      </button>

      {/* Modal section */}
      {isModalOpen && (
        <Modal
          centered={true}
          activeModal={true}
          disableBackdrop={false}
          onClose={closeModal}
          title='Payment Received Invoice'
          className='max-w-3xl'
        >
          <PaymentInvoiceData data={rowData || {}} />
        </Modal>
      )}
    </div>
  );
};

export default PaymentInvoiceTable;
