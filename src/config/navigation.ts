import React from 'react';
import {
  AlertOctagon,
  BarChart3,
  Boxes,
  CalendarDays,
  ClipboardList,
  Factory,
  History,
  Home,
  Package,
  RefreshCcw,
  ScanLine,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Truck,
  Users,
  Warehouse,
} from 'lucide-react';
import type { RoleId } from '../types/domain';

export interface RoleNavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const PRIMARY_SWITCHABLE_ROLES: { id: RoleId; label: string }[] = [
  { id: 'super_admin', label: 'Super Admin' },
  { id: 'production_manager', label: 'Production Manager' },
  { id: 'procurement_manager', label: 'Procurement Manager' },
  { id: 'quality_manager', label: 'QC Manager' },
  { id: 'warehouse_manager', label: 'Warehouse Manager' },
  { id: 'dispatch_manager', label: 'Dispatch Manager' },
];

export const ROLE_NAVIGATION: Record<RoleId, RoleNavItem[]> = {
  super_admin: [
    { to: '/', label: 'Dashboard', icon: Home },
    { to: '/demand-planning', label: 'Demand & Planning', icon: CalendarDays },
    { to: '/procurement', label: 'Procurement', icon: ShoppingCart },
    { to: '/manufacturing', label: 'Manufacturing', icon: Factory },
    { to: '/quality-control', label: 'Quality Control', icon: ShieldCheck },
    { to: '/storage', label: 'Storage', icon: Warehouse },
    { to: '/dispatch', label: 'Dispatch', icon: Truck },
    { to: '/reports', label: 'Reports', icon: BarChart3 },
    { to: '/users', label: 'User Management', icon: Users },
    { to: '/settings', label: 'Settings', icon: Settings },
  ],
  production_manager: [
    { to: '/', label: 'Dashboard', icon: Home },
    { to: '/demand-planning', label: 'Demand & Planning', icon: CalendarDays },
    { to: '/manufacturing', label: 'Manufacturing', icon: Factory },
    { to: '/production-tracking', label: 'Production Tracking', icon: ScanLine },
    { to: '/reports', label: 'Reports', icon: BarChart3 },
  ],
  procurement_manager: [
    { to: '/', label: 'Dashboard', icon: Home },
    { to: '/raw-materials', label: 'Raw Materials', icon: Package },
    { to: '/suppliers', label: 'Suppliers', icon: Users },
    { to: '/purchase-orders', label: 'Purchase Orders', icon: ClipboardList },
    { to: '/reports', label: 'Reports', icon: BarChart3 },
  ],
  quality_manager: [
    { to: '/', label: 'Dashboard', icon: Home },
    { to: '/quality-control', label: 'Quality Control', icon: ShieldCheck },
    { to: '/defect-reports', label: 'Defect Reports', icon: AlertOctagon },
    { to: '/rework-management', label: 'Rework Management', icon: RefreshCcw },
    { to: '/reports', label: 'Reports', icon: BarChart3 },
  ],
  warehouse_manager: [
    { to: '/', label: 'Dashboard', icon: Home },
    { to: '/storage', label: 'Storage', icon: Warehouse },
    { to: '/inventory', label: 'Inventory', icon: Boxes },
    { to: '/reports', label: 'Reports', icon: BarChart3 },
  ],
  dispatch_manager: [
    { to: '/', label: 'Dashboard', icon: Home },
    { to: '/dispatch', label: 'Dispatch', icon: Truck },
    { to: '/delivery-history', label: 'Delivery History', icon: History },
    { to: '/reports', label: 'Reports', icon: BarChart3 },
  ],
  // Clean fallbacks for secondary floor roles
  production_supervisor: [
    { to: '/', label: 'Dashboard', icon: Home },
    { to: '/manufacturing', label: 'Manufacturing', icon: Factory },
    { to: '/production-tracking', label: 'Production Tracking', icon: ScanLine },
  ],
  factory_operator: [
    { to: '/', label: 'Dashboard', icon: Home },
    { to: '/manufacturing', label: 'Manufacturing', icon: Factory },
    { to: '/production-tracking', label: 'Production Tracking', icon: ScanLine },
  ],
  qc_inspector: [
    { to: '/', label: 'Dashboard', icon: Home },
    { to: '/quality-control', label: 'Quality Control', icon: ShieldCheck },
    { to: '/defect-reports', label: 'Defect Reports', icon: AlertOctagon },
  ],
  management_viewer: [
    { to: '/', label: 'Dashboard', icon: Home },
    { to: '/demand-planning', label: 'Demand & Planning', icon: CalendarDays },
    { to: '/manufacturing', label: 'Manufacturing', icon: Factory },
    { to: '/quality-control', label: 'Quality Control', icon: ShieldCheck },
    { to: '/dispatch', label: 'Dispatch', icon: Truck },
    { to: '/reports', label: 'Reports', icon: BarChart3 },
  ],
};

export const ROUTE_TITLES: Record<string, string> = {
  '/': 'Dashboard',
  '/demand-planning': 'Demand & Planning',
  '/procurement': 'Procurement',
  '/raw-materials': 'Raw Materials',
  '/suppliers': 'Suppliers',
  '/purchase-orders': 'Purchase Orders',
  '/manufacturing': 'Manufacturing',
  '/production-tracking': 'Production Tracking',
  '/quality-control': 'Quality Control',
  '/defect-reports': 'Defect Reports',
  '/rework-management': 'Rework Management',
  '/storage': 'Storage',
  '/inventory': 'Inventory',
  '/dispatch': 'Dispatch',
  '/delivery-history': 'Delivery History',
  '/reports': 'Reports',
  '/users': 'User Management',
  '/settings': 'Settings',
};

export function getNavForRole(roleId: RoleId): RoleNavItem[] {
  return ROLE_NAVIGATION[roleId] || ROLE_NAVIGATION.super_admin;
}

export function isRouteAllowedForRole(roleId: RoleId, pathname: string): boolean {
  const allowed = getNavForRole(roleId);
  return allowed.some((item) => item.to === pathname);
}

export function getRoleDisplayLabel(roleId: RoleId): string {
  const found = PRIMARY_SWITCHABLE_ROLES.find((r) => r.id === roleId);
  if (found) return found.label;
  return roleId
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}
