// Age in full years on `today`. A 'YYYY-MM-DD' string is read as a calendar
// date (not UTC midnight), so the result doesn't shift with the server timezone.
export function calculateAge(
  dateOfBirth: Date | string,
  today: Date = new Date(),
): number {
  let year: number;
  let month: number;
  let day: number;
  const match =
    typeof dateOfBirth === 'string'
      ? /^(\d{4})-(\d{2})-(\d{2})/.exec(dateOfBirth)
      : null;
  if (match) {
    [year, month, day] = [
      Number(match[1]),
      Number(match[2]) - 1,
      Number(match[3]),
    ];
  } else {
    const date = new Date(dateOfBirth);
    [year, month, day] = [date.getFullYear(), date.getMonth(), date.getDate()];
  }

  let age = today.getFullYear() - year;
  if (
    today.getMonth() < month ||
    (today.getMonth() === month && today.getDate() < day)
  ) {
    age--;
  }
  return age;
}

export const MAX_PATIENT_AGE = 150;

export function isValidAge(age: number): boolean {
  return Number.isInteger(age) && age >= 0 && age <= MAX_PATIENT_AGE;
}
