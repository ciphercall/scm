import NameValue from './NameValue';

const PaymentInvoiceData = ({ data }) => {
  if (
    !data ||
    !data.payment_receive_invoice_list ||
    data.payment_receive_invoice_list.length === 0
  ) {
    return <div>Without Invoice Data Not Available.</div>;
  }

  return (
    <div>
      {data.payment_receive_invoice_list.map((detail, index) => (
        <div
          key={index}
          className='grid grid-cols-6 gap-4 px-4 py-2 border border-gray-300'
          style={{ fontSize: 'smaller' }}
        >
          <NameValue
            name='Sale ID'
            value={detail.saleInvoiceDetails?.saleId ?? 'N/A'}
          />
          <NameValue
            name='Invoice Date'
            value={detail.saleInvoiceDetails?.invoiceDate ?? 'N/A'}
          />
          <NameValue
            name='Due Date'
            value={detail.saleInvoiceDetails?.dueDate ?? 'N/A'}
          />
          <NameValue name='Due Amount' value={detail.dueAmount ?? 'N/A'} />
          <NameValue name='Paid Amount' value={detail.paidAmount ?? 'N/A'} />
          <NameValue name='Paid Date' value={detail.paidDate ?? 'N/A'} />
        </div>
      ))}
    </div>
  );
};

export default PaymentInvoiceData;
