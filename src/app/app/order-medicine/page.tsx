"use client";

import React from "react";
import { KiviCrudModule } from "@/components/backend/KiviCrudModule";

export default function OrderMedicinePage() {
  return (
    <KiviCrudModule
      resource="order-medicines"
      title="Medicine Purchase Orders"
      subtitle="Order replenishment stock from pharmaceutical suppliers"
      showStatusFilter={false}
      quickFilterSelects={[
        {
          name: "order_status",
          label: "All Order Status",
          options: [
            { value: "pending", label: "Pending" },
            { value: "delivered", label: "Delivered" },
            { value: "cancelled", label: "Cancelled" },
          ],
        },
        {
          name: "payment_status",
          label: "All Payment Status",
          options: [
            { value: "unpaid", label: "Unpaid" },
            { value: "paid", label: "Paid" },
          ],
        },
      ]}
      advanceFilters={[
        { name: "supplier_id", label: "Supplier", type: "select", optionsResource: "suppliers", optionLabelKey: "first_name" },
        {
          name: "order_status",
          label: "Order Status",
          type: "select",
          options: [
            { value: "pending", label: "Pending" },
            { value: "delivered", label: "Delivered" },
            { value: "cancelled", label: "Cancelled" },
          ],
        },
        {
          name: "payment_status",
          label: "Payment Status",
          type: "select",
          options: [
            { value: "unpaid", label: "Unpaid" },
            { value: "paid", label: "Paid" },
          ],
        },
        { name: "date_from", label: "Order Date From", type: "date" },
        { name: "date_to", label: "Order Date To", type: "date" },
      ]}
      columns={[
        { key: "id", label: "PO #" },
        { key: "medicine_name", label: "Medicine", render: (r) => <strong>{String(r.medicine_name || `Medicine #${r.medicine_id}`)}</strong> },
        { key: "supplier_name", label: "Supplier", render: (r) => <span>{String(r.supplier_name || `Supplier #${r.supplier_id}`)}</span> },
        { key: "quantity", label: "Qty" },
        { key: "total_amount", label: "Total" },
        { key: "order_date", label: "Order Date" },
        { key: "delivery_date", label: "Delivery Date" },
        { key: "order_status", label: "Order Status", type: "badge" },
        { key: "payment_status", label: "Payment", type: "badge" },
      ]}
      fields={[
        { name: "medicine_id", label: "Medicine", type: "select", optionsResource: "medicines", required: true, col: "col-md-6" },
        { name: "supplier_id", label: "Supplier", type: "select", optionsResource: "suppliers", optionLabelKey: "first_name", required: true, col: "col-md-6" },
        { name: "quantity", label: "Quantity", type: "number", required: true, defaultValue: 50, col: "col-md-4" },
        { name: "total_amount", label: "Total Amount", type: "number", col: "col-md-4" },
        {
          name: "pharma_id",
          label: "Pharmacist",
          type: "select",
          optionsResource: "pharma",
          col: "col-md-4",
          helpText: "Leave blank to assign automatically to your Clinic Pharmacy.",
        },
        { name: "order_date", label: "Order Date", type: "date", required: true, col: "col-md-6", defaultValue: new Date().toISOString().slice(0, 10) },
        { name: "delivery_date", label: "Expected Delivery", type: "date", col: "col-md-6" },
        {
          name: "order_status",
          label: "Order Status",
          type: "select",
          col: "col-md-6",
          defaultValue: "pending",
          options: [
            { value: "pending", label: "Pending" },
            { value: "delivered", label: "Delivered" },
            { value: "cancelled", label: "Cancelled" },
          ],
        },
        {
          name: "payment_status",
          label: "Payment Status",
          type: "select",
          col: "col-md-6",
          defaultValue: "unpaid",
          options: [
            { value: "unpaid", label: "Unpaid" },
            { value: "paid", label: "Paid" },
          ],
        },
        { name: "note", label: "Purchase Order Notes", type: "textarea", col: "col-12" },
      ]}
    />
  );
}
