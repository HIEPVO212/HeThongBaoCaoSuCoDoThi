/**
 * Quản trị hệ thống: Quản lý người dùng, phân quyền & Danh mục sự cố
 */

import React, { useState } from 'react';
import { Edit3, Plus } from 'lucide-react';
import { apiClient } from '../api/apiClient';
import { maskCitizenId, maskPhone } from '../utils/piiSecurity';
import {
  SmartDataTable,
  SmartTableColumn,
  SmartTableFilterConfig,
} from '../components/SmartDataTable';
import {
  AuditLogItem,
  IncidentCategory,
  IncidentPriority,
  UserProfile,
  UserRole,
} from '../types/system.types';

interface AdminSystemViewProps {
  users: UserProfile[];
  categories: IncidentCategory[];
  auditLogs: AuditLogItem[];
  onRefreshAdminData: (spName: string) => Promise<void>;
}

const ROLE_TEXT: Record<UserRole, string> = {
  ADMIN: 'Quản trị viên',
  OPERATOR: 'Cán bộ xử lý',
  CITIZEN: 'Người dân',
};

const PRIORITY_TEXT: Record<IncidentPriority, string> = {
  CRITICAL: 'Khẩn cấp',
  HIGH: 'Cao',
  MEDIUM: 'Trung bình',
  LOW: 'Thấp',
};

export const AdminSystemView: React.FC<AdminSystemViewProps> = ({
  users,
  categories,
  auditLogs,
  onRefreshAdminData,
}) => {
  const [activeTab, setActiveTab] = useState<'USERS' | 'CATEGORIES' | 'AUDIT'>(
    'USERS',
  );

  const [editingUser, setEditingUser] = useState<{
    userId?: number;
    fullName: string;
    email: string;
    phone: string;
    role: UserRole;
    assignedDistrict: string;
    department: string;
    isActive: boolean;
  } | null>(null);

  const [editingCategory, setEditingCategory] = useState<{
    categoryId?: number;
    code: string;
    name: string;
    description: string;
    defaultPriority: IncidentPriority;
    slaHours: number;
    colorHex: string;
    isActive: boolean;
  } | null>(null);

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    const res = await apiClient.upsertUser(editingUser);
    setEditingUser(null);
    await onRefreshAdminData(res.executedStoredProcedure);
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCategory) return;
    const res = await apiClient.upsertCategory(editingCategory);
    setEditingCategory(null);
    await onRefreshAdminData(res.executedStoredProcedure);
  };

  const userColumns: SmartTableColumn<UserProfile>[] = [
    {
      key: 'id',
      label: 'ID',
      sortable: true,
      sortValue: (u) => u.id,
      render: (u) => <span className="text-xs text-slate-500">#{u.id}</span>,
    },
    {
      key: 'fullName',
      label: 'Họ và tên & Liên hệ',
      sortable: true,
      sortValue: (u) => u.fullName,
      render: (u) => (
        <div>
          <div className="font-medium text-slate-900">{u.fullName}</div>
          <div className="text-xs text-slate-500">
            {u.email} • {maskPhone(u.phone)}
          </div>
        </div>
      ),
    },
    {
      key: 'citizenIdNumber',
      label: 'Định danh CCCD & OTP',
      sortable: true,
      sortValue: (u) => u.citizenIdNumber || '',
      render: (u) => (
        <div className="space-y-0.5">
          <div className="font-mono text-xs font-semibold text-blue-700">
            🔒 CCCD: {maskCitizenId(u.citizenIdNumber || '075201005678')}
          </div>
          <div className="flex items-center gap-1.5">
            <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-semibold">
              Đã xác thực OTP
            </span>
            {(u.spamViolationCount || 0) > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-red-50 text-red-700 border border-red-200 text-[10px] font-semibold">
                Vi phạm Spam: {u.spamViolationCount} lần
              </span>
            )}
          </div>
        </div>
      ),
    },
    {
      key: 'role',
      label: 'Vai trò',
      sortable: true,
      sortValue: (u) => u.role,
      render: (u) => {
        const badge =
          u.role === 'ADMIN'
            ? 'bg-purple-50 text-purple-700 border-purple-200'
            : u.role === 'OPERATOR'
              ? 'bg-blue-50 text-blue-700 border-blue-200'
              : 'bg-slate-100 text-slate-700 border-slate-200';
        return (
          <span
            className={`px-2.5 py-0.5 rounded text-xs font-semibold border ${badge}`}
          >
            {ROLE_TEXT[u.role] || u.role}
          </span>
        );
      },
    },
    {
      key: 'assignedDistrict',
      label: 'Khu vực & Đơn vị',
      sortable: true,
      sortValue: (u) => u.assignedDistrict || '',
      render: (u) => (
        <div>
          <span className="text-xs font-medium text-slate-800">
            {u.assignedDistrict || 'Chưa phân công'}
          </span>
          {u.department && (
            <span className="block text-xs text-slate-500">{u.department}</span>
          )}
        </div>
      ),
    },
    {
      key: 'isActive',
      label: 'Trạng thái',
      sortable: true,
      sortValue: (u) => (u.isActive ? 1 : 0),
      render: (u) => (
        <span
          className={`px-2 py-0.5 rounded text-xs font-medium ${
            u.isActive
              ? 'bg-green-50 text-green-700'
              : 'bg-red-50 text-red-700'
          }`}
        >
          {u.isActive ? 'Hoạt động' : 'Đã khóa'}
        </span>
      ),
    },
    {
      key: 'actions',
      label: 'Thao tác',
      render: (u) => (
        <button
          type="button"
          onClick={() =>
            setEditingUser({
              userId: u.id,
              fullName: u.fullName,
              email: u.email,
              phone: u.phone,
              role: u.role,
              assignedDistrict: u.assignedDistrict || 'Quận 1',
              department: u.department || '',
              isActive: u.isActive,
            })
          }
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white hover:bg-slate-50 border border-slate-300 text-xs font-medium text-slate-700"
        >
          <Edit3 className="w-3.5 h-3.5" />
          Chỉnh sửa
        </button>
      ),
    },
  ];

  const userFilters: SmartTableFilterConfig<UserProfile>[] = [
    {
      id: 'role',
      label: 'Vai trò',
      options: [
        { value: 'ADMIN', label: 'Quản trị viên' },
        { value: 'OPERATOR', label: 'Cán bộ xử lý' },
        { value: 'CITIZEN', label: 'Người dân' },
      ],
      predicate: (u, val) => u.role === val,
    },
    {
      id: 'status',
      label: 'Trạng thái',
      options: [
        { value: 'ACTIVE', label: 'Đang hoạt động' },
        { value: 'LOCKED', label: 'Đã khóa' },
      ],
      predicate: (u, val) => (val === 'ACTIVE' ? u.isActive : !u.isActive),
    },
  ];

  const categoryColumns: SmartTableColumn<IncidentCategory>[] = [
    {
      key: 'id',
      label: 'ID',
      sortable: true,
      sortValue: (c) => c.id,
      render: (c) => <span className="text-xs text-slate-500">#{c.id}</span>,
    },
    {
      key: 'code',
      label: 'Mã danh mục',
      sortable: true,
      sortValue: (c) => c.code,
      render: (c) => (
        <span className="px-2 py-0.5 rounded font-mono text-xs font-semibold bg-slate-100 text-slate-700">
          {c.code}
        </span>
      ),
    },
    {
      key: 'name',
      label: 'Tên danh mục & Mô tả',
      sortable: true,
      sortValue: (c) => c.name,
      render: (c) => (
        <div className="max-w-md">
          <div className="font-medium text-slate-900 flex items-center gap-2">
            <span
              className="w-2.5 h-2.5 rounded-full inline-block"
              style={{ backgroundColor: c.colorHex }}
            />
            {c.name}
          </div>
          <div className="text-xs text-slate-500 mt-0.5">{c.description}</div>
        </div>
      ),
    },
    {
      key: 'defaultPriority',
      label: 'Mức ưu tiên mặc định',
      sortable: true,
      sortValue: (c) => c.defaultPriority,
      render: (c) => (
        <span className="px-2.5 py-0.5 rounded text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
          {PRIORITY_TEXT[c.defaultPriority] || c.defaultPriority}
        </span>
      ),
    },
    {
      key: 'slaHours',
      label: 'Thời hạn xử lý',
      sortable: true,
      sortValue: (c) => c.slaHours,
      render: (c) => (
        <span className="font-medium text-slate-800 text-xs">
          {c.slaHours} giờ
        </span>
      ),
    },
    {
      key: 'actions',
      label: 'Thao tác',
      render: (c) => (
        <button
          type="button"
          onClick={() =>
            setEditingCategory({
              categoryId: c.id,
              code: c.code,
              name: c.name,
              description: c.description,
              defaultPriority: c.defaultPriority,
              slaHours: c.slaHours,
              colorHex: c.colorHex,
              isActive: c.isActive,
            })
          }
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white hover:bg-slate-50 border border-slate-300 text-xs font-medium text-slate-700"
        >
          <Edit3 className="w-3.5 h-3.5" />
          Chỉnh sửa
        </button>
      ),
    },
  ];

  const auditColumns: SmartTableColumn<AuditLogItem>[] = [
    {
      key: 'id',
      label: 'ID',
      sortable: true,
      sortValue: (a) => a.id,
      render: (a) => <span className="text-xs text-slate-500">#{a.id}</span>,
    },
    {
      key: 'actionType',
      label: 'Thao tác',
      sortable: true,
      sortValue: (a) => a.actionType,
      render: (a) => (
        <span className="px-2 py-0.5 rounded text-xs font-semibold bg-slate-100 text-slate-700">
          {a.actionType}
        </span>
      ),
    },
    {
      key: 'targetTable',
      label: 'Đối tượng',
      sortable: true,
      sortValue: (a) => a.targetTable,
      render: (a) => (
        <span className="text-xs text-slate-600">{a.targetTable}</span>
      ),
    },
    {
      key: 'details',
      label: 'Nội dung chi tiết',
      sortable: true,
      sortValue: (a) => a.details,
      render: (a) => <span className="text-xs text-slate-700">{a.details}</span>,
    },
    {
      key: 'createdAt',
      label: 'Thời gian',
      sortable: true,
      sortValue: (a) => new Date(a.createdAt).getTime(),
      render: (a) => (
        <span className="text-xs text-slate-500">
          {new Date(a.createdAt).toLocaleString('vi-VN')}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2 bg-white border border-slate-200 p-2 rounded-lg shadow-sm">
        <button
          type="button"
          onClick={() => setActiveTab('USERS')}
          className={`px-4 py-2 rounded-md text-xs font-semibold transition ${
            activeTab === 'USERS'
              ? 'bg-blue-600 text-white'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          Tài khoản & Phân quyền ({users.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('CATEGORIES')}
          className={`px-4 py-2 rounded-md text-xs font-semibold transition ${
            activeTab === 'CATEGORIES'
              ? 'bg-blue-600 text-white'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          Danh mục sự cố ({categories.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('AUDIT')}
          className={`px-4 py-2 rounded-md text-xs font-semibold transition ${
            activeTab === 'AUDIT'
              ? 'bg-blue-600 text-white'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          Nhật ký hệ thống ({auditLogs.length})
        </button>
      </div>

      {activeTab === 'USERS' && (
        <SmartDataTable
          title="Danh sách tài khoản người dùng"
          subtitle="Quản lý thông tin cán bộ xử lý, người dân và phân quyền hệ thống"
          data={users}
          columns={userColumns}
          rowKey={(u) => u.id}
          searchPredicate={(u, kw) =>
            u.fullName.toLowerCase().includes(kw) ||
            u.email.toLowerCase().includes(kw) ||
            u.phone.toLowerCase().includes(kw) ||
            (u.citizenIdNumber || '').toLowerCase().includes(kw) ||
            (u.assignedDistrict || '').toLowerCase().includes(kw)
          }
          filters={userFilters}
          defaultSortKey="id"
          defaultSortDir="ASC"
          defaultPageSize={10}
          headerActions={
            <button
              type="button"
              onClick={() =>
                setEditingUser({
                  fullName: '',
                  email: '',
                  phone: '',
                  role: 'OPERATOR',
                  assignedDistrict: 'Quận 1',
                  department: 'Đội Duy tu Hạ tầng Kỹ thuật',
                  isActive: true,
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-blue-600 hover:bg-blue-700 text-xs font-semibold text-white"
            >
              <Plus className="w-4 h-4" />
              Thêm tài khoản
            </button>
          }
        />
      )}

      {activeTab === 'CATEGORIES' && (
        <SmartDataTable
          title="Danh mục sự cố hạ tầng"
          subtitle="Cấu hình phân loại sự cố, mức độ ưu tiên mặc định và thời hạn xử lý"
          data={categories}
          columns={categoryColumns}
          rowKey={(c) => c.id}
          searchPredicate={(c, kw) =>
            c.code.toLowerCase().includes(kw) ||
            c.name.toLowerCase().includes(kw) ||
            c.description.toLowerCase().includes(kw)
          }
          filters={[
            {
              id: 'priority',
              label: 'Mức độ',
              options: [
                { value: 'CRITICAL', label: 'Khẩn cấp' },
                { value: 'HIGH', label: 'Cao' },
                { value: 'MEDIUM', label: 'Trung bình' },
                { value: 'LOW', label: 'Thấp' },
              ],
              predicate: (c, val) => c.defaultPriority === val,
            },
          ]}
          defaultSortKey="id"
          defaultSortDir="ASC"
          defaultPageSize={10}
          headerActions={
            <button
              type="button"
              onClick={() =>
                setEditingCategory({
                  code: 'SU_CO_MOI',
                  name: '',
                  description: '',
                  defaultPriority: 'HIGH',
                  slaHours: 12,
                  colorHex: '#2563eb',
                  isActive: true,
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-blue-600 hover:bg-blue-700 text-xs font-semibold text-white"
            >
              <Plus className="w-4 h-4" />
              Thêm danh mục
            </button>
          }
        />
      )}

      {activeTab === 'AUDIT' && (
        <SmartDataTable
          title="Nhật ký hoạt động hệ thống"
          subtitle="Lịch sử cập nhật dữ liệu và thao tác quản trị"
          data={auditLogs}
          columns={auditColumns}
          rowKey={(a) => a.id}
          searchPredicate={(a, kw) =>
            a.actionType.toLowerCase().includes(kw) ||
            a.targetTable.toLowerCase().includes(kw) ||
            a.details.toLowerCase().includes(kw)
          }
          defaultSortKey="id"
          defaultSortDir="DESC"
          defaultPageSize={10}
        />
      )}

      {editingUser && (
        <div className="fixed inset-0 z-[2000] flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleSaveUser}
            className="bg-white border border-slate-200 rounded-lg max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-base font-bold text-slate-900">
              {editingUser.userId
                ? `Cập nhật tài khoản #${editingUser.userId}`
                : 'Thêm tài khoản mới'}
            </h3>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Họ và tên *
              </label>
              <input
                type="text"
                required
                value={editingUser.fullName}
                onChange={(e) =>
                  setEditingUser({ ...editingUser, fullName: e.target.value })
                }
                className="w-full px-3 py-2 rounded-md bg-white border border-slate-300 text-xs text-slate-900"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Email *
                </label>
                <input
                  type="email"
                  required
                  value={editingUser.email}
                  onChange={(e) =>
                    setEditingUser({ ...editingUser, email: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-md bg-white border border-slate-300 text-xs text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Số điện thoại *
                </label>
                <input
                  type="text"
                  required
                  value={editingUser.phone}
                  onChange={(e) =>
                    setEditingUser({ ...editingUser, phone: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-md bg-white border border-slate-300 text-xs text-slate-900"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Vai trò
                </label>
                <select
                  value={editingUser.role}
                  onChange={(e) =>
                    setEditingUser({
                      ...editingUser,
                      role: e.target.value as UserRole,
                    })
                  }
                  className="w-full px-3 py-2 rounded-md bg-white border border-slate-300 text-xs text-slate-900"
                >
                  <option value="CITIZEN">Người dân</option>
                  <option value="OPERATOR">Cán bộ xử lý</option>
                  <option value="ADMIN">Quản trị viên</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Khu vực phụ trách
                </label>
                <input
                  type="text"
                  value={editingUser.assignedDistrict}
                  onChange={(e) =>
                    setEditingUser({
                      ...editingUser,
                      assignedDistrict: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 rounded-md bg-white border border-slate-300 text-xs text-slate-900"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingUser.isActive}
                  onChange={(e) =>
                    setEditingUser({
                      ...editingUser,
                      isActive: e.target.checked,
                    })
                  }
                />
                Kích hoạt tài khoản
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="px-4 py-1.5 rounded-md bg-slate-100 text-xs font-medium text-slate-700"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-md bg-blue-600 hover:bg-blue-700 text-xs font-semibold text-white"
              >
                Lưu thông tin
              </button>
            </div>
          </form>
        </div>
      )}

      {editingCategory && (
        <div className="fixed inset-0 z-[2000] flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleSaveCategory}
            className="bg-white border border-slate-200 rounded-lg max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-base font-bold text-slate-900">
              {editingCategory.categoryId
                ? `Cập nhật danh mục #${editingCategory.categoryId}`
                : 'Thêm danh mục sự cố'}
            </h3>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Mã danh mục *
                </label>
                <input
                  type="text"
                  required
                  value={editingCategory.code}
                  onChange={(e) =>
                    setEditingCategory({
                      ...editingCategory,
                      code: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 rounded-md bg-white border border-slate-300 text-xs font-mono text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Thời hạn xử lý (Giờ) *
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  value={editingCategory.slaHours}
                  onChange={(e) =>
                    setEditingCategory({
                      ...editingCategory,
                      slaHours: Number(e.target.value),
                    })
                  }
                  className="w-full px-3 py-2 rounded-md bg-white border border-slate-300 text-xs text-slate-900"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Tên danh mục *
              </label>
              <input
                type="text"
                required
                value={editingCategory.name}
                onChange={(e) =>
                  setEditingCategory({
                    ...editingCategory,
                    name: e.target.value,
                  })
                }
                className="w-full px-3 py-2 rounded-md bg-white border border-slate-300 text-xs text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Mô tả *
              </label>
              <textarea
                rows={2}
                required
                value={editingCategory.description}
                onChange={(e) =>
                  setEditingCategory({
                    ...editingCategory,
                    description: e.target.value,
                  })
                }
                className="w-full px-3 py-2 rounded-md bg-white border border-slate-300 text-xs text-slate-900"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setEditingCategory(null)}
                className="px-4 py-1.5 rounded-md bg-slate-100 text-xs font-medium text-slate-700"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-md bg-blue-600 hover:bg-blue-700 text-xs font-semibold text-white"
              >
                Lưu danh mục
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
