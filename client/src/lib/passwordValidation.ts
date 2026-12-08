
export const PASSWORD_MIN_LENGTH = 8;

export function getPasswordRequirements(password: string) {
  return [
    {
      id: "length",
      label: "Минимум 8 символа",
      met: password.length >= PASSWORD_MIN_LENGTH,
    },
    {
      id: "uppercase",
      label: "Поне една главна буква (A-Z)",
      met: /[A-Z]/.test(password),
    },
    {
      id: "lowercase",
      label: "Поне една малка буква (a-z)",
      met: /[a-z]/.test(password),
    },
    {
      id: "number",
      label: "Поне една цифра (0-9)",
      met: /[0-9]/.test(password),
    },
    {
      id: "special",
      label: "Поне един специален символ",
      met: /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>/?`~]/.test(password),
    },
  ];
}

export function isPasswordValid(password: string): boolean {
  return getPasswordRequirements(password).every(
    (requirement) => requirement.met
  );
}

export function getPasswordStrength(password: string) {
  const requirements = getPasswordRequirements(password);

  const score = requirements.filter(
    (requirement) => requirement.met
  ).length;

  if (password.length === 0) {
    return {
      score: 0,
      label: "Не е въведена парола",
      color: "#94a3b8",
      width: "0%",
    };
  }

  if (password.length < PASSWORD_MIN_LENGTH || score <= 2) {
    return {
      score,
      label: "Слаба",
      color: "#ef4444",
      width: "25%",
    };
  }

  if (score === 3) {
    return {
      score,
      label: "Средна",
      color: "#f59e0b",
      width: "50%",
    };
  }

  if (score === 4) {
    return {
      score,
      label: "Добра",
      color: "#22c55e",
      width: "75%",
    };
  }

  return {
    score,
    label: "Покрива изискванията",
    color: "#16a34a",
    width: "100%",
  };
}

export function getPasswordValidationError(
  password: string,
  confirmPassword: string
): string | null {
  if (!isPasswordValid(password)) {
    return "Паролата трябва да отговаря на всички изисквания.";
  }

  if (password !== confirmPassword) {
    return "Двете пароли не съвпадат.";
  }

  return null;
}
