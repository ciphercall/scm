import Button from '../Button';
import CSVClass from './CSVClass';

/**
 * CSV export button.
 *
 * @param {object[]} data     rows to export
 * @param {Array}    columns  optional `[{ key, label, value? }]` column list —
 *                            use it to export friendly headers and to promote
 *                            flattened fields (e.g. `sectorCode`) that live
 *                            outside the raw row shape.
 * @param {string}   filename download name (defaults to `export.csv`)
 */
const ExportCSV = ({ data = [], columns = null, filename = 'export.csv', label = 'Export', className = '' }) => {
  function onExport(arr) {
    const csvDriver = new CSVClass();
    csvDriver.download(arr, { columns, filename });
  }

  return (
    <Button
      className={`btn-sm btn-info text-black my-2 ${className}`.trim()}
      onClick={() => onExport(data)}
    >
      {label}
    </Button>
  );
};

export default ExportCSV;
