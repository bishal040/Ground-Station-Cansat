import type { ContainerTelemetry, PocketQubeTelemetry } from '../types/telemetry';

/**
 * Exact CanSat 2027 Container CSV header (CTR14–CTR22, Note G)
 */
export const CONTAINER_CSV_HEADERS = [
  'ID',
  'MISSION_TIME',
  'PACKET_COUNT',
  'COMMAND_COUNT',
  'MODE',
  'ALTITUDE',
  'PRESSURE',
  'TEMPERATURE',
  'BATT_V',
  'BATT_I',
  'MECH_STATE',
  'STATE',
  'CMD_ECHO',
] as const;

/**
 * Exact CanSat 2027 PocketQube CSV header (PQ19–PQ35, C5)
 */
export const POCKETQUBE_CSV_HEADERS = [
  'ID',
  'MODE',
  'MISSION_TIME',
  'PACKET_COUNT',
  'COMMAND_COUNT',
  'ALTITUDE',
  'TEMPERATURE',
  'PRESSURE',
  'VOLTAGE',
  'CURRENT',
  'GNSS_TIME',
  'GNSS_ALTITUDE',
  'GNSS_LATITUDE',
  'GNSS_LONGITUDE',
  'GNSS_SATS',
  'ROT_RATE_X',
  'ROT_RATE_Y',
  'ROT_RATE_Z',
  'ACCEL_X',
  'ACCEL_Y',
  'ACCEL_Z',
  'MAG_X',
  'MAG_Y',
  'MAG_Z',
  'SOLAR_1',
  'SOLAR_2',
  'MECH_STATE',
  'CMD_ECHO',
  'IMAGE_STABILIZATION',
  'SCIENCE_EXP',
] as const;

/**
 * Sanitizes string fields so NO commas or newlines appear inside data fields (GS13).
 */
export function sanitizeCsvField(value: string | undefined | null): string {
  if (value === undefined || value === null) return '';
  return String(value).replace(/,/g, '_').replace(/[\r\n]+/g, ' ').trim();
}

export function formatHexMech(val: number): string {
  return `0x${(val & 0xff).toString(16).toUpperCase().padStart(2, '0')}`;
}

/**
 * Generates CanSat 2027 compliant Container CSV.
 * Spec: ASCII CSV, header row, no commas inside fields, single carriage return (\r) termination.
 */
export function buildContainerCsv(
  packets: ContainerTelemetry[],
  lineEnding: '\r' | '\r\n' = '\r'
): string {
  const header = CONTAINER_CSV_HEADERS.join(',');
  const rows = packets.map((p) =>
    [
      sanitizeCsvField(p.ID),
      p.MISSION_TIME.toFixed(3), // 1 ms resolution
      Math.round(p.PACKET_COUNT),
      Math.round(p.COMMAND_COUNT),
      p.MODE,
      p.ALTITUDE.toFixed(1), // 0.1 m
      Math.round(p.PRESSURE), // 1 Pa
      p.TEMPERATURE.toFixed(1), // 0.1 °C
      p.BATT_V.toFixed(2), // 0.01 V (Note A safe resolution)
      Math.round(p.BATT_I), // 1 mA
      formatHexMech(p.MECH_STATE),
      sanitizeCsvField(p.STATE),
      sanitizeCsvField(p.CMD_ECHO),
    ].join(',')
  );

  return [header, ...rows].join(lineEnding) + lineEnding;
}

/**
 * Generates CanSat 2027 compliant PocketQube CSV.
 */
export function buildPocketQubeCsv(
  packets: PocketQubeTelemetry[],
  includeScienceExp: boolean,
  lineEnding: '\r' | '\r\n' = '\r'
): string {
  const headers = includeScienceExp
    ? POCKETQUBE_CSV_HEADERS
    : POCKETQUBE_CSV_HEADERS.slice(0, -1);

  const header = headers.join(',');
  const rows = packets.map((p) => {
    const base = [
      sanitizeCsvField(p.ID),
      p.MODE,
      p.MISSION_TIME.toFixed(3),
      Math.round(p.PACKET_COUNT),
      Math.round(p.COMMAND_COUNT),
      p.ALTITUDE.toFixed(1),
      p.TEMPERATURE.toFixed(1),
      Math.round(p.PRESSURE),
      p.VOLTAGE.toFixed(2),
      Math.round(p.CURRENT),
      sanitizeCsvField(p.GNSS_TIME),
      p.GNSS_ALTITUDE.toFixed(1),
      p.GNSS_LATITUDE.toFixed(6),
      p.GNSS_LONGITUDE.toFixed(6),
      Math.round(p.GNSS_SATS),
      p.ROT_RATE_X.toFixed(1),
      p.ROT_RATE_Y.toFixed(1),
      p.ROT_RATE_Z.toFixed(1),
      p.ACCEL_X.toFixed(3),
      p.ACCEL_Y.toFixed(3),
      p.ACCEL_Z.toFixed(3),
      Math.round(p.MAG_X),
      Math.round(p.MAG_Y),
      Math.round(p.MAG_Z),
      p.SOLAR_1.toFixed(2),
      p.SOLAR_2.toFixed(2),
      formatHexMech(p.MECH_STATE),
      sanitizeCsvField(p.CMD_ECHO),
      sanitizeCsvField(p.IMAGE_STABILIZATION),
    ];
    if (includeScienceExp) {
      base.push(sanitizeCsvField(p.SCIENCE_EXP ?? '0'));
    }
    return base.join(',');
  });

  return [header, ...rows].join(lineEnding) + lineEnding;
}

export function getContainerFilename(teamId: string): string {
  const cleanId = teamId.replace(/\D/g, '').padStart(4, '0').slice(0, 4);
  return `Flight_${cleanId}C.csv`;
}

export function getPocketQubeFilename(teamId: string): string {
  const cleanId = teamId.replace(/\D/g, '').padStart(4, '0').slice(0, 4);
  return `Flight_${cleanId}P.csv`;
}

export function triggerDownload(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/csv;charset=ascii' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Saves both CSV files directly to a user-selected directory (e.g., USB thumb drive)
 * using the File System Access API if available, otherwise falls back to standard download.
 */
export async function exportBothToDirectoryOrDownload(
  teamId: string,
  containerPackets: ContainerTelemetry[],
  pqPackets: PocketQubeTelemetry[],
  includeScienceExp: boolean,
  lineEnding: '\r' | '\r\n' = '\r'
): Promise<{ method: 'usb-dir' | 'download'; files: string[] }> {
  const cName = getContainerFilename(teamId);
  const pName = getPocketQubeFilename(teamId);
  const cContent = buildContainerCsv(containerPackets, lineEnding);
  const pContent = buildPocketQubeCsv(pqPackets, includeScienceExp, lineEnding);

  const w = window as unknown as {
    showDirectoryPicker?: (opts?: { mode?: string }) => Promise<{
      getFileHandle: (
        name: string,
        opts: { create: boolean }
      ) => Promise<{
        createWritable: () => Promise<{
          write: (data: string) => Promise<void>;
          close: () => Promise<void>;
        }>;
      }>;
    }>;
  };

  if (typeof w.showDirectoryPicker === 'function') {
    const dirHandle = await w.showDirectoryPicker({ mode: 'readwrite' });
    const cHandle = await dirHandle.getFileHandle(cName, { create: true });
    const cWriter = await cHandle.createWritable();
    await cWriter.write(cContent);
    await cWriter.close();

    const pHandle = await dirHandle.getFileHandle(pName, { create: true });
    const pWriter = await pHandle.createWritable();
    await pWriter.write(pContent);
    await pWriter.close();

    return { method: 'usb-dir', files: [cName, pName] };
  }

  triggerDownload(cName, cContent);
  setTimeout(() => triggerDownload(pName, pContent), 250);
  return { method: 'download', files: [cName, pName] };
}
