import { useEffect, useMemo, useRef, useState } from "react";
import InventorySerialService from "@/services/InventorySerialService";

const inventorySerialService = new InventorySerialService();
const parse = raw => String(raw || "").split(/[,;\r\n]+/).map(x => x.trim()).filter(Boolean);
const unique = names => Array.from(new Map(names.map(x => [x.toLowerCase(), x])).values());

export default function IssueSerialEntry({ productId, sectorId, itemId, qty, serialNo, onChange }) {
  const [available, setAvailable] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [manualInput, setManualInput] = useState("");
  const containerRef = useRef(null);

  const chosen = useMemo(() => unique(parse(serialNo)), [serialNo]);
  const availableNames = useMemo(() => new Set(available.map(x => String(x.serial_no || "").toLowerCase())), [available]);
  const chosenRegistered = chosen.filter(x => availableNames.has(x.toLowerCase()));
  const chosenManual = chosen.filter(x => !availableNames.has(x.toLowerCase()));
  const number = Number(qty);
  const wholeQty = Number.isInteger(number) && number > 0;
  const remaining = wholeQty ? Math.max(0, number - chosen.length) : 0;

  useEffect(() => {
    let live = true;
    if (!productId || !sectorId) { setAvailable([]); return; }
    setLoading(true);
    setError("");
    inventorySerialService.getAvailable({ productId, sectorId, itemId: itemId || undefined })
      .then(rows => { if (live) setAvailable(Array.isArray(rows) ? rows : []); })
      .catch(err => { if (live) { setError(err?.response?.data?.message || "Could not load in-stock serials"); setAvailable([]); } })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [productId, sectorId, itemId]);

  useEffect(() => {
    const close = e => { if (containerRef.current && !containerRef.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const commit = names => onChange({ serialNo: unique(names).join(", "), serialAuto: false });
  const toggle = name => {
    const isChosen = chosen.some(x => x.toLowerCase() === name.toLowerCase());
    if (isChosen) commit(chosen.filter(x => x.toLowerCase() !== name.toLowerCase()));
    else if (remaining > 0) commit([...chosen, name]);
  };
  const addManual = () => {
    const names = unique(parse(manualInput));
    if (!wholeQty) { setError("Enter a positive whole-number quantity first."); return; }
    if (names.some(x => x.length > 128)) { setError("Each serial must be at most 128 characters."); return; }
    if (names.some(x => chosen.some(y => y.toLowerCase() === x.toLowerCase()))) { setError("A serial is already selected."); return; }
    if (names.some(x => availableNames.has(x.toLowerCase()))) { setError("An available registered serial must be selected from the dropdown."); return; }
    if (names.length > remaining) { setError(`Only ${remaining} more serial(s) can be added.`); return; }
    // Laravel checks every entered name across the company, including issued/archived serials.
    commit([...chosen, ...names]);
    setManualInput("");
    setError("");
  };
  const filtered = available.filter(row => String(row.serial_no || "").toLowerCase().includes(search.toLowerCase()));
  return (
    <div ref={containerRef} className="mt-2 text-xs" style={{ minWidth: 310 }}>
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="font-semibold text-slate-700 dark:text-slate-200">Serial Number <span className="text-rose-500">*</span></span>
        <span className={wholeQty && chosen.length === number ? "text-emerald-600" : "text-amber-600"}>{chosen.length} / {wholeQty ? number : "?"} selected</span>
      </div>
      <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
        <div className="relative min-w-0">
          <label className="mb-1 block text-[11px] text-slate-600 dark:text-slate-300">Available in source ({available.length})</label>
          <button type="button" disabled={!wholeQty} onClick={() => setOpen(v => !v)} className="h-[32px] w-full rounded border border-slate-300 bg-white px-2 text-left text-[11px] dark:border-slate-600 dark:bg-slate-800">
            {chosenRegistered.length} existing selected ▾
          </button>
          {open && <div className="absolute left-0 top-full z-50 mt-1 w-full rounded border border-slate-300 bg-white p-2 shadow-xl dark:border-slate-600 dark:bg-slate-900">
            <input className="mb-1 w-full rounded border px-2 py-1 text-[11px] dark:bg-slate-800" placeholder="Search serial..." value={search} onChange={e => setSearch(e.target.value)} />
            <div className="max-h-44 overflow-y-auto">
              {filtered.length === 0 && <p className="py-2 text-slate-500">No available serials</p>}
              {filtered.map(row => {
                const name = String(row.serial_no);
                const checked = chosenRegistered.some(x => x.toLowerCase() === name.toLowerCase());
                return <label key={row.id} className="flex cursor-pointer items-center gap-2 py-1 font-mono text-[11px]">
                  <input type="checkbox" checked={checked} disabled={!checked && remaining <= 0} onChange={() => toggle(name)} />
                  <span className="break-all">{name}</span>
                </label>;
              })}
            </div>
          </div>}
          {loading && <p className="mt-1 text-[10px] text-slate-500">Loading registered serials...</p>}
        </div>
        <div className="min-w-0">
          <label className="mb-1 block text-[11px] text-slate-600 dark:text-slate-300">New serial number(s)</label>
          <div className="flex gap-1">
            <input className="h-[32px] min-w-0 flex-1 rounded border border-slate-300 bg-white px-2 font-mono text-[11px] dark:border-slate-600 dark:bg-slate-800" placeholder="Enter new serial(s)" value={manualInput} onChange={e => setManualInput(e.target.value)} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); addManual(); } }} disabled={!wholeQty || remaining <= 0}/>
            <button type="button" disabled={!manualInput.trim() || remaining <= 0} onClick={addManual} className="rounded bg-emerald-600 px-2 text-white disabled:opacity-40">Add</button>
          </div>
          <p className="mt-1 text-[10px] text-slate-500">Comma-separated for multiple new serials</p>
        </div>
      </div>
      {chosen.length > 0 && <div className="mt-2 flex flex-wrap gap-1">
        {chosen.map(name => <span key={name.toLowerCase()} className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-1 font-mono text-[10px] text-slate-700 dark:bg-slate-800 dark:text-slate-200">
          {name} <button type="button" className="text-rose-500" title={`Remove ${name}`} onClick={() => toggle(name)}>×</button>
        </span>)}
      </div>}
      {wholeQty && chosen.length < number && <p className="mt-1 text-[10px] text-amber-600">Choose or enter {number - chosen.length} more serial(s) before saving.</p>}
      {!wholeQty && <p className="mt-1 text-[10px] text-rose-600">Enter a whole-number issue quantity.</p>}
      {error && <p className="mt-1 text-[10px] text-rose-600">{error}</p>}
    </div>
  );
}

export function issueSerialError({ productName, qty, serialNo }) {
  const count = Number(qty);
  if (!Number.isInteger(count) || count <= 0) return `${productName}: serial-tracked quantity must be a positive whole number.`;
  const names = parse(serialNo);
  if (names.length !== count) return `${productName}: select or enter exactly ${count} serial number(s).`;
  if (new Set(names.map(x => x.toLowerCase())).size !== names.length) return `${productName}: duplicate serial numbers.`;
  return "";
}

export function replaceSerialLine(raw, submitted, assigned) {
  return parse(raw).map(name => name.toLowerCase() === String(submitted).toLowerCase() ? assigned : name).join(", ");
}
