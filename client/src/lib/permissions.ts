
export type UserRole =
  | "admin"
  | "company_owner"
  | "dispatcher"
  | "driver"
  | "customer";

export const ROLE_PERMISSIONS: Readonly<
  Record<UserRole, readonly string[]>
> = {
  admin: [
    "Начало",
    "Компании",
    "Потребители",
    "Автомобили",
    "Курсове",
    "GPS проследяване",
    "Статистики",
    "Настройки",
  ],

  company_owner: [
    "Начало",
    "Автомобили",
    "Шофьори",
    "Курсове",
    "GPS проследяване",
    "Статистики",
  ],

  dispatcher: [
    "Начало",
    "Курсове",
    "Автомобили",
    "GPS проследяване",
  ],

  driver: [
    "Начало",
    "Моите курсове",
    "Моето превозно средство",
  ],

  customer: [
    "Начало",
    "Поръчай такси",
    "Моите курсове",
    "Плащания",
  ],
};

// Проверка дали потребителската роля е валидна
export function isValidRole(
  role: unknown
): role is UserRole {
  return (
    typeof role === "string" &&
    Object.prototype.hasOwnProperty.call(
      ROLE_PERMISSIONS,
      role
    )
  );
}

// Връща разрешените страници за дадена роля
export function getAllowedPages(
  role: unknown
): readonly string[] {
  if (!isValidRole(role)) {
    return [];
  }

  return ROLE_PERMISSIONS[role];
}

// Проверява дали ролята има достъп до страницата
export function canAccessPage(
  role: unknown,
  page: string
): boolean {
  if (!isValidRole(role)) {
    return false;
  }

  return ROLE_PERMISSIONS[role].includes(page);
}

// Връща началната разрешена страница
export function getDefaultPage(
  role: unknown
): string | null {
  const pages = getAllowedPages(role);

  return pages[0] ?? null;
}
