import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Building2,
  Code2,
  Plus,
  RotateCcw,
  ShieldCheck,
  Users,
} from 'lucide-react';
import type {
  AuditLog,
  CompanySettings,
  DefectCategory,
  Department,
  Machine,
  Product,
  RoleDefinition,
  UserAccount,
  Warehouse,
} from '../../types/domain';
import { apiRequest } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { DataTable } from '../../components/ui/DataTable';
import { Modal } from '../../components/ui/Modal';
import { PageHeader } from '../../components/ui/ErpPrimitives';
import {
  FormField,
  PrimaryButton,
  SearchField,
  SecondaryButton,
  SubTabBar,
  inputCls,
} from '../../components/ui/FormControls';

export type SettingsTabKey = 'company' | 'users' | 'manufacturing' | 'quality' | 'inventory' | 'audit';

interface SettingsPayload {
  company: CompanySettings;
  roles: RoleDefinition[];
  users: UserAccount[];
  departments: Department[];
  machines: Machine[];
  products: Product[];
  defects: DefectCategory[];
  warehouses: Warehouse[];
  auditLogs: AuditLog[];
}

export function SettingsPage({
  defaultTab,
  title,
  description,
  usersOnly = false,
}: {
  defaultTab?: SettingsTabKey;
  title?: string;
  description?: string;
  usersOnly?: boolean;
}) {
  const { can, pushToast, refreshTick, triggerRefresh } = useApp();
  const [searchParams] = useSearchParams();
  const resolvedInitial: SettingsTabKey =
    defaultTab || (searchParams.get('tab') as SettingsTabKey) || 'company';

  const [tab, setTab] = useState<SettingsTabKey>(resolvedInitial);
  const [data, setData] = useState<SettingsPayload | null>(null);
  const [companyForm, setCompanyForm] = useState<CompanySettings | null>(null);

  const [userSearch, setUserSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');

  const [userOpen, setUserOpen] = useState(false);
  const [userForm, setUserForm] = useState({
    name: '',
    email: '',
    department: 'Molding',
    roleId: 'qc_inspector',
  });

  const [defectOpen, setDefectOpen] = useState(false);
  const [defectForm, setDefectForm] = useState({
    code: '',
    name: '',
    defaultStage: 'Welding',
    description: '',
  });

  useEffect(() => {
    setTab(usersOnly ? 'users' : defaultTab || 'company');
  }, [defaultTab, usersOnly]);

  const load = async () => {
    try {
      const res = await apiRequest<SettingsPayload>('/settings');
      setData(res.data);
      setCompanyForm(res.data.company);
    } catch (err) {
      pushToast({
        title: 'Unable to load settings',
        description: err instanceof Error ? err.message : undefined,
        type: 'error',
      });
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshTick]);

  const handleSaveCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyForm) return;
    try {
      const res = await apiRequest<CompanySettings>('/settings/company', {
        method: 'PUT',
        body: JSON.stringify(companyForm),
      });
      pushToast({ title: res.message, type: 'success' });
      triggerRefresh();
    } catch (err) {
      pushToast({
        title: 'Update failed',
        description: err instanceof Error ? err.message : undefined,
        type: 'error',
      });
    }
  };

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest('/settings/users', {
        method: 'POST',
        body: JSON.stringify(userForm),
      });
      pushToast({ title: res.message, type: 'success' });
      setUserOpen(false);
      setUserForm({ name: '', email: '', department: 'Molding', roleId: 'qc_inspector' });
      triggerRefresh();
    } catch (err) {
      pushToast({
        title: 'Error adding user',
        description: err instanceof Error ? err.message : undefined,
        type: 'error',
      });
    }
  };

  const handleAddDefect = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest('/settings/defects', {
        method: 'POST',
        body: JSON.stringify(defectForm),
      });
      pushToast({ title: res.message, type: 'success' });
      setDefectOpen(false);
      setDefectForm({ code: '', name: '', defaultStage: 'Welding', description: '' });
      triggerRefresh();
    } catch (err) {
      pushToast({
        title: 'Error adding defect',
        description: err instanceof Error ? err.message : undefined,
        type: 'error',
      });
    }
  };

  const handleResetDemo = async () => {
    try {
      const res = await apiRequest('/settings/reset-demo', { method: 'POST' });
      pushToast({ title: res.message, type: 'info' });
      triggerRefresh();
    } catch (err) {
      pushToast({
        title: 'Reset blocked',
        description: err instanceof Error ? err.message : undefined,
        type: 'error',
      });
    }
  };

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return (data?.users || []).filter((u) => {
      if (roleFilter !== 'all' && u.roleId !== roleFilter) return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.employeeCode.toLowerCase().includes(q) ||
        u.department.toLowerCase().includes(q)
      );
    });
  }, [data?.users, userSearch, roleFilter]);

  return (
    <div className="space-y-4">
      <PageHeader
        title={title || (usersOnly ? 'User Management' : 'Settings')}
        description={
          description ||
          (usersOnly
            ? 'Manage factory accounts, department assignments, and role-based access permissions.'
            : 'Configure company profile, manufacturing workflows, defects, warehouses, and audit trail.')
        }
        actions={
          usersOnly ? (
            can('settings:manage') ? (
              <PrimaryButton onClick={() => setUserOpen(true)}>
                <Plus className="w-4 h-4" /> Add User
              </PrimaryButton>
            ) : undefined
          ) : (
            <>
              <a
                href="/api/v1/openapi.json"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-[9px] border border-[#DFD2CC] bg-white hover:bg-[#FFF6F0] text-[#650B1B] text-[12.5px] font-medium px-3 py-2"
              >
                <Code2 className="w-4 h-4" /> OpenAPI Spec
              </a>
              {can('settings:manage') && (
                <SecondaryButton onClick={() => void handleResetDemo()}>
                  <RotateCcw className="w-4 h-4" /> Reset Sample Data
                </SecondaryButton>
              )}
            </>
          )
        }
      />

      {!usersOnly && (
        <SubTabBar<SettingsTabKey>
          tabs={[
            { key: 'company', label: 'Company & System' },
            { key: 'users', label: 'Users & Roles', count: data?.users.length || 0 },
            { key: 'manufacturing', label: 'Manufacturing Config' },
            { key: 'quality', label: 'Quality Config' },
            { key: 'inventory', label: 'Inventory Config' },
            { key: 'audit', label: 'Audit Logs', count: data?.auditLogs.length || 0 },
          ]}
          active={tab}
          onChange={setTab}
        />
      )}

      {tab === 'company' && companyForm && !usersOnly && (
        <form onSubmit={(e) => void handleSaveCompany(e)} className="space-y-4 w-full">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Left: Company Profile */}
            <div className="lg:col-span-7 erp-card p-6 space-y-4">
              <div className="flex items-center gap-2 pb-3 border-b border-[#F2EAE5]">
                <Building2 className="w-5 h-5 text-[#8F1025]" />
                <div>
                  <h3 className="text-[16px] font-semibold text-[#202124]">Company Profile</h3>
                  <p className="text-[12px] text-[#6B7280]">
                    Core plant details displayed on purchase orders, dispatches, and QR labels.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField label="Company Name" required>
                  <input
                    value={companyForm.companyName}
                    onChange={(e) =>
                      setCompanyForm({ ...companyForm, companyName: e.target.value })
                    }
                    className={inputCls}
                  />
                </FormField>
                <FormField label="Plant Name" required>
                  <input
                    value={companyForm.plantName}
                    onChange={(e) => setCompanyForm({ ...companyForm, plantName: e.target.value })}
                    className={inputCls}
                  />
                </FormField>
                <FormField label="Contact Email">
                  <input
                    value={companyForm.email}
                    onChange={(e) => setCompanyForm({ ...companyForm, email: e.target.value })}
                    className={inputCls}
                  />
                </FormField>
                <FormField label="Contact Phone">
                  <input
                    value={companyForm.phone}
                    onChange={(e) => setCompanyForm({ ...companyForm, phone: e.target.value })}
                    className={inputCls}
                  />
                </FormField>
                <FormField label="QR Identifier Prefix">
                  <input
                    value={companyForm.qrPrefix}
                    onChange={(e) => setCompanyForm({ ...companyForm, qrPrefix: e.target.value })}
                    className={inputCls}
                  />
                </FormField>
                <FormField label="Audit Retention (Days)">
                  <input
                    type="number"
                    min={30}
                    max={3650}
                    value={companyForm.auditRetentionDays}
                    onChange={(e) =>
                      setCompanyForm({
                        ...companyForm,
                        auditRetentionDays: Number(e.target.value),
                      })
                    }
                    className={inputCls}
                  />
                </FormField>
              </div>

              <FormField label="Factory Address">
                <textarea
                  rows={2}
                  value={companyForm.address}
                  onChange={(e) => setCompanyForm({ ...companyForm, address: e.target.value })}
                  className={inputCls}
                />
              </FormField>

              {can('settings:manage') && (
                <div className="pt-2 border-t border-[#F2EAE5] flex justify-end">
                  <PrimaryButton type="submit">Save Company Settings</PrimaryButton>
                </div>
              )}
            </div>

            {/* Right: Governance Policy & Plant Snapshot */}
            <div className="lg:col-span-5 space-y-4">
              <div className="erp-card p-6 space-y-3.5">
                <div className="flex items-center gap-2 pb-3 border-b border-[#F2EAE5]">
                  <ShieldCheck className="w-5 h-5 text-[#8F1025]" />
                  <div>
                    <h3 className="text-[16px] font-semibold text-[#202124]">Governance Policy</h3>
                    <p className="text-[12px] text-[#6B7280]">
                      Enforced controls across planning, quality, and dispatch workflows.
                    </p>
                  </div>
                </div>

                <label className="flex items-start gap-3 p-3 rounded-xl border border-[#EDE5E0] bg-[#FCF7F3] hover:bg-[#FFF5EE] cursor-pointer transition-colors">
                  <input
                    type="checkbox"
                    className="mt-0.5 accent-[#8F1025]"
                    checked={companyForm.requireFinalQcApproval}
                    onChange={(e) =>
                      setCompanyForm({ ...companyForm, requireFinalQcApproval: e.target.checked })
                    }
                  />
                  <div>
                    <div className="text-[13px] font-medium text-[#202124]">
                      Mandatory Final QC Gate
                    </div>
                    <div className="text-[11.5px] text-[#6B7280]">
                      Require Final QC approval before any dispatch can be authorized.
                    </div>
                  </div>
                </label>

                <label className="flex items-start gap-3 p-3 rounded-xl border border-[#EDE5E0] bg-[#FCF7F3] hover:bg-[#FFF5EE] cursor-pointer transition-colors">
                  <input
                    type="checkbox"
                    className="mt-0.5 accent-[#8F1025]"
                    checked={companyForm.autoReserveMaterials}
                    onChange={(e) =>
                      setCompanyForm({ ...companyForm, autoReserveMaterials: e.target.checked })
                    }
                  />
                  <div>
                    <div className="text-[13px] font-medium text-[#202124]">
                      Auto-Reserve Material Lots
                    </div>
                    <div className="text-[11.5px] text-[#6B7280]">
                      Automatically reserve raw material lots on approved production plans.
                    </div>
                  </div>
                </label>

                <label className="flex items-start gap-3 p-3 rounded-xl border border-[#EDE5E0] bg-[#FCF7F3] hover:bg-[#FFF5EE] cursor-pointer transition-colors">
                  <input
                    type="checkbox"
                    className="mt-0.5 accent-[#8F1025]"
                    checked={companyForm.allowNegativeStock}
                    onChange={(e) =>
                      setCompanyForm({ ...companyForm, allowNegativeStock: e.target.checked })
                    }
                  />
                  <div>
                    <div className="text-[13px] font-medium text-[#202124]">
                      Allow Negative Stock Balances
                    </div>
                    <div className="text-[11.5px] text-[#6B7280]">
                      Not recommended — permits consumption beyond tracked inventory.
                    </div>
                  </div>
                </label>
              </div>

              <div className="erp-card p-6 space-y-3">
                <h3 className="text-[14.5px] font-semibold text-[#202124]">
                  Configured Plant Master Data
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3 gap-2.5">
                  {[
                    { label: 'Users', value: data?.users.length ?? 0 },
                    { label: 'Roles', value: data?.roles.length ?? 0 },
                    { label: 'Products', value: data?.products.length ?? 0 },
                    { label: 'Machines', value: data?.machines.length ?? 0 },
                    { label: 'Warehouses', value: data?.warehouses.length ?? 0 },
                    { label: 'Defect Codes', value: data?.defects.length ?? 0 },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="rounded-xl border border-[#EDE5E0] bg-[#FFFDFB] px-3 py-2.5"
                    >
                      <div className="text-[11px] text-[#6B7280]">{item.label}</div>
                      <div className="text-[18px] font-semibold text-[#650B1B] tabular-nums leading-tight mt-0.5">
                        {item.value}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </form>
      )}

      {(tab === 'users' || usersOnly) && (
        <div className="space-y-4">
          <div className="erp-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Users className="w-5 h-5 text-[#8F1025]" />
                <h3 className="text-[16px] font-semibold text-[#202124]">Authorized Factory Users</h3>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <SearchField
                  value={userSearch}
                  onChange={setUserSearch}
                  placeholder="Search user, email, dept..."
                  className="w-56"
                />
                <select
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value)}
                  className="rounded-[8px] border border-[#E6DCD7] bg-[#FFFDFB] px-3 py-2 text-[12.5px] text-[#374151]"
                >
                  <option value="all">All Roles</option>
                  {(data?.roles || []).map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
                {!usersOnly && can('settings:manage') && (
                  <PrimaryButton onClick={() => setUserOpen(true)}>
                    <Plus className="w-4 h-4" /> Add User
                  </PrimaryButton>
                )}
              </div>
            </div>
            <DataTable
              data={filteredUsers}
              keyExtractor={(u) => u.id}
              columns={[
                {
                  key: 'code',
                  header: 'Emp ID',
                  render: (u) => <span className="font-mono text-[12px]">{u.employeeCode}</span>,
                },
                {
                  key: 'name',
                  header: 'Name',
                  render: (u) => <span className="font-semibold">{u.name}</span>,
                },
                { key: 'email', header: 'Email', render: (u) => u.email },
                { key: 'dept', header: 'Department', render: (u) => u.department },
                {
                  key: 'role',
                  header: 'Role',
                  render: (u) => (
                    <span className="capitalize">{u.roleId.replace(/_/g, ' ')}</span>
                  ),
                },
                {
                  key: 'status',
                  header: 'Status',
                  render: (u) => <StatusBadge status={u.active ? 'Active' : 'Inactive'} compact />,
                },
              ]}
            />
          </div>

          <div className="erp-card p-5 space-y-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#8F1025]" />
              <h3 className="text-[16px] font-semibold text-[#202124]">
                10-Role Access Control Matrix
              </h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {(data?.roles || []).map((r) => (
                <div key={r.id} className="rounded-xl border border-[#EDE5E0] bg-[#FCF7F3] p-3.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[13.5px] text-[#650B1B]">{r.name}</span>
                    <span className="text-[11px] text-[#6B7280]">
                      {r.permissions.length} permissions
                    </span>
                  </div>
                  <p className="text-[11.5px] text-[#6B7280] mt-1">{r.description}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'manufacturing' && !usersOnly && (
        <div className="space-y-4">
          <div className="erp-card p-5">
            <h3 className="text-[16px] font-semibold text-[#202124] mb-3">
              Product Workflow Templates
            </h3>
            <DataTable
              data={data?.products || []}
              keyExtractor={(p) => p.id}
              columns={[
                {
                  key: 'code',
                  header: 'Code',
                  render: (p) => (
                    <span className="font-mono font-semibold text-[12px]">{p.code}</span>
                  ),
                },
                { key: 'name', header: 'Product', render: (p) => p.name },
                {
                  key: 'type',
                  header: 'Type',
                  render: (p) => (p.type === 'assembly' ? 'Assembly Based' : 'Direct Finished'),
                },
                { key: 'ver', header: 'Workflow Version', render: (p) => p.workflowVersion },
                {
                  key: 'stages',
                  header: 'Configured Stages',
                  render: (p) => p.stages.join(' → '),
                },
              ]}
            />
          </div>

          <div className="erp-card p-5">
            <h3 className="text-[16px] font-semibold text-[#202124] mb-3">Departments & Machines</h3>
            <DataTable
              data={data?.machines || []}
              keyExtractor={(m) => m.id}
              columns={[
                {
                  key: 'code',
                  header: 'Machine ID',
                  render: (m) => (
                    <span className="font-mono font-semibold text-[12px]">{m.code}</span>
                  ),
                },
                { key: 'name', header: 'Machine Name', render: (m) => m.name },
                { key: 'stage', header: 'Stage', render: (m) => m.stage },
                { key: 'dept', header: 'Department', render: (m) => m.department },
                {
                  key: 'st',
                  header: 'Status',
                  render: (m) => <StatusBadge status={m.status} compact />,
                },
              ]}
            />
          </div>
        </div>
      )}

      {tab === 'quality' && !usersOnly && (
        <div className="erp-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-[16px] font-semibold text-[#202124]">
              Configured Defect Categories
            </h3>
            {can('settings:manage') && (
              <PrimaryButton onClick={() => setDefectOpen(true)}>
                <Plus className="w-4 h-4" /> Add Category
              </PrimaryButton>
            )}
          </div>
          <DataTable
            data={data?.defects || []}
            keyExtractor={(d) => d.id}
            columns={[
              {
                key: 'code',
                header: 'Code',
                render: (d) => <span className="font-mono font-semibold">{d.code}</span>,
              },
              { key: 'name', header: 'Name', render: (d) => d.name },
              { key: 'stage', header: 'Default Stage', render: (d) => d.defaultStage },
              { key: 'desc', header: 'Description', render: (d) => d.description },
            ]}
          />
        </div>
      )}

      {tab === 'inventory' && !usersOnly && (
        <div className="erp-card p-5 space-y-3">
          <h3 className="text-[16px] font-semibold text-[#202124]">Warehouses & Rack Locations</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(data?.warehouses || []).map((w) => (
              <div key={w.id} className="rounded-xl border border-[#EDE5E0] bg-[#FCF7F3] p-4">
                <div className="font-semibold text-[14px] text-[#650B1B]">
                  {w.name} ({w.code})
                </div>
                <div className="text-[12px] text-[#6B7280] mt-0.5">{w.location}</div>
                <div className="mt-2 text-[12px] text-[#374151]">
                  <strong>Racks:</strong> {w.racks.join(' · ')}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'audit' && !usersOnly && (
        <div className="erp-card p-5">
          <h3 className="text-[16px] font-semibold text-[#202124] mb-3">
            Immutable System Audit Trail
          </h3>
          <DataTable
            data={data?.auditLogs || []}
            keyExtractor={(a) => a.id}
            pageSize={10}
            columns={[
              {
                key: 'time',
                header: 'Timestamp',
                render: (a) => (
                  <span className="tabular-nums text-[11.5px]">
                    {new Date(a.timestamp).toLocaleString()}
                  </span>
                ),
              },
              {
                key: 'actor',
                header: 'Actor',
                render: (a) => `${a.actor} (${a.role.replace(/_/g, ' ')})`,
              },
              { key: 'mod', header: 'Module', render: (a) => a.module },
              {
                key: 'act',
                header: 'Action',
                render: (a) => (
                  <span className="font-mono text-[11px] text-[#650B1B]">{a.action}</span>
                ),
              },
              { key: 'sum', header: 'Summary', render: (a) => a.summary },
            ]}
          />
        </div>
      )}

      {/* Add User Modal */}
      <Modal open={userOpen} onClose={() => setUserOpen(false)} title="Add Factory User" size="md">
        <form onSubmit={(e) => void handleAddUser(e)} className="space-y-3.5">
          <FormField label="Full Name" required>
            <input
              required
              value={userForm.name}
              onChange={(e) => setUserForm({ ...userForm, name: e.target.value })}
              className={inputCls}
            />
          </FormField>
          <FormField label="Email" required>
            <input
              type="email"
              required
              value={userForm.email}
              onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
              className={inputCls}
            />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Department" required>
              <input
                required
                value={userForm.department}
                onChange={(e) => setUserForm({ ...userForm, department: e.target.value })}
                className={inputCls}
              />
            </FormField>
            <FormField label="Role" required>
              <select
                value={userForm.roleId}
                onChange={(e) => setUserForm({ ...userForm, roleId: e.target.value })}
                className={inputCls}
              >
                {(data?.roles || []).map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </FormField>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-[#F2EAE5]">
            <SecondaryButton type="button" onClick={() => setUserOpen(false)}>
              Cancel
            </SecondaryButton>
            <PrimaryButton type="submit">Create User</PrimaryButton>
          </div>
        </form>
      </Modal>

      {/* Add Defect Category Modal */}
      <Modal
        open={defectOpen}
        onClose={() => setDefectOpen(false)}
        title="Add Defect Category"
        size="md"
      >
        <form onSubmit={(e) => void handleAddDefect(e)} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Code" required>
              <input
                required
                value={defectForm.code}
                onChange={(e) => setDefectForm({ ...defectForm, code: e.target.value })}
                placeholder="DEF-CLR"
                className={inputCls}
              />
            </FormField>
            <FormField label="Default Stage" required>
              <select
                value={defectForm.defaultStage}
                onChange={(e) => setDefectForm({ ...defectForm, defaultStage: e.target.value })}
                className={inputCls}
              >
                <option value="Molding">Molding</option>
                <option value="Pre-Assembly">Pre-Assembly</option>
                <option value="Welding">Welding</option>
                <option value="Printing">Printing</option>
                <option value="Unknown">Unknown</option>
              </select>
            </FormField>
          </div>
          <FormField label="Category Name" required>
            <input
              required
              value={defectForm.name}
              onChange={(e) => setDefectForm({ ...defectForm, name: e.target.value })}
              className={inputCls}
            />
          </FormField>
          <FormField label="Description">
            <input
              value={defectForm.description}
              onChange={(e) => setDefectForm({ ...defectForm, description: e.target.value })}
              className={inputCls}
            />
          </FormField>
          <div className="flex justify-end gap-2 pt-2 border-t border-[#F2EAE5]">
            <SecondaryButton type="button" onClick={() => setDefectOpen(false)}>
              Cancel
            </SecondaryButton>
            <PrimaryButton type="submit">Save Category</PrimaryButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}
