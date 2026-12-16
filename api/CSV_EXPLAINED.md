# CSV Patient Import Explained

This document explains what the API expects when patient data is imported from a CSV file,
which columns are used, and how the rows become database records.

**The import uses exactly the same format as the export.** A file downloaded from
`GET /patients/export/csv` (as a doctor) can be uploaded to `POST /patients/import/csv` as-is.

An example file is in this folder: [`patients_import_example.csv`](./patients_import_example.csv).

The column list is defined once, in
[`src/patients/utils/patient-csv-columns.ts`](./src/patients/utils/patient-csv-columns.ts), and both
the export and the import use it.

---

## Endpoint

```
POST /patients/import/csv
Authorization: Bearer <jwt>
Content-Type: multipart/form-data
```

| Form field | Type | Description                        |
| ---------- | ---- | ---------------------------------- |
| `file`     | file | The CSV file (`.csv` / `text/csv`) |

Every imported patient is assigned to the **logged-in user**, who must be a **doctor**
(patients are created through the same `createPatient` method as `POST /patients`).

Example with curl:

```bash
curl -X POST http://localhost:3000/patients/import/csv \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@patients_import_example.csv"
```

---

## File format rules

- Encoding: **UTF-8** (a BOM is allowed).
- Separator: **comma** (`,`). Line endings `\n` or `\r\n`.
- The **first row is the header**. Columns are matched **by header name** (not case-sensitive),
  so the column order does not matter and columns that are missing are read as empty values.
  If none of the known headers is found, the whole file is rejected.
- Empty lines are ignored.
- Values that contain a comma, a double quote or a line break must be wrapped in double quotes.
  A double quote inside a quoted value is written as two quotes (`""`). Quoted values **may span
  several lines** (multi-line notes are exported this way).
  Example: `"Tics are ""worse at school""."`

---

## How rows are grouped into patients

The export writes one patient over **several rows**: row N holds the patient's N-th medical
history entry, N-th family history entry, N-th seizure log and N-th Tourette record. The import
reads it back the same way:

1. A row where **any** of `Patient Name`, `Age`, `Patient Notes` or `Record Created At`
   is filled **starts a new patient** (the export fills these only on a patient's first row).
2. The following rows, where those columns are empty, belong to the same patient.
3. A row that comes before any patient is skipped and reported as an error.

For each patient:

1. **`createPatient` is called** with the name, age, gender and notes from the first row, plus
   the patient's **first seizure log** (if any). The CSV has **no date of birth**, so imported
   patients are saved with an empty date of birth and the age from the file
   (see [Age and date of birth](#age-and-date-of-birth)).
2. **If `createPatient` fails** (for example an invalid age, an invalid first
   seizure log, or the user is not a doctor), the **patient and all of its rows are skipped**.
   The failure is added to `errors`, counted in `skipped`, written to the logs, and the import
   **continues with the next patient**.
3. If the patient was created, every row of that patient is processed:
   - `Disorder` filled → a **medical history** entry (`addPatientHistory`);
   - `Family Disease Type` or `Family Relation` filled → a **family history** entry
     (`addFamilyHistory`);
   - `Onset Vector`, `Ictus Start` or `Ictus End` filled → a **seizure log** (`addSeizureLog`;
     the first one was already saved by `createPatient`);
   - `Tourette Syndrome Tyc Type` filled → a **Tourette syndrome record**
     (`createTouretteSyndrome`).

   If one of these records fails validation, it is reported in `errors` with its row number, but
   the patient and its other records are **kept**.

Because the same service methods are used as in the regular endpoints, the CSV data goes
through exactly the same validation.

---

## Columns

| Column                                    | Used? | Saved to                              | Notes |
| ----------------------------------------- | ----- | ------------------------------------- | ----- |
| Patient Name                              | ✅ | `Patient.name`                        | First row of a patient. |
| Age                                       | ✅ | `Patient.age`                         | First row. Optional. Whole number from 0 to 150. |
| Patient Notes                             | ✅ | `Patient.notes`                       | First row. |
| Record Created At                         | ❌ | –                                     | Only used to detect the start of a patient. Set by the database. |
| Record Updated At                         | ❌ | –                                     | Set by the database. |
| Gender                                    | ✅ | `Patient.gender`                      | Read from the first row (the export repeats it on every row). |
| Disorder                                  | ✅ | `PatientHistory.disorder`             | A medical history entry is created only if this is filled. |
| Disorder Description                      | ✅ | `PatientHistory.description`          | |
| Diagnosis Date                            | ✅ | `PatientHistory.diagnosisDate`        | Stored as text, recommended `YYYY-MM-DD`. |
| Severity                                  | ✅ | `PatientHistory.severity`             | `mild`, `moderate`, `severe`. Defaults to `moderate`. |
| Medications                               | ✅ | `PatientHistory.medications`          | |
| History Recorded At                       | ❌ | –                                     | Set by the database. |
| Family Disease Type                       | ✅ | `FamilyHistory.diseaseType`           | One of the allowed values below. |
| Family Relation                           | ✅ | `FamilyHistory.relation`              | e.g. `Mother`, `Father`, `Sibling`. Required for a family entry. |
| Family Severity                           | ✅ | `FamilyHistory.severity`              | Defaults to `moderate`. |
| Family Notes                              | ✅ | `FamilyHistory.notes`                 | |
| Family Recorded At                        | ❌ | –                                     | Set by the database. |
| Onset Vector                              | ✅ | `SeizureLog.onsetVector`              | `FOCAL_AWARE`, `FOCAL_IMPAIRED_AWARENESS`, `GENERALIZED`. |
| Motor Features                            | ✅ | `SeizureLog.motorFeatures`            | Comma-separated list (see below). |
| Ictus Start                               | ✅ | `SeizureLog.ictusStart`               | Date-time, e.g. `2026-11-02T08:15:00.000Z`. Not in the future. |
| Ictus End                                 | ✅ | `SeizureLog.ictusEnd`                 | Date-time, not before `Ictus Start`. |
| Ictus Duration (seconds)                  | ❌ | –                                     | Calculated from start/end. |
| Postictal Duration (minutes)              | ✅ | `SeizureLog.postictalDurationMinutes` | Non-negative whole number. |
| Triggers                                  | ✅ | `SeizureLog.triggers`                 | Comma-separated list (see below). |
| Seizure Recorded At                       | ❌ | –                                     | Set by the database. |
| Tourette Syndrome Tyc Type                | ✅ | `TouretteSyndrome.tycType`            | See below. |
| Tourette Syndrome Recorded At             | ❌ | –                                     | Set at import time. |
| Tourette Syndrome Severity Scale          | ✅ | `TouretteSyndrome.severityScale`      | Number. |
| Tourette Syndrome Triggers                | ✅ | `TouretteSyndrome.triggers`           | Comma-separated list (see below). |
| Tourette Syndrome Premonitory Urge Level  | ✅ | `TouretteSyndrome.premonitoryUrgeLevel` | Number. |
| Tourette Syndrome Medication Taken        | ✅ | `TouretteSyndrome.medicationTaken`    | |

Columns that are not in this list are ignored. All timestamps (`... Recorded At`, `Record Created At`,
`Record Updated At`) are set to the time of the import, not copied from the file.

### Enum values

Enum columns accept both the export's **title-case labels** (`Sleep Deprivation`) and the raw
enum values (`SLEEP_DEPRIVATION`). Lists are comma-separated inside one quoted cell, e.g.
`"Tonic, Clonic"`.

| Column                       | Allowed values |
| ---------------------------- | -------------- |
| Family Disease Type          | `Alzheimer`, `Parkinson`, `Stroke`, `Epilepsy`, `Brain Tumor`, `Multiple Sclerosis` (exact, case-sensitive) |
| Onset Vector                 | `Focal Aware`, `Focal Impaired Awareness`, `Generalized` |
| Motor Features               | `Tonic`, `Clonic`, `Atonic`, `Automatisms` |
| Triggers (seizure)           | `Sleep Deprivation`, `Missed Dose`, `High Stress`, `Illness` |
| Tourette Syndrome Tyc Type   | `Motor Simple`, `Motor Complex`, `Vocal Simple`, `Vocal Complex` |
| Tourette Syndrome Triggers   | `Stress`, `Excitement`, `Anger`, `Fatigue`, `Illness`, `Boredom`, `Sensory Environment`, `Rebound Effect` |

### What is NOT imported

Phone, email, EDSS assessments, migraine logs, NCS studies and Tourette notes are not part of
the CSV format, so they are not imported.

---

## Example

`patients_import_example.csv` contains 3 patients:

| Rows | Patient         | What gets created |
| ---- | --------------- | ----------------- |
| 2–3  | Marko Petrovic  | Patient + 2 medical history + 2 family history + 2 seizure logs |
| 4–6  | Ana Jovic       | Patient (with a multi-line note) + 1 family history + 2 Tourette records |
| 7    | Ivana Nikolic   | Patient + 1 medical history |

Ana Jovic's note spans lines 4–5 of the file, so her second row is on line 6.

Result: `{ "imported": 3, "skipped": 0, "errors": [] }`. A unit test imports this file, so
it stays valid.

---

## Response

```json
{
  "imported": 2,
  "skipped": 1,
  "errors": [
    { "row": 4, "reason": "Failed to create patient: age must be a whole number between 0 and 150" },
    { "row": 7, "reason": "Failed to import family history (disease: Flu): Invalid disease type. Allowed values: ..." }
  ]
}
```

| Field      | Meaning |
| ---------- | ------- |
| `imported` | Number of **patients** created. |
| `skipped`  | Number of **patients** that `createPatient` rejected, plus rows that came before any patient. |
| `errors`   | List of `{ "row": number, "reason": string }`. `row` is the line in the file where the row starts (the header is line 1). For a skipped patient, it is the patient's first row. |

If the file has no data rows:

```json
{ "imported": 0, "skipped": 0, "errors": [{ "row": 0, "reason": "CSV file is empty or has no data rows" }] }
```

---

## Logging

- Every skipped patient is logged as a **warning** with the doctor id, the row range and the
  reason, for example:
  `CSV import by doctor 1: skipped patient on rows 4-5 (2 rows). Failed to create patient: age must be a whole number between 0 and 150`.
  **Patient names are never written to the logs**, only row numbers.
- If a patient was imported but some of its records failed, a warning lists those rows.
- At the end, a summary (`... patients imported, ... skipped`) is logged, plus all `errors` if
  there were any.

---

## Export

`GET /patients/export/csv` writes the columns above, in the order of the table.

What each role gets:

| Role                                   | Patients exported   | Patient Name | Age | Date of Birth |
| -------------------------------------- | ------------------- | ------------ | --- | ------------- |
| Doctor                                 | Only their own      | ✅           | ✅  | ❌            |
| Admin                                  | All                 | ✅           | ✅  | ❌            |
| Support Engineer (researcher)          | All                 | empty        | ✅  | ❌            |

The **date of birth is never exported to CSV**, for any role. In the patient PDF, Support
Engineers see the age but the date of birth is masked.
- `Ictus Start` / `Ictus End` are written as ISO 8601 date-times, so they can be read back
  without timezone ambiguity.

---

## Age and date of birth

- `dateOfBirth` is **optional** when creating a patient (`POST /patients` and the CSV import).
  If it is given, it must be a valid date that is not in the future.
- Every patient has an `age` column in the database (migration
  `scripts/migrations/011-add-patient-age.sql`, which also fills it for existing patients).
- The age is **not entered by hand**. It is set like this:
  - **Date of birth known:** the age is calculated from it when the patient is created. It is
    recalculated every time the patient is loaded, so it never goes out of date.
  - **No date of birth (CSV import):** the `Age` from the file is stored as-is. It is not updated
    on later birthdays, because there is no date of birth to calculate from. If the file has no
    age either, the age stays empty.
- The age is returned with the patient and shown in the patient's **Demographics** section in
  the UI, for **all users**. It is also included in the patient PDF.

---

## Related: NCS study import

NCS (nerve conduction) studies have their own import for a single, existing patient:

```
POST /patients/ncs-studies/import?patientId=<id>
```

The first row is a header (skipped, read by position). Columns, in order:

| #  | Column                          | Required |
| -- | ------------------------------- | -------- |
| 0  | nerveName                       | ✅ |
| 1  | studyType (`MOTOR` / `SENSORY`) | ✅ |
| 2  | distanceMm                      | ✅ number |
| 3  | distalLatencyMs                 | ✅ number |
| 4  | distalAmplitude                 | ✅ number |
| 5  | distalDurationMs                | optional |
| 6  | proximalLatencyMs               | optional (proximal site saved only if latency and amplitude are both set) |
| 7  | proximalAmplitude               | optional |
| 8  | proximalDurationMs              | optional |
| 9  | skinTemperatureCelsius          | optional |

The patient must belong to the logged-in doctor. The response has the same shape as above,
where `imported` counts NCS studies.
