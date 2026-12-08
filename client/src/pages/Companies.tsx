
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Pencil, Trash2, Plus, Building2 } from "lucide-react";
import { supabase } from "../lib/supabase";

type Company = {
  id: string;
  name: string;
  phone: string | null;
  address: string | null;
};

export default function Companies() {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  async function loadCompanies() {
    setLoading(true);

    const { data, error } = await supabase
      .from("companies")
      .select("id, name, phone, address")
      .order("name");

    if (error) {
      setError(error.message);
    } else {
      setCompanies(data || []);
    }

    setLoading(false);
  }

  useEffect(() => {
    loadCompanies();
  }, []);

  function resetForm() {
    setName("");
    setPhone("");
    setAddress("");
    setEditingId(null);
  }

  async function saveCompany(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setError("");
    setSuccess("");

    if (!name.trim()) {
      setError("Въведи име на компанията.");
      return;
    }

    setSaving(true);

    const companyData = {
      name: name.trim(),
      phone: phone.trim() || null,
      address: address.trim() || null,
    };

    const result = editingId
      ? await supabase
          .from("companies")
          .update(companyData)
          .eq("id", editingId)
          .select("id")
          .single()
      : await supabase
          .from("companies")
          .insert(companyData)
          .select("id")
          .single();

    setSaving(false);

    if (result.error) {
      setError(result.error.message);
      return;
    }

    setSuccess(
      editingId
        ? "Компанията е редактирана успешно."
        : "Компанията е добавена успешно."
    );

    resetForm();
    await loadCompanies();
  }

  function editCompany(company: Company) {
    setEditingId(company.id);
    setName(company.name);
    setPhone(company.phone || "");
    setAddress(company.address || "");
    setError("");
    setSuccess("");
  }

  async function deleteCompany(company: Company) {
    const confirmed = window.confirm(
      `Сигурен ли си, че искаш да изтриеш "${company.name}"? Свързаните данни също могат да бъдат засегнати.`
    );

    if (!confirmed) return;

    setError("");
    setSuccess("");
    setSaving(true);

    const { error } = await supabase
      .from("companies")
      .delete()
      .eq("id", company.id)
      .select("id")
      .single();

    setSaving(false);

    if (error) {
      setError(error.message);
      return;
    }

    if (editingId === company.id) {
      resetForm();
    }

    setSuccess("Компанията е изтрита успешно.");
    await loadCompanies();
  }

  return (
    <section className="companies-page">
      <div className="companies-heading">
        <h1>Управление на компании</h1>
        <p>Добавяй и управлявай таксиметровите компании.</p>
      </div>

      <div className="company-card">
        <h2>
          {editingId
            ? "Редактиране на компания"
            : "Добави нова компания"}
        </h2>

        <form onSubmit={saveCompany}>
          <label>Име на компанията</label>
          <input
            type="text"
            placeholder="Въведи име"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />

          <label>Телефон</label>
          <input
            type="tel"
            placeholder="Въведи телефон"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />

          <label>Адрес</label>
          <input
            type="text"
            placeholder="Въведи адрес"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
          />

          <div className="company-form-actions">
            <button
              type="submit"
              className="company-primary"
              disabled={saving}
            >
              {editingId ? <Pencil size={17} /> : <Plus size={17} />}

              {saving
                ? "Записване..."
                : editingId
                ? "Запази промените"
                : "Добави компания"}
            </button>

            {editingId && (
              <button
                type="button"
                className="company-cancel"
                onClick={resetForm}
                disabled={saving}
              >
                Отказ
              </button>
            )}
          </div>
        </form>
      </div>

      {error && (
        <div className="company-error">{error}</div>
      )}

      {success && (
        <div className="company-success">{success}</div>
      )}

      <div className="company-card">
        <div className="company-list-heading">
          <h2>Регистрирани компании</h2>
          <span>Общо: {companies.length}</span>
        </div>

        {loading ? (
          <p>Зареждане...</p>
        ) : companies.length === 0 ? (
          <div className="company-empty">
            <Building2 size={42} />
            <p>Все още няма компании.</p>
          </div>
        ) : (
          <div className="company-table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Име</th>
                  <th>Телефон</th>
                  <th>Адрес</th>
                  <th>Действия</th>
                </tr>
              </thead>

              <tbody>
                {companies.map((company) => (
                  <tr key={company.id}>
                    <td>
                      <strong>{company.name}</strong>
                    </td>
                    <td>{company.phone || "—"}</td>
                    <td>{company.address || "—"}</td>
                    <td>
                      <div className="company-actions">
                        <button
                          type="button"
                          className="company-edit"
                          title="Редактирай"
                          aria-label="Редактирай компания"
                          disabled={saving}
                          onClick={() => editCompany(company)}
                        >
                          <Pencil size={17} />
                        </button>

                        <button
                          type="button"
                          className="company-delete"
                          title="Изтрий"
                          aria-label="Изтрий компания"
                          disabled={saving}
                          onClick={() => deleteCompany(company)}
                        >
                          <Trash2 size={17} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <style>{`
        .companies-page {
          padding-top: 25px;
          color: #172033;
        }

        .companies-heading {
          margin-bottom: 25px;
        }

        .companies-heading h1 {
          font-size: 26px;
          margin: 0 0 8px;
          color: #172033;
        }

        .companies-heading p {
          color: #64748b;
          font-size: 14px;
          margin: 0;
        }

        .company-card {
          background: #ffffff;
          padding: 24px;
          margin-bottom: 24px;
          border: 1px solid #e5eaf1;
          border-radius: 12px;
        }

        .company-card h2 {
          font-size: 18px;
          color: #172033;
          margin: 0 0 20px;
        }

        .company-card form {
          display: flex;
          flex-direction: column;
          gap: 12px;
        }

        .company-card label {
          font-size: 13px;
          font-weight: 600;
          color: #475569;
        }

        .company-card input {
          width: 100%;
          padding: 12px;
          border: 1px solid #cbd5e1;
          border-radius: 8px;
          background: #ffffff;
          color: #172033;
          font-size: 14px;
          margin-bottom: 5px;
        }

        .company-card input:focus {
          outline: 2px solid #93c5fd;
          border-color: #2563eb;
        }

        .company-form-actions {
          display: flex;
          gap: 10px;
          margin-top: 10px;
        }

        .company-primary,
        .company-cancel {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          padding: 12px 20px;
          border: none;
          border-radius: 8px;
          font-size: 14px;
          cursor: pointer;
        }

        .company-primary {
          background: #2563eb;
          color: white;
        }

        .company-primary:hover {
          background: #1d4ed8;
        }

        .company-cancel {
          background: #e2e8f0;
          color: #334155;
        }

        .company-list-heading {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 15px;
          margin-bottom: 20px;
        }

        .company-list-heading h2 {
          margin: 0;
        }

        .company-list-heading span {
          font-size: 13px;
          color: #64748b;
        }

        .company-table-wrapper {
          overflow-x: auto;
        }

        .company-card table {
          width: 100%;
          border-collapse: collapse;
          text-align: left;
          font-size: 14px;
        }

        .company-card th,
        .company-card td {
          padding: 14px;
          border-bottom: 1px solid #e2e8f0;
        }

        .company-card th {
          background: #f1f5f9;
          color: #475569;
        }

        .company-card td {
          color: #172033;
        }

        .company-actions {
          display: flex;
          gap: 8px;
        }

        .company-edit,
        .company-delete {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 36px;
          height: 36px;
          padding: 0;
          border: none;
          border-radius: 8px;
          cursor: pointer;
        }

        .company-edit {
          background: #dbeafe;
          color: #2563eb;
        }

        .company-edit:hover {
          background: #bfdbfe;
        }

        .company-delete {
          background: #fee2e2;
          color: #dc2626;
        }

        .company-delete:hover {
          background: #fecaca;
        }

        .company-error,
        .company-success {
          padding: 14px;
          border-radius: 8px;
          margin-bottom: 20px;
          font-size: 14px;
        }

        .company-error {
          background: #fee2e2;
          color: #b91c1c;
        }

        .company-success {
          background: #dcfce7;
          color: #166534;
        }

        .company-empty {
          padding: 35px;
          text-align: center;
          color: #94a3b8;
        }

        .company-card button:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }
      `}</style>
    </section>
  );
}
