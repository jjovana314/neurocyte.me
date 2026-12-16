// Single source of truth for the patient CSV layout. The export writes these
// headers in this order and the import looks columns up by header name, so a
// file produced by GET /patients/export/csv can be imported back as-is.
export const PATIENT_CSV_COLUMNS = {
  name: 'Patient Name',
  age: 'Age',
  notes: 'Patient Notes',
  createdAt: 'Record Created At',
  updatedAt: 'Record Updated At',
  gender: 'Gender',
  disorder: 'Disorder',
  description: 'Disorder Description',
  diagnosisDate: 'Diagnosis Date',
  medSeverity: 'Severity',
  medications: 'Medications',
  medRecordedAt: 'History Recorded At',
  familyDiseaseType: 'Family Disease Type',
  familyRelation: 'Family Relation',
  familySeverity: 'Family Severity',
  familyNotes: 'Family Notes',
  familyRecordedAt: 'Family Recorded At',
  onsetVector: 'Onset Vector',
  motorFeatures: 'Motor Features',
  ictusStart: 'Ictus Start',
  ictusEnd: 'Ictus End',
  ictusDuration: 'Ictus Duration (seconds)',
  postictalDuration: 'Postictal Duration (minutes)',
  triggers: 'Triggers',
  seizureRecordedAt: 'Seizure Recorded At',
  tycType: 'Tourette Syndrome Tyc Type',
  touretteRecordedAt: 'Tourette Syndrome Recorded At',
  touretteSeverityScale: 'Tourette Syndrome Severity Scale',
  touretteTriggers: 'Tourette Syndrome Triggers',
  touretteUrgeLevel: 'Tourette Syndrome Premonitory Urge Level',
  touretteMedication: 'Tourette Syndrome Medication Taken',
};

export type PatientCsvColumn = keyof typeof PATIENT_CSV_COLUMNS;

export const PATIENT_CSV_COLUMN_KEYS = Object.keys(
  PATIENT_CSV_COLUMNS,
) as PatientCsvColumn[];

// Columns that only appear on the first row of a patient in the export: a
// row with any of them filled starts a new patient on import.
export const FIRST_ROW_PATIENT_DATA: PatientCsvColumn[] = [
  'name',
  'age',
  'notes',
  'createdAt',
];
