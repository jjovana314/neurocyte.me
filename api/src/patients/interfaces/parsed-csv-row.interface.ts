import { PatientCsvColumn } from '../utils/patient-csv-columns';

// One data row of the patient CSV, keyed by column (see PATIENT_CSV_COLUMNS).
// Columns missing from the file are read as empty strings.
export type ParsedCsvRow = Record<PatientCsvColumn, string>;

export interface ParsedCsvRecord {
  // 1-based line number in the file where the row starts (header is line 1).
  line: number;
  fields: ParsedCsvRow;
}
