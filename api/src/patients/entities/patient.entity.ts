import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  OneToMany,
  CreateDateColumn,
  JoinColumn,
  AfterLoad,
} from 'typeorm';
import { User } from 'src/user/entities/user.entity';
import { PatientHistory } from './patient-history.entity';
import { FamilyHistory } from './family-history.entity';
import { EdssAssesment } from './edss-assesment.entity';
import { MigraineLog } from './migraine-log.entity';
import { SeizureLog } from './seizure-log.entity';
import { NcsStudy } from './ncs-study.entity';
import { TouretteSyndrome } from './tourette-syndrome.entity';
import { calculateAge } from '../utils/age';

@Entity()
export class Patient {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  doctorId: number;

  @ManyToOne(() => User, { eager: true })
  @JoinColumn({ name: 'doctorId' })
  doctor: User;

  @Column({ nullable: true })
  name: string;

  @Column({ nullable: true })
  dateOfBirth: Date;

  // Calculated from dateOfBirth when it is known. Patients imported from CSV
  // have no date of birth, only the age from the file. Visible to every role.
  @Column({ type: 'int', nullable: true })
  age: number | null;

  @Column({ nullable: true })
  gender: string;

  @Column({ nullable: true })
  phone: string;

  @Column({ nullable: true })
  email: string;

  @Column({ nullable: true, type: 'longtext' })
  notes: string;

  @CreateDateColumn()
  createdAt: Date;

  @Column({
    type: 'timestamp',
    default: () => 'CURRENT_TIMESTAMP',
    onUpdate: 'CURRENT_TIMESTAMP',
  })
  updatedAt: Date;

  @OneToMany(() => PatientHistory, (history) => history.patient)
  medicalHistory: PatientHistory[];

  @OneToMany(() => FamilyHistory, (family) => family.patient)
  familyHistory: FamilyHistory[];

  @OneToMany(() => EdssAssesment, (assessment) => assessment.patient)
  edssAssessments: EdssAssesment[];

  @OneToMany(() => MigraineLog, (migraineLog) => migraineLog.patient)
  migraineLogs: MigraineLog[];

  @OneToMany(() => SeizureLog, (seizureLog) => seizureLog.patient)
  seizureLogs: SeizureLog[];

  @OneToMany(() => NcsStudy, (ncsStudy) => ncsStudy.patient)
  ncsStudies: NcsStudy[];

  @OneToMany(
    () => TouretteSyndrome,
    (touretteSyndrom) => touretteSyndrom.patient,
  )
  touretteSyndrom: TouretteSyndrome[];

  // Keep the age current: a stored age goes stale on every birthday, so it is
  // recalculated on load whenever the date of birth is known.
  @AfterLoad()
  refreshAgeFromDateOfBirth(): void {
    if (this.dateOfBirth) {
      this.age = calculateAge(this.dateOfBirth);
    }
  }
}
