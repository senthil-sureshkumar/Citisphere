export type Pulse = {
  id: string;
  title: string;
  question: string;
  status: 'DRAFT' | 'OPEN' | 'CLOSED' | string;
  opensAt: string;
  closesAt: string;
  minimumResponses: number;
  responded: boolean;
  _count: { responses: number };
};
export type PulseAnalytics = {
  available: boolean;
  responseCount: number;
  average?: number | null;
  distribution?: Array<{ score: number; count: number }>;
  state?: 'HIDDEN_UNTIL_CLOSED' | 'BELOW_THRESHOLD' | 'AVAILABLE';
  message?: string;
};
export type Fields = Record<string, FormDataEntryValue>;
