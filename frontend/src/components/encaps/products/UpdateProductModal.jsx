import { useEffect, useState } from "react";
import UpdateModal from "../../ui/UpdateModal";
import Textinput from "../../ui/Textinput";
import Fileinput from "../../ui/Fileinput";
import Select from "@/components/ui/Select";
// Alerts
import Alert from "../../ui/Alert";
import { toast } from "react-toastify";
import Textarea from "@/components/ui/Textarea";
import ProductService from "@/services/ProductService";
import CategoryService from "@/services/CategoryService";
import SupplierService from "@/services/SupplierService";
import { getErrorMessage } from "@/lib/errorEnvelope";

const UpdateProductModal = ({ details, onSuccess, onOpen }) => {
  const [open, setOpen] = useState(false);

  // Supplementary form states
  const [categories, setCategories] = useState([]);
  const [suppliers, setSuppliers] = useState([]);

  // Form state
  const [productName, setProductName] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [supplierId, setSupplierId] = useState("");
  const [image, setImage] = useState(null);
  const [price, setPrice] = useState("");
  const [quantity, setQuantity] = useState("");
  const [description, setDescription] = useState("");
  const [crBy, setCrBy] = useState("");
  const [appBy, setAppBy] = useState("");
  const [status, setStatus] = useState("");

  useEffect(() => {
    if (details) {
      setProductName(details.productName || "");
      setCategoryId(details.category?.id || "");
      setSupplierId(details.supplier?.id || "");
      setPrice(details.price || "");
      setQuantity(details.quantity || "");
      setDescription(details.description || "");
      setCrBy(details.crBy || "");
      setAppBy(details.appBy || "");
      setStatus(details.status || "");
    }
  }, [details]);

  // UX state
  const [success, setSuccess] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [valMsgs, setValMsgs] = useState({});

  async function onConfirm() {
    setLoading(true);
    try {
      setSuccess("");
      setError("");

      const payload = new FormData();
      payload.append("_method", "PATCH");
      payload.append("productName", productName);
      payload.append("categoryId", categoryId);
      payload.append("supplierId", supplierId);
      payload.append("price", price);
      payload.append("quantity", quantity);
      payload.append("description", description);
      payload.append("crBy", crBy);
      payload.append("appBy", appBy);
      payload.append("status", status);

      image ? payload.append("image", image) : null;

      if (image?.name) {
        payload.append("image", image);
      }

      const svc = new ProductService();
      const data = await svc.update(details?.id, payload);

      setOpen(false);
      const msg = "Product updated successfully";
      setSuccess(msg);
      await onSuccess();
      toast.success(msg);
    } catch (err) {
      setError(getErrorMessage(err, "Could not save your changes. Check the highlighted fields and try again."));
      console.log(err);
      setValMsgs(err?.response?.data?.errors);
    }
    setLoading(false);
  }

  // Helper data
  async function getSupplements() {
    try {
      const cateData = await new CategoryService().getAll();
      const supData = await new SupplierService().getAll();

      const cates = cateData?.map((cat) => ({
        label: cat?.name,
        value: cat?.id,
      }));
      const sups = supData?.map((sup) => ({
        label: sup?.supplierName,
        value: sup?.id,
      }));

      setCategories(cates);
      setSuppliers(sups);
    } catch (err) {
      console.log(err);
    }
  }
  useEffect(() => {
    if (open) {
      onOpen();
      getSupplements();
    }
  }, [open]);

  return (
    <UpdateModal
      open={open}
      setOpen={setOpen}
      onConfirm={onConfirm}
      loading={loading}
      title='Update Product'
      label='Update'
    >
      <form className='text-base text-slate-600 dark:text-slate-300'>
        <div className='flex gap-4'>
          <div className='w-1/2'>
            <Textinput
              label='Product Name'
              placeholder='Enter Product Name here'
              type='text'
              value={productName}
              onChange={(e) => setProductName(e.target.value)}
              required
            />
            <Select
              label='Category'
              placeholder='Select Category'
              options={categories}
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              required
            />
            <Textinput
              label='Price'
              placeholder='Enter Price'
              type='text'
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              required
            />
            <Fileinput
              label={image?.name || "Image"}
              selectedFile={image}
              preview
              className='my-4'
              onChange={(e) => setImage(e?.target?.files[0])}
            />
            {!image ? (
              <div className='flex justify-center'>
                <img
                  className='w-[150px] h-[150px] object-cover mb-4 mx-4'
                  src={details?.image}
                />
              </div>
            ) : null}
          </div>
          <div className='w-1/2'>
            <Select
              label='Supplier'
              placeholder='Select Supplier'
              options={suppliers}
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
            />
            <Textinput
              label='Quantity'
              placeholder='Enter Quantity'
              type='text'
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
            />
            <Textarea
              label='Description'
              placeholder='Description Details here'
              type='text'
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
        </div>
      </form>
    </UpdateModal>
  );
};

export default UpdateProductModal;
