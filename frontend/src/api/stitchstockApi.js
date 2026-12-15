import { apiRequest } from './client'

export const stitchstockApi = {
  // System
  getHealth: () => apiRequest('/health'),

  // Auth & Users
  login: (username, password) =>
    apiRequest('/auth/login', { method: 'POST', body: { username, password } }),
  getMe: () => apiRequest('/auth/me'),
  changePassword: (currentPassword, newPassword) =>
    apiRequest('/auth/change-password', {
      method: 'POST',
      body: { current_password: currentPassword, new_password: newPassword },
    }),
  getUsers: () => apiRequest('/users/'),
  createUser: (payload) => apiRequest('/users/', { method: 'POST', body: payload }),
  updateUser: (id, payload) =>
    apiRequest(`/users/${id}`, { method: 'PUT', body: payload }),

  // Categories
  getCategories: (activeOnly = false) =>
    apiRequest('/categories/', { params: { active_only: activeOnly } }),
  createCategory: (payload) =>
    apiRequest('/categories/', { method: 'POST', body: payload }),
  updateCategory: (id, payload) =>
    apiRequest(`/categories/${id}`, { method: 'PUT', body: payload }),
  deleteCategory: (id) =>
    apiRequest(`/categories/${id}`, { method: 'DELETE' }),

  // Units
  getUnits: (activeOnly = false) =>
    apiRequest('/units/', { params: { active_only: activeOnly } }),
  createUnit: (payload) =>
    apiRequest('/units/', { method: 'POST', body: payload }),
  updateUnit: (id, payload) =>
    apiRequest(`/units/${id}`, { method: 'PUT', body: payload }),
  deleteUnit: (id) =>
    apiRequest(`/units/${id}`, { method: 'DELETE' }),

  // Suppliers
  getSuppliers: ({ search, activeOnly = false, limit = 200 } = {}) =>
    apiRequest('/suppliers/', {
      params: { search, active_only: activeOnly, limit },
    }),
  getSupplier: (id) => apiRequest(`/suppliers/${id}`),
  createSupplier: (payload) =>
    apiRequest('/suppliers/', { method: 'POST', body: payload }),
  updateSupplier: (id, payload) =>
    apiRequest(`/suppliers/${id}`, { method: 'PUT', body: payload }),
  deleteSupplier: (id) =>
    apiRequest(`/suppliers/${id}`, { method: 'DELETE' }),

  // Products, Variants & Packaging
  getProducts: ({
    search,
    categoryId,
    supplierId,
    activeOnly = false,
    limit = 200,
  } = {}) =>
    apiRequest('/products/', {
      params: {
        search,
        category_id: categoryId,
        supplier_id: supplierId,
        active_only: activeOnly,
        limit,
      },
    }),
  getProduct: (id) => apiRequest(`/products/${id}`),
  createProduct: (payload) =>
    apiRequest('/products/', { method: 'POST', body: payload }),
  updateProduct: (id, payload) =>
    apiRequest(`/products/${id}`, { method: 'PUT', body: payload }),
  deleteProduct: (id) =>
    apiRequest(`/products/${id}`, { method: 'DELETE' }),
  addVariant: (productId, payload) =>
    apiRequest(`/products/${productId}/variants`, {
      method: 'POST',
      body: payload,
    }),
  updateVariant: (variantId, payload) =>
    apiRequest(`/products/variants/${variantId}`, {
      method: 'PUT',
      body: payload,
    }),
  addPackaging: (variantId, payload) =>
    apiRequest(`/products/variants/${variantId}/packaging`, {
      method: 'POST',
      body: payload,
    }),

  // Inventory & Stock Movements
  getInventory: ({
    search,
    categoryId,
    supplierId,
    lowStockOnly = false,
    activeOnly = true,
    limit = 200,
  } = {}) =>
    apiRequest('/inventory/', {
      params: {
        search,
        category_id: categoryId,
        supplier_id: supplierId,
        low_stock_only: lowStockOnly,
        active_only: activeOnly,
        limit,
      },
    }),
  getLowStock: ({ categoryId, supplierId, limit = 100 } = {}) =>
    apiRequest('/inventory/low-stock', {
      params: { category_id: categoryId, supplier_id: supplierId, limit },
    }),
  getTransactions: ({
    variantId,
    supplierId,
    transactionType,
    limit = 100,
  } = {}) =>
    apiRequest('/inventory/transactions', {
      params: {
        variant_id: variantId,
        supplier_id: supplierId,
        transaction_type: transactionType,
        limit,
      },
    }),
  stockIn: (payload) =>
    apiRequest('/inventory/stock-in', { method: 'POST', body: payload }),
  stockOut: (payload) =>
    apiRequest('/inventory/stock-out', { method: 'POST', body: payload }),
  adjustStock: (payload) =>
    apiRequest('/inventory/adjust', { method: 'POST', body: payload }),
  updateMinStock: (variantId, minStockLevel) =>
    apiRequest(`/inventory/${variantId}/threshold`, {
      method: 'PUT',
      body: { min_stock_level: minStockLevel },
    }),
}
