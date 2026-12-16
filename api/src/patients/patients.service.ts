import {
  Inject,
  Injectable,
  NotFoundException,
  BadRequestException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, Repository } from 'typeorm';
import { PinoLogger } from 'nestjs-pino';
import { ClientGrpc } from '@nestjs/microservices';
import { errorHandler } from './decorators/error-handler-decorator';
import { Patient } from './entities/patient.entity';
import { PatientHistory } from './entities/patient-history.entity';
import { FamilyHistory, DiseaseType } from './entities/family-history.entity';
import { EdssAssesment } from './entities/edss-assesment.entity';
import { MigraineLog } from './entities/migraine-log.entity';
import { SeizureLog } from './entities/seizure-log.entity';
import { NcsStudy, NcsStudyType } from './entities/ncs-study.entity';
import { User } from 'src/user/entities/user.entity';
import {
  CreatePatientDto,
  CreatePatientHistoryDto,
  CreateFamilyHistoryDto,
  CreateMigraineLogDto,
  CreateSeizureLogDto,
  CreateNcsStudyDto,
  ImportCsvResponseDto,
  CsvImportErrorDto,
  UpdatePatientDto,
} from './dtos';
import {
  CALCULATOR_SERVICE_NAME,
  CalculatorServiceClient,
} from 'src/calculator-client/generated/calculator';
import {
  PatientCreateForbiddenException,
  UserNotFoundException,
  PatientNotFoundException,
  AccessToPatientForbiddenException,
} from 'src/common/exceptions';
import { dateValidation } from './utils/validation';
import { SearchPatientDto } from './dtos/search-patient.dto';
import { PatientSearchResult } from './interfaces/search-result.interface';
import { RoleEnum } from 'src/auth/enums/role.enum';
import {
  PatientRecordType,
  isPatientRecordType,
} from './enums/patient-record-type';
import { CreateTouretteSyndromeDto } from './dtos/create-tourette-syndrome.dto';
import { TycType } from './enums/touretteTycType';
import { TouretteTrigger } from './enums/touretteTrigger';
import { TouretteSyndrome } from './entities/tourette-syndrome.entity';
import { UpdateTouretteSyndromeDto } from './dtos/update-tourette-syndrome.dto';
import {
  MedicalRecordFactory,
  MedicalRecordType,
} from './factories/medical-record.factory';
import { PatientRecords } from './interfaces/medical-records.interface';
import { maskString } from './utils/masking';
import { formatToTitleCase } from './utils/format-to-title-case';
import { calculateAge, isValidAge, MAX_PATIENT_AGE } from './utils/age';
import {
  ParsedCsvRecord,
  ParsedCsvRow,
} from './interfaces/parsed-csv-row.interface';
import {
  PATIENT_CSV_COLUMNS,
  PATIENT_CSV_COLUMN_KEYS,
  FIRST_ROW_PATIENT_DATA,
  PatientCsvColumn,
} from './utils/patient-csv-columns';
import {
  MotorFeature,
  OnsetVector,
  SeizureTrigger,
} from './enums/seizureEnums';

@Injectable()
export class PatientsService implements OnModuleInit {
  private calculatorService: CalculatorServiceClient;

  constructor(
    @InjectRepository(Patient) private patientRepository: Repository<Patient>,
    @InjectRepository(PatientHistory)
    private patientHistoryRepository: Repository<PatientHistory>,
    @InjectRepository(FamilyHistory)
    private familyHistoryRepository: Repository<FamilyHistory>,
    @InjectRepository(EdssAssesment)
    private edssAssessmentRepository: Repository<EdssAssesment>,
    @InjectRepository(MigraineLog)
    private migraineLogRepository: Repository<MigraineLog>,
    @InjectRepository(SeizureLog)
    private seizureLogRepository: Repository<SeizureLog>,
    @InjectRepository(NcsStudy)
    private ncsStudyRepository: Repository<NcsStudy>,
    @InjectRepository(TouretteSyndrome)
    private touretteSyndromeRepository: Repository<TouretteSyndrome>,
    @InjectRepository(User) private userRepository: Repository<User>,
    private readonly logger: PinoLogger,
    @Inject('CALCULATOR_PACKAGE') private readonly calculatorClient: ClientGrpc,
    private readonly medicalRecordGenerator: MedicalRecordFactory,
  ) {}

  onModuleInit() {
    this.calculatorService =
      this.calculatorClient.getService<CalculatorServiceClient>(
        CALCULATOR_SERVICE_NAME,
      );
  }

  @errorHandler
  // `options.age` is only used by the CSV import, where the file has an age
  // but no date of birth. When a date of birth is given, the age is always
  // calculated from it.
  async createPatient(
    doctorId: number,
    createPatientDto: CreatePatientDto,
    options: { age?: number } = {},
  ): Promise<Patient> {
    // Verify doctor exists and has appropriate role

    const doctor = await this.findUserById(doctorId);
    // Check if user is a doctor (role check)
    if (!doctor.role || doctor.role.id !== 1) {
      // this is not good approach, we need to check role based on ID, not name
      this.logger.warn(
        `User ${doctorId} attempted to create patient without doctor role`,
      );
      throw new PatientCreateForbiddenException();
    }
    // add validation for patients
    const dateOfBirth = createPatientDto.dateOfBirth
      ? dateValidation(createPatientDto.dateOfBirth, 'dateOfBirth')
      : null;
    if (options.age !== undefined && !isValidAge(options.age)) {
      throw new BadRequestException(
        `age must be a whole number between 0 and ${MAX_PATIENT_AGE}`,
      );
    }

    // Build (and validate) any embedded initial records before saving the
    // patient, so an invalid one fails before persisting anything.
    const edssBuilder = this.medicalRecordGenerator.generateMedicalRecord(
      MedicalRecordType.EDSS_ASSESSMENT,
    );
    const seizureBuilder = this.medicalRecordGenerator.generateMedicalRecord(
      MedicalRecordType.SEIZURE_LOG,
    );
    const migraineBuilder = this.medicalRecordGenerator.generateMedicalRecord(
      MedicalRecordType.MIGRAINE_LOG,
    );
    const edssAssessment = createPatientDto.edss
      ? await edssBuilder.build(createPatientDto.edss)
      : undefined;
    const migraineLog = createPatientDto.migraineLog
      ? await migraineBuilder.build(createPatientDto.migraineLog)
      : undefined;
    const seizureLog = createPatientDto.seizureLog
      ? await seizureBuilder.build(createPatientDto.seizureLog)
      : undefined;

    const patient = new Patient();
    patient.doctor = doctor;
    patient.name = createPatientDto.name;
    patient.dateOfBirth = dateOfBirth;
    patient.age = dateOfBirth
      ? calculateAge(dateOfBirth)
      : (options.age ?? null);
    patient.gender = createPatientDto.gender;
    patient.phone = createPatientDto.phone || null;
    patient.email = createPatientDto.email || null;
    patient.notes = createPatientDto.notes;

    const savedPatient = await this.patientRepository.save(patient);
    this.logger.info(
      `Patient record ${savedPatient.id} created by doctor ${doctorId}`,
    );

    if (edssAssessment) {
      edssAssessment.patientId = savedPatient.id;
      await this.edssAssessmentRepository.save(edssAssessment);
    }

    if (migraineLog) {
      migraineLog.patientId = savedPatient.id;
      await this.migraineLogRepository.save(migraineLog);
      this.logger.info(`Migraine log added to patient ${savedPatient.id}`);
    }

    if (seizureLog) {
      seizureLog.patientId = savedPatient.id;
      await this.seizureLogRepository.save(seizureLog);
      this.logger.info(`Seizure log added to patient ${savedPatient.id}`);
    }

    return savedPatient;
  }

  // Free-text search bar: matches a single query term against name, email
  // and phone with OR semantics (any field matching is a hit). The record
  // type checklist is ANDed on top: the patient must have at least one
  // record of every selected type. Results are scoped to the requesting
  // doctor's own patients unless they're a Support Engineer.
  @errorHandler
  async search(
    doctorId: number,
    roleName: string,
    searchPatient: SearchPatientDto,
  ): Promise<PatientSearchResult> {
    const page =
      searchPatient.options?.page && searchPatient.options.page > 0
        ? searchPatient.options.page
        : 1;
    const pageSize =
      searchPatient.options?.pageSize && searchPatient.options.pageSize > 0
        ? searchPatient.options.pageSize
        : 20;

    const qb = this.patientRepository
      .createQueryBuilder('patient')
      .leftJoinAndSelect('patient.medicalHistory', 'medicalHistory')
      .leftJoinAndSelect('patient.familyHistory', 'familyHistory')
      .leftJoinAndSelect('patient.edssAssessments', 'edssAssessments')
      .leftJoinAndSelect('patient.migraineLogs', 'migraineLogs')
      .leftJoinAndSelect('patient.seizureLogs', 'seizureLogs')
      .leftJoinAndSelect('patient.ncsStudies', 'ncsStudies')
      .leftJoinAndSelect('patient.touretteSyndrom', 'touretteSyndrom');

    if (roleName !== RoleEnum.SUPPORT_ENGINEER) {
      qb.andWhere('patient.doctorId = :doctorId', { doctorId });
    }

    const term = searchPatient.query?.trim();
    if (term) {
      qb.andWhere(
        new Brackets((qb2) => {
          qb2
            .where('patient.name LIKE :term', { term: `%${term}%` })
            .orWhere('patient.email LIKE :term', { term: `%${term}%` })
            .orWhere('patient.phone LIKE :term', { term: `%${term}%` });

          const numericId = Number(term);
          if (Number.isInteger(numericId)) {
            qb2.orWhere('patient.id = :id', { id: numericId });
          }
        }),
      );
    }

    // Each record type is already LEFT JOINed under an alias equal to its
    // enum value, so "has at least one" is just a non-null id on that join.
    // A patient who has records of a type has them on every joined row, so
    // this keeps their full set of records loaded.
    for (const recordType of this.resolveRecordTypes(
      searchPatient.recordTypes,
    )) {
      qb.andWhere(`${recordType}.id IS NOT NULL`);
    }

    const sortColumn = this.resolveSearchSortColumn(
      searchPatient.options?.sortBy,
    );
    const sortOrder = searchPatient.options?.order === 'ASC' ? 'ASC' : 'DESC';

    const [patients, total] = await qb
      .orderBy(`patient.${sortColumn}`, sortOrder)
      .skip((page - 1) * pageSize)
      .take(pageSize)
      .getManyAndCount();

    if (roleName === RoleEnum.SUPPORT_ENGINEER && total > 0) {
      for (const patient of patients) {
        patient.name = maskString(patient.name);
      }
    }

    this.logger.info(
      `Patient search by user ${doctorId} (role: ${roleName}): "${term ?? ''}" matched ${total} result(s)`,
    );

    return { patients, total };
  }

  // Record types end up interpolated into raw SQL, so anything outside the
  // enum is rejected rather than silently dropped.
  private resolveRecordTypes(recordTypes?: string[]): PatientRecordType[] {
    const unique = [...new Set(recordTypes ?? [])];
    const invalid = unique.filter((type) => !isPatientRecordType(type));
    if (invalid.length) {
      throw new BadRequestException(
        `Invalid record type(s): ${invalid.join(', ')}. Allowed: ${Object.values(PatientRecordType).join(', ')}`,
      );
    }
    return unique as PatientRecordType[];
  }

  // orderBy() takes a raw column name, so the sort field must come from an
  // allowlist rather than being interpolated directly from user input.
  private resolveSearchSortColumn(sort?: string): string {
    const allowedColumns = [
      'id',
      'name',
      'email',
      'createdAt',
      'updatedAt',
      'dateOfBirth',
    ];
    return sort && allowedColumns.includes(sort) ? sort : 'createdAt';
  }

  async findUserById(userId: number): Promise<User> {
    const user = await this.userRepository.findOne({
      where: { id: userId },
      relations: ['role'],
    });
    if (!user) {
      throw new UserNotFoundException(userId);
    }
    return user;
  }

  @errorHandler
  async addPatientHistory(
    doctorId: number,
    createHistoryDto: CreatePatientHistoryDto,
  ): Promise<PatientHistory> {
    // Verify patient exists
    const patient = await this.patientRepository.findOne({
      where: { id: createHistoryDto.patientId },
    });
    if (!patient) {
      throw new PatientNotFoundException(createHistoryDto.patientId);
    }

    // Verify that the requester is the doctor who created this patient
    if (patient.doctorId !== doctorId) {
      this.logger.warn(
        `Doctor ${doctorId} attempted to access patient ${createHistoryDto.patientId} created by doctor ${patient.doctorId}`,
      );
      throw new AccessToPatientForbiddenException();
    }

    // errorHandler required fields
    if (!createHistoryDto.disorder) {
      throw new BadRequestException('Disorder field is required');
    }

    const history = new PatientHistory();
    history.patientId = createHistoryDto.patientId;
    history.disorder = createHistoryDto.disorder;
    history.description = createHistoryDto.description || '';
    history.diagnosisDate = createHistoryDto.diagnosisDate || null;
    history.severity = createHistoryDto.severity || 'moderate';
    history.medications = createHistoryDto.medications || '';

    const savedHistory = await this.patientHistoryRepository.save(history);
    this.logger.info(
      `History record added to patient ${createHistoryDto.patientId}: ${createHistoryDto.disorder}`,
    );

    return savedHistory;
  }

  @errorHandler
  async addFamilyHistory(
    doctorId: number,
    createFamilyHistoryDto: CreateFamilyHistoryDto,
  ): Promise<FamilyHistory> {
    // Verify patient exists
    const patient = await this.patientRepository.findOne({
      where: { id: createFamilyHistoryDto.patientId },
    });
    if (!patient) {
      throw new PatientNotFoundException(createFamilyHistoryDto.patientId);
    }

    // Verify that the requester is the doctor who created this patient
    if (patient.doctorId !== doctorId) {
      this.logger.warn(
        `Doctor ${doctorId} attempted to access patient ${createFamilyHistoryDto.patientId}`,
      );
      throw new AccessToPatientForbiddenException();
    }

    // errorHandler required fields
    if (!createFamilyHistoryDto.diseaseType) {
      throw new BadRequestException('Disease type is required');
    }
    const diseaseTypes = Object.values(DiseaseType) as string[];
    if (!diseaseTypes.includes(createFamilyHistoryDto.diseaseType)) {
      throw new BadRequestException(
        `Invalid disease type. Allowed values: ${diseaseTypes.join(', ')}`,
      );
    }
    if (!createFamilyHistoryDto.relation) {
      throw new BadRequestException(
        'Relation is required (e.g., Mother, Father, Sibling)',
      );
    }

    const familyHistory = new FamilyHistory();
    familyHistory.patientId = createFamilyHistoryDto.patientId;
    familyHistory.diseaseType = createFamilyHistoryDto.diseaseType;
    familyHistory.relation = createFamilyHistoryDto.relation;
    familyHistory.severity = createFamilyHistoryDto.severity || 'moderate';
    familyHistory.notes = createFamilyHistoryDto.notes || '';

    const savedFamilyHistory =
      await this.familyHistoryRepository.save(familyHistory);
    this.logger.info(
      `Family history added to patient ${createFamilyHistoryDto.patientId}: ${createFamilyHistoryDto.diseaseType}`,
    );

    return savedFamilyHistory;
  }

  @errorHandler
  async createNcsStudy(
    userId: number,
    patientId: number,
    request: CreateNcsStudyDto,
  ): Promise<Patient> {
    const patient = await this.patientRepository.findOne({
      where: { id: patientId },
    });
    if (!patient) {
      throw new PatientNotFoundException(patientId);
    }

    if (patient.doctorId !== userId) {
      this.logger.warn(
        `Doctor ${userId} attempted to access patient ${patientId} created by doctor ${patient.doctorId}`,
      );
      throw new AccessToPatientForbiddenException();
    }

    const ncsStudy = await this.medicalRecordGenerator
      .generateMedicalRecord(MedicalRecordType.NCS_STUDY)
      .build(request);
    ncsStudy.patientId = patientId;

    await this.ncsStudyRepository.save(ncsStudy);
    this.logger.info(
      `NCS study (${request.nerveName}) added to patient ${patientId}`,
    );

    return this.getPatient(userId, patientId);
  }

  @errorHandler
  async addMigraineLog(
    doctorId: number,
    createMigraineLogDto: CreateMigraineLogDto,
  ): Promise<MigraineLog> {
    // Verify patient exists
    const patient = await this.patientRepository.findOne({
      where: { id: createMigraineLogDto.patientId },
    });
    if (!patient) {
      throw new PatientNotFoundException(createMigraineLogDto.patientId);
    }

    // Verify that the requester is the doctor who created this patient
    if (patient.doctorId !== doctorId) {
      this.logger.warn(
        `Doctor ${doctorId} attempted to access patient ${createMigraineLogDto.patientId} created by doctor ${patient.doctorId}`,
      );
      throw new AccessToPatientForbiddenException();
    }
    const migraineLogBuilder =
      this.medicalRecordGenerator.generateMedicalRecord(
        MedicalRecordType.MIGRAINE_LOG,
      );
    const migraineLog = await migraineLogBuilder.build(createMigraineLogDto);
    migraineLog.patientId = createMigraineLogDto.patientId;

    const savedMigraineLog = await this.migraineLogRepository.save(migraineLog);
    this.logger.info(
      `Migraine log added to patient ${createMigraineLogDto.patientId}`,
    );

    return savedMigraineLog;
  }

  @errorHandler
  async getPatientMigraineLogs(
    doctorId: number,
    patientId: number,
  ): Promise<MigraineLog[]> {
    // Verify permissions first
    const patient = await this.patientRepository.findOne({
      where: { id: patientId },
    });
    if (!patient) {
      throw new PatientNotFoundException(patientId);
    }

    if (patient.doctorId !== doctorId) {
      throw new AccessToPatientForbiddenException();
    }

    return this.migraineLogRepository.find({
      where: { patientId },
      order: { occurredAt: 'DESC' },
    });
  }

  @errorHandler
  async addSeizureLog(
    doctorId: number,
    createSeizureLogDto: CreateSeizureLogDto,
  ): Promise<SeizureLog> {
    // Verify patient exists
    const patient = await this.patientRepository.findOne({
      where: { id: createSeizureLogDto.patientId },
    });
    if (!patient) {
      throw new PatientNotFoundException(createSeizureLogDto.patientId);
    }

    // Verify that the requester is the doctor who created this patient
    if (patient.doctorId !== doctorId) {
      this.logger.warn(
        `Doctor ${doctorId} attempted to access patient ${createSeizureLogDto.patientId} created by doctor ${patient.doctorId}`,
      );
      throw new AccessToPatientForbiddenException();
    }

    const seizureLog = await this.medicalRecordGenerator
      .generateMedicalRecord(MedicalRecordType.SEIZURE_LOG)
      .build(createSeizureLogDto);
    seizureLog.patientId = createSeizureLogDto.patientId;

    const savedSeizureLog = await this.seizureLogRepository.save(seizureLog);
    this.logger.info(
      `Seizure log added to patient ${createSeizureLogDto.patientId}`,
    );

    return savedSeizureLog;
  }

  @errorHandler
  async getPatientSeizureLogs(
    doctorId: number,
    patientId: number,
  ): Promise<SeizureLog[]> {
    // Verify permissions first
    const patient = await this.patientRepository.findOne({
      where: { id: patientId },
    });
    if (!patient) {
      throw new PatientNotFoundException(patientId);
    }

    if (patient.doctorId !== doctorId) {
      throw new AccessToPatientForbiddenException();
    }

    return this.seizureLogRepository.find({
      where: { patientId },
      order: { ictusStart: 'DESC' },
    });
  }

  @errorHandler
  async addNcsStudy(
    doctorId: number,
    createNcsStudyDto: CreateNcsStudyDto,
  ): Promise<NcsStudy> {
    // Verify patient exists
    const patient = await this.patientRepository.findOne({
      where: { id: createNcsStudyDto.patientId },
    });
    if (!patient) {
      throw new PatientNotFoundException(createNcsStudyDto.patientId);
    }

    // Verify that the requester is the doctor who created this patient
    if (patient.doctorId !== doctorId) {
      this.logger.warn(
        `Doctor ${doctorId} attempted to access patient ${createNcsStudyDto.patientId} created by doctor ${patient.doctorId}`,
      );
      throw new AccessToPatientForbiddenException();
    }

    const ncsStudy = await this.medicalRecordGenerator
      .generateMedicalRecord(MedicalRecordType.NCS_STUDY)
      .build(createNcsStudyDto);
    ncsStudy.patientId = createNcsStudyDto.patientId;

    const savedNcsStudy = await this.ncsStudyRepository.save(ncsStudy);
    this.logger.info(
      `NCS study (${createNcsStudyDto.nerveName}) added to patient ${createNcsStudyDto.patientId}`,
    );

    return savedNcsStudy;
  }

  @errorHandler
  async getPatientNcsStudies(
    doctorId: number,
    patientId: number,
  ): Promise<NcsStudy[]> {
    // Verify permissions first
    const patient = await this.patientRepository.findOne({
      where: { id: patientId },
    });
    if (!patient) {
      throw new PatientNotFoundException(patientId);
    }

    if (patient.doctorId !== doctorId) {
      throw new AccessToPatientForbiddenException();
    }

    return this.ncsStudyRepository.find({
      where: { patientId },
      order: { recordedAt: 'DESC' },
    });
  }

  // Each CSV row is sent through the same calculator path as a manually
  // entered study - rows that fail validation or calculation are recorded
  // as errors rather than aborting the whole import.
  @errorHandler
  async importNcsStudiesCsv(
    doctorId: number,
    patientId: number,
    fileBuffer: Buffer,
  ): Promise<ImportCsvResponseDto> {
    const patient = await this.patientRepository.findOne({
      where: { id: patientId },
    });
    if (!patient) {
      throw new PatientNotFoundException(patientId);
    }
    if (patient.doctorId !== doctorId) {
      throw new AccessToPatientForbiddenException();
    }

    const lines = fileBuffer
      .toString('utf8')
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length > 0);

    const result = new ImportCsvResponseDto();
    result.imported = 0;
    result.skipped = 0;
    result.errors = [];

    if (lines.length < 2) {
      result.errors.push({
        row: 0,
        reason: 'CSV file is empty or has no data rows',
      });
      return result;
    }

    const dataRows = lines.slice(1);

    for (const [i, row] of dataRows.entries()) {
      const rowNum = i + 2;
      const dto = this.parseNcsStudyCsvRow(row);
      if (!dto) {
        result.skipped++;
        result.errors.push({
          row: rowNum,
          reason:
            'Missing or invalid some required fields while importing CSV data',
        });
        continue;
      }

      try {
        const ncsStudy = await this.medicalRecordGenerator
          .generateMedicalRecord(MedicalRecordType.NCS_STUDY)
          .build(dto);
        ncsStudy.patientId = patientId;
        await this.ncsStudyRepository.save(ncsStudy);
        result.imported++;
      } catch (err) {
        result.skipped++;
        result.errors.push({
          row: rowNum,
          reason: `Failed to import NCS study (nerve: ${dto.nerveName}): ${(err as Error).message}`,
        });
      }
    }

    this.logger.info(
      `NCS CSV import for patient ${patientId} by doctor ${doctorId}: ${result.imported} studies imported, ${result.skipped} rows skipped`,
    );

    return result;
  }

  // Expected columns (header row is skipped, not validated by name):
  // nerveName,studyType,distanceMm,distalLatencyMs,distalAmplitude,
  // distalDurationMs,proximalLatencyMs,proximalAmplitude,proximalDurationMs,
  // skinTemperatureCelsius
  private parseNcsStudyCsvRow(
    line: string,
  ): Omit<CreateNcsStudyDto, 'patientId'> | null {
    const cols = this.parseCsvLine(line);
    const nerveName = cols[0]?.trim() ?? '';
    const studyTypeRaw = cols[1]?.trim().toUpperCase() ?? '';
    const distanceMm = parseFloat(cols[2]);
    const distalLatencyMs = parseFloat(cols[3]);
    const distalAmplitude = parseFloat(cols[4]);

    if (
      !nerveName ||
      (studyTypeRaw !== NcsStudyType.MOTOR &&
        studyTypeRaw !== NcsStudyType.SENSORY) ||
      isNaN(distanceMm) ||
      isNaN(distalLatencyMs) ||
      isNaN(distalAmplitude)
    ) {
      return null;
    }

    const distalDurationMs = parseFloat(cols[5]);
    const proximalLatencyMs = parseFloat(cols[6]);
    const proximalAmplitude = parseFloat(cols[7]);
    const proximalDurationMs = parseFloat(cols[8]);
    const skinTemperatureCelsius = parseFloat(cols[9]);

    const dto: Omit<CreateNcsStudyDto, 'patientId'> = {
      nerveName,
      studyType: studyTypeRaw as NcsStudyType,
      distanceMm,
      distalSite: {
        latencyMs: distalLatencyMs,
        amplitude: distalAmplitude,
        durationMs: isNaN(distalDurationMs) ? undefined : distalDurationMs,
      },
    };

    if (!isNaN(proximalLatencyMs) && !isNaN(proximalAmplitude)) {
      dto.proximalSite = {
        latencyMs: proximalLatencyMs,
        amplitude: proximalAmplitude,
        durationMs: isNaN(proximalDurationMs) ? undefined : proximalDurationMs,
      };
    }

    if (!isNaN(skinTemperatureCelsius)) {
      dto.skinTemperatureCelsius = skinTemperatureCelsius;
    }

    return dto;
  }

  @errorHandler
  async getPatient(
    doctorId: number,
    patientId: number,
    roleName?: string,
  ): Promise<Patient> {
    const patient = await this.patientRepository.findOne({
      where: { id: patientId },
      relations: [
        'medicalHistory',
        'familyHistory',
        'edssAssessments',
        'migraineLogs',
        'seizureLogs',
        'ncsStudies',
        'touretteSyndrom',
        'doctor',
      ],
    });

    if (!patient) {
      throw new NotFoundException(`Patient with ID ${patientId} not found`);
    }

    // Support Engineers have read access to every patient (same as search);
    // everyone else may only access patients they created.
    if (
      roleName !== RoleEnum.SUPPORT_ENGINEER &&
      patient.doctorId !== doctorId
    ) {
      this.logger.warn(
        `Doctor ${doctorId} attempted to access patient ${patientId} created by doctor ${patient.doctorId}`,
      );
      throw new AccessToPatientForbiddenException();
    }

    return patient;
  }

  @errorHandler
  async getPatientMedicalHistory(
    doctorId: number,
    patientId: number,
  ): Promise<PatientHistory[]> {
    // Verify permissions first
    const patient = await this.patientRepository.findOne({
      where: { id: patientId },
    });
    if (!patient) {
      throw new PatientNotFoundException(patientId);
    }

    if (patient.doctorId !== doctorId) {
      throw new AccessToPatientForbiddenException();
    }

    const history = await this.patientHistoryRepository.find({
      where: { patientId },
      order: { recordedAt: 'DESC' },
    });

    return history;
  }

  @errorHandler
  async getPatientFamilyHistory(
    doctorId: number,
    patientId: number,
  ): Promise<FamilyHistory[]> {
    // Verify permissions first
    const patient = await this.patientRepository.findOne({
      where: { id: patientId },
    });
    if (!patient) {
      throw new PatientNotFoundException(patientId);
    }

    if (patient.doctorId !== doctorId) {
      throw new AccessToPatientForbiddenException();
    }

    const familyHistory = await this.familyHistoryRepository.find({
      where: { patientId },
      order: { recordedAt: 'DESC' },
    });

    return familyHistory;
  }

  async getPatientEdssAssessments(
    doctorId: number,
    patientId: number,
  ): Promise<EdssAssesment[]> {
    // Verify permissions first
    const patient = await this.patientRepository.findOne({
      where: { id: patientId },
    });
    if (!patient) {
      throw new PatientNotFoundException(patientId);
    }

    if (patient.doctorId !== doctorId) {
      throw new AccessToPatientForbiddenException();
    }

    return this.edssAssessmentRepository.find({
      where: { patientId },
      order: { assessedAt: 'DESC' },
    });
  }

  @errorHandler
  async updatePatient(
    doctorId: number,
    patientId: number,
    updatePatientDto: UpdatePatientDto,
  ): Promise<Patient> {
    const patient = await this.patientRepository.findOne({
      where: { id: patientId },
    });
    if (!patient) {
      throw new PatientNotFoundException(patientId);
    }

    if (patient.doctorId !== doctorId) {
      throw new AccessToPatientForbiddenException();
    }

    // Build (and validate) the EDSS assessment before saving, so an invalid
    // assessment doesn't let the notes update partially apply.
    const edssBuilder = this.medicalRecordGenerator.generateMedicalRecord(
      MedicalRecordType.EDSS_ASSESSMENT,
    );
    const edssAssessment = updatePatientDto.edss
      ? await edssBuilder.build(updatePatientDto.edss)
      : null;

    patient.notes = updatePatientDto.notes;
    const updatedPatient = await this.patientRepository.save(patient);
    this.logger.info(
      `Patient ${patientId} notes updated by doctor ${doctorId}`,
    );

    if (edssAssessment) {
      edssAssessment.patientId = patientId;
      await this.edssAssessmentRepository.save(edssAssessment);
    }

    return updatedPatient;
  }

  @errorHandler
  async deletePatient(doctorId: number, patientId: number): Promise<void> {
    const patient = await this.patientRepository.findOne({
      where: { id: patientId },
    });
    if (!patient) {
      throw new PatientNotFoundException(patientId);
    }

    if (patient.doctorId !== doctorId) {
      throw new AccessToPatientForbiddenException();
    }

    // Delete associated histories (cascade handled by database, but explicit for clarity)
    await this.patientHistoryRepository.delete({ patientId });
    await this.familyHistoryRepository.delete({ patientId });
    await this.migraineLogRepository.delete({ patientId });
    await this.seizureLogRepository.delete({ patientId });
    await this.ncsStudyRepository.delete({ patientId });
    await this.patientRepository.delete({ id: patientId });

    this.logger.info(`Patient ${patientId} deleted by doctor ${doctorId}`);
  }

  @errorHandler
  async exportPatientDataCsv(
    userId: number,
    roleName: string,
  ): Promise<string> {
    const qb = this.patientRepository
      .createQueryBuilder('patient')
      .leftJoinAndSelect('patient.medicalHistory', 'medicalHistory')
      .leftJoinAndSelect('patient.familyHistory', 'familyHistory')
      .leftJoinAndSelect('patient.seizureLogs', 'seizureLogs')
      .leftJoinAndSelect('patient.touretteSyndrom', 'touretteSyndrom');

    if (roleName === RoleEnum.DOCTOR) {
      qb.where('patient.doctorId = :userId', { userId });
    }
    const patients = await qb.getMany();
    // The name identifies the patient, so it is only exported for the treating
    // doctor and for admins (who can see everything). Support Engineers
    // (researchers) get it empty. The date of birth is never exported - only
    // the age is.
    const includeIdentity =
      roleName === RoleEnum.DOCTOR || roleName === RoleEnum.ADMIN;
    const csvLines: string[] = [
      PATIENT_CSV_COLUMN_KEYS.map((key) => PATIENT_CSV_COLUMNS[key]).join(','),
    ];

    for (const patient of patients) {
      const medicalRows = patient.medicalHistory ?? [];
      const familyRows = patient.familyHistory ?? [];
      const seizureRows = patient.seizureLogs ?? [];
      const touretteRows = patient.touretteSyndrom ?? [];
      const maxRows = Math.max(
        medicalRows.length,
        familyRows.length,
        seizureRows.length,
        touretteRows.length,
        1,
      );

      for (let rowIndex = 0; rowIndex < maxRows; rowIndex++) {
        const medicalRow = medicalRows[rowIndex];
        const familyRow = familyRows[rowIndex];
        const seizureRow = seizureRows[rowIndex];
        const touretteRow = touretteRows[rowIndex];
        const isFirstRow = rowIndex === 0;
        const exportIdentity = isFirstRow && includeIdentity;

        const dataMap: Record<PatientCsvColumn, string | Date | undefined> = {
          name: exportIdentity ? patient.name : '',
          age: isFirstRow ? `${patient.age ?? ''}` : '',
          notes: isFirstRow ? patient.notes : '',
          createdAt: isFirstRow ? patient.createdAt : '',
          updatedAt: isFirstRow ? patient.updatedAt : '',
          gender: patient.gender ?? '',
          disorder: medicalRow?.disorder,
          description: medicalRow?.description,
          diagnosisDate: medicalRow?.diagnosisDate,
          medSeverity: medicalRow?.severity,
          medications: medicalRow?.medications,
          medRecordedAt: medicalRow?.recordedAt,
          familyDiseaseType: familyRow?.diseaseType,
          familyRelation: familyRow?.relation,
          familySeverity: familyRow?.severity,
          familyNotes: familyRow?.notes,
          familyRecordedAt: familyRow?.recordedAt,
          onsetVector: seizureRow?.onsetVector,
          motorFeatures:
            seizureRow?.motorFeatures?.map(formatToTitleCase).join(', ') ?? '',
          ictusStart: this.formatCsvDateTime(seizureRow?.ictusStart),
          ictusEnd: this.formatCsvDateTime(seizureRow?.ictusEnd),
          ictusDuration: `${seizureRow?.ictusDurationSeconds ?? ''}`,
          postictalDuration: `${seizureRow?.postictalDurationMinutes ?? ''}`,
          triggers:
            seizureRow?.triggers?.map(formatToTitleCase).join(', ') ?? '',
          seizureRecordedAt: seizureRow?.recordedAt ?? '',
          tycType: touretteRow?.tycType
            ? formatToTitleCase(touretteRow.tycType)
            : '',
          touretteRecordedAt: touretteRow?.recordedAt,
          touretteSeverityScale: `${touretteRow?.severityScale ?? ''}`,
          touretteTriggers:
            touretteRow?.triggers?.map(formatToTitleCase).join(', ') ?? '',
          touretteUrgeLevel: `${touretteRow?.premonitoryUrgeLevel ?? ''}`,
          touretteMedication: touretteRow?.medicationTaken,
        };

        const row = PATIENT_CSV_COLUMN_KEYS.map((key) =>
          this.checkCsvFieldOrEscape(dataMap[key] ?? ''),
        );

        csvLines.push(row.join(','));
      }
    }

    const result = csvLines.join('\n');

    this.logger.info(`CSV exported by user ${userId} (role: ${roleName})`);
    return result;
  }

  private checkCsvFieldOrEscape(value: string | Date): string {
    if (value == null) return '';
    const str = String(value);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  private formatCsvDateTime(value: Date | string | null | undefined): string {
    if (!value) return '';
    return value instanceof Date ? value.toISOString() : String(value);
  }

  // Imports a CSV in the same layout as exportPatientDataCsv. Rows are grouped
  // into patients (a row with any patient-level column filled starts a new
  // one) and every patient goes through createPatient. If that fails, the
  // patient and all of its rows are skipped and the import continues with the
  // next patient. Record-level failures (history, family history, seizure,
  // Tourette) are reported per row without dropping the patient.
  async importCsvData(
    doctorId: number,
    fileBuffer: Buffer,
  ): Promise<ImportCsvResponseDto> {
    const result = new ImportCsvResponseDto();
    result.imported = 0;
    result.skipped = 0;
    result.errors = [];

    const records = this.parseCsvRecords(fileBuffer.toString('utf8'));
    if (records.length < 2) {
      result.errors.push({
        row: 0,
        reason: 'CSV file is empty or has no data rows',
      });
      return result;
    }

    const [headerRecord, ...dataRecords] = records;
    const columnIndex = this.mapCsvHeader(headerRecord.cols);
    if (!columnIndex) {
      result.errors.push({
        row: headerRecord.line,
        reason:
          'CSV header does not match the patient export format (no known columns found)',
      });
      return result;
    }

    const patientBlocks: ParsedCsvRecord[][] = [];
    for (const record of dataRecords) {
      const fields = this.toParsedCsvRow(record.cols, columnIndex);
      const parsed: ParsedCsvRecord = { line: record.line, fields };

      if (FIRST_ROW_PATIENT_DATA.some((key) => fields[key])) {
        patientBlocks.push([parsed]);
      } else if (patientBlocks.length > 0) {
        patientBlocks[patientBlocks.length - 1].push(parsed);
      } else {
        result.skipped++;
        result.errors.push({
          row: record.line,
          reason:
            'Row skipped: no active patient context (patient columns are empty)',
        });
        this.logger.warn(
          `CSV import by doctor ${doctorId}: row ${record.line} skipped, it does not belong to any patient`,
        );
      }
    }

    for (const block of patientBlocks) {
      await this.importPatientFromCsv(doctorId, block, result);
    }

    this.logger.info(
      `CSV import by doctor ${doctorId}: ${result.imported} patients imported, ${result.skipped} skipped`,
    );
    if (result.errors.length > 0) {
      this.logger.error(
        `Errors during the CSV import by doctor ${doctorId}: ${JSON.stringify(result.errors)}`,
      );
    }
    return result;
  }

  private async importPatientFromCsv(
    doctorId: number,
    block: ParsedCsvRecord[],
    result: ImportCsvResponseDto,
  ): Promise<void> {
    const first = block[0];
    const lastLine = block[block.length - 1].line;
    const seizureRows = block.filter(({ fields }) =>
      this.hasSeizureData(fields),
    );

    let patient: Patient;
    try {
      // The CSV has no date of birth, only the age.
      patient = await this.createPatient(
        doctorId,
        {
          name: first.fields.name,
          gender: first.fields.gender,
          notes: first.fields.notes,
          seizureLog: seizureRows[0]
            ? this.toSeizureLogDto(seizureRows[0].fields)
            : undefined,
        },
        {
          age: first.fields.age
            ? this.parseCsvNumber(first.fields.age)
            : undefined,
        },
      );
    } catch (err) {
      const reason = `Failed to create patient: ${(err as Error).message}`;
      result.skipped++;
      result.errors.push({ row: first.line, reason });
      // Row numbers only - patient names must not end up in logs.
      this.logger.warn(
        `CSV import by doctor ${doctorId}: skipped patient on rows ${first.line}-${lastLine} (${block.length} rows). ${reason}`,
      );
      return;
    }
    result.imported++;

    const recordErrors: CsvImportErrorDto[] = [];
    const tryImport = async (
      line: number,
      what: string,
      action: () => Promise<unknown>,
    ) => {
      try {
        await action();
      } catch (err) {
        recordErrors.push({
          row: line,
          reason: `Failed to import ${what}: ${(err as Error).message}`,
        });
      }
    };

    for (const { line, fields } of block) {
      if (fields.disorder) {
        await tryImport(
          line,
          `medical history (disorder: ${fields.disorder})`,
          () =>
            this.addPatientHistory(doctorId, {
              patientId: patient.id,
              disorder: fields.disorder,
              description: fields.description,
              diagnosisDate: fields.diagnosisDate,
              severity: fields.medSeverity,
              medications: fields.medications,
            }),
        );
      }

      if (fields.familyDiseaseType || fields.familyRelation) {
        await tryImport(
          line,
          `family history (disease: ${fields.familyDiseaseType})`,
          () =>
            this.addFamilyHistory(doctorId, {
              patientId: patient.id,
              diseaseType: fields.familyDiseaseType as DiseaseType,
              relation: fields.familyRelation,
              severity: fields.familySeverity,
              notes: fields.familyNotes,
            }),
        );
      }

      // The first seizure log was already saved by createPatient.
      if (this.hasSeizureData(fields) && line !== seizureRows[0].line) {
        await tryImport(line, 'seizure log', () =>
          this.addSeizureLog(doctorId, {
            patientId: patient.id,
            ...this.toSeizureLogDto(fields),
          }),
        );
      }

      if (fields.tycType) {
        await tryImport(line, 'Tourette syndrome record', () =>
          this.createTouretteSyndrome(doctorId, patient.id, {
            tycType: this.fromCsvEnumLabel(fields.tycType) as TycType,
            severityScale: this.parseCsvNumber(fields.touretteSeverityScale),
            premonitoryUrgeLevel: this.parseCsvNumber(fields.touretteUrgeLevel),
            triggers: this.parseCsvEnumList(
              fields.touretteTriggers,
            ) as TouretteTrigger[],
            medicationTaken: fields.touretteMedication || undefined,
          }),
        );
      }
    }

    if (recordErrors.length > 0) {
      result.errors.push(...recordErrors);
      this.logger.warn(
        `CSV import by doctor ${doctorId}: patient ${patient.id} imported, but ${recordErrors.length} of its records failed (rows ${recordErrors.map((e) => e.row).join(', ')})`,
      );
    }
  }

  private hasSeizureData(fields: ParsedCsvRow): boolean {
    return Boolean(fields.onsetVector || fields.ictusStart || fields.ictusEnd);
  }

  private toSeizureLogDto(
    fields: ParsedCsvRow,
  ): Omit<CreateSeizureLogDto, 'patientId'> {
    return {
      onsetVector: this.fromCsvEnumLabel(fields.onsetVector) as OnsetVector,
      motorFeatures: this.parseCsvEnumList(
        fields.motorFeatures,
      ) as MotorFeature[],
      ictusStart: fields.ictusStart,
      ictusEnd: fields.ictusEnd,
      postictalDurationMinutes: fields.postictalDuration
        ? this.parseCsvNumber(fields.postictalDuration)
        : undefined,
      triggers: this.parseCsvEnumList(fields.triggers) as SeizureTrigger[],
    };
  }

  // The export writes enum values in title case ("Sleep Deprivation"); turn
  // them back into enum values ("SLEEP_DEPRIVATION"). Raw enum values pass
  // through unchanged.
  private fromCsvEnumLabel(label: string): string {
    return label.trim().toUpperCase().replace(/\s+/g, '_');
  }

  private parseCsvEnumList(value: string): string[] {
    return value
      .split(',')
      .map((v) => v.trim())
      .filter((v) => v.length > 0)
      .map((v) => this.fromCsvEnumLabel(v));
  }

  private parseCsvNumber(value: string): number {
    return value.trim() === '' ? NaN : Number(value);
  }

  // Returns column key -> index in the file, or null when none of the known
  // headers is present.
  private mapCsvHeader(
    headerCols: string[],
  ): Partial<Record<PatientCsvColumn, number>> | null {
    const normalized = headerCols.map((h) =>
      h
        .replace(/^\uFEFF/, '')
        .trim()
        .toLowerCase(),
    );
    const index: Partial<Record<PatientCsvColumn, number>> = {};
    let found = 0;
    for (const key of PATIENT_CSV_COLUMN_KEYS) {
      const i = normalized.indexOf(PATIENT_CSV_COLUMNS[key].toLowerCase());
      if (i !== -1) {
        index[key] = i;
        found++;
      }
    }
    return found > 0 ? index : null;
  }

  private toParsedCsvRow(
    cols: string[],
    columnIndex: Partial<Record<PatientCsvColumn, number>>,
  ): ParsedCsvRow {
    const row = {} as ParsedCsvRow;
    for (const key of PATIENT_CSV_COLUMN_KEYS) {
      const i = columnIndex[key];
      row[key] = i === undefined ? '' : (cols[i] ?? '').trim();
    }
    return row;
  }

  // Parses the whole file at once so quoted values may contain commas, escaped
  // quotes ("") and line breaks, exactly as checkCsvFieldOrEscape writes them.
  // Blank lines are dropped; `line` is where each record starts.
  private parseCsvRecords(text: string): { line: number; cols: string[] }[] {
    const records: { line: number; cols: string[] }[] = [];
    let cols: string[] = [];
    let current = '';
    let inQuotes = false;
    let line = 1;
    let recordLine = 1;

    const endRecord = () => {
      cols.push(current);
      if (cols.some((c) => c.trim().length > 0)) {
        records.push({ line: recordLine, cols });
      }
      cols = [];
      current = '';
    };

    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (inQuotes) {
        if (ch === '"') {
          if (text[i + 1] === '"') {
            current += '"';
            i++;
          } else {
            inQuotes = false;
          }
        } else {
          if (ch === '\n') line++;
          current += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        cols.push(current);
        current = '';
      } else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        endRecord();
        line++;
        recordLine = line;
      } else {
        current += ch;
      }
    }
    endRecord();
    return records;
  }

  private parseCsvLine(line: string): string[] {
    const fields: string[] = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (inQuotes) {
        if (ch === '"') {
          if (line[i + 1] === '"') {
            current += '"';
            i++; // skip escaped quote
          } else {
            inQuotes = false;
          }
        } else {
          current += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === ',') {
          fields.push(current);
          current = '';
        } else {
          current += ch;
        }
      }
    }
    fields.push(current);
    return fields;
  }

  private async validatePatient(
    patientId: number,
    doctorId: number,
  ): Promise<Patient> {
    const patient = await this.patientRepository.findOne({
      where: { id: patientId },
    });
    if (!patient) {
      throw new PatientNotFoundException(patientId);
    }

    if (patient.doctorId !== doctorId) {
      this.logger.warn(
        `Doctor ${doctorId} attempted to access patient ${patientId} created by doctor ${patient.doctorId}`,
      );
      throw new AccessToPatientForbiddenException();
    }
    return patient;
  }

  private validateTouretteRequest(
    touretteData: CreateTouretteSyndromeDto | UpdateTouretteSyndromeDto,
    partial = false,
  ): void {
    const tycTypeOmitted = partial && touretteData.tycType === undefined;
    const tycTypeValues = Object.values(TycType);
    if (
      !tycTypeOmitted &&
      !tycTypeValues.includes(touretteData.tycType as TycType)
    ) {
      throw new BadRequestException(
        `tycType is required and must be one of ${tycTypeValues.join(', ')}`,
      );
    }
    const touretteTriggerValues = Object.values(TouretteTrigger);
    const triggers = touretteData.triggers || [];
    if (triggers.some((t) => !touretteTriggerValues.includes(t))) {
      throw new BadRequestException(
        `triggers may only contain ${touretteTriggerValues.join(', ')}`,
      );
    }
  }

  async createTouretteSyndrome(
    doctorId: number,
    patientId: number,
    createData: CreateTouretteSyndromeDto,
  ): Promise<Patient> {
    await this.validatePatient(patientId, doctorId);
    this.validateTouretteRequest(createData);

    await this.touretteSyndromeRepository.save({
      ...createData,
      patientId,
      triggers: createData.triggers || [],
      recordedAt: new Date(),
    });
    return await this.getPatient(doctorId, patientId);
  }

  async updateTouretteSyndrome(
    doctorId: number,
    patientId: number,
    touretteSyndromeId: number,
    updateData: UpdateTouretteSyndromeDto,
  ): Promise<Patient> {
    await this.validatePatient(patientId, doctorId);
    const touretteSyndrome = await this.touretteSyndromeRepository.findOne({
      where: { id: touretteSyndromeId, patientId },
    });
    if (!touretteSyndrome) {
      throw new NotFoundException(
        `Tourette syndrome with id ${touretteSyndromeId} not found.`,
      );
    }
    this.validateTouretteRequest(updateData, true);

    Object.assign(touretteSyndrome, updateData);
    await this.touretteSyndromeRepository.save(touretteSyndrome);
    return await this.getPatient(doctorId, patientId);
  }

  async findPatientRecords(patientId: number): Promise<PatientRecords> {
    const byRecordedAtDesc = {
      where: { patientId },
      order: { recordedAt: 'DESC' as const },
    };
    const [
      medicalHistory,
      familyHistory,
      seizureLogs,
      touretteSyndrome,
      migraineLog,
    ] = await Promise.all([
      this.patientHistoryRepository.find(byRecordedAtDesc),
      this.familyHistoryRepository.find(byRecordedAtDesc),
      this.seizureLogRepository.find({
        where: { patientId },
        order: { ictusStart: 'DESC' },
      }),
      this.touretteSyndromeRepository.find(byRecordedAtDesc),
      this.migraineLogRepository.find(byRecordedAtDesc),
    ]);
    return {
      medicalHistory,
      familyHistory,
      seizureLogs,
      touretteSyndrome,
      migraineLog,
    };
  }
}
