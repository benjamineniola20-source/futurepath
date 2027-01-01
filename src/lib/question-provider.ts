import { supabase } from "./supabase";
import type { OfflineQuestion } from "./offline";

export type ProviderQuestionResult = {
  questions: OfflineQuestion[];
  provider: "ALOC";
  attributionRequired: boolean;
  creditsUsed: number | null;
  creditsRemaining: number | null;
};

async function invokeQuestionBank(body: Record<string, unknown>): Promise<ProviderQuestionResult> {
  if (!supabase) throw new Error("The learning service is not configured.");
  const { data, error } = await supabase.functions.invoke("scholarstep-question-bank", { body });
  if (error) {
    // Edge Function 4xx/5xx responses carry a safe, student-facing explanation in their JSON body.
    const context = (error as { context?: unknown }).context;
    if (context instanceof Response) {
      const payload = await context.clone().json().catch(() => null) as { message?: unknown } | null;
      if (typeof payload?.message === "string" && payload.message.trim()) throw new Error(payload.message);
    }
    throw new Error("Online questions are temporarily unavailable for this selection. Try another subject or use saved practice questions.");
  }
  if (data?.error) throw new Error(typeof data.message === "string" ? data.message : "We couldn't find enough questions for that selection. Try another subject or try again later.");
  if (!Array.isArray(data?.questions)) throw new Error("The question provider returned an unexpected response.");
  return data as ProviderQuestionResult;
}

export async function fetchProviderPracticeQuestions(
  subjectId: string,
  count = 10,
  year: number | null = null,
  examType: "UTME" | "POST_UTME" | "WAEC" | "NECO" = "UTME",
  institutionName?: string,
): Promise<ProviderQuestionResult> {
  return invokeQuestionBank({ subjectId, count, year, examType, institutionName });
}

export async function fetchProviderFullMock(subjectIds: string[]): Promise<ProviderQuestionResult> {
  return invokeQuestionBank({ mode: "full-mock", subjectIds, count: 40 });
}

export async function fetchProviderFullUtme(subjectIds: string[]): Promise<ProviderQuestionResult> {
  return invokeQuestionBank({ mode: "full-utme", subjectIds, count: 40 });
}
