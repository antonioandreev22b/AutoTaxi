
import { useState } from "react";
import { canAccessPage, getAllowedPages, getDefaultPage, isValidRole } from "../lib/permissions";
import Companies from "./Companies";
import UsersPage from "./Users";
import Vehicles from "./Vehicles";
import Booking from "./Booking";
import Dispatch from "./Dispatch";
import DriverRides from "./DriverRides";
import GPS from "./GPS";
import {
  LayoutDashboard,
  CarFront,
  Users,
  MapPin,
  ClipboardList,
  CreditCard,
  BarChart3,
  Settings,
  LogOut,
  Menu,
  Bell,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

type DashboardProps = {
  userId: string;
  fullName: string;
  role: string;
  onLogout: () => void;
};

const roleNames: Record<string, string> = {
  admin: "Администратор",
  company_owner: "Собственик на компания",
  dispatcher: "Диспечер",
  driver: "Шофьор",
  customer: "Клиент",
};

const pageIcons: Record<string, LucideIcon> = {
  "Начало": LayoutDashboard,
  "Компании": Users,
  "Потребители": Users,
  "Автомобили": CarFront,
  "Шофьори": Users,
  "Курсове": ClipboardList,
  "GPS проследяване": MapPin,
  "Статистики": BarChart3,
  "Настройки": Settings,
  "Моите курсове": ClipboardList,
  "Моето превозно средство": CarFront,
  "Поръчай такси": CarFront,
  "Плащания": CreditCard,
};

export default function Dashboard({
  userId,
  fullName,
  role,
  onLogout,
}: DashboardProps) {
  const menuItems = getAllowedPages(role).map((label) => ({
    label,
    icon: pageIcons[label] ?? LayoutDashboard,
  }));
  const storageKey = `autotaxi:page:${userId}:${role}`;

  const [activePage, setActivePage] = useState<string>(() => {
    try {
      const savedPage = sessionStorage.getItem(storageKey);
      if (savedPage && canAccessPage(role, savedPage)) {
        return savedPage;
      }
    } catch {
      // Навигацията работи и без sessionStorage.
    }
    return getDefaultPage(role) ?? "";
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  function changePage(page: string) {
    if (!canAccessPage(role, page)) return;
    setActivePage(page);
    setMobileMenuOpen(false);
    try {
      sessionStorage.setItem(storageKey, page);
    } catch {
      // Навигацията работи и без sessionStorage.
    }
  }

  function renderPage() {
    if (!canAccessPage(role, activePage)) {
      return (
        <section className="activity-card" role="alert">
          <h2>Отказан достъп</h2>
          <p>Нямате разрешение за тази страница.</p>
          <button type="button" onClick={() => changePage(getDefaultPage(role) ?? "")}>
            Към началото
          </button>
        </section>
      );
    }
    switch (activePage) {

      case "GPS проследяване":
  return ["admin", "company_owner", "dispatcher"].includes(role)
    ? <GPS />
    : null;
      
case "Моите курсове":
  return role === "driver" ? (
    <DriverRides />
  ) : (
    <div>
      <h2>Моите курсове</h2>
      <p>Модулът е в процес на разработка.</p>
    </div>
  );

      case "Курсове":
  return role === "dispatcher" ? (
    <Dispatch />
  ) : (
    <div>
      <h2>Курсове</h2>
      <p>Модулът е в процес на разработка.</p>
    </div>
  );
      case "Моето превозно средство":
        return role === "driver"
          ? <Vehicles role={role} />
          : null;

      case "Поръчай такси":
        return role === "customer" ? <Booking /> : null;

      case "Автомобили":
        return [
          "admin",
          "company_owner",
          "dispatcher",
        ].includes(role)
          ? <Vehicles role={role} />
          : null;

      case "Потребители":
        return role === "admin" ? <UsersPage /> : null;

      case "Компании":
        return role === "admin" ? <Companies /> : null;

      case "Начало":
        return (
          <>
            <section className="welcome-section">
              <h1>Здравей, {fullName}!</h1>
              <p>
                Управлявай своята работа и следи
                информацията в AutoTaxi.
              </p>
            </section>

            <section className="stats-grid">
              <div className="stat-card">
                <div className="stat-icon blue">
                  <ClipboardList />
                </div>
                <p>Общо курсове</p>
                <h2>0</h2>
                <small>Все още няма данни</small>
              </div>

              <div className="stat-card">
                <div className="stat-icon green">
                  <CarFront />
                </div>
                <p>Автомобили</p>
                <h2>0</h2>
                <small>Все още няма данни</small>
              </div>

              <div className="stat-card">
                <div className="stat-icon orange">
                  <Users />
                </div>
                <p>Активни потребители</p>
                <h2>0</h2>
                <small>Все още няма данни</small>
              </div>

              <div className="stat-card">
                <div className="stat-icon purple">
                  <CreditCard />
                </div>
                <p>Приходи</p>
                <h2>0.00 лв.</h2>
                <small>Все още няма данни</small>
              </div>
            </section>

            <section className="activity-card">
              <h2>Последна активност</h2>

              <div className="empty-state">
                <ClipboardList size={40} />
                <h3>Все още няма активност</h3>
                <p>
                  Когато започнат да се създават
                  курсове, те ще се показват тук.
                </p>
              </div>
            </section>
          </>
        );

      default: {
        const selectedItem = menuItems.find(
          (item) => item.label === activePage
        );

        const PageIcon =
          selectedItem?.icon || LayoutDashboard;

        return (
          <section className="activity-card">
            <h2>{activePage}</h2>

            <div className="empty-state">
              <PageIcon size={48} />
              <h3>{activePage}</h3>
              <p>
                Тази функционалност предстои
                да бъде разработена.
              </p>
            </div>
          </section>
        );
      }
    }
  }

  if (!isValidRole(role)) {
    return (
      <main style={{ padding: 40 }} role="alert">
        <h2>Отказан достъп</h2>
        <p>Невалидна потребителска роля.</p>
        <button type="button" onClick={onLogout}>Изход</button>
      </main>
    );
  }

  return (
    <div className="dashboard">
      {mobileMenuOpen && (
        <div
          className="mobile-overlay"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      <aside
        className={`sidebar ${
          mobileMenuOpen ? "sidebar-open" : ""
        }`}
      >
        <div className="brand">
          <CarFront size={30} />
          <span>AutoTaxi</span>
        </div>

        <div className="menu-title">
          ОСНОВНО МЕНЮ
        </div>

        <nav>
          {menuItems.map((item) => {
            const Icon = item.icon;

            return (
              <button
                type="button"
                className={`menu-item ${
                  activePage === item.label
                    ? "active"
                    : ""
                }`}
                key={item.label}
                onClick={() => changePage(item.label)}
              >
                <Icon size={19} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <button
          type="button"
          className="logout-button"
          onClick={onLogout}
        >
          <LogOut size={19} />
          <span>Изход</span>
        </button>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <button
            type="button"
            className="mobile-menu"
            aria-label="Отвори меню"
            onClick={() =>
              setMobileMenuOpen(!mobileMenuOpen)
            }
          >
            {mobileMenuOpen ? <X /> : <Menu />}
          </button>

          <div>
            <h2>
              {activePage === "Начало"
                ? "Табло за управление"
                : activePage}
            </h2>
            <p>Добре дошъл в AutoTaxi!</p>
          </div>

          <div className="user-info">
            <Bell size={21} />

            <div className="avatar">
              {fullName.charAt(0).toUpperCase() || "U"}
            </div>

            <div>
              <strong>{fullName}</strong>
              <small>
                {roleNames[role] || "Потребител"}
              </small>
            </div>
          </div>
        </header>

        <div className="dashboard-page" key={activePage}>
          {renderPage()}
        </div>
      </main>

      <style>{`
        * {
          box-sizing: border-box;
        }

        body {
          margin: 0;
        }

        #root {
          width: 100%;
          max-width: none;
          margin: 0;
          padding: 0;
          text-align: left;
        }

        /* Основен контейнер */

        .dashboard {
          height: 100vh;
          height: 100dvh;
          width: 100%;
          display: flex;
          overflow: hidden;
          background: #f4f6fa;
          color: #172033;
          font-family: Arial, sans-serif;
          color-scheme: light;
        }

        /* Странично меню */

        .sidebar {
          width: 250px;
          height: 100%;
          min-height: 0;
          background: #111c32;
          color: white;
          padding: 25px 16px;
          display: flex;
          flex-direction: column;
          flex-shrink: 0;
          overflow: hidden;
        }

        .brand {
          display: flex;
          align-items: center;
          gap: 12px;
          font-size: 23px;
          font-weight: bold;
          padding: 0 12px 38px;
          color: #fff;
          flex-shrink: 0;
        }

        .brand svg {
          color: #38bdf8;
        }

        .menu-title {
          color: #8490a5;
          font-size: 11px;
          font-weight: bold;
          letter-spacing: 1px;
          padding: 0 12px 14px;
          flex-shrink: 0;
        }

        .sidebar nav {
          display: flex;
          flex-direction: column;
          gap: 7px;
          flex: 1;
          min-height: 0;
          overflow-y: auto;
          overflow-x: hidden;
          scrollbar-width: thin;
          scrollbar-color: #334155 transparent;
        }

        .menu-item,
        .logout-button {
          display: flex;
          align-items: center;
          gap: 13px;
          width: 100%;
          padding: 13px;
          border: none;
          border-radius: 8px;
          background: transparent;
          color: #b9c3d4;
          text-align: left;
          font-size: 14px;
          cursor: pointer;
          transition: background 0.2s;
          flex-shrink: 0;
        }

        .menu-item svg,
        .logout-button svg {
          flex-shrink: 0;
        }

        .menu-item:hover,
        .menu-item.active {
          background: #263650;
          color: white;
        }

        .menu-item.active {
          border-left: 3px solid #38bdf8;
        }

        /* Бутонът за изход остава долу */

        .logout-button {
          margin-top: 16px;
          color: #fca5a5;
          flex-shrink: 0;
        }

        .logout-button:hover {
          background: #263650;
        }

        /* Основно съдържание */

        .main-content {
          flex: 1;
          min-width: 0;
          min-height: 0;
          height: 100%;
          display: flex;
          flex-direction: column;
          padding: 28px 35px 0;
          color: #172033;
          overflow: hidden;
        }

        /* Само страницата се скролва */

        .dashboard-page {
          flex: 1;
          min-height: 0;
          min-width: 0;
          overflow-y: auto;
          overflow-x: hidden;
          padding-top: 24px;
          padding-bottom: 28px;
          scrollbar-width: thin;
          scrollbar-color: #cbd5e1 transparent;
        }

        /* Горна лента */

        .topbar {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 20px;
          padding-bottom: 25px;
          border-bottom: 1px solid #e2e8f0;
          flex-shrink: 0;
        }

        .topbar h2 {
          margin: 0 0 6px;
          font-size: 20px;
          color: #172033;
        }

        .topbar p,
        .welcome-section p {
          color: #718096;
          margin: 0;
          font-size: 14px;
        }

        .user-info {
          display: flex;
          align-items: center;
          gap: 12px;
        }

        .user-info > svg {
          color: #64748b;
        }

        .user-info strong,
        .user-info small {
          display: block;
        }

        .user-info strong {
          font-size: 13px;
          color: #172033;
        }

        .user-info small {
          color: #718096;
          margin-top: 4px;
        }

        .avatar {
          width: 40px;
          height: 40px;
          display: grid;
          place-items: center;
          border-radius: 50%;
          background: #dbeafe;
          color: #2563eb;
          font-weight: bold;
          flex-shrink: 0;
        }

        /* Начална страница */

        .welcome-section {
          padding: 6px 0 30px;
        }

        .welcome-section h1 {
          font-size: 26px;
          margin: 0 0 9px;
          color: #172033;
        }

        .stats-grid {
          display: grid;
          grid-template-columns:
            repeat(4, minmax(0, 1fr));
          gap: 18px;
        }

        .stat-card,
        .activity-card {
          background: white;
          color: #172033;
          border: 1px solid #e5eaf1;
          border-radius: 12px;
          padding: 21px;
        }

        .stat-icon {
          width: 43px;
          height: 43px;
          display: grid;
          place-items: center;
          border-radius: 10px;
          margin-bottom: 16px;
        }

        .blue {
          background: #dbeafe;
          color: #2563eb;
        }

        .green {
          background: #dcfce7;
          color: #16a34a;
        }

        .orange {
          background: #ffedd5;
          color: #ea580c;
        }

        .purple {
          background: #f3e8ff;
          color: #9333ea;
        }

        .stat-card p {
          color: #64748b;
          font-size: 13px;
          margin: 0 0 8px;
        }

        .stat-card h2 {
          font-size: 25px;
          margin: 0 0 8px;
          color: #172033;
        }

        .stat-card small {
          color: #94a3b8;
          font-size: 11px;
        }

        .activity-card {
          margin-top: 24px;
        }

        .activity-card h2 {
          font-size: 17px;
          margin: 0;
          color: #172033;
        }

        .empty-state {
          text-align: center;
          padding: 45px 15px;
          color: #94a3b8;
        }

        .empty-state h3 {
          color: #475569;
          font-size: 16px;
        }

        .empty-state p {
          font-size: 13px;
          color: #64748b;
        }

        /* Мобилно меню */

        .mobile-menu {
          display: none;
        }

        .mobile-overlay {
          display: none;
        }

        @media (max-width: 1000px) {
          .stats-grid {
            grid-template-columns:
              repeat(2, minmax(0, 1fr));
          }
        }

        @media (max-width: 650px) {
          .sidebar {
            display: none;
            position: fixed;
            top: 0;
            left: 0;
            bottom: 0;
            height: 100vh;
            height: 100dvh;
            z-index: 100;
          }

          .sidebar.sidebar-open {
            display: flex;
          }

          .mobile-overlay {
            display: block;
            position: fixed;
            inset: 0;
            background: rgba(0, 0, 0, 0.4);
            z-index: 99;
          }

          .main-content {
            padding: 20px 15px 0;
          }

          .dashboard-page {
            padding-top: 20px;
            padding-bottom: 20px;
          }

          .stats-grid {
            grid-template-columns: 1fr;
          }

          .topbar {
            align-items: flex-start;
            gap: 10px;
          }

          .mobile-menu {
            display: block;
            border: none;
            background: transparent;
            color: #172033;
            cursor: pointer;
            flex-shrink: 0;
          }

          .user-info > svg {
            display: none;
          }

          .user-info {
            gap: 8px;
          }
        }

        @media (max-width: 400px) {
          .user-info > div:last-child {
            display: none;
          }

          .topbar h2 {
            font-size: 17px;
          }
        }

        @media (max-height: 500px) {
          .sidebar {
            padding-top: 12px;
            padding-bottom: 12px;
          }

          .brand {
            padding-bottom: 15px;
          }
        }
      `}</style>
    </div>
  );
}
