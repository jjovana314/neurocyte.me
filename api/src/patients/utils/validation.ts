import { BadRequestException } from '@nestjs/common';

export function dateValidation(
  strDate: string,
  fieldName: string,
  required = false,
): Date {
  if (required && !strDate) {
    throw new BadRequestException(`${fieldName} is required`);
  }

  const parts = strDate.split('-');
  if (parts.length === 3) {
    const year = Number(parts[0]);
    const month = Number(parts[1]);
    const day = Number(parts[2]);

    const isLeapYear = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;

    if (month === 2) {
      const maxFebruaryDay = isLeapYear ? 29 : 28;
      if (day < 1 || day > maxFebruaryDay) {
        throw new BadRequestException(`${fieldName} must be a valid date`);
      }
    }
  }

  const date = new Date(strDate);
  if (Number.isNaN(date.getTime())) {
    throw new BadRequestException(`${fieldName} must be a valid date`);
  }
  if (date.getTime() > Date.now()) {
    throw new BadRequestException(`${fieldName} cannot be in the future`);
  }
  return date;
}
