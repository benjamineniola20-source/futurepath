import { supabase } from "./supabase";
import type { OfflineQuestion } from "./offline";

export type ProviderQuestionResult = {
  questions: OfflineQuestion[];
  provider: "ALOC";
  attributionRequired: boolean;
  creditsUsed: number | null;
  creditsRemaining: number | null;
};

export async function fetchProviderPracticeQuestions(
  subjectId: string,
  count = 10,
  year: number | null = null,
): Promise<ProviderQuestionResult> {
  if (!supabase) throw new Error("The learning service is not configured.");
  const { data, error } = await supabase.functions.invoke("scholarstep-question-bank", {
    body: { subjectId, count, year },
  });
  if (error) throw new Error(error.message || "Could not connect to the question provider.");
  if (data?.error) throw new Error(String(data.error));
  if (!Array.isArray(data?.questions)) throw new Error("The question provider returned an unexpected response.");
  return data as ProviderQuestionResult;
}

export async function fetchProviderFullMock(subjectIds: string[]): Promise<ProviderQuestionResult> {
  if (!supabase) throw new Error("The learning service is not configured.");
  const { data, error } = await supabase.functions.invoke("scholarstep-question-bank", {
    body: { mode: "full-mock", subjectIds, count: 40 },
  });
  if (error) throw new Error(error.message || "Could not connect to the question provider.");
  if (data?.error) throw new Error(String(data.error));
  if (!Array.isArray(data?.questions)) throw new Error("The question provider returned an unexpected response.");
  return data as ProviderQuestionResult;
}


export async function fetchProviderFullUtme(subjectIds: string[]): Promise<ProviderQuestionResult> {
  if (!supabase) throw new Error("The learning service is not configured.");
  const { data, error } = await supabase.functions.invoke("scholarstep-question-bank", {
    body: { mode: "full-utme", subjectIds, count: 40 },
  });
  if (error) throw new Error(error.message || "Could not connect to the question provider.");
  if (data?.error) throw new Error(String(data.error));
  if (!Array.isArray(data?.questions)) throw new Error("The question provider returned an unexpected response.");
  return data as ProviderQuestionResult;
}
