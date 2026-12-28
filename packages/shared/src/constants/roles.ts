export const ROLES = {
  SUPER_ADMIN: 'SUPER_ADMIN',
  OWNER: 'OWNER',
  MANAGER: 'MANAGER',
  SALES_STAFF: 'SALES_STAFF',
  INVENTORY_STAFF: 'INVENTORY_STAFF',
  PACKING_STAFF: 'PACKING_STAFF',
  CUSTOMER: 'CUSTOMER',
} as const;

export type RoleCode = (typeof ROLES)[keyof typeof ROLES];

export const PORTALS = {
  STOREFRONT: 'STOREFRONT',
  ADMIN: 'ADMIN',
  POS: 'POS',
} as const;

export type PortalCode = (typeof PORTALS)[keyof typeof PORTALS];

export const PERMISSIONS = {
  USERS_READ: 'users:read',
  USERS_MANAGE: 'users:manage',
  BRANCHES_READ: 'branches:read',
  BRANCHES_MANAGE: 'branches:manage',
  CATALOG_READ: 'catalog:read',
  CATALOG_WRITE: 'catalog:write',
  CATALOG_PRICE_UPDATE: 'catalog:price_update',
  INVENTORY_READ: 'inventory:read',
  INVENTORY_ADJUST: 'inventory:adjust',
  INVENTORY_TRANSFER: 'inventory:transfer',
  INVENTORY_ALLOW_NEGATIVE: 'inventory:allow_negative_stock',
  SUPPLIERS_MANAGE: 'suppliers:manage',
  PURCHASES_READ: 'purchases:read',
  PURCHASES_WRITE: 'purchases:write',
  PURCHASES_PAY: 'purchases:pay',
  POS_OPERATE: 'pos:operate',
  POS_DISCOUNT_OVERRIDE: 'pos:discount_override',
  POS_VOID_BILL: 'pos:void_bill',
  POS_CASH_CLOSE: 'pos:cash_close',
  ORDERS_READ: 'orders:read',
  ORDERS_PROCESS: 'orders:process',
  ORDERS_PACK: 'orders:pack',
  ORDERS_DISPATCH: 'orders:dispatch',
  ORDERS_CANCEL: 'orders:cancel',
  ORDERS_REFUND: 'orders:refund',
  FINANCE_READ: 'finance:read',
  FINANCE_WRITE: 'finance:write',
  FINANCE_VIEW_PROFIT: 'finance:view_profit',
  ANALYTICS_OWNER: 'analytics:owner',
  AUDIT_READ: 'audit:read',
} as const;

export type PermissionCode = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

const ALL_PERMISSIONS: PermissionCode[] = Object.values(PERMISSIONS);

export const ROLE_PERMISSIONS_MAP: Record<RoleCode, PermissionCode[]> = {
  SUPER_ADMIN: ALL_PERMISSIONS,
  OWNER: ALL_PERMISSIONS,
  MANAGER: [
    PERMISSIONS.USERS_READ,
    PERMISSIONS.BRANCHES_READ,
    PERMISSIONS.CATALOG_READ,
    PERMISSIONS.CATALOG_WRITE,
    PERMISSIONS.CATALOG_PRICE_UPDATE,
    PERMISSIONS.INVENTORY_READ,
    PERMISSIONS.INVENTORY_ADJUST,
    PERMISSIONS.INVENTORY_TRANSFER,
    PERMISSIONS.SUPPLIERS_MANAGE,
    PERMISSIONS.PURCHASES_READ,
    PERMISSIONS.PURCHASES_WRITE,
    PERMISSIONS.PURCHASES_PAY,
    PERMISSIONS.POS_OPERATE,
    PERMISSIONS.POS_DISCOUNT_OVERRIDE,
    PERMISSIONS.POS_VOID_BILL,
    PERMISSIONS.POS_CASH_CLOSE,
    PERMISSIONS.ORDERS_READ,
    PERMISSIONS.ORDERS_PROCESS,
    PERMISSIONS.ORDERS_PACK,
    PERMISSIONS.ORDERS_DISPATCH,
    PERMISSIONS.ORDERS_CANCEL,
    PERMISSIONS.ORDERS_REFUND,
    PERMISSIONS.FINANCE_READ,
    PERMISSIONS.FINANCE_WRITE,
  ],
  SALES_STAFF: [
    PERMISSIONS.CATALOG_READ,
    PERMISSIONS.INVENTORY_READ,
    PERMISSIONS.POS_OPERATE,
    PERMISSIONS.POS_CASH_CLOSE,
    PERMISSIONS.ORDERS_READ,
  ],
  INVENTORY_STAFF: [
    PERMISSIONS.CATALOG_READ,
    PERMISSIONS.CATALOG_WRITE,
    PERMISSIONS.INVENTORY_READ,
    PERMISSIONS.INVENTORY_ADJUST,
    PERMISSIONS.INVENTORY_TRANSFER,
    PERMISSIONS.PURCHASES_READ,
    PERMISSIONS.PURCHASES_WRITE,
  ],
  PACKING_STAFF: [
    PERMISSIONS.CATALOG_READ,
    PERMISSIONS.INVENTORY_READ,
    PERMISSIONS.ORDERS_READ,
    PERMISSIONS.ORDERS_PACK,
    PERMISSIONS.ORDERS_DISPATCH,
  ],
  CUSTOMER: [],
};

export function canViewPurchaseCost(
  permissions: readonly string[] = [],
  roles: ReadonlyArray<{ roleCode: string }> = [],
): boolean {
  if (roles.some((r) => r.roleCode === ROLES.SUPER_ADMIN || r.roleCode === ROLES.OWNER)) {
    return true;
  }
  return (
    permissions.includes(PERMISSIONS.PURCHASES_READ) ||
    permissions.includes(PERMISSIONS.FINANCE_VIEW_PROFIT) ||
    permissions.includes(PERMISSIONS.CATALOG_WRITE)
  );
}
