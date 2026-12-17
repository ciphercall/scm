import React, { useState } from "react";
import AddMultiDelivery from "@//components/chicksDistribution/AddMultiDelivery.jsx";
import AddProduct from "@//components/chicksDistribution/AddProduct.jsx";
import DistributionItem from "@//components/chicksDistribution/DistributionItem.jsx";
import DistributionTable from "@//components/chicksDistribution/DistributionTable.jsx";
import EditMultiDelivery from "@//components/chicksDistribution/EditMultiDelivery.jsx";
import MultiDelivery from "@//components/chicksDistribution/MultiDelivery.jsx";
import NewProduct from "@//components/chicksDistribution/NewProduct.jsx";

export default function DistributionPage() {
  const [productList, setProductList] = useState([
    { id: 1, ProductName: "Product A", quantity: 100 },
    { id: 2, ProductName: "Product B", quantity: 200 },
  ]);

  const [deliveries, setDeliveries] = useState([]);
  const [subDeliveries, setSubDeliveries] = useState([]);

  const [editingDelivery, setEditingDelivery] = useState(null);
  const [newProductList, setNewProductList] = useState([]);

  const item = {
    dealerName: "Main Dealer",
    address: "Dhaka, Bangladesh",
    TotalSupply: productList,
    subDelars: subDeliveries,
  };

  const handleAddSubDealer = (newDelivery) => {
    setDeliveries((prev) => [...prev, newDelivery]);
    return true;
  };

  const handleSaveEditDelivery = (updatedDelivery) => {
    setDeliveries((prev) => {
      const index = prev.findIndex((d) => d.id === updatedDelivery.id);
      if (index === -1) return [...prev, updatedDelivery];
      const copy = [...prev];
      copy[index] = updatedDelivery;
      return copy;
    });
    setEditingDelivery(null);
  };

  const handleCancelEdit = () => setEditingDelivery(null);

  const handleNewProductSave = (updatedProducts) => {
    setNewProductList(updatedProducts);
  };

  const handleNewProductCancel = () => {
    setNewProductList([]);
  };

  return (
    <div className="space-y-6 p-4">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="space-y-4 md:col-span-2">
          <MultiDelivery
            deliveries={deliveries}
            setDeliveries={setDeliveries}
            item={item}
            subDeliveries={subDeliveries}
            onAddSubDealer={handleAddSubDealer}
            onEditDelivery={setEditingDelivery}
          />

          <DistributionItem item={item} />
          <DistributionTable data={deliveries} />
        </div>

        <div className="col-span-1 space-y-4">
          <AddMultiDelivery />

          {editingDelivery && (
            <EditMultiDelivery
              delivery={editingDelivery}
              onSave={handleSaveEditDelivery}
              onCancel={handleCancelEdit}
              products={productList}
            />
          )}

          <NewProduct
            products={newProductList}
            setProducts={setNewProductList}
            onSave={handleNewProductSave}
            onCancel={handleNewProductCancel}
            availableProducts={productList}
            item={item}
            subDeliveries={subDeliveries}
          />

          <AddProduct
            data={item}
            products={newProductList}
            setProducts={setNewProductList}
          />
        </div>
      </div>
    </div>
  );
}
