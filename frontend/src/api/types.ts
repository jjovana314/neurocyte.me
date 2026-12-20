export interface Role {
  id: number;
  name: string;
}

export interface Roles {
  roles: Role[];
}

export interface UserSummary {
  id: number;
  email: string;
  name: string;
  role: string | null;
}

export interface JwtPayload {
  id: number;
  email: string;
  role: Role;
  iat: number;
  exp: number;
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
}

export interface PatientHistory {
  id: number;
  patientId: number;
  disorder: string;
  description: string;
  diagnosisDate: string | null;
  severity: string;
  medications: string;
  recordedAt: string;
}

export interface FamilyHistory {
  id: number;
  patientId: number;
  diseaseType: string;
  relation: string;
  severity: string;
  notes: string;
  recordedAt: string;
}

export interface EdssAssessment {
  id: number;
  patientId: number;
  assessedAt: string;
  pyramidalSystem: number;
  cerebellarSystem: number;
  brainstemSystem: number;
  sensorySystem: number;
  bowelBladderSystem: number;
  visualSystem: number;
  mentalSystem: number;
  unassistedWalkingDistanceMeters: number | null;
  requiresUnilateralAid: boolean;
  requiresBilateralAid: boolean;
  wheelchairBound: boolean;
  totalScore: number;
}

export interface EdssAssessmentInput {
  pyramidalSystem: number;
  cerebellarSystem: number;
  brainstemSystem: number;
  sensorySystem: number;
  bowelBladderSystem: number;
  visualSystem: number;
  mentalSystem: number;
  unassistedWalkingDistanceMeters?: number;
  requiresUnilateralAid?: boolean;
  requiresBilateralAid?: boolean;
  wheelchairBound?: boolean;
}

export interface MigraineLog {
  id: number;
  patientId: number;
  occurredAt: string;
  durationMinutes: number | null;
  painSeverity: number;
  auraPresent: boolean;
  triggers: string;
  symptoms: string;
  medicationTaken: string;
  notes: string;
  recordedAt: string;
}

export interface CreateMigraineLogDto {
  patientId?: number;
  occurredAt: string;
  durationMinutes?: number;
  painSeverity: number;
  auraPresent?: boolean;
  triggers?: string;
  symptoms?: string;
  medicationTaken?: string;
  notes?: string;
}

export type OnsetVector = 'FOCAL_AWARE' | 'FOCAL_IMPAIRED_AWARENESS' | 'GENERALIZED';
export type MotorFeature = 'TONIC' | 'CLONIC' | 'ATONIC' | 'AUTOMATISMS';
export type SeizureTrigger = 'SLEEP_DEPRIVATION' | 'MISSED_DOSE' | 'HIGH_STRESS' | 'ILLNESS';

export interface SeizureLog {
  id: number;
  patientId: number;
  onsetVector: OnsetVector;
  motorFeatures: MotorFeature[];
  ictusStart: string;
  ictusEnd: string;
  ictusDurationSeconds: number;
  postictalDurationMinutes: number | null;
  triggers: SeizureTrigger[];
  notes: string;
  recordedAt: string;
}

export interface CreateSeizureLogDto {
  patientId?: number;
  onsetVector: OnsetVector;
  motorFeatures?: MotorFeature[];
  ictusStart: string;
  ictusEnd: string;
  postictalDurationMinutes?: number;
  triggers?: SeizureTrigger[];
  notes?: string;
}

export type NcsStudyType = 'MOTOR' | 'SENSORY';

export interface NcsSegmentMeasurement {
  latencyMs: number;
  amplitude: number; // mV for Motor (CMAP), uV for Sensory (SNAP)
  durationMs?: number | null;
}

export interface NcsStudy {
  id: number;
  patientId: number;
  nerveName: string;
  studyType: NcsStudyType;
  distanceMm: number;
  distalLatencyMs: number;
  distalAmplitude: number;
  distalDurationMs: number | null;
  proximalLatencyMs: number | null;
  proximalAmplitude: number | null;
  proximalDurationMs: number | null;
  skinTemperatureCelsius: number | null;
  conductionVelocityMPerS: number | null;
  amplitudeDropPercent: number | null;
  temporalDispersionPercent: number | null;
  isNormal: boolean;
  axonalLoss: boolean;
  demyelination: boolean;
  conductionBlock: boolean;
  diagnosticSummary: string;
  recordedAt: string;
}

export interface CreateNcsStudyDto {
  patientId?: number;
  nerveName: string;
  studyType: NcsStudyType;
  distanceMm: number;
  distalSite: NcsSegmentMeasurement;
  proximalSite?: NcsSegmentMeasurement;
  skinTemperatureCelsius?: number;
}

export type TycType = 'MOTOR_SIMPLE' | 'MOTOR_COMPLEX' | 'VOCAL_SIMPLE' | 'VOCAL_COMPLEX';

export type TouretteTrigger =
  | 'STRESS'
  | 'EXCITEMENT'
  | 'ANGER'
  | 'FATIGUE'
  | 'ILLNESS'
  | 'BOREDOM'
  | 'SENSORY_ENVIRONMENT'
  | 'REBOUND_EFFECT';

export interface TouretteSyndrome {
  id: number;
  patientId: number;
  tycType: TycType;
  recordedAt: string;
  severityScale: number;
  premonitoryUrgeLevel: number;
  triggers: TouretteTrigger[];
  notes: string | null;
  medicationTaken: string | null;
}

export interface CreateTouretteSyndromeDto {
  tycType: TycType;
  severityScale: number;
  premonitoryUrgeLevel: number;
  triggers?: TouretteTrigger[];
  notes?: string;
  medicationTaken?: string;
}

export type UpdateTouretteSyndromeDto = Partial<CreateTouretteSyndromeDto>;

export interface Patient {
  id: number;
  doctorId: number;
  name: string;
  dateOfBirth: string | null;
  age: number | null;
  gender: string;
  phone: string | null;
  email: string | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
  medicalHistory: PatientHistory[];
  familyHistory: FamilyHistory[];
  edssAssessments: EdssAssessment[];
  migraineLogs: MigraineLog[];
  seizureLogs: SeizureLog[];
  ncsStudies: NcsStudy[];
  touretteSyndrom: TouretteSyndrome[];
}

export interface CreatePatientDto {
  name: string;
  dateOfBirth: string;
  gender: string;
  phone?: string;
  email?: string;
  notes?: string;
  edss?: EdssAssessmentInput;
  migraineLog?: Omit<CreateMigraineLogDto, 'patientId'>;
  seizureLog?: Omit<CreateSeizureLogDto, 'patientId'>;
}

export interface UpdatePatientDto {
  notes: string;
  edss?: EdssAssessmentInput;
}

export interface CreatePatientHistoryDto {
  patientId?: number;
  disorder: string;
  description?: string;
  diagnosisDate?: string;
  severity?: string;
  medications?: string;
}

export interface CreateFamilyHistoryDto {
  patientId?: number;
  diseaseType: string;
  relation: string;
  severity?: string;
  notes?: string;
}

export interface ImportCsvResponse {
  imported: number;
  skipped: number;
  errors: { row: number; reason: string }[];
}

export interface SearchPatientsParams {
  query?: string;
  // Comma-separated PatientRecordType values; patient must have ALL of them.
  recordTypes?: string;
  page?: number;
  pageSize?: number;
  sortBy?: string;
  order?: 'ASC' | 'DESC';
}

export interface PatientSearchResult {
  patients: Patient[];
  total: number;
}
