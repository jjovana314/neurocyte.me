import { useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { ImportCsvResponse, Patient } from "../api/types";
import { importNcsStudiesCsv, updatePatient } from "../api/patients";
import { getErrorMessage } from "../api/errors";
import { EDSS_FSS_FIELDS } from "../constants/edss";
import EdssAssessmentForm from "./EdssAssessmentForm";
import MigraineLogForm from "./MigraineLogForm";
import SeizureLogForm from "./SeizureLogForm";
import TouretteSyndromeForm from "./TouretteSyndromeForm";
import NcsStudyForm from "./NcsStudyForm";
import MedicalHistoryForm from "./MedicalHistoryForm";
import FamilyHistoryForm from "./FamilyHistoryForm";
import NcsCsvImportResult from "./NcsCsvImportResult";
import {
  EMPTY_EDSS_FORM_STATE,
  edssFormStateToInput,
  type EdssFormState,
} from "../utils/edssForm";
import {
  MOTOR_FEATURE_OPTIONS,
  SEIZURE_TRIGGER_OPTIONS,
} from "../constants/seizure";
import {
  TOURETTE_TRIGGER_OPTIONS,
  TYC_TYPE_OPTIONS,
} from "../constants/tourette";
import { NCS_CSV_IMPORT_HINT, NCS_STUDY_TYPE_OPTIONS } from "../constants/ncs";
import { sortNcsStudies } from "../utils/ncsStudySort";

const NCS_STUDY_TYPE_LABELS = Object.fromEntries(
  NCS_STUDY_TYPE_OPTIONS.map((opt) => [opt.value, opt.label]),
);

function ncsDiagnosisSummary(study: Patient["ncsStudies"][number]): string {
  if (study.isNormal) return "Normal";
  const findings: string[] = [];
  if (study.demyelination) findings.push("Demyelination");
  if (study.axonalLoss) findings.push("Axonal loss");
  if (study.conductionBlock) findings.push("Conduction block");
  return findings.join(", ") || "Abnormal";
}

const MOTOR_FEATURE_LABELS = Object.fromEntries(
  MOTOR_FEATURE_OPTIONS.map((opt) => [opt.value, opt.label]),
);
const SEIZURE_TRIGGER_LABELS = Object.fromEntries(
  SEIZURE_TRIGGER_OPTIONS.map((opt) => [opt.value, opt.label]),
);
const TYC_TYPE_LABELS = Object.fromEntries(
  TYC_TYPE_OPTIONS.map((opt) => [opt.value, opt.label]),
);
const TOURETTE_TRIGGER_LABELS = Object.fromEntries(
  TOURETTE_TRIGGER_OPTIONS.map((opt) => [opt.value, opt.label]),
);

function onsetVectorLabel(
  onsetVector: Patient["seizureLogs"][number]["onsetVector"],
): string {
  switch (onsetVector) {
    case "FOCAL_AWARE":
      return "Focal aware";
    case "FOCAL_IMPAIRED_AWARENESS":
      return "Focal impaired awareness";
    case "GENERALIZED":
      return "Generalized";
    default:
      return onsetVector;
  }
}

interface Props {
  patient: Patient;
  /** When true, all add/edit controls are hidden and the patient's data is view-only. */
  readOnly?: boolean;
}

function ambulationSummary(
  assessment: Patient["edssAssessments"][number],
): string {
  if (assessment.wheelchairBound) return "Wheelchair-bound";
  if (assessment.requiresBilateralAid) return "Bilateral aid";
  if (assessment.requiresUnilateralAid) return "Unilateral aid";
  if (assessment.unassistedWalkingDistanceMeters != null) {
    return `${assessment.unassistedWalkingDistanceMeters}m unaided`;
  }
  return "—";
}

export default function ExpandedRow({ patient, readOnly = false }: Props) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [notes, setNotes] = useState(patient.notes ?? "");
  const [edssForm, setEdssForm] = useState<EdssFormState>(
    EMPTY_EDSS_FORM_STATE,
  );
  const [addingMigraineLog, setAddingMigraineLog] = useState(false);
  const [addingSeizureLog, setAddingSeizureLog] = useState(false);
  const [addingNcsStudy, setAddingNcsStudy] = useState(false);
  const [addingTourette, setAddingTourette] = useState(false);
  const [editingTouretteId, setEditingTouretteId] = useState<number | null>(
    null,
  );
  const [addingMedicalHistory, setAddingMedicalHistory] = useState(false);
  const [addingFamilyHistory, setAddingFamilyHistory] = useState(false);
  const ncsFileRef = useRef<HTMLInputElement>(null);
  const [ncsImportResult, setNcsImportResult] =
    useState<ImportCsvResponse | null>(null);

  const mutation = useMutation({
    mutationFn: async () => {
      await updatePatient(patient.id, {
        notes,
        edss: edssFormStateToInput(edssForm),
      });
      const ncsFile = ncsFileRef.current?.files?.[0];
      return ncsFile ? importNcsStudiesCsv(patient.id, ncsFile) : null;
    },
    onSuccess: (ncsResult) => {
      queryClient.invalidateQueries({ queryKey: ["patients"] });
      setEdssForm(EMPTY_EDSS_FORM_STATE);
      setNcsImportResult(ncsResult);
      setEditing(false);
    },
  });

  function startEditing() {
    setNotes(patient.notes ?? "");
    setEdssForm(EMPTY_EDSS_FORM_STATE);
    setNcsImportResult(null);
    setEditing(true);
  }

  function cancelEditing() {
    mutation.reset();
    setEditing(false);
  }

  function handleSubmit(e: React.SubmitEvent) {
    e.preventDefault();
    mutation.mutate();
  }

  const medical = patient.medicalHistory ?? [];
  const family = patient.familyHistory ?? [];
  const edssAssessments = [...(patient.edssAssessments ?? [])].sort(
    (a, b) =>
      new Date(b.assessedAt).getTime() - new Date(a.assessedAt).getTime(),
  );
  const migraineLogs = [...(patient.migraineLogs ?? [])].sort(
    (a, b) =>
      new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime(),
  );
  const seizureLogs = [...(patient.seizureLogs ?? [])].sort(
    (a, b) =>
      new Date(b.ictusStart).getTime() - new Date(a.ictusStart).getTime(),
  );
  const ncsStudies = sortNcsStudies(patient.ncsStudies ?? []);
  const touretteRecords = [...(patient.touretteSyndrom ?? [])].sort(
    (a, b) =>
      new Date(b.recordedAt).getTime() - new Date(a.recordedAt).getTime(),
  );
  const editingTouretteRecord = touretteRecords.find(
    (r) => r.id === editingTouretteId,
  );

  const hasDemographics =
    patient.age != null ||
    patient.dateOfBirth ||
    patient.gender ||
    patient.phone ||
    patient.email;

  return (
    <div className="expanded-row" onClick={(e) => e.stopPropagation()}>
      <div className="expanded-toolbar">
        {!readOnly && !editing && (
          <button className="btn btn-sm" onClick={startEditing}>
            Edit notes / Add EDSS assessment
          </button>
        )}
      </div>

      {!editing && ncsImportResult && (
        <NcsCsvImportResult result={ncsImportResult} />
      )}

      {!readOnly && editing && (
        <div className="expanded-section">
          <h4>Edit Patient</h4>
          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label htmlFor={`edit-notes-${patient.id}`}>Notes</label>
              <textarea
                id={`edit-notes-${patient.id}`}
                rows={4}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
            <EdssAssessmentForm
              value={edssForm}
              onChange={setEdssForm}
              idPrefix={`edit-${patient.id}`}
            />
            <div className="form-group">
              <label htmlFor={`edit-ncs-file-${patient.id}`}>
                Nerve conduction study results (CSV)
              </label>
              <input
                id={`edit-ncs-file-${patient.id}`}
                ref={ncsFileRef}
                type="file"
                accept=".csv,text/csv"
              />
              <p className="hint">{NCS_CSV_IMPORT_HINT}</p>
            </div>
            {mutation.error && (
              <p className="form-error">{getErrorMessage(mutation.error)}</p>
            )}
            <div className="edit-actions">
              <button
                className="btn btn-primary"
                type="submit"
                disabled={mutation.isPending}
              >
                {mutation.isPending ? "Saving…" : "Save"}
              </button>
              <button
                className="btn"
                type="button"
                onClick={cancelEditing}
                disabled={mutation.isPending}
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {hasDemographics && (
        <div className="expanded-section">
          <h4>Demographics</h4>
          <dl className="demographics-list">
            {patient.age != null && (
              <>
                <dt>Age</dt>
                <dd>{patient.age}</dd>
              </>
            )}
            {patient.dateOfBirth && (
              <>
                <dt>Date of birth</dt>
                <dd>{new Date(patient.dateOfBirth).toLocaleDateString()}</dd>
              </>
            )}
            {patient.gender && (
              <>
                <dt>Gender</dt>
                <dd>{patient.gender}</dd>
              </>
            )}
            {patient.phone && (
              <>
                <dt>Phone</dt>
                <dd>{patient.phone}</dd>
              </>
            )}
            {patient.email && (
              <>
                <dt>Email</dt>
                <dd>{patient.email}</dd>
              </>
            )}
          </dl>
        </div>
      )}

      <div className="expanded-section">
        <h4>Notes</h4>
        <p>{patient.notes?.trim() ? patient.notes : "No notes available."}</p>
      </div>

      <div className="expanded-section">
        <h4>EDSS Assessments</h4>
        {edssAssessments.length === 0 ? (
          <p className="empty-note">No EDSS assessments recorded.</p>
        ) : (
          <div className="table-scroll">
            <table className="inner-table">
              <thead>
                <tr>
                  <th>Date</th>
                  {EDSS_FSS_FIELDS.map((field) => (
                    <th key={field.key}>{field.label}</th>
                  ))}
                  <th>Ambulation</th>
                  <th>Total EDSS</th>
                </tr>
              </thead>
              <tbody>
                {edssAssessments.map((assessment) => (
                  <tr key={assessment.id}>
                    <td>
                      {new Date(assessment.assessedAt).toLocaleDateString()}
                    </td>
                    {EDSS_FSS_FIELDS.map((field) => (
                      <td key={field.key}>{assessment[field.key]}</td>
                    ))}
                    <td>{ambulationSummary(assessment)}</td>
                    <td>
                      <span className="edss-score-badge">
                        {assessment.totalScore.toFixed(1)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="expanded-section">
        <div className="section-header">
          <h4>Migraine Log</h4>
          {!readOnly && !addingMigraineLog && (
            <button
              className="btn btn-sm"
              onClick={() => setAddingMigraineLog(true)}
            >
              Add migraine log
            </button>
          )}
        </div>

        {!readOnly && addingMigraineLog && (
          <MigraineLogForm
            patientId={patient.id}
            idPrefix={`migraine-${patient.id}`}
            onDone={() => setAddingMigraineLog(false)}
            onCancel={() => setAddingMigraineLog(false)}
          />
        )}

        {migraineLogs.length === 0 ? (
          <p className="empty-note">No migraine episodes recorded.</p>
        ) : (
          <div className="table-scroll">
            <table className="inner-table">
              <thead>
                <tr>
                  <th>Occurred</th>
                  <th>Duration</th>
                  <th>Pain</th>
                  <th>Aura</th>
                  <th>Triggers</th>
                  <th>Symptoms</th>
                  <th>Medication</th>
                </tr>
              </thead>
              <tbody>
                {migraineLogs.map((log) => (
                  <tr key={log.id}>
                    <td>{new Date(log.occurredAt).toLocaleString()}</td>
                    <td>
                      {log.durationMinutes != null
                        ? `${log.durationMinutes}m`
                        : "—"}
                    </td>
                    <td>
                      <span className="pain-severity-badge">
                        {log.painSeverity}/10
                      </span>
                    </td>
                    <td>{log.auraPresent ? "Yes" : "No"}</td>
                    <td>{log.triggers || "—"}</td>
                    <td>{log.symptoms || "—"}</td>
                    <td>{log.medicationTaken || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="expanded-section">
        <div className="section-header">
          <h4>Seizure Log</h4>
          {!readOnly && !addingSeizureLog && (
            <button
              className="btn btn-sm"
              onClick={() => setAddingSeizureLog(true)}
            >
              Add seizure log
            </button>
          )}
        </div>

        {!readOnly && addingSeizureLog && (
          <SeizureLogForm
            patientId={patient.id}
            idPrefix={`seizure-${patient.id}`}
            onDone={() => setAddingSeizureLog(false)}
            onCancel={() => setAddingSeizureLog(false)}
          />
        )}

        {seizureLogs.length === 0 ? (
          <p className="empty-note">No seizures recorded.</p>
        ) : (
          <div className="table-scroll">
            <table className="inner-table">
              <thead>
                <tr>
                  <th>Ictus start</th>
                  <th>Duration</th>
                  <th>Onset</th>
                  <th>Motor features</th>
                  <th>Postictal</th>
                  <th>Triggers</th>
                </tr>
              </thead>
              <tbody>
                {seizureLogs.map((log) => (
                  <tr key={log.id}>
                    <td>{new Date(log.ictusStart).toLocaleString()}</td>
                    <td>{log.ictusDurationSeconds}s</td>
                    <td>{onsetVectorLabel(log.onsetVector)}</td>
                    <td>
                      {log.motorFeatures.length > 0
                        ? log.motorFeatures
                            .map((f) => MOTOR_FEATURE_LABELS[f] ?? f)
                            .join(", ")
                        : "—"}
                    </td>
                    <td>
                      {log.postictalDurationMinutes != null
                        ? `${log.postictalDurationMinutes}m`
                        : "—"}
                    </td>
                    <td>
                      {log.triggers.length > 0
                        ? log.triggers
                            .map((t) => SEIZURE_TRIGGER_LABELS[t] ?? t)
                            .join(", ")
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="expanded-section">
        <div className="section-header">
          <h4>Tourette Syndrome</h4>
          {!readOnly && !addingTourette && !editingTouretteRecord && (
            <button
              className="btn btn-sm"
              onClick={() => setAddingTourette(true)}
            >
              Add Tourette record
            </button>
          )}
        </div>

        {!readOnly && addingTourette && (
          <TouretteSyndromeForm
            patientId={patient.id}
            idPrefix={`tourette-${patient.id}`}
            onDone={() => setAddingTourette(false)}
            onCancel={() => setAddingTourette(false)}
          />
        )}

        {!readOnly && editingTouretteRecord && (
          <TouretteSyndromeForm
            key={editingTouretteRecord.id}
            patientId={patient.id}
            record={editingTouretteRecord}
            idPrefix={`tourette-edit-${editingTouretteRecord.id}`}
            onDone={() => setEditingTouretteId(null)}
            onCancel={() => setEditingTouretteId(null)}
          />
        )}

        {touretteRecords.length === 0 ? (
          <p className="empty-note">No Tourette syndrome records.</p>
        ) : (
          <div className="table-scroll">
            <table className="inner-table">
              <thead>
                <tr>
                  <th>Recorded</th>
                  <th>Tic type</th>
                  <th>Severity</th>
                  <th>Premonitory urge</th>
                  <th>Triggers</th>
                  <th>Medication</th>
                  <th>Notes</th>
                  {!readOnly && <th />}
                </tr>
              </thead>
              <tbody>
                {touretteRecords.map((record) => (
                  <tr key={record.id}>
                    <td>{new Date(record.recordedAt).toLocaleDateString()}</td>
                    <td>{TYC_TYPE_LABELS[record.tycType] ?? record.tycType}</td>
                    <td>{record.severityScale}</td>
                    <td>{record.premonitoryUrgeLevel}</td>
                    <td>
                      {record.triggers?.length
                        ? record.triggers
                            .map((t) => TOURETTE_TRIGGER_LABELS[t] ?? t)
                            .join(", ")
                        : "—"}
                    </td>
                    <td>{record.medicationTaken || "—"}</td>
                    <td>{record.notes || "—"}</td>
                    {!readOnly && (
                      <td>
                        <button
                          className="btn btn-sm"
                          onClick={() => {
                            setAddingTourette(false);
                            setEditingTouretteId(record.id);
                          }}
                          disabled={editingTouretteId === record.id}
                        >
                          Edit
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="expanded-section">
        <div className="section-header">
          <h4>Nerve Conduction Studies</h4>
          {!readOnly && !addingNcsStudy && (
            <button
              className="btn btn-sm"
              onClick={() => setAddingNcsStudy(true)}
            >
              Add NCS study
            </button>
          )}
        </div>

        {!readOnly && addingNcsStudy && (
          <NcsStudyForm
            patientId={patient.id}
            idPrefix={`ncs-${patient.id}`}
            onDone={() => setAddingNcsStudy(false)}
            onCancel={() => setAddingNcsStudy(false)}
          />
        )}

        {ncsStudies.length === 0 ? (
          <p className="empty-note">No nerve conduction studies recorded.</p>
        ) : (
          <div className="table-scroll">
            <table className="inner-table">
              <thead>
                <tr>
                  <th>Recorded</th>
                  <th>Nerve</th>
                  <th>Type</th>
                  <th>Conduction Velocity</th>
                  <th>Amplitude Drop</th>
                  <th>Diagnosis</th>
                </tr>
              </thead>
              <tbody>
                {ncsStudies.map((study) => (
                  <tr key={study.id}>
                    <td>{new Date(study.recordedAt).toLocaleDateString()}</td>
                    <td>{study.nerveName}</td>
                    <td>
                      {NCS_STUDY_TYPE_LABELS[study.studyType] ??
                        study.studyType}
                    </td>
                    <td>
                      {study.conductionVelocityMPerS != null
                        ? `${study.conductionVelocityMPerS} m/s`
                        : "—"}
                    </td>
                    <td>
                      {study.amplitudeDropPercent != null
                        ? `${study.amplitudeDropPercent}%`
                        : "—"}
                    </td>
                    <td>
                      <span
                        className={`ncs-diagnosis-badge ${study.isNormal ? "ncs-normal" : "ncs-abnormal"}`}
                        title={study.diagnosticSummary}
                      >
                        {ncsDiagnosisSummary(study)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="expanded-section">
        <div className="section-header">
          <h4>Medical History</h4>
          {!readOnly && !addingMedicalHistory && (
            <button
              className="btn btn-sm"
              onClick={() => setAddingMedicalHistory(true)}
            >
              Add medical history
            </button>
          )}
        </div>

        {!readOnly && addingMedicalHistory && (
          <MedicalHistoryForm
            patientId={patient.id}
            idPrefix={`medical-history-${patient.id}`}
            onDone={() => setAddingMedicalHistory(false)}
            onCancel={() => setAddingMedicalHistory(false)}
          />
        )}

        {medical.length === 0 ? (
          <p className="empty-note">No medical history recorded.</p>
        ) : (
          <table className="inner-table">
            <thead>
              <tr>
                <th>Disorder</th>
                <th>Description</th>
                <th>Diagnosis Date</th>
                <th>Severity</th>
                <th>Medications</th>
                <th>Recorded</th>
              </tr>
            </thead>
            <tbody>
              {medical.map((h) => (
                <tr key={h.id}>
                  <td>{h.disorder}</td>
                  <td>{h.description || "—"}</td>
                  <td>{h.diagnosisDate || "—"}</td>
                  <td>
                    <span className={`severity-badge severity-${h.severity}`}>
                      {h.severity}
                    </span>
                  </td>
                  <td>{h.medications || "—"}</td>
                  <td>{new Date(h.recordedAt).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="expanded-section">
        <div className="section-header">
          <h4>Family History</h4>
          {!readOnly && !addingFamilyHistory && (
            <button
              className="btn btn-sm"
              onClick={() => setAddingFamilyHistory(true)}
            >
              Add family history
            </button>
          )}
        </div>

        {!readOnly && addingFamilyHistory && (
          <FamilyHistoryForm
            patientId={patient.id}
            idPrefix={`family-history-${patient.id}`}
            onDone={() => setAddingFamilyHistory(false)}
            onCancel={() => setAddingFamilyHistory(false)}
          />
        )}

        {family.length === 0 ? (
          <p className="empty-note">No family history recorded.</p>
        ) : (
          <table className="inner-table">
            <thead>
              <tr>
                <th>Disease</th>
                <th>Relation</th>
                <th>Severity</th>
                <th>Notes</th>
                <th>Recorded</th>
              </tr>
            </thead>
            <tbody>
              {family.map((f) => (
                <tr key={f.id}>
                  <td>{f.diseaseType}</td>
                  <td>{f.relation}</td>
                  <td>
                    <span className={`severity-badge severity-${f.severity}`}>
                      {f.severity}
                    </span>
                  </td>
                  <td>{f.notes || "—"}</td>
                  <td>{new Date(f.recordedAt).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
