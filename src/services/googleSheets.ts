import {
  Gender,
  GoogleSpreadsheetFile,
  MONTHS,
  Payment,
  PaymentMethod,
  SchoolSettings,
  Student,
  StudentStatus,
} from '../types/tuition';
import { buildAllMonthlySummaryRows, normalizeMonth } from '../utils/calculations';

export const SHEET_NAMES = {
  STUDENTS: 'Students',
  PAYMENTS: 'Payments',
  MONTHLY_SUMMARY: 'Monthly Summary',
  SETTINGS: 'Settings',
} as const;

export const SHEET_HEADERS = {
  [SHEET_NAMES.STUDENTS]: [
    'StudentID',
    'StudentName',
    'Gender',
    'Phone',
    'Class',
    'MonthlyFee',
    'RegistrationDate',
    'Status',
    'Notes',
  ],
  [SHEET_NAMES.PAYMENTS]: [
    'PaymentID',
    'StudentID',
    'StudentName',
    'Month',
    'Year',
    'AmountPaid',
    'PaymentDate',
    'PaymentMethod',
    'Notes',
  ],
  [SHEET_NAMES.MONTHLY_SUMMARY]: [
    'StudentID',
    'StudentName',
    'Year',
    ...MONTHS,
    'TotalPaid',
    'TotalExpected',
    'Balance',
  ],
  [SHEET_NAMES.SETTINGS]: [
    'SchoolName',
    'Currency',
    'AcademicYear',
    'MonthlyFee',
  ],
} as const;

export class GoogleApiError extends Error {
  status: number;
  constructor(message: string, status = 500) {
    super(message);
    this.name = 'GoogleApiError';
    this.status = status;
  }
}

async function googleFetch<T>(
  url: string,
  token: string,
  options: RequestInit = {}
): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });

  if (!res.ok) {
    let message = `Google API request failed (${res.status})`;
    try {
      const errData = await res.json();
      if (errData?.error?.message) {
        message = errData.error.message;
      }
    } catch {
      // Ignore JSON parse failure
    }
    throw new GoogleApiError(message, res.status);
  }

  return (await res.json()) as T;
}

export async function listAppSpreadsheets(
  token: string
): Promise<GoogleSpreadsheetFile[]> {
  const query = encodeURIComponent(
    "mimeType='application/vnd.google-apps.spreadsheet' and trashed=false"
  );
  const fields = encodeURIComponent(
    'files(id,name,modifiedTime,webViewLink)'
  );
  const data = await googleFetch<{ files?: GoogleSpreadsheetFile[] }>(
    `https://www.googleapis.com/drive/v3/files?q=${query}&fields=${fields}&orderBy=modifiedTime desc&pageSize=25`,
    token
  );
  return data.files || [];
}

interface SpreadsheetMetadata {
  spreadsheetId: string;
  properties: { title: string };
  sheets: Array<{
    properties: {
      sheetId: number;
      title: string;
      index: number;
    };
  }>;
}

export async function getSpreadsheetMetadata(
  token: string,
  spreadsheetId: string
): Promise<SpreadsheetMetadata> {
  return googleFetch<SpreadsheetMetadata>(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}?fields=spreadsheetId,properties.title,sheets.properties(sheetId,title,index)`,
    token
  );
}

export async function createTuitionSpreadsheet(
  token: string,
  settings: SchoolSettings
): Promise<{ spreadsheetId: string; title: string }> {
  const title = `${settings.schoolName || 'School'} — Student Tuition Database`;

  const created = await googleFetch<SpreadsheetMetadata>(
    'https://sheets.googleapis.com/v4/spreadsheets',
    token,
    {
      method: 'POST',
      body: JSON.stringify({
        properties: { title },
        sheets: [
          {
            properties: {
              title: SHEET_NAMES.STUDENTS,
              gridProperties: { frozenRowCount: 1 },
            },
          },
          {
            properties: {
              title: SHEET_NAMES.PAYMENTS,
              gridProperties: { frozenRowCount: 1 },
            },
          },
          {
            properties: {
              title: SHEET_NAMES.MONTHLY_SUMMARY,
              gridProperties: { frozenRowCount: 1 },
            },
          },
          {
            properties: {
              title: SHEET_NAMES.SETTINGS,
              gridProperties: { frozenRowCount: 1 },
            },
          },
        ],
      }),
    }
  );

  const spreadsheetId = created.spreadsheetId;

  // Populate headers for all 4 sheets and initial settings row
  await googleFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values:batchUpdate`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: [
          {
            range: `'${SHEET_NAMES.STUDENTS}'!A1:I1`,
            values: [[...SHEET_HEADERS[SHEET_NAMES.STUDENTS]]],
          },
          {
            range: `'${SHEET_NAMES.PAYMENTS}'!A1:I1`,
            values: [[...SHEET_HEADERS[SHEET_NAMES.PAYMENTS]]],
          },
          {
            range: `'${SHEET_NAMES.MONTHLY_SUMMARY}'!A1:R1`,
            values: [[...SHEET_HEADERS[SHEET_NAMES.MONTHLY_SUMMARY]]],
          },
          {
            range: `'${SHEET_NAMES.SETTINGS}'!A1:D2`,
            values: [
              [...SHEET_HEADERS[SHEET_NAMES.SETTINGS]],
              [
                settings.schoolName,
                settings.currency,
                String(settings.academicYear),
                String(settings.defaultMonthlyFee),
              ],
            ],
          },
        ],
      }),
    }
  );

  // Format header rows cleanly (bold blue-tinted headers)
  const formatRequests = created.sheets.map((sheet) => ({
    repeatCell: {
      range: {
        sheetId: sheet.properties.sheetId,
        startRowIndex: 0,
        endRowIndex: 1,
      },
      cell: {
        userEnteredFormat: {
          backgroundColor: { red: 0.94, green: 0.96, blue: 1.0 },
          textFormat: {
            bold: true,
            foregroundColor: { red: 0.06, green: 0.09, blue: 0.16 },
          },
        },
      },
      fields: 'userEnteredFormat(backgroundColor,textFormat)',
    },
  }));

  await googleFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}:batchUpdate`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({ requests: formatRequests }),
    }
  );

  return { spreadsheetId, title };
}

export async function ensureSpreadsheetStructure(
  token: string,
  spreadsheetId: string,
  defaultSettings: SchoolSettings
): Promise<{ title: string; createdSheets: string[] }> {
  const metadata = await getSpreadsheetMetadata(token, spreadsheetId);
  const existingTitles = new Set(metadata.sheets.map((s) => s.properties.title));
  const requiredSheets = [
    SHEET_NAMES.STUDENTS,
    SHEET_NAMES.PAYMENTS,
    SHEET_NAMES.MONTHLY_SUMMARY,
    SHEET_NAMES.SETTINGS,
  ];

  const missingSheets = requiredSheets.filter((name) => !existingTitles.has(name));

  if (missingSheets.length > 0) {
    await googleFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        spreadsheetId
      )}:batchUpdate`,
      token,
      {
        method: 'POST',
        body: JSON.stringify({
          requests: missingSheets.map((title) => ({
            addSheet: {
              properties: {
                title,
                gridProperties: { frozenRowCount: 1 },
              },
            },
          })),
        }),
      }
    );
  }

  // Check first rows of each sheet to add headers if empty
  const ranges = requiredSheets.map((s) => `'${s}'!A1:R2`);
  const rangeParams = ranges
    .map((r) => `ranges=${encodeURIComponent(r)}`)
    .join('&');
  const headerCheck = await googleFetch<{
    valueRanges: Array<{ range: string; values?: string[][] }>;
  }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values:batchGet?${rangeParams}`,
    token
  );

  const updates: Array<{ range: string; values: string[][] }> = [];
  requiredSheets.forEach((sheetName, idx) => {
    const existingRows = headerCheck.valueRanges[idx]?.values || [];
    if (existingRows.length === 0 || existingRows[0].length === 0) {
      if (sheetName === SHEET_NAMES.SETTINGS) {
        updates.push({
          range: `'${SHEET_NAMES.SETTINGS}'!A1:D2`,
          values: [
            [...SHEET_HEADERS[SHEET_NAMES.SETTINGS]],
            [
              defaultSettings.schoolName,
              defaultSettings.currency,
              String(defaultSettings.academicYear),
              String(defaultSettings.defaultMonthlyFee),
            ],
          ],
        });
      } else {
        const headers = [...SHEET_HEADERS[sheetName]];
        updates.push({
          range: `'${sheetName}'!A1`,
          values: [headers],
        });
      }
    }
  });

  if (updates.length > 0) {
    await googleFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        spreadsheetId
      )}/values:batchUpdate`,
      token,
      {
        method: 'POST',
        body: JSON.stringify({
          valueInputOption: 'USER_ENTERED',
          data: updates,
        }),
      }
    );
  }

  return {
    title: metadata.properties.title,
    createdSheets: missingSheets,
  };
}

export async function fetchAllTuitionData(
  token: string,
  spreadsheetId: string
): Promise<{
  title: string;
  students: Student[];
  payments: Payment[];
  settings: SchoolSettings;
}> {
  const metadata = await getSpreadsheetMetadata(token, spreadsheetId);
  const existingTitles = new Set(metadata.sheets.map((s) => s.properties.title));

  const required = [
    SHEET_NAMES.STUDENTS,
    SHEET_NAMES.PAYMENTS,
    SHEET_NAMES.SETTINGS,
  ];
  const missing = required.filter((r) => !existingTitles.has(r));
  if (missing.length > 0) {
    throw new GoogleApiError(
      `Spreadsheet is missing required sheets: ${missing.join(', ')}. Use "Initialize / Repair Sheets" in Settings.`,
      400
    );
  }

  const ranges = [
    `'${SHEET_NAMES.STUDENTS}'!A1:I`,
    `'${SHEET_NAMES.PAYMENTS}'!A1:I`,
    `'${SHEET_NAMES.SETTINGS}'!A1:D2`,
  ];
  const rangeQuery = ranges
    .map((r) => `ranges=${encodeURIComponent(r)}`)
    .join('&');

  const batchData = await googleFetch<{
    valueRanges: Array<{ values?: string[][] }>;
  }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values:batchGet?${rangeQuery}`,
    token
  );

  const studentRows = batchData.valueRanges[0]?.values || [];
  const paymentRows = batchData.valueRanges[1]?.values || [];
  const settingsRows = batchData.valueRanges[2]?.values || [];

  const students: Student[] = [];
  for (let i = 1; i < studentRows.length; i++) {
    const row = studentRows[i];
    if (!row || !row[0]) continue;
    const rawGender = (row[2] || 'Male').trim();
    const gender: Gender =
      rawGender === 'Female' || rawGender === 'Other' ? rawGender : 'Male';
    const rawStatus = (row[7] || 'Active').trim();
    const status: StudentStatus =
      rawStatus === 'Inactive' ? 'Inactive' : 'Active';

    students.push({
      studentId: String(row[0] || '').trim(),
      studentName: String(row[1] || '').trim(),
      gender,
      phone: String(row[3] || '').trim(),
      classGroup: String(row[4] || '').trim(),
      monthlyFee: parseFloat(String(row[5] || '0')) || 0,
      registrationDate: String(row[6] || '').trim(),
      status,
      notes: String(row[8] || '').trim(),
      rowNumber: i + 1,
    });
  }

  const payments: Payment[] = [];
  for (let i = 1; i < paymentRows.length; i++) {
    const row = paymentRows[i];
    if (!row || !row[0]) continue;
    const rawMethod = (row[7] || 'Cash').trim();
    const paymentMethod: PaymentMethod =
      rawMethod === 'Bank Transfer' || rawMethod === 'ABA' ? rawMethod : 'Cash';

    payments.push({
      paymentId: String(row[0] || '').trim(),
      studentId: String(row[1] || '').trim(),
      studentName: String(row[2] || '').trim(),
      month: normalizeMonth(String(row[3] || 'Jan')),
      year: parseInt(String(row[4] || new Date().getFullYear()), 10) || new Date().getFullYear(),
      amountPaid: parseFloat(String(row[5] || '0')) || 0,
      paymentDate: String(row[6] || '').trim(),
      paymentMethod,
      notes: String(row[8] || '').trim(),
      rowNumber: i + 1,
    });
  }

  const settingsRow = settingsRows[1] || [];
  const settings: SchoolSettings = {
    schoolName: String(
      settingsRow[0] || 'Professional AI Training And Software Development Center'
    ).trim(),
    currency: String(settingsRow[1] || 'USD').trim(),
    academicYear:
      parseInt(String(settingsRow[2] || new Date().getFullYear()), 10) ||
      new Date().getFullYear(),
    defaultMonthlyFee: parseFloat(String(settingsRow[3] || '50')) || 50,
  };

  return {
    title: metadata.properties.title,
    students,
    payments,
    settings,
  };
}

export async function appendStudentToSheet(
  token: string,
  spreadsheetId: string,
  student: Student
): Promise<void> {
  await googleFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values/${encodeURIComponent(`'${SHEET_NAMES.STUDENTS}'!A:I`)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({
        values: [
          [
            student.studentId,
            student.studentName,
            student.gender,
            student.phone,
            student.classGroup,
            student.monthlyFee,
            student.registrationDate,
            student.status,
            student.notes,
          ],
        ],
      }),
    }
  );
}

export async function updateStudentRowInSheet(
  token: string,
  spreadsheetId: string,
  student: Student
): Promise<void> {
  // Always look up the live row index by StudentID to avoid stale row numbers
  const data = await googleFetch<{ values?: string[][] }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values/${encodeURIComponent(`'${SHEET_NAMES.STUDENTS}'!A:A`)}`,
    token
  );
  const rows = data.values || [];
  const idx = rows.findIndex(
    (r, i) => i > 0 && (r[0] || '').trim() === student.studentId.trim()
  );
  if (idx === -1) {
    throw new GoogleApiError(
      `Student ${student.studentId} could not be found in Google Sheets.`,
      404
    );
  }
  const rowNumber = idx + 1;

  await googleFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values/${encodeURIComponent(
      `'${SHEET_NAMES.STUDENTS}'!A${rowNumber}:I${rowNumber}`
    )}?valueInputOption=USER_ENTERED`,
    token,
    {
      method: 'PUT',
      body: JSON.stringify({
        values: [
          [
            student.studentId,
            student.studentName,
            student.gender,
            student.phone,
            student.classGroup,
            student.monthlyFee,
            student.registrationDate,
            student.status,
            student.notes,
          ],
        ],
      }),
    }
  );
}

export async function deleteStudentRowFromSheet(
  token: string,
  spreadsheetId: string,
  studentId: string
): Promise<void> {
  const [metadata, colData] = await Promise.all([
    getSpreadsheetMetadata(token, spreadsheetId),
    googleFetch<{ values?: string[][] }>(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        spreadsheetId
      )}/values/${encodeURIComponent(`'${SHEET_NAMES.STUDENTS}'!A:A`)}`,
      token
    ),
  ]);

  const studentsSheet = metadata.sheets.find(
    (s) => s.properties.title === SHEET_NAMES.STUDENTS
  );
  if (!studentsSheet) {
    throw new GoogleApiError('Students sheet not found.', 404);
  }

  const rows = colData.values || [];
  const rowIdx = rows.findIndex(
    (r, i) => i > 0 && (r[0] || '').trim() === studentId.trim()
  );
  if (rowIdx === -1) {
    throw new GoogleApiError(
      `Student ${studentId} was not found in the sheet.`,
      404
    );
  }

  await googleFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}:batchUpdate`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({
        requests: [
          {
            deleteDimension: {
              range: {
                sheetId: studentsSheet.properties.sheetId,
                dimension: 'ROWS',
                startIndex: rowIdx,
                endIndex: rowIdx + 1,
              },
            },
          },
        ],
      }),
    }
  );
}

export async function appendPaymentToSheet(
  token: string,
  spreadsheetId: string,
  payment: Payment
): Promise<void> {
  // Append-only: never overwrites previous payment transactions
  await googleFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values/${encodeURIComponent(`'${SHEET_NAMES.PAYMENTS}'!A:I`)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({
        values: [
          [
            payment.paymentId,
            payment.studentId,
            payment.studentName,
            payment.month,
            payment.year,
            payment.amountPaid,
            payment.paymentDate,
            payment.paymentMethod,
            payment.notes,
          ],
        ],
      }),
    }
  );
}

export async function appendStudentsBatchToSheet(
  token: string,
  spreadsheetId: string,
  studentsList: Student[]
): Promise<void> {
  if (studentsList.length === 0) return;
  await googleFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values/${encodeURIComponent(`'${SHEET_NAMES.STUDENTS}'!A:I`)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({
        values: studentsList.map((student) => [
          student.studentId,
          student.studentName,
          student.gender,
          student.phone,
          student.classGroup,
          student.monthlyFee,
          student.registrationDate,
          student.status,
          student.notes,
        ]),
      }),
    }
  );
}

export async function appendPaymentsBatchToSheet(
  token: string,
  spreadsheetId: string,
  paymentsList: Payment[]
): Promise<void> {
  if (paymentsList.length === 0) return;
  await googleFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values/${encodeURIComponent(`'${SHEET_NAMES.PAYMENTS}'!A:I`)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({
        values: paymentsList.map((payment) => [
          payment.paymentId,
          payment.studentId,
          payment.studentName,
          payment.month,
          payment.year,
          payment.amountPaid,
          payment.paymentDate,
          payment.paymentMethod,
          payment.notes,
        ]),
      }),
    }
  );
}

export async function syncMonthlySummarySheet(
  token: string,
  spreadsheetId: string,
  students: Student[],
  payments: Payment[],
  activeYear: number
): Promise<void> {
  const summaryRows = buildAllMonthlySummaryRows(students, payments, activeYear);

  const values: (string | number)[][] = [
    [...SHEET_HEADERS[SHEET_NAMES.MONTHLY_SUMMARY]],
    ...summaryRows.map((row) => [
      row.studentId,
      row.studentName,
      row.year,
      ...MONTHS.map((m) => row.months[m]),
      row.totalPaid,
      row.totalExpected,
      row.balance,
    ]),
  ];

  // Clear existing rows first so removed students don't leave trailing summary rows
  await googleFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values/${encodeURIComponent(`'${SHEET_NAMES.MONTHLY_SUMMARY}'!A:R`)}:clear`,
    token,
    { method: 'POST', body: JSON.stringify({}) }
  );

  await googleFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values/${encodeURIComponent(
      `'${SHEET_NAMES.MONTHLY_SUMMARY}'!A1:R${values.length}`
    )}?valueInputOption=USER_ENTERED`,
    token,
    {
      method: 'PUT',
      body: JSON.stringify({ values }),
    }
  );
}

export async function saveSettingsToSheet(
  token: string,
  spreadsheetId: string,
  settings: SchoolSettings
): Promise<void> {
  await googleFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values/${encodeURIComponent(`'${SHEET_NAMES.SETTINGS}'!A1:D2`)}?valueInputOption=USER_ENTERED`,
    token,
    {
      method: 'PUT',
      body: JSON.stringify({
        values: [
          [...SHEET_HEADERS[SHEET_NAMES.SETTINGS]],
          [
            settings.schoolName,
            settings.currency,
            String(settings.academicYear),
            String(settings.defaultMonthlyFee),
          ],
        ],
      }),
    }
  );
}
