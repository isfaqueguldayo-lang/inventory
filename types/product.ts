export interface Category {
    id: string;
    name: string;
    description?: string | null;
    parentId?: string | null;
}

export interface Supplier {
    id: string;
    name: string;
    email?: string | null;
    phone?: string | null;
    company?: string | null;
}

export interface Warehouse {
    id: string;
    name: string;
    location?: string | null;
    isActive?: boolean | null;
}

export interface Product {
    id: string;
    name: string;
    sku: string;
    barcode?: string | null;
    categoryId?: string | null;
    supplierId?: string | null;
    supplierName?: string | null;
    purchasePrice: number;
    sellingPrice: number;
    stockQuantity: number;
    minimumStock: number;
    description?: string | null;
    imageUrl?: string | null;
    warehouseId?: string | null;
    isActive: boolean;
    createdAt?: Date | string | null;
    updatedAt?: Date | string | null;
    category?: Category | null;
    supplier?: Supplier | null;
    warehouse?: Warehouse | null;
    warehouseStocks?: { warehouseId: string; quantity: number; warehouse: Warehouse }[];
}
