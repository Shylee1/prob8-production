export interface UsStateOption {
  code: string;
  name: string;
  timezone: 'ET' | 'CT' | 'MT' | 'PT';
}

export const US_STATES: UsStateOption[] = [
  { code: 'AL', name: 'Alabama', timezone: 'CT' },
  { code: 'AK', name: 'Alaska', timezone: 'PT' },
  { code: 'AZ', name: 'Arizona', timezone: 'MT' },
  { code: 'AR', name: 'Arkansas', timezone: 'CT' },
  { code: 'CA', name: 'California', timezone: 'PT' },
  { code: 'CO', name: 'Colorado', timezone: 'MT' },
  { code: 'CT', name: 'Connecticut', timezone: 'ET' },
  { code: 'DE', name: 'Delaware', timezone: 'ET' },
  { code: 'DC', name: 'District of Columbia', timezone: 'ET' },
  { code: 'FL', name: 'Florida', timezone: 'ET' },
  { code: 'GA', name: 'Georgia', timezone: 'ET' },
  { code: 'HI', name: 'Hawaii', timezone: 'PT' },
  { code: 'ID', name: 'Idaho', timezone: 'MT' },
  { code: 'IL', name: 'Illinois', timezone: 'CT' },
  { code: 'IN', name: 'Indiana', timezone: 'ET' },
  { code: 'IA', name: 'Iowa', timezone: 'CT' },
  { code: 'KS', name: 'Kansas', timezone: 'CT' },
  { code: 'KY', name: 'Kentucky', timezone: 'ET' },
  { code: 'LA', name: 'Louisiana', timezone: 'CT' },
  { code: 'ME', name: 'Maine', timezone: 'ET' },
  { code: 'MD', name: 'Maryland', timezone: 'ET' },
  { code: 'MA', name: 'Massachusetts', timezone: 'ET' },
  { code: 'MI', name: 'Michigan', timezone: 'ET' },
  { code: 'MN', name: 'Minnesota', timezone: 'CT' },
  { code: 'MS', name: 'Mississippi', timezone: 'CT' },
  { code: 'MO', name: 'Missouri', timezone: 'CT' },
  { code: 'MT', name: 'Montana', timezone: 'MT' },
  { code: 'NE', name: 'Nebraska', timezone: 'CT' },
  { code: 'NV', name: 'Nevada', timezone: 'PT' },
  { code: 'NH', name: 'New Hampshire', timezone: 'ET' },
  { code: 'NJ', name: 'New Jersey', timezone: 'ET' },
  { code: 'NM', name: 'New Mexico', timezone: 'MT' },
  { code: 'NY', name: 'New York', timezone: 'ET' },
  { code: 'NC', name: 'North Carolina', timezone: 'ET' },
  { code: 'ND', name: 'North Dakota', timezone: 'CT' },
  { code: 'OH', name: 'Ohio', timezone: 'ET' },
  { code: 'OK', name: 'Oklahoma', timezone: 'CT' },
  { code: 'OR', name: 'Oregon', timezone: 'PT' },
  { code: 'PA', name: 'Pennsylvania', timezone: 'ET' },
  { code: 'RI', name: 'Rhode Island', timezone: 'ET' },
  { code: 'SC', name: 'South Carolina', timezone: 'ET' },
  { code: 'SD', name: 'South Dakota', timezone: 'CT' },
  { code: 'TN', name: 'Tennessee', timezone: 'CT' },
  { code: 'TX', name: 'Texas', timezone: 'CT' },
  { code: 'UT', name: 'Utah', timezone: 'MT' },
  { code: 'VT', name: 'Vermont', timezone: 'ET' },
  { code: 'VA', name: 'Virginia', timezone: 'ET' },
  { code: 'WA', name: 'Washington', timezone: 'PT' },
  { code: 'WV', name: 'West Virginia', timezone: 'ET' },
  { code: 'WI', name: 'Wisconsin', timezone: 'CT' },
  { code: 'WY', name: 'Wyoming', timezone: 'MT' },
];

export function isValidUsStateCode(code?: string | null): boolean {
  if (!code) return false;
  const upper = code.trim().toUpperCase();
  return US_STATES.some((s) => s.code === upper);
}

export function getUsStateOption(code?: string | null): UsStateOption {
  const upper = (code || 'OH').trim().toUpperCase();
  return US_STATES.find((s) => s.code === upper) || US_STATES.find((s) => s.code === 'OH')!;
}
