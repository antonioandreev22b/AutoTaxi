
import { useEffect, useState } from "react";
import { Users as UsersIcon, Pencil, Search } from "lucide-react";
import { supabase } from "../lib/supabase";

type Profile = {
  id: string;
  full_name: string;
  role: string;
  company_id: string | null;
};

type Company = {
  id: string;
  name: string;
};

const roleNames: Record<string, string> = {
  admin: "Администратор",
  company_owner: "Собственик на компания",
  dispatcher: "Диспечер",
  driver: "Шофьор",
  customer: "Клиент",
};

export default function Users() {
  const [users, setUsers] = useState<Profile[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [search, setSearch] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedRole, setSelectedRole] = useState("customer");
  const [selectedCompany, setSelectedCompany] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function loadData() {
    setLoading(true);

    const [usersResult, companiesResult] = await Promise.all([
      supabase
        .from("profiles")
        .select("id, full_name, role, company_id")
        .order("full_name"),

      supabase
        .from("companies")
        .select("id, name")
        .order("name"),
    ]);

    if (usersResult.error) {
      setError(usersResult.error.message);
    } else {
      setUsers(usersResult.data || []);
    }

    if (companiesResult.error) {
      setError(companiesResult.error.message);
    } else {
      setCompanies(companiesResult.data || []);
    }

    setLoading(false);
  }

  useEffect(() => {
    loadData();
  }, []);

  function editUser(user: Profile) {
    setEditingId(user.id);
    setSelectedRole(user.role);
    setSelectedCompany(user.company_id || "");
    setError("");
    setSuccess("");
  }

  async function saveUser() {
    if (!editingId) return;

    setError("");
    setSuccess("");

    if (selectedRole !== "customer" && !selectedCompany) {
      setError("Моля, избери компания.");
      return;
    }

    setSaving(true);

    const { error } = await supabase.rpc("admin_update_user", {
      p_user_id: editingId,
      p_role: selectedRole,
      p_company_id:
        selectedRole === "customer" ? null : selectedCompany,
    });

    setSaving(false);

    if (error) {
      setError(error.message);
      return;
    }

    setSuccess("Потребителят е обновен успешно.");
    setEditingId(null);

    await loadData();
  }

  const filteredUsers = users.filter((user) =>
    user.full_name.toLowerCase().includes(search.toLowerCase())
  );

  const employees = users.filter((user) =>
    ["company_owner", "dispatcher", "driver"].includes(user.role)
  ).length;

  const customers = users.filter(
    (user) => user.role === "customer"
  ).length;

  return (
    <section className="users-page">
      <h1>Управление на потребители</h1>
      <p className="users-description">
        Управлявай потребителите, ролите и компаниите.
      </p>

      <div className="users-stats">
        <div className="users-stat">
          <span>Общо потребители</span>
          <h2>{users.length}</h2>
        </div>

        <div className="users-stat">
          <span>Служители и собственици</span>
          <h2>{employees}</h2>
        </div>

        <div className="users-stat">
          <span>Клиенти</span>
          <h2>{customers}</h2>
        </div>
      </div>

      {error && <div className="users-error">{error}</div>}
      {success && <div className="users-success">{success}</div>}

      {editingId && (
        <div className="users-card">
          <h2>Редактиране на потребител</h2>

          <p>
            {users.find((user) => user.id === editingId)?.full_name}
          </p>

          <div className="users-form">
            <label>Потребителска роля</label>

            <select
              value={selectedRole}
              disabled={saving}
              onChange={(e) => {
                setSelectedRole(e.target.value);

                if (e.target.value === "customer") {
                  setSelectedCompany("");
                }
              }}
            >
              <option value="customer">Клиент</option>
              <option value="company_owner">
                Собственик на компания
              </option>
              <option value="dispatcher">Диспечер</option>
              <option value="driver">Шофьор</option>
            </select>

            <label>Компания</label>

            <select
              value={selectedCompany}
              disabled={selectedRole === "customer" || saving}
              onChange={(e) => setSelectedCompany(e.target.value)}
            >
              <option value="">Избери компания</option>

              {companies.map((company) => (
                <option key={company.id} value={company.id}>
                  {company.name}
                </option>
              ))}
            </select>

            <div className="users-actions">
              <button
                className="users-primary"
                onClick={saveUser}
                disabled={saving}
              >
                {saving ? "Записване..." : "Запази промените"}
              </button>

              <button
                className="users-cancel"
                disabled={saving}
                onClick={() => setEditingId(null)}
              >
                Отказ
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="users-card">
        <h2>Регистрирани потребители</h2>

        <div className="users-search">
          <Search size={19} />

          <input
            placeholder="Търси по име..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {loading ? (
          <p>Зареждане...</p>
        ) : filteredUsers.length === 0 ? (
          <div className="users-empty">
            <UsersIcon size={40} />
            <p>Няма намерени потребители.</p>
          </div>
        ) : (
          <div className="users-table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Име</th>
                  <th>Роля</th>
                  <th>Компания</th>
                  <th>Действия</th>
                </tr>
              </thead>

              <tbody>
                {filteredUsers.map((user) => (
                  <tr key={user.id}>
                    <td>
                      <div className="users-person">
                        <div className="users-avatar">
                          {user.full_name.charAt(0).toUpperCase()}
                        </div>

                        <strong>{user.full_name}</strong>
                      </div>
                    </td>

                    <td>
                      <span className={`user-role role-${user.role}`}>
                        {roleNames[user.role] || user.role}
                      </span>
                    </td>

                    <td>
                      {companies.find(
                        (company) => company.id === user.company_id
                      )?.name || "—"}
                    </td>

                    <td>
                      {user.role === "admin" ? (
                        <small>Защитен акаунт</small>
                      ) : (
                        <button
                          className="users-edit"
                          title="Редактирай потребител"
                          aria-label="Редактирай потребител"
                          disabled={saving}
                          onClick={() => editUser(user)}
                        >
                          <Pencil size={17} />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <style>{`
        .users-page {
          padding-top: 25px;
          color: #172033;
        }

        .users-page h1 {
          font-size: 26px;
          margin: 0 0 8px;
          color: #172033;
        }

        .users-description {
          color: #64748b;
          margin-bottom: 25px;
          font-size: 14px;
        }

        .users-stats {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 18px;
          margin-bottom: 24px;
        }

        .users-stat,
        .users-card {
          background: white;
          border: 1px solid #e5eaf1;
          border-radius: 12px;
          padding: 24px;
        }

        .users-stat span {
          color: #64748b;
          font-size: 13px;
        }

        .users-stat h2 {
          font-size: 28px;
          margin: 10px 0 0;
          color: #172033;
        }

        .users-card {
          margin-bottom: 24px;
        }

        .users-card h2 {
          font-size: 18px;
          margin: 0 0 20px;
          color: #172033;
        }

        .users-search {
          display: flex;
          align-items: center;
          gap: 10px;
          border: 1px solid #cbd5e1;
          border-radius: 8px;
          padding: 10px 14px;
          margin-bottom: 20px;
          color: #64748b;
        }

        .users-search input {
          width: 100%;
          background: white;
          color: #172033;
          border: none;
          outline: none;
          font-size: 14px;
        }

        .users-table-wrapper {
          overflow-x: auto;
        }

        .users-card table {
          width: 100%;
          border-collapse: collapse;
          text-align: left;
          font-size: 14px;
        }

        .users-card th,
        .users-card td {
          padding: 15px;
          border-bottom: 1px solid #e2e8f0;
        }

        .users-card th {
          background: #f1f5f9;
          color: #475569;
        }

        .users-person {
          display: flex;
          align-items: center;
          gap: 10px;
        }

        .users-avatar {
          width: 36px;
          height: 36px;
          flex-shrink: 0;
          display: grid;
          place-items: center;
          border-radius: 50%;
          background: #dbeafe;
          color: #2563eb;
          font-weight: bold;
        }

        .user-role {
          display: inline-block;
          padding: 6px 10px;
          border-radius: 6px;
          font-size: 12px;
          font-weight: 600;
        }

        .role-admin {
          background: #f3e8ff;
          color: #9333ea;
        }

        .role-company_owner {
          background: #dbeafe;
          color: #2563eb;
        }

        .role-dispatcher {
          background: #ffedd5;
          color: #ea580c;
        }

        .role-driver {
          background: #dcfce7;
          color: #16a34a;
        }

        .role-customer {
          background: #e2e8f0;
          color: #475569;
        }

        .users-edit {
          background: #dbeafe;
          color: #2563eb;
          border: none;
          border-radius: 8px;
          width: 36px;
          height: 36px;
          display: grid;
          place-items: center;
          cursor: pointer;
          padding: 0;
        }

        .users-form {
          display: flex;
          flex-direction: column;
          gap: 12px;
        }

        .users-form label {
          font-size: 14px;
          color: #475569;
          font-weight: 600;
        }

        .users-form select {
          background: white;
          color: #172033;
          padding: 12px;
          border: 1px solid #cbd5e1;
          border-radius: 8px;
          font-size: 14px;
        }

        .users-actions {
          display: flex;
          gap: 10px;
          margin-top: 10px;
        }

        .users-primary,
        .users-cancel {
          border: none;
          padding: 12px 18px;
          border-radius: 8px;
          cursor: pointer;
        }

        .users-primary {
          background: #2563eb;
          color: white;
        }

        .users-cancel {
          background: #e2e8f0;
          color: #334155;
        }

        .users-error,
        .users-success {
          padding: 14px;
          border-radius: 8px;
          margin-bottom: 20px;
        }

        .users-error {
          background: #fee2e2;
          color: #b91c1c;
        }

        .users-success {
          background: #dcfce7;
          color: #166534;
        }

        .users-empty {
          text-align: center;
          padding: 30px;
          color: #94a3b8;
        }

        .users-page button:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        @media (max-width: 750px) {
          .users-stats {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </section>
  );
}
